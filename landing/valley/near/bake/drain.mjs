// node drain.mjs: the way the brook takes over the finished land, for BROOK and TARN in ../skin.js.
// Hollows are filled up to their lip, then water goes down the steepest way from where it falls over the edge to the river.
import { readFileSync } from 'node:fs';
const here = new URL('..', import.meta.url).pathname; globalThis.fetch = async (u) => new Response(readFileSync(u));
const { loadHeights, spline } = await import(here + 'ground.js'), h = await loadHeights(here + 'heights.bin');
const SPRING = [[-47.3, 238.7], [-43, 235.3]], EDGE = [-38.5, 233.6]; // as carved by shape.cpp, up to the trail
const X = -70, V = 100, s = .5, nx = 460, nv = 400, n = nx * nv, y = new Float32Array(n); // a rectangle around it, half a metre per point, a little smoothed
for (let j = 0; j < nv; j++) for (let i = 0; i < nx; i++) { let a = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) a += (p || q ? .1 : .2) * spline(h, X + (i + p) * s, V + (j + q) * s); y[j * nx + i] = a; }

const heap = [], push = (c, k) => { heap.push([c, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let a = 2 * i + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[i][0] <= heap[a][0]) break; [heap[a], heap[i]] = [heap[i], heap[a]]; i = a; } } return top; };
const round = (k) => { const i = k % nx, j = k / nx | 0, out = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && i + a >= 0 && i + a < nx && j + b >= 0 && j + b < nv) out.push([k + b * nx + a, Math.hypot(a, b)]); return out; };
const full = new Float32Array(n).fill(1e9), to = new Int32Array(n).fill(-1), done = new Uint8Array(n);
for (let k = 0; k < n; k++) if (y[k] < -.05 || k < nx || k >= n - nx || k % nx === 0 || k % nx === nx - 1) push(full[k] = y[k], k);
while (heap.length) { const [c, k] = pop(); if (done[k]) continue; done[k] = 1; for (const [q] of round(k)) { const e = Math.max(c + 1e-4, y[q]); if (!done[q] && e < full[q]) { full[q] = e; to[q] = k; push(e, q); } } }

let way = [], deep = 0, tarn = null; for (let k = Math.round((EDGE[1] - V) / s) * nx + Math.round((EDGE[0] - X) / s), g = 0; k >= 0 && g < 4000; g++) {
  const p = [X + (k % nx) * s, V + (k / nx | 0) * s]; way.push(p); if (full[k] - y[k] > deep) { deep = full[k] - y[k]; tarn = { x: p[0], v: p[1], level: +full[k].toFixed(2) }; } if (y[k] < 0) break;
  let best = 1e-3, at = to[k]; for (const [q, l] of round(k)) { const d = (full[k] - full[q]) / l; if (d > best) { best = d; at = q; } } k = at;
}
for (let r = 0; r < 14; r++) way = way.map((p, i) => (i && i < way.length - 1 ? [0, 1].map((c) => (way[i - 1][c] + 2 * p[c] + way[i + 1][c]) / 4) : p)); // rounded
const thin = (a) => { const p = a[0], q = a.at(-1), ex = q[0] - p[0], ev = q[1] - p[1], l = ex * ex + ev * ev || 1e-9; let far = 0, at = 0; a.forEach(([x, v], i) => { const t = Math.min(1, Math.max(0, ((x - p[0]) * ex + (v - p[1]) * ev) / l)), d = Math.hypot(x - p[0] - ex * t, v - p[1] - ev * t); if (d > far) { far = d; at = i; } }); return far < .4 ? [p, q] : [...thin(a.slice(0, at + 1)).slice(0, -1), ...thin(a.slice(at))]; };
console.log('BROOK', JSON.stringify([...SPRING, ...thin(way)].map((p) => p.map((c) => +c.toFixed(1))))); console.log('the deepest hollow on the way:', tarn, `${deep.toFixed(1)} m deep`);
