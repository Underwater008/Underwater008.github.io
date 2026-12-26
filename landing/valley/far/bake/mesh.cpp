// The mountains as one net of triangles: points are added where the picture needs them most, seen from many places along the way.
//   mesh <bake/full> <out dir> <points>
// Writes net.bin (points: x, z in quarter metres, height in 1/32 m), and pictures of what was found important.
#define main render_main
#include "../../../bake/render.cpp"
#undef main
#include "ground.h"
#include <unordered_map>

static const float SEEN[][3] = { // x, height, z (away from the eye): the painting, the overlook, the way down, the shore, the way to the fire, some wide shots
  {0, 134.5, 0}, {-14, 172, -30}, {0, 120, 60}, {-30, 104, 150}, {10, 84, 260}, {-10, 64, 350}, {-20, 44, 450}, {0, 22, 560}, {0, 3, 645}, {80, 3, 690}, {140, 3, 800}, {170, 3, 950},
  {180, 3, 1080}, {270, 3, 1200}, {200, 3, 1345}, {118, 3, 1350}, {100, 60, 600}, {-120, 60, 520}, {60, 40, 900}, {200, 30, 1100}, {-60, 150, 20}, {120, 90, 320}};
static const float PX = 0.00045f; // one pixel, in radians
static const float RX0 = -260, RX1 = 200, RZ0 = -60, RZ1 = 700; // what Near covers

static Grid N, M, IN, IM; // heights and importance: 1.25 m around the mountain on the left, 3.9 m for all
static float at(float x, float z) { return N.inset(x, z) > 0 ? N.bilinear(x, z) : M.bilinear(x, z); }
static void mark(float x, float z, float w, int grow) {
  Grid& g = N.inset(x, z) > 0 ? IN : IM; int i = (int)std::lround((x - g.x0) / g.dx), j = (int)std::lround((z - g.z0) / g.dx);
  for (int b = -grow; b <= grow; b++) for (int a = -grow; a <= grow; a++) if (i + a >= 0 && j + b >= 0 && i + a < g.n && j + b < g.n) { float& v = g.at(i + a, j + b); if (v < w) v = w; }
}

// what hides behind a ridge may be wrong, but never so high that one sees it above the ridge: the lowest line of sight over each place, and how much a metre above it matters
static Grid CN, CM, WN, WM;
static void cover(float x, float z, float y, float w) {
  bool fine = N.inset(x, z) > 0; Grid &g = fine ? CN : CM, &q = fine ? WN : WM; int i = (int)std::lround((x - g.x0) / g.dx), j = (int)std::lround((z - g.z0) / g.dx); if (i < 0 || j < 0 || i >= g.n || j >= g.n) return;
  if (y < g.at(i, j)) { g.at(i, j) = y; q.at(i, j) = w; }
}

struct Tri { int v[3], n[3]; std::vector<int> pts; float err; int worst; bool alive; };
static std::vector<Tri> T; static std::vector<int> PX4, PZ4; static std::vector<float> PH, PW, PC, PV;
typedef __int128 big;
static long long side(int a, int b, int c) { return (long long)(PX4[b] - PX4[a]) * (PZ4[c] - PZ4[a]) - (long long)(PZ4[b] - PZ4[a]) * (PX4[c] - PX4[a]); }
static bool inside(const Tri& t, int p) {
  long long ax = PX4[t.v[0]] - PX4[p], ay = PZ4[t.v[0]] - PZ4[p], bx = PX4[t.v[1]] - PX4[p], by = PZ4[t.v[1]] - PZ4[p], cx = PX4[t.v[2]] - PX4[p], cy = PZ4[t.v[2]] - PZ4[p];
  big d = (big)(ax * ax + ay * ay) * (bx * cy - cx * by) - (big)(bx * bx + by * by) * (ax * cy - cx * ay) + (big)(cx * cx + cy * cy) * (ax * by - bx * ay); return d > 0;
}
static void judge(Tri& t) {
  t.err = 0; t.worst = -1; double A = (double)side(t.v[0], t.v[1], t.v[2]); if (A <= 0) return;
  for (int p : t.pts) {
    double u = side(p, t.v[1], t.v[2]) / A, v = side(t.v[0], p, t.v[2]) / A, h = PH[t.v[0]] * u + PH[t.v[1]] * v + PH[t.v[2]] * (1 - u - v);
    float e = std::max(std::fabs((float)h - PH[p]) * PW[p], ((float)h - PC[p]) * PV[p]); if (e > t.err) { t.err = e; t.worst = p; }
  }
}

