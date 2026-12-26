// The person as a distance field, in the pose of the painting (body() in two/bake/render.cpp), but close enough to walk behind.
// Axes of three.js: x right, y up, the person looks to -z. Metres before the scale of 1.13.
#pragma once
#include "common.h"

inline float n3(V3 p, uint32_t s) { // gradient noise in space, about -1..1
  int xi = (int)std::floor(p.x), yi = (int)std::floor(p.y), zi = (int)std::floor(p.z); float fx = p.x - xi, fy = p.y - yi, fz = p.z - zi;
  auto f = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); }; float u = f(fx), v = f(fy), w = f(fz);
  auto g = [&](int i, int j, int k) { uint32_t h = hsh(xi + i + (zi + k) * 7919, yi + j, s); int a = h & 63; float c = ((h >> 8) & 255) / 127.5f - 1, q = std::sqrt(std::max(0.f, 1 - c * c)); return (DIRS.c[a] * q * (fx - i) + DIRS.s[a] * q * (fy - j) + c * (fz - k)); };
  return 1.55f * mixf(mixf(mixf(g(0, 0, 0), g(1, 0, 0), u), mixf(g(0, 1, 0), g(1, 1, 0), u), v), mixf(mixf(g(0, 0, 1), g(1, 0, 1), u), mixf(g(0, 1, 1), g(1, 1, 1), u), v), w);
}
inline float smin(float a, float b, float k) { float h = sat(0.5f + 0.5f * (b - a) / k); return mixf(b, a, h) - k * h * (1 - h); }
inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
inline float ellipsoid(V3 p, V3 c, V3 r) { V3 q = p - c; float k0 = len({q.x / r.x, q.y / r.y, q.z / r.z}), k1 = len({q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z)}); return k1 > 1e-6f ? k0 * (k0 - 1) / k1 : -std::min(r.x, std::min(r.y, r.z)); }
struct Along { float t, d; V3 n; }; // where along a -> b (0..1), how far from the line, direction away from it
inline Along along(V3 p, V3 a, V3 b) { V3 pa = p - a, ba = b - a; float t = dot(pa, ba) / dot(ba, ba); V3 q = pa - ba * sat(t); float d = len(q); return {t, d, d > 1e-6f ? q * (1 / d) : V3{0, 0, 1}}; }
inline float cone(V3 p, V3 a, V3 b, float r0, float r1) { Along s = along(p, a, b); return s.d - mixf(r0, r1, sat(s.t)); }
inline float bump(float x, float c, float w) { float q = (x - c) / w; return std::exp(-q * q); }

// ---------------------------------------------------------------- where the joints are
namespace J {
static const V3 pelvis{0, 0.955f, 0}, spine{0, 1.075f, 0}, chest{0, 1.215f, 0.005f}, neck{0, 1.465f, 0.005f}, head{0.004f, 1.555f, -0.012f};
static const V3 clavL{-0.045f, 1.425f, 0}, armL{-0.192f, 1.398f, 0.004f}, elbowL{-0.306f, 1.137f, 0.010f}, wristL{-0.232f, 1.208f, -0.200f}, gripL{-0.196f, 1.243f, -0.262f};
static const V3 clavR{0.045f, 1.425f, 0}, armR{0.192f, 1.398f, 0.004f}, elbowR{0.330f, 1.148f, 0.010f}, wristR{0.452f, 1.170f, -0.188f}, gripR{0.512f, 1.176f, -0.246f};
static const V3 hipL{-0.095f, 0.905f, 0}, kneeL{-0.112f, 0.497f, -0.040f}, ankleL{-0.116f, 0.098f, 0.022f}, ballL{-0.122f, 0.030f, -0.105f};
}

// ---------------------------------------------------------------- the coat

