// Paints the land as seen from one point, once and carefully: soft light of a white sky with real horizons,
// wet rock, moss, snow, black sand, water that mirrors. The page adds air, mist, fire and everything that moves.
//   render <out dir> <pixels per degree> <samples> <front|back> [az0 az1 el0 el1]
// Two layers, so that the page can move the eye a little: the ledge with the person, and the land behind it.
// Writes front.f32 or back.f32: per pixel r g b (linear, without air), distance over ground, water, wind, coverage.
#include <cstring>
#include "common.h"

static const float EYE = 134.5f, DEG = 0.017453293f;
static Grid L0, L1, F0, F1, C0, C1, L2;
static const V3 MAN = {-2.75f, 0, 45.0f}; // where the person stands

static float hard(float h, float x, float z) {
  float y = h + 26 * fbm(x / 900, z / 900, 41, 3) + 0.035f * x - 0.02f * z;
  return sstep(-0.12f, 0.16f, gnoise(y / 34, 0.37f, 42) + 0.45f * gnoise(y / 13, 9.1f, 43));
}

// ---------------------------------------------------------------- shape

static float massif(float x, float z) {
  float a = L0.bicubic(x, z), e = L1.inset(x, z);
  if (e > 0) a = mixf(a, L1.bicubic(x, z), sstep(0, 160, e));
  return a;
}

/** Rock below the size of a grid cell: lava in layers, broken edges. foot = size of a pixel there. */
static float broken(float x, float z, float h, float foot) {
  float k = sstep(3, 26, h);
  if (k <= 0) return h;
  float y = h + 9 * gnoise(x / 150, z / 150, 71) + 2.2f * gnoise(x / 29, z / 29, 72);
  for (float T : {19.f, 7.3f}) if (T > foot * 2) {
    float u = y / T + 0.75f * gnoise(y / (T * 2.3f), x / 900, 74), f = u - std::floor(u), g = f * f * f * (f * (f * 6 - 15) + 10); // no two layers equally thick
    h += k * 0.55f * T * (g - f) * sstep(-0.10f, 0.45f, gnoise(x / (T * 14), z / (T * 14), 73) + 0.3f * gnoise(y / (T * 1.7f), 3.3f, 75)) * sstep(2, 5, T / foot);
  }
  float amp = 0;
  for (int o = 0; o < 5; o++) {
    float L = 21.f / std::pow(2.1f, (float)o), w = sstep(1.6f, 4, L / foot);
    if (w <= 0) break;
    float n = 1 - std::fabs(gnoise(x / L + 0.35f * amp, z / L, 80 + o)); amp = n;
    h += k * w * 0.085f * L * (n * n - 0.4f);
  }
  return h;
}

