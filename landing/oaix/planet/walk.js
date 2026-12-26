// Where one can walk: the height of the floor, and how far the next wall, tree or pond is, on an octahedral grid.
import { Vector3 } from 'three';

const { abs, min, max, floor, hypot, cos, sin, acos } = Math;
export function createWalk(data, R, stones) {
  const W = data.head.walk, height = data.height, dist = data.dist, x = new Vector3(), y = new Vector3(), t = new Vector3(), g = new Vector3();
  function sample(list, scale, d) {
    const s = abs(d.x) + abs(d.y) + abs(d.z); let u = d.x / s, v = d.z / s; if (d.y < 0) { const a = (1 - abs(v)) * (u < 0 ? -1 : 1); v = (1 - abs(u)) * (v < 0 ? -1 : 1); u = a; }
    u = (u * .5 + .5) * (W - 1); v = (v * .5 + .5) * (W - 1); const i = min(W - 2, floor(u)), j = min(W - 2, floor(v)), a = u - i, b = v - j, k = j * W + i;
    return ((list[k] * (1 - a) + list[k + 1] * a) * (1 - b) + (list[k + W] * (1 - a) + list[k + W + 1] * a) * b) * scale;
  }
  const room = (d) => sample(dist, 1 / 79, d), axes = (d) => { x.set(d.y, d.z, d.x).cross(d).normalize(); y.crossVectors(d, x); };
  /** Moves d by (a, b) units along its own two tangents. */
  const step = (out, d, a, b) => out.copy(d).addScaledVector(x, a / R).addScaledVector(y, b / R).normalize();
  function keep(d, radius = .3) {
    for (let k = 0; k < 6; k++) {
      const now = room(d); if (now >= radius) break; axes(d); const e = .07, a = room(step(t, d, e, 0)) - room(step(g, d, -e, 0)), b = room(step(t, d, 0, e)) - room(step(g, d, 0, -e)), l = hypot(a, b); if (l < 1e-5) { step(d, d, .05, .02); continue; }
      const far = min(.5, radius - now + .002); step(d, d, a / l * far, b / l * far);
    }
    return d;
  }

  // --- ways: A* on every second point of the grid; walking on the stones is easier than beside them
  const N = W / 2, at = (k, out) => { let u = (k % N * 2 + .5) / (W - 1) * 2 - 1, v = (floor(k / N) * 2 + .5) / (W - 1) * 2 - 1; const h = 1 - abs(u) - abs(v); if (h < 0) { const a = (1 - abs(v)) * (u < 0 ? -1 : 1); v = (1 - abs(u)) * (v < 0 ? -1 : 1); u = a; } return out.set(u, h, v).normalize(); };
  const nodeOf = (d) => { const s = abs(d.x) + abs(d.y) + abs(d.z); let u = d.x / s, v = d.z / s; if (d.y < 0) { const a = (1 - abs(v)) * (u < 0 ? -1 : 1); v = (1 - abs(u)) * (v < 0 ? -1 : 1); u = a; } return min(N - 1, floor((v * .5 + .5) * (W - 1) / 2)) * N + min(N - 1, floor((u * .5 + .5) * (W - 1) / 2)); };
  let grid = null;
  function prepare() {
    grid = { p: new Float32Array(N * N * 3), cost: new Float32Array(N * N), from: new Int32Array(N * N), g: new Float32Array(N * N), seen: new Int32Array(N * N), done: new Int32Array(N * N), tight: new Uint8Array(N * N), run: 0 }; const d = new Vector3(), o = new Vector3();
    for (let k = 0; k < N * N; k++) {
      at(k, d); let r = room(d); if (r < .27 && r > 0) { keep(o.copy(d), .27); r = room(o); if (r > .26 && o.angleTo(d) * R < .3) { d.copy(o); grid.tight[k] = 1; } else r = 0; } // on stairs and bridges the points move into the middle
      grid.p[k * 3] = d.x * R; grid.p[k * 3 + 1] = d.y * R; grid.p[k * 3 + 2] = d.z * R; grid.cost[k] = r < .26 ? 0 : 1.75 + max(0, .6 - r) * 3;
    }
    for (const s of stones) { axes(s); for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const r = hypot(i, j) * .13; if (r < .56) { const k = nodeOf(step(d, s, i * .13, j * .13)); if (grid.cost[k]) grid.cost[k] = min(grid.cost[k], 1 + r * .8); } } }
  }
  const clear = (a, b, need = .27) => { const far = a.angleTo(b), n = Math.ceil(far * R / .12); for (let k = 1; k < n; k++) { t.copy(a).lerp(b, k / n).normalize(); if (room(t) < need) return false; } return true; };
  function route(from, to) {
    if (!grid) prepare(); const start = keep(from.clone(), .3), end = keep(to.clone(), .3), { p, cost, g: best, from: came, seen, done, tight } = grid, run = ++grid.run, a = nodeOf(start), z = nodeOf(end), heap = [], hp = [];
    const push = (k, f) => { let i = heap.length; heap.push(k); hp.push(f); while (i) { const q = (i - 1) >> 1; if (hp[q] <= f) break; heap[i] = heap[q]; hp[i] = hp[q]; i = q; } heap[i] = k; hp[i] = f; };
    const pull = () => { const k = heap[0], l = heap.pop(), f = hp.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hp[c + 1] < hp[c]) c++; if (hp[c] >= f) break; heap[i] = heap[c]; hp[i] = hp[c]; i = c; } heap[i] = l; hp[i] = f; } return k; };
    const apart = (i, j) => hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]); best[a] = 0; came[a] = -1; seen[a] = run; push(a, apart(a, z)); let near = a, nearest = apart(a, z);
    while (heap.length) {
      const k = pull(); if (k === z) { near = z; break; } if (done[k] === run) continue; done[k] = run; const i = k % N, j = floor(k / N), h = apart(k, z); if (h < nearest) { nearest = h; near = k; }
      const look = (q) => { if (q === k || done[q] === run || (!cost[q] && q !== z)) return; if ((tight[q] || tight[k]) && room(t.set(p[q * 3] + p[k * 3], p[q * 3 + 1] + p[k * 3 + 1], p[q * 3 + 2] + p[k * 3 + 2]).normalize()) < .2) return; const c = best[k] + max(apart(k, q), .001) * ((cost[k] || 2) + (cost[q] || 2)) / 2; if (seen[q] === run && best[q] <= c) return; seen[q] = run; best[q] = c; came[q] = k; push(q, c + apart(q, z) * 1.2); };
      for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (i + c >= 0 && j + b >= 0 && i + c < N && j + b < N) look((j + b) * N + i + c);
      if (i === 0 || i === N - 1) look((N - 1 - j) * N + i); if (j === 0 || j === N - 1) look(j * N + N - 1 - i); // over the seams of the map
    }
    const way = []; for (let k = near; k !== -1; k = came[k]) way.push(new Vector3(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]).divideScalar(R)); way.reverse(); way[0] = start; if (near === z) way[way.length - 1] = end;
    // fewer points: leave out what lies close to the straight way between its neighbours
    const out = [way[0]], thin = (i, j) => { let far = 0, m = -1; x.crossVectors(way[i], way[j]); const l = x.length(); for (let k = i + 1; k < j; k++) { const d = l > 1e-6 ? abs(way[k].dot(x) / l) * R : way[k].distanceTo(way[i]) * R; if (d > far) { far = d; m = k; } } if (m > 0 && (far > .16 || !clear(way[i], way[j]))) { thin(i, m); thin(m, j); } else out.push(way[j]); };
    if (way.length > 1) thin(0, way.length - 1); if (out.length > 1) out.shift(); for (const d of out) keep(d, .27); return out;
  }
  /** The way to a place { stand, dir }: its last steps lead towards the place, so that one arrives with it in front. */
  function visit(from, { stand, dir }) {
    const away = new Vector3().copy(stand).multiplyScalar(dir.dot(stand)).sub(dir).normalize(), side = new Vector3().crossVectors(stand, away), p = new Vector3(); let best = null, least = 1e9;
    if (from.angleTo(stand) * R > 1.2) for (const far of [2.2, 1.4]) for (const turn of best ? [] : [0, .5, -.5, 1, -1]) {
      p.copy(stand).multiplyScalar(cos(far / R)).addScaledVector(away, cos(turn) * sin(far / R)).addScaledVector(side, sin(turn) * sin(far / R)); if (room(p) < .4 || !clear(stand, p, .3)) continue;
      const cost = from.angleTo(p) * R + abs(turn) * 3; if (cost < least) { least = cost; best = p.clone(); }
    }
    return best ? [...route(from, best), keep(stand.clone(), .3)] : route(from, stand);
  }
  return { ground: (d) => R + sample(height, 1 / 5000, d), room, keep, route, visit };
}
