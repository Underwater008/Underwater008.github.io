// Turns the sculpture into what the page loads:  person <out.bin> [triangles of the coat]
// Rest pose: the painting's. Every bone lies unturned in it, so a bone needs only its joint. All lengths leave here times 1.13.
#include "sculpt.h"
#include "wood.h"
#include "mesh.h"
#include "light.h"

static const float BIG = 1.13f, TOP = 0.985f; // where the skirt begins to swing
enum { PELVIS, SPINE, CHEST, NECK, HEAD, CLAV_L, ARM_L, FORE_L, HAND_L, FING_L, TIP_L, THUMB_L, CLAV_R, ARM_R, FORE_R, HAND_R, FING_R, TIP_R, THUMB_R, THIGH_L, SHIN_L, FOOT_L, TOE_L, THIGH_R, SHIN_R, FOOT_R, TOE_R, LOAD, STAFF, SKIRT = 32, COLS = 16, ROWS = 6, TAIL = SKIRT + COLS * ROWS, LINKS = 7, LOOPS = TAIL + LINKS, RING = 16, BRANCH = LOOPS + 2 * RING, PALETTE = BRANCH + 30 };
enum { CLOTH, WOOL, BOOT, GLOVE, STRAP, BARK, CUT, SOLE, DARK };

struct Weights { std::array<std::pair<int, float>, 12> w; int n = 0;
  void add(int b, float x) { if (x <= 1e-4f) return; for (int i = 0; i < n; i++) if (w[i].first == b) { w[i].second += x; return; } if (n < 12) w[n++] = {b, x}; }
  void trim() { std::sort(w.begin(), w.begin() + n, [](auto& a, auto& b) { return a.second > b.second; }); n = std::min(n, 4); float s = 0; for (int i = 0; i < n; i++) s += w[i].second; for (int i = 0; i < n; i++) w[i].second /= s; } };
struct Vertex { V3 p, n; float tone = 0.5f, ao = 1, bare = 1; int kind = CLOTH; Weights w; };
static std::vector<Vertex> VS; static std::vector<std::array<int, 3>> TS; static std::vector<int> TG; // triangle's group: 0 body, 1 load, 2 staff
struct Part { std::string name; int first, count; }; static std::vector<Part> PARTS;

static V3 bones[PALETTE];

// ---------------------------------------------------------------- weights

static V3 onSkirt(float a, float y) { Ring r = ring(y); float c = std::cos(a), s = std::sin(a), q = 1 / std::pow(std::pow(std::fabs(c) / r.w, 2.25f) + std::pow(std::fabs(s) / r.d, 2.25f), 1 / 2.25f); return {c * q, y, s * q + r.z}; }
static float rowY(float a, float v) { return mixf(TOP, hemAt(a), v / (ROWS - 1)); }
static Weights skirtWeights(V3 p) {
  Weights w; float a = std::atan2(p.z - ring(p.y).z, p.x); if (a < 0) a += 6.2831853f; float u = a / 6.2831853f * COLS, v = clampf((TOP - p.y) / (TOP - hemAt(a)) * (ROWS - 1), 0, ROWS - 1.0001f);
  int i = (int)u, j = (int)v; float fu = u - i, fv = v - j; auto id = [&](int c, int r) { return SKIRT + r * COLS + (c % COLS); };
  w.add(id(i, j), (1 - fu) * (1 - fv)); w.add(id(i + 1, j), fu * (1 - fv)); w.add(id(i, j + 1), (1 - fu) * fv); w.add(id(i + 1, j + 1), fu * fv); return w;
}
static Weights bodyWeights(V3 p) {
  Weights w; float a = sstep(1.03f, 1.12f, p.y), b = sstep(1.10f, 1.24f, p.y), arm[2], fore[2], sum = 0;
  float dt = std::min(torso(p), shoulders(p));
  for (int s = 0; s < 2; s++) { const Arm& r = ARM[s]; V3 ua = norm(r.e - r.s), fa = norm(r.w - r.e); float ds = std::min(along(p, r.s, r.e).d - 0.066f, along(p, r.e, r.w).d - 0.055f), k = sstep(-0.05f, 0.075f, dot(p - r.s, ua)) * sstep(0.050f, -0.005f, ds - std::max(dt, 0.f)); if (p.x * r.side < 0) k = 0; if (p.y > 1.49f) k = 0;
    fore[s] = k * sstep(-0.045f, 0.045f, dot(p - r.e, norm(ua + fa))); arm[s] = k - fore[s]; sum += k; }
  float ax = std::fabs(p.x), clav = sstep(0.05f, 0.16f, ax) * sstep(1.26f, 1.38f, p.y) * sstep(1.52f, 1.47f, p.y) * 0.9f, head = sstep(1.505f, 1.600f, p.y + 0.10f * std::max(0.f, -p.z - 0.05f)), neck = sstep(1.450f, 1.520f, p.y) * (1 - head);
  float rest = 1 - sum, trunk = rest * (1 - head - neck); w.add(HEAD, rest * head); w.add(NECK, rest * neck); w.add(PELVIS, trunk * (1 - a)); w.add(SPINE, trunk * a * (1 - b)); w.add(CHEST, trunk * a * b * (1 - clav)); w.add(p.x < 0 ? CLAV_L : CLAV_R, trunk * a * b * clav);
  w.add(ARM_L, arm[0]); w.add(FORE_L, fore[0]); w.add(ARM_R, arm[1]); w.add(FORE_R, fore[1]); return w;
}
static Weights coatWeights(V3 p) { return p.y < TOP ? skirtWeights(p) : bodyWeights(p); }

