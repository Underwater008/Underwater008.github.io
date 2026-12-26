// Grows the way down: a long spur of old lava from the painted ledge to the shore of the lake.
//   shape <out dir> [drops in millions]
// Here z grows away from the painter (as in render.cpp); pack.py turns it round for three.js.
// Writes base.f32 (heights without the small detail that the page adds), masks.f32 (moss, slabs, gravel, plain), way.txt
#define main render_main
#include "render.cpp"
#undef main
#include "ground.h" // the plain and the hills as Far draws them

static const float X0 = -260, Z0 = -60, DX = 0.5f; static const int NX = 921, NZ = 1521;
struct Field { std::vector<float> h; Field(float v = 0) : h((size_t)NX * NZ, v) {} float& at(int i, int j) { return h[(size_t)j * NX + i]; } float at(int i, int j) const { return h[(size_t)j * NX + i]; }
  float get(float x, float z) const { float u = clampf((x - X0) / DX, 0, NX - 1.001f), v = clampf((z - Z0) / DX, 0, NZ - 1.001f); int i = (int)u, j = (int)v; float a = u - i, b = v - j; const float* p = &h[(size_t)j * NX + i]; return mixf(mixf(p[0], p[1], a), mixf(p[NX], p[NX + 1], a), b); } };

// ---------------------------------------------------------------- the way, by hand