static float edgeZ(float x) { // where the ground under our feet ends
  float e = 49.5f + (x < -6 ? 0.42f * (-x - 6) : 0) - 5.5f * sstep(-0.5f, 2.5f, x) - 3.0f * sstep(4, 14, x) + 7 * sstep(15, 28, x);
  e += 1.9f * gnoise(x / 6.5f, 1.3f, 101) + 0.8f * gnoise(x / 1.9f, 4.3f, 102);
  float d = (x - MAN.x + 0.6f) / 3.3f; return mixf(e, MAN.z + 1.1f, std::exp(-d * d)); // the person stands on the very tip
}
static float profile(float x) { // its height from left to right
  static const float X[] = {-95, -60, -40, -26, -13.5f, -7, -3.8f, -0.9f, 0.9f, 2.2f, 7.3f, 12.4f, 20, 29, 42, 95}, Y[] = {158, 145, 138.2f, 132.8f, 128.4f, 125.75f, 125.1f, 124.5f, 123.8f, 123.3f, 122.8f, 122.5f, 123.2f, 124.7f, 126.5f, 132};
  int i = 0; while (i < 14 && x > X[i + 1]) i++;
  float t = sat((x - X[i]) / (X[i + 1] - X[i])), d = X[i + 1] - X[i], m0 = i ? (Y[i + 1] - Y[i - 1]) / (X[i + 1] - X[i - 1]) : (Y[1] - Y[0]) / d, m1 = i < 14 ? (Y[i + 2] - Y[i]) / (X[i + 2] - X[i]) : (Y[15] - Y[14]) / d;
  float t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * d * m0 + (3 * t2 - 2 * t3) * Y[i + 1] + (t3 - t2) * d * m1;
}
struct Near { float h, moss, gap, pool; };
static const float POOLS[][5] = {{21.5f, 33.0f, 1.7f, 0.8f, 0.2f}};
/** The ledge: slabs of old lava lying on each other, broken, with cushions of moss. foot = size of a pixel there. */
static Near ledge(float x, float z, float foot) {
  float e = edgeZ(x) - z, y = profile(x) + 0.75f * gnoise(x / 15, z / 15, 103) + 0.42f * gnoise(x / 6.3f, z / 6.3f, 104);
  { float kx = x - MAN.x, kz = z - MAN.z; y += 0.85f * std::exp(-(kx * kx / 5 + kz * kz / 14)); }
  float wx = x + 0.50f * gnoise(x / 2.3f, z / 2.3f, 110) + 0.13f * gnoise(x / 0.55f, z / 0.55f, 111);
  float wz = z + 0.50f * gnoise(x / 2.3f, z / 2.3f, 112) + 0.13f * gnoise(x / 0.55f, z / 0.55f, 113);
  // slabs: the ground descends in low steps with broken rims
  float s = y + 0.055f * wx - 0.075f * wz + 0.30f * gnoise(wx / 4.1f, wz / 4.1f, 105) + 0.07f * gnoise(wx / 0.8f, wz / 0.8f, 106);
  float rim = 0;
  { const float T = 0.62f; float u = s / T, f = u - std::floor(u), g = sstep(0.36f, 0.64f, f), on = sstep(-0.35f, 0.2f, gnoise(x / 9, z / 9, 107)); y += on * 0.92f * T * (g - f); rim = on * sstep(0.30f, 0.40f, f) * sstep(0.66f, 0.56f, f); }
  if (e < 0) y -= -e * 1.7f + 1.8f * (1 - std::exp(e * 0.9f));

  float mask = 0.5f + 0.62f * gnoise(x / 8.5f, z / 8.5f, 114) + 0.30f * gnoise(x / 2.6f, z / 2.6f, 115) + 0.16f * gnoise(x / 0.7f, z / 0.7f, 117);
  mask += 0.20f * sstep(-6, -20, x) * sstep(24, 34, z) - 0.40f * sstep(29, 21, z) + 0.16f * sstep(9, 19, x) - 0.34f * sstep(37, 24, z) * sstep(17, 6, std::fabs(x)) - 0.62f * sstep(41.5f, 36, z) * sstep(12, 6, std::fabs(x - 1.5f)) - 0.30f * sstep(3.5f, 0, e) - 0.5f * rim;
  float moss = sstep(0.52f, 0.66f, mask), h = 0, gap = 0;
  { // long blocks, some of their joints open
    Cell c = worley(wx / 5.2f + 0.10f * wz, wz / 2.3f, 120); float r = ((c.id >> 5) & 255) / 255.f, tx = ((c.id >> 13) & 255) / 255.f - 0.5f, tz = ((c.id >> 21) & 255) / 255.f - 0.5f;
    float joint = (1 - sstep(0, 0.05f, c.f2 - c.f1)) * sstep(-0.25f, 0.25f, gnoise(x / 3.7f, z / 3.7f, 121));
    h += 0.24f * (r + 1.3f * (tx * (wx / 5.2f + 0.10f * wz - c.cx) + tz * (wz / 2.3f - c.cy))) - 0.20f * joint * (1 - 0.8f * moss); gap = joint * (1 - 0.5f * moss);
  }
  { // the skin of the lava: shallow folds
    float f = gnoise(wx / 1.5f + 1.2f * gnoise(wx / 3, wz / 3, 124), wz / 0.55f, 125), k = std::fabs(gnoise(wx / 0.62f, wz / 0.41f, 129)); h += (0.045f * f - 0.050f * (1 - k) * (1 - k) * (1 - k)) * (1 - moss);
    if (foot < 0.09f) h -= 0.018f * std::pow(1 - std::fabs(gnoise(wx / 0.19f, wz / 0.15f, 132)), 4.f) * (1 - moss);
  }
  float grit = sstep(0.12f, 0.42f, gnoise(x / 4.4f, z / 4.4f, 126) + 0.35f * gnoise(x / 1.1f, z / 1.1f, 127));
  struct S { float L, a; uint32_t s; }; static const S sizes[3] = {{0.95f, 0.13f, 122}, {0.40f, 0.085f, 128}, {0.17f, 0.04f, 123}};
  for (auto& q : sizes) { // cushions where there is moss, stones where there is grit
    float w = sstep(1.2f, 3, q.L / foot); if (w <= 0) break;
    Cell c = worley(wx / q.L, wz / q.L, q.s); float r = ((c.id >> 5) & 255) / 255.f, dome = std::max(0.f, 1 - c.f1 * c.f1 * 2.2f), edge = sstep(0, 0.30f, c.f2 - c.f1);
    float stone = grit * (r > 0.45f ? 1.f : 0.25f) * (q.L < 0.9f ? 1.f : 0.35f) * (1 - moss);
    h += w * q.a * (moss * (0.75f * dome + 0.35f * r) * mixf(0.6f, 1, edge) + stone * dome * edge * (0.5f + r)); gap = std::max(gap, w * (1 - edge) * (0.55f * moss + 0.65f * stone));
  }
  h += 0.09f * moss; // it lies on top
  if (foot < 0.12f) h += (0.004f + 0.016f * moss) * gnoise(x / 0.10f, z / 0.10f, 131);
  if (foot < 0.05f) h += (0.001f + 0.010f * moss) * gnoise(x / 0.043f, z / 0.043f, 130);
  float pool = 0; // rain that stayed
  for (auto& p : POOLS) { float dx = wx - p[0], dz = wz - p[1] - p[4] * dx, q = 1 - std::hypot(dx / p[2], dz / p[3]) + 0.22f * gnoise(x / 0.9f, z / 0.9f, 118); pool = std::max(pool, sstep(0, 0.10f, q)); }
  return {y + h * (1 - pool) - 0.10f * pool, moss * (1 - pool), std::max(gap, rim * 0.5f) * (1 - pool), pool};
}
static bool FRONT = false;

static float height(float x, float z, float foot) {
  if (FRONT) return ledge(x, z, foot).h;
  float h = massif(x, z);
  float r = std::hypot(x, z);
  if (r < 420) h = std::min(h, 96 + 0.05f * r + sstep(120, 420, r) * 400); // nothing may stand up right behind the ledge
  if (!(h < 2 && r > 300)) h = broken(x, z, h, foot);
  return h;
}

// ---------------------------------------------------------------- light

