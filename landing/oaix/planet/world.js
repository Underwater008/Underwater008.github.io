// The plan of the little planet, and everything that stands on it. Used by the bake (and by ?raw to look at the bare plan), never by the page.
//
// The map: the pole is the middle of the town, (x, y) are steps of one unit along the ground, x to the right, y towards the one who
// looks at the first view. `face` is the direction on the map in which a front looks: 0 towards the viewer, 90 to the right.
import { Vector2 } from 'three';
import * as s from './shapes.js';
import { letterParts } from '../blocks/cast.js';
import signsOf from './signs.json' with { type: 'json' };

export const R = 12;
/** Two tones of plaster beside the paints of the kit: the ground, and what is built of it. */
export const plaster = { leaf: '#2f8a50', plaster: '#f0e8df', earth: '#ebe2d8' };
const { bar, turned, cylinder, cone, ball, pushed, ring, arch, tablet, arc, bow, plate, stairs, string, circle, curve, join, move, rx, ry, rz, on, scale } = s;
const rad = Math.PI / 180, { sin, cos, hypot, atan2, max, min, sqrt, PI } = Math;
const plus = (a, k, b) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];

/** A point of the map as a direction from the middle of the planet. */
export function direction(x, y) { const r = hypot(x, y), k = r > 1e-6 ? sin(r / R) / r : 1 / R; return [x * k, cos(r / R), y * k]; }
export const at = (theta, phi) => [theta * rad * R * sin(phi * rad), theta * rad * R * cos(phi * rad)]; // degrees from the pole, degrees to the right
/** Axes for something that stands at a point of the map: right, up, front. */
export function frame(x, y, face = atan2(x, y) / rad) {
  const r = hypot(x, y), a = r / R, u = r > 1e-6 ? x / r : 0, v = r > 1e-6 ? y / r : 1, t = (face - (r > 1e-6 ? atan2(x, y) / rad : 0)) * rad;
  const up = direction(x, y), south = [u * cos(a), -sin(a), v * cos(a)], east = [v, 0, -u];
  return { up, right: plus(east.map((k) => k * cos(t)), -sin(t), south), front: plus(south.map((k) => k * cos(t)), sin(t), east) };
}
const stand = (m, f, base) => s.map(m, (x, y, z, a, b, c) => [0, 1, 2].map((k) => f.up[k] * (R + base + y) + f.right[k] * x + f.front[k] * z).concat([0, 1, 2].map((k) => f.up[k] * b + f.right[k] * a + f.front[k] * c)));
/** Lies on the planet like cloth: x and z are lengths along the ground. */
const lay = (m, f) => s.map(m, (x, y, z, a, b, c) => {
  const d = hypot(x, z), g = d / R; if (d < 1e-6) return [...f.up.map((v) => v * (R + y)), ...[0, 1, 2].map((k) => f.up[k] * b + f.right[k] * a + f.front[k] * c)];
  const u = x / d, v = z / d, t = [0, 1, 2].map((k) => f.right[k] * u + f.front[k] * v), side = [0, 1, 2].map((k) => -f.right[k] * v + f.front[k] * u), dir = [0, 1, 2].map((k) => f.up[k] * cos(g) + t[k] * sin(g)), out = [0, 1, 2].map((k) => t[k] * cos(g) - f.up[k] * sin(g));
  const na = a * u + c * v, ns = -a * v + c * u; return [...dir.map((k) => k * (R + y)), ...[0, 1, 2].map((k) => out[k] * na + side[k] * ns + dir[k] * b)];
});