struct Mark { float x, z, y; float left, right; const char* site; }; // the crest goes on for left/right metres on both sides
static const std::vector<Mark> MARKS = {
  {-2.75f, 45, 125.45f, 9, 3, 0},
  {-3.6f, 49.5f, 123.6f, 9, 3.4f, 0},
  {-7, 56, 120.6f, 9, 5, 0},
  {-14.5f, 62.5f, 118.3f, 9, 7, 0},
  {-23.5f, 69, 117.2f, 7, 9, "uncredited"},
  {-23, 78, 115.6f, 6, 7, 0},
  {-14.5f, 89, 111.4f, 7, 5, 0},
  {-4, 101, 106.4f, 6, 6, 0},
  {2.5f, 115, 100.4f, 7, 5, 0},
  {4.5f, 130, 96.0f, 9, 9, "stellarune"},
  {0, 143, 93.8f, 7, 6, 0},
  {-10, 157, 89.6f, 5, 6, 0},
  {-24, 171, 85.8f, 4.5f, 4.5f, 0},
  {-37, 184, 86.2f, 5, 6, 0},
  {-49.5f, 197, 88.0f, 10, 9, "junk"},
  {-54, 212, 85.2f, 9, 6, 0},
  {-46.5f, 227, 79.2f, 8, 7, 0},
  {-33, 239, 74.8f, 9, 7, 0},
  {-20, 250, 72.6f, 9, 8, 0},
  {-10.5f, 263, 71.0f, 12, 9, "masterworks"},
  {-7.5f, 279, 67.2f, 10, 8, 0},
  {-13, 297, 62.2f, 11, 8, 0},
  {-30, 315, 59.0f, 9, 9, 0},
  {-51, 332, 56.6f, 9, 11, "fu"},
  {-67, 350, 52.6f, 9, 11, 0},
  {-79, 371, 47.8f, 12, 14, 0},
  {-88, 393, 42.6f, 9, 15, 0},
  {-85.5f, 415, 39.0f, 10, 12, "erose"},
  {-73, 433, 35.4f, 9, 9, 0},
  {-57, 449, 28.4f, 9, 8, 0},
  {-44, 468, 22.4f, 10, 8, 0},
  {-39, 491, 18.6f, 12, 11, "udream"},
  {-45, 511, 14.2f, 10, 9, 0},
  {-58, 534, 9.2f, 11, 10, 0},
  {-71, 560, 5.6f, 12, 12, 0},
  {-79, 588, 3.2f, 11, 13, 0},
  {-77, 614, 2.0f, 10, 12, 0},
  {-71, 636, 1.0f, 8, 10, 0},
};
// Sheets of old lava, one on the other: each has a level top that ends in a broken edge. y at the middle of the first blob; dx, dz: how it leans.
struct Blob { float x, z, a, b, turn; }; struct Sheet { float y, dx, dz, broken; std::vector<Blob> on; };
static const std::vector<Sheet> SHEETS = {
  {117.4f, 0.03f, -0.02f, 1, {{-29, 71, 13, 10, 20}, {-43, 79, 10, 7, 35}}},                       // under the ledge, out to the left
  {106.5f, -0.05f, -0.06f, 1, {{9, 88, 12, 13, -10}, {21, 80, 8, 7, 0}}},                          // a lower one on the right
  {111.0f, 0.02f, -0.10f, 1, {{-17, 92, 11, 9, 0}}},
  {96.2f, 0.02f, -0.04f, 1, {{6, 133, 16, 12, 10}, {21, 127, 11, 7, 15}}},                         // the balcony over the plain
  {86.0f, 0.05f, -0.10f, 1, {{-25, 136, 13, 15, 0}, {-38, 146, 9, 8, 0}}},                         // below it on the left
  {82.0f, -0.03f, -0.05f, 1, {{12, 164, 12, 10, 30}}},
  {88.2f, 0.02f, 0.02f, 1, {{-53, 200, 14, 13, 0}, {-68, 208, 10, 8, 20}}},                        // the knoll
  {74.5f, -0.06f, -0.04f, 1, {{-24, 199, 13, 9, 0}}},
  {71.5f, 0.05f, -0.05f, 1, {{-82, 236, 13, 17, 0}}},
  {71.2f, 0.00f, -0.05f, 1, {{-13, 261, 20, 13, 0}, {8, 267, 13, 9, 10}, {-32, 257, 10, 8, 0}}},   // the broad terrace
  {76.0f, 0.03f, -0.05f, 1, {{-41, 270, 11, 11, 0}}},
  {63.6f, 0.02f, -0.27f, 1, {{-13, 293, 18, 15, 0}, {-28, 308, 14, 11, 0}}},                       // the field of boulders
  {53.0f, -0.08f, -0.10f, 1, {{14, 306, 13, 15, 0}, {4, 324, 11, 10, 0}}},
  {56.8f, 0.00f, -0.03f, 1, {{-49, 334, 14, 11, 0}, {-34, 342, 12, 8, 25}}},                       // a knoll over the bend
  {46.0f, 0.06f, -0.12f, 1, {{-83, 324, 12, 15, 0}}},
  {47.8f, 0.03f, -0.235f, 0, {{-79, 371, 20, 25, 0}, {-66, 384, 17, 19, 0}}},                      // the long mossy slope
  {31.0f, -0.10f, -0.12f, 1, {{-44, 384, 13, 18, 0}, {-30, 368, 11, 10, 0}}},
  {39.0f, 0.00f, -0.04f, 1, {{-89, 416, 14, 12, 0}, {-104, 409, 10, 8, -15}}},                     // out over the hollow
  {29.0f, 0.02f, -0.14f, 1, {{-56, 450, 15, 9, 0}}},
  {21.0f, 0.06f, -0.12f, 1, {{-88, 448, 13, 13, 0}}},
  {18.8f, -0.02f, -0.05f, 1, {{-39, 490, 16, 13, 0}, {-24, 485, 10, 8, 0}}},
  {12.6f, 0.02f, -0.16f, 0.6f, {{-50, 519, 15, 13, 0}, {-66, 514, 10, 10, 0}}},
};
// Rocks that stand up: clusters of blocks. x, z, how wide, how high
static const float ROCKS[][4] = {
  {-31.5f, 64.5f, 4.6f, 3.6f}, {-16, 74.5f, 2.6f, 1.6f}, {-1.5f, 137.5f, 3.6f, 2.6f}, {-4.5f, 131, 3.0f, 1.8f}, {15, 125, 2.4f, 1.1f}, {-57.5f, 191.5f, 4.6f, 3.8f}, {-60, 199, 3.0f, 1.7f}, {-29, 180, 2.6f, 1.6f}, {-19.5f, 268.5f, 5.0f, 3.4f}, {-22, 259.5f, 3.0f, 1.9f},
  {-2, 287, 3.4f, 2.4f}, {-22, 293, 3.6f, 2.8f}, {-20, 304, 2.8f, 2.0f}, {-3.5f, 300, 3.0f, 2.1f}, {-43, 340, 5.0f, 4.4f}, {-59.5f, 326, 3.2f, 1.8f}, {-76, 409.5f, 4.4f, 3.2f}, {-93, 423, 3.2f, 1.7f}, {-30.5f, 499, 4.4f, 3.0f}, {-48, 484, 3.2f, 1.8f}, {-62, 456, 3.4f, 2.4f}, {-34, 246, 3.0f, 1.7f}, {-52, 219, 3.0f, 2.0f}, {6, 108, 2.8f, 1.8f},
};
struct Step { float x, z, y, s, left, right, nx, nz; };
static std::vector<Step> WAY;
static float curve(float a, float b, float c, float d, float t) { return b + 0.5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); }
static void walkWay() {
  int n = MARKS.size(); float s = 0;
  for (int i = 0; i + 1 < n; i++) {
    const Mark &a = MARKS[std::max(0, i - 1)], &b = MARKS[i], &c = MARKS[i + 1], &d = MARKS[std::min(n - 1, i + 2)];
    float L = std::hypot(c.x - b.x, c.z - b.z); int k = std::max(2, (int)std::lround(L / 0.5f));
    for (int q = 0; q < k; q++) {
      float t = q / (float)k; Step w; w.x = curve(a.x, b.x, c.x, d.x, t); w.z = curve(a.z, b.z, c.z, d.z, t);
      // heights without overshooting
      float m0 = (c.y - a.y) / std::max(1e-3f, std::hypot(c.x - a.x, c.z - a.z)) * L, m1 = (d.y - b.y) / std::max(1e-3f, std::hypot(d.x - b.x, d.z - b.z)) * L, dy = c.y - b.y;
      if (dy * m0 <= 0) m0 = 0; else if (std::fabs(m0) > 2.5f * std::fabs(dy)) m0 = 2.5f * dy; if (dy * m1 <= 0) m1 = 0; else if (std::fabs(m1) > 2.5f * std::fabs(dy)) m1 = 2.5f * dy;
      float t2 = t * t, t3 = t2 * t; w.y = (2 * t3 - 3 * t2 + 1) * b.y + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c.y + (t3 - t2) * m1;
      float e = t * t * (3 - 2 * t); w.left = mixf(b.left, c.left, e); w.right = mixf(b.right, c.right, e); WAY.push_back(w);
    }
  }
  const Mark& l = MARKS.back(); WAY.push_back({l.x, l.z, l.y, 0, l.left, l.right, 0, 0});
  for (size_t i = 0; i < WAY.size(); i++) {
    if (i) s += std::hypot(WAY[i].x - WAY[i - 1].x, WAY[i].z - WAY[i - 1].z); WAY[i].s = s;
    const Step &a = WAY[i ? i - 1 : 0], &b = WAY[std::min(WAY.size() - 1, i + 1)]; float dx = b.x - a.x, dz = b.z - a.z, m = std::hypot(dx, dz); WAY[i].nx = dz / m; WAY[i].nz = -dx / m; // to the right
  }
}
struct Near2 { float y, r, side, left, right, s; };
/** What the way says about a point: its height there, how far away it is and on which side. Smooth everywhere, also inside the bends. */
static Near2 ask(float x, float z) {
  Near2 q{0, 1e9f, 0, 0, 0, 0}; double W = 0, y = 0, l = 0, r = 0;
  for (size_t i = 0; i < WAY.size(); i += 2) {
    const Step& w = WAY[i]; float dx = x - w.x, dz = z - w.z, d2 = dx * dx + dz * dz; float k = 1 / (d2 + 3); k *= k; k *= k; W += k; y += k * w.y; l += k * w.left; r += k * w.right;
    if (d2 < q.r) { q.r = d2; q.side = dx * w.nx + dz * w.nz; q.s = w.s; }
  }
  q.r = std::sqrt(q.r); q.y = y / W; q.left = l / W; q.right = r / W; return q;
}

// ---------------------------------------------------------------- the ledge without its small detail