static const int DIRN = 16, LV = 5;
struct Horizon { int n; float x0, z0, dx; std::vector<uint8_t> a;
  void sample(float x, float z, float* out) const { // 0..1 = 0..90 degrees
    float u = clampf((x - x0) / dx, 0, n - 1.001f), v = clampf((z - z0) / dx, 0, n - 1.001f); int i = (int)u, j = (int)v; float fu = u - i, fv = v - j;
    const uint8_t *p = &a[((size_t)j * n + i) * DIRN], *q = p + (size_t)n * DIRN;
    float a0 = (1 - fu) * (1 - fv) / 255, a1 = fu * (1 - fv) / 255, a2 = (1 - fu) * fv / 255, a3 = fu * fv / 255;
    for (int d = 0; d < DIRN; d++) out[d] = p[d] * a0 + p[d + DIRN] * a1 + q[d] * a2 + q[d + DIRN] * a3;
  }
};
static Horizon H0, H1, H2;
static Horizon horizons(const Grid& g) {
  Horizon H{g.n, g.x0, g.z0, g.dx, std::vector<uint8_t>((size_t)g.n * g.n * DIRN)};
  std::vector<float> steps; for (float s = 1; s < g.n * 0.3f; s = std::max(s + 1, s * 1.27f)) steps.push_back(s);
#pragma omp parallel for schedule(dynamic, 16)
  for (int j = 0; j < g.n; j++) for (int d = 0; d < DIRN; d++) {
    float az = (d + 0.5f) * 6.2831853f / DIRN, cx = std::sin(az), cz = std::cos(az);
    for (int i = 0; i < g.n; i++) {
      float h = g.at(i, j), best = 0, jit = 0.82f + 0.36f * h01(i, j, 7 + d);
      for (float s : steps) {
        float u = i + cx * s * jit, v = j + cz * s * jit; if (u < 0 || v < 0 || u >= g.n - 1 || v >= g.n - 1) break;
        int a = (int)u, b = (int)v; float fu = u - a, fv = v - b; const float* p = &g.h[(size_t)b * g.n + a];
        float q = mixf(mixf(p[0], p[1], fu), mixf(p[g.n], p[g.n + 1], fu), fv);
        best = std::max(best, (q - h) / (s * jit * g.dx));
      }
      H.a[((size_t)j * g.n + i) * DIRN + d] = (uint8_t)std::min(255.f, std::atan(best) / 1.5707963f * 255 + 0.5f);
    }
  }
  return H;
}
static const V3 KEY = norm({0.72f, 0.60f, 0.42f}); // the bright place in the clouds: right, behind the far ridges
static V3 sky(V3 d) {
  float up = std::max(0.f, d.y), k = std::max(0.f, dot(d, KEY));
  V3 c = V3{0.66f, 0.72f, 0.78f} * (0.62f + 0.38f * up);
  return c + V3{1.0f, 0.985f, 0.94f} * (1.15f * std::pow(k, 9.f) + 0.30f * std::pow(k, 2.5f));
}
struct Beam { V3 w, l; float el; }; static Beam BEAMS[DIRN][LV];
static void initLight() {
  for (int d = 0; d < DIRN; d++) for (int e = 0; e < LV; e++) {
    float a0 = e * 1.5707963f / LV, a1 = (e + 1) * 1.5707963f / LV, el = (a0 + a1) / 2, az = (d + 0.5f) * 6.2831853f / DIRN;
    V3 w{std::sin(az) * std::cos(el), std::sin(el), std::cos(az) * std::cos(el)};
    float solid = (std::sin(a1) - std::sin(a0)) * 6.2831853f / DIRN;
    BEAMS[d][e] = {w, sky(w) * (solid / 3.14159265f), el / 1.5707963f};
  }
}
static V3 daylight(V3 n, const float* hz) {
  V3 E{0, 0, 0};
  for (int d = 0; d < DIRN; d++) for (int e = 0; e < LV; e++) {
    const Beam& b = BEAMS[d][e]; float c = dot(n, b.w); if (c <= 0) continue;
    float v = sstep(-0.11f, 0.11f, b.el - hz[d]); if (v > 0) E = E + b.l * (c * v);
  }
  return E;
}
static float open(V3 r, const float* hz) { // is there sky in this direction?
  float az = std::atan2(r.x, r.z) / 6.2831853f * DIRN - 0.5f; az = az < 0 ? az + DIRN : az; int i = (int)az; float f = az - i;
  float h = mixf(hz[i % DIRN], hz[(i + 1) % DIRN], f), el = std::asin(clampf(r.y, -1, 1)) / 1.5707963f;
  return sstep(-0.03f, 0.07f, el - h);
}
static void horizonAt(float x, float z, bool near, float* hz) {
  H0.sample(x, z, hz);
  float e = L1.inset(x, z), t[DIRN];
  if (e > 0 && !near) { H1.sample(x, z, t); float w = sstep(0, 160, e); for (int d = 0; d < DIRN; d++) hz[d] = mixf(hz[d], std::max(t[d], hz[d] * 0.85f), w); }
  if (near) { H2.sample(x, z, t); for (int d = 0; d < DIRN; d++) hz[d] = t[d]; }
}

// ---------------------------------------------------------------- the river