/** A soft closed line through points [[x, z], …]. */
export function blob(points, many = 72) {
  const n = points.length, out = [], per = Math.ceil(many / n);
  for (let k = 0; k < n; k++) { const [a, b, c, d] = [-1, 0, 1, 2].map((o) => points[(k + o + n) % n]); for (let j = 0; j < per; j++) { const t = j / per; out.push([0, 1].map((i) => .5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3))); } }
  return out;
}
/** An open soft line through points, for walls and ways. */
function line(points, step) {
  const out = [], n = points.length, p = (k) => points[max(0, min(n - 1, k))];
  for (let k = 0; k + 1 < n; k++) { const [a, b, c, d] = [p(k - 1), p(k), p(k + 1), p(k + 2)], many = max(1, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let j = 0; j < many; j++) { const t = j / many; out.push(b.map((_, i) => .5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3))); } }
  out.push(points.at(-1)); return out;
}
/** A flat body with a free outline [[x, z], …], its top at h, its edge rounded, its foot in the ground. holes: outlines too. */
function slab(outline, h, { e = .05, base = -.35, steps = 2, holes = [], long = 1 } = {}) {
  const m = s.empty(), put = (x, y, z, a, b, c) => { m.p.push(x, y, z); m.n.push(a, b, c); return m.p.length / 3 - 1; }, inner = [];
  [outline, ...holes].forEach((o, nr) => {
    let flat = o.map(([x, z, r]) => [x, -z, r]); const area = flat.reduce((sum, p, k) => { const q = flat[(k + 1) % flat.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0); if ((area > 0) === (nr > 0)) flat.reverse();
    const soft = s.rounded(flat, e * 1.7, steps, true), rows = [base, .004].map((low) => soft.map(([x, y, u, v]) => put(x, low, -y, u, 0, -v)));
    for (let k = 0; k <= steps; k++) { const a = k / steps * PI / 2, inset = e * (1 - cos(a)); rows.push(soft.map(([x, y, u, v]) => put(x - u * inset, h - e + e * sin(a), -(y - v * inset), u * cos(a), sin(a), -v * cos(a)))); }
    for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < soft.length; k++) { const l = (k + 1) % soft.length; m.i.push(rows[r][k], rows[r][l], rows[r + 1][l], rows[r][k], rows[r + 1][l], rows[r + 1][k]); }
    inner.push(rows.at(-1));
  });
  const all = inner.flat(); for (const t of s.fill(inner.map((o) => o.map((k) => new Vector2(m.p[k * 3], -m.p[k * 3 + 2]))))) m.i.push(...t.map((k) => all[k]));
  return s.refine(m, long, (...v) => v);
}
/** A wall along a line, w thick, height(t) along the way, with round ends. */
function fence(points, w, height, { e = .06, base = -.4, steps = 2 } = {}) {
  const way = line(points, .42), n = way.length, m = s.empty(), put = (x, y, z, a, b, c) => { m.p.push(x, y, z); m.n.push(a, b, c); return m.p.length / 3 - 1; }, loop = [];
  const side = way.map((_, k) => { const a = way[max(0, k - 1)], b = way[min(n - 1, k + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), h = (k) => height(k / (n - 1));
  for (let k = 0; k < n; k++) loop.push([way[k], side[k], h(k)]);
  const turn = (p, o, k) => { for (let j = 1; j < 8; j++) { const a = j / 8 * PI; loop.push([p, [o[0] * cos(a) - o[1] * sin(a), o[1] * cos(a) + o[0] * sin(a)], h(k)]); } };
  turn(way[n - 1], side[n - 1], n - 1); for (let k = n - 1; k >= 0; k--) loop.push([way[k], side[k].map((v) => -v), h(k)]); turn(way[0], side[0].map((v) => -v), 0);
  // which way round does the loop go, seen from above?
  const flat = loop.map(([p, o]) => [p[0] + o[0] * w / 2, p[1] + o[1] * w / 2]), area = flat.reduce((sum, p, k) => { const q = flat[(k + 1) % flat.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0); if (area > 0) loop.reverse();
  const rows = [base, .004].map((low) => loop.map(([p, o]) => put(p[0] + o[0] * w / 2, low, p[1] + o[1] * w / 2, o[0], 0, o[1])));
  for (let k = 0; k <= steps; k++) { const a = k / steps * PI / 2, r = w / 2 - e * (1 - cos(a)); rows.push(loop.map(([p, o, y]) => put(p[0] + o[0] * r, y - e + e * sin(a), p[1] + o[1] * r, o[0] * cos(a), sin(a), o[1] * cos(a)))); }
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < loop.length; k++) { const l = (k + 1) % loop.length; m.i.push(rows[r][k], rows[r][l], rows[r + 1][l], rows[r][k], rows[r + 1][l], rows[r + 1][k]); }
  const top = rows.at(-1); for (const t of s.fill([top.map((k) => new Vector2(m.p[k * 3], -m.p[k * 3 + 2]))])) m.i.push(...t.map((k) => top[k]));
  return m;
}
/** A soft hill with a clear edge: outline, height of the edge and of the middle. */
function mound(outline, rim, high, { e = .05, rows = 9 } = {}) {
  const base = slab(outline, rim, { e, long: 9 }), flat = outline, n = flat.length, cx = flat.reduce((a, p) => a + p[0], 0) / n, cz = flat.reduce((a, p) => a + p[1], 0) / n, m = s.empty();
  const keep = []; for (let k = 0; k < base.i.length; k += 3) { const t = base.i.slice(k, k + 3); if (!t.every((v) => base.n[v * 3 + 1] > .999)) keep.push(...t); } // the flat top goes, the hill comes instead
  const area = flat.reduce((sum, p, k) => { const q = flat[(k + 1) % n]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0), o = area > 0 ? flat.slice().reverse() : flat;
  const soft = s.rounded(o.map(([x, z]) => [x, -z]), .05, 2, true).map(([x, y, u, v]) => [x - u * e, -(y - v * e)]), N = soft.length, p = (r, k) => { const t = r / rows, [x, z] = soft[(k + N) % N], w = 1 - t; return [cx + (x - cx) * w, rim + (high - rim) * sin(min(1, t * 1.02) * PI / 2) ** 1.25, cz + (z - cz) * w]; };
  for (let r = 0; r <= rows; r++) for (let k = 0; k < N; k++) {
    const a = p(r, k + 1), b = p(r, k - 1), c = p(min(rows, r + 1), k), d = p(max(0, r - 1), k), u = a.map((v, i) => v - b[i]), v = c.map((q, i) => q - d[i]), nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], up = nn[1] < 0 ? -1 : 1, l = hypot(...nn);
    const q = p(r, k); m.p.push(...q); m.n.push(...(r === rows || l < 1e-9 ? [0, 1, 0] : r === 0 ? [0, 1, 0] : nn.map((w) => w * up / l)));
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < N; k++) { const l = (k + 1) % N, a = r * N + k, b = r * N + l, c = (r + 1) * N + l, d = (r + 1) * N + k; m.i.push(a, b, c, a, c, d); }
  return join({ p: base.p, n: base.n, i: keep }, m);
}

// ---------------------------------------------------------------------------------------------------------------------------------

export function plan() {
  const things = [], places = {}; let seed = 7;
  const random = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

  /** Something that pops up by itself. Returns add(shape, paint, options); shapes stand in the thing's own axes. */
  function thing(id, x, y, { face, base = 0, place = null, soft = false } = {}) {
    const f = frame(x, y, face), it = { id, x, y, base, place, soft, frame: f, parts: [], moving: [] }; things.push(it);
    const add = (mesh, paint, how = {}) => { it.parts.push({ mesh: soft ? lay(mesh, f) : stand(mesh, f, base), paint, ...how }); return add; };
    /** A piece that moves by itself around a point of the thing. ghost: it goes away from here, so it darkens nothing. */
    add.moving = (name, px, py, pz, ghost = false) => { it.moving.push({ name, ghost, pivot: plus(plus(plus([0, 0, 0], R + base + py, f.up), px, f.right), pz, f.front) }); return { bone: it.moving.length }; };
    return add;
  }
  /** Around the place at (x, y), a to the right and b to the front of it: the point on the map. */
  const beside = (x, y, face, a, b) => { const f = frame(x, y, face), v = plus(plus(f.up, a / R, f.right), b / R, f.front), l = hypot(...v), t = Math.acos(v[1] / l) * R, r = hypot(v[0], v[2]) || 1; return [v[0] / r * t, v[2] / r * t]; };
  const place = (id, x, y, { face, to = [0, 2.6], here, height, size, base = 0, letter }) => { const f = frame(x, y, face), at = here ?? beside(x, y, face, ...to); places[id] = { x, y, dir: f.up, stand: direction(...at), right: f.right, front: f.front, height, size, base, letter }; };

  /** A bone block with the title of a work, leaning back a little so that it can be read from above. */
  function sign(id, [x, y], face, lines, base = 0) {
    const size = .3, step = .34, w = max(...lines.map((t) => signsOf[t].width)) * size + .34, h = lines.length * step + .26, lean = -13, add = thing('sign', x, y, { face, base, place: id }), up = (m) => move(rx(m, lean), 0, 0, 0);
    add(up(move(bar(w, h + .3, .26, .05), 0, h / 2 - .15, 0)), 'white');
    lines.forEach((text, k) => {
      const { width, contours } = signsOf[text], area = (c) => c.reduce((sum, p, i) => { const q = c[(i + 1) % c.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0), way = Math.sign(area(contours.reduce((a, c) => (Math.abs(area(c)) > Math.abs(area(a)) ? c : a)))), inside = ([px, py], c) => { let is = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if ((c[i][1] > py) !== (c[j][1] > py) && px < (c[j][0] - c[i][0]) * (py - c[i][1]) / (c[j][1] - c[i][1]) + c[i][0]) is = !is; return is; };
      const outer = contours.filter((c) => Math.sign(area(c)) === way), holes = contours.filter((c) => Math.sign(area(c)) !== way), x0 = -w / 2 + .17, y0 = h - .13 - (k + 1) * step + (step - .681 * size) / 2 + .01, m = s.empty();
      for (const c of outer) { const list = [c, ...holes.filter((q) => inside(q[0], c))], o = m.p.length / 3; for (const [a, b] of list.flat()) { m.p.push(x0 + a * size, y0 + b * size, .136); m.n.push(0, 0, 1); } for (const t of s.fill(list.map((q) => q.map(([a, b]) => new Vector2(a, b))))) m.i.push(...t.map((v) => v + o)); }
      add(up(m), 'black', { print: 1, walk: 'nothing' });
    });
  }

  // --- the ground: terraces, hill, ponds, walls ---------------------------------------------------------------------------------
  const terrace = (id, x, y, points, h, paint = 'plaster', how = {}) => thing(id, x, y, { face: 0, soft: true })(slab(blob(points), h, how), paint, { walk: 'floor', top: .95 });
  const disc = (id, x, y, r, h, paint = 'plaster') => thing(id, x, y, { face: 0, soft: true })(slab(circle(r), h), paint, { walk: 'floor', top: .95 });
  function pond(id, x, y, outline, { curb = .24, h = .13 } = {}) {
    const add = thing(id, x, y, { face: 0, soft: true }), grown = s.rounded(outline.map(([a, b]) => [a, -b]), .05, 2, true), sign = grown.reduce((sum, p, k) => { const q = grown[(k + 1) % grown.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    if (curb) add(slab(grown.map(([a, b, u, v]) => [a + u * curb * sign, -(b + v * curb * sign)]), h, { holes: [outline] }), 'plaster', { walk: 'curb' });
    add(slab(outline, .035, { e: .005, steps: 1, long: .9 }), 'black', { water: 1, walk: 'water', top: .95 });
  }

  const box = (w, d, r = .3) => [[-w / 2, -d / 2, r], [w / 2, -d / 2, r], [w / 2, d / 2, r], [-w / 2, d / 2, r]];
  // the word stands on a long low stage across the pole; the way goes through its gate
  const GATE = -.85, stage = (id, x0, x1) => thing(id, (x0 + x1) / 2, 0, { face: 0, soft: true })(slab(box(x1 - x0, 2.5), .2, { e: .06 }), 'plaster', { walk: 'floor', top: .95 });
  stage('stage', -6.45, GATE - .54); stage('stage2', GATE + .54, 6.35);

  terrace('sea-floor', -4.6, 6.9, [[-2.6, .3], [-2, -1.7], [.2, -2.5], [2.6, -1.8], [3.25, .2], [2.45, 2.1], [.3, 2.65], [-1.8, 2.1]], .2);
  terrace('back-left', -9.4, .2, [[-2, .4], [-1.5, -1.8], [.4, -2.1], [1.7, -.9], [1.6, 1], [.2, 1.8], [-1.5, 1.7]], .75);
  terrace('rose-floor', -7.7, -5.3, [[-2.3, 0], [-1.6, -1.8], [.4, -2.3], [2.2, -1.2], [2.3, .9], [.9, 2.3], [-1.3, 1.9]], .2);
  disc('tower-1', 5.2, 5.4, 1.6, .2); disc('tower-2', 5.2, 5.4, 1.3, .4);
  disc('home-floor', .3, 9.1, 1.62, .1); disc('home-floor-2', .3, 9.1, 1.1, .2, 'blue'); // here one lands: the same round picture as on the button that leads into the walk
  disc('garden-floor', -4.05, 12.45, 1.6, .26, 'leaf'); disc('garden-floor-2', -4.5, 12.2, 1.02, .56, 'green');

  pond('lake-left', -9.6, 6.6, blob([[-2.4, -.4], [-1.4, -2.3], [.9, -2.4], [2.1, -.9], [1.6, 1.1], [.5, 2.5], [-1.4, 2]], 60), { curb: .2 });
  pond('lake-right', ...at(62, 50), blob([[-2.7, .2], [-1.6, -1.8], [1, -2.1], [2.9, -.5], [2.2, 1.8], [-.7, 2.2]], 60));
  pond('moat', 2.18, 5.7, circle(1.85).map(([x, y]) => { const a = atan2(-y, x) / rad, ease = (from, to) => { const t = min(1, max(0, (a - from) / (to - from))); return t * t * (3 - 2 * t); }, k = 1 - .2 * ease(-12, 8) * (1 - ease(60, 100)); return [x * k, y * k]; }), { curb: 0 }); // it ends under the foot of Stellarune, so that nothing of it peeps out behind
  disc('well-1', 2.18, 5.7, 1.56, .2); disc('well-2', 2.18, 5.7, 1.34, .4);
  pond('pond-dream', 4.2, -7.6, circle(2.45));
  pond('pond-back', ...at(72, -128), blob([[-1.9, 0], [-.8, -1.4], [1.2, -1.2], [2, .3], [.7, 1.5], [-1, 1.3]], 48));

  const hill = [-13.4, 9.8];
  thing('hill', ...hill, { face: 0, soft: true })(mound(blob([[-4.4, .6], [-3.9, -3.2], [-.9, -5], [1.8, -4.2], [3.5, -1], [4.4, 2.2], [3.4, 5.2], [-1.7, 5]], 72), .16, 1.15), 'green', { walk: 'floor', top: .74 });
  thing('hill-2', ...at(60, 112), { face: 0, soft: true })(mound(blob([[-3, 0], [-1.7, -2.4], [1, -2.7], [3, -.6], [2.2, 2], [-.6, 2.7]], 56), .16, .75), 'green', { walk: 'floor', top: .74 });

  const wall = (id, points, w, h, paint = 'plaster') => { const [cx, cy] = points[points.length >> 1]; thing(id, cx, cy, { face: 0, soft: true })(fence(points.map(([x, y]) => [x - cx, y - cy]), w, h), paint); const way = line(points, .9); things.at(-1).way = way.map((p, k) => ({ dir: direction(...p).map((v) => Math.round(v * 1e4) / 1e4), h: Math.round(h(k / (way.length - 1)) * 100) / 100 })); };
  wall('wall-hill', [[-9.2, 16.4], [-8.5, 14.6], [-8.6, 13], [-8.5, 11.9], [-7.4, 11.2], [-5.7, 11.35]], .44, (t) => .5 + .5 * sin(min(1, t * 1.15) * PI) ** 1.4);

  // --- landmarks: the four letters, taken from ../blocks, in one row: OAiX from the front, XiAO from behind ---------------------------
  function letter(name, x, { base = .2, y: up = 0, moving = {}, ...how }) {
    const add = thing(name, x, 0, { face: 0, base, place: name }), bones = {};
    for (const part of letterParts(name, { around: 56, round: 2 })) {
      const g = part.geometry.applyMatrix4(part.matrix), m = { p: [...g.attributes.position.array], n: [...g.attributes.normal.array], i: [...g.index.array] }; const own = moving[part.id]; if (own) bones[own[0]] ??= add.moving(own[0], ...own.slice(1));
      add(move(m, 0, up, 0), part.paint, own ? bones[own[0]] : {});
    }
    place(name, x, 0, { face: 0, base, letter: { scale: 1, y: base + up }, ...how }); return add;
  }
  letter('O', -4.5, { y: -.05, to: [0, 2.4], height: 3, size: 1.55 });
  { const add = thing('steps', -4.5, 0, { face: 0, base: .2 }); for (const k of [0, 180]) add(ry(on(move(stairs(3, 1.14, .8, .78), 0, 0, .39 + .4), -.1), k), 'white', { walk: 'stairs' }); add(on(bar(1.02, .2, .86, .02), .66), 'white', { walk: 'floor' }); }
  { const add = letter('A', GATE, { y: .14, to: [0, 2.2], height: 3.2, size: 1.3 }); for (const k of [-1, 1]) add(on(move(bar(.84, .24, .96, .045), k * .89, 0, 0), -.1), 'blue'); }
  letter('i', 1.75, { to: [0, 1.9], height: 3, size: .5, moving: { dot: ['dot', 0, 2.73, 0] } });
  { const y = .36, add = letter('X', 4.4, { y, to: [0, 2.2], height: 3.3, size: 1.5, moving: { bone: ['mill', 0, 1.5 + y, 0, true], stroke: ['mill', 0, 1.5 + y, 0, true] } }); add(on(move(turned([[0, 0], [.42, 0], [.22, 1.5 + y + .26], [0, 1.5 + y + .26]], .06), 0, 0, -.8), -.08), 'bone'); add(move(rx(cylinder(.15, 1.3, .04), 90), 0, 1.5 + y, -.1), 'black'); }

  // --- the seven places -----------------------------------------------------------------------------------------------------------
  { // Uncredited: a theatre whose play is the sea
    const x = -4.6, y = 6.6, face = -16, base = .2, add = thing('uncredited', x, y, { face, base, place: 'uncredited' });
    add(even(move(ry(bow(2.05, 1.73, 1.71, 206, .06), 180), 0, -.26, 0)), 'white');
    add(even(move(ry(bow(1.74, 1.36, 1.08, 204, .04), 180), 0, -.22, 0)), 'blue'); add(even(move(ry(bow(1.38, 1.02, .7, 204, .04), 180), 0, -.2, 0)), 'blue'); add(on(cylinder(1.04, .36, .04), -.2), 'blue');
    [[-.5, .3, .46], [.5, .34, .46], [0, -.16, .6]].forEach(([wx, wz, r], k) => { const own = add.moving(`wave${k}`, wx, .16, wz), rainbow = (a, b, paint) => add(move(rz(arc(r * a, r * b, .22, 180, .03), 180), wx, .15 + r * (a + b) / 2, wz), paint, own); rainbow(1, .7, 'blue'); rainbow(.67, .37, 'white'); add(move(tabletop(r * .34, .22), wx, .15, wz), 'blue', own); });
    add(on(move(stairs(8, .98, 1.6, 2), 2.35, 0, -.075), -.2), 'black', { walk: 'stairs' }); add(on(move(bar(.96, .5, 1.96, .02), 2.35, 0, -.075), -.63), 'black');
    place('uncredited', x, y, { face, to: [-.35, 2], height: 1.8, size: 2.3, base }); sign('uncredited', beside(x, y, face, 1.45, 2.1), -4, ['Uncredited'], base);
  }
  { // Stellarune: an observatory; the roof is a piece of night, and the moon rolls around it
    const x = 5.2, y = 5.4, face = 17, base = .4, add = thing('stellarune', x, y, { face, base, place: 'stellarune' });
    add(even(on(cylinder(.84, 1.83, .05), -.11)), 'yellow'); add(even(on(move(cylinder(.84, 1.46, .05), -.3, 0, -.24), -.12)), 'white');
    add(on(cylinder(1.1, .44, .06), 1.7), 'black'); for (const [a, h, r] of [[-62, .3, .05], [-40, .16, .035], [-19, .33, .04], [4, .2, .06], [27, .32, .035], [44, .13, .045], [71, .27, .05], [100, .2, .04], [150, .3, .05], [200, .18, .04], [245, .3, .05], [275, .14, .04]]) add(ry(move(rx(cylinder(r, .06, .012), 90), 0, 1.69 + h, 1.085), a), 'white', { walk: 'nothing', glow: 1 });
    add(move(ball(.5, 48), -.42, 2.63, .2), 'white', add.moving('moon', 0, 2.63, 0, true));
    add(move(tablet(.66, 1.12, .3, .05), .1, .55, .74), 'black'); add(move(bar(.95, .27, .42, .04), .1, -.005, .98), 'white', { walk: 'floor' });
    add(move(bar(.62, .26, .2, .04), .14, 1.4, .78), 'red', { glow: 1 });
    place('stellarune', x, y, { face, to: [1.3, 2.05], height: 3.1, size: 1.15, base }); sign('stellarune', beside(x, y, face, -.15, 2), 16, ['Stellarune']);
  }
  { // JUNK Consortium: five houses, none like the other, on one round street, with bridges from roof to roof
    const x = -3.9, y = -8.2, face = -164, base = 0, r = 1.8, h = .3, add = thing('junk', x, y, { face, base, place: 'junk' }), round = (m, a, up = h) => move(ry(on(m, 0), a), sin(a * rad) * r, up, cos(a * rad) * r);
    add(on(rx(pushed([circle(2.3), circle(1.28).reverse()], h + .3, .05), -90), -.3), 'plaster', { walk: 'floor' });
    add(round(bar(1, .98, .9), 196), 'red'); add(round(plate([[-.7, 0], [.7, 0], [0, .5]], 1.06, .05), 196, h + .97), 'white');
    add(round(cylinder(.52, .74), 268), 'white'); add(round(ball(.52, undefined, 0, 90), 268, h + .73), 'green');
    add(round(cylinder(.46, 1.1), 124), 'blue'); add(round(cone(.64, .66, 0, .05), 124, h + 1.08), 'black');
    add(round(tablet(.94, 1.12, .8), 58), 'purple');
    add(round(rz(plate([[-.7, 0], [.7, 0], [0, .56]], .86, .05), 180), 322), 'yellow'); add(round(bar(.86, .62, .74), 322, h + .55), 'white');
    add(ry(on(move(stairs(2, 1.14, .44, .6), 0, 0, 2.27 + .3), -.34), 9), 'white', { walk: 'stairs' }); add(ry(on(move(bar(1.14, .24, .42, .03), 0, 0, 1.28 - .19), -.08), 9), 'white', { walk: 'floor' });
    const bridge = (a, b, up, paint) => { const p = [sin(a * rad) * r, cos(a * rad) * r], q = [sin(b * rad) * r, cos(b * rad) * r], l = hypot(q[0] - p[0], q[1] - p[1]); add(move(ry(bar(.3, .08, l - .5, .025), atan2(q[0] - p[0], q[1] - p[1]) / rad), (p[0] + q[0]) / 2, up, (p[1] + q[1]) / 2), paint); };
    bridge(58, 124, h + .84, 'red'); bridge(124, 196, h + .7, 'black'); bridge(268, 322, h + .52, 'blue');
    for (const [a, w, t, up, paint] of [[196, .26, .5, 0, 'black'], [124, .2, .46, 0, 'white'], [58, .28, .52, 0, 'black'], [268, .22, .42, 0, 'black']]) add(move(ry(on(move(tablet(w, t, .1, .02), 0, 0, a === 124 ? .45 : a === 268 ? .5 : a === 58 ? .4 : .45), 0), a), sin(a * rad) * r, h + up, cos(a * rad) * r), paint);
    add(move(ry(rx(cylinder(.12, .1, .02), 90), 322), sin(322 * rad) * (r + .37), h + .86, cos(322 * rad) * (r + .37)), 'yellow', { glow: 1 });
    place('junk', x, y, { face, to: [0, 3.2], height: 2, size: 2.4, base }); sign('junk', beside(x, y, face, -1.5, 2.85), -172, ['JUNK', 'Consortium']);
  }
  { // Masterworks of Horror: a crooked house whose door is a mouth
    const x = -8.8, y = 5.6, face = -28, base = 0, add = thing('masterworks', x, y, { face, base, place: 'masterworks' });
    for (const [a, b, l] of [[-.8, .5, 7], [.8, .5, -7], [-.8, -.5, 7], [.8, -.5, -7]]) add(move(rz(cylinder(.085, 1.3, .02), l), a, .5, b), 'white');
    add(move(rz(bar(2.25, .26, 1.75, .05), 4), 0, 1.15, 0), 'blue');
    add(move(rz(bar(1.55, 1.35, 1.3, .05), 4), -.05, 1.94, -.05), 'yellow');
    add(move(rz(plate([[-1.2, 0], [1.2, 0], [.16, 1.05]], 1.72, .09), -5), -.07, 2.6, -.05), 'red');
    add(move(ring(.56, .42, .16, .04), -.06, 1.84, .62), 'white'); add(move(rx(cylinder(.44, .1, .02), 90), -.06, 1.84, .6), 'black');
    add(move(tongue(), -.06, 0, 0), 'red');
    add(move(rz(bar(.2, .2, .1, .03), 12), -.52, 2.4, .62), 'white', { glow: 1 }); add(move(rz(bar(.26, .26, .1, .03), -8), .42, 2.42, .62), 'white', { glow: 1 });
    place('masterworks', x, y, { face, here: [-8.4, 10], height: 3.7, size: 1.5, base }); sign('masterworks', [-7.42, 8.95], -14, ['Masterworks', 'of Horror']);
  }
  { // Fu: a well, and a wish that keeps rising
    const x = 2.18, y = 5.7, face = 9, base = .4, add = thing('fu', x, y, { face, base, place: 'fu' });
    add(even(on(rx(ring(1.18, .88, 1.13, .06), -90), -.15)), 'white'); add(on(cylinder(.92, .66, .02), -.02), 'black', { water: 1 });
    const curl = Array.from({ length: 58 }, (_, k) => { const t = k / 57, a = t * PI * 2 * 2.6; const r = .48 * (1 - t) ** .8 + .1; return [cos(a) * r, .7 + 1.9 * t, sin(a) * r]; });
    add(string(curl, (t) => .16 - .07 * t, 12), 'white', add.moving('curl', 0, .7, 0));
    add(move(ry(bow(1.55, 1.2, .59, 32, .05), -26), 0, -.17, 0), 'yellow', { walk: 'floor' });
    place('fu', x, y, { face, to: [0, 3], height: 2.7, size: 1.4, base }); sign('fu', beside(x, y, face, -.45, 2), 4, ['Fu']);
  }
  { // Eternal Love: arches that open one inside the other
    const x = -7.7, y = -5.4, face = -134, base = .2, add = thing('erose', x, y, { face, base, place: 'erose' });
    add(on(arch(3.2, 3.1, .5, .7, .06), .24), 'white'); add(on(ry(arch(2.14, 2.89, .46, .66, .06), 24), -.16), 'red', add.moving('petal1', 0, 0, 0)); add(on(ry(arch(1.18, 2.31, .3, .5, .05), 52), -.14), 'white', add.moving('petal2', 0, 0, 0));
    for (const k of [-1, 1]) add(on(move(bar(.66, .46, .86, .05), k * 1.35, 0, 0), -.19), 'blue');
    place('erose', x, y, { face, to: [.2, 2.75], height: 3.4, size: 1.8, base }); sign('erose', beside(x, y, face, -1.5, 2.9), -128, ['Eternal Love']); // on the left: the page keeps its small picture at the lower right
  }
  { // Unattainable Dream: a pier that ends before it reaches the light
    const x = 4.2, y = -7.6, face = 156, base = 0, add = thing('udream', x, y, { face, base, place: 'udream' });
    add(move(bar(1.08, .12, 2.9, .035), 0, .28, 1.55), 'bone', { walk: 'floor' }); add(on(move(stairs(3, 1.08, .56, .75), 0, 0, 2.86 + .375), -.42), 'white', { walk: 'stairs' }); for (const z of [.4, 1.4, 2.2]) for (const k of [-1, 1]) add(on(move(cylinder(.07, .86, .02), k * .44, 0, z), -.4), 'black');
    const isle = add.moving('isle', 0, 0, -1.05); add(on(move(cylinder(.46, .3, .05), 0, 0, -1.05), -.1), 'bone', isle); add(on(move(cylinder(.055, 1.3, .02), 0, 0, -1.05), .15), 'black', isle); add(move(ball(.3), 0, 1.66, -1.05), 'yellow', { ...isle, glow: 1 });
    place('udream', x, y, { face, to: [0, 1.9], height: 2.2, size: 2.6, base }); sign('udream', beside(x, y, face, -2.1, 2.85), 163, ['Unattainable', 'Dream']);
  }

  // --- trees and small things -----------------------------------------------------------------------------------------------------
  let trees = 0;
  function pine(x, y, h, { base = 0, tiers = 3, w = .36, paint = trees % 3 === 1 ? 'leaf' : 'pine', lean = random(-1, 1), foot = .16 } = {}) {
    const add = thing(`pine${++trees}`, x, y, { base, face: random(0, 360) }), r = h * w, start = h * foot, body = h - start, around = hypot(x, y) > 20 ? 12 : max(16, min(22, Math.round(r * 22))), profile = [[.05, start + .07]];
    for (let k = 0; k < tiers; k++) { // each skirt hangs over the one below
      const t = k / tiers, y0 = start + body * t * .93, y1 = k === tiers - 1 ? h : start + body * ((k + 1) / tiers) * .93 + .05, r0 = r * (1 - t * .66) * random(.95, 1.05), r1 = k === tiers - 1 ? .025 : r * (1 - (k + 1) / tiers * .66) * .52;
      profile.push([r0, y0, .055], [r0 * .56 + r1 * .4, y0 + (y1 - y0) * .5, .001], [r1, y1, k === tiers - 1 ? .02 : .012]);
    }
    profile.push([0, h + .012]);
    const bend = (m) => s.map(m, (a, b, c, ...n) => [a + lean * .035 * b * b / h, b, c, ...n]);
    add(bend(turned([[.075 + h * .012, -.1], [.06 + h * .012, start + .1]], .01, 10)), 'wood'); add(bend(turned(profile, .05, around, 1)), paint);
  }
  const shrub = (x, y, list, { base = 0, paint = 'pine' } = {}) => { const add = thing('shrub', x, y, { base }); for (const [a, b, r, k = .86] of list) add(move(scale(ball(r), 1, k, 1), a, r * k * .72, b), paint); };
  const cane = (x, y, list, { base = 0, paint = 'purple' } = {}) => { const add = thing('cane', x, y, { base }); for (const [a, b, r, h] of list) add(on(move(cylinder(r, h, .05), a, 0, b), -.05), paint); };
  const mushroom = (x, y, list, { base = 0 } = {}) => { const add = thing('mushroom', x, y, { base }); for (const [a, b, r, h, paint = 'white'] of list) { add(on(move(turned([[r * .34, 0], [r * .24, h * .8]], .01, 10), a, 0, b), -.05), 'white'); add(move(turned([[0, 0], [r * .8, -.02, .03], [r, .1 * r, .05], [r * .86, r * .55], [r * .5, r * .84], [0, r * .95]], .04, s.sides(r) + 2), a, h * .72, b), paint); } };
  const drum = (x, y, r, h, paint, base = 0) => thing('drum', x, y, { base })(on(cylinder(r, h, .05), -.05), paint);

  const H = (dx, dy) => max(.2, 1.1 * sin(max(0, 1 - hypot(dx / 4, dy / 5)) * PI / 2) ** 1.2); // about the height of the hill
  pine(-10.1, -.3, 2.6, { base: .75, tiers: 3 }); pine(-9, .7, 1.9, { base: .75, tiers: 3 }); pine(-8.7, -.9, 3, { base: .75, tiers: 4, w: .3 }); pine(-10.6, 1, 1.5, { base: .75, tiers: 2, w: .42 });
  pine(-7.6, -2, 3.1, { tiers: 4, w: .31 }); pine(-8.6, -2.6, 2.4); pine(-7, -2.7, 2.6, { tiers: 3, w: .4 });
  for (const [dx, dy, h, tiers, w] of [[-.6, -3.6, 3, 4, .3], [.9, -2.9, 2.3, 3], [-2.2, -2, 3.5, 4, .32], [-.6, -1.1, 2.6, 3, .4], [1.4, -.4, 1.8, 3], [-2.8, .6, 2.7, 3], [-1, 1, 3.3, 4, .33], [.8, 2.3, 2.2, 3, .38], [-1.6, 3, 2.8, 3], [2.6, 3.4, 2.5, 3]]) pine(hill[0] + dx, hill[1] + dy, h, { base: H(dx, dy) - .06, tiers, w });
  pine(8.9, -1.4, 2.7, { tiers: 4, w: .3 }); pine(8, -.5, 1.9); pine(9.9, -.3, 2.2); pine(7.9, -2.4, 1.6, { tiers: 2, w: .42 });
  cane(8.6, 3.9, [[0, 0, .2, 1.5], [-.38, .06, .19, .85], [.38, .04, .19, .95]]); cane(-10.9, 8.2, [[0, 0, .2, 1.1], [.36, .1, .18, .6]]);
  drum(.45, 3, .26, .56, 'red'); drum(-1.7, 11.2, .36, .42, 'purple'); drum(-1.15, 11.75, .22, .3, 'yellow');
  shrub(-2.2, 3.1, [[0, 0, .34], [.38, .1, .24]]); shrub(8.7, 6.9, [[0, 0, .4], [-.42, .12, .27]]);
  shrub(-4.65, 12.05, [[0, 0, .66]], { base: .56 }); shrub(-3.25, 12.0, [[0, 0, .42]], { base: .26, paint: 'leaf' }); shrub(-3.5, 13.05, [[0, 0, .5]], { base: .26 }); // what stands so far in front is seen from above: round things look good from there
  mushroom(-10.6, 12.6, [[0, 0, .26, .5], [.4, .12, .18, .34]], { base: .3 });
  { const [lx, ly] = at(62, 50); disc('island-1', lx - 1.1, ly - .5, .95, .5, 'yellow'); pine(lx - 1.1, ly - .5, 2.6, { base: .5, tiers: 4, w: .3 }); disc('island-2', lx + 1.1, ly + .5, 1.1, .34); pine(lx + 1.2, ly + .3, 3.1, { base: .34, tiers: 3, w: .38 }); cane(lx + .5, ly - 1.2, [[0, 0, .34, .7]], { paint: 'purple' }); }
  for (const [dt, dp, h, tiers, w] of [[-9, 24, 3.1, 4, .31], [4, 24, 2.2, 3], [14, 11, 2.8, 3, .4]]) pine(...at(64 + dt, 50 + dp), h, { tiers, w });
  for (const [dt, dp, h, tiers] of [[-6, -5, 2.5, 3], [2, 5, 3.1, 4], [7, -4, 2, 3], [-3, 8, 1.7, 3]]) pine(...at(60 + dt, 112 + dp), h, { base: .5, tiers });
  for (const [t, p, h, tiers, w] of [[68, -146, 2.7, 3], [75, -141, 3.2, 4, .3], [80, -149, 2.1, 3], [66, -106, 2.4, 3], [84, -120, 2.9, 4]]) pine(...at(t, p), h, { tiers, w });
  for (const [t, p, h, tiers] of [[102, 20, 2.6, 3], [108, 27, 3.2, 4], [112, 14, 1.9, 3], [118, 100, 2.8, 3], [124, 112, 2.2, 3], [116, -40, 2.7, 3], [128, -140, 3, 4], [134, -128, 2, 3], [150, 40, 2.6, 3]]) pine(...at(t, p), h, { tiers });

  { // far away on the other side stands a small planet, and somebody small walks on it
    const [x, y] = at(160, 6), add = thing('little', x, y, { face: 186 }), r = 1.05, h = 1.3, stick = (m, a, b, paint) => add(move(ry(rx(move(on(m), 0, r - .03, 0), a), b), 0, h, 0), paint);
    add(on(cylinder(1.5, .16, .05), -.04), 'plaster', { walk: 'solid' }); add(on(cylinder(.3, .5, .04), 0), 'black'); add(even(move(ball(r), 0, h, 0), .3), 'white');
    stick(ring(.2, .11, .12, .02), 18, -62, 'blue'); stick(arch(.34, .38, .1, .12, .02), 12, -10, 'red'); stick(cylinder(.07, .34, .02), 17, 48, 'purple'); stick(rz(bar(.09, .44, .08, .02), 40), 27, 70, 'green'); stick(rz(bar(.09, .44, .07, .02), -40), 27, 70, 'bone');
    for (const [a, b, k] of [[42, -100, .34], [58, -84, .26], [50, 130, .3], [66, 150, .38], [75, 20, .28]]) stick(cone(k * .36, k, 0, .02, 12), a, b, 'pine');
    stick(cylinder(.045, .1, .015), 40, 0, 'orange'); add(move(ry(rx(move(ball(.055), 0, r + .13, 0), 40), 0), 0, h, 0), 'white');
  }

  // --- ways: round stones, and slabs where a way begins ---------------------------------------------------------------------------
  const free = (p) => Object.entries(places).every(([, q]) => hypot(p[0] - q.x, p[1] - q.y) > q.size + .25);
  const way = (points, gap = .98) => { let left = 0; const l = line(points, .05); for (let k = 1; k < l.length; k++) { const a = direction(...l[k - 1]), b = direction(...l[k]); left -= R * hypot(...a.map((v, i) => v - b[i])); if (left < 0) { left += gap; if (free(l[k])) thing('stone', l[k][0] + random(-.07, .07), l[k][1] + random(-.07, .07), { face: 0, soft: true })(slab(circle(random(.3, .42), 20), random(.055, .085), { e: .03, base: -.1 }), 'white', { walk: 'floor' }); } } };
  way([[.05, 7.05], [-.25, 5.8], [-.7, 4.6], [GATE, 3.4], [GATE, 1.6]]);
  way([[-1.75, 9.6], [-3.1, 10.05], [-4.8, 10.2], [-6.6, 9.9], [-8.6, 10]]);
  way([[2.35, 8.6], [3.9, 8.35], [5.4, 8.1], [6.9, 7.4]]);
  way([[.35, 11.2], [.6, 12.9], [.35, 14.6], [.6, 16.2]], 1.06);
  way([[GATE, -1.8], [GATE, -3.4], [-.3, -5], [.4, -6.8], [.4, -9]]);
  way([[-11.6, 3], [-11.8, -.6], [-10.8, -3.6]]); way([[-5.6, -12], [-3.4, -12.35], [-1.2, -12], [.8, -11.3], [2.6, -11.05]]); way([[6.6, -7.4], [8.6, -5.4], [10.6, -2], [10.8, 1]]);

  way([[.8, 17.2], [1.4, 20], [.8, 24], [1.6, 28], [2.6, 31]], 1.7);

  { const f = frame(.3, 9.1, 0); places.home = { x: .3, y: 9.1, dir: f.up, stand: f.up, right: f.right, front: f.front, height: 0, size: 0, base: 0 }; }

  // how wide and tall everything is; and rough cylinders of whatever a camera must not fly through
  const obstacles = [];
  for (const it of things) {
    const { up } = it.frame; it.size = 0; it.tall = 0;
    for (const { mesh: { p: P } } of it.parts) for (let k = 0; k < P.length; k += 3) { const h = P[k] * up[0] + P[k + 1] * up[1] + P[k + 2] * up[2], l = hypot(P[k], P[k + 1], P[k + 2]); it.tall = max(it.tall, l - R); if (h > 0) it.size = max(it.size, sqrt(max(0, l * l - h * h))); }
    if (!it.soft && it.tall > .8) obstacles.push({ dir: up.map((v) => Math.round(v * 1e4) / 1e4), radius: Math.round(it.size * 100) / 100, height: Math.round((it.tall - it.base) * 100) / 100, base: it.base });
    if (it.way) for (const p of it.way) obstacles.push({ dir: p.dir, radius: .35, height: p.h, base: 0 });
  }
  return { R, things, places, obstacles };
}
/** The same shape with an even net of vertices, for walls on which the light changes slowly. */
const even = (m, long = .5) => s.refine(m, long, (...v) => v);
/** The tongue of the crooked house: out of the mouth, over the edge, down to the water. */
function tongue(wide = .58, thick = .05) {
  const at = Array.from({ length: 21 }, (_, k) => 1 - (1 - k / 20) ** 1.35), side = (t, up) => { const u = 1 - t, dz = 2 * u * .6 + 2 * t * 1.2, dy = 2 * u * .44 - 2 * t * 1.85, l = hypot(dz, dy); return [-(u * u * .55 + 2 * u * t * 1.15 + t * t * 2.35 - dy / l * up), u * u * 1.32 + 2 * u * t * 1.76 - t * t * .09 + dz / l * up]; };
  const strip = pushed([[...at.slice().reverse().map((t) => side(t, -thick)), ...at.map((t) => side(t, thick))]], wide, .045);
  return ry(s.map(strip, (x, y, z, ...n) => [x, y, z * sqrt(1 - .96 * min(1, max(0, (-x - 1.98) / .4)) ** 2), ...n]), 90);
}
/** Half a disc standing on its flat side: the heart of a wave. */
const tabletop = (r, d) => pushed([curve(0, 0, r, 0, 180)], d, .03);