static float ledgeBase(float x, float z) {
  float e = edgeZ(x) - z, y = profile(clampf(x, -95, 95)) + 0.75f * gnoise(x / 15, z / 15, 103) + 0.42f * gnoise(x / 6.3f, z / 6.3f, 104);
  { float kx = x - MAN.x, kz = z - MAN.z; y += 0.85f * std::exp(-(kx * kx / 5 + kz * kz / 14)); }
  if (e < 0) y -= -e * 1.7f + 1.8f * (1 - std::exp(e * 0.9f));
  return y;
}
static std::vector<float> TOP; // tangent of the upper edge of the painted ledge, every 0.05 degrees from -45
static void findEdge() {
  TOP.resize(1801);
#pragma omp parallel for
  for (int i = 0; i < 1801; i++) { float a = (-45 + i * 0.05f) * DEG, best = -9; for (float r = 9.5f; r < 78; r += 0.05f) { float x = std::sin(a) * r, z = std::cos(a) * r; if (x < -95 || x > 95) break; best = std::max(best, (ledge(x, z, 0.05f).h - EYE) / r); } TOP[i] = best; }
}
/** The highest ground at a place that the painting hides behind its ledge, with some air left. */
static float ceiling(float x, float z) {
  float r = std::hypot(x, z), az = std::atan2(x, z) / DEG; if (std::fabs(az) >= 44.9f || r < 40) return 1e3f;
  float u = (az + 45) / 0.05f; int k = (int)u; float t = 0, W = 0; for (int d = -40; d <= 40; d += 4) { float w = 1 - std::fabs(d) / 44.f, low = 9; for (int e = -24; e <= 24; e += 4) low = std::min(low, TOP[std::clamp(k + d + e, 0, 1800)]); t += w * low; W += w; }
  return EYE + r * t / W - 0.9f - 7 * sstep(50, 190, r);
}

// The lava broke into blocks as it cooled: the middle of the block that a place belongs to, and its number.
struct Block { float x, z, r, r2, edge; };
static Block block(float x, float z, float L, uint32_t seed) {
  float wx = x + 0.16f * L * gnoise(x / (L * 0.55f), z / (L * 0.55f), seed + 1), wz = z + 0.16f * L * gnoise(x / (L * 0.55f), z / (L * 0.55f), seed + 2), u = wx + 0.35f * wz; Cell c = worley(u / (L * 1.25f), wz / (L * 0.8f), seed);
  float cz = c.cy * L * 0.8f, cx = c.cx * L * 1.25f - 0.35f * cz; return {cx, cz, ((c.id >> 5) & 255) / 255.f, ((c.id >> 13) & 255) / 255.f, (c.f2 - c.f1) * L}; }
/** How far inside a sheet, in metres (below 0: outside), without its broken edge. */
static float within(const Sheet& s, float x, float z) { float best = -1e9f; for (auto& b : s.on) { float t = b.turn * DEG, dx = x - b.x, dz = z - b.z, u = (dx * std::cos(t) + dz * std::sin(t)) / b.a, v = (-dx * std::sin(t) + dz * std::cos(t)) / b.b; best = std::max(best, (1 - std::sqrt(u * u + v * v)) * std::min(b.a, b.b)); } return best; }

static float smax(float a, float b, float k) { float h = sat(0.5f + 0.5f * (a - b) / k); return mixf(b, a, h) + k * h * (1 - h); }

/** Distance from every sample to the nearest one that is set, and which one that is (Felzenszwalb & Huttenlocher). */
static void nearest(const std::vector<uint8_t>& set, std::vector<float>& d, std::vector<int>& who) {
  const float INF = 1e12f; d.assign(set.size(), INF); who.assign(set.size(), -1);
#pragma omp parallel for
  for (int j = 0; j < NZ; j++) { // along x first
    int last = -1; for (int i = 0; i < NX; i++) { size_t c = (size_t)j * NX + i; if (set[c]) last = i; if (last >= 0) { d[c] = (i - last) * (i - last); who[c] = last; } }
    last = -1; for (int i = NX - 1; i >= 0; i--) { size_t c = (size_t)j * NX + i; if (set[c]) last = i; if (last >= 0 && (float)(last - i) * (last - i) < d[c]) { d[c] = (last - i) * (last - i); who[c] = last; } }
  }
#pragma omp parallel for
  for (int i = 0; i < NX; i++) {
    std::vector<int> v(NZ); std::vector<float> z(NZ + 1), f(NZ); std::vector<int> w(NZ); int k = -1;
    for (int j = 0; j < NZ; j++) { f[j] = d[(size_t)j * NX + i]; w[j] = who[(size_t)j * NX + i]; }
    for (int q = 0; q < NZ; q++) { if (f[q] >= INF) continue; float s = -INF; while (k >= 0) { s = ((f[q] + (float)q * q) - (f[v[k]] + (float)v[k] * v[k])) / (2.f * q - 2.f * v[k]); if (s <= z[k]) k--; else break; } if (k < 0) s = -INF; k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    if (k < 0) continue; int top = k; k = 0;
    for (int q = 0; q < NZ; q++) { while (k < top && z[k + 1] < q) k++; size_t c = (size_t)q * NX + i; d[c] = std::sqrt((float)(q - v[k]) * (q - v[k]) + f[v[k]]) * DX; who[c] = v[k] * NX + w[v[k]]; }
  }
}
struct Rim { float x, z, y; };
/** Heights of a rim, spread outwards: near it exactly, far away the mean of a longer piece. */
static float spread(const std::vector<Rim>& rim, float x, float z) {
  float W = 0, Y = 0; for (auto& r : rim) { float dx = x - r.x, dz = z - r.z, k = 1 / (dx * dx + dz * dz + 1.5f); k *= k; k *= k; W += k * 1e6f; Y += k * 1e6f * r.y; } return Y / W;
}

/** The brook that crosses the way: distance to it, and how far down it one is (0..1). */
static const float BROOK[][2] = {{-57, 243}, {-52, 240.5f}, {-47, 238.5f}, {-43, 235.3f}, {-38.5f, 233.6f}, {-34.5f, 230}, {-30.5f, 228.2f}, {-26, 224.5f}, {-20, 221}, {-12, 217}, {-3, 212}, {9, 207}, {20, 202}, {33, 199}, {48, 192}, {63, 186}};
static float brook(float x, float z, float& d) {
  const int n = 16; d = 1e9f; float at = 0; x += 0.5f * gnoise(x / 2.1f, z / 2.1f, 481); z += 0.5f * gnoise(x / 2.1f, z / 2.1f, 482);
  for (int i = 0; i + 1 < n; i++) { float ax = BROOK[i][0], az = BROOK[i][1], ex = BROOK[i + 1][0] - ax, ez = BROOK[i + 1][1] - az, t = sat(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)), q = std::hypot(x - ax - t * ex, z - az - t * ez); if (q < d) { d = q; at = (i + t) / (n - 1); } }
  return at;
}