static float valleyX(float z) { return 180 + 0.085f * (z - 700) + 170 * std::sin(z / 1500 + 0.4f) * sstep(500, 2500, z); }
static const V2 FIRE = {118, 1330};
/** Positive inside water, in metres from the bank. */
static float river(float x, float z) {
  float wx = x + 26 * gnoise(x / 210, z / 210, 201) + 9 * gnoise(x / 63, z / 63, 202) + 3 * gnoise(x / 19, z / 19, 203);
  float wz = z + 26 * gnoise(x / 210, z / 210, 204) + 9 * gnoise(x / 63, z / 63, 205) + 3 * gnoise(x / 19, z / 19, 206);
  float u = wx - valleyX(wz), best = -1e9f, W = 430 + 90 * gnoise(wz / 1300, 2.2f, 207);
  for (int i = 0; i < 9; i++) {
    float L = 520 + 60 * (i % 4), c = W * ((i - 4) / 5.2f + 0.62f * gnoise(wz / L, 3.1f * i, 210 + i) + 0.17f * gnoise(wz / (L * 0.31f), 7.7f * i, 230 + i));
    float w = (i % 3 == 0 ? 25 : i % 3 == 1 ? 13 : 7) * (0.72f + 1.1f * gnoise(wz / 330, 5.3f * i, 250 + i));
    best = std::max(best, w - std::fabs(u - c) * 0.86f);
  }
  for (int i = 0; i < 7; i++) {
    float L = 260 + 40 * (i % 3), c = W * ((i - 3) / 3.4f + 0.55f * gnoise(wz / L, 4.7f * i, 270 + i) + 0.16f * gnoise(wz / (L * 0.33f), 6.1f * i, 280 + i));
    best = std::max(best, 3.6f * (0.35f + 1.3f * gnoise(wz / 240, 8.3f * i, 290 + i)) - std::fabs(u - c) * 0.8f);
  }
  auto pool = [&](float px, float pz, float a, float b) { float q = std::hypot((wx - px) / a, (wz - pz) / b); return (1 - q) * std::min(a, b); };
  best = std::max(best, pool(-42, 775, 165, 125));              // behind the one who stands there
  best = std::max(best, pool(FIRE.x - 6, FIRE.y - 88, 150, 84)); // in front of the fire
  // black sand under the fire and behind it, so that it burns against something dark
  float bank = std::hypot((wx - FIRE.x - 20) / 190, (wz - FIRE.y - 96) / 112);
  return std::min(best, (bank - 1) * 60);
}

// ---------------------------------------------------------------- materials

struct Shade { V3 c; float water; };
static V3 rock(float x, float z, float h, float v) { float s = gnoise((h + 3 * gnoise(x / 60, z / 60, 301)) / 5.5f, 0.2f, 302); return V3{0.026f, 0.027f, 0.029f} * (1 + 0.45f * s + 0.3f * v); }
static V3 mossColour(float t, float v) { // t: wet yellow-green .. old brown
  V3 a{0.235f, 0.245f, 0.040f}, b{0.120f, 0.128f, 0.030f}, c{0.105f, 0.082f, 0.038f};
  V3 m = t < 0.5f ? mix3(a, b, t * 2) : mix3(b, c, t * 2 - 1); return m * (1 + 0.4f * v);
}
static V3 airTowards(V3 d) { return V3{0.60f, 0.655f, 0.70f} * (0.96f + 0.25f * std::pow(std::max(0.f, dot(d, KEY)), 3.f)); }
static float clear(float r) { return std::exp(-std::pow(r / 6000, 1.75f)); }

