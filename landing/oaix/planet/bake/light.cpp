// Bakes the light that does not depend on the view: how much of the bright room every point sees, and the coloured light that
#include <array>
// comes back from things close by (three bounces). Into vertices for the blocks, splitting their triangles where the light bends,
// and into an octahedral map for the ground and everything flat that lies on it. Also measures where one can walk.
//   g++ -O3 -march=native -fopenmp -o tmp/light light.cpp && tmp/light tmp/scene.bin tmp/out <map size> <rays>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <unordered_map>
#include <vector>
#include <omp.h>
using namespace std;
struct V3 { float x, y, z; };
static inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V3 a) { return sqrtf(dot(a, a)); }
static inline V3 unit(V3 a) { float l = len(a); return l > 1e-20f ? a * (1 / l) : V3{0, 1, 0}; }
static const float R = 12.f, PI = 3.14159265f;

struct Vertex { V3 p, n; uint8_t paint, floor, glow, walk; uint16_t bone, thing; };
struct Light { V3 c; };
static vector<Vertex> verts; static vector<uint32_t> tris; static vector<V3> albedo; static vector<uint8_t> ghost; // ghost[bone]: moves away, casts nothing

// --- BVH ---------------------------------------------------------------------------------------------------------------------------
struct Tri { V3 a, e1, e2; uint32_t id; };
struct Node { V3 lo; uint32_t left; V3 hi; uint32_t count; };
struct Bvh {
  vector<Tri> t; vector<Node> nodes;
  void build(vector<Tri> list) {
    t = move(list); nodes.clear(); nodes.reserve(t.size() * 2 + 2); nodes.push_back({}); vector<V3> c(t.size()); split(0, 0, t.size());
  }
  static void grow(V3 &lo, V3 &hi, V3 p) { lo = {min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)}; hi = {max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)}; }
  static float area(V3 lo, V3 hi) { V3 d = hi - lo; return d.x < 0 ? 0 : d.x * d.y + d.y * d.z + d.z * d.x; }
  static V3 mid(const Tri &q) { return q.a + (q.e1 + q.e2) * (1 / 3.f); }
  void split(uint32_t at, uint32_t from, uint32_t to) {
    V3 lo{1e9, 1e9, 1e9}, hi{-1e9, -1e9, -1e9}, clo = lo, chi = hi;
    for (uint32_t k = from; k < to; k++) { grow(lo, hi, t[k].a); grow(lo, hi, t[k].a + t[k].e1); grow(lo, hi, t[k].a + t[k].e2); grow(clo, chi, mid(t[k])); }
    nodes[at].lo = lo; nodes[at].hi = hi; nodes[at].left = from; nodes[at].count = to - from; if (to - from <= 3) return;
    float best = area(lo, hi) * (to - from); int axis = -1; float where = 0;
    for (int ax = 0; ax < 3; ax++) {
      float a = (&clo.x)[ax], b = (&chi.x)[ax]; if (b - a < 1e-6f) continue; const int B = 16; V3 bl[B], bh[B]; int n[B] = {}; for (int k = 0; k < B; k++) bl[k] = {1e9, 1e9, 1e9}, bh[k] = {-1e9, -1e9, -1e9};
      for (uint32_t k = from; k < to; k++) { V3 m = mid(t[k]); int s = min(B - 1, int(((&m.x)[ax] - a) / (b - a) * B)); n[s]++; grow(bl[s], bh[s], t[k].a); grow(bl[s], bh[s], t[k].a + t[k].e1); grow(bl[s], bh[s], t[k].a + t[k].e2); }
      float right[B]; V3 l{1e9, 1e9, 1e9}, h{-1e9, -1e9, -1e9}; int c = 0; for (int k = B - 1; k > 0; k--) { if (n[k]) { grow(l, h, bl[k]); grow(l, h, bh[k]); } c += n[k]; right[k] = area(l, h) * c; }
      l = {1e9, 1e9, 1e9}; h = {-1e9, -1e9, -1e9}; c = 0; for (int k = 0; k < B - 1; k++) { if (n[k]) { grow(l, h, bl[k]); grow(l, h, bh[k]); } c += n[k]; if (!c || c == int(to - from)) continue; float cost = area(l, h) * c + right[k + 1] + area(lo, hi) * .5f; if (cost < best) best = cost, axis = ax, where = a + (b - a) * (k + 1) / B; }
    }
    if (axis < 0) { if (to - from <= 8) return; axis = 0; where = (clo.x + chi.x) / 2; }
    auto it = partition(t.begin() + from, t.begin() + to, [&](const Tri &q) { V3 m = mid(q); return (&m.x)[axis] < where; }); uint32_t m = it - t.begin(); if (m == from || m == to) m = (from + to) / 2;
    uint32_t l = nodes.size(); nodes.push_back({}); nodes.push_back({}); nodes[at].left = l; nodes[at].count = 0; split(l, from, m); split(l + 1, m, to);
  }
  static inline float box(const Node &n, V3 o, V3 inv, float far) {
    float ax = (n.lo.x - o.x) * inv.x, bx = (n.hi.x - o.x) * inv.x, ay = (n.lo.y - o.y) * inv.y, by = (n.hi.y - o.y) * inv.y, az = (n.lo.z - o.z) * inv.z, bz = (n.hi.z - o.z) * inv.z;
    float a = max(max(min(ax, bx), min(ay, by)), max(min(az, bz), 0.f)), b = min(min(max(ax, bx), max(ay, by)), min(max(az, bz), far)); return a <= b ? a : 1e30f;
  }
  /** Nearest hit: index into t, or -1. */
  int hit(V3 o, V3 d, float &far, float *bu = nullptr, float *bv = nullptr) const {
    V3 inv{1 / (fabsf(d.x) < 1e-12f ? 1e-12f : d.x), 1 / (fabsf(d.y) < 1e-12f ? 1e-12f : d.y), 1 / (fabsf(d.z) < 1e-12f ? 1e-12f : d.z)}; int found = -1; uint32_t stack[64]; int sp = 0; uint32_t at = 0; if (box(nodes[0], o, inv, far) > 1e29f) return -1;
    for (;;) {
      const Node &n = nodes[at];
      if (n.count) { for (uint32_t k = n.left; k < n.left + n.count; k++) { const Tri &q = t[k]; V3 h = cross(d, q.e2); float a = dot(q.e1, h); if (fabsf(a) < 1e-14f) continue; float f = 1 / a; V3 s = o - q.a; float u = f * dot(s, h); if (u < 0 || u > 1) continue; V3 c = cross(s, q.e1); float v = f * dot(d, c); if (v < 0 || u + v > 1) continue; float w = f * dot(q.e2, c); if (w > 1e-5f && w < far) { far = w; found = k; if (bu) *bu = u, *bv = v; } } }
      else { float a = box(nodes[n.left], o, inv, far), b = box(nodes[n.left + 1], o, inv, far); uint32_t l = n.left, r = n.left + 1; if (a > b) swap(a, b), swap(l, r); if (a < 1e29f) { if (b < 1e29f) stack[sp++] = r; at = l; continue; } }
      if (!sp) return found; at = stack[--sp];
    }
  }
  /** Everything along a line: calls f(triangle, distance). */
  template <class F> void all(V3 o, V3 d, float far, F f) const {
    V3 inv{1 / (fabsf(d.x) < 1e-12f ? 1e-12f : d.x), 1 / (fabsf(d.y) < 1e-12f ? 1e-12f : d.y), 1 / (fabsf(d.z) < 1e-12f ? 1e-12f : d.z)}; uint32_t stack[64]; int sp = 0; stack[sp++] = 0;
    while (sp) { const Node &n = nodes[stack[--sp]]; if (box(n, o, inv, far) > 1e29f) continue; if (!n.count) { stack[sp++] = n.left; stack[sp++] = n.left + 1; continue; }
      for (uint32_t k = n.left; k < n.left + n.count; k++) { const Tri &q = t[k]; V3 h = cross(d, q.e2); float a = dot(q.e1, h); if (fabsf(a) < 1e-14f) continue; float g = 1 / a; V3 s = o - q.a; float u = g * dot(s, h); if (u < 0 || u > 1) continue; V3 c = cross(s, q.e1); float v = g * dot(d, c); if (v < 0 || u + v > 1) continue; float w = g * dot(q.e2, c); if (w > 0 && w < far) f(k, w, u, v); } }
  }
};
static Bvh world, floors, everything;

