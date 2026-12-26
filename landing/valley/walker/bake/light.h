// The light of look.js, for pictures made here.
#pragma once
#include "common.h"
static const V3 KEYLIGHT{0.70105f, 0.58421f, -0.40894f};
inline V3 skyFrom(V3 d) { float up = std::max(d.y, 0.f), k = std::max(dot(d, KEYLIGHT), 0.f), k2 = k * k, k4 = k2 * k2; return V3{.66f, .72f, .78f} * (.62f + .38f * up) + V3{1, .985f, .94f} * (1.15f * k4 * k4 * k + .30f * k2 * std::sqrt(k)); }
inline V3 daylight(V3 n) {
  V3 e = V3{.3608f, .3837f, .4038f} + V3{.3907f, .4153f, .4369f} * n.y - V3{.0640f, .0630f, .0601f} * n.z + V3{.1096f, .1080f, .1031f} * n.x + V3{.0995f, .0980f, .0936f} * (n.x * n.y) - V3{.0581f, .0572f, .0546f} * (n.y * n.z) - V3{.0146f, .0149f, .0149f} * (3 * n.z * n.z - 1) - V3{.0603f, .0594f, .0567f} * (n.x * n.z) - V3{.0096f, .0110f, .0126f} * (n.x * n.x - n.y * n.y);
  return V3{std::max(e.x, 0.f), std::max(e.y, 0.f), std::max(e.z, 0.f)} + V3{.012f, .013f, .014f};
}
inline float film1(float c) { c = std::max(c, 0.f); c *= (c + .010f) / (c + .024f); c = c * (1.10f + c * .11f) / (1 + c * .26f); return c <= .0031308f ? c * 12.92f : 1.055f * std::pow(c, 1 / 2.4f) - .055f; }
