// The load: the same thirty branches as in the painting (initSticks() in two/bake/render.cpp), and the staff.
#pragma once
#include "sculpt.h"
struct Stick { V3 a, m, b; float r0, r1; bool twig; V3 ta, tb; }; // from, bend, to; a twig
static std::vector<Stick> WOOD;
inline void initWood() {
  const float lean = 0.085f; auto at = [&](float x, float y, float z) { return V3{x, y + lean * x, -z}; };
  for (int i = 0; i < 30; i++) {
    float a = h01(i, 1, 900) * 6.2832f, q = std::sqrt(h01(i, 2, 900)), L = 0.34f + 0.34f * h01(i, 3, 900), off = 0.30f * (h01(i, 4, 900) - 0.5f);
    float cy = 1.30f + 0.21f * q * std::sin(a), cz = -0.27f + 0.15f * q * std::cos(a), ty = 0.17f * (h01(i, 5, 900) - 0.5f), tz = 0.14f * (h01(i, 6, 900) - 0.5f), r = 0.014f + 0.020f * h01(i, 7, 900), bend = 0.10f * (h01(i, 8, 900) - 0.5f);
    Stick s{at(off - L, cy - ty, cz - tz), at(off, cy + bend, cz), at(off + L, cy + ty, cz + tz), r, r * 0.68f, i % 3 == 0, {}, {}};
    if (s.twig) { float side = h01(i, 9, 900) < 0.5f ? -1 : 1, x = off + side * L * 0.72f, up = 0.05f + 0.10f * h01(i, 10, 900); s.ta = at(x, cy + side * ty * 0.72f, cz); s.tb = at(x + side * 0.17f, cy + side * ty + up, cz - 0.03f); }
    WOOD.push_back(s);
  }
}
inline float woodField(V3 p) {
  float d = ellipsoid(p, {0, 1.30f, 0.27f}, {0.95f, 0.40f, 0.26f}); if (d > 0.08f) return d; d = 1e9f;
  for (auto& s : WOOD) { d = std::min(d, std::min(cone(p, s.a, s.m, s.r0, s.r0 * 0.88f), cone(p, s.m, s.b, s.r0 * 0.88f, s.r1))); if (s.twig) d = std::min(d, cone(p, s.ta, s.tb, 0.009f, 0.006f)); }
  return d;
}
static const V3 STAFF0{0.60f, -0.15f, -0.27f}, STAFF1{0.475f, 1.72f, -0.20f};
inline float staffField(V3 p) { return cone(p, STAFF0, STAFF1, 0.015f, 0.018f); }
inline Hand handAt(V3 w, V3 g, V3 thumb, float side) { V3 y = norm(g - w), x = norm(thumb - y * dot(thumb, y)); return {w, x, y, side < 0 ? cross(x, y) : cross(y, x)}; }
inline Hand handL() { return handAt(J::wristL, J::gripL, {0.2f, 1, 0.2f}, -1); }
inline Hand handR() { return handAt(J::wristR, J::gripR, {-0.1f, 1, -0.1f}, 1); }
