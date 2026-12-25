// Grows the land. Ridges are drawn by hand as lines on a map; rivers then cut them (stream power, solved
// implicitly from the plain upwards, as in Braun & Willett 2013), hard and soft layers of lava break the slopes
// into steps, and millions of rain drops carve the gullies and carry the gravel down.
//   terrain <out dir>   writes land.f32 (16 km), near.f32 (2.6 km around the camera), and flow maps for both.
#include "common.h"

struct Pt { float x, z, h, w; };
typedef std::vector<Pt> Ridge;
static const std::vector<Ridge> RIDGES = {
  // A: the black mountain on the left, running out towards the middle, with two ribs towards us
  {{-3600, 200, 1100, 1900}, {-1900, 800, 980, 1350}, {-1000, 1130, 860, 880}, {-640, 1310, 575, 620}, {-400, 1490, 275, 390}, {-265, 1640, 110, 210}},
  {{-1000, 1130, 740, 520}, {-760, 860, 430, 380}, {-560, 640, 150, 240}},
  {{-640, 1310, 470, 330}, {-470, 1060, 220, 250}, {-370, 900, 60, 150}},
  // S: the shoulder the camera stands on
  {{-1500, 300, 520, 800}, {-650, 60, 250, 430}, {-220, -10, 165, 240}, {-30, 10, 132, 130}, {40, 40, 112, 90}},
  // B: right, three kilometres off
  {{5200, 1900, 1100, 1900}, {3000, 2700, 1080, 1300}, {2050, 2980, 980, 1050}, {1500, 3160, 700, 780}, {1080, 3300, 380, 560}, {760, 3420, 140, 330}, {560, 3500, 30, 160}},
  // C: left again, behind A
  {{-3600, 3900, 1250, 1700}, {-1800, 4450, 1200, 1300}, {-900, 4700, 960, 1000}, {-330, 4900, 640, 760}, {80, 5060, 330, 520}, {400, 5200, 90, 300}},
  // D: right, half hidden in the air
  {{5200, 5600, 1500, 2000}, {2700, 6400, 1420, 1500}, {1850, 6800, 1050, 1100}, {1300, 7100, 640, 800}, {920, 7350, 240, 480}},
  // E: the end of the valley
  {{-5200, 8700, 1500, 2400}, {-1700, 10200, 1700, 2100}, {-300, 11000, 1320, 1500}, {700, 11600, 1080, 1400}, {1700, 12000, 1500, 1800}, {4200, 11800, 1800, 2400}, {7000, 10500, 1800, 2400}},
};

static float design(float x, float z) {
  // bend the map a little, so that no line stays straight
  float wx = x + 170 * fbm(x / 1500, z / 1500, 5, 3) + 75 * fbm(x / 420, z / 420, 6, 4);
  float wz = z + 170 * fbm(x / 1500, z / 1500, 7, 3) + 75 * fbm(x / 420, z / 420, 8, 4);
  float best = 0;
  for (auto& r : RIDGES) for (size_t i = 0; i + 1 < r.size(); i++) {
    const Pt &a = r[i], &b = r[i + 1];
    float ex = b.x - a.x, ez = b.z - a.z, t = sat(((wx - a.x) * ex + (wz - a.z) * ez) / (ex * ex + ez * ez));
    float d = std::hypot(wx - a.x - t * ex, wz - a.z - t * ez), w = mixf(a.w, b.w, t), hh = mixf(a.h, b.h, t);
    float f = std::max(0.f, 1 - d / w);
    best = std::max(best, hh * f * (0.62f + 0.38f * f));
  }
  return best;
}

/** Layers of old lava: 1 is hard rock that stands as a cliff, 0 is soft and forms a ledge. */
static float hard(float h, float x, float z) {
  float y = h + 26 * fbm(x / 900, z / 900, 41, 3) + 0.035f * x - 0.02f * z;
  float a = gnoise(y / 34, 0.37f, 42), b = gnoise(y / 13, 9.1f, 43);
  return sstep(-0.12f, 0.16f, a + 0.45f * b);
}

