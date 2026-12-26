// Small shared tools: noise, grids, raw files. Metres everywhere. x right, z away from the camera, y up.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <queue>
#include <string>
#include <vector>
#include <omp.h>
#include <sys/time.h>

struct V2 { float x, y; };
struct V3 { float x, y, z; };
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float len(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 norm(V3 a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V3{0, 1, 0}; }

inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
inline float sat(float x) { return clampf(x, 0, 1); }
inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
inline V3 mix3(V3 a, V3 b, float t) { return a + (b - a) * t; }
inline float sstep(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline double now() { timeval t; gettimeofday(&t, 0); return t.tv_sec + t.tv_usec * 1e-6; }

inline uint32_t hsh(int x, int y, uint32_t s) {
  uint32_t h = s * 0x9E3779B1u + (uint32_t)x * 0x85EBCA6Bu + (uint32_t)y * 0xC2B2AE35u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  return h;
}
inline float h01(int x, int y, uint32_t s) { return (hsh(x, y, s) >> 8) * (1.f / 16777216.f); }

struct Dirs { float c[64], s[64]; Dirs() { for (int i = 0; i < 64; i++) { c[i] = std::cos(i * 6.2831853f / 64); s[i] = std::sin(i * 6.2831853f / 64); } } };
static const Dirs DIRS;

/** Gradient noise, about -1..1. */
inline float gnoise(float x, float y, uint32_t s) {
  float xf = std::floor(x), yf = std::floor(y);
  int xi = (int)xf, yi = (int)yf;
  float fx = x - xf, fy = y - yf;
  float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  auto g = [&](int i, int j, float dx, float dy) { uint32_t h = hsh(i, j, s) & 63; return DIRS.c[h] * dx + DIRS.s[h] * dy; };
  float a = g(xi, yi, fx, fy), b = g(xi + 1, yi, fx - 1, fy), c = g(xi, yi + 1, fx, fy - 1), d = g(xi + 1, yi + 1, fx - 1, fy - 1);
  return 1.5f * mixf(mixf(a, b, u), mixf(c, d, u), v);
}
inline float fbm(float x, float y, uint32_t s, int oct, float gain = 0.5f) {
  float a = 1, sum = 0, t = 0;
  for (int i = 0; i < oct; i++) { sum += a * gnoise(x, y, s + i * 17); t += a; a *= gain; float nx = x * 1.62f - y * 1.18f, ny = x * 1.18f + y * 1.62f; x = nx + 3.7f; y = ny - 1.9f; }
  return sum / t;
}
/** Ridged noise, 0..1, sharp crests at 1. */
inline float ridged(float x, float y, uint32_t s, int oct, float gain = 0.5f) {
  float a = 1, sum = 0, t = 0, w = 1;
  for (int i = 0; i < oct; i++) {
    float n = 1 - std::fabs(gnoise(x, y, s + i * 31)); n *= n;
    sum += a * n * w; t += a; w = sat(n * 1.6f); a *= gain;
    float nx = x * 1.62f - y * 1.18f, ny = x * 1.18f + y * 1.62f; x = nx + 5.1f; y = ny + 2.3f;
  }
  return sum / t;
}
struct Cell { float f1, f2, cx, cy; uint32_t id; };
/** Nearest two points of a jittered lattice. */
inline Cell worley(float x, float y, uint32_t s, float jitter = 0.95f) {
  int xi = (int)std::floor(x), yi = (int)std::floor(y);
  Cell c{1e9f, 1e9f, 0, 0, 0};
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint32_t h = hsh(xi + i, yi + j, s);
    float px = xi + i + 0.5f + jitter * ((h & 0xffff) / 65535.f - 0.5f), py = yi + j + 0.5f + jitter * ((h >> 16) / 65535.f - 0.5f);
    float d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < c.f1) { c.f2 = c.f1; c.f1 = d; c.cx = px; c.cy = py; c.id = h; } else if (d < c.f2) c.f2 = d;
  }
  c.f1 = std::sqrt(c.f1); c.f2 = std::sqrt(c.f2);
  return c;
}