/** How far the ground has fallen t metres outside a rim that stands H metres over the plain: a cliff, a bench, a lower cliff, scree. */
static float fall(float t, float H, float steep, float v) {
  float c1 = 2.5f + (0.16f + 0.05f * v) * H, c2 = (0.17f - 0.05f * v) * H, t1 = c1 / steep, bench = 2 + 0.05f * H, t2 = c2 / (steep * 0.8f), y = 0;
  y += std::min(t, t1) * steep; t -= t1; if (t <= 0) return y; y += std::min(t, bench) * 0.45f; t -= bench; if (t <= 0) return y; y += std::min(t, t2) * steep * 0.8f; t -= t2; if (t <= 0) return y;
  return y + 0.78f * t + 0.0012f * t * t;
}
static float layers(float h, float x, float z) { // 1: hard lava that stands as a cliff, 0: soft, a ledge
  float y = h + 5 * fbm(x / 130, z / 130, 441, 3) + 0.03f * x; return sstep(-0.10f, 0.14f, gnoise(y / 11.5f, 0.37f, 442) + 0.5f * gnoise(y / 4.6f, 9.1f, 443));
}
/** Benches along the slopes, cut by joints: the lava came in layers. low: the height without small bumps, or every bump would become a hat. */
static float benches(float x, float z, float h, float low, float k) {
  if (k <= 0) return h; float y = low + 4 * gnoise(x / 70, z / 70, 471) + 1.3f * gnoise(x / 17, z / 17, 472) + 0.5f * gnoise(x / 5, z / 5, 476);
  for (float T : {11.f, 4.3f, 1.9f}) { float u = y / T + 0.7f * gnoise(y / (T * 2.3f), x / 300, 474), f = u - std::floor(u), g = f * f * f * (f * (f * 6 - 15) + 10); h += k * 0.72f * T * (g - f) * sstep(-0.25f, 0.30f, gnoise(x / (T * 9), z / (T * 9), 473) + 0.3f * gnoise(y / (T * 1.7f), 3.3f, 475)); }
  return h;
}

struct Rain { float inertia = 0.05f, capacity = 0.05f, deposit = 0.22f, erode = 0.35f, evaporate = 0.010f, gravity = 3; int life = 160, radius = 2; float hard = 0.75f; };
static void rain(Field& g, size_t drops, Rain p, uint32_t seed, Field& flow, Field& gravel, const Field& free_) {
  const float inv = 1 / DX; struct B { int i, j; float w; }; std::vector<B> brush; float tot = 0;
  for (int j = -p.radius; j <= p.radius; j++) for (int i = -p.radius; i <= p.radius; i++) { float w = p.radius + 0.5f - std::hypot((float)i, (float)j); if (w > 0) { brush.push_back({i, j, w}); tot += w; } } for (auto& b : brush) b.w /= tot;
  for (auto& h : g.h) h *= inv;
#pragma omp parallel for schedule(dynamic, 4096)
  for (size_t d = 0; d < drops; d++) {
    float x = 4 + h01((int)d, 1, seed) * (NX - 9), y = 4 + h01((int)d, 2, seed) * (NZ - 9), dx = 0, dy = 0, speed = 1, water = 1, load = 0;
    for (int l = 0; l < p.life; l++) {
      int i = (int)x, j = (int)y; float u = x - i, v = y - j; float* q = &g.h[(size_t)j * NX + i];
      float gx = (q[1] - q[0]) * (1 - v) + (q[NX + 1] - q[NX]) * v, gy = (q[NX] - q[0]) * (1 - u) + (q[NX + 1] - q[1]) * u, h = (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[NX] * (1 - u) + q[NX + 1] * u) * v;
      dx = dx * p.inertia - gx * (1 - p.inertia); dy = dy * p.inertia - gy * (1 - p.inertia); float m = std::hypot(dx, dy); if (m < 1e-6f) break; dx /= m; dy /= m; x += dx; y += dy;
      if (x < 4 || y < 4 || x > NX - 6 || y > NZ - 6) break;
      int i2 = (int)x, j2 = (int)y; float u2 = x - i2, v2 = y - j2; const float* r = &g.h[(size_t)j2 * NX + i2];
      float h2 = (r[0] * (1 - u2) + r[1] * u2) * (1 - v2) + (r[NX] * (1 - u2) + r[NX + 1] * u2) * v2, dh = h2 - h, cap = std::max(-dh * speed * water * p.capacity, 0.0004f), may = free_.at(i, j);
      flow.at(i, j) += water; if (h2 * DX < 1.0f) break;
      if (load > cap || dh > 0) { float s = dh > 0 ? std::min(dh, load) : (load - cap) * p.deposit; load -= s; s *= may; q[0] += s * (1 - u) * (1 - v); q[1] += s * u * (1 - v); q[NX] += s * (1 - u) * v; q[NX + 1] += s * u * v; gravel.at(i, j) += s; }
      else { float soft = 1 - p.hard * layers(h * DX, X0 + i * DX, Z0 + j * DX), s = std::min((cap - load) * p.erode * soft, -dh) * may; load += s; for (auto& b : brush) g.at(i + b.i, j + b.j) -= s * b.w; }
      speed = std::min(std::sqrt(std::max(0.f, speed * speed - dh * p.gravity)), 9.f); water *= 1 - p.evaporate;
    }
  }
  for (auto& h : g.h) h *= DX;
}
static void soften(Field& f, int passes) { for (int k = 0; k < passes; k++) { Field c = f;
#pragma omp parallel for
  for (int j = 1; j < NZ - 1; j++) for (int i = 1; i < NX - 1; i++) f.at(i, j) = 0.25f * c.at(i, j) + 0.125f * (c.at(i - 1, j) + c.at(i + 1, j) + c.at(i, j - 1) + c.at(i, j + 1)) + 0.0625f * (c.at(i - 1, j - 1) + c.at(i + 1, j - 1) + c.at(i - 1, j + 1) + c.at(i + 1, j + 1)); } }

