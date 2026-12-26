// The shapes of ../kit.js again, for a whole planet of them: only as many triangles as the eye needs, flat faces with exactly
// flat normals. A shape is { p, n, i }: positions, normals, triangles. Used by the bake, never by the page.
import { ShapeUtils, Vector2 } from 'three';

export const EDGE = .05;
const TOL = .0035; // how far a chord may stay inside its circle
export const sides = (r) => Math.max(10, Math.min(72, 2 * Math.ceil(Math.PI / 2 / Math.acos(1 - Math.min(.5, TOL / r)))));

export const empty = () => ({ p: [], n: [], i: [] });
const vertex = (m, x, y, z, a, b, c) => { m.p.push(x, y, z); m.n.push(a, b, c); return m.p.length / 3 - 1; };
const triangle = (m, a, b, c) => { if (a !== b && b !== c && c !== a) m.i.push(a, b, c); };
const quad = (m, a, b, c, d) => { triangle(m, a, b, c); triangle(m, a, c, d); };

/** Several shapes become one. */
export function join(...shapes) {
  const m = empty();
  for (const s of shapes) { const o = m.p.length / 3; for (const v of s.p) m.p.push(v); for (const v of s.n) m.n.push(v); for (const v of s.i) m.i.push(v + o); }
  return m;
}
/** Every point through a function (x, y, z, nx, ny, nz) → [x, y, z, nx, ny, nz]. */
export function map(m, f) {
  const p = [], n = [];
  for (let k = 0; k < m.p.length; k += 3) { const r = f(m.p[k], m.p[k + 1], m.p[k + 2], m.n[k], m.n[k + 1], m.n[k + 2]), l = Math.hypot(r[3], r[4], r[5]) || 1; p.push(r[0], r[1], r[2]); n.push(r[3] / l, r[4] / l, r[5] / l); }
  return { p, n, i: m.i.slice() };
}
export const move = (m, x, y, z) => map(m, (a, b, c, ...n) => [a + x, b + y, c + z, ...n]);
const spin = (i, j) => (m, degrees) => { const c = Math.cos(degrees * Math.PI / 180), s = Math.sin(degrees * Math.PI / 180); return map(m, (...v) => { const w = v.slice(); for (const o of [0, 3]) { w[o + i] = v[o + i] * c - v[o + j] * s; w[o + j] = v[o + i] * s + v[o + j] * c; } return w; }); };
export const rx = spin(1, 2), ry = spin(2, 0), rz = spin(0, 1);
export const scale = (m, x, y = x, z = x) => map(m, (a, b, c, d, e, f) => [a * x, b * y, c * z, d / x, e / y, f / z]);
export function bounds(m) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < m.p.length; k++) { lo[k % 3] = Math.min(lo[k % 3], m.p[k]); hi[k % 3] = Math.max(hi[k % 3], m.p[k]); } return { lo, hi }; }
/** Stands the shape on y. */
export const on = (m, y = 0) => move(m, 0, y - bounds(m).lo[1], 0);

/** A box with rounded edges. */
export function bar(w, h, d, e = EDGE, steps = Math.min(w, h, d) > .7 ? 2 : 1) {
  e = Math.min(e, w / 2.02, h / 2.02, d / 2.02);
  const m = empty(), half = [w / 2 - e, h / 2 - e, d / 2 - e], at = [];
  for (let k = -steps; k <= steps; k++) { const t = Math.tan(k / steps * Math.PI / 4); if (k === 0) at.push([-1, 0], [1, 0]); else at.push([Math.sign(k), t]); }
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, grid = at.map(([sv, tv]) => at.map(([su, tu]) => {
      const n = [0, 0, 0]; n[axis] = side; n[u] = tu; n[v] = tv; const l = Math.hypot(...n), p = [0, 0, 0]; p[axis] = side * half[axis]; p[u] = su * half[u]; p[v] = sv * half[v];
      return vertex(m, ...p.map((x, k) => x + e * n[k] / l), ...n.map((x) => x / l));
    }));
    for (let a = 0; a + 1 < at.length; a++) for (let b = 0; b + 1 < at.length; b++) { const q = [grid[a][b], grid[a][b + 1], grid[a + 1][b + 1], grid[a + 1][b]]; if (side < 0) q.reverse(); quad(m, ...q); }
  }
  return m;
}