/** Half width, half depth and middle of the coat at a height. */
struct Ring { float w, d, z; };
inline Ring ring(float y) {
  static const float Y[] = {0.44f, 0.62f, 0.80f, 0.95f, 1.045f, 1.16f, 1.29f, 1.38f, 1.46f}, W[] = {0.312f, 0.287f, 0.263f, 0.240f, 0.213f, 0.212f, 0.214f, 0.205f, 0.150f}, D[] = {0.222f, 0.203f, 0.184f, 0.168f, 0.150f, 0.157f, 0.161f, 0.142f, 0.105f}, Z[] = {0.012f, 0.010f, 0.006f, 0.002f, 0.f, 0.f, 0.002f, 0.006f, 0.008f};
  int i = 0; while (i < 7 && y > Y[i + 1]) i++;
  float t = (y - Y[i]) / (Y[i + 1] - Y[i]); t = sat(t); auto c = [&](const float* a) { float p0 = a[std::max(i - 1, 0)], p1 = a[i], p2 = a[i + 1], p3 = a[std::min(i + 2, 8)]; return p1 + 0.5f * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))); };
  return {c(W), c(D), c(Z)};
}
inline float hemAt(float a) { return 0.488f + 0.012f * std::sin(a * 3 + 0.7f) + 0.012f * std::sin(a * 5 + 2.f) - 0.018f * std::max(0.f, std::sin(a)); } // a: angle around, 0 at the right hand side, pi/2 behind

/** Long folds that hang from the belt and open towards the hem: round outside, narrow inside, no two alike. */
inline float drape(float a, float y) {
  float t = sat((1.035f - y) / 0.55f), k = std::pow(t, 0.85f);
  float u = a + 0.09f * std::sin(a * 2 + 1.1f) + 0.07f * std::sin(5 * (y - 0.5f) + 3 * a) * (1 - 0.5f * t);
  static const float F[][4] = {{0.02f, 0.170f, 0.85f, 1}, {0.50f, 0.110f, 0.50f, -1}, {0.88f, 0.150f, 1.05f, 1}, {1.30f, 0.090f, 0.55f, 1}, {1.70f, 0.150f, 1.00f, -1}, {2.13f, 0.100f, 0.55f, 1}, {2.52f, 0.165f, 1.10f, -1}, {3.05f, 0.140f, 0.70f, 1}, {3.55f, 0.130f, 0.90f, 1}, {4.02f, 0.160f, 0.60f, -1}, {4.62f, 0.120f, 0.40f, 1}, {5.12f, 0.160f, 0.80f, 1}, {5.65f, 0.140f, 0.90f, -1}};
  float f = 0; for (auto& q : F) { float w = std::remainder(u - q[0] - 0.12f * q[3] * (1 - t), 6.2831853f) / (q[1] * mixf(0.55f, 1.12f, t)); f += q[2] / (1 + w * w * (0.6f + w * w)); }
  return k * (0.050f * f - 0.030f) + 0.005f * t * n3({std::cos(a) * 3, y * 7, std::sin(a) * 3}, 502);
}
/** Small gathers above and below the belt. */
inline float gathers(float a, float y) {
  float g = bump(y, 1.005f, 0.050f) * 0.9f + bump(y, 1.085f, 0.040f) * 0.8f, s = std::sin(a * 19 + 2.6f * gnoise(a * 1.3f, y * 3, 503) + 9 * (y - 1.04f) * std::sin(a * 3)), n = gnoise(a * 3.1f, y * 4, 504);
  return g * 0.0055f * (s * (0.6f + 0.5f * n));
}