int main(int argc, char** argv) {
  std::string in = "work/full", out = argv[1]; float millions = argc > 2 ? atof(argv[2]) : 2; double t0 = now();
  if (!L0.load(in + "/land.f32") || !L1.load(in + "/near.f32")) return 1;
  walkWay(); findEdge(); fprintf(stderr, "%5.1fs way of %.0f m\n", now() - t0, WAY.back().s);
  const size_t N = (size_t)NX * NZ; Field h, free_(1), flow, gravel; std::vector<Near2> way(N); std::vector<uint8_t> top(N);

  // where the ledge, the crest and the sheets are
  auto inside = [&](float x, float z) { // the ledge: as painted in front, behind and at the sides as it likes
    float back = -20 + 6 * gnoise(x / 21, 7.7f, 411) + 2.5f * gnoise(x / 7, 3.1f, 412) - 0.22f * std::max(0.f, -40 - x), right = 58 + 7 * gnoise(z / 14, 1.9f, 413) + 2 * gnoise(z / 5, 4.9f, 414), left = -84 + 9 * gnoise(z / 19, 6.1f, 417) + 3 * gnoise(z / 6, 8.2f, 418), front = edgeZ(std::max(x, -66.f));
    if (x < -66) front += -0.62f * (-66 - x) + 5 * gnoise(x / 17, 5.5f, 415) * sstep(-66, -80, x) + 1.5f * gnoise(x / 5, 2.5f, 416) * sstep(-66, -80, x);
    if (x < -68 || x > 50) { Block b = block(x, z, 5, 460); float k = 0.8f; z = mixf(z, b.z, k); x = mixf(x, b.x, k); }
    return z < front && z > back && x < right && x > left; };
  auto ledgeTop = [&](float x, float z) {
    float y = profile(clampf(x, -95, 95)) + 0.75f * gnoise(x / 15, z / 15, 103) + 0.42f * gnoise(x / 6.3f, z / 6.3f, 104), kx = x - MAN.x, kz = z - MAN.z; y += 0.85f * std::exp(-(kx * kx / 5 + kz * kz / 14));
    float o = std::max(0.f, -95 - x); y += 5 * sstep(0, 40, o) - 0.0042f * o * o; float b = std::max(0.f, 6 - z) * sstep(-20, -90, x); y -= 0.10f * b;
    float far_ = sstep(-66, -74, x); if (far_ > 0) { Block q = block(x, z, 6, 462); y += far_ * (1.1f * (q.r - 0.7f) + 0.5f * gnoise(x / 11, z / 11, 463)); } return y; };
  auto lumps = [&](float x, float z) { return 0.9f * gnoise(x / 17, z / 17, 405) + 0.45f * gnoise(x / 7.2f, z / 7.2f, 406); };
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < NZ; j++) for (int i = 0; i < NX; i++) { float x = X0 + i * DX, z = Z0 + j * DX; size_t c = (size_t)j * NX + i; way[c] = ask(x, z); top[c] = inside(x, z); }

  /** Lays one sheet on the ground: level where it is, falling away outside. in(x, z): metres inside, height(x, z, metres inside): its top. */
  Field ground_(-99); std::vector<float> off(N, 1e9f), dTop; std::vector<uint8_t> on(N, 0); std::vector<int> who; nearest(top, dTop, who);
  auto lay = [&](auto in, auto height, float broken, float cliff, bool ledge) {
    std::vector<uint8_t> set(N); std::vector<float> deep(N), d; std::vector<int> w;
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < NZ; j++) for (int i = 0; i < NX; i++) { size_t c = (size_t)j * NX + i; float x = X0 + i * DX, z = Z0 + j * DX; deep[c] = in(x, z); set[c] = deep[c] > 0; }
    nearest(set, d, w); std::vector<Rim> r;
    for (int j = 1; j < NZ - 1; j++) for (int i = 1; i < NX - 1; i++) { size_t c = (size_t)j * NX + i; if (!set[c] || (set[c - 1] && set[c + 1] && set[c - NX] && set[c + NX]) || hsh(i, j, 77) % 3) continue; float x = X0 + i * DX, z = Z0 + j * DX; r.push_back({x, z, height(x, z, deep[c])}); }