static Shade shade(float x, float z, float r, V3 dir, float foot, bool simple = false) {
  const bool near = FRONT;
  float e = foot * (near ? 1.1f : 1.0f);
  float h = height(x, z, foot), hx = height(x + e, z, foot), hz_ = height(x, z + e, foot);
  V3 n = norm({-(hx - h) / e, 1, -(hz_ - h) / e});
  V3 ns = n; if (near) { float w = std::max(foot * 5, 0.22f); ns = norm({-(height(x + w, z, w * 0.7f) - height(x - w, z, w * 0.7f)) / (2 * w), 1, -(height(x, z + w, w * 0.7f) - height(x, z - w, w * 0.7f)) / (2 * w)}); ns = norm(mix3(ns, n, 0.25f)); }
  float hz[DIRN]; horizonAt(x, z, near, hz);
  V3 view = dir * -1; float nv = std::max(0.02f, dot(ns, view)), v = gnoise(x / (foot * 3 + 0.4f), z / (foot * 3 + 0.4f), 303);
  V3 alb; float gloss = 0.35f, water = 0, ao = 1;

  if (near) {
    Near q = ledge(x, z, foot);
    {
      float t = sat(0.34f + 0.62f * gnoise(x / 5.2f, z / 5.2f, 310) + 0.35f * gnoise(x / 0.9f, z / 0.9f, 311) + 0.5f * (1 - q.moss));
      float m = q.moss * sstep(0.40f, 0.62f, n.y + 0.10f * v) * (1 - 0.8f * q.gap);
      float g1 = gnoise(x / 0.31f, z / 0.31f, 312), g2 = gnoise(x / 3.3f, z / 3.3f, 315), g3 = gnoise(x / 1.2f + 0.6f * g1, z / 0.8f, 316);
      V3 rk = V3{0.0195f, 0.0200f, 0.0210f} * std::max(0.25f, 1 + 0.45f * g1 + 0.40f * g2 + 0.35f * g3 + 0.35f * v);
      { // broken faces show the layers they are made of
        float side = sstep(0.80f, 0.45f, n.y), q1 = x * 0.8f + z * 0.6f, lay = gnoise(h / 0.055f + 0.9f * gnoise(q1 / 0.7f, h / 0.4f, 341), q1 / 1.9f, 342), blk = gnoise(q1 / 0.24f, h / 0.16f, 343), big = gnoise(q1 / 0.9f, h / 0.6f, 344);
        rk = rk * (1 + side * (0.55f * lay + 0.60f * blk + 0.45f * big)); n = norm(n + V3{0.8f, 0, 0.6f} * (side * 0.50f * gnoise(q1 / 0.13f + 7, h / 0.10f, 345)) + V3{0, 1, 0} * (side * 0.38f * lay));
      }
      float lichen = sstep(0.30f, 0.46f, gnoise(x / 0.42f, z / 0.42f, 313) * 0.7f + 0.35f * gnoise(x / 0.1f, z / 0.1f, 314) + 0.15f * g2) * sstep(0.75f, 0.92f, n.y); rk = rk + V3{0.030f, 0.032f, 0.027f} * (lichen * 0.6f); if (foot < 0.06f) rk = rk * (1 + 0.45f * gnoise(x / 0.075f, z / 0.06f, 318));
      float film = 0.55f * g2 + 0.35f * g3 + 0.35f * gnoise(x / 6.1f, z / 6.1f, 317) + 0.18f * g1 - 0.30f * q.gap;
      float wetness = sstep(0.30f, 0.36f, film + 0.06f * v) * sstep(0.93f, 0.975f, ns.y) + 0.16f * sstep(-0.1f, 0.3f, film); // water stands only on the flat parts
      alb = mix3(rk, mossColour(t, 0.9f * v) * 0.74f, m); gloss = mixf(0.07f + 0.60f * wetness, 0.03f, m) * (0.8f + 0.35f * g1); ao = 1 - 0.75f * q.gap;
      if (q.pool > 0) { alb = mix3(alb, V3{0.010f, 0.011f, 0.011f}, q.pool); n = norm(mix3(n, V3{0, 1, 0}, q.pool)); ns = norm(mix3(ns, V3{0, 1, 0}, q.pool)); nv = std::max(0.02f, dot(ns, view)); gloss = mixf(gloss, 1.9f, q.pool); ao = mixf(ao, 1, q.pool); }
    }
  }
  if (!near) {
    float in1 = sstep(0, 160, L1.inset(x, z)), wide = massif(x, z);
    float hollow = mixf(C0.bilinear(x, z), C1.bilinear(x, z) * 1.6f, in1), flow = mixf(F0.bilinear(x, z), F1.bilinear(x, z), in1);
    float n1 = gnoise(x / 190, z / 190, 320), n2 = gnoise(x / 41, z / 41, 321), n3 = gnoise(x / 9, z / 9, 322);
    if (wide < 1.2f) { // the plain
      float d = river(x, z), soft = std::max(0.6f, foot * 0.7f), deep = foot / std::max(0.02f, -dir.y), sx = x / r, sz = z / r; // a pixel covers a long strip of flat ground
      for (int k = -3; k <= 3; k++) water += sstep(-soft, soft, k ? river(x + sx * deep * k / 6, z + sz * deep * k / 6) : d) / 7;
      float wet = sstep(-26, 0, d + 7 * n2 + 4 * n3), bar = sstep(0.05f, 0.5f, n1 * 0.6f + n2 * 0.5f + 0.25f * n3);
      alb = mix3(V3{0.030f, 0.031f, 0.033f}, V3{0.062f, 0.062f, 0.060f}, bar * (1 - wet)) * (1 + 0.2f * v);
      float side = sstep(330, 760, std::fabs(x - valleyX(z)) + 120 * n1 + 50 * n2); // growth, away from the river
      alb = mix3(alb, mossColour(sat(0.45f + 0.5f * n2), 0.4f * v), side * sstep(-0.25f, 0.25f, n1 * 0.5f + n2 * 0.6f + 0.5f * n3) * 0.8f * (1 - water));
      n = norm({0.05f * gnoise(x / 1.7f, z / 1.7f, 330) * (1 - wet), 1, 0.05f * gnoise(x / 1.7f, z / 1.7f, 331) * (1 - wet)}); ns = n;
      gloss = mixf(0.05f, 0.42f, wet * wet); nv = std::max(0.02f, dot(n, view));
    } else {
      alb = rock(x, z, h, v);
      float scree = sstep(0.66f, 0.80f, n.y + 0.06f * n2) * sstep(-0.2f, 1.5f, hollow); alb = mix3(alb, V3{0.040f, 0.040f, 0.039f} * (1 + 0.3f * v), scree * 0.8f);
      float m = sstep(0.66f, 0.78f, n.y + 0.09f * n2 + 0.05f * n3) * sstep(330, 60, wide + 110 * n1 + 60 * n2) * sstep(-0.12f, 0.16f, n1 * 0.6f + n2 * 0.5f + 0.35f * n3 - 0.05f);
      float n4 = foot < 2 ? gnoise(x / 3.3f, z / 3.3f, 323) : 0, n5 = foot < 0.9f ? gnoise(x / 1.3f, z / 1.3f, 324) : 0;
      m *= 1 - 0.85f * sstep(0.22f, 0.42f, 0.6f * n4 + 0.5f * n5 + 0.25f * n3); // stones in it
      alb = mix3(alb, mossColour(sat(0.30f + wide / 520 + 0.45f * n2 + 0.35f * n4), 0.5f * v + 0.7f * n5 + 0.35f * n3) * 0.86f, m * 0.94f);
      gloss = mixf(0.55f, 0.08f, std::max(m, scree * 0.7f));
      float line = 520 - 260 * sstep(0.5f, 7, hollow) + 90 * n1 + 50 * n2 - 120 * sstep(2500, 6000, r); // snow lies low in the gullies, high on the open slope
      float s = sstep(-18, 18, wide - line) * sstep(0.52f, 0.64f, n.y + 0.05f * n3 + 0.02f * hollow);
      alb = mix3(alb, V3{0.72f, 0.75f, 0.78f}, s); gloss *= 1 - s;
      float brook = sstep(8.2f, 9.6f, flow) * (1 - s) * sstep(2, 10, wide); alb = mix3(alb, V3{0.30f, 0.32f, 0.33f}, brook * 0.7f);
    }
  }
  V3 E = daylight(n, hz) * ao;
  V3 c = alb * (E + V3{0.012f, 0.013f, 0.014f});
  V3 R = dir - ns * (2 * dot(dir, ns)); if (R.y < 0.02f) { R.y = 0.02f; R = norm(R); }
  if (gloss > 0.01f) { float F = 0.03f + 0.97f * std::pow(1 - nv, 5.f); c = c + sky(R) * (std::min(F, 0.75f) * gloss * open(R, hz) * ao); }
  if (water > 0 && !simple) {
    // follow mirrored rays over the land; small waves lean a little, mostly towards us, and smear the mirrored picture upwards
    float flat = std::hypot(dir.x, dir.z), sx = dir.x / flat, sz = dir.z / flat; V3 mir{0, 0, 0}; const int WAVES = 5;
    uint32_t bits; std::memcpy(&bits, &x, 4); uint32_t seed = bits * 2654435761u; std::memcpy(&bits, &z, 4); seed = (seed ^ (seed >> 15) ^ bits) * 2246822519u; seed ^= seed >> 13;
    for (int w = 0; w < WAVES; w++) {
      seed = seed * 1664525u + 1013904223u; float u = (w + (seed >> 8) / 16777216.f) / WAVES;
      float up = std::max(0.004f, std::max(0.004f, -dir.y) / flat + 0.075f * u * u - 0.012f); V3 rd = norm({sx, up, sz}), one = sky(rd) * 0.98f; float s = 30, was = 0; bool hit = false;
      while (s < 11500) { float y = up * s, g = massif(x + sx * s, z + sz * s); if (g > y) { hit = true; break; } was = s; s += std::max(12.f, (y - g) * 0.5f); if (y > 1500) break; }
      if (hit) {
        for (int k = 0; k < 6; k++) { float m = (was + s) / 2; if (massif(x + sx * m, z + sz * m) > up * m) s = m; else was = m; }
        Shade q = shade(x + sx * s, z + sz * s, r + s, rd, foot * 3 + 4, true); one = mix3(airTowards(rd), q.c, clear(s));
      } else one = mix3(airTowards(rd) * 1.12f, one, 0.45f);
      mir = mir + one * (1.f / WAVES);
    }
    float F = 0.10f + 0.90f * std::pow(1 - std::max(0.f, -dir.y), 2.2f);
    V3 bed = V3{0.018f, 0.021f, 0.022f};
    c = mix3(c, bed * (1 - F) + mir * F, water);
  }
  return {c, water};
}

