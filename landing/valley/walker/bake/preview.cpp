// Looks at the sculpture before it becomes a mesh:  preview <out.ppm> <yaw> <pitch> <distance> <target y> <width> <height> [gain] [what]
// yaw 0: from behind, 90: from the right, 180: from the front. gain: brighter than in the valley, to judge the shape.
#include "sculpt.h"
#include "wood.h"
#include "light.h"
struct Hit { float d; int m; };
static int WHAT = 0; static Hand HANDS[2];
static Hit scene(V3 p) {
  Hit h{1e9f, 0}; auto add = [&](float d, int m) { if (d < h.d) h = {d, m}; };
  float far = ellipsoid(p, {0, 0.95f, 0}, {1.05f, 1.05f, 0.62f}); if (far > 0.25f) return {far, 0};
  if (!(WHAT & 1)) { add(coat(p), 0); if (p.y > 1.45f) add(face(p), 6); }
  for (int s = -1; s <= 1; s += 2) { V3 q{-p.x * s, p.y, p.z}; if (s < 0) q.x = p.x; float sole; if (q.x < 0.06f && p.y < 0.96f) { add(trousers(q), 1); add(boot(q, sole), 2); add(sole, 7); } }
  for (int i = 0; i < 2; i++) add(glove(inHand(HANDS[i], p)), 3);
  if (!(WHAT & 2)) { add(woodField(p), 5); }
  add(staffField(p), 5);
  return h;
}
int main(int c, char** v) {
  float yaw = atof(v[2]) * 0.0174533f, pitch = atof(v[3]) * 0.0174533f, dist = atof(v[4]), ty = atof(v[5]); int W = atoi(v[6]), H = atoi(v[7]); float gain = c > 8 ? atof(v[8]) : 1; WHAT = c > 9 ? atoi(v[9]) : 0; initWood();
  HANDS[0] = handL(); HANDS[1] = handR();
  V3 to{0, ty, 0}, eye = to + V3{std::sin(yaw) * std::cos(pitch), std::sin(pitch), std::cos(yaw) * std::cos(pitch)} * dist, f = norm(to - eye), r = norm(cross(f, {0, 1, 0})), u = cross(r, f); float k = std::tan(13 * 0.0174533f);
  std::vector<uint8_t> o((size_t)W * H * 3);
#pragma omp parallel for schedule(dynamic, 4)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    V3 d = norm(f + r * ((i + 0.5f - W / 2.f) / (H / 2.f) * k) - u * ((j + 0.5f - H / 2.f) / (H / 2.f) * k)); float t = dist - 1.4f; Hit h{1, 0}; bool hit = false; float px = 2 * k / H;
    for (int s = 0; s < 220 && t < dist + 1.6f; s++) { h = scene(eye + d * t); if (h.d < px * t * 0.3f) { hit = true; break; } t += std::max(h.d * 0.55f, 0.0006f); }
    V3 col = V3{0.55f, 0.60f, 0.64f};
    if (hit) {
      V3 p = eye + d * t; const float e = 0.0012f; V3 n = norm({scene({p.x + e, p.y, p.z}).d - scene({p.x - e, p.y, p.z}).d, scene({p.x, p.y + e, p.z}).d - scene({p.x, p.y - e, p.z}).d, scene({p.x, p.y, p.z + e}).d - scene({p.x, p.y, p.z - e}).d});
      float ao = 1; for (float s : {0.012f, 0.03f, 0.07f, 0.15f, 0.3f}) ao *= clampf(0.42f + 0.58f * scene(p + norm(n + V3{0, 0.35f, 0}) * s).d / s, 0, 1);
      static const V3 A[8] = {{.036f, .038f, .043f}, {.040f, .040f, .040f}, {.020f, .018f, .016f}, {.030f, .024f, .019f}, {.05f, .04f, .03f}, {.105f, .088f, .070f}, {.002f, .002f, .002f}, {.012f, .012f, .012f}};
      col = A[h.m] * daylight(n) * ao; V3 R = d - n * (2 * dot(d, n)); float nv = std::max(0.f, -dot(n, d)); if (h.m != 6) col = col + skyFrom(R) * ((0.02f + 0.4f * std::pow(1 - nv, 5.f)) * 0.28f * ao * sstep(-0.3f, 0.3f, R.y));
      col = col * gain;
    }
    uint8_t* q = &o[((size_t)j * W + i) * 3]; q[0] = 255 * sat(film1(col.x)); q[1] = 255 * sat(film1(col.y)); q[2] = 255 * sat(film1(col.z));
  }
  FILE* f2 = fopen(v[1], "wb"); fprintf(f2, "P6 %d %d 255\n", W, H); fwrite(o.data(), 1, o.size(), f2); fclose(f2);
}