#pragma omp parallel for schedule(dynamic, 8)
    for (int j = 0; j < NZ; j++) for (int i = 0; i < NX; i++) {
      size_t c = (size_t)j * NX + i; float x = X0 + i * DX, z = Z0 + j * DX, g; if (d[c] > 150) continue; if (d[c] < off[c]) off[c] = d[c]; if (set[c]) on[c] = 1;
      if (set[c]) g = height(x, z, deep[c]);
      else { float y = spread(r, x, z), H = std::max(y, 0.f), t = d[c], big = fbm(x / 62, z / 62, 408, 3), rough = gnoise(x / 23, z / 23, 420), ribs = ridged(x / 38 + 0.3f * gnoise(x / 20, z / 20, 409), z / 38, 410, 4), v = gnoise(x / 47, z / 47, 421), grow = ledge ? 1 : sstep(1, 22, H);
        float steep = cliff * mixf(0.42f, 1.25f, sstep(-0.32f, 0.22f, gnoise(x / 41, z / 41, 407) + 0.10f * sstep(-2, 2, way[c].side))); float wave = sstep(1, 14, t) * grow * (6 * (0.5f - ribs) + 2.6f * rough) + 0.40f * big * t * sstep(2, 20, t); g = y - fall(t + std::max(wave, -0.33f * t), H, mixf(0.35f, steep, grow), v); } // never back to the height of the rim, or there would be chimneys
      float& o = ground_.h[c]; o = o < -90 ? g : smax(o, g, set[c] && broken > 0.5f ? 0.35f : 1.6f);
    } };
  auto edge = [&](float x, float z, float broken, auto f) { // how far inside, with an edge broken along the blocks
    float n = 3.4f * gnoise(x / 26, z / 26, 401) + 1.9f * gnoise(x / 10.5f, z / 10.5f, 402) + 0.8f * gnoise(x / 4.1f, z / 4.1f, 403); if (broken <= 0) return f(x, z) + n;
    Block a = block(x, z, 5.2f, 455), b = block(x, z, 2.3f, 458); return mixf(f(x, z), 0.55f * f(a.x, a.z) + 0.45f * f(b.x, b.z), 0.85f * broken) + n * 0.8f + broken * (1.8f * (a.r - 0.5f) + 0.9f * (b.r - 0.5f)); };
  auto slump = [&](float x, float z, float deep, float broken) { // blocks at the edge have sunk and lean out
    if (deep > 6 || broken <= 0) return 0.f; Block a = block(x, z, 5.2f, 455), b = block(x, z, 2.3f, 458); return -broken * sstep(5.5f, 0.5f, deep) * (2.6f * std::max(0.f, a.r2 - 0.45f) + 1.0f * std::max(0.f, b.r2 - 0.5f)); };
  lay([&](float x, float z) { return inside(x, z) ? 1.f : -1.f; }, [&](float x, float z, float) { return ledgeTop(x, z); }, 0, 2.7f, true);
  lay([&](float x, float z) { size_t c = (size_t)std::clamp((int)std::lround((z - Z0) / DX), 0, NZ - 1) * NX + std::clamp((int)std::lround((x - X0) / DX), 0, NX - 1); const Near2& q = way[c]; float w = std::max(3.f, mixf(q.left, q.right, sstep(-2, 2, q.side)));
      return edge(x, z, 1, [&](float u, float v) { size_t k = (size_t)std::clamp((int)std::lround((v - Z0) / DX), 0, NZ - 1) * NX + std::clamp((int)std::lround((u - X0) / DX), 0, NX - 1); return w * 0.9f - way[k].r; }) * std::min(1.f, w / 6); },
    [&](float x, float z, float deep) { size_t c = (size_t)std::lround((z - Z0) / DX) * NX + std::lround((x - X0) / DX); return way[c].y + sstep(2, 9, way[c].r) * lumps(x, z) + slump(x, z, deep, 1) * sstep(2, 5, way[c].r); }, 1, 2.6f, false);
  for (auto& s : SHEETS) lay([&](float x, float z) { if (within(s, x, z) < -14) return -1.f; return edge(x, z, s.broken, [&](float u, float v) { return within(s, u, v); }); },
    [&](float x, float z, float deep) { size_t c = (size_t)std::lround((z - Z0) / DX) * NX + std::lround((x - X0) / DX); const Near2& q = way[c]; float y = s.y + s.dx * (x - s.on[0].x) + s.dz * (z - s.on[0].z) + 1.1f * lumps(x, z); if (std::fabs(y - q.y) < 5) y = mixf(y, q.y + 0.3f * lumps(x, z), sstep(12, 4, q.r)); return y + slump(x, z, deep, s.broken); }, s.broken, 2.7f, false);
  fprintf(stderr, "%5.1fs sheets\n", now() - t0);

  Field raw, low; // the ground before the benches, and without its small bumps
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < NZ; j++) for (int i = 0; i < NX; i++) { size_t c = (size_t)j * NX + i; float x = X0 + i * DX, z = Z0 + j * DX; raw.h[c] = top[c] ? ledgeTop(x, z) : smax(ground_.h[c], hill(x, z, 1), 5); }
  low = raw; soften(low, 70);
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < NZ; j++) for (int i = 0; i < NX; i++) {
    float x = X0 + i * DX, z = Z0 + j * DX, sand = sandy(x, z, river(x, z)), m = hill(x, z, 1); size_t c = (size_t)j * NX + i; const Near2& q = way[c];
    float g = raw.h[c];
    float wild = top[c] ? 0 : sstep(1.5f, 7, dTop[c]) * (on[c] ? 0 : sstep(0, 4, off[c])) * sstep(2, 14, g); // off the terraces nature does what it wants
    float own = sstep(3.5f, 9, q.r) * (on[c] ? 1 : 0); if (own > 0 && !top[c]) for (float T : {2.6f, 1.2f}) { float y = g + 0.9f * gnoise(x / 13, z / 13, 477) + 0.35f * gnoise(x / 4.2f, z / 4.2f, 478), u = y / T, f = u - std::floor(u); g += own * 0.7f * T * (sstep(0.3f, 0.7f, f) - f) * sstep(-0.3f, 0.2f, gnoise(x / (T * 8), z / (T * 8), 479)); }
    g = benches(x, z, g, low.h[c] + 0.25f * (g - low.h[c]), wild); g += wild * (2.0f * (ridged(x / 19 + 0.3f * gnoise(x / 11, z / 11, 430), z / 19, 431, 4) - 0.45f) + 0.5f * gnoise(x / 3.1f, z / 3.1f, 432));
    if (!top[c]) for (auto& r : ROCKS) { float d0 = std::hypot(x - r[0], z - r[1]); if (d0 > r[2] + 5) continue; Block a = block(x, z, 2.9f, 465), b = block(x, z, 1.5f, 468); float k = sstep(r[2], r[2] * 0.45f, std::hypot(a.x - r[0], a.z - r[1])) * (0.45f + 0.55f * a.r), k2 = sstep(r[2] * 0.9f, r[2] * 0.3f, std::hypot(b.x - r[0], b.z - r[1])) * (0.3f + 0.7f * b.r); if (k + k2 > 0) g += r[3] * (0.75f * k + 0.35f * k2) * sstep(0.02f, 0.35f, a.edge) * (1 + 0.10f * (x - a.x) * (a.r2 - 0.5f)); }
    if (!top[c]) { float most = std::max(ceiling(x, z), 0.f), cut = g - most; if (cut > -1) { // what would stand in the picture is broken off lower: steps and gullies, not a cone
      float y = most + 1.6f * gnoise(x / 14, z / 14, 485) + 0.7f * gnoise(x / 5, z / 5, 486), low2 = most - 1.3f; for (float T : {5.2f, 2.1f}) { float u = y / T, f = u - std::floor(u); low2 += 0.8f * T * (sstep(0.30f, 0.70f, f) - f) - 0.32f * T; } low2 -= 1.5f * ridged(x / 16, z / 16, 487, 4); g = mixf(g, std::min(g, low2), sstep(-1, 1.5f, cut)); g = std::min(g, most); } }
    float in = std::min(std::min(x - X0, X0 + (NX - 1) * DX - x), std::min(z - Z0, Z0 + (NZ - 1) * DX - z)); g = mixf(m, g, sstep(0, 26, in)); g = in < 1 ? std::max(g, sand) : smax(g, sand, 0.5f * sstep(1, 20, in) + 1e-3f); // the border belongs to both of us
    { float b, k = brook(x, z, b); g -= (0.9f + 2.2f * sstep(0.45f, 0.8f, k)) * std::exp(-b * b / (1.2f + 7 * k * k)) * sstep(4, 16, g); }
    h.at(i, j) = g; free_.at(i, j) = top[c] ? 0 : (0.15f + 0.85f * sstep(4, 9, q.r)) * (on[c] ? 0.45f : 1.f) * sstep(0.5f, 4, dTop[c]) * sstep(2, 12, in);
  }
  fprintf(stderr, "%5.1fs shape\n", now() - t0);
  if (millions > 0) { Rain p; rain(h, (size_t)(millions * 1e6f), p, 33, flow, gravel, free_); fprintf(stderr, "%5.1fs rain\n", now() - t0); }
  // the way itself: washed out, even enough for feet; level places at the seven stops
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < NZ; j++) for (int i = 0; i < NX; i++) { size_t c = (size_t)j * NX + i; if (top[c]) continue; float x = X0 + i * DX, z = Z0 + j * DX; const Near2& q = way[c]; float k = sstep(3.6f + 1.4f * gnoise(x / 14, z / 14, 454), 0.9f, q.r + 0.6f * gnoise(x / 3, z / 3, 450)); float y = q.y + 0.16f * gnoise(x / 2.7f, z / 2.7f, 451) + 0.22f * sstep(0.6f, 2.6f, q.r); if (dTop[c] < 6) y = std::min(y, ceiling(x, z) + 0.60f); /* right behind the ledge: down from its rim, but never up into the picture */ { float b; brook(x, z, b); y -= 0.55f * std::exp(-b * b / 0.9f); } h.at(i, j) = std::max(mixf(h.at(i, j), y, k), std::min(h.at(i, j), 0.8f));
    for (auto& s : MARKS) if (s.site) { float d = std::hypot(x - s.x, z - s.z), e = sstep(6.0f, 2.4f, d + 0.5f * gnoise(x / 2.2f, z / 2.2f, 452)); if (e > 0) h.at(i, j) = mixf(h.at(i, j), s.y + 0.03f * gnoise(x / 1.3f, z / 1.3f, 453), e); } }

  auto save = [&](const char* name, const Field& a) { FILE* f = fopen((out + "/" + name).c_str(), "wb"); fwrite(a.h.data(), 4, N, f); fclose(f); };
  save("base.f32", h); save("flow.f32", flow); save("gravel.f32", gravel); { Field r; for (size_t c = 0; c < N; c++) r.h[c] = way[c].r; save("dist.f32", r); for (size_t c = 0; c < N; c++) r.h[c] = top[c] ? -1 : dTop[c]; save("off.f32", r); }
  // what grows and lies where: moss (128 is as in the noise), slabs, gravel, sand; one sample per metre
  { const int W = 461, H = 761; std::vector<uint8_t> o((size_t)W * H * 4); soften(gravel, 3);
#pragma omp parallel for
    for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
      float x = X0 + i, z = Z0 + j, y = h.get(x, z); int a = std::min(NX - 1, i * 2), b = std::min(NZ - 1, j * 2); size_t c = (size_t)b * NX + a; const Near2& q = way[c]; uint8_t* p = &o[((size_t)j * W + i) * 4];
      float gx = (h.get(x + 1, z) - h.get(x - 1, z)) / 2, gz = (h.get(x, z + 1) - h.get(x, z - 1)) / 2, steep = std::hypot(gx, gz), hollow = (h.get(x + 5, z) + h.get(x - 5, z) + h.get(x, z + 5) + h.get(x, z - 5)) / 4 - y;
      float e = edgeZ(x) - z, moss, slab, grit, sand;
      moss = 0.20f * sstep(-6, -20, x) * sstep(24, 34, z) - 0.40f * sstep(29, 21, z) + 0.16f * sstep(9, 19, x) - 0.34f * sstep(37, 24, z) * sstep(17, 6, std::fabs(x)) - 0.62f * sstep(41.5f, 36, z) * sstep(12, 6, std::fabs(x - 1.5f)) - 0.30f * sstep(3.5f, 0, e); slab = 1; grit = 0; sand = 0; // the ledge, as painted
      if (!top[c]) { // the way down
        float n = gnoise(x / 31, z / 31, 501), n2 = gnoise(x / 12, z / 12, 502), path = sstep(4.6f, 1.2f, q.r), slope = sstep(338, 356, q.s) * sstep(452, 430, q.s) * sstep(30, 18, q.r);
        moss = 0.05f + 0.16f * n + 0.10f * sstep(0, 1.2f, hollow) - 0.55f * sstep(0.75f, 1.35f, steep) - 0.50f * path + 0.34f * slope + 0.10f * sstep(-3, -10, q.side) - 0.75f * sstep(7, 2.5f, y) - 0.22f * sstep(505, 545, q.s) * sstep(30, 15, q.r) - 0.16f * sstep(3, 0.5f, dTop[c]);
        slab = (1 - 0.8f * sstep(0.45f, 1.0f, steep)) * mixf(1, 0.34f, path) * (1 - 0.55f * slope) * sstep(2, 7, y) * (1 - 0.35f * sstep(0.1f, 0.6f, n2 * 0.6f + n * 0.6f));
        float way2 = sstep(2.5f, 0.6f, q.r + 0.7f * n2) * (0.72f + 0.28f * sstep(-0.35f, 0.25f, gnoise(x / 6.5f, z / 6.5f, 503))); grit = std::max(0.93f * way2, 0.62f * sstep(0.02f, 0.16f, gravel.get(x, z) * 0.02f) * sstep(1.0f, 0.55f, steep)); grit = std::max(grit, sstep(505, 570, q.s) * sstep(30, 17, q.r)); grit *= sstep(1.3f, 0.8f, steep);
        for (auto& s : MARKS) if (s.site) grit = std::max(grit, 0.80f * sstep(3.6f, 1.6f, std::hypot(x - s.x, z - s.z))), slab *= 1 - 0.8f * sstep(3.4f, 1.8f, std::hypot(x - s.x, z - s.z)), moss -= 0.5f * sstep(3.2f, 1.6f, std::hypot(x - s.x, z - s.z));
        float low = sstep(5.5f, 1.2f, y); sand = std::max(low, 0.65f * sstep(520, 590, q.s) * sstep(24, 12, q.r)); grit = std::max(grit, low);
      }
      p[0] = (uint8_t)clampf(std::lround(128 + 127.5f * moss), 0, 255); p[1] = (uint8_t)std::lround(255 * sat(slab)); p[2] = (uint8_t)std::lround(255 * sat(grit)); bool plain = y < 3; for (int dj = -1; dj <= 1 && plain; dj++) for (int di = -1; di <= 1 && plain; di++) { float u = clampf(x + di, X0, X0 + W - 1), v = clampf(z + dj, Z0, Z0 + H - 1), s = sandy(u, v, river(u, v)); plain = hill(u, v) < s + 0.02f && std::fabs(h.get(u, v) - s) < 0.04f; }
      p[3] = plain ? 255 : (uint8_t)std::lround(247 * sat(sand)); // 255: here lies nothing but Far's plain (sand and river bed, no foot of a hill), and Far draws it
    }
    FILE* f = fopen((out + "/masks.u8").c_str(), "wb"); fwrite(o.data(), 1, o.size(), f); fclose(f); }
  FILE* f = fopen((out + "/way.txt").c_str(), "w"); for (size_t i = 0; i < WAY.size(); i += 4) fprintf(f, "%.2f %.2f %.2f %.1f\n", WAY[i].x, -WAY[i].z, h.get(WAY[i].x, WAY[i].z), WAY[i].s); fclose(f);
  f = fopen((out + "/sites.txt").c_str(), "w"); for (auto& s : MARKS) if (s.site) fprintf(f, "%s %.2f %.2f %.2f\n", s.site, s.x, -s.z, h.get(s.x, s.z)); fclose(f);
  { // on over the plain to the far fire: the cheapest way, water costs, hills cost more
    const float D = 4, x0 = -140, z0 = 600; const int W = 130, H = 200; auto id = [&](float x, float z) { return (int)std::lround((z - z0) / D) * W + (int)std::lround((x - x0) / D); };
    std::vector<float> cost(W * H), best(W * H, 1e9f); std::vector<int> from(W * H, -1);
#pragma omp parallel for
    for (int c = 0; c < W * H; c++) { float x = x0 + (c % W) * D, z = z0 + (c / W) * D, d = river(x, z), y = hill(x, z); cost[c] = 1 + 5.0f * sstep(-3, 3, d) + 9 * sstep(6, 30, d) + 6 * sstep(1.5f, 9, y) + 0.5f * sstep(-9, -1, d); }
    typedef std::pair<float, int> P; std::priority_queue<P, std::vector<P>, std::greater<P>> open; int a = id(MARKS.back().x, MARKS.back().z), b = id(118, 1330); best[a] = 0; open.push({0, a});
    while (!open.empty()) { auto [q, c] = open.top(); open.pop(); if (q > best[c]) continue; if (c == b) break; int i = c % W, j = c / W;
      for (int dj = -2; dj <= 2; dj++) for (int di = -2; di <= 2; di++) { if (std::abs(di) + std::abs(dj) == 0 || (std::abs(di) != 1 && std::abs(dj) != 1 && std::abs(di) + std::abs(dj) != 1)) continue; int u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= W || v >= H) continue; int k = v * W + u; float g = q + std::hypot((float)di, (float)dj) * D * 0.5f * (cost[c] + cost[k]); if (g < best[k]) { best[k] = g; from[k] = c; open.push({g, k}); } } }
    std::vector<V2> p; for (int c = b; c >= 0; c = from[c]) p.push_back({x0 + (c % W) * D, z0 + (c / W) * D}); std::reverse(p.begin(), p.end());
    for (int k = 0; k < 60; k++) { auto q = p; for (size_t i = 1; i + 1 < p.size(); i++) p[i] = {0.5f * q[i].x + 0.25f * (q[i - 1].x + q[i + 1].x), 0.5f * q[i].y + 0.25f * (q[i - 1].y + q[i + 1].y)}; }
    f = fopen((out + "/on.txt").c_str(), "w"); for (size_t i = 3; i < p.size(); i += 3) fprintf(f, "%.1f %.1f %.2f\n", p[i].x, -p[i].y, river(p[i].x, p[i].y)); fprintf(f, "%.1f %.1f 0\n", 118.f, -1330.f); fclose(f); }
  float worst = 0; for (size_t i = 6; i < WAY.size(); i++) worst = std::max(worst, std::fabs(WAY[i].y - WAY[i - 6].y) / (WAY[i].s - WAY[i - 6].s)); fprintf(stderr, "steepest on the way: %.1f degrees\n", std::atan(worst) / DEG);
  for (auto& m : MARKS) if (m.site) for (auto& w : WAY) if (std::hypot(w.x - m.x, w.z - m.z) < 0.3f) { fprintf(stderr, "%-12s at %5.0f m, ceiling %.0f, height %.1f\n", m.site, w.s, ceiling(m.x, m.z), h.get(m.x, m.z)); break; }
}
