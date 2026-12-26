// The land as Far draws it: everything is z away from the eye, as in the bake (z = -z of three.js). Include after render.cpp.
//   #define main render_main / #include "../../../bake/render.cpp" / #undef main / #include "ground.h"
// Load L0 (land.f32) and L1 (near.f32) first.
#pragma once

/** Mountains. The painting lets the plain begin where massif() falls below 1.2 m; here water and sand lie at 0, so the feet of the hills sink by as much. */
static float hill(float x, float z, float foot) {
  float m = massif(x, z), h = broken(x, z, m, foot);
  return h - 1.2f * (1 - sstep(8, 40, m));
}
static float hill(float x, float z) { return hill(x, z, std::max(1.0f, std::hypot(x, z) * 0.0005f)); }
/** Sand above the water, or the bed below it (water stands at 0); d = river(x, z). The same as sand() in river.js. */
static float sandy(float x, float z, float d) {
  if (d > 0) return -(0.40f * (1 - std::exp(-d / 5)) + 0.22f * sstep(18, 60, d));
  float s = -d;
  return 0.34f * (1 - std::exp(-s / 7)) + 0.42f * sstep(6, 55, s) + (0.16f * gnoise(x / 23, z / 23, 401) + 0.05f * gnoise(x / 7, z / 7, 402)) * sstep(1, 16, s);
}
/** What far.height() gives: the higher of both. */
static float ground(float x, float z) { return std::max(hill(x, z), sandy(x, z, river(x, z))); }