int main(int argc, char** argv) {
  std::string d = argv[1], out = argv[2]; const int WANT = atoi(argv[3]); double t0 = now();
  if (!L0.load(d + "/land.f32") || !L1.load(d + "/near.f32")) return 1;
  N = Grid(2049, -2060, -350, 2560); M = Grid(4096, -8000, -1200, 16000); IN = Grid(N.n, N.x0, N.z0, N.size); IM = Grid(M.n, M.x0, M.z0, M.size); CN = IN; CM = IM; WN = IN; WM = IM; for (Grid* g : {&CN, &CM}) for (int j = 0; j < g->n; j++) for (int i = 0; i < g->n; i++) g->at(i, j) = 1e9f;
  for (Grid* g : {&N, &M}) {
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < g->n; j++) for (int i = 0; i < g->n; i++) { float x = g->wx(i), z = g->wz(j); g->at(i, j) = hill(x, z, std::max(g->dx, std::hypot(x, z) * 0.00045f)); }
  }
  N.save(out + "/n.f32"); M.save(out + "/m.f32"); fprintf(stderr, "%5.1fs heights\n", now() - t0);

  // what is seen, from how near, and where it ends against something farther away
  const int RAYS = 12000, V = sizeof(SEEN) / sizeof(SEEN[0]);
