// From a distance field to a mesh with few triangles where the shape is quiet and many where the cloth folds.
#pragma once
#include "common.h"
#include <set>
using Field = std::function<float(V3)>;
struct Mesh { std::vector<V3> p, n; std::vector<std::array<int, 3>> t; };

inline V3 grad(const Field& f, V3 p, float e) { return V3{f({p.x + e, p.y, p.z}) - f({p.x - e, p.y, p.z}), f({p.x, p.y + e, p.z}) - f({p.x, p.y - e, p.z}), f({p.x, p.y, p.z + e}) - f({p.x, p.y, p.z - e})} * (0.5f / e); }

/** Surface nets on a grid of size h, every corner then pulled onto the surface. */
inline Mesh nets(const Field& f, V3 lo, V3 hi, float h) {
  const int X = (int)((hi.x - lo.x) / h) + 2, Y = (int)((hi.y - lo.y) / h) + 2, Z = (int)((hi.z - lo.z) / h) + 2; std::vector<float> v((size_t)X * Y * Z);
  auto id = [&](int i, int j, int k) { return ((size_t)k * Y + j) * X + i; };
  { const int C = 6; // coarse first: far from the surface nothing has to be exact
#pragma omp parallel for schedule(dynamic, 1)
    for (int k = 0; k < Z; k += C) for (int j = 0; j < Y; j += C) for (int i = 0; i < X; i += C) {
      V3 m = lo + V3{i + (C - 1) / 2.f, j + (C - 1) / 2.f, k + (C - 1) / 2.f} * h; float d = f(m); bool far = std::fabs(d) > C * h * 2.2f;
      for (int c = k; c < std::min(Z, k + C); c++) for (int b = j; b < std::min(Y, j + C); b++) for (int a = i; a < std::min(X, i + C); a++) v[id(a, b, c)] = far ? d : f(lo + V3{(float)a, (float)b, (float)c} * h);
    } }
  std::vector<int> at(v.size(), -1); Mesh m;
  for (int k = 0; k + 1 < Z; k++) for (int j = 0; j + 1 < Y; j++) for (int i = 0; i + 1 < X; i++) {
    float c[8]; int in = 0; for (int q = 0; q < 8; q++) { c[q] = v[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; in += c[q] < 0; } if (!in || in == 8) continue;
    V3 s{0, 0, 0}; int n = 0;
    for (int a = 0; a < 8; a++) for (int d = 1; d < 8; d <<= 1) if (!(a & d) && (c[a] < 0) != (c[a | d] < 0)) { float t = c[a] / (c[a] - c[a | d]); V3 q{(float)(a & 1), (float)(a >> 1 & 1), (float)(a >> 2)}; if (d == 1) q.x = t; else if (d == 2) q.y = t; else q.z = t; s = s + q; n++; }
    at[id(i, j, k)] = (int)m.p.size(); m.p.push_back(lo + (V3{(float)i, (float)j, (float)k} + s * (1.f / n)) * h);
  }
  auto quad = [&](int a, int b, int c, int d, bool turn) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) std::swap(b, d); if (len(m.p[a] - m.p[c]) < len(m.p[b] - m.p[d])) { m.t.push_back({a, b, c}); m.t.push_back({a, c, d}); } else { m.t.push_back({a, b, d}); m.t.push_back({b, c, d}); } };
  for (int k = 1; k + 1 < Z; k++) for (int j = 1; j + 1 < Y; j++) for (int i = 1; i + 1 < X; i++) {
    bool s = v[id(i, j, k)] < 0;
    if (s != (v[id(i + 1, j, k)] < 0)) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !s);
    if (s != (v[id(i, j + 1, k)] < 0)) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !s);
    if (s != (v[id(i, j, k + 1)] < 0)) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !s);
  }
  m.n.resize(m.p.size());
#pragma omp parallel for schedule(dynamic, 256)
  for (size_t i = 0; i < m.p.size(); i++) {
    V3 p = m.p[i]; for (int s = 0; s < 3; s++) { V3 g = grad(f, p, h * 0.25f); float q = dot(g, g), d = f(p); if (q < 0.05f) break; V3 step = g * (d / q); float l = len(step); if (l > h * 0.5f) step = step * (h * 0.5f / l); p = p - step; }
    m.p[i] = p; m.n[i] = norm(grad(f, p, h * 0.6f));
  }
  return m;
}

/** Keeps only pieces of at least so many triangles. */
inline void dust(Mesh& m, size_t least) {
  std::vector<int> r(m.p.size()); for (size_t i = 0; i < r.size(); i++) r[i] = (int)i; std::function<int(int)> top = [&](int a) { while (r[a] != a) a = r[a] = r[r[a]]; return a; };
  for (auto& t : m.t) { r[top(t[0])] = top(t[1]); r[top(t[1])] = top(t[2]); } std::vector<size_t> n(m.p.size()); for (auto& t : m.t) n[top(t[0])]++;
  std::vector<std::array<int, 3>> keep; for (auto& t : m.t) if (n[top(t[0])] >= least) keep.push_back(t); m.t = keep;
}