inline float torso(V3 p) {
  Ring r = ring(p.y); float x = p.x, z = p.z - r.z, e = 2.25f; // a little squarer than an ellipse
  float a = std::atan2(z, x), q = std::pow(std::pow(std::fabs(x) / r.w, e) + std::pow(std::fabs(z) / r.d, e), 1 / e), rad = std::hypot(x, z), at = q > 1e-4f ? rad / q : r.d;
  float d = (rad - at) * (0.80f + 0.20f * std::min(1.f, at / r.w));
  float back = sstep(0.2f, 1, std::sin(a)), front = sstep(0.2f, 1, -std::sin(a));
  if (p.y < 1.06f) d -= drape(a, p.y);
  d -= gathers(a, p.y);
  d += 0.012f * bump(p.y, 1.045f, 0.020f); // the belt pulls it in
  d -= 0.012f * back * bump(p.y, 1.125f, 0.045f); // cloth sags over the belt behind
  d -= 0.009f * front * bump(p.y, 1.12f, 0.05f);
  // folds across the back and the chest, from the arms downwards
  float up = sstep(1.08f, 1.16f, p.y) * sstep(1.44f, 1.36f, p.y);
  d -= up * 0.0065f * std::sin(34 * (p.y + 0.55f * std::fabs(p.x) + 0.04f * n3({x * 5, p.y * 3, z * 5}, 505))) * (0.35f + 0.65f * sat(std::fabs(p.x) / 0.2f)) * sat(0.5f + n3({x * 4 + 3, p.y * 5, z * 4}, 506));
  // the front: one side lies over the other, from the collar to the hem
  if (z < 0) { float line = -0.030f + 0.05f * sat((1.05f - p.y) / 0.6f); float over = sstep(-0.004f, 0.004f, line + 0.055f - x) * sstep(0.30f, 0.10f, std::fabs(x)); d -= 0.0055f * over; }
  // behind: a seam down the middle, open below
  if (z > 0) { float s = std::fabs(x - 0.012f * std::sin(p.y * 7)); d += 0.0035f * bump(s, 0, 0.0035f) * sstep(1.40f, 1.30f, p.y); d += 0.010f * sstep(0.004f, 0, s) * sstep(0.76f, 0.70f, p.y); }
  return d;
}

struct Arm { V3 s, e, w, g; float side; };
static const Arm ARM[2] = {{J::armL, J::elbowL, J::wristL, J::gripL, -1}, {J::armR, J::elbowR, J::wristR, J::gripR, 1}};
inline float sleeve(V3 p, const Arm& a) {
  Along u = along(p, a.s, a.e), f = along(p, a.e, a.w);
  float ur = mixf(0.071f, 0.060f, sat(u.t)), fr = mixf(0.060f, 0.047f, sat(f.t)); // wide sleeves
  V3 ua = norm(a.e - a.s), fa = norm(a.w - a.e), in = norm(fa - ua * dot(fa, ua)); // the side the elbow bends to
  // wrinkles: pressed together inside the elbow, pulled across outside, stacked at the cuff
  float inner = sat(0.5f + 0.5f * dot(u.n, in)), lu = u.t * 0.285f, lf = f.t * 0.235f, tw = std::atan2(dot(u.n, cross(ua, in)), dot(u.n, in)), tf = std::atan2(dot(f.n, cross(fa, in)), dot(f.n, in));
  float wob = n3(p * 9, 511 + (int)a.side), press = bump(lu, 0.265f, 0.070f) * (0.35f + 0.65f * inner);
  ur += press * 0.0075f * (std::fabs(std::sin(3.14159f * (lu / 0.030f + 0.35f * std::cos(tw * 2) + 0.6f * wob))) - 0.45f) + 0.0045f * std::sin(lu * 70 + tw * 1.6f + 2.4f * wob) * bump(lu, 0.13f, 0.08f);
  fr += (bump(lf, 0.030f, 0.055f) * (0.35f + 0.65f * inner) * 0.0075f + bump(lf, 0.195f, 0.050f) * 0.0065f) * (std::fabs(std::sin(3.14159f * (lf / 0.028f + 0.35f * std::cos(tf * 2 + 1) + 0.55f * wob))) - 0.45f);
  fr += 0.0035f * std::sin(lf * 60 - tf * 1.7f + 2 * wob) * bump(lf, 0.11f, 0.06f) + 0.006f * sstep(0.88f, 0.99f, f.t); // the hem of the sleeve
  // the cloth hangs below the arm
  ur += 0.012f * sat(-u.n.y) * bump(lu, 0.17f, 0.10f); fr += 0.013f * sat(-f.n.y) * bump(lf, 0.08f, 0.09f);
  float d = smin(u.d - ur, f.d - fr, 0.020f);
  float end = dot(p - a.w, fa); d = std::max(d, end - 0.004f);
  float hole = std::max(f.d - 0.036f, -(end + 0.028f)); return smax(d, -hole, 0.006f);
}