// ---------------------------------------------------------------- the one who stands there (seen from behind, carrying wood)

static float capsule(V3 p, V3 a, V3 b, float r0, float r1) { V3 pa = p - a, ba = b - a; float t = sat(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * t) - mixf(r0, r1, t); }
static float ellipsoid(V3 p, V3 c, V3 r) { V3 q = p - c; float k0 = len({q.x / r.x, q.y / r.y, q.z / r.z}), k1 = len({q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z)}); return k1 > 1e-6f ? k0 * (k0 - 1) / k1 : -0.1f; }
static float smin(float a, float b, float k) { float h = sat(0.5f + 0.5f * (b - a) / k); return mixf(b, a, h) - k * h * (1 - h); }
struct Body { float d; int m; }; // 0 cloth, 1 wood, 2 skin and boots
static std::vector<std::array<float, 8>> STICKS;
static void initSticks() {
  const float lean = 0.085f; // it hangs a little to one side
  auto put = [&](float x0, float y0, float z0, float x1, float y1, float z1, float r) { STICKS.push_back({x0, y0 + lean * x0, z0, x1, y1 + lean * x1, z1, r, 0}); };
  for (int i = 0; i < 30; i++) {
    float a = h01(i, 1, 900) * 6.2832f, q = std::sqrt(h01(i, 2, 900)), L = 0.34f + 0.34f * h01(i, 3, 900), off = 0.30f * (h01(i, 4, 900) - 0.5f);
    float cy = 1.30f + 0.21f * q * std::sin(a), cz = -0.27f + 0.15f * q * std::cos(a), ty = 0.17f * (h01(i, 5, 900) - 0.5f), tz = 0.14f * (h01(i, 6, 900) - 0.5f), r = 0.014f + 0.020f * h01(i, 7, 900);
    float bend = 0.10f * (h01(i, 8, 900) - 0.5f);
    put(off - L, cy - ty, cz - tz, off, cy + bend, cz, r); put(off, cy + bend, cz, off + L, cy + ty, cz + tz, r * 0.85f);
    if (i % 3 == 0) { float s = h01(i, 9, 900) < 0.5f ? -1 : 1, x = off + s * L * 0.72f, up = 0.05f + 0.10f * h01(i, 10, 900); put(x, cy + s * ty * 0.72f, cz, x + s * 0.17f, cy + s * ty + up, cz - 0.03f, 0.009f); } // twigs
  }
}
static Body body(V3 p) {
  Body b{1e9f, 0};
  auto add = [&](float d, int m) { if (d < b.d) b = {d, m}; };
  // legs: the weight is on the left one
  float legs = capsule(p, {-0.09f, 0.86f, 0}, {-0.10f, 0.47f, 0.01f}, 0.088f, 0.062f); legs = std::min(legs, capsule(p, {-0.10f, 0.47f, 0.01f}, {-0.10f, 0.10f, -0.03f}, 0.062f, 0.047f));
  legs = std::min(legs, capsule(p, {0.09f, 0.86f, 0.01f}, {0.16f, 0.48f, 0.08f}, 0.088f, 0.060f)); legs = std::min(legs, capsule(p, {0.16f, 0.48f, 0.08f}, {0.21f, 0.09f, 0.05f}, 0.060f, 0.046f));
  add(legs, 0);
  add(capsule(p, {-0.10f, 0.055f, -0.07f}, {-0.12f, 0.045f, 0.12f}, 0.058f, 0.048f), 2); add(capsule(p, {0.21f, 0.055f, 0.01f}, {0.26f, 0.045f, 0.19f}, 0.056f, 0.047f), 2);
  // a coat to the knee, its hem in the wind
  { float t = sat((1.42f - p.y) / 0.92f), sway = 0.13f * t * t; V3 q{p.x - sway, p.y, p.z - 0.02f}; float ang = std::atan2(q.z, q.x);
    float w = mixf(0.215f, 0.315f, t) + 0.022f * t * std::sin(ang * 7 + 1.3f) + 0.010f * t * std::sin(ang * 13), dp = mixf(0.13f, 0.20f, t);
    float rad = std::hypot(q.x / w, q.z / dp) - 1, hem = 0.50f + 0.05f * std::sin(ang * 3 + 0.7f) - 0.06f * std::max(0.f, q.x / w);
    float d = std::max(rad * dp * 0.8f, std::max(p.y - 1.43f, hem - p.y)); add(smin(d, ellipsoid(p, {0, 1.38f, 0.01f}, {0.225f, 0.10f, 0.13f}), 0.06f), 0); }
  // arms: one on the strap, one on a staff
  add(capsule(p, {-0.21f, 1.38f, 0.02f}, {-0.31f, 1.12f, 0.03f}, 0.060f, 0.050f), 0); add(capsule(p, {-0.31f, 1.12f, 0.03f}, {-0.20f, 1.24f, 0.20f}, 0.050f, 0.040f), 0);
  add(capsule(p, {0.21f, 1.38f, 0.02f}, {0.36f, 1.13f, 0.06f}, 0.060f, 0.050f), 0); add(capsule(p, {0.36f, 1.13f, 0.06f}, {0.50f, 1.16f, 0.22f}, 0.050f, 0.036f), 0);
  add(capsule(p, {0.60f, -0.15f, 0.27f}, {0.475f, 1.72f, 0.20f}, 0.015f, 0.018f), 1);
  // head in a hood, turned a little towards the light
  add(smin(ellipsoid(p, {0.012f, 1.655f, 0.04f}, {0.112f, 0.140f, 0.125f}), capsule(p, {0, 1.42f, 0.0f}, {0.01f, 1.56f, 0.02f}, 0.115f, 0.085f), 0.07f), 0);
  if (std::fabs(p.y - 1.30f) < 0.5f && std::fabs(p.x) < 1.05f && std::fabs(p.z + 0.27f) < 0.45f) {
    for (auto& s : STICKS) add(capsule(p, {s[0], s[1], s[2]}, {s[3], s[4], s[5]}, s[6], s[6] * 0.8f), 1);
    for (float x : {-0.23f, 0.21f}) { float q = std::hypot((p.y - 1.30f - 0.085f * p.x) / 0.255f, (p.z + 0.27f) / 0.185f) - 1; add(std::max(std::fabs(q) * 0.185f - 0.010f, std::fabs(p.x - x) - 0.016f), 0); }
  } else add(ellipsoid(p, {0, 1.30f, -0.27f}, {0.95f, 0.40f, 0.26f}) + 0.03f, 1);
  return b;
}
static float MANY; static const float BIG = 1.13f;