// ---------------------------------------------------------------- building blocks

/** Hollows darker, edges lighter. */
static float worn(const Field& f, V3 p, V3 n, float e) { V3 t = norm(cross(n, std::fabs(n.y) < 0.9f ? V3{0, 1, 0} : V3{1, 0, 0})), b = cross(n, t); float s = 0; for (V3 d : {t, t * -1, b, b * -1}) s += f(p + d * e); return s / (4 * e); }

static void begin(const char* name) { PARTS.push_back({name, (int)TS.size(), 0}); }
static void end() { PARTS.back().count = (int)TS.size() - PARTS.back().first; fprintf(stderr, "%-10s %6d triangles\n", PARTS.back().name.c_str(), PARTS.back().count); }
static void add(const Mesh& m, const Field& f, int group, const std::function<void(Vertex&)>& dress, int smooth = 0) {
  int base = (int)VS.size(); std::vector<Vertex> v(m.p.size());
#pragma omp parallel for schedule(dynamic, 64)
  for (size_t i = 0; i < v.size(); i++) { v[i].p = m.p[i]; v[i].n = m.n[i]; v[i].tone = f ? sat(0.5f + 3.2f * worn(f, m.p[i], m.n[i], 0.009f) + 2.2f * worn(f, m.p[i], m.n[i], 0.022f)) : 0.5f; dress(v[i]); }
  if (smooth) { // weights run into each other over the mesh
    std::vector<std::set<int>> near(v.size()); for (auto& t : m.t) for (int k = 0; k < 3; k++) { near[t[k]].insert(t[(k + 1) % 3]); near[t[k]].insert(t[(k + 2) % 3]); }
    for (int s = 0; s < smooth; s++) { std::vector<Weights> o(v.size()); for (size_t i = 0; i < v.size(); i++) { if (v[i].p.y < TOP) { o[i] = v[i].w; continue; } for (int k = 0; k < v[i].w.n; k++) o[i].add(v[i].w.w[k].first, 0.5f * v[i].w.w[k].second); float q = 0; for (int j : near[i]) if (v[j].p.y >= TOP) q++; for (int j : near[i]) if (v[j].p.y >= TOP) for (int k = 0; k < v[j].w.n; k++) o[i].add(v[j].w.w[k].first, 0.5f / q * v[j].w.w[k].second); } for (size_t i = 0; i < v.size(); i++) v[i].w = o[i]; }
  }
  for (auto& q : v) { q.w.trim(); VS.push_back(q); } for (auto& t : m.t) { TS.push_back({t[0] + base, t[1] + base, t[2] + base}); TG.push_back(group); }
}