/** Shoulders under load: the straps lie where the coat dips. */
inline float shoulders(V3 p) {
  float ax = std::fabs(p.x), d = ellipsoid(p, {0, 1.372f, 0.006f}, {0.226f, 0.088f, 0.128f});
  d = smin(d, cone({ax, p.y, p.z}, {0.02f, 1.452f, 0.012f}, {0.165f, 1.405f, 0.006f}, 0.080f, 0.066f), 0.05f);
  return d;
}

// ---------------------------------------------------------------- the hood

inline float hoodShape(V3 p) { // its outside, without the opening
  V3 q = p; const V3 c{0.004f, 1.652f, -0.030f};
  float d = ellipsoid(q, c, {0.113f, 0.140f, 0.130f});
  d = smin(d, cone(q, {0.004f, 1.705f, 0.015f}, {-0.012f, 1.700f, 0.098f}, 0.080f, 0.030f), 0.080f);          // it hangs empty behind the head
  d = smin(d, cone(q, {0.004f, 1.60f, 0.012f}, {0.004f, 1.470f, 0.026f}, 0.104f, 0.124f), 0.060f);              // and falls onto the shoulders
  d = smin(d, cone(q, {0.004f, 1.575f, -0.055f}, {0.004f, 1.470f, -0.062f}, 0.082f, 0.100f), 0.050f);
  // the cloth folds where head and shoulders meet, deep behind, and falls from the crown along the cheeks
  float a = std::atan2(q.x - c.x, q.z + 0.01f), back = 0.5f + 0.5f * std::cos(a), w = n3(q * 7, 521), v = n3({q.x * 4 + 9, q.y * 3, q.z * 4}, 522);
  float y = q.y + 0.026f * std::cos(a * 2) + 0.05f * q.x - 0.014f * w, nape = bump(q.y, 1.512f, 0.052f);
  d -= nape * (0.40f + 0.60f * back) * 0.0145f * (std::fabs(std::sin(3.14159f * (y - 1.43f) / 0.047f)) - 0.55f) * (0.75f + 0.5f * v);
  // folds that run from the point behind down to the cheeks
  float dx = q.x + 0.010f, dy = 1.735f - q.y, fan = std::atan2(dx, dy + 0.055f), out = sstep(0.02f, 0.09f, std::hypot(dx, dy)) * sstep(1.47f, 1.55f, q.y) * sstep(-0.13f, -0.02f, q.z);
  static const float G[][3] = {{-1.10f, 0.15f, 0.55f}, {-0.64f, 0.11f, 0.75f}, {-0.27f, 0.085f, 0.95f}, {0.13f, 0.080f, 0.60f}, {0.46f, 0.11f, 1.0f}, {0.95f, 0.14f, 0.5f}, {1.40f, 0.12f, 0.4f}};
  float f = 0; for (auto& g : G) { float k = (fan + 0.10f * w - g[0]) / g[1]; f += g[2] / (1 + k * k * (0.6f + k * k)); }
  d -= out * (0.0115f * f - 0.0055f);
  // one seam over the crown
  float seam = q.x - 0.004f + 0.010f * v; d += (0.0014f * bump(seam, 0, 0.0030f) - 0.0012f * bump(std::fabs(seam), 0.010f, 0.005f)) * sstep(1.55f, 1.62f, q.y);
  return d;
}
/** The open side: below 0 inside the hole. It looks ahead and a little down. */
inline float hoodHole(V3 p) {
  V3 q{p.x - 0.004f, p.y - 1.625f, p.z + 0.150f}; float c = std::cos(0.30f), s = std::sin(0.30f); float y = q.y * c + q.z * s, z = -q.y * s + q.z * c; // turned down
  float side = std::hypot(q.x / 0.078f, (y + 0.012f) / (y > -0.012f ? 0.106f : 0.120f)) - 1; return std::max(side * 0.078f, z - 0.092f);
}
inline float hood(V3 p) {
  float o = hoodShape(p), hole = hoodHole(p), in = std::max(o + 0.013f, 1.500f - p.y);
  float cave = smin(in, hole, 0.01f); cave = std::max(cave, p.z - 0.045f); // hollow in front, solid behind
  float d = smax(o, -std::min(hole, std::max(cave, p.z + 0.02f)), 0.008f);
  float rim = std::hypot(o + 0.007f, hole) - 0.0105f; if (p.y > 1.49f) d = smin(d, rim, 0.012f); // its edge is rolled over a cord
  return d;
}
inline float face(V3 p) { return ellipsoid(p, {0.004f, 1.640f, -0.030f}, {0.076f, 0.112f, 0.082f}); } // only a darkness

