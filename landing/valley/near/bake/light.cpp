// How much of the white sky every place sees, and from where: light <dir>   reads base.f32, writes light.u8 (one sample per metre)
// Four bytes: the light on a surface as a + b·n, a = r / 255, b = (g, b, a) / 127.5 - 1 (x, y, z of three.js), for a sky whose light on open level ground is 1.
#define main render_main
#include "render.cpp"
#undef main
static const int NX = 921, NZ = 1521; static std::vector<float> G(NX * NZ);
static float at(float u, float v) { u = clampf(u, 0, NX - 1.001f); v = clampf(v, 0, NZ - 1.001f); int i = (int)u, j = (int)v; float a = u - i, b = v - j; const float* p = &G[(size_t)j * NX + i]; return mixf(mixf(p[0], p[1], a), mixf(p[NX], p[NX + 1], a), b); }
int main(int argc, char** argv) {
  std::string d = argv[1], in = "work/full"; FILE* f = fopen((d + "/base.f32").c_str(), "rb"); if (!f || fread(G.data(), 4, G.size(), f) != G.size()) return 1; fclose(f); if (!L0.load(in + "/land.f32") || !L1.load(in + "/near.f32")) return 1;
  const int W = 461, H = 761, A = 32, E = 12; std::vector<uint8_t> o((size_t)W * H * 4);
  std::vector<V3> dir; std::vector<float> lum, el; for (int a = 0; a < A; a++) for (int e = 0; e < E; e++) { float az = (a + 0.5f) * 6.2831853f / A, e0 = e * 1.5707963f / E, e1 = (e + 1) * 1.5707963f / E, m = (e0 + e1) / 2; V3 w{std::sin(az) * std::cos(m), std::sin(m), std::cos(az) * std::cos(m)}, s = sky(w); dir.push_back(w); lum.push_back((0.25f * s.x + 0.6f * s.y + 0.15f * s.z) * (std::sin(e1) - std::sin(e0)) * 6.2831853f / A); el.push_back(m); }
  float open = 0; for (size_t k = 0; k < dir.size(); k++) open += lum[k] * dir[k].y; { V3 b{0, 0, 0}; float a = 0; for (size_t k = 0; k < dir.size(); k++) { a += lum[k] * 0.25f; b = b + dir[k] * (0.5f * lum[k]); } b = b * (1 / open); fprintf(stderr, "open ground %.3f; seen from there: a %.4f, b %.4f %.4f %.4f (z as in three.js)\n", open / 3.14159265f, a / open, b.x, b.y, -b.z); }
  std::vector<float> steps; for (float s = 1; s < 460; s = std::max(s + 1, s * 1.18f)) steps.push_back(s); // in half metres
#pragma omp parallel for schedule(dynamic, 8)
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    double a = 0, bx = 0, by = 0, bz = 0; float h = at(i * 2, j * 2) + 0.05f;
    for (int q = 0; q < A; q++) {
      float az = (q + 0.5f) * 6.2831853f / A, cx = std::sin(az), cz = std::cos(az), best = -0.2f, jit = 0.85f + 0.3f * h01(i, j, 7 + q);
      for (float s : steps) { float u = i * 2 + cx * s * jit, v = j * 2 + cz * s * jit, g; if (u < 0 || v < 0 || u > NX - 1 || v > NZ - 1) { if (s < 30) continue; g = massif(-260 + u * 0.5f, -60 + v * 0.5f); } else g = at(u, v); best = std::max(best, (g - h) / (s * jit * 0.5f)); }
      float t = std::atan(best);
      for (int e = 0; e < E; e++) { int k = q * E + e; float see = sstep(-0.09f, 0.09f, el[k] - t); if (see <= 0) continue; float l = lum[k] * see; V3 w = dir[k]; a += l * 0.25; bx += l * 0.5 * w.x; by += l * 0.5 * w.y; bz += l * 0.5 * w.z; } // max(dot, 0) ~ 1/4 + 1/2 dot + …: the first two terms of its series
    }
    double k = 1 / open; uint8_t* p = &o[((size_t)j * W + i) * 4]; auto c = [](double v) { return (uint8_t)std::lround(clampf((float)v, 0, 1) * 255); };
    p[0] = c(a * k); p[1] = c(bx * k * 0.5 + 0.5); p[2] = c(by * k * 0.5 + 0.5); p[3] = c(-bz * k * 0.5 + 0.5);
  }
  f = fopen((d + "/light.u8").c_str(), "wb"); fwrite(o.data(), 1, o.size(), f); fclose(f);
}
