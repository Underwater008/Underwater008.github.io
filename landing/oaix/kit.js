// The toy blocks everything is made of: letters, buildings, trees. One unit is the height of the small figure.
// Every shape has soft edges and exact normals (no smoothing by guess, so no shading errors along the seams), stands in the
// middle of its own space, and is a plain BufferGeometry (position, normal, index), so that shapes can be merged, baked and instanced.
//
// The last argument of every shape is optional: { step, around, round, skin }
//   step    no two rows of vertices further apart than this (for light that is kept in vertices); without it faces stay whole
//   around  steps of a full turn, for round things        round  steps from a face to the middle of an edge (0: sharp)
//   skin    adds `uv` (in units, along the block) and `tangent`, for a texture on the paint
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, SphereGeometry, Vector2 } from 'three';

/** Paint, as it looks on the screen in full light, sampled from Xiao's mockups. */
export const paint = {
  blue: '#417dce', red: '#ea4f30', yellow: '#f3be30', green: '#41965a', purple: '#a978bf', black: '#2f2e2c',
  bone: '#ddd3c8', white: '#f1ebe3', pine: '#248046', wood: '#8a5a33', orange: '#d9611f', navy: '#2a3147', ground: '#f0e6dc',
};
export const paper = '#f7f3ee'; // the page itself
export const linear = (name) => new Color(paint[name] ?? name); // three.js keeps colours in linear light

export const EDGE = .06; // how round an edge is
const { PI, sin, cos, tan, atan, hypot, min, max, ceil, abs } = Math;

// --- a mesh under construction: vertices carry position, normal, uv and tangent -------------------------------------------------

function builder() {
  const p = [], n = [], uv = [], t = [], index = [];
  return {
    get count() { return p.length / 3; },
    add(P, N, U, V, T) { p.push(...P); n.push(...N); uv.push(U, V); t.push(...T); return p.length / 3 - 1; },
    face(a, b, c) { index.push(a, b, c); },
    /** Rows and columns of vertices; make(i, j) adds one. */
    grid(columns, rows, make) {
      const first = p.length / 3; for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) make(i, j);
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < columns - 1; i++) { const a = first + j * columns + i, b = a + 1, c = a + columns, d = c + 1; this.quad(a, b, c, d); }
    },
    quad(a, b, c, d) { this.triangle(a, b, d); this.triangle(a, d, c); },
    triangle(a, b, c) { // leaves out triangles without a surface
      const same = (i, j) => hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]) < 1e-6;
      if (!same(a, b) && !same(b, c) && !same(a, c)) index.push(a, b, c);
    },
    done(skin) {
      const g = new BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
      set('position', p, 3); set('normal', n, 3); if (skin) { set('uv', uv, 2); set('tangent', t, 3); }
      g.setIndex(p.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(index), 1) : new BufferAttribute(new Uint16Array(index), 1)); return g;
    },
  };
}
const unit = ([x, y, z]) => { const l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** Rows across one side of a block: [where, tangent of the angle it leans over the edge]. */
function rowsOf(size, e, { step = 0, round = 2 }, breaks) {
  const a = size / 2 - e, out = [];
  for (let k = 0; k < round; k++) out.push([-a, tan(-PI / 4 * (1 - k / round))]);
  if (breaks) for (const y of breaks) out.push([min(a, max(-a, y)), 0]);
  else if (a < 1e-5) out.push([0, 0]); else { const n = step ? max(1, ceil(2 * a / step)) : 1; for (let i = 0; i <= n; i++) out.push([-a + 2 * a * i / n, 0]); }
  for (let k = 1; k <= round; k++) out.push([a, tan(PI / 4 * k / round)]);
  return out;
}
const SIDES = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 0, 1], [0, -1, 0]]];
/**
 * A block with rounded edges, w × h × d. With `path` it is bent: path(s) gives [x, y, outward x, outward y] for the height s,
 * the width of the block goes outwards from there; `closed`: without ends; `breaks`: the rows along the path.
 */