/** Rounds the corners of a line [[x, y], …] and gives every point its normal, to the right of the way. ends: what the first and last point do. */
export function rounded(points, e, steps, closed) {
  const out = [], n = points.length, off = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  for (let k = 0; k < n; k++) {
    const p = points[k], a = points[(k + n - 1) % n], b = points[(k + 1) % n];
    if (!closed && k === 0) { out.push([p[0], p[1], ...off(p, b)]); continue; }
    if (!closed && k === n - 1) { out.push([p[0], p[1], ...off(a, p)]); continue; }
    const na = off(a, p), nb = off(p, b), turn = Math.acos(Math.max(-1, Math.min(1, na[0] * nb[0] + na[1] * nb[1])));
    if (turn < .66) { const l = Math.hypot(na[0] + nb[0], na[1] + nb[1]); out.push([p[0], p[1], (na[0] + nb[0]) / l, (na[1] + nb[1]) / l]); continue; }
    const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), cut = Math.min((p[2] ?? e) * Math.tan(turn / 2), la * .49, lb * .49), r = cut / Math.tan(turn / 2);
    const side = na[0] * (b[0] - p[0]) + na[1] * (b[1] - p[1]) > 0 ? 1 : -1, cx = p[0] - (p[0] - a[0]) / la * cut + na[0] * r * side, cy = p[1] - (p[1] - a[1]) / la * cut + na[1] * r * side;
    const many = Math.max(steps, Math.ceil(turn / 1.6 * Math.max(steps, sides(r) / 5)));
    for (let s = 0; s <= many; s++) { const t = s / many, w0 = Math.sin((1 - t) * turn) / Math.sin(turn), w1 = Math.sin(t * turn) / Math.sin(turn), x = na[0] * w0 + nb[0] * w1, y = na[1] * w0 + nb[1] * w1; out.push([cx - x * r * side, cy - y * r * side, x, y]); }
  }
  return out;
}

/** A profile [[radius, height, rounding?], …] from bottom to top, turned around the y axis. */
export function turned(points, e = EDGE, around = sides(Math.max(...points.map((p) => p[0]))), steps = 2) {
  const m = empty(), line = rounded(points, e, steps, false), rows = line.map(([r, y, a, b]) => {
    if (r < 1e-4) { const c = vertex(m, 0, y, 0, 0, b < 0 ? -1 : 1, 0); return Array(around).fill(c); }
    return Array.from({ length: around }, (_, k) => { const t = k / around * Math.PI * 2; return vertex(m, Math.sin(t) * r, y, Math.cos(t) * r, Math.sin(t) * a, b, Math.cos(t) * a); });
  });
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < around; k++) { const l = (k + 1) % around; quad(m, rows[r][k], rows[r][l], rows[r + 1][l], rows[r + 1][k]); }
  return m;
}
export const cylinder = (r, h, e = EDGE, around) => turned([[0, -h / 2], [r, -h / 2], [r, h / 2], [0, h / 2]], e, around);
export const cone = (r, h, top = 0, e = EDGE, around) => turned(top > 0 ? [[0, -h / 2], [r, -h / 2], [top, h / 2], [0, h / 2]] : [[0, -h / 2], [r, -h / 2], [0, h / 2]], e, around);
/** A ball; from, to: which part of it, in degrees from the top. */
export function ball(r, around = sides(r), from = 0, to = 180) {
  const m = empty(), rows = Math.max(3, Math.round(around / 2 * (to - from) / 180)), list = [];
  for (let k = rows; k >= 0; k--) { const a = (from + (to - from) * k / rows) * Math.PI / 180, s = Math.sin(a), c = Math.cos(a); list.push(Array.from({ length: around }, (_, j) => { const t = j / around * Math.PI * 2; return vertex(m, r * s * Math.sin(t), r * c, r * s * Math.cos(t), s * Math.sin(t), c, s * Math.cos(t)); })); }
  for (let k = 0; k < rows; k++) for (let j = 0; j < around; j++) { const l = (j + 1) % around; quad(m, list[k][j], list[k][l], list[k + 1][l], list[k + 1][j]); }
  return m;
}