// --- light --------------------------------------------------------------------------------------------------------------------------
static inline uint32_t hash32(uint32_t x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; x ^= x >> 16; return x; }
struct Rng { uint32_t s; float operator()() { s = s * 1664525u + 1013904223u; return (hash32(s) >> 8) * (1 / 16777216.f); } };
static inline V3 around(V3 n, float u, float v) { // cosine weighted
  float r = sqrtf(u), a = v * 2 * PI, z = sqrtf(max(0.f, 1 - u)); V3 t = fabsf(n.y) < .9f ? unit(cross({0, 1, 0}, n)) : unit(cross({1, 0, 0}, n)), b = cross(n, t); return t * (r * cosf(a)) + b * (r * sinf(a)) + n * z;
}
static const V3 ROOM{.405f, .402f, .402f}, KEY{.80f, .795f, .785f};
/** What comes from outside along d, for a point that is not seen by the page itself: the room, and the window as it stands on average (it follows the viewer). */
static inline V3 dome(V3 p, V3 d) { float up = max(0.f, dot(d, unit(p))); return ROOM + KEY * (up * .55f); }
static int groundPaint = 12;
struct Hit { V3 p, n; int paint; int thing; bool any; };
static inline Hit trace(V3 o, V3 d) {
  float far = 60; Hit h; h.any = false; float b = dot(o, d), c = dot(o, o) - R * R, q = b * b - c; int k; bool ball = false;
  if (q > 0) { float s = sqrtf(q), t = -b - s; if (t > 1e-3f && t < far) far = t, ball = true; else if (c < -1e-3f) { h.any = true; h.paint = -1; h.p = o; h.n = d; h.thing = -1; return h; } } // from inside the ground there is nothing to see
  k = world.hit(o, d, far); if (k >= 0) { const Tri &t = world.t[k]; const Vertex &v = verts[tris[t.id * 3]]; h.any = true; h.p = o + d * far; h.n = unit(cross(t.e1, t.e2)); if (dot(h.n, d) > 0) { h.paint = -1; h.thing = v.thing; return h; } h.paint = v.paint; h.thing = v.thing; return h; } // the back of a face: inside a block
  if (ball) { h.any = true; h.p = o + d * far; h.n = unit(h.p); h.paint = groundPaint; h.thing = -1; }
  return h;
}
static V3 gather(V3 p, V3 n, int rays, uint32_t seed, float *open = nullptr, uint16_t *who = nullptr, float *inside = nullptr) {
  Rng rng{hash32(seed + 77)}; float s1 = rng(), s2 = rng(); V3 sum{0, 0, 0}; int free = 0, back = 0; unordered_map<int, int> count; V3 o = p + n * 2e-3f;
  for (int k = 0; k < rays; k++) {
    float u = s1 + k * .7548776662f, v = s2 + k * .5698402910f; u -= floorf(u); v -= floorf(v); V3 d = around(n, u, v); Hit h = trace(o, d);
    if (!h.any) { sum = sum + ROOM; free++; continue; }
    if (who && h.thing >= 0) count[h.thing]++;
    if (h.paint < 0) { back++; continue; }
    V3 through = albedo[h.paint];
    for (int bounce = 0; bounce < 2; bounce++) { V3 q = h.p + h.n * 2e-3f, e = around(h.n, rng(), rng()); h = trace(q, e); if (!h.any) { sum = sum + through * dome(q, e); break; } if (h.paint < 0) break; through = through * albedo[h.paint]; if (bounce == 1) sum = sum + through * V3{.35f, .34f, .33f}; }
  }
  if (open) *open = float(free) / rays;
  if (inside) *inside = float(back) / rays;
  if (who) { int best = 0; *who = 65535; for (auto &c : count) if (c.second > best) best = c.second, *who = c.first; }
  return sum * (1.f / rays);
}
static inline float eye(float x) { return sqrtf(max(0.f, x)); }