static void streamPower(Grid& g, const std::vector<float>& U, const std::vector<uint8_t>& base, int iters, float dt, float K, float steep, uint32_t seed, std::vector<float>& area) {
  const int n = g.n; const size_t N = (size_t)n * n;
  std::vector<int> rec(N), order; order.reserve(N);
  std::vector<float> fill(N); std::vector<uint8_t> seen(N); area.assign(N, 0);
  typedef std::pair<float, int> P;
  const int di[8] = {1, -1, 0, 0, 1, 1, -1, -1}, dj[8] = {0, 0, 1, -1, 1, -1, 1, -1};
  for (int it = 0; it < iters; it++) {
    order.clear(); std::fill(seen.begin(), seen.end(), 0);
    std::vector<P> box; box.reserve(N / 4);
    std::priority_queue<P, std::vector<P>, std::greater<P>> pq(std::greater<P>(), std::move(box));
    for (size_t c = 0; c < N; c++) if (base[c]) { fill[c] = g.h[c]; rec[c] = (int)c; seen[c] = 1; pq.push({fill[c], (int)c}); }
    while (!pq.empty()) {
      int c = pq.top().second; pq.pop(); order.push_back(c);
      int i = c % n, j = c / n;
      for (int k = 0; k < 8; k++) {
        int a = i + di[k], b = j + dj[k]; if (a < 0 || b < 0 || a >= n || b >= n) continue;
        int m = b * n + a; if (seen[m]) continue;
        seen[m] = 1; fill[m] = std::max(g.h[m], fill[c] + 1e-3f); rec[m] = c; pq.push({fill[m], m});
      }
    }
#pragma omp parallel for schedule(dynamic, 16)
    for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
      int c = j * n + i; if (base[c]) continue;
      float bestS = 0; int bestC = rec[c];
      for (int k = 0; k < 8; k++) {
        int a = i + di[k], b = j + dj[k]; if (a < 0 || b < 0 || a >= n || b >= n) continue;
        int m = b * n + a; if (fill[m] >= fill[c]) continue;
        float s = (fill[c] - fill[m]) / (k < 4 ? 1.f : 1.41421f) * (0.8f + 0.4f * h01(c, k, seed)); // a little chance, against rivers that only know eight directions
        if (s > bestS) { bestS = s; bestC = m; }
      }
      rec[c] = bestC;
    }
    const float cell = g.dx * g.dx;
    for (size_t c = 0; c < N; c++) area[c] = cell;
    for (size_t q = order.size(); q-- > 0;) { int c = order[q]; if (rec[c] != c) area[rec[c]] += area[c]; }
    for (int c : order) {
      if (base[c]) continue;
      int r = rec[c], i = c % n, j = c / n, a = r % n, b = r / n;
      float dist = g.dx * ((a != i && b != j) ? 1.41421f : 1.f);
      float F = K * std::sqrt(area[c]) * dt / dist;
      float h = (g.h[c] + U[c] * dt + F * g.h[r]) / (1 + F);
      float lim = mixf(0.62f, steep, hard(h, g.wx(i), g.wz(j)));
      g.h[c] = std::min(h, g.h[r] + dist * lim);
    }
  }
}