inline float coat(V3 p) {
  float t = torso(p), sh = shoulders(p), d = smin(t, sh, 0.045f);
  if (p.y > 1.40f) d = smax(d, p.y - 1.50f, 0.03f);
  float cloth = 0.0016f * n3(p * 26, 531) + 0.0026f * n3(p * 11, 532); // nothing is ever quite smooth
  for (auto& a : ARM) { float s = sleeve(p, a); d = std::min(d, 1e9f); float near = bump(len(p - a.s), 0, 0.12f); d = near > 0.02f ? smin(d, s, 0.004f + 0.050f * near) : std::min(d, s); }
  if (p.y > 1.38f) d = smin(d, hood(p), 0.022f);
  // below it is a skirt: a hollow bell of thick cloth
  float a = std::atan2(p.z - ring(p.y).z, p.x), hem = hemAt(a);
  float cave = std::max(t + 0.015f, p.y - 0.86f); d = smax(d, hem - p.y, 0.007f); if (p.y < 0.90f) d = smax(d, -cave, 0.006f);
  if (p.y < 0.6f) d += 0.0022f * bump(p.y, hem + 0.030f, 0.003f); // where the hem is sewn
  return d + cloth * sstep(0, 0.02f, 0.03f - std::fabs(d));
}

// ---------------------------------------------------------------- legs, boots (left; the right one is its mirror)