static bool figure(V3 dir, V3& c, float& wind) {
  V3 o{0, EYE, 0}, base{MAN.x, MANY, MAN.z}; float t = 43, foot = 45 * 0.0004f;
  for (int i = 0; i < 90; i++) {
    V3 p = (o + dir * t - base) * (1 / BIG); Body b = body(p); b.d *= BIG;
    if (b.d < foot * 0.4f) {
      auto D = [&](V3 q) { return body(q).d; }; const float e = 0.006f;
      float d0 = b.d / BIG; V3 n = norm({D({p.x + e, p.y, p.z}) - d0, D({p.x, p.y + e, p.z}) - d0, D({p.x, p.y, p.z + e}) - d0});
      float ao = 1; for (float s : {0.04f, 0.10f, 0.22f}) ao *= clampf(0.35f + 0.65f * D(p + n * s) / s, 0, 1);
      float hz[DIRN]; for (float& h : hz) h = 0.02f;
      V3 alb = b.m == 1 ? V3{0.085f, 0.072f, 0.058f} : b.m == 2 ? V3{0.020f, 0.019f, 0.018f} : V3{0.030f, 0.032f, 0.036f};
      if (b.m == 1) alb = alb * (0.6f + 0.8f * h01((int)std::floor(p.y * 40), (int)std::floor(p.z * 40), 5));
      c = alb * daylight(n, hz) * ao; float nv = std::max(0.f, -dot(n, dir)); V3 R = dir - n * (2 * dot(dir, n));
      if (R.y > 0) c = c + sky(R) * ((0.02f + 0.5f * std::pow(1 - nv, 5.f)) * 0.30f * ao);
      wind = b.m == 0 && p.y < 1.1f && p.y > 0.5f ? sat((1.1f - p.y) * 2) : 0;
      return true;
    }
    t += std::max(b.d * 0.8f, 0.002f); if (t > 48) break;
  }
  return false;
}

// ---------------------------------------------------------------- picture