struct Rain { float inertia = 0.06f, capacity = 0.05f, deposit = 0.25f, erode = 0.35f, evaporate = 0.012f, gravity = 3; int life = 110, radius = 3; float layers = 0.7f; };
static void rain(Grid& g, size_t drops, Rain p, uint32_t seed, std::vector<float>& flow, std::vector<float>& gravel) {
  const int n = g.n; const float inv = 1 / g.dx;
  if (flow.size() != g.h.size()) flow.assign(g.h.size(), 0);
  if (gravel.size() != g.h.size()) gravel.assign(g.h.size(), 0);
  struct B { int i, j; float w; }; std::vector<B> brush; float tot = 0;
  for (int j = -p.radius; j <= p.radius; j++) for (int i = -p.radius; i <= p.radius; i++) { float w = p.radius + 0.5f - std::hypot((float)i, (float)j); if (w > 0) { brush.push_back({i, j, w}); tot += w; } }
  for (auto& b : brush) b.w /= tot;
  for (auto& h : g.h) h *= inv; // work in units of one cell, so slopes are real slopes
#pragma omp parallel for schedule(dynamic, 4096)
  for (size_t d = 0; d < drops; d++) {
    float x = 4 + h01((int)d, 1, seed) * (n - 9), y = 4 + h01((int)d, 2, seed) * (n - 9), dx = 0, dy = 0, speed = 1, water = 1, load = 0;
    for (int l = 0; l < p.life; l++) {
      int i = (int)x, j = (int)y; float u = x - i, v = y - j; float* q = &g.h[(size_t)j * n + i];
      float gx = (q[1] - q[0]) * (1 - v) + (q[n + 1] - q[n]) * v, gy = (q[n] - q[0]) * (1 - u) + (q[n + 1] - q[1]) * u;
      float h = (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[n] * (1 - u) + q[n + 1] * u) * v;
      dx = dx * p.inertia - gx * (1 - p.inertia); dy = dy * p.inertia - gy * (1 - p.inertia);
      float m = std::hypot(dx, dy); if (m < 1e-6f) break;
      dx /= m; dy /= m; x += dx; y += dy;
      if (x < 4 || y < 4 || x > n - 6 || y > n - 6) break;
      int i2 = (int)x, j2 = (int)y; float u2 = x - i2, v2 = y - j2; const float* r = &g.h[(size_t)j2 * n + i2];
      float h2 = (r[0] * (1 - u2) + r[1] * u2) * (1 - v2) + (r[n] * (1 - u2) + r[n + 1] * u2) * v2, dh = h2 - h;
      float cap = std::max(-dh * speed * water * p.capacity, 0.0004f);
      flow[(size_t)j * n + i] += water;
      if (load > cap || dh > 0) {
        float s = dh > 0 ? std::min(dh, load) : (load - cap) * p.deposit; load -= s;
        q[0] += s * (1 - u) * (1 - v); q[1] += s * u * (1 - v); q[n] += s * (1 - u) * v; q[n + 1] += s * u * v;
        gravel[(size_t)j * n + i] += s;
      } else {
        float soft = 1 - p.layers * hard(h * g.dx, g.wx(i), g.wz(j));
        float s = std::min((cap - load) * p.erode * soft, -dh); load += s;
        for (auto& b : brush) g.h[(size_t)(j + b.j) * n + i + b.i] -= s * b.w;
      }
      speed = std::sqrt(std::max(0.f, speed * speed - dh * p.gravity)); speed = std::min(speed, 9.f); water *= 1 - p.evaporate;
    }
  }
  for (auto& h : g.h) h *= g.dx;
}

static Grid finer(const Grid& a, int n, float x, float z, float s) {
  Grid b(n, x, z, s);
#pragma omp parallel for
  for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) b.at(i, j) = a.bicubic(b.wx(i), b.wz(j));
  return b;
}

