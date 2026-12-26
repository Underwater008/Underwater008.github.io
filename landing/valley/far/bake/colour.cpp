// The mountains painted from above: the same rock, snow, moss and sky light as in the painting, with the wet shine as seen from the way.
//   colour <bake/full> <out dir>      writes atlas.f32 (AW x AH x 4: r g b linear, how much it is seen)
#define main render_main
#include "../../../bake/render.cpp"
#undef main
#include "ground.h"
#include "atlas.h"

static Grid IN, IM;
static const float FROM[][3] = {{0, 134.5, 0}, {-10, 64, 350}, {0, 4, 645}, {170, 4, 950}, {118, 4, 1345}};

/** shade() of the painting for mountains, without the ledge's tricks. */
static V3 paint(float x, float z, float foot, bool far) {
  float r = std::hypot(x, z), e = foot, h = hill(x, z, foot), hx = hill(x + e, z, foot), hz_ = hill(x, z + e, foot);
  V3 n = norm({-(hx - h) / e, 1, -(hz_ - h) / e}); float hz[DIRN]; horizonAt(x, z, false, hz);
  float v = gnoise(x / (foot * 3 + 0.4f), z / (foot * 3 + 0.4f), 303), in1 = sstep(0, 160, L1.inset(x, z)), wide = massif(x, z);
  float hollow = mixf(C0.bilinear(x, z), C1.bilinear(x, z) * 1.6f, in1), flow = mixf(F0.bilinear(x, z), F1.bilinear(x, z), in1);
  float n1 = gnoise(x / 190, z / 190, 320), n2 = gnoise(x / 41, z / 41, 321), n3 = gnoise(x / 9, z / 9, 322), gloss;
  V3 alb = rock(x, z, h, v);
  float scree = sstep(0.66f, 0.80f, n.y + 0.06f * n2) * sstep(-0.2f, 1.5f, hollow); alb = mix3(alb, V3{0.040f, 0.040f, 0.039f} * (1 + 0.3f * v), scree * 0.8f);
  float m = sstep(0.66f, 0.78f, n.y + 0.09f * n2 + 0.05f * n3) * sstep(330, 60, wide + 110 * n1 + 60 * n2) * sstep(-0.12f, 0.16f, n1 * 0.6f + n2 * 0.5f + 0.35f * n3 - 0.05f);
  float n4 = foot < 2 ? gnoise(x / 3.3f, z / 3.3f, 323) : 0, n5 = foot < 0.9f ? gnoise(x / 1.3f, z / 1.3f, 324) : 0;
  m *= 1 - 0.85f * sstep(0.22f, 0.42f, 0.6f * n4 + 0.5f * n5 + 0.25f * n3);
  alb = mix3(alb, mossColour(sat(0.30f + wide / 520 + 0.45f * n2 + 0.35f * n4), 0.5f * v + 0.7f * n5 + 0.35f * n3) * 0.86f, m * 0.94f);
  gloss = mixf(0.55f, 0.08f, std::max(m, scree * 0.7f));
  float line = 520 - 260 * sstep(0.5f, 7, hollow) + 90 * n1 + 50 * n2 - 120 * sstep(2500, 6000, r), s = sstep(-18, 18, wide - line) * sstep(0.52f, 0.64f, n.y + 0.05f * n3 + 0.02f * hollow);
  alb = mix3(alb, V3{0.72f, 0.75f, 0.78f}, s); gloss *= 1 - s;
  float brook = sstep(8.2f, 9.6f, flow) * (1 - s) * sstep(2, 10, wide); alb = mix3(alb, V3{0.30f, 0.32f, 0.33f}, brook * 0.7f);
  V3 c = alb * (daylight(n, hz) + V3{0.012f, 0.013f, 0.014f});
  V3 sum{0, 0, 0}; float all = 0;
  for (int k = 0; k < (far ? 1 : 5); k++) {
    V3 to{x - FROM[k][0], h - FROM[k][1], z - FROM[k][2]}; float q = len(to); V3 dir = to * (1 / q); float face = -dot(dir, n); if (k && face <= 0.02f) continue;
    float nv = std::max(0.02f, face), F = 0.03f + 0.97f * std::pow(1 - nv, 5.f), w = (k ? sat(face * 4) : 0.05f) * 1e5f / (q * q); V3 R = dir - n * (2 * dot(dir, n)); if (R.y < 0.02f) { R.y = 0.02f; R = norm(R); }
    sum = sum + sky(R) * (std::min(F, 0.75f) * gloss * open(R, hz) * w); all += w;
  }
  return c + sum * (1 / all);
}

int main(int argc, char** argv) {
  std::string d = argv[1], out = argv[2]; double t0 = now(); initLight();
  if (!L0.load(d + "/land.f32") || !L1.load(d + "/near.f32") || !F0.load(d + "/land-flow.f32") || !F1.load(d + "/near-flow.f32") || !IN.load(out + "/in.f32") || !IM.load(out + "/im.f32")) return 1;
  C0 = L0; blur(C0.h, C0.n, std::max(1, (int)(34 / C0.dx))); for (size_t i = 0; i < C0.h.size(); i++) C0.h[i] -= L0.h[i];
  C1 = L1; blur(C1.h, C1.n, std::max(1, (int)(15 / C1.dx))); for (size_t i = 0; i < C1.h.size(); i++) C1.h[i] -= L1.h[i];
  { Grid g(2048, L0.x0, L0.z0, L0.size);
#pragma omp parallel for
    for (int j = 0; j < g.n; j++) for (int i = 0; i < g.n; i++) g.at(i, j) = L0.bilinear(g.wx(i), g.wz(j));
    H0 = horizons(g); }
  H1 = horizons(L1); fprintf(stderr, "%5.1fs light\n", now() - t0);
  std::vector<float> img((size_t)AW * AH * 4, 0);
  for (const Rect& R : RECTS) {
#pragma omp parallel for schedule(dynamic, 4)
    for (int j = 0; j < R.h; j++) for (int i = 0; i < R.w; i++) {
      float x = R.x0 + (i + 0.5f) * R.d, z = R.z0 + (j + 0.5f) * R.d; if (massif(x, z) < 0.35f) continue;
      const int S = 2; V3 c{0, 0, 0}; for (int a = 0; a < S; a++) for (int b = 0; b < S; b++) { V3 q = paint(x + ((a + 0.5f) / S - 0.5f) * R.d, z + ((b + 0.5f) / S - 0.5f) * R.d, R.d * 0.7f, R.d > 2); c = c + V3{std::min(q.x, 1.f), std::min(q.y, 1.f), std::min(q.z, 1.f)} * (1.f / (S * S)); }
      float seen = IN.inset(x, z) > 0 ? IN.bilinear(x, z) : IM.bilinear(x, z); float* o = &img[((size_t)(R.v + j) * AW + R.u + i) * 4]; o[0] = c.x; o[1] = c.y; o[2] = c.z; o[3] = seen > 0 ? 1 : 0.5f;
    }
    fprintf(stderr, "%5.1fs range\n", now() - t0);
  }
  FILE* f = fopen((out + "/atlas.f32").c_str(), "wb"); fwrite(img.data(), 4, img.size(), f); fclose(f);
}