int main(int argc, char** argv) {
  if (argc < 5) return 1;
  std::string out = argv[1], layer = argv[4]; float ppd = atof(argv[2]); int SS = atoi(argv[3]); FRONT = layer == "front";
  float az0 = argc > 5 ? atof(argv[5]) : -44, az1 = argc > 6 ? atof(argv[6]) : 44, el0 = argc > 7 ? atof(argv[7]) : -34, el1 = argc > 8 ? atof(argv[8]) : FRONT ? 5 : 21;
  double t0 = now(); initLight(); initSticks();
  if (!L0.load(out + "/land.f32") || !L1.load(out + "/near.f32") || !F0.load(out + "/land-flow.f32") || !F1.load(out + "/near-flow.f32")) return 1;
  C0 = L0; blur(C0.h, C0.n, std::max(1, (int)(34 / C0.dx))); for (size_t i = 0; i < C0.h.size(); i++) C0.h[i] -= L0.h[i];
  C1 = L1; blur(C1.h, C1.n, std::max(1, (int)(15 / C1.dx))); for (size_t i = 0; i < C1.h.size(); i++) C1.h[i] -= L1.h[i];
  { Grid g(std::min(2048, L0.n), L0.x0, L0.z0, L0.size);
#pragma omp parallel for
    for (int j = 0; j < g.n; j++) for (int i = 0; i < g.n; i++) g.at(i, j) = L0.bilinear(g.wx(i), g.wz(j));
    H0 = horizons(g); }
  if (!FRONT) H1 = horizons(L1);
  L2 = Grid(FRONT ? ppd > 20 ? 2300 : 1150 : 4, -92, -8, 184);
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < L2.n; j++) for (int i = 0; i < L2.n; i++) L2.at(i, j) = ledge(L2.wx(i), L2.wz(j), L2.dx).h;
  // the ground gives a little shade where the feet stand
  MANY = 0; for (float a : {-0.1f, 0.0f, 0.1f, 0.2f}) MANY += ledge(MAN.x + a, MAN.z, 0.05f).h / 4;
  H2 = horizons(L2);
  fprintf(stderr, "%5.1fs light\n", now() - t0);

  const int W = (int)std::lround((az1 - az0) * ppd), H = (int)std::lround((el1 - el0) * ppd), SH = H * SS, CH = 7;
  const float px = DEG / ppd / SS, RMIN = FRONT ? 9.5f : 70, RMAX = FRONT ? 78 : 15500;
  std::vector<float> img((size_t)W * H * CH, 0);
#pragma omp parallel for schedule(dynamic, 4)
  for (int col = 0; col < W; col++) {
    std::vector<float> dist(SH); std::vector<double> acc((size_t)H * 8, 0);
    for (int s = 0; s < SS; s++) {
      float az = (az0 + (col + (s + 0.5f) / SS) / ppd) * DEG, sx = std::sin(az), cz = std::cos(az);
      std::fill(dist.begin(), dist.end(), -1.f);
      // walk outwards; every step fills the pixels that newly come into view, from the bottom up
      int row = 0; float r = RMIN, was = r, hWas = height(sx * r, cz * r, r * px * SS) - EYE;
      auto tanOf = [&](int k) { return std::tan((el0 + (k + 0.5f) / SS / ppd) * DEG); }; float want = tanOf(0);
      while (r < RMAX && row < SH) {
        float step = r * px * SS * (r > 300 ? 0.95f : 0.75f); r += step;
        float h = height(sx * r, cz * r, r * px * SS) - EYE;
        while (row < SH && h > want * r) {
          float a = hWas - want * was, b = h - want * r, t = a >= 0 ? 0 : sat(a / (a - b)); // where the ray meets this short piece of ground
          dist[row++] = mixf(was, r, t); if (row < SH) want = tanOf(row);
        }
        was = r; hWas = h;
      }
      for (int k = 0; k < SH; k++) {
        float el = (el0 + (k + 0.5f) / SS / ppd) * DEG; V3 dir{sx * std::cos(el), std::sin(el), cz * std::cos(el)}; double* q = &acc[(size_t)(k / SS) * 8];
        float d = dist[k], wind = 0; V3 c; float water = 0; bool man = false;
        float ax = az / DEG, ex = el / DEG; if (FRONT && std::fabs(ax + 3.5f) < 1.7f && ex > -14 && ex < -6.5f) man = figure(dir, c, wind);
        if (man) d = len({MAN.x, 0, MAN.z}); else if (d > 0) {
          Shade g = shade(sx * d, cz * d, d, dir, d * px * SS * 0.8f); c = g.c; water = g.water;
          float fx = sx * d - MAN.x, fz = cz * d - MAN.z, q2 = fx * fx + fz * fz; if (FRONT && q2 < 9) { float a = std::hypot(fx - 0.05f, fz * 0.8f); c = c * (1 - 0.72f * std::exp(-a * a / 0.10f)) * (1 - 0.25f * std::exp(-a * a / 0.8f)); }
        } else continue;
        c = {std::min(c.x, 4.f), std::min(c.y, 4.f), std::min(c.z, 4.f)};
        q[0] += c.x; q[1] += c.y; q[2] += c.z; q[3] += std::log(d); q[4] += water; q[5] += wind; q[6] += 1;
      }
    }
    for (int j = 0; j < H; j++) { double* q = &acc[(size_t)j * 8]; float* o = &img[((size_t)(H - 1 - j) * W + col) * CH]; float w = q[6], all = SS * SS;
      if (w > 0) { for (int k = 0; k < 3; k++) o[k] = q[k] / w; o[3] = w > all * 0.5f ? std::exp(q[3] / w) : -1; o[4] = q[4] / w; o[5] = q[5] / w; o[6] = w / all; } else o[3] = -1; }
  }
  fprintf(stderr, "%5.1fs picture %d x %d\n", now() - t0, W, H);
  FILE* f = fopen((out + "/" + layer + ".f32").c_str(), "wb"); float head[6] = {(float)W, (float)H, az0, az1, el0, el1}; fwrite(head, 4, 6, f); fwrite(img.data(), 4, img.size(), f); fclose(f);
}
