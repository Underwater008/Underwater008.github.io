// Where one can go: a map of walkable ground, ways through it, and a soft fence around it.
import { NV, NX, V0, X0 } from './ground.js';

const C = 2, W = 231, H = 381; // cells of 2 m, over the near land

/** height(x, z) and depth(x, z) in metres; grid: heights every half metre; trail: [[x, z], …], its first `near` points lie on the near land. */
export function createWay({ height, depth, grid, trail, near, covers, stones = [] }) {
  const cost = new Float32Array(W * H), on = new Float32Array(W * H).fill(99), wall = new Float32Array(W * H);
  const cx = (c) => X0 + (c % W) * C, cz = (c) => -(V0 + (c / W | 0) * C), cell = (x, z) => Math.min(H - 1, Math.max(0, Math.round((-z - V0) / C))) * W + Math.min(W - 1, Math.max(0, Math.round((x - X0) / C)));
  for (let k = 0; k < near; k++) { const [x, z] = trail[k], c = cell(x, z); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const q = c + j * W + i; if (q >= 0 && q < W * H) on[q] = Math.min(on[q], Math.hypot(cx(q) - x, cz(q) - z)); } }
  const y = new Float32Array(W * H); for (let c = 0; c < W * H; c++) y[c] = height(cx(c), cz(c));
  // the steepest metre and the steepest two metres around each cell: a step as high as a man is a wall, even if the ground is level above and below it
  const near1 = new Float32Array(W * H), near2 = new Float32Array(W * H);
  for (let j = 2; j < NV - 2; j++) for (let i = 2, k = j * NX + 2; i < NX - 2; i++, k++) {
    const a = grid[k + 1] - grid[k - 1], b = grid[k + NX] - grid[k - NX], e = (grid[k + 2] - grid[k - 2]) / 2, f = (grid[k + 2 * NX] - grid[k - 2 * NX]) / 2, s = a * a + b * b, t = e * e + f * f, c = Math.min(H - 1, j + 1 >> 2) * W + Math.min(W - 1, i + 1 >> 2);
    if (s > near1[c]) near1[c] = s; if (t > near2[c]) near2[c] = t;
  }
  for (let j = 0, c = 0; j < H; j++) for (let i = 0; i < W; i++, c++) {
    const s = Math.hypot(y[i < W - 1 ? c + 1 : c] - y[i ? c - 1 : c], y[j < H - 1 ? c + W : c] - y[j ? c - W : c]) / (2 * C), d = depth(cx(c), cz(c));
    const t = Math.max(Math.sqrt(near1[c]) / 1.1, Math.sqrt(near2[c]) / .82), steep = Math.max(0, s - .35), step = Math.max(0, t - .55); // 1: too steep
    cost[c] = on[c] < 1.5 ? 1 : 1.6 + 26 * steep * steep + 12 * step * step + (d > 0 ? 3 + 12 * d : 0); wall[c] = on[c] < 1.5 ? 0 : t > (on[c] < 3 ? 1.2 : 1) || d > .75 ? 1 : 0;
  }
  for (const s of stones) { if (s.r < .4) continue; const c = cell(s.x, s.z); if (Math.hypot(cx(c) - s.x, cz(c) - s.z) < s.r) { cost[c] += 12; } }

  // what can be reached from the trail without climbing
  const free = new Uint8Array(W * H), queue = trail.slice(0, near).map(([x, z]) => cell(x, z)); for (const c of queue) free[c] = 1;
  while (queue.length) { const c = queue.pop(), i = c % W, j = c / W | 0; for (const [q, ok] of [[c - 1, i > 0], [c + 1, i < W - 1], [c - W, j > 0], [c + W, j < H - 1]]) if (ok && !free[q] && !wall[q]) { free[q] = 1; queue.push(q); } }
  // metres to the next cliff, on both sides of it (chamfer distance): positive where one can walk
  const room = new Float32Array(W * H); { const a = room, INF = 1e4, b = new Float32Array(W * H); for (let c = 0; c < W * H; c++) { a[c] = free[c] ? INF : 0; b[c] = free[c] ? 0 : INF; }
    for (const g of [a, b]) for (let pass = 0; pass < 2; pass++) for (let n = 0; n < W * H; n++) { const c = pass ? W * H - 1 - n : n, i = c % W, j = c / W | 0, s = pass ? 1 : -1; let m = g[c];
      if (pass ? i < W - 1 : i > 0) m = Math.min(m, g[c + s] + C); if (pass ? j < H - 1 : j > 0) { m = Math.min(m, g[c + s * W] + C); if (i > 0) m = Math.min(m, g[c + s * W - 1] + C * 1.414); if (i < W - 1) m = Math.min(m, g[c + s * W + 1] + C * 1.414); } g[c] = m; }
    for (let c = 0; c < W * H; c++) a[c] -= b[c]; }
  const around = (g, x, z) => { const u = Math.min(W - 1.001, Math.max(0, (x - X0) / C)), v = Math.min(H - 1.001, Math.max(0, (-z - V0) / C)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + W] * (1 - a) + g[k + W + 1] * a) * b; };

  /** Is the straight line walkable, and not much dearer than the trail? */
  function straight(x0, z0, x1, z1, most = 2.4) { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0))); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; if (covers(x, z) && (around(cost, x, z) > most || around(room, x, z) < .5)) return false; } return true; }

  const best = new Float32Array(W * H), from = new Int32Array(W * H), heap = [], key = [];
  function push(c, k) { let i = heap.length; heap.push(c); key.push(k); while (i) { const p = i - 1 >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = c; key[i] = k; }
  function pop() { const top = heap[0], c = heap.pop(), k = key.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && key[q + 1] < key[q]) q++; if (key[q] >= k) break; heap[i] = heap[q]; key[i] = key[q]; i = q; } heap[i] = c; key[i] = k; } return top; }
  function through(a, b) { // the cheapest way over the near land
    best.fill(1e9); from.fill(-1); heap.length = key.length = 0; const goal = cell(b[0], b[1]), start = cell(a[0], a[1]), gx = goal % W, gj = goal / W | 0; best[start] = 0; push(start, 0);
    while (heap.length) { const c = pop(); if (c === goal) break; const i = c % W, j = c / W | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= W || v >= H) continue; const q = v * W + u, w = di && dj ? 1.414 : 1;
        const g = best[c] + w * (cost[c] + cost[q]) * .5 + (free[q] ? 0 : 60) + Math.abs(y[q] - y[c]) * .3; if (g < best[q]) { best[q] = g; from[q] = c; push(q, g + Math.hypot(u - gx, v - gj)); } } }
    const way = []; for (let c = goal; c >= 0 && way.length < 4000; c = from[c]) way.push([cx(c), cz(c)]); way.reverse(); way[0] = a; way[way.length - 1] = b; return way;
  }
  function ease(way, keep = 0) { // straight where that is as good, then round corners
    const out = [way[0]]; let i = 0; while (i < way.length - 1) { let j = Math.min(way.length - 1, i + 14); while (j > i + 1 && !straight(...way[i], ...way[j], 1.35)) j--; out.push(way[j]); i = j; }
    for (let k = 0; k < 2; k++) { const q = [out[0]]; for (let n = 0; n < out.length - 1; n++) { const [ax, az] = out[n], [bx, bz] = out[n + 1]; if (Math.hypot(bx - ax, bz - az) < 2) { q.push([(ax + bx) / 2, (az + bz) / 2]); continue; } q.push([ax * .75 + bx * .25, az * .75 + bz * .25], [ax * .25 + bx * .75, az * .25 + bz * .75]); } q.push(out[out.length - 1]); out.splice(0, out.length, ...q); }
    return out;
  }
  const nearest = (x, z, a = 0, b = trail.length) => { let q = a, d = 1e9; for (let i = a; i < b; i++) { const e = Math.hypot(trail[i][0] - x, trail[i][1] - z); if (e < d) { d = e; q = i; } } return q; };

  /** A way a person would take from one place to another: [[x, z], …], without the place where one stands. */
  function route(from_, to) {
    const a = [from_.x, from_.z], b = [to.x, to.z], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 45 && straight(...a, ...b)) return [b];
    const inA = covers(...a), inB = covers(...b); if (inA && inB) return ease(through(a, b)).slice(1);
    const last = near - 1, i = inA ? last : Math.max(last, nearest(...a, last)), j = inB ? last : Math.max(last, nearest(...b, last)); // outside: along the trail over the plain
    const middle = i <= j ? trail.slice(i, j + 1) : trail.slice(j, i + 1).reverse(), way = [];
    if (inA) way.push(...ease(through(a, trail[last]))); else way.push(a); way.push(...middle); if (inB) way.push(...ease(through(trail[last], b))); else way.push(b);
    return way.slice(1);
  }

  /** Moves a position back onto land one can walk on, softly. */
  function keep(p) {
    if (covers(p.x, p.z)) {
      const r = around(room, p.x, p.z); if (r < 1.2) { const e = 1.5, gx = around(room, p.x + e, p.z) - around(room, p.x - e, p.z), gz = around(room, p.x, p.z + e) - around(room, p.x, p.z - e), l = Math.hypot(gx, gz); if (l > 1e-3) { const k = Math.min(.25, (1.2 - r) * .12); p.x += gx / l * k; p.z += gz / l * k; } }
      for (const s of stones) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + .28; if (d < m && d > 1e-4) { const k = (m - d) * .35; p.x += dx / d * k; p.z += dz / d * k; } }
    } else { // the plain: not up the hills, not into deep water, not out of the world
      const f = (x, z) => Math.max(0, height(x, z) - 3) + Math.max(0, depth(x, z) - .7) * 4 + Math.max(0, -z - 1420) + Math.max(0, x - 420) + Math.max(0, -330 - x), v = f(p.x, p.z);
      if (v > 0) { const e = 2, gx = f(p.x + e, p.z) - f(p.x - e, p.z), gz = f(p.x, p.z + e) - f(p.x, p.z - e), l = Math.hypot(gx, gz); if (l > 1e-4) { const k = Math.min(.12, v * .1); p.x -= gx / l * k; p.z -= gz / l * k; } }
    }
    return p;
  }
  return { route, keep, room: (x, z) => around(room, x, z), cost: (x, z) => around(cost, x, z) };
}
