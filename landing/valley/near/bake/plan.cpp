// A map for planning: massif, ledge, river, and the highest ground that the painting hides.   plan <out.f32> x0 z0 sizeX sizeZ step
#define main render_main
#include "render.cpp"
#undef main
int main(int argc, char** argv) {
  std::string d = "work/full"; float x0 = atof(argv[2]), z0 = atof(argv[3]), sx = atof(argv[4]), sz = atof(argv[5]), st = atof(argv[6]);
  if (!L0.load(d + "/land.f32") || !L1.load(d + "/near.f32")) return 1;
  // the top edge of the painted ledge for every direction
  const int A = 1801; std::vector<float> top(A), at(A);
#pragma omp parallel for
  for (int i = 0; i < A; i++) { float a = (-45 + i * 0.05f) * DEG, best = -9, br = 0; for (float r = 9.5f; r < 78; r += 0.05f) { float x = std::sin(a) * r, z = std::cos(a) * r; if (x < -95 || x > 95) break; float t = (ledge(x, z, 0.05f).h - EYE) / r; if (t > best) { best = t; br = r; } } top[i] = best; at[i] = br; }
  int nx = (int)std::lround(sx / st) + 1, nz = (int)std::lround(sz / st) + 1; std::vector<float> o((size_t)nx * nz * 5);
#pragma omp parallel for
  for (int j = 0; j < nz; j++) for (int i = 0; i < nx; i++) {
    float x = x0 + st * i, z = z0 + st * j, r = std::hypot(x, z), az = std::atan2(x, z) / DEG, u = (az + 45) / 0.05f; float* p = &o[((size_t)j * nx + i) * 5];
    p[0] = massif(x, z); p[1] = river(x, z); p[2] = (x > -95 && x < 95 && z > -8 && z < edgeZ(x) + 6) ? ledge(x, z, 0.3f).h : -1;
    if (u >= 0 && u < A - 1) { int k = (int)u; p[3] = EYE + r * std::min(top[k], top[k + 1]); p[4] = at[k]; } else { p[3] = 1e3; p[4] = 0; }
  }
  FILE* f = fopen(argv[1], "wb"); fwrite(o.data(), 4, o.size(), f); fclose(f); printf("%d %d\n", nx, nz);
}