// --- the octahedral map -------------------------------------------------------------------------------------------------------------
static V3 direction(float x, float y, int size) { // pixel (may be a fraction) → direction; the middles of the border pixels lie on the border
  float u = x / (size - 1) * 2 - 1, v = y / (size - 1) * 2 - 1, h = 1 - fabsf(u) - fabsf(v); if (h < 0) { float a = (1 - fabsf(v)) * (u < 0 ? -1 : 1), b = (1 - fabsf(u)) * (v < 0 ? -1 : 1); u = a; v = b; } return unit({u, h, v});
}

template <class T> static void put(FILE *f, const vector<T> &v) { fwrite(v.data(), sizeof(T), v.size(), f); }
int main(int argc, char **argv) {
  string out = argv[2]; int size = argc > 3 ? atoi(argv[3]) : 1024, rays = argc > 4 ? atoi(argv[4]) : 256; float eps = argc > 5 ? atof(argv[5]) : .035f; const float shortest = .07f; double t0 = omp_get_wtime(); auto since = [&] { return omp_get_wtime() - t0; };
  FILE *f = fopen(argv[1], "rb"); int32_t head[4]; if (!f || fread(head, 4, 4, f) != 4) return 1; int nv = head[0], nt = head[1], np = head[2], nb = head[3]; groundPaint = np - 1; { vector<float> a(np * 3); if (!fread(a.data(), 4, np * 3, f)) return 1; for (int k = 0; k < np; k++) albedo.push_back({a[k * 3], a[k * 3 + 1], a[k * 3 + 2]}); }
  ghost.resize(nb); if (!fread(ghost.data(), 1, nb, f)) return 1; vector<Vertex> raw(nv); if (!fread(raw.data(), sizeof(Vertex), nv, f)) return 1; vector<uint32_t> ri(nt * 3); if (!fread(ri.data(), 4, nt * 3, f)) return 1; fclose(f);

  // equal vertices become one, triangles without a surface or under the ground go
  { unordered_map<string, uint32_t> seen; vector<uint32_t> to(nv); for (int k = 0; k < nv; k++) { const Vertex &v = raw[k]; char key[96]; int l = snprintf(key, 96, "%d,%d,%d,%d,%d,%d,%d,%d", int(lroundf(v.p.x * 8000)), int(lroundf(v.p.y * 8000)), int(lroundf(v.p.z * 8000)), int(lroundf(v.n.x * 60)), int(lroundf(v.n.y * 60)), int(lroundf(v.n.z * 60)), v.paint * 256 + v.glow, v.bone); auto r = seen.emplace(string(key, l), verts.size()); if (r.second) verts.push_back(v); to[k] = r.first->second; }
    for (int k = 0; k < nt; k++) { uint32_t a = to[ri[k * 3]], b = to[ri[k * 3 + 1]], c = to[ri[k * 3 + 2]]; if (a == b || b == c || a == c) continue; V3 p = verts[a].p, q = verts[b].p, r = verts[c].p; if (len(cross(q - p, r - p)) < 1e-8f) continue; if (len(p) < R - .015f && len(q) < R - .015f && len(r) < R - .015f) continue; tris.insert(tris.end(), {a, b, c}); } }
  auto list = [&](auto want) { vector<Tri> l; for (uint32_t k = 0; k < tris.size() / 3; k++) { const Vertex &a = verts[tris[k * 3]], &b = verts[tris[k * 3 + 1]], &c = verts[tris[k * 3 + 2]]; if (want(a, b, c)) l.push_back({a.p, b.p - a.p, c.p - a.p, k}); } return l; };
  world.build(list([&](const Vertex &a, const Vertex &, const Vertex &) { return !ghost[a.bone] && !(a.glow & 4); })); floors.build(list([&](const Vertex &a, const Vertex &b, const Vertex &c) { return a.floor || b.floor || c.floor; }));
  everything.build(list([&](const Vertex &a, const Vertex &, const Vertex &) { return !ghost[a.bone]; }));
  printf("%zu vertices, %zu triangles, %.1f s\n", verts.size(), tris.size() / 3, since()); fflush(stdout);
  vector<Tri> keepTris = world.t; vector<Vertex> first = verts; vector<uint32_t> firstTris = tris; // the BVH keeps pointing to these
  // `verts` and `tris` are read while tracing: refined copies live beside them
  vector<Vertex> fine = verts; vector<uint32_t> ft = tris; vector<V3> light(fine.size());
  // what stands in the ground or in a terrace takes the light of the line where it comes out
  auto foot = [&](V3 p, V3 n) {
    p = p + n * 4e-3f; V3 up = unit(p); if (dot(p, up) < R + .012f) p = up * (R + .012f);
    for (int k = 0; k < 4; k++) { float far = 1.2f; int t = floors.hit(p, up, far); if (t < 0 || dot(cross(floors.t[t].e1, floors.t[t].e2), up) <= 0) break; p = p + up * (far + .012f); }
    return p;
  };
  auto below = [&](const Vertex &v) { return char(len(foot(v.p, v.n) - v.p) > .04f); }; vector<char> low(fine.size()); // under a floor: nobody sees it, it needs no light of its own
  vector<char> sunk(fine.size()); // vertices that stick in another block: their light comes from their neighbours at the end
  auto bake = [&](const Vertex &v, uint32_t seed, int n, char &in) { float b; V3 c = gather(foot(v.p, v.n), v.n, n, seed, nullptr, nullptr, &b); in = b > .5f; return c; };
#pragma omp parallel for schedule(dynamic, 64)
  for (size_t k = 0; k < fine.size(); k++) { if (fine[k].floor > 250 || (fine[k].glow & 4)) light[k] = {.4f, .4f, .4f}; else light[k] = bake(fine[k], k, rays * 2, sunk[k]); low[k] = below(fine[k]); }
  printf("vertices lit, %.1f s\n", since()); fflush(stdout);
  unordered_map<uint64_t, char> settled;
  for (int pass = 0; pass < 7; pass++) {
    unordered_map<uint64_t, uint32_t> edge; vector<pair<uint32_t, uint32_t>> ends; auto key = [](uint32_t a, uint32_t b) { return a < b ? (uint64_t(a) << 32 | b) : (uint64_t(b) << 32 | a); };
    for (size_t k = 0; k < ft.size(); k += 3) for (int j = 0; j < 3; j++) { uint32_t a = ft[k + j], b = ft[k + (j + 1) % 3]; uint64_t e = key(a, b); if (edge.count(e) || settled.count(e)) continue; float l = len(fine[a].p - fine[b].p); if (l < shortest * 2 || (fine[a].glow & 4) || (fine[a].floor > 250 && fine[b].floor > 250) || (sunk[a] && sunk[b]) || (low[a] && low[b]) || (len(fine[a].p) < R - .01f && len(fine[b].p) < R - .01f)) { settled[e] = 1; continue; } edge[e] = ends.size(); ends.push_back({a, b}); }
    vector<Vertex> mid(ends.size()); vector<V3> ml(ends.size()); vector<char> cut(ends.size()), in(ends.size());
#pragma omp parallel for schedule(dynamic, 64)
    for (size_t k = 0; k < ends.size(); k++) { const Vertex &a = fine[ends[k].first], &b = fine[ends[k].second]; Vertex m = a; m.p = (a.p + b.p) * .5f; m.n = unit(a.n + b.n); m.floor = (a.floor + b.floor) / 2; mid[k] = m; V3 c = bake(m, 1000003u * (pass + 1) + k, rays, in[k]), e = (light[ends[k].first] + light[ends[k].second]) * .5f; ml[k] = c; float l = len(a.p - b.p), err = max(fabsf(eye(c.x) - eye(e.x)), max(fabsf(eye(c.y) - eye(e.y)), fabsf(eye(c.z) - eye(e.z)))); cut[k] = l > 1.8f || (in[k] || sunk[ends[k].first] || sunk[ends[k].second] ? l > .17f : err > eps * (l < .25f ? 1.6f : 1.f)); }
    vector<uint32_t> made(ends.size(), UINT32_MAX); size_t n = 0; for (size_t k = 0; k < ends.size(); k++) { if (cut[k]) { made[k] = fine.size(); fine.push_back(mid[k]); light.push_back(ml[k]); sunk.push_back(in[k]); low.push_back(below(mid[k])); n++; } else settled[key(ends[k].first, ends[k].second)] = 1; }
    vector<uint32_t> next; next.reserve(ft.size() * 3 / 2);
    for (size_t k = 0; k < ft.size(); k += 3) { uint32_t v[3] = {ft[k], ft[k + 1], ft[k + 2]}, m[3]; int c = 0; for (int j = 0; j < 3; j++) { auto it = edge.find(key(v[j], v[(j + 1) % 3])); m[j] = it == edge.end() ? UINT32_MAX : made[it->second]; c += m[j] != UINT32_MAX; }
      auto add = [&](uint32_t a, uint32_t b, uint32_t d) { next.insert(next.end(), {a, b, d}); };
      if (!c) { add(v[0], v[1], v[2]); continue; } if (c == 3) { add(v[0], m[0], m[2]); add(m[0], v[1], m[1]); add(m[2], m[1], v[2]); add(m[0], m[1], m[2]); continue; }
      int j = 0; while (m[j] == UINT32_MAX || (c == 2 && m[(j + 2) % 3] != UINT32_MAX)) j++; uint32_t a = v[j], b = v[(j + 1) % 3], d = v[(j + 2) % 3], ab = m[j], bd = m[(j + 1) % 3];
      if (c == 1) { add(a, ab, d); add(ab, b, d); } else { add(ab, b, bd); if (len(fine[a].p - fine[bd].p) < len(fine[ab].p - fine[d].p)) add(a, ab, bd), add(a, bd, d); else add(a, ab, d), add(ab, bd, d); } }
    ft.swap(next); printf("pass %d: %zu edges looked at, %zu split, %zu triangles, %.1f s\n", pass, ends.size(), n, ft.size() / 3, since()); fflush(stdout); if (!n) break;
  }
  for (int round = 0; round < 12; round++) { // the light of sunk vertices
    vector<V3> sum(fine.size(), V3{0, 0, 0}); vector<int> n(fine.size(), 0); bool any = false;
    for (size_t k = 0; k < ft.size(); k += 3) for (int j = 0; j < 3; j++) { uint32_t a = ft[k + j], b = ft[k + (j + 1) % 3]; if (sunk[a] && !sunk[b]) sum[a] = sum[a] + light[b], n[a]++; if (sunk[b] && !sunk[a]) sum[b] = sum[b] + light[a], n[b]++; }
    for (size_t k = 0; k < fine.size(); k++) if (n[k]) light[k] = sum[k] * (1.f / n[k]), sunk[k] = 0, any = true;
    if (!any) break;
  }
  { // drop what is under the ground, and vertices nobody uses; write
    vector<uint32_t> kept, to(fine.size(), UINT32_MAX); vector<Vertex> v2; vector<uint8_t> l2; for (size_t k = 0; k < ft.size(); k += 3) { if (len(fine[ft[k]].p) < R - .012f && len(fine[ft[k + 1]].p) < R - .012f && len(fine[ft[k + 2]].p) < R - .012f) continue; if (low[ft[k]] && low[ft[k + 1]] && low[ft[k + 2]]) continue; for (int j = 0; j < 3; j++) { uint32_t a = ft[k + j]; if (to[a] == UINT32_MAX) { to[a] = v2.size(); v2.push_back(fine[a]); for (float c : {light[a].x, light[a].y, light[a].z}) l2.push_back(uint8_t(min(255.f, eye(c) * 255 + .5f))); } kept.push_back(to[a]); } }
    f = fopen((out + ".mesh").c_str(), "wb"); int32_t h2[2] = {int(v2.size()), int(kept.size() / 3)}; fwrite(h2, 4, 2, f); put(f, v2); put(f, l2); put(f, kept); fclose(f); printf("mesh: %d vertices, %d triangles\n", h2[0], h2[1]); fflush(stdout);
  }
  { // the ground and the tops of terraces, hill, ponds
    vector<float> img(size_t(size) * size * 3, 0); vector<uint8_t> kind(size_t(size) * size, 0); vector<uint8_t> who(size_t(size) * size, 255);
    struct Spot { V3 p, n; int kind; }; // 0 the ground, 1 the top of something flat, 2 its edge (which has light of its own)
    auto spot = [&](float x, float y) {
      V3 d = direction(min(size - 1.f, max(0.f, x)), min(size - 1.f, max(0.f, y)), size), o = d * 30.f, down = d * -1.f; float far = 30 - R + .3f, u, v; int k = floors.hit(o, down, far, &u, &v); if (k < 0 || far > 30 - R) return Spot{d * R, d, 0};
      const Tri &t = floors.t[k]; const Vertex &a = first[firstTris[t.id * 3]], &b = first[firstTris[t.id * 3 + 1]], &c = first[firstTris[t.id * 3 + 2]]; float w = (a.floor * (1 - u - v) + b.floor * u + c.floor * v) / 255; V3 n = unit(a.n * (1 - u - v) + b.n * u + c.n * v); return Spot{o + down * far, n, w < .5f || dot(n, d) < .3f ? 2 : 1};
    };
    auto texel = [&](int x, int y) { // every texel is the mean of its surroundings, or the line where a block meets the ground gets teeth
      size_t at = size_t(y) * size + x; Spot mid = spot(x, y); uint16_t w = 65535; float open = 0, in; V3 c{0, 0, 0}; if (mid.kind < 2) c = gather(mid.p, mid.n, 48, at * 7 + 3, &open, &w, &in);
      kind[at] = mid.kind; if (open < 1.f) {
        int want = mid.kind == 1 ? 1 : 0, n = 0; c = {0, 0, 0}; const int M = 4;
        for (int j = 0; j < M; j++) for (int i = 0; i < M; i++) { Spot s = spot(x + (i - (M - 1) / 2.f) * .42f, y + (j - (M - 1) / 2.f) * .42f); if (s.kind != want) continue; uint16_t v; V3 e = gather(s.p, s.n, max(8, rays / (M * M)), at * 31 + j * M + i, &open, &v, &in); if (in > .3f) continue; c = c + e; n++; if (v != 65535 && w == 65535) w = v; }
        if (n) c = c * (1.f / n), kind[at] = mid.kind == 2 ? 3 : want; else kind[at] = 2; // 2: hidden, waits for its neighbours
      }
      img[at * 3] = c.x; img[at * 3 + 1] = c.y; img[at * 3 + 2] = c.z; who[at] = w > 254 ? 255 : w;
    };
    // a coarse net first; between its knots only where the light bends
    size_t worked = 0; const int S = 4;
    for (int s = S; s >= 1; s /= 2) {
#pragma omp parallel for schedule(dynamic, 2) reduction(+ : worked)
      for (int y = 0; y < size; y += s) for (int x = 0; x < size; x += s) {
        if (s < S && x % (2 * s) == 0 && y % (2 * s) == 0) continue;
        if (s < S) {
          int dx = x % (2 * s) ? s : 0, dy = y % (2 * s) ? s : 0, n = 0; bool same = true; V3 lo{9, 9, 9}, hi{0, 0, 0}, sum{0, 0, 0}; int first_ = -1; size_t last = 0;
          for (int j = -1; j <= 1 && same; j += 2) for (int i = -1; i <= 1 && same; i += 2) { int a = x + i * dx, b = y + j * dy; if (a < 0 || b < 0 || a >= size || b >= size) { same = false; break; } size_t q = size_t(b) * size + a; if (first_ < 0) first_ = kind[q]; if (kind[q] > 1 || kind[q] != first_) { same = false; break; } V3 v{img[q * 3], img[q * 3 + 1], img[q * 3 + 2]}; Bvh::grow(lo, hi, v); sum = sum + v; n++; last = q; }
          if (same && max(eye(hi.x) - eye(lo.x), max(eye(hi.y) - eye(lo.y), eye(hi.z) - eye(lo.z))) < .016f && spot(x, y).kind == first_) { size_t at = size_t(y) * size + x; V3 c = sum * (1.f / n); img[at * 3] = c.x; img[at * 3 + 1] = c.y; img[at * 3 + 2] = c.z; kind[at] = first_; who[at] = who[last]; continue; }
        }
        texel(x, y); worked++;
      }
    }
    printf("%.1f %% of the map traced\n", worked * 100. / size / size);
    printf("map traced, %.1f s\n", since()); fflush(stdout);
    for (int round = 0; round < 40; round++) { // what lies hidden takes the light of what lies beside it, so that no darkness leaks out
      vector<size_t> fill; vector<V3> what; for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) { size_t at = size_t(y) * size + x; if (kind[at] != 2) continue; V3 s{0, 0, 0}; int n = 0; for (int pass = 0; pass < 2 && !n; pass++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int a = min(size - 1, max(0, x + i)), b = min(size - 1, max(0, y + j)); size_t q = size_t(b) * size + a; if (pass ? kind[q] == 1 : kind[q] == 0 || kind[q] == 3) s = s + V3{img[q * 3], img[q * 3 + 1], img[q * 3 + 2]}, n++; } if (n) fill.push_back(at), what.push_back(s * (1.f / n)); }
      for (size_t k = 0; k < fill.size(); k++) { kind[fill[k]] = 3; img[fill[k] * 3] = what[k].x; img[fill[k] * 3 + 1] = what[k].y; img[fill[k] * 3 + 2] = what[k].z; } if (fill.empty()) break; }
    f = fopen((out + ".map").c_str(), "wb"); fwrite(&size, 4, 1, f); put(f, img); put(f, who); fclose(f); printf("map written, %.1f s\n", since()); fflush(stdout);
  }
  { // where one can walk: height of the floor, and the distance to the next thing in the way
    const int W = 512; vector<float> height(W * W, 0); vector<uint8_t> shut(W * W, 0);
#pragma omp parallel for schedule(dynamic, 4)
    for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) {
      // five looks at every cell: a ray that slips through a seam of the mesh must not dig a hole
      array<pair<float, bool>, 5> looks; int l_ = 0; for (auto [ox, oy] : {pair<float, float>{0, 0}, {.27f, .13f}, {-.13f, .27f}, {-.27f, -.13f}, {.13f, -.27f}}) {
      V3 d = direction(min(W - 1.f, max(0.f, x + ox)), min(W - 1.f, max(0.f, y + oy)), W), o = d * 30.f, down = d * -1.f; struct S { float r; int step; uint8_t walk; float up; }; vector<S> s;
      everything.all(o, down, 30 - R + .05f, [&](uint32_t k, float w, float, float) { const Tri &t = everything.t[k]; const Vertex &v = first[firstTris[t.id * 3]]; V3 n = unit(cross(t.e1, t.e2)); s.push_back({30 - w, dot(n, d) > 0 ? 1 : -1, v.walk, dot(n, d)}); });
      sort(s.begin(), s.end(), [](const S &a, const S &b) { return a.r > b.r; }); // from outside inwards
      // spans that are filled by something solid, and tops one could stand on. walk: 0 solid, 1 floor, 2 stairs, 3 water, 4 curb, 5 nothing
      vector<pair<float, float>> full; vector<pair<float, uint8_t>> tops; tops.push_back({R, 1}); int deep = 0; float begin = 0; for (auto &q : s) { if (q.walk == 5) continue; if (q.walk == 0) { if (q.step > 0 && deep++ == 0) begin = q.r; if (q.step < 0 && deep > 0 && --deep == 0) full.push_back({q.r, begin}); } else if (q.step > 0 && q.up > .3f) tops.push_back({q.r, q.walk}); } if (deep > 0) full.push_back({R - 1, begin});
      sort(tops.begin(), tops.end(), [](auto &a, auto &b) { return a.first > b.first; }); bool ok = false; float h = R;
      for (auto &t : tops) { bool free = t.second != 3 && t.second != 4; for (auto &q : full) if (q.second > t.first + .13f && q.first < t.first + 1.03f) free = false; if (t.second == 3 || t.second == 4) { h = t.first; ok = false; break; } if (free) { h = t.first; ok = true; break; } h = t.first; }
      looks[l_++] = {h - R, ok}; }
      sort(looks.begin(), looks.end()); height[y * W + x] = looks[2].first; int open = 0; for (auto &q : looks) open += q.second; shut[y * W + x] = open < 3;
    }
    { vector<float> h = height; for (int y = 1; y < W - 1; y++) for (int x = 1; x < W - 1; x++) { // a hole of a single cell is no hole
      float own = h[y * W + x]; array<float, 8> n; int k = 0, low = 0, open = 0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) if (i || j) { size_t q = size_t(y + j) * W + x + i; n[k++] = h[q]; low += h[q] < own + .1f; open += !shut[q]; } sort(n.begin(), n.end());
      if (low <= 1 && own < n[4] - .15f) height[y * W + x] = n[4], shut[y * W + x] = open < 5; } }
    // edges too high to step over
    vector<uint8_t> edge = shut; for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int a = x + i, b = y + j; if (a < 0 || b < 0 || a >= W || b >= W) continue; if (!shut[y * W + x] && !shut[b * W + a] && height[y * W + x] - height[b * W + a] > .34f) edge[y * W + x] = edge[b * W + a] = 1; }
    vector<V3> pos(W * W); for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) pos[y * W + x] = direction(x, y, W) * R; // distance through a grid of cells
    const float C = .5f; auto cell = [&](V3 p) { return (uint64_t(int(floorf(p.x / C)) + 512) << 40) | (uint64_t(int(floorf(p.y / C)) + 512) << 20) | uint64_t(int(floorf(p.z / C)) + 512); };
    auto border = [&](int k) { int x = k % W, y = k / W; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { int a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < W && b < W && edge[b * W + a] != edge[k]) return true; } return false; };
    unordered_map<uint64_t, vector<int>> grid[2]; for (int k = 0; k < W * W; k++) if (border(k)) grid[edge[k]][cell(pos[k])].push_back(k);
    vector<float> dist(W * W);
#pragma omp parallel for schedule(dynamic, 512)
    for (int k = 0; k < W * W; k++) { V3 p = pos[k]; float best = 1.6f; const auto &g = grid[edge[k] ? 0 : 1]; int m = 4; for (int i = -m; i <= m; i++) for (int j = -m; j <= m; j++) for (int l = -m; l <= m; l++) { auto it = g.find(cell({p.x + i * C, p.y + j * C, p.z + l * C})); if (it != g.end()) for (int q : it->second) best = min(best, len(pos[q] - p)); } dist[k] = edge[k] ? -best : best; }
    f = fopen((out + ".walk").c_str(), "wb"); fwrite(&W, 4, 1, f); put(f, height); put(f, dist); fclose(f); printf("walk written, %.1f s\n", since());
  }
}