/** Points of a circle's part, for outlines. */
export const curve = (cx, cy, r, from, to, many = Math.max(3, Math.ceil(sides(r) * Math.abs(to - from) / 360))) => Array.from({ length: many + 1 }, (_, k) => { const a = (from + (to - from) * k / many) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const circle = (r, many = sides(r)) => curve(0, 0, r, 0, 360 - 360 / many, many - 1);

/** Triangles that fill outlines, all against the clock. */
export function fill(flat) {
  const all = flat.flat();
  return ShapeUtils.triangulateShape(flat[0].slice(), flat.slice(1).map((h) => h.slice())).map(([a, b, c]) => { const p = all[a], q = all[b], r = all[c]; return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) < 0 ? [a, c, b] : [a, b, c]; });
}
/** Outlines (first the outer one, against the clock; then holes, with the clock) pushed into depth z, edges rounded. */
export function pushed(outlines, depth, e = EDGE, steps = depth > .5 ? 2 : 1) {
  const m = empty(); e = Math.min(e, depth / 2.02);
  const lines = outlines.map((o) => rounded(o, e * 1.7, steps, true)), caps = [[], []];
  for (const line of lines) {
    const rings = [];
    for (let k = 0; k <= steps; k++) { const a = (1 - k / steps) * Math.PI / 2, inset = e * (1 - Math.cos(a)); rings.push(line.map(([x, y, u, v]) => vertex(m, x - u * inset, y - v * inset, -depth / 2 + e * (1 - Math.sin(a)), u * Math.cos(a), v * Math.cos(a), -Math.sin(a)))); }
    for (let k = steps; k >= 0; k--) { const a = (1 - k / steps) * Math.PI / 2, inset = e * (1 - Math.cos(a)); rings.push(line.map(([x, y, u, v]) => vertex(m, x - u * inset, y - v * inset, depth / 2 - e * (1 - Math.sin(a)), u * Math.cos(a), v * Math.cos(a), Math.sin(a)))); }
    for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < line.length; k++) { const l = (k + 1) % line.length; quad(m, rings[r][k], rings[r][l], rings[r + 1][l], rings[r + 1][k]); }
    caps[0].push(rings[0]); caps[1].push(rings.at(-1));
  }
  caps.forEach((rings, side) => {
    const flat = rings.map((ring) => ring.map((k) => new Vector2(m.p[k * 3], m.p[k * 3 + 1]))), all = rings.flat();
    for (let [a, b, c] of fill(flat)) side ? triangle(m, all[a], all[b], all[c]) : triangle(m, all[c], all[b], all[a]);
  });
  return m;
}
/** A ring standing up, open towards z. */
export const ring = (outer, inner, d, e) => pushed([circle(outer), circle(inner).reverse()], d, e);
/** An arch standing up: two straight legs and a round top. w: outer width, h: whole height, t: how thick. */
export function arch(w, h, t, d, e) {
  const r = w / 2, y = h / 2 - r;
  return pushed([[[-r, -h / 2], [t - r, -h / 2], ...curve(0, y, r - t, 180, 0), [r - t, -h / 2], [r, -h / 2], ...curve(0, y, r, 0, 180)]], d, e);
}
/** A slab with a round top: a door, a house. */
export const tablet = (w, h, d, e) => pushed([[[-w / 2, -h / 2], [w / 2, -h / 2], ...curve(0, h / 2 - w / 2, w / 2, 0, 180)]], d, e);
/** A piece of a ring, its middle points down; angle in degrees. */
export function arc(outer, inner, d, angle = 90, e) {
  const a = -90 - angle / 2, b = -90 + angle / 2, m = (outer + inner) / 2;
  return pushed([[...curve(0, m, outer, a, b), ...curve(0, m, inner, b, a)]], d, e);
}
/** The same lying down, standing on y = 0 with the height h, around the origin, its middle towards +z: a curved wall. */
export const bow = (outer, inner, h, angle, e) => on(rx(pushed([[...curve(0, 0, outer, -90 - angle / 2, -90 + angle / 2), ...curve(0, 0, inner, -90 + angle / 2, -90 - angle / 2)]], h, e), -90));
/** A flat outline of three or more corners [x, y, rounding?]. */
export const plate = (corners, d, e, steps) => pushed([corners], d, e, steps);
/** n steps going up towards -z, the lowest edge at the front. */
export function stairs(n, w, h, d, e = .025) {
  const line = [[0, 0]]; for (let i = 0; i < n; i++) line.push([i * d / n, (i + 1) * h / n], [(i + 1) * d / n, (i + 1) * h / n]); line.push([d, 0]);
  return move(ry(pushed([line.reverse()], w, e, 1), 90), 0, -h / 2, d / 2);
}