/** A band along a line on a surface: flat, with rounded edges. */
struct Knot { V3 p, up; Weights w; };
static void band(const std::vector<Knot>& k, float half, float thick, int group, int kind, float tone, bool closed = false) {
  const int M = 6, n = (int)k.size(), base = (int)VS.size(); static const float X[M] = {-1, -1, -0.80f, 0.80f, 1, 1}, Y[M] = {-0.6f, 0.45f, 1, 1, 0.45f, -0.6f}, NX[M] = {-1, -0.8f, -0.25f, 0.25f, 0.8f, 1}, NY[M] = {0, 0.6f, 0.97f, 0.97f, 0.6f, 0};
  for (int i = 0; i < n; i++) { V3 a = k[closed ? (i + n - 1) % n : std::max(i - 1, 0)].p, b = k[closed ? (i + 1) % n : std::min(i + 1, n - 1)].p, t = norm(b - a), u = norm(k[i].up - t * dot(k[i].up, t)), s = cross(t, u);
    for (int j = 0; j < M; j++) { Vertex v; v.p = k[i].p + s * (X[j] * half) + u * (Y[j] * thick); v.n = norm(s * NX[j] + u * NY[j]); v.kind = kind; v.tone = tone + ((j == 2 || j == 3) ? 0.05f : -0.05f); v.w = k[i].w; v.w.trim(); VS.push_back(v); } }
  for (int i = 0; i < (closed ? n : n - 1); i++) for (int j = 0; j < M; j++) { int a = base + i * M + j, b = base + i * M + (j + 1) % M, c = base + (i + 1) % n * M + j, d = base + (i + 1) % n * M + (j + 1) % M; TS.push_back({a, b, c}); TS.push_back({b, d, c}); TG.push_back(group); TG.push_back(group); }
  if (!closed) for (int e : {0, n - 1}) for (int j = 1; j < M - 1; j++) { int o = base + e * M; if (e) TS.push_back({o, o + j + 1, o + j}); else TS.push_back({o, o + j, o + j + 1}); TG.push_back(group); }
}
static std::vector<V3> curve(const std::vector<V3>& c, int n, bool closed = false) { // Catmull-Rom, evenly spaced
  std::vector<V3> d; int m = (int)c.size(), segs = closed ? m : m - 1; auto at = [&](int i) { return closed ? c[(i % m + m) % m] : c[std::clamp(i, 0, m - 1)]; };
  for (int i = 0; i < segs; i++) for (int k = 0; k < 24; k++) { float t = k / 24.f; V3 a = at(i - 1), b = at(i), e = at(i + 1), f = at(i + 2); d.push_back(b + ((e - a) + ((a * 2 - b * 5 + e * 4 - f) + ((b - e) * 3 + f - a) * t) * t) * (0.5f * t)); }
  d.push_back(closed ? c[0] : c[m - 1]); std::vector<float> l(d.size(), 0); for (size_t i = 1; i < d.size(); i++) l[i] = l[i - 1] + len(d[i] - d[i - 1]);
  std::vector<V3> o; for (int i = 0; i < n; i++) { float w = l.back() * i / (closed ? n : n - 1); size_t j = 1; while (j + 1 < l.size() && l[j] < w) j++; o.push_back(mix3(d[j - 1], d[j], sat((w - l[j - 1]) / std::max(1e-6f, l[j] - l[j - 1])))); } return o;
}
/** A round piece of wood along a line. */
static void round_(const std::vector<V3>& c, const std::vector<float>& r, int sides, int group, float tone, uint32_t seed, const std::function<Weights(float)>& w, bool capA, bool capB, int kind = BARK) {
  int n = (int)c.size(), base = (int)VS.size(); V3 side{0, 0, 1};
  for (int i = 0; i < n; i++) { V3 t = norm(c[std::min(i + 1, n - 1)] - c[std::max(i - 1, 0)]); side = norm(side - t * dot(side, t)); V3 up = cross(t, side);
    for (int j = 0; j < sides; j++) { float a = 6.2831853f * j / sides, k = 1 + 0.13f * (h01(j, i, seed) - 0.5f) + 0.10f * (h01(j, 77, seed) - 0.5f); V3 d = side * std::cos(a) + up * std::sin(a); Vertex v; v.p = c[i] + d * (r[i] * k); v.n = norm(d + t * (0.25f * (h01(j, i, seed + 9) - 0.5f))); v.kind = kind; v.tone = sat(tone + 0.22f * (h01(j, i, seed + 3) - 0.5f)); v.w = w(i / (n - 1.f)); v.w.trim(); VS.push_back(v); } }
  for (int i = 0; i + 1 < n; i++) for (int j = 0; j < sides; j++) { int a = base + i * sides + j, b = base + i * sides + (j + 1) % sides, d = a + sides, e = b + sides; TS.push_back({a, b, d}); TS.push_back({b, e, d}); TG.push_back(group); TG.push_back(group); }
  for (int e = 0; e < 2; e++) if (e ? capB : capA) { int i = e ? n - 1 : 0, o = (int)VS.size(); V3 t = norm(e ? c[n - 1] - c[n - 2] : c[0] - c[1]); t = norm(t + V3{0, h01(5, e, seed) - 0.5f, h01(6, e, seed) - 0.5f} * 0.7f); // cut a little askew
    for (int j = 0; j < sides; j++) { Vertex v = VS[base + i * sides + j]; V3 d = v.p - c[i]; v.p = v.p + t * 0.0005f - norm(e ? c[n - 1] - c[n - 2] : c[0] - c[1]) * (dot(d, t) * 0.8f); VS[base + i * sides + j].p = v.p; v.n = t; v.kind = CUT; v.tone = 1; VS.push_back(v); } Vertex m = VS[o]; m.p = c[i]; m.tone = 0; VS.push_back(m); // on a cut end the tone is the distance from its middle
    for (int j = 0; j < sides; j++) { int a = o + j, b = o + (j + 1) % sides; if (e) TS.push_back({a, b, o + sides}); else TS.push_back({b, a, o + sides}); TG.push_back(group); } }
}
static Weights only(int b) { Weights w; w.add(b, 1); return w; }