function block(w, h, d, edge, options = {}, { path, closed, breaks } = {}) {
  const b = builder(), e = options.round === 0 ? 0 : min(edge, w / 2.01, h / 2.01, d / 2.01), half = [w / 2, h / 2, d / 2];
  const rows = [rowsOf(w, e, options), closed ? breaks.map((y) => [y, 0]) : rowsOf(h, e, options, breaks), rowsOf(d, e, options)], axis = (v) => v.findIndex((x) => x !== 0), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
  const put = path ? (P, v) => { const [x, y, nx, ny] = path(P[1]); return v ? [v[0] * nx - v[1] * ny, v[0] * ny + v[1] * nx, v[2]] : [x + P[0] * nx, y + P[0] * ny, P[2]]; } : (P, v) => v ?? P;
  SIDES.forEach(([U, V, N], side) => {
    if (closed && N[1]) return;
    const iu = axis(U), iv = axis(V), iN = axis(N), ru = U[iu] < 0 ? [...rows[iu]].reverse() : rows[iu], rv = V[iv] < 0 ? [...rows[iv]].reverse() : rows[iv];
    b.grid(ru.length, rv.length, (i, j) => {
      const dir = [0, 0, 0], P = [0, 0, 0]; [P[iu], dir[iu]] = ru[i]; [P[iv], dir[iv]] = rv[j]; dir[iN] = N[iN]; P[iN] = N[iN] * (half[iN] - e);
      const n = unit(dir); for (let k = 0; k < 3; k++) if (!(closed && k === 1)) P[k] += e * n[k];
      const along = dot(n, U), T = unit([U[0] - n[0] * along, U[1] - n[1] * along, U[2] - n[2] * along]);
      b.add(put(P), put(P, n), dot(P, U) + side * 3.7, dot(P, V) + side * 1.3, put(P, T));
    });
  });
  return b.done(options.skin);
}

/** A closed outline of straight lines with its corners rounded: [x, y, normal x, normal y, length so far] all the way round, against the clock. */
function outline(points, radius, { step = 0, round = 2 }) {
  const out = [], n = points.length; let length = 0;
  const add = (x, y, nx, ny) => { const l = out.at(-1); if (l) length += hypot(x - l[0], y - l[1]); out.push([x, y, nx, ny, length]); };
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n], p = points[i], c = points[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [c[0] - p[0], c[1] - p[1]], lu = hypot(...u), lv = hypot(...v); u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv;
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), t = tan(abs(turn) / 2), r = min(radius, min(lu, lv) / 2.02 / max(t, 1e-6)), s = Math.sign(turn) || 1, n1 = [u[1], -u[0]], C = [p[0] - u[0] * r * t - n1[0] * r * s, p[1] - u[1] * r * t - n1[1] * r * s], k = max(1, ceil(abs(turn) / (PI / 2) * round * 2));
    for (let j = 0; j <= k; j++) { const q = turn * j / k, x = n1[0] * cos(q) - n1[1] * sin(q), y = n1[0] * sin(q) + n1[1] * cos(q); add(C[0] + x * r * s, C[1] + y * r * s, x, y); }
    if (step) { // rows on the straight line to the next corner
      const w = points[(i + 2) % n], v2 = [w[0] - c[0], w[1] - c[1]], l2 = hypot(...v2), turn2 = Math.atan2(v[0] * v2[1] / l2 - v[1] * v2[0] / l2, (v[0] * v2[0] + v[1] * v2[1]) / l2), t2 = tan(abs(turn2) / 2), end = lv - min(radius, min(lv, l2) / 2.02 / max(t2, 1e-6)) * t2, begin = r * t, m = ceil((end - begin) / step);
      for (let j = 1; j < m; j++) { const s2 = begin + (end - begin) * j / m; add(p[0] + v[0] * s2, p[1] + v[1] * s2, v[1], -v[0]); }
    }
  }
  const [x, y, nx, ny] = out[0]; add(x, y, nx, ny); return out;
}
/** A board of any outline ([[x, y], …] against the clock), cut out and rounded: gables, steps, signs. Its middle in depth is at z = 0. */
export function cut(points, depth, edge = EDGE, options = {}) {
  const b = builder(), round = options.round ?? 2, e = min(edge, depth / 2.01), line = outline(points, e * 1.001, options), rows = [];
  for (let k = 0; k <= round * 2; k++) { const q = PI / 2 * (1 - k / (round * 2)); rows.push([-1, q]); }
  const flat = depth - 2 * e, n = options.step ? max(1, ceil(flat / options.step)) : 1; for (let k = 1; k <= n; k++) rows.push([k === n ? 1 : -1 + 2 * k / n, 0]);
  for (let k = 1; k <= round * 2; k++) rows.push([1, PI / 2 * k / (round * 2)]);
  b.grid(line.length, rows.length, (i, j) => {
    const [x, y, nx, ny, l] = line[i], [side, q] = rows[j], z = side * flat / 2 + (abs(side) === 1 && q ? side * e * sin(q) : 0), inwards = e * (1 - cos(q)), sz = side * sin(q);
    b.add([x - nx * inwards, y - ny * inwards, z], [nx * cos(q), ny * cos(q), sz], l, z, [-ny, nx, 0]);
  });
  const rim = []; for (const [x, y, nx, ny] of line.slice(0, -1)) { const q = [x - nx * e, y - ny * e], l = rim.at(-1); if (!l || hypot(q[0] - l[0], q[1] - l[1]) > 1e-5) rim.push(q); }
  if (hypot(rim[0][0] - rim.at(-1)[0], rim[0][1] - rim.at(-1)[1]) < 1e-5) rim.pop();
  const faces = ShapeUtils.triangulateShape(rim.map(([x, y]) => new Vector2(x, y)), []);
  for (const side of [1, -1]) { const first = b.count; for (const [x, y] of rim) b.add([x, y, side * depth / 2], [0, 0, side], x * side, y, [side, 0, 0]); for (const [i, j, k] of faces) side > 0 ? b.triangle(first + i, first + j, first + k) : b.triangle(first + i, first + k, first + j); }
  return b.done(options.skin);
}