/** A round string along points [x, y, z], thick(t) at t 0..1, both ends round. */
export function string(points, thick, around = 12) {
  const m = empty(), n = points.length, sub = (a, b) => a.map((v, k) => v - b[k]), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const first = unit(sub(points[1], points[0])), rows = []; let side = Math.abs(first[0]) > .9 ? [0, 0, 1] : [1, 0, 0];
  const row = (c, t, u, r, slope) => rows.push(Array.from({ length: around }, (_, k) => { const a = k / around * Math.PI * 2, o = side.map((v, j) => v * Math.cos(a) + u[j] * Math.sin(a)); return vertex(m, ...c.map((v, j) => v + o[j] * r), ...unit(o.map((v, j) => v * Math.sqrt(1 - slope * slope) + t[j] * slope))); }));
  for (let k = 0; k < n; k++) {
    const t = unit(sub(points[Math.min(n - 1, k + 1)], points[Math.max(0, k - 1)])); side = unit(sub(side, t.map((v) => v * dot(side, t)))); const u = cross(t, side), r = thick(k / (n - 1));
    if (k === 0) for (let s = 0; s < 3; s++) { const a = Math.PI / 2 * (1 - s / 3); row(points[0].map((v, j) => v - t[j] * r * Math.sin(a)), t, u, r * Math.max(.02, Math.cos(a)), -Math.sin(a)); }
    row(points[k], t, u, r, 0);
    if (k === n - 1) for (let s = 1; s <= 3; s++) { const a = Math.PI / 2 * s / 3; row(points[k].map((v, j) => v + t[j] * r * Math.sin(a)), t, u, r * Math.max(.02, Math.cos(a)), Math.sin(a)); }
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < around; k++) { const l = (k + 1) % around; quad(m, rows[r][k], rows[r][l], rows[r + 1][l], rows[r + 1][k]); }
  return m;
}

/** Splits edges longer than `long`; place(x, y, z) → [x, y, z, nx, ny, nz] puts the new points where they belong. */
export function refine(m, long, place) {
  const out = { p: m.p.slice(), n: m.n.slice(), i: m.i.slice() };
  for (let pass = 0; pass < 8; pass++) {
    const mid = new Map(), next = []; let any = false;
    const far = (a, b) => Math.hypot(out.p[a * 3] - out.p[b * 3], out.p[a * 3 + 1] - out.p[b * 3 + 1], out.p[a * 3 + 2] - out.p[b * 3 + 2]) > long;
    const half = (a, b) => { if (!far(a, b)) return -1; const key = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(key)) { const c = [0, 1, 2].map((k) => (out.p[a * 3 + k] + out.p[b * 3 + k]) / 2), n = [0, 1, 2].map((k) => out.n[a * 3 + k] + out.n[b * 3 + k]); const r = place(...c, ...n); mid.set(key, vertex(out, ...r)); any = true; } return mid.get(key); };
    for (let k = 0; k < out.i.length; k += 3) divide(next, out.i[k], out.i[k + 1], out.i[k + 2], half(out.i[k], out.i[k + 1]), half(out.i[k + 1], out.i[k + 2]), half(out.i[k + 2], out.i[k]));
    out.i = next; if (!any) break;
  }
  return out;
}
function divide(list, a, b, c, ab, bc, ca) {
  const many = (ab >= 0) + (bc >= 0) + (ca >= 0);
  if (many === 0) return void list.push(a, b, c);
  if (many === 3) return void list.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  while (ab < 0 || (many === 2 && ca >= 0)) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab]; // turn it until ab is split, and with two: ab and bc
  if (many === 1) list.push(a, ab, c, ab, b, c); else list.push(ab, b, bc, a, ab, bc, a, bc, c);
}