struct Quadric { double a[10] = {0}; void add(const Quadric& q) { for (int i = 0; i < 10; i++) a[i] += q.a[i]; }
  double at(V3 p) const { double x = p.x, y = p.y, z = p.z; return a[0] * x * x + 2 * a[1] * x * y + 2 * a[2] * x * z + 2 * a[3] * x + a[4] * y * y + 2 * a[5] * y * z + 2 * a[6] * y + a[7] * z * z + 2 * a[8] * z + a[9]; }
  bool best(V3& p) const { double A = a[0], B = a[1], C = a[2], D = a[4], E = a[5], F = a[7], d = A * (D * F - E * E) - B * (B * F - C * E) + C * (B * E - C * D); if (std::fabs(d) < 1e-14 * std::pow(std::fabs(A + D + F) + 1e-12, 3) * 1e6) return false;
    double x = -a[3], y = -a[6], z = -a[8]; p = {(float)((x * (D * F - E * E) - B * (y * F - z * E) + C * (y * E - z * D)) / d), (float)((A * (y * F - z * E) - x * (B * F - C * E) + C * (B * z - C * y)) / d), (float)((A * (D * z - E * y) - B * (B * z - C * y) + x * (B * E - C * D)) / d)}; return true; } };

/** Edge by edge, always the one that is missed least (Garland and Heckbert). weight: how much a place matters. */
inline void simplify(Mesh& m, size_t want, const std::function<float(V3, V3)>& weight) {
  const size_t N = m.p.size(); std::vector<Quadric> Q(N); std::vector<std::vector<int>> of(N); std::vector<char> dead(m.t.size(), 0); std::vector<int> stamp(N, 0); std::vector<V3> ns(N);
  for (size_t i = 0; i < N; i++) ns[i] = m.n[i] * 1e-4f;
  for (size_t i = 0; i < m.t.size(); i++) { auto& t = m.t[i]; V3 a = m.p[t[0]], c = cross(m.p[t[1]] - a, m.p[t[2]] - a); float l = len(c); for (int k : t) of[k].push_back((int)i); if (l < 1e-14f) continue; V3 n = c * (1 / l); double d = -dot(n, a), w = l * weight((a + m.p[t[1]] + m.p[t[2]]) * (1 / 3.f), n); Quadric q; double v[4] = {n.x, n.y, n.z, d}; int k = 0; for (int r = 0; r < 4; r++) for (int s = r; s < 4; s++) q.a[k++] = v[r] * v[s] * w; for (int j : t) { Q[j].add(q); ns[j] = ns[j] + m.n[j] * l; } }
  struct E { double c; int a, b, s; bool operator<(const E& o) const { return c > o.c; } }; std::priority_queue<E> heap;
  auto place = [&](int a, int b, V3& p) { Quadric q = Q[a]; q.add(Q[b]); V3 mid = (m.p[a] + m.p[b]) * 0.5f; float l = len(m.p[a] - m.p[b]); if (!q.best(p) || len(p - mid) > l * 1.2f) { p = mid; double c = q.at(mid); for (V3 o : {m.p[a], m.p[b]}) if (q.at(o) < c) { c = q.at(o); p = o; } } return std::max(0.0, q.at(p)) + 2e-7 * l * l * l * l * 1e2; };
  auto push = [&](int a, int b) { V3 p; heap.push({place(a, b, p), a, b, stamp[a] + stamp[b]}); };
  for (auto& t : m.t) for (int k = 0; k < 3; k++) if (t[k] < t[(k + 1) % 3]) push(t[k], t[(k + 1) % 3]);
  size_t left = m.t.size(); std::vector<int> na, nb;
  auto around = [&](int v, std::vector<int>& o) { o.clear(); for (int i : of[v]) if (!dead[i]) for (int k : m.t[i]) if (k != v) o.push_back(k); std::sort(o.begin(), o.end()); o.erase(std::unique(o.begin(), o.end()), o.end()); };
  while (left > want && !heap.empty()) {
    E e = heap.top(); heap.pop(); if (stamp[e.a] < 0 || stamp[e.b] < 0 || stamp[e.a] + stamp[e.b] != e.s) continue;
    around(e.a, na); around(e.b, nb); int shared = 0; for (int k : na) shared += std::binary_search(nb.begin(), nb.end(), k); if (shared != 2) continue;
    V3 p; place(e.a, e.b, p); bool bad = false;
    for (int v : {e.a, e.b}) for (int i : of[v]) if (!dead[i]) { auto& t = m.t[i]; bool A = t[0] == e.a || t[1] == e.a || t[2] == e.a, B = t[0] == e.b || t[1] == e.b || t[2] == e.b; if (A && B) continue; V3 c[3], o[3]; for (int k = 0; k < 3; k++) { o[k] = m.p[t[k]]; c[k] = t[k] == v ? p : o[k]; } V3 n0 = cross(o[1] - o[0], o[2] - o[0]), n1 = cross(c[1] - c[0], c[2] - c[0]); float l0 = len(n0), l1 = len(n1); if (l1 < 1e-10f || dot(n0, n1) < 0.25f * l0 * l1) { bad = true; break; } float q = 0; for (int k = 0; k < 3; k++) q = std::max(q, len(c[k] - c[(k + 1) % 3])); if (l1 < 0.035f * q * q && l1 < l0 * 0.9f) { bad = true; break; } }
    if (bad) continue;
    m.p[e.a] = p; Q[e.a].add(Q[e.b]); ns[e.a] = ns[e.a] + ns[e.b]; stamp[e.a]++; stamp[e.b] = -1;
    for (int i : of[e.b]) if (!dead[i]) { auto& t = m.t[i]; if (t[0] == e.a || t[1] == e.a || t[2] == e.a) { dead[i] = 1; left--; } else { for (int& k : t) if (k == e.b) k = e.a; of[e.a].push_back(i); } }
    std::vector<int> live; for (int i : of[e.a]) if (!dead[i]) live.push_back(i); of[e.a] = live; around(e.a, na); for (int k : na) push(std::min(e.a, k), std::max(e.a, k));
  }
  std::vector<int> to(N, -1); Mesh o; for (size_t i = 0; i < m.t.size(); i++) if (!dead[i]) { std::array<int, 3> t = m.t[i]; for (int& k : t) { if (to[k] < 0) { to[k] = (int)o.p.size(); o.p.push_back(m.p[k]); o.n.push_back(norm(ns[k])); } k = to[k]; } o.t.push_back(t); }
  m = o;
}