/** A square of samples over the land. */
struct Grid {
  int n = 0; float x0 = 0, z0 = 0, size = 1, dx = 1; std::vector<float> h;
  Grid() {}
  Grid(int n_, float x, float z, float s) : n(n_), x0(x), z0(z), size(s), dx(s / (n_ - 1)), h((size_t)n_ * n_, 0.f) {}
  float& at(int i, int j) { return h[(size_t)j * n + i]; }
  float at(int i, int j) const { return h[(size_t)j * n + i]; }
  float wx(int i) const { return x0 + i * dx; }
  float wz(int j) const { return z0 + j * dx; }
  /** How far inside the square, in metres (negative outside). */
  float inset(float x, float z) const { return std::min(std::min(x - x0, x0 + size - x), std::min(z - z0, z0 + size - z)); }
  float bilinear(float x, float z) const {
    float u = clampf((x - x0) / dx, 0, n - 1.001f), v = clampf((z - z0) / dx, 0, n - 1.001f);
    int i = (int)u, j = (int)v; float fu = u - i, fv = v - j; const float* p = &h[(size_t)j * n + i];
    return mixf(mixf(p[0], p[1], fu), mixf(p[n], p[n + 1], fu), fv);
  }
  /** Smooth, passes through the samples. */
  float bicubic(float x, float z) const {
    float u = clampf((x - x0) / dx, 1, n - 3.001f), v = clampf((z - z0) / dx, 1, n - 3.001f);
    int i = (int)u, j = (int)v; float t = u - i, s = v - j;
    auto cr = [](float a, float b, float c, float d, float t) { return b + 0.5f * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    float r[4];
    for (int k = 0; k < 4; k++) { const float* p = &h[(size_t)(j - 1 + k) * n + i - 1]; r[k] = cr(p[0], p[1], p[2], p[3], t); }
    return cr(r[0], r[1], r[2], r[3], s);
  }
  void save(const std::string& file) const {
    FILE* f = fopen(file.c_str(), "wb"); fwrite(&n, 4, 1, f); fwrite(&x0, 4, 1, f); fwrite(&z0, 4, 1, f); fwrite(&size, 4, 1, f);
    fwrite(h.data(), 4, h.size(), f); fclose(f);
  }
  bool load(const std::string& file) {
    FILE* f = fopen(file.c_str(), "rb"); if (!f) { fprintf(stderr, "missing %s\n", file.c_str()); return false; }
    size_t ok = fread(&n, 4, 1, f) + fread(&x0, 4, 1, f) + fread(&z0, 4, 1, f) + fread(&size, 4, 1, f);
    dx = size / (n - 1); h.resize((size_t)n * n); ok += fread(h.data(), 4, h.size(), f); fclose(f); return ok == 4 + h.size();
  }
};

/** Box blur, three passes: close to a Gaussian. Radius in samples. */
inline void blur(std::vector<float>& a, int n, int r) {
  if (r < 1) return;
  std::vector<float> b(a.size());
  for (int pass = 0; pass < 3; pass++) {
#pragma omp parallel for
    for (int j = 0; j < n; j++) {
      const float* s = &a[(size_t)j * n]; float* d = &b[(size_t)j * n]; double sum = 0;
      for (int i = -r; i <= r; i++) sum += s[std::clamp(i, 0, n - 1)];
      for (int i = 0; i < n; i++) { d[i] = sum / (2 * r + 1); sum += s[std::min(n - 1, i + r + 1)] - s[std::max(0, i - r)]; }
    }
#pragma omp parallel for
    for (int bi = 0; bi < n; bi += 16) {
      int e = std::min(n, bi + 16); double sum[16] = {0};
      for (int j = -r; j <= r; j++) for (int i = bi; i < e; i++) sum[i - bi] += b[(size_t)std::clamp(j, 0, n - 1) * n + i];
      for (int j = 0; j < n; j++) for (int i = bi; i < e; i++) {
        a[(size_t)j * n + i] = sum[i - bi] / (2 * r + 1);
        sum[i - bi] += b[(size_t)std::min(n - 1, j + r + 1) * n + i] - b[(size_t)std::max(0, j - r) * n + i];
      }
    }
  }
}
