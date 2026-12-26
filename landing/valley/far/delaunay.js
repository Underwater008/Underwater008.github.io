/** Delaunay triangles over points whose order keeps neighbours close to each other: every point splits the triangle it falls into,
    then edges flip until all are legal. Returns three indices per triangle, counter-clockwise in (x, y). */
export function delaunay(xs, ys) {
  const n = xs.length, F = 4e5, X = new Float64Array(n + 3), Y = new Float64Array(n + 3); X.set(xs); Y.set(ys);
  X.set([-3 * F, 3 * F, 0], n); Y.set([-F, -F, 3 * F], n); // three corners far outside
  const start = new Int32Array(6 * n + 9), twin = new Int32Array(6 * n + 9).fill(-1), todo = []; start.set([n, n + 1, n + 2]); let used = 3, near = 0;
  const side = (a, b, p) => (X[b] - X[a]) * (Y[p] - Y[a]) - (Y[b] - Y[a]) * (X[p] - X[a]);
  const link = (a, b) => { twin[a] = b; if (b >= 0) twin[b] = a; };
  const next = (e) => (e % 3 === 2 ? e - 2 : e + 1), last = (e) => (e % 3 === 0 ? e + 2 : e - 1);
  const inside = (a, b, c, p) => {
    const ax = X[a] - X[p], ay = Y[a] - Y[p], bx = X[b] - X[p], by = Y[b] - Y[p], cx = X[c] - X[p], cy = Y[c] - Y[p];
    const u = (ax * ax + ay * ay) * (bx * cy - cx * by), v = (bx * bx + by * by) * (cx * ay - ax * cy), w = (cx * cx + cy * cy) * (ax * by - bx * ay);
    return u + v + w > 1e-12 * (Math.abs(u) + Math.abs(v) + Math.abs(w));
  };
  for (let p = 0; p < n; p++) {
    let t = near;
    for (let guard = 0; guard < 4 * n; guard++) { let e = t * 3, k = 0; while (k < 3 && side(start[e], start[next(e)], p) >= 0) { k++; e++; } if (k === 3) break; t = (twin[e] / 3) | 0; }
    const e = t * 3, a = start[e], b = start[e + 1], c = start[e + 2], bc = twin[e + 1], ca = twin[e + 2], f = used, g = used + 3; used += 6;
    start.set([a, b, p], e); start.set([b, c, p], f); start.set([c, a, p], g);
    link(f, bc); link(g, ca); link(e + 1, f + 2); link(f + 1, g + 2); link(g + 1, e + 2);
    todo.push(e, f, g);
    while (todo.length) { // edge i is opposite to p
      const i = todo.pop(), o = twin[i]; if (o < 0) continue;
      const r = last(i), q = last(o); if (!inside(start[i], start[next(i)], start[r], start[q])) continue;
      const m = next(o), beyond = twin[q], side2 = twin[r]; start[i] = start[q]; start[o] = start[r];
      link(i, beyond); link(o, side2); link(r, q); todo.push(i, m);
    }
    near = t;
  }
  const out = []; for (let e = 0; e < used; e += 3) if (start[e] < n && start[e + 1] < n && start[e + 2] < n) out.push(start[e], start[e + 1], start[e + 2]);
  return out;
}