/** Rays against triangles. */
struct Rays {
  struct Node { V3 lo, hi; int a, b; }; std::vector<Node> node; std::vector<std::array<V3, 3>> tri; std::vector<int> group;
  int build(int a, int b) {
    int me = (int)node.size(); node.push_back({{1e9f, 1e9f, 1e9f}, {-1e9f, -1e9f, -1e9f}, a, b}); V3 lo{1e9f, 1e9f, 1e9f}, hi{-1e9f, -1e9f, -1e9f};
    for (int i = a; i < b; i++) for (V3 p : tri[i]) { lo = {std::min(lo.x, p.x), std::min(lo.y, p.y), std::min(lo.z, p.z)}; hi = {std::max(hi.x, p.x), std::max(hi.y, p.y), std::max(hi.z, p.z)}; }
    node[me].lo = lo; node[me].hi = hi; if (b - a <= 6) return me; V3 s = hi - lo; int ax = s.x > s.y && s.x > s.z ? 0 : s.y > s.z ? 1 : 2;
    std::vector<int> o(b - a); for (int i = 0; i < b - a; i++) o[i] = a + i; auto key = [&](int i) { auto& t = tri[i]; V3 c = t[0] + t[1] + t[2]; return ax == 0 ? c.x : ax == 1 ? c.y : c.z; };
    std::nth_element(o.begin(), o.begin() + (b - a) / 2, o.end(), [&](int i, int j) { return key(i) < key(j); }); std::vector<std::array<V3, 3>> tt; std::vector<int> gg; for (int i : o) { tt.push_back(tri[i]); gg.push_back(group[i]); } std::copy(tt.begin(), tt.end(), tri.begin() + a); std::copy(gg.begin(), gg.end(), group.begin() + a);
    int m = (a + b) / 2; int l = build(a, m), r = build(m, b); node[me].a = -l - 1; node[me].b = r; return me;
  }
  /** Is something of the groups in mask in the way? */
  bool hit(V3 o, V3 d, float far, unsigned mask) const {
    int stack[64], n = 0; stack[n++] = 0; V3 q{1 / (std::fabs(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (std::fabs(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (std::fabs(d.z) < 1e-9f ? 1e-9f : d.z)};
    while (n) { const Node& k = node[stack[--n]]; float x0 = (k.lo.x - o.x) * q.x, x1 = (k.hi.x - o.x) * q.x, y0 = (k.lo.y - o.y) * q.y, y1 = (k.hi.y - o.y) * q.y, z0 = (k.lo.z - o.z) * q.z, z1 = (k.hi.z - o.z) * q.z;
      float a = std::max(std::max(std::min(x0, x1), std::min(y0, y1)), std::max(std::min(z0, z1), 0.f)), b = std::min(std::min(std::max(x0, x1), std::max(y0, y1)), std::min(std::max(z0, z1), far)); if (a > b) continue;
      if (k.a < 0) { stack[n++] = -k.a - 1; stack[n++] = k.b; continue; }
      for (int i = k.a; i < k.b; i++) if (mask >> group[i] & 1) { auto& t = tri[i]; V3 e1 = t[1] - t[0], e2 = t[2] - t[0], h = cross(d, e2); float det = dot(e1, h); if (std::fabs(det) < 1e-12f) continue; float f = 1 / det; V3 s = o - t[0]; float u = f * dot(s, h); if (u < 0 || u > 1) continue; V3 c = cross(s, e1); float w = f * dot(d, c); if (w < 0 || u + w > 1) continue; float r = f * dot(e2, c); if (r > 1e-4f && r < far) return true; } }
    return false;
  }
};