int main(int argc, char** argv) {
  std::string out = argc > 1 ? argv[1] : "."; bool quick = argc > 2; double t0 = now();
  const float X = -8000, Z = -1200, SIZE = 16000;
  Grid g(512, X, Z, SIZE); std::vector<float> area;
  auto uplift = [&](Grid& g, std::vector<float>& U, std::vector<uint8_t>& base, float years, bool first) {
    U.resize(g.h.size()); base.resize(g.h.size());
#pragma omp parallel for
    for (int j = 0; j < g.n; j++) for (int i = 0; i < g.n; i++) {
      float x = g.wx(i), z = g.wz(j), d = design(x, z); size_t c = (size_t)j * g.n + i;
      base[c] = d < 3; U[c] = d / years * (1 + 0.5f * fbm(x / 700, z / 700, 11, 4));
      if (first) g.h[c] = base[c] ? 0 : 0.25f * d + 6 * gnoise(x / 90, z / 90, 12) + 5 * h01(i, j, 13);
      else if (base[c]) g.h[c] = 0;
    }
  };
  std::vector<float> U; std::vector<uint8_t> base;
  // the whole range: coarse first, then finer valleys inside the big ones
  uplift(g, U, base, 1000, true);
  streamPower(g, U, base, quick ? 60 : 160, 1000.f / (quick ? 60 : 160) * 1.6f, 0.0021f, 1.9f, 1, area);
  fprintf(stderr, "%5.1fs rivers 512\n", now() - t0);
  g = finer(g, 1024, X, Z, SIZE); for (size_t c = 0; c < g.h.size(); c++) g.h[c] += 3 * (h01((int)c, 0, 21) - 0.5f);
  uplift(g, U, base, 1000, false);
  streamPower(g, U, base, quick ? 10 : 45, 6, 0.0021f, 2.1f, 2, area);
  fprintf(stderr, "%5.1fs rivers 1024\n", now() - t0);
  if (!quick) {
    g = finer(g, 2048, X, Z, SIZE); for (size_t c = 0; c < g.h.size(); c++) g.h[c] += 2 * (h01((int)c, 0, 22) - 0.5f);
    uplift(g, U, base, 1000, false);
    streamPower(g, U, base, 16, 5, 0.0021f, 2.3f, 3, area);
    fprintf(stderr, "%5.1fs rivers 2048\n", now() - t0);
  }
  Grid A = g; for (size_t c = 0; c < area.size(); c++) A.h[c] = std::log2(area[c]); A.save(out + "/area.f32");

  std::vector<float> flow, gravel; Rain p;
  int n0 = quick ? 1024 : 4096;
  g = finer(g, 2048, X, Z, SIZE); p.radius = 3; rain(g, quick ? 400000 : 2500000, p, 31, flow, gravel);
  fprintf(stderr, "%5.1fs rain 2048\n", now() - t0);
  g = finer(g, n0, X, Z, SIZE);
#pragma omp parallel for
  for (int j = 0; j < g.n; j++) for (int i = 0; i < g.n; i++) {
    float x = g.wx(i), z = g.wz(j), h = g.at(i, j), k = sstep(4, 60, h);
    g.at(i, j) += k * (7 * (ridged(x / 85 + 0.2f * gnoise(x / 40, z / 40, 3), z / 85, 51, 4) - 0.45f) + 1.2f * gnoise(x / 11, z / 11, 52));
  }
  flow.clear(); gravel.clear(); p.radius = 2; p.life = 140; rain(g, quick ? 300000 : 7000000, p, 32, flow, gravel);
  fprintf(stderr, "%5.1fs rain %d\n", now() - t0, n0);
  g.save(out + "/land.f32");
  { Grid f = g; f.h = flow; blur(f.h, f.n, 1); for (auto& v : f.h) v = std::log2(1 + v); f.save(out + "/land-flow.f32"); }

  // the mountain we stand on, one step finer
  Grid m = finer(g, quick ? 1024 : 2048, -2060, -160, 2560);
#pragma omp parallel for
  for (int j = 0; j < m.n; j++) for (int i = 0; i < m.n; i++) {
    float x = m.wx(i), z = m.wz(j), h = m.at(i, j), k = sstep(3, 40, h);
    m.at(i, j) += k * (2.6f * (ridged(x / 24 + 0.3f * gnoise(x / 14, z / 14, 4), z / 24, 61, 4) - 0.45f) + 0.5f * gnoise(x / 3.4f, z / 3.4f, 62));
  }
  flow.clear(); gravel.clear(); p.radius = 2; p.life = 180; p.capacity = 0.045f; rain(m, quick ? 400000 : 4500000, p, 33, flow, gravel);
  m.save(out + "/near.f32");
  { Grid f = m; f.h = flow; blur(f.h, f.n, 1); for (auto& v : f.h) v = std::log2(1 + v); f.save(out + "/near-flow.f32"); }
  fprintf(stderr, "%5.1fs done\n", now() - t0);
}