#pragma omp parallel for schedule(dynamic, 16)
  for (int k = 0; k < RAYS * V; k++) {
    const float* e = SEEN[k / RAYS]; float az = (k % RAYS) * 6.2831853f / RAYS, sx = std::sin(az), sz = std::cos(az), r = 40, top = -1e9f, lx = 0, lz = 0, lr = 0, ltan = 0; bool was = false;
    while (r < 15500) {
      float x = e[0] + sx * r, z = e[2] + sz * r; if (x < M.x0 || z < M.z0 || x > M.x0 + M.size || z > M.z0 + M.size) break;
      float h = std::max(at(x, z), 0.f), tn = (h - e[1]) / r; bool land = at(x, z) > -0.6f, near = x > RX0 && x < RX1 && z > RZ0 && z < RZ1;
      if (tn > top) {
        if (land && !near) mark(x, z, (h < 3 ? 0.55f : 0.16f) / (r * PX), r > 6000 ? 1 : 0);
        if (!was && lr > 0 && r > lr * 1.02f + 6) for (float q : {0.f, -1.f, 1.f}) { float s = q * std::max(1.3f, lr * 0.0006f); mark(lx + sx * s, lz + sz * s, 1 / (lr * PX) * std::min(1.f, 0.4f + (r - lr) / lr * 3), lr > 3000 ? 1 : 0); }
        top = tn; was = true; lx = x; lz = z; lr = near ? 0 : r; ltan = tn;
      } else { was = false; if (!near) cover(x, z, e[1] + top * r, 0.7f / (r * PX)); }
      r += std::max(1.0f, r * 0.0008f);
    }
    if (lr > 0) for (float q : {0.f, -1.f, 1.f}) { float s = q * std::max(1.3f, lr * 0.0006f); mark(lx + sx * s, lz + sz * s, 1 / (lr * PX), lr > 3000 ? 1 : 0); } // the skyline
  }
  fprintf(stderr, "%5.1fs seen\n", now() - t0); IN.save(out + "/in.f32"); IM.save(out + "/im.f32");

  // candidates, moved a little off the grid so that no four of them lie on one circle
  auto put = [&](float x, float z, float w) { int a = (int)std::lround((x + 8000) * 4), b = (int)std::lround((z + 1200) * 4); PX4.push_back(a); PZ4.push_back(b); x = a / 4.f - 8000; z = b / 4.f - 1200; PH.push_back(at(x, z)); PW.push_back(w); PC.push_back(1e9f); PV.push_back(0); };
  std::vector<int> seeds;
  for (int s : {-100000, 0, 100000}) for (int q : {-60000, 0, 60000}) if ((s != 0) != (q != 0)) { PX4.push_back(32000 + s * 3); PZ4.push_back(32000 + q * 5); PH.push_back(0); PW.push_back(0); PC.push_back(1e9f); PV.push_back(0); } // four corners far outside
  for (float x = -7990; x < 8000; x += 1597) for (float z = -1190; z < 14800; z += 1597) { seeds.push_back(PH.size()); put(x + 13 * h01(x, z, 1), z + 13 * h01(x, z, 2), 0); }
  { const float A = 12; for (float x = RX0 + A; x <= RX1 - A; x += 8) for (float z : {RZ0 + A, RZ1 - A}) { seeds.push_back(PH.size()); put(x + h01(x, z, 3), z + h01(x, z, 4), 0); } for (float z = RZ0 + A; z <= RZ1 - A; z += 8) for (float x : {RX0 + A, RX1 - A}) { seeds.push_back(PH.size()); put(x + h01(x, z, 5), z + h01(x, z, 6), 0); } }
  size_t firstFree = PH.size();
  for (Grid* g : {&N, &M}) { Grid& I = g == &N ? IN : IM;
    for (int j = 2; j < g->n - 2; j++) for (int i = 2; i < g->n - 2; i++) {
      float x = g->wx(i), z = g->wz(j), h = g->at(i, j), w = I.at(i, j); if (g == &M && N.inset(x, z) > 0) continue;
      Grid &C = g == &N ? CN : CM, &Q = g == &N ? WN : WM; float roof = C.at(i, j), rw = Q.at(i, j); bool plain = h < -1.15f; if (plain) { if ((i + j * 5) % (g == &N ? 29 : 13)) continue; roof = std::min(roof, -0.4f); rw = std::max(rw, 0.05f); }
      if ((x > RX0 + 12 && x < RX1 - 12 && z > RZ0 + 12 && z < RZ1 - 12)) continue;
      float gap = std::max(std::max(RX0 - x, x - RX1), std::max(RZ0 - z, z - RZ1)); if (gap < 14) w = std::max(w, 3.f); // where it meets the near land
      if (w <= 0 && !plain) { if ((i + j * 7) % (g == &N ? 23 : 11)) continue; w = 0.012f; } // the far sides, roughly
      put(x + (h01(i, j, 91) - 0.5f) * g->dx * 0.7f, z + (h01(i, j, 92) - 0.5f) * g->dx * 0.7f, w); PC.back() = roof + 0.5f; PV.back() = roof < 1e8f ? rw : 0;
    }
  }
  fprintf(stderr, "%5.1fs %zu candidates\n", now() - t0, PH.size() - firstFree);

  auto order = [&](Tri& t) { if (side(t.v[0], t.v[1], t.v[2]) < 0) { std::swap(t.v[1], t.v[2]); std::swap(t.n[1], t.n[2]); } };
  // two triangles over everything: corners 0..3
  { std::vector<int> c = {0, 1, 2, 3}; double mx = 0, mz = 0; for (int q : c) { mx += PX4[q] / 4.; mz += PZ4[q] / 4.; } std::sort(c.begin(), c.end(), [&](int a, int b) { return std::atan2(PZ4[a] - mz, PX4[a] - mx) < std::atan2(PZ4[b] - mz, PX4[b] - mx); });
    Tri a{{c[0], c[1], c[2]}, {-1, 1, -1}, {}, 0, -1, true}, b{{c[0], c[2], c[3]}, {-1, -1, 0}, {}, 0, -1, true}; order(a); order(b); T.push_back(a); T.push_back(b); }
  for (size_t p = firstFree; p < PH.size(); p++) { bool in = side(T[0].v[0], T[0].v[1], p) >= 0 && side(T[0].v[1], T[0].v[2], p) >= 0 && side(T[0].v[2], T[0].v[0], p) >= 0; T[in ? 0 : 1].pts.push_back(p); }
  std::vector<int> used; std::vector<char> isUsed(PH.size(), 0);
  typedef std::pair<float, int> P; std::priority_queue<P> heap;
  auto insert = [&](int p, int start) {
    std::vector<int> hole{start}, seen{start}; std::vector<std::array<int, 3>> rim; T[start].alive = false;
    for (size_t q = 0; q < hole.size(); q++) for (int k = 0; k < 3; k++) {
      Tri& t = T[hole[q]]; int m = t.n[k], a = t.v[(k + 1) % 3], b = t.v[(k + 2) % 3];
      if (m >= 0 && !T[m].alive) continue;
      if (m >= 0 && inside(T[m], p)) { T[m].alive = false; hole.push_back(m); } else rim.push_back({a, b, m});
    }
    // edges found early may have become inner ones
    std::vector<std::array<int, 3>> edge; for (auto& r : rim) if (r[2] < 0 || T[r[2]].alive) edge.push_back(r);
    int base = T.size(); std::unordered_map<int, int> from; for (size_t k = 0; k < edge.size(); k++) from[edge[k][0]] = base + k;
    for (size_t k = 0; k < edge.size(); k++) { auto& r = edge[k]; T.push_back({{p, r[0], r[1]}, {r[2], from[r[1]], -1}, {}, 0, -1, true}); if (r[2] >= 0) for (int& x : T[r[2]].n) for (int h : hole) if (x == h) { Tri& o = T[r[2]]; int i = &x - o.n; if (o.v[(i + 1) % 3] == r[1] && o.v[(i + 2) % 3] == r[0]) x = base + k; } }
    for (size_t k = 0; k < edge.size(); k++) T[from[edge[k][1]]].n[2] = base + k;
    for (int h : hole) { for (int c : T[h].pts) if (c != p) { for (size_t k = 0; k < edge.size(); k++) if (side(p, edge[k][0], c) >= 0 && side(p, edge[k][1], c) < 0 + (k + 1 == edge.size())) { T[base + k].pts.push_back(c); break; } } std::vector<int>().swap(T[h].pts); }
    used.push_back(p); isUsed[p] = 1; return base;
  };
  auto locate = [&](int p) { for (int t = (int)T.size() - 1; t >= 0; t--) if (T[t].alive && side(T[t].v[0], T[t].v[1], p) >= 0 && side(T[t].v[1], T[t].v[2], p) >= 0 && side(T[t].v[2], T[t].v[0], p) >= 0) return t; return -1; };
  for (int s : seeds) { int t = locate(s); if (t >= 0) insert(s, t); }
  for (size_t i = 0; i < T.size(); i++) if (T[i].alive) { judge(T[i]); if (T[i].worst >= 0) heap.push({T[i].err, (int)i}); }
  float last = 0; size_t said = 5000;
  while ((int)used.size() < WANT && !heap.empty()) {
    auto [e, t] = heap.top(); heap.pop(); if (!T[t].alive || T[t].worst < 0) continue; last = e;
    int base = insert(T[t].worst, t); for (size_t i = base; i < T.size(); i++) { judge(T[i]); if (T[i].worst >= 0) heap.push({T[i].err, (int)i}); }
    if (used.size() >= said) { fprintf(stderr, "%5.1fs %zu points, worst error %.2f px\n", now() - t0, used.size(), last); said += 5000; }
  }
  // out: x, z, height
  std::vector<int32_t> o; for (int p : used) { o.push_back(PX4[p]); o.push_back(PZ4[p]); o.push_back((int)std::lround((PH[p] + 8) * 32)); }
  FILE* f = fopen((out + "/net.i32").c_str(), "wb"); fwrite(o.data(), 4, o.size(), f); fclose(f);
  std::vector<int32_t> ix; std::vector<int> id(PH.size(), -1); for (size_t i = 0; i < used.size(); i++) id[used[i]] = i;
  for (auto& t : T) if (t.alive && id[t.v[0]] >= 0 && id[t.v[1]] >= 0 && id[t.v[2]] >= 0) for (int v : t.v) ix.push_back(id[v]);
  f = fopen((out + "/net-index.i32").c_str(), "wb"); fwrite(ix.data(), 4, ix.size(), f); fclose(f);
  fprintf(stderr, "%5.1fs %zu points %zu triangles, worst error %.2f px\n", now() - t0, used.size(), ix.size() / 3, last);
}