inline float trousers(V3 p) {
  Along u = along(p, J::hipL, J::kneeL), f = along(p, J::kneeL, J::ankleL); float w = n3(p * 10, 541), lu = u.t * 0.41f, lf = f.t * 0.40f, a = std::atan2(p.z - 0.01f, p.x + 0.11f);
  float ur = mixf(0.070f, 0.063f, sat(u.t)), fr = mixf(0.064f, 0.062f, sat(f.t)) + 0.010f * bump(f.t, 0.30f, 0.2f) * sat(0.4f + f.n.z);
  ur += 0.006f * (std::fabs(std::sin(3.14159f * (lu / 0.042f + 0.4f * std::cos(a * 2) + 0.7f * w))) - 0.5f) * bump(lu, 0.36f, 0.11f);
  fr += 0.007f * (std::fabs(std::sin(3.14159f * (lf / 0.040f + 0.4f * std::cos(a * 2 + 1) + 0.7f * w))) - 0.5f) * (bump(lf, 0.04f, 0.09f) + 0.9f * bump(lf, 0.185f, 0.05f));
  fr += 0.010f * bump(lf, 0.195f, 0.030f); // it hangs over the boot
  return std::max(smin(u.d - ur, f.d - fr, 0.03f), 0.268f - p.y + 0.012f * std::sin(a * 2 + 0.6f)) + 0.0015f * n3(p * 28, 542);
}
inline float boot(V3 p, float& sole) {
  const V3 k = J::kneeL, an = J::ankleL; V3 top = k + (an - k) * 0.42f; Along s = along(p, top, {an.x, 0.09f, an.z + 0.002f});
  float a = std::atan2(p.z - an.z, p.x - an.x), w = n3(p * 12, 551);
  float shaft = s.d - mixf(0.060f, 0.050f, sat(s.t)) - 0.003f * (std::fabs(std::sin(3.14159f * (p.y / 0.034f + 0.35f * std::cos(a * 2) + 0.5f * w))) - 0.5f) * bump(p.y, 0.155f, 0.055f);
  shaft = smax(shaft, p.y - 0.318f, 0.006f); shaft -= 0.003f * bump(p.y, 0.306f, 0.009f);
  // the foot: heel, instep, round toe
  float x = p.x - an.x + 0.004f, z = p.z; float foot = ellipsoid(p, {an.x, 0.066f, 0.045f}, {0.047f, 0.060f, 0.057f});
  foot = smin(foot, cone(p, {an.x, 0.088f, 0.010f}, {an.x - 0.006f, 0.058f, -0.110f}, 0.050f, 0.043f), 0.030f);
  foot = smin(foot, ellipsoid(p, {an.x - 0.007f, 0.048f, -0.140f}, {0.052f, 0.041f, 0.066f}), 0.030f);
  float up = smin(shaft, foot, 0.028f); (void)x; (void)z;
  // laces on the instep
  if (p.z < 0.01f) { Along l = along(p, {an.x, 0.235f, -0.040f}, {an.x - 0.005f, 0.092f, -0.105f}); up -= 0.0032f * bump(std::fabs(p.x - an.x), 0, 0.022f) * sstep(0.08f, 0.02f, l.d) * (0.5f + 0.5f * std::sin(l.t * 0.157f / 0.022f * 6.2832f)) * sstep(-0.02f, 0.05f, l.t) * sstep(1.02f, 0.95f, l.t); }
  up = smax(up, 0.030f - p.y, 0.004f);
  // the sole, with a heel
  float half = mixf(0.044f, 0.054f, sstep(0.05f, -0.10f, p.z)) * std::sqrt(sat(1.0f - std::pow(std::fabs((p.z + 0.052f) / 0.158f), 4.5f)));
  float side = std::fabs(p.x - an.x + 0.030f * sat(-p.z / 0.2f) * 0.25f) - half; sole = std::max({side, p.y - 0.034f, -p.y});
  sole = smax(sole, -std::max(std::max(p.y - 0.013f, p.z - 0.018f), -(p.z + 0.036f)), 0.004f); sole = std::max(sole, std::fabs(p.z + 0.052f) - 0.159f); sole = smax(sole, side, 0.004f);
  return up;
}

// ---------------------------------------------------------------- hands in gloves; bones: palm, fingers, their tips, thumb

struct Hand { V3 w, x, y, z; }; // wrist, and axes: x across towards the thumb, y along the fingers, z out of the back of the hand
inline V3 inHand(const Hand& h, V3 p) { V3 q = p - h.w; return {dot(q, h.x), dot(q, h.y), dot(q, h.z)}; }
inline float glove(V3 q) { // relaxed: the fingers are a little bent (towards -z)
  float d = ellipsoid(q, {0.002f, 0.044f, 0}, {0.043f, 0.050f, 0.019f}); d = smin(d, cone(q, {0, -0.030f, 0}, {0, 0.02f, 0}, 0.034f, 0.029f), 0.02f);
  static const float X[4] = {0.030f, 0.010f, -0.010f, -0.029f}, L[4] = {0.95f, 1.04f, 1, 0.84f};
  for (int i = 0; i < 4; i++) { V3 a{X[i], 0.082f - 0.004f * (i == 3), 0.002f}, b = a + V3{X[i] * 0.05f, 0.036f * L[i], -0.014f * L[i]}, c = b + V3{0, 0.034f * L[i], -0.026f * L[i]}; d = smin(d, smin(cone(q, a, b, 0.0115f, 0.0105f), cone(q, b, c, 0.0105f, 0.0090f), 0.004f), 0.006f); }
  V3 a{0.026f, 0.020f, -0.008f}, b{0.052f, 0.050f, -0.022f}, c{0.054f, 0.080f, -0.036f}; d = smin(d, smin(cone(q, a, b, 0.016f, 0.0125f), cone(q, b, c, 0.0125f, 0.0105f), 0.006f), 0.012f);
  return d - 0.0014f * std::sin(q.y * 190) * sstep(0.075f, 0.02f, q.y) * 0.6f;
}