/** A profile [radius, height] from the bottom to the top, turned around the y axis; its corners are rounded. */
export function turned(points, edge = EDGE, options = {}) {
  const b = builder(), { around = 48, round = 2, step = 0 } = options, line = [], add = (r, y, nr, ny) => line.push([max(r, 0), y, nr, ny, line.length ? line.at(-1)[4] + hypot(r - line.at(-1)[0], y - line.at(-1)[1]) : 0]);
  const dirs = points.slice(1).map((p, i) => { const a = points[i], l = hypot(p[0] - a[0], p[1] - a[1]); return [(p[0] - a[0]) / l, (p[1] - a[1]) / l, l]; });
  const cuts = points.map((p, i) => { // the rounding of every corner
    const u = dirs[i - 1], v = dirs[i], tip = p[0] < 1e-6;
    if (!u || !v) { const w = u ?? v; if (!tip || abs(w[1]) < 1e-3) return { t: 0 }; const r = min(edge, w[2] * .4 * abs(w[0]) / max(abs(w[1]), .01)); return { tip: true, r, t: r * abs(w[1]) / abs(w[0]) }; }
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), k = tan(abs(turn) / 2), r = min(edge, min(u[2], v[2]) / 2.02 / max(k, 1e-6)); return { turn, r, t: r * k };
  });
  points.forEach((p, i) => {
    const { turn, r, t, tip } = cuts[i], u = dirs[i - 1], v = dirs[i];
    if (tip) { const w = u ?? v, up = u ? 1 : -1, n = [w[1], -w[0]], y = p[1] - up * r / abs(w[0]), q0 = Math.atan2(n[1], n[0]), q1 = up * PI / 2; const m = max(1, round * 2); for (let k = 0; k <= m; k++) { const q = u ? q0 + (q1 - q0) * k / m : q1 + (q0 - q1) * k / m; add(r * cos(q), y + r * sin(q), cos(q), sin(q)); } }
    else if (turn === undefined) { const w = u ?? v; add(p[0], p[1], w[1], -w[0]); }
    else { const n1 = [u[1], -u[0]], s = Math.sign(turn) || 1, C = [p[0] - u[0] * t - n1[0] * r * s, p[1] - u[1] * t - n1[1] * r * s], k = max(1, ceil(abs(turn) / (PI / 2) * round * 2)); for (let j = 0; j <= k; j++) { const q = turn * j / k, x = n1[0] * cos(q) - n1[1] * sin(q), y = n1[0] * sin(q) + n1[1] * cos(q); add(C[0] + x * r * s, C[1] + y * r * s, x, y); } }
    if (v && step) { const begin = t, end = v[2] - cuts[i + 1].t, m = ceil((end - begin) / step); for (let j = 1; j < m; j++) { const s = begin + (end - begin) * j / m; add(p[0] + v[0] * s, p[1] + v[1] * s, v[1], -v[0]); } }
  });
  const wide = max(...points.map(([r]) => r)), last = line.at(-1)[4];
  b.grid(around + 1, line.length, (i, j) => {
    const [r, y, nr, ny, l] = line[j], q = i / around * PI * 2, c = sin(q), s = cos(q), lid = abs(ny) > .8; // a lid is covered flat, a side is wrapped
    b.add([c * r, y, s * r], unit([c * nr, ny, s * nr]), lid ? c * r + 5.1 : q * wide, lid ? s * r + (l > last / 2 ? 2.9 : 7.7) : l, lid ? unit([1 - c * nr * c * nr, -ny * c * nr, -s * nr * c * nr]) : [s, 0, -c]);
  });
  return b.done(options.skin);
}