// ---------------------------------------------------------------- the ropes around the wood

static std::vector<V3> hull(float x) { // tight around everything that crosses the plane x
  std::vector<V2> q; for (auto& s : WOOD) for (int part = 0; part < 2; part++) { V3 a = part ? s.m : s.a, b = part ? s.b : s.m; if ((a.x - x) * (b.x - x) > 0) continue; float t = (x - a.x) / (b.x - a.x); V3 c = mix3(a, b, t); float r = part ? mixf(s.r0 * 0.88f, s.r1, t) : mixf(s.r0, s.r0 * 0.88f, t); for (int k = 0; k < 10; k++) q.push_back({c.z + r * std::cos(k * 0.62832f), c.y + r * std::sin(k * 0.62832f)}); }
  std::sort(q.begin(), q.end(), [](V2 a, V2 b) { return a.x < b.x || (a.x == b.x && a.y < b.y); }); std::vector<V2> h(q.size() * 2); size_t k = 0; auto turn = [](V2 o, V2 a, V2 b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); };
  for (size_t i = 0; i < q.size(); i++) { while (k >= 2 && turn(h[k - 2], h[k - 1], q[i]) <= 0) k--; h[k++] = q[i]; } for (size_t i = q.size() - 1, t = k + 1; i-- > 0;) { while (k >= t && turn(h[k - 2], h[k - 1], q[i]) <= 0) k--; h[k++] = q[i]; } h.resize(k - 1);
  V2 c{0, 0}; for (V2 p : h) { c.x += p.x / h.size(); c.y += p.y / h.size(); } std::vector<V3> o;
  for (int i = 0; i < RING; i++) { float a = 6.2831853f * i / RING, dx = std::cos(a), dy = std::sin(a), best = 0; for (size_t j = 0; j < h.size(); j++) { V2 p = h[j], e = h[(j + 1) % h.size()]; float ex = e.x - p.x, ey = e.y - p.y, den = dx * ey - dy * ex; if (std::fabs(den) < 1e-9f) continue; float t = ((p.x - c.x) * ey - (p.y - c.y) * ex) / den, u = ((p.x - c.x) * dy - (p.y - c.y) * dx) / den; if (u >= -1e-4f && u <= 1.0001f && t > best) best = t; } o.push_back({x, c.y + dy * best, c.x + dx * best}); }
  return o;
}