// --- the shapes ---------------------------------------------------------------------------------------------------------------

export const bar = (w, h, d, edge = EDGE, options) => block(w, h, d, edge, options);
export function ball(r, { around = 48, skin = false } = {}) {
  const g = new SphereGeometry(r, around, around / 1.5 | 0), { uv, normal: n } = g.attributes; if (!skin) { g.deleteAttribute('uv'); return g; }
  const t = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const l = hypot(n.getX(i), n.getZ(i)); if (l > 1e-4) { t[i * 3] = n.getZ(i) / l; t[i * 3 + 2] = -n.getX(i) / l; } else t[i * 3] = 1; uv.setXY(i, uv.getX(i) * PI * 2 * r, uv.getY(i) * PI * r); }
  return g.setAttribute('tangent', new BufferAttribute(t, 3));
}
export const cylinder = (r, h, edge = EDGE, options) => turned([[0, -h / 2], [r, -h / 2], [r, h / 2], [0, h / 2]], edge, options);
/** Narrower at the top: a cone (top 0, its tip a little rounded) or a stump. */
export const cone = (r, h, top = 0, edge = EDGE, options) => turned(top > 0 ? [[0, -h / 2], [r, -h / 2], [top, h / 2], [0, h / 2]] : [[0, -h / 2], [r, -h / 2], [0, h / 2]], edge, options);

const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
/** A ring standing up, open towards z. */
export function ring(outer, inner, d, edge = EDGE, options = {}) {
  const m = (outer + inner) / 2, L = PI * 2 * m;
  return block(outer - inner, L, d, edge, options, { closed: true, breaks: steps(0, L, options.around ?? 56), path: (s) => { const q = s / m, x = cos(q), y = sin(q); return [x * m, y * m, x, y]; } });
}
/** An arch standing up: two straight legs and a round top. w: outer width, h: whole height, t: how thick. */
export function arch(w, h, t, d, edge = EDGE, options = {}) {
  if (options.round === 0) edge = 0;
  const m = (w - t) / 2, y0 = (h - w) / 2, leg = h - w / 2, L = 2 * leg + PI * m, q0 = L / 2 - leg, n = max(4, ceil((options.around ?? 56) / 2)), k = options.step ? max(1, ceil(leg / options.step)) : 1;
  return block(t, L, d, edge, options, { breaks: [...steps(-L / 2 + min(edge, t / 2.01, d / 2.01), -q0, k), ...steps(-q0, q0, n).slice(1), ...steps(q0, L / 2 - min(edge, t / 2.01, d / 2.01), k).slice(1)], path: (s) => { if (s < -q0) return [m, y0 + (s + q0), 1, 0]; if (s > q0) return [-m, y0 - (s - q0), -1, 0]; const q = (s + q0) / m, x = cos(q), y = sin(q); return [x * m, y0 + y * m, x, y]; } });
}
/** A piece of a ring. angle in radians, its middle points down and lies in the middle of its space. */
export function arc(outer, inner, d, angle = PI / 2, edge = EDGE, options = {}) {
  if (options.round === 0) edge = 0;
  const m = (outer + inner) / 2, L = m * angle, e = min(edge, (outer - inner) / 2.01, d / 2.01);
  return block(outer - inner, L, d, edge, options, { breaks: steps(-L / 2 + e, L / 2 - e, max(3, ceil((options.around ?? 56) * angle / PI / 2))), path: (s) => { const q = s / m - PI / 2, x = cos(q), y = sin(q); return [x * m, m + y * m, x, y]; } });
}
/** n steps going up towards -z. */
export function stairs(n, w, h, d, edge = EDGE * .6, options = {}) {
  const line = [[0, 0], [d, 0], [d, h]]; for (let i = n - 1; i > 0; i--) line.push([i * d / n, (i + 1) * h / n], [i * d / n, i * h / n]); line.push([0, h / n]);
  return cut(line, w, edge, options).rotateY(PI / 2).translate(0, -h / 2, d / 2);
}