int main(int argc, char** argv) {
  int want = argc > 2 ? atoi(argv[2]) : 5600; initWood(); double t0 = now();
  // ---- the coat with its hood
  { Field f = coat; Mesh m = nets(f, {-0.42f, 0.42f, -0.36f}, {0.55f, 1.83f, 0.30f}, 0.0046f); dust(m, 3000); fprintf(stderr, "%.0fs coat: %zu triangles\n", now() - t0, m.t.size());
    simplify(m, want, [](V3 p, V3 n) { V3 c = onSkirt(std::atan2(p.z, p.x), p.y); bool in = p.y < 0.87f && std::hypot(p.x, p.z) < std::hypot(c.x, c.z) - 0.006f && dot(n, V3{p.x, 0, p.z}) < 0; if (in) return 0.03f; if (p.y > 1.5f && hoodShape(p) < -0.006f) return 0.05f; if (p.y > 1.45f) return 1.5f; return p.y > 1.06f && p.z > 0.05f ? 0.35f : 1.f; });
    begin("coat"); add(m, f, 0, [&](Vertex& v) { v.w = coatWeights(v.p); v.kind = CLOTH; if (v.p.y > 1.49f && hoodShape(v.p) < -0.009f) { v.kind = DARK; } }, 4); end(); }
  // ---- legs
  for (int s = 0; s < 2; s++) { auto flip = [s](V3 p) { return s ? V3{-p.x, p.y, p.z} : p; }; int o = s ? 4 : 0; auto side = [&](Mesh& m) { if (s) { for (auto& p : m.p) p.x = -p.x; for (auto& n : m.n) n.x = -n.x; for (auto& t : m.t) std::swap(t[1], t[2]); } };
    float dummy; Field ft = [](V3 p) { return std::max(trousers(p), p.y - 0.925f); }, fb = [&](V3 p) { float so; return boot(p, so); }, fs = [&](V3 p) { float so; boot(p, so); return so; }; (void)dummy; begin(s ? "leg right" : "leg left");
    { Mesh m = nets(ft, {-0.24f, 0.22f, -0.17f}, {0.03f, 0.96f, 0.16f}, 0.0045f); dust(m, 500); simplify(m, 600, [](V3 p, V3) { return p.y > 0.6f ? 0.12f : 1.f; }); side(m); add(m, [&](V3 p) { return ft(flip(p)); }, 0, [&](Vertex& v) { V3 p = flip(v.p); float k = sstep(-0.06f, 0.06f, J::kneeL.y - p.y); v.w.add(THIGH_L + o, 1 - k); v.w.add(SHIN_L + o, k); v.kind = WOOL; }, 0); }
    { Mesh m = nets(fb, {-0.21f, 0.015f, -0.24f}, {-0.03f, 0.345f, 0.12f}, 0.0036f); dust(m, 500); simplify(m, 640, [](V3 p, V3) { return p.y > 0.28f ? 0.4f : 1.f; }); side(m); add(m, [&](V3 p) { return fb(flip(p)); }, 0, [&](Vertex& v) { V3 p = flip(v.p); float a = sstep(0.175f, 0.075f, p.y), t = sstep(-0.075f, -0.125f, p.z) * a; v.w.add(SHIN_L + o, 1 - a); v.w.add(FOOT_L + o, a - t); v.w.add(TOE_L + o, t); v.kind = BOOT; }, 0); }
    { Mesh m = nets(fs, {-0.21f, -0.015f, -0.24f}, {-0.03f, 0.05f, 0.12f}, 0.0036f); dust(m, 200); simplify(m, 200, [](V3, V3) { return 1.f; }); side(m); add(m, nullptr, 0, [&](Vertex& v) { V3 p = flip(v.p); float t = sstep(-0.075f, -0.125f, p.z); v.w.add(FOOT_L + o, 1 - t); v.w.add(TOE_L + o, t); v.kind = SOLE; }, 0); } end(); }
  // ---- hands
  for (int s = 0; s < 2; s++) { Hand h = s ? handR() : handL(); int o = s ? HAND_R : HAND_L; Mesh m = nets(glove, {-0.075f, -0.045f, -0.10f}, {0.090f, 0.185f, 0.05f}, 0.0028f); dust(m, 500); simplify(m, 460, [](V3 q, V3) { return q.y < 0 ? 0.3f : 1.f; }); begin(s ? "hand right" : "hand left");
    Mesh w = m; for (size_t i = 0; i < m.p.size(); i++) { V3 q = m.p[i], n = m.n[i]; w.p[i] = h.w + h.x * q.x + h.y * q.y + h.z * q.z; w.n[i] = h.x * n.x + h.y * n.y + h.z * n.z; } if (s) for (auto& t : w.t) std::swap(t[1], t[2]);
    add(w, nullptr, 0, [&](Vertex& v) { V3 q = inHand(h, v.p); float th = sstep(0.030f, 0.012f, along(q, {0.030f, 0.026f, -0.010f}, {0.054f, 0.080f, -0.036f}).d) * sstep(0.028f, 0.044f, q.x), f = sstep(0.070f, 0.092f, q.y) * (1 - th), t = sstep(0.108f, 0.124f, q.y) * f; v.w.add(o, 1 - th - f); v.w.add(o + 1, f - t); v.w.add(o + 2, t); v.w.add(o + 3, th); v.kind = GLOVE; }, 0); end(); }
  // ---- straps over the shoulders, belt
  begin("straps");
  for (int s = -1; s <= 1; s += 2) { std::vector<V3> c; for (V3 p : {V3{0.165f, 1.470f, 0.135f}, V3{0.142f, 1.490f, 0.060f}, V3{0.128f, 1.470f, -0.030f}, V3{0.126f, 1.385f, -0.125f}, V3{0.134f, 1.270f, -0.160f}, V3{0.158f, 1.170f, -0.140f}, V3{0.202f, 1.105f, -0.060f}, V3{0.210f, 1.095f, 0.030f}, V3{0.190f, 1.110f, 0.120f}, V3{0.180f, 1.120f, 0.170f}}) c.push_back({p.x * s, p.y, p.z});
    std::vector<V3> l = curve(c, 40); std::vector<Knot> k; Field f = [](V3 p) { return smin(torso(p), shoulders(p), 0.045f); }; // the sleeves do not count
    for (size_t i = 0; i < l.size(); i++) { V3 p = l[i]; bool onBack = i < 3 || i + 4 > l.size(); V3 n = norm(grad(f, p, 0.004f)); if (!onBack) for (int q = 0; q < 4; q++) { p = p - n * (f(p) - 0.002f); n = norm(grad(f, p, 0.004f)); } Weights w = bodyWeights(p); float e = i < 5 ? sstep(5, 0, (float)i) : i + 5 > l.size() ? sstep(5, 0, (float)(l.size() - 1 - i)) : 0; Weights q; for (int j = 0; j < w.n; j++) if (w.w[j].first != (s < 0 ? ARM_L : ARM_R) && w.w[j].first != (s < 0 ? FORE_L : FORE_R)) q.add(w.w[j].first, w.w[j].second * (1 - e)); q.add(LOAD, e + 1e-3f); k.push_back({p, n, q}); }
    band(k, 0.022f, 0.0055f, 0, STRAP, 0.5f); }
  { std::vector<Knot> k; for (int i = 0; i < 44; i++) { float a = 6.2831853f * i / 44; V3 p = onSkirt(a, 1.045f + 0.006f * std::sin(a + 2)); Field f = torso; for (int q = 0; q < 5; q++) { V3 g = grad(f, p, 0.004f); g.y = 0; p = p - norm(g) * (f(p) - 0.001f); } V3 n = grad(f, p, 0.012f); n.y = 0; k.push_back({p, norm(n), only(PELVIS)}); } band(k, 0.019f, 0.0050f, 0, STRAP, 0.35f, true); }
  end();
  // ---- the wood on the back
  begin("wood");
  for (int i = 0; i < 30; i++) { auto& s = WOOD[i]; const int N = 7; int sides = s.r0 > 0.022f ? 9 : 8; std::vector<V3> c = curve({s.a, s.m, s.b}, N); std::vector<float> r; float tone = 0.32f + 0.42f * h01(i, 40, 7);
    for (int k = 0; k < N; k++) { float t = k / (N - 1.f); float g = k == 0 || k == N - 1 ? 0 : 1; c[k] = c[k] + V3{0, h01(i, k, 41) - 0.5f, h01(i, k, 42) - 0.5f} * (0.016f * g); r.push_back(mixf(s.r0, s.r1, t) * (0.94f + 0.20f * h01(i, k, 43) * g)); }
    int b = BRANCH + i; round_(c, r, sides, 1, tone, 100 + i, [b](float) { return only(b); }, true, true);
    if (s.twig) { V3 at = s.ta; float best = 1e9f; for (V3 q : curve({s.a, s.m, s.b}, 60)) if (len(q - s.ta) < best) { best = len(q - s.ta); at = q; } round_(curve({at, mix3(at, s.tb, 0.5f) + V3{0, 0.012f, 0}, s.tb}, 4), {0.0095f, 0.0085f, 0.0072f, 0.005f}, 4, 1, tone, 200 + i, [b](float) { return only(b); }, false, true); } }
  end();
  // ---- the two ropes that hold it, and a loose end
  begin("ropes"); static const float AT[2] = {-0.23f, 0.21f};
  for (int s = 0; s < 2; s++) { std::vector<V3> h = hull(AT[s]); for (int i = 0; i < RING; i++) bones[LOOPS + s * RING + i] = h[i]; std::vector<Knot> k; V3 m{0, 0, 0}; for (V3 p : h) m = m + p * (1.f / RING);
    for (int i = 0; i < RING * 2; i++) { V3 a = h[i / 2], b = h[(i / 2 + 1) % RING], p = i & 1 ? (a + b) * 0.5f : a; Weights w; w.add(LOOPS + s * RING + i / 2, i & 1 ? 0.5f : 1); if (i & 1) w.add(LOOPS + s * RING + (i / 2 + 1) % RING, 0.5f); V3 a0 = h[(i / 2 + RING - 1) % RING], b1 = h[(i / 2 + 2) % RING]; V3 t = i & 1 ? b - a : b - a0; (void)b1; V3 n = norm(cross(t, {1, 0, 0})); if (dot(n, p - m) < 0) n = n * -1; k.push_back({p, n, w}); }
    band(k, 0.017f, 0.0060f, 1, STRAP, 0.55f, true); }
  { int low = 0; for (int i = 0; i < RING; i++) if (bones[LOOPS + RING + i].y < bones[LOOPS + RING + low].y) low = i; V3 a = bones[LOOPS + RING + low]; std::vector<Knot> k; for (int i = 0; i < LINKS; i++) bones[TAIL + i] = a + V3{0.004f * i, -0.052f * i, 0.012f * std::min(i, 2)};
    for (int i = 0; i < 2 * LINKS - 1; i++) { V3 p = i & 1 ? (bones[TAIL + i / 2] + bones[TAIL + i / 2 + 1]) * 0.5f : bones[TAIL + i / 2]; Weights w; w.add(TAIL + i / 2, i & 1 ? 0.5f : 1); if (i & 1) w.add(TAIL + i / 2 + 1, 0.5f); k.push_back({p, {0, 0, 1}, w}); } band(k, 0.014f, 0.0032f, 1, STRAP, 0.55f); }
  end();
  begin("staff"); { std::vector<V3> c = curve({STAFF0, mix3(STAFF0, STAFF1, 0.36f) + V3{0.006f, 0, 0.004f}, mix3(STAFF0, STAFF1, 0.70f) + V3{-0.004f, 0, 0}, STAFF1}, 15); std::vector<float> r; for (int i = 0; i < 15; i++) r.push_back(mixf(0.0135f, 0.0185f, i / 14.f) * (0.95f + 0.16f * h01(i, 3, 61))); round_(c, r, 7, 2, 0.40f, 300, [](float) { return only(STAFF); }, true, true); } end();

  // ---- how much sky each point sees: with the load on the back, and without it
  Rays rays; for (size_t i = 0; i < TS.size(); i++) { rays.tri.push_back({VS[TS[i][0]].p, VS[TS[i][1]].p, VS[TS[i][2]].p}); rays.group.push_back(TG[i]); } rays.build(0, (int)rays.tri.size());
  const int R = 320; std::vector<V3> dir; for (int i = 0; i < R; i++) { float y = 1 - (i + 0.5f) / R * 1.12f, q = std::sqrt(std::max(0.f, 1 - y * y)), a = i * 2.3999632f; dir.push_back({std::cos(a) * q, y, std::sin(a) * q}); }
#pragma omp parallel for schedule(dynamic, 32)
  for (size_t i = 0; i < VS.size(); i++) { Vertex& v = VS[i]; float all = 1e-6f, a = 0, b = 0; V3 o = v.p + v.n * 0.007f; for (V3 d : dir) { float c = dot(v.n, d) + 0.15f; if (c <= 0) continue; V3 l = skyFrom(d); float w = c * (d.y < 0 ? 0.15f : l.y); all += w; if (rays.hit(o, d, 2.5f, 1)) continue; b += w; if (!rays.hit(o, d, 2.5f, 2)) a += w; } v.ao = a / all; v.bare = b / all; }
  fprintf(stderr, "%.0fs light\n", now() - t0);

  // ---- the joints
  auto put = [&](int b, V3 p) { bones[b] = p; }; put(PELVIS, J::pelvis); put(SPINE, J::spine); put(CHEST, J::chest); put(NECK, J::neck); put(HEAD, J::head);
  for (int s = 0; s < 2; s++) { const Arm& a = ARM[s]; Hand h = s ? handR() : handL(); int o = s ? CLAV_R : CLAV_L; auto at = [&](V3 q) { return h.w + h.x * q.x + h.y * q.y + h.z * q.z; }; put(o, s ? J::clavR : J::clavL); put(o + 1, a.s); put(o + 2, a.e); put(o + 3, a.w); put(o + 4, at({0, 0.080f, 0})); put(o + 5, at({0, 0.116f, -0.014f})); put(o + 6, at({0.028f, 0.024f, -0.009f}));
    int l = s ? THIGH_R : THIGH_L; float m = s ? -1 : 1; auto fl = [m](V3 p) { return V3{p.x * m, p.y, p.z}; }; put(l, fl(J::hipL)); put(l + 1, fl(J::kneeL)); put(l + 2, fl(J::ankleL)); put(l + 3, fl(J::ballL)); }
  put(LOAD, {0, 1.30f, 0.27f}); put(STAFF, STAFF0); for (int j = 0; j < ROWS; j++) for (int i = 0; i < COLS; i++) { float a = 6.2831853f * i / COLS; put(SKIRT + j * COLS + i, onSkirt(a, rowY(a, (float)j))); } for (int i = 0; i < 30; i++) put(BRANCH + i, WOOD[i].m);

  // ---- the file
  FILE* f = fopen(argv[1], "wb"); auto u32 = [&](uint32_t x) { fwrite(&x, 4, 1, f); }; auto f32 = [&](float x) { fwrite(&x, 4, 1, f); }; auto vec = [&](V3 p) { f32(p.x * BIG); f32(p.y * BIG); f32(p.z * BIG); };
  std::vector<int> order; for (auto& p : PARTS) order.push_back(p.first); u32(0x4b4c4157); u32((uint32_t)VS.size()); u32((uint32_t)TS.size() * 3); u32(PALETTE); u32(30);
  for (V3 b : bones) vec(b); // joints
  for (auto& s : WOOD) { vec(s.a); vec(s.m); vec(s.b); f32(s.r0 * BIG); f32(s.r1 * BIG); }
  for (int s = 0; s < 2; s++) { Hand h = s ? handR() : handL(); for (V3 d : {h.x, h.y, h.z}) { f32(d.x); f32(d.y); f32(d.z); } } // the hands' own axes
  { float most = 0; for (auto& v : VS) for (float c : {v.p.x, v.p.y, v.p.z}) most = std::max(most, std::fabs(c)); if (most * BIG > 2.4f) fprintf(stderr, "too large %f\n", most); }
  for (auto& v : VS) for (float c : {v.p.x, v.p.y, v.p.z}) { int16_t q = (int16_t)std::lround(c * BIG / 2.4f * 32767); fwrite(&q, 2, 1, f); } if (VS.size() & 1) { int16_t q = 0; fwrite(&q, 2, 1, f); }
  auto bytes = [&](const std::function<std::array<int, 4>(const Vertex&)>& g) { for (int k = 0; k < 4; k++) for (auto& v : VS) { uint8_t b = (uint8_t)g(v)[k]; fwrite(&b, 1, 1, f); } }; // one after the other: that packs better
  auto s8 = [](float x) { return (int)std::lround(clampf(x, -1, 1) * 127) & 255; }; auto u8 = [](float x) { return (int)std::lround(sat(x) * 255); };
  bytes([&](const Vertex& v) { return std::array<int, 4>{s8(v.n.x), s8(v.n.y), s8(v.n.z), v.kind}; });
  bytes([&](const Vertex& v) { return std::array<int, 4>{u8(std::sqrt(v.ao)), u8(std::sqrt(v.bare)), u8(v.tone), 0}; });
  bytes([&](const Vertex& v) { std::array<int, 4> o{0, 0, 0, 0}; for (int i = 0; i < v.w.n; i++) o[i] = v.w.w[i].first; return o; });
  bytes([&](const Vertex& v) { std::array<int, 4> o{0, 0, 0, 0}; int s = 255; for (int i = 1; i < v.w.n; i++) { o[i] = (int)std::lround(v.w.w[i].second * 255); s -= o[i]; } o[0] = s; return o; });
  for (auto& t : TS) for (int k : t) { uint16_t q = (uint16_t)k; fwrite(&q, 2, 1, f); }
  long size = ftell(f); fclose(f); fprintf(stderr, "%zu points, %zu triangles, %.0f KB, %d bones, %.0fs\n", VS.size(), TS.size(), size / 1024.f, (int)PALETTE, now() - t0);
}
