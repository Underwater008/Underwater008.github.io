// The loose stones: boulders that shelter the seven places, the field of boulders, what fell from the edges, the cairns, stones on the shore.
// Four forms, broken out of a ball by planes, and two slabs, each in three degrees of fineness; every stone is one of them, stretched, turned and half sunk.
import { BufferAttribute, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial, Sphere, Vector3 } from 'three';
import { FIRES, look, shared } from '../look.js';
import { MH, MW, V0, X0 } from './ground.js';
import { gn, noise, ss } from './skin.js';
import { METRES } from './tiles.js';

const ROUND = 4, FORMS = 6, FINE = [3, 2, 1]; // how often the 20 triangles of the ball are split
const random = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A ball of triangles; every corner knows the two it was put between, so that a fine ball can turn into the next coarser one. */
function ball(times) {
  const t = (1 + Math.sqrt(5)) / 2, p = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1], l = Math.hypot(1, t), dirs = []; for (let i = 0; i < 36; i += 3) dirs.push([p[i] / l, p[i + 1] / l, p[i + 2] / l]);
  let faces = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]; const from = dirs.map((_, i) => [i, i]);
  for (let k = 0; k < times; k++) {
    const next = [], seen = new Map(), last = k === times - 1, mid = (a, b) => { const key = a < b ? a * 65536 + b : b * 65536 + a; let m = seen.get(key); if (m === undefined) { const u = dirs[a], v = dirs[b], x = u[0] + v[0], y = u[1] + v[1], z = u[2] + v[2], q = Math.hypot(x, y, z); m = dirs.length; dirs.push([x / q, y / q, z / q]); from.push(last ? [a, b] : [m, m]); seen.set(key, m); } return m; };
    for (let i = 0; i < faces.length; i += 3) { const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); } faces = next;
  }
  return { dirs, faces, from };
}
/** How far the surface of a form is from its middle, in a direction. Slabs are flat above and below, .8 high. */
function broken(seed, slab) {
  const r = random(seed), planes = [];
  if (slab) { planes.push([.03, .9995, 0, .4], [0, -.9995, .03, .4]); for (let i = 0; i < 7; i++) { const y = (r() - .5) * .5, a = (i + .75 * r()) * Math.PI * 2 / 7, q = Math.sqrt(1 - y * y); planes.push([q * Math.cos(a), y, q * Math.sin(a), .70 + .28 * r()]); } }
  else for (let i = 0; i < 15; i++) { const y = 1 - 2 * (i + r()) / 15, a = i * 2.39996 + r() * 1.5, q = Math.sqrt(Math.max(0, 1 - y * y)); planes.push([q * Math.cos(a), y, q * Math.sin(a), .62 + .40 * r()]); }
  return (x, y, z) => { let s = 0; const k = slab ? 45 : 27; for (const p of planes) { const c = x * p[0] + y * p[1] + z * p[2]; if (c > .12) s += Math.exp(-k * p[3] / c); } return -Math.log(s) / k * (1 + .07 * gn(x * 1.7 + seed, z * 1.7 + y * 1.3, 700) + .035 * gn(x * 4.3, y * 4.3 + z * 3.1 + seed, 701)); };
}
function forms() {
  const balls = FINE.map(ball), out = [];
  for (let f = 0; f < FORMS; f++) { const far = broken(31 + f * 17, f >= ROUND); out.push(balls.map(({ dirs, faces, from }) => {
    const n = dirs.length, place = new Float32Array(n * 3), rough = new Float32Array(n * 3), lean = new Float32Array(n * 3), at = (d) => { const r = far(...d); return [d[0] * r, d[1] * r, d[2] * r]; }, P = dirs.map(at), a = new Vector3(), b = new Vector3(), c = new Vector3(), e = .045;
    for (let i = 0; i < n; i++) {
      const d = dirs[i]; place.set(P[i], i * 3); const [u, v] = from[i]; for (let k = 0; k < 3; k++) rough[i * 3 + k] = (P[u][k] + P[v][k]) / 2;
      a.set(Math.abs(d[1]) < .9 ? 0 : 1, Math.abs(d[1]) < .9 ? 1 : 0, 0).cross(b.fromArray(d)).normalize(); c.copy(b).cross(a); const q = (s, t) => { const w = new Vector3(d[0] + a.x * s + c.x * t, d[1] + a.y * s + c.y * t, d[2] + a.z * s + c.z * t).normalize(); return new Vector3(...at([w.x, w.y, w.z])); };
      const m = q(e, 0).sub(q(-e, 0)).cross(q(0, e).sub(q(0, -e))).normalize(); if (m.dot(b) < 0) m.negate(); lean.set([m.x, m.y, m.z], i * 3);
    }
    return { place, rough, lean, index: new Uint16Array(faces) };
  })); }
  return out;
}

// what stands at the seven places: x, v (away from the painter), half width, form, stretch up, moss
const BY_HAND = [
  [-28.4, 66, 1.55, 0, .82, .7], [-27.3, 73.8, .85, 2, .7, .5], [-19.4, 65.2, .6, 1, .7, .2],
  [.1, 134, 1.4, 1, .85, .5], [9.9, 126.8, .8, 3, .65, .3], [9.3, 134.6, .55, 0, .7, .5],
  [-54.6, 193.4, 1.7, 2, .9, .6], [-53.9, 201.6, .9, 0, .7, .4], [-45, 193.2, .6, 3, .7, .1],
  [-15.4, 266.8, 2, 3, .8, .5], [-16, 259.8, 1.1, 1, .75, .6], [-5.9, 267.9, 1.25, 0, .7, .3], [-5.4, 259.5, .65, 2, .7, .1],
  [-46, 336.2, 1.8, 1, .9, .7], [-46.7, 327.6, 1, 3, .7, .4], [-56.6, 328.7, 1.2, 2, .75, .5],
  [-80.7, 411.4, 1.55, 0, .85, .6], [-90.2, 419.4, 1, 1, .7, .5], [-81.3, 419.5, .65, 3, .7, .2],
  [-34.2, 494.8, 1.45, 2, .85, .4], [-43.9, 487.6, 1.1, 0, .75, .5], [-34.8, 487.2, .55, 1, .7, .1],
];

/**
 * smooth(x, z): the ground without its skin, height: with it; trail, sites as in way.json; wet(x, z): distance to the channel of the brook; drowned(x, z, size): does it lie in the water?
 * Returns { group, list: [{ x, z, r, y, top }], near(x0, v0, x1, v1, texel): the ones that darken the ground of a map, choose(camera, px), dispose() }
 */
export function createStones({ smooth, height, trail, near, sites, wet, drowned, uniforms }) {
  const all = [], r = random(5), S = Object.values(sites), way = trail.slice(0, near), lengths = [0]; for (let i = 1; i < way.length; i++) lengths.push(lengths[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const offTrail = (x, z) => { let best = 1e9, at = 0; for (let i = 0; i < way.length; i++) { const d = (x - way[i][0]) ** 2 + (z - way[i][1]) ** 2; if (d < best) { best = d; at = i; } } return [Math.sqrt(best), at]; }, offSites = (x, z) => S.reduce((m, s) => Math.min(m, Math.hypot(x - s.x, z - s.z)), 1e9);
  const lean = (x, z, d) => [(smooth(x + d, z) - smooth(x - d, z)) / (2 * d), (smooth(x, z + d) - smooth(x, z - d)) / (2 * d)], up = new Vector3(0, 1, 0), n = new Vector3(), q = new Quaternion(), turn = new Quaternion();
  function put(x, z, size, { dice = r, form = dice() * ROUND | 0, tall = .6 + .3 * dice(), deep = .66 + .5 * dice(), moss = dice(), sunk = .22 + .25 * dice(), tilt = .8, shake = .28, y = null } = {}) {
    if (size > 1) sunk += .10 * Math.min(1, size - 1); const [gx, gz] = lean(x, z, Math.max(.6, size * .7)), g = smooth(x, z), low = Math.min(height(x, z), height(x + size * .6, z), height(x - size * .6, z), height(x, z + size * .6), height(x, z - size * .6));
    n.set(-gx * tilt + (dice() - .5) * shake, 1, -gz * tilt + (dice() - .5) * shake).normalize(); q.setFromUnitVectors(up, n).multiply(turn.setFromAxisAngle(up, dice() * 6.283));
    const base = y ?? Math.min(low, g + .15) + size * tall * .80 * (1 - 2 * sunk), it = { x, z, y: base, size, tall, deep, form, moss, seed: dice(), turn: q.toArray(), ground: y === null ? low : y - size, gx, gz, r: size * .92, top: base + size * tall * .85 }; all.push(it); return it;
  }
  for (const [x, v, size, form, tall, moss] of BY_HAND) put(x, -v, size, { form, tall, moss, sunk: .2 });
  // the field of boulders between masterworks and fu, and what fell from the edges
  const free = (x, z, size, gap) => { const [d, i] = offTrail(x, z); if (d < size + .75 || offSites(x, z) < size + 3.1 || wet(x, -z) < size + .5) return null; for (const o of all) if (Math.hypot(o.x - x, o.z - z) < (o.size + size) * gap) return null; return [d, lengths[i]]; };
  for (let k = 0, m = 0; k < 900 && m < 92; k++) { const a = r(), i = Math.floor((way.length - 1) * (.415 + .13 * a)), side = (r() - .5) * 2, x = way[i][0] + side * 21 + (r() - .5) * 6, z = way[i][1] + (r() - .5) * 18, size = .28 + 2 * r() ** 3.4, g = lean(x, z, 1.5); if (Math.hypot(...g) > .8 || smooth(x, z) < 45 || !free(x, z, size, .72)) continue; put(x, z, size, { moss: .2 + .8 * r() }); m++; }
  for (let k = 0, m = 0; k < 6000 && m < 250; k++) {
    const i = Math.floor((way.length - 1) * r()), x = way[i][0] + (r() - .5) * 78, z = way[i][1] + (r() - .5) * 40, y = smooth(x, z); if (y < 3 || z > -52) continue; const g = lean(x, z, 1.2), s = Math.hypot(...g); if (s > .75) continue;
    let above = 0; if (s > .02) for (const d of [4, 7]) above = Math.max(above, (smooth(x + g[0] / s * d, z + g[1] / s * d) - y) / d); if (above < .55 && r() > .10) continue; // under a step
    const size = (.20 + 1.15 * r() ** 2.6) * (above > .55 ? 1 : .8), room = free(x, z, size, .8); if (!room) continue; put(x, z, size, { moss: r() }); m++;
  }
  for (let k = 0, m = 0; k < 900 && m < 46; k++) { const i = Math.floor((way.length - 1) * (.80 + .2 * r())), x = way[i][0] + (r() - .5) * 34, z = way[i][1] + (r() - .5) * 20, y = smooth(x, z), size = .14 + .55 * r() ** 2.4; if (y < .15 || y > 9 || !free(x, z, size, 1)) continue; put(x, z, size, { moss: .1 * r(), tall: .5 + .2 * r(), sunk: .3 }); m++; }
  // a cairn every forty metres: slabs on each other, a round stone on top, never two alike
  const cairns = []; for (let s = 14, k = 0; s < lengths.at(-1) - 12; s += 37 + 8 * r(), k++) {
    let i = 1; while (i < way.length - 2 && lengths[i] < s) i++; const dx = way[i + 1][0] - way[i - 1][0], dz = way[i + 1][1] - way[i - 1][1], l = Math.hypot(dx, dz); let x, z, ok = false;
    for (const side of k % 2 ? [1, -1] : [-1, 1]) { x = way[i][0] - dz / l * side * (1.15 + .35 * r()); z = way[i][1] + dx / l * side * (1.15 + .35 * r()); if (offSites(x, z) > 4 && wet(x, -z) > 1.2 && Math.hypot(...lean(x, z, .8)) < .75 && all.every((o) => Math.hypot(o.x - x, o.z - z) > o.size + .45)) { ok = true; break; } } if (!ok) continue;
    r(); for (let q = 11 * (3 + Math.floor(r() * 3.6)); q > 0; q--) r(); cairns.push([x, z]);
    const dice = random(900 + k), many = 5 + Math.floor(dice() * 4); let y = Math.min(height(x, z), height(x + .2, z), height(x, z + .2), height(x - .2, z), height(x, z - .2)) - .05, half = .34 + .09 * dice(), mx = x, mz = z;
    for (let j = 0; j < many; j++) { // `moss` says here how wide the next stone is: it lies in its shadow
      const next = j < many - 1 ? half * (.74 + .22 * dice()) : 0, thick = half * (.32 + .26 * dice()), it = put(mx, mz, half, { dice, form: ROUND + (dice() * 2 | 0), tall: thick / .8 / half, deep: .74 + .36 * dice(), moss: -1 - .85 * next / half, tilt: j ? 0 : .3, shake: .09, y: y + thick / 2 });
      it.cairn = true; it.ground = y; if (j) { it.aloft = true; it.gx = it.gz = 0; } y += thick * .95; half = next; mx += (dice() - .5) * .3 * half; mz += (dice() - .5) * .3 * half;
    }
    { const it = put(mx, mz, .075 + .035 * dice(), { dice, tall: .75 + .3 * dice(), moss: 0, tilt: 0, y: 0 }); it.y = y + it.size * it.tall * .68; it.top = it.y + it.size; it.cairn = it.aloft = true; it.ground = y; it.gx = it.gz = 0; }
    const away = Math.atan2(z - way[i][1], x - way[i][0]); for (let j = Math.floor(dice() * 4); j > 0; j--) { const a = away + (dice() - .5) * 3.4, b = .08 + .10 * dice(), d = .40 + b + .10 * dice(); put(x + Math.cos(a) * d, z + Math.sin(a) * d, b, { dice, moss: 0 }).cairn = true; } // what fell off
  }
  for (let i = all.length - 1; i >= 0; i--) if (!all[i].cairn && drowned(all[i].x, all[i].z, all[i].size)) all.splice(i, 1);
  all.sort((a, b) => b.size - a.size);

  const group = new Group(), kinds = [], shapes = forms();
  const material = new ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader, fragmentShader });
  for (let f = 0; f < FORMS; f++) for (let d = 0; d < FINE.length; d++) {
    const g = new InstancedBufferGeometry(), s = shapes[f][d], room = all.filter((o) => o.form === f).length, make = (name) => { const a = new InstancedBufferAttribute(new Float32Array(room * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a; };
    g.setAttribute('position', new BufferAttribute(s.place, 3)); g.setAttribute('rough', new BufferAttribute(s.rough, 3)); g.setAttribute('normal', new BufferAttribute(s.lean, 3)); g.setIndex(new BufferAttribute(s.index, 1)); g.instanceCount = 0;
    const mesh = new Mesh(g, material); mesh.frustumCulled = false; group.add(mesh); kinds.push({ g, mesh, place: make('iPlace'), turn: make('iTurn'), form: make('iForm'), ground: make('iGround'), n: 0, faces: s.index.length / 3 });
  }
  const frustum = new Frustum(), m4 = new Matrix4(), ball_ = new Sphere(), eye = new Vector3(); let triangles = 0;
  /** Puts every stone that this camera sees into the list of the fineness it needs. px: pixels per metre at one metre; seen(x, y, v): is the line to it free? */
  function choose(camera, px, seen) {
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(m4); eye.setFromMatrixPosition(camera.matrixWorld); for (const k of kinds) k.n = 0; triangles = 0;
    for (const o of all) {
      const big = o.size * px / Math.max(.5, Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z) - o.size); if (big < 1.3) continue; ball_.center.set(o.x, o.y, o.z); ball_.radius = o.size * 1.25; if (!frustum.intersectsSphere(ball_) || !seen(o.x, o.top + .1, -o.z, .5)) continue;
      const d = big > 150 ? 0 : big > 34 ? 1 : 2, low = d === 0 ? 150 : 34, k = kinds[o.form * FINE.length + d], i = k.n++, coarse = d === 2 ? 0 : 1 - ss(low, low * 1.6, big), grown = ss(1.3, 2.6, big);
      k.place.setXYZW(i, o.x, o.y, o.z, o.size * grown); k.turn.setXYZW(i, ...o.turn); k.form.setXYZW(i, o.tall, o.deep, o.moss, o.seed); k.ground.setXYZW(i, o.ground, o.gx, o.gz, coarse);
    }
    for (const k of kinds) { k.g.instanceCount = k.n; k.mesh.visible = k.n > 0; triangles += k.n * k.faces; if (k.n) for (const a of [k.place, k.turn, k.form, k.ground]) { a.clearUpdateRanges(); a.addUpdateRange(0, k.n * 4); a.needsUpdate = true; } }
  }
  const flat = []; // for the maps: x, v, half width, how dark
  return {
    group, cairns, all, list: all.filter((o) => o.size > .21 && !o.cairn).map((o) => ({ x: o.x, z: o.z, r: o.r })).concat(cairns.map(([x, z]) => ({ x, z, r: .42 }))), choose, get triangles() { return triangles; },
    near(x0, v0, x1, v1, texel) { flat.length = 0; for (const o of all) { if (o.size < texel * 2) break; const w = o.size * 2.4; if (o.x + w < x0 || o.x - w > x1 || -o.z + w < v0 || -o.z - w > v1 || o.aloft) continue; flat.push(o.x, -o.z, o.size * .95, 1); } return flat; },
    dispose() { for (const k of kinds) k.g.dispose(); material.dispose(); },
  };
}

const vertexShader = /* glsl */`
attribute vec3 rough; attribute vec4 iPlace, iTurn, iForm, iGround;
varying vec3 vWorld, vNormal2, vOwn; varying vec4 vStone; varying vec2 vMiddle;
vec3 turned(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 s = vec3(1., iForm.x, iForm.y), p = mix(position, rough, iGround.w) * s * iPlace.w; p = turned(p, iTurn); vOwn = p + iForm.w * 37.; vWorld = p + iPlace.xyz; // (its skin lies along the axes of the world, as its normals do)
  vNormal2 = turned(normal / s, iTurn);
  vStone = vec4(iForm.z, iForm.w, (vWorld.y - iGround.x - iGround.y * p.x - iGround.z * p.z) / iPlace.w, iPlace.w); vMiddle = vec2(iPlace.x, -iPlace.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

const fragmentShader = /* glsl */`
precision highp sampler2DArray;
${look}
${noise}
uniform sampler2DArray uTiles; uniform sampler2D uLight;
varying vec3 vWorld, vNormal2, vOwn; varying vec4 vStone; varying vec2 vMiddle;
const vec3 FREE = vec3(.1304, .5, -.0761);
vec4 from3(int i, float m, vec3 p, vec3 w) { return texture(uTiles, vec3(p.zy / m, float(i))) * w.x + texture(uTiles, vec3(p.xz / m, float(i))) * w.y + texture(uTiles, vec3(p.xy / m, float(i))) * w.z; }
void main() {
  vec3 n = normalize(vNormal2), w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; float r = distance(cameraPosition, vWorld), above = vStone.z, close = ss(60., 14., r);
  vec4 a = from3(0, 1.1, vOwn, w), f = from3(3, 3.4, vOwn, w), b = from3(1, ${METRES[1]}, vOwn, w); float rel = (f.z - .5) * .9 + (a.z - .5) * .7;
  float big = gn(vOwn.x / 1.1 + vOwn.y * .7, vOwn.z / 1.1 - vOwn.y * .5, 801u), mid = gn(vOwn.x / .31 + vOwn.y * 2.1, vOwn.z / .31 - vOwn.y * 1.7, 802u), k = .5 + 1.15 * (n.y - .62) + .62 * big + .40 * mid + (max(vStone.x, 0.) - .62) * 1.5 - rel + (b.z - .5) * 1.1 * close; k = mix(k, -.4, ss(.22, .0, above)); float m = smoothstep(.42, .58, k);
  float fine = ss(.20, .05, fwidth(k)); // only where its edge is wider than some pixels
  { // the moss is a few centimetres thick: it bends down at its edge and leaves a shadow there
    float thick = .05 * smoothstep(.34, 1., k); vec3 px = dFdx(vWorld), py = dFdy(vWorld), r1 = cross(py, n), r2 = cross(n, px); float size = dot(px, r1); vec3 slope = (dFdx(thick) * r1 + dFdy(thick) * r2) * (size < 0. ? -1. : 1.) / max(abs(size), 1e-10); n = normalize(n - slope * min(1., 1.2 / (length(slope) + 1e-4)) * fine);
  }
  vec3 rock = vec3(.0320, .0325, .0338) * mix(1., 1.6, uAway) * max(.3, 1. + .35 * big + .3 * mid) * mix(1., clamp(1. + (a.w - .5) * 2.4, .15, 2.4), close) * clamp(.25 + 1.5 * f.w, .2, 2.2), green = mix(vec3(.215, .225, .038), vec3(.115, .115, .032), clamp(.45 + .8 * big, 0., 1.)) * .74 * clamp(1. + (b.w - .5) * 1.6, .2, 2.2);
  float lichen = ss(.22, .42, gn(vOwn.x / .16 + vOwn.y * 3., vOwn.z / .16, 803u) * .8 + .3 * big + .5 * (a.w - .5)) * ss(.0, .7, n.y) * ss(.02, .05, vStone.w * close); rock += vec3(.026, .028, .024) * lichen * .6;
  vec2 lean2 = mix(mix(a.xy, f.xy, .5) * 2. - 1., b.xy * 2. - 1., m); vec3 bent = abs(n.y) > .6 ? vec3(lean2.x, 0., lean2.y) : abs(n.x) > abs(n.z) ? vec3(0., lean2.y, lean2.x) : vec3(lean2.x, lean2.y, 0.); vec3 n2 = normalize(n + bent * mix(.95, 1., m) * mix(.6, 1., close));
  float shade = mix(1., smoothstep(-.1, .6, f.z), .5 * (1. - m)) * mix(.42, 1., smoothstep(-.10, .50, above)) * mix(1., smoothstep(-.3, .6, b.z), .6 * m * close) * (1. - .45 * smoothstep(.28, .44, k) * (1. - m) * fine);
  if (vStone.x < -1.) shade *= 1. - mix(.7, .55, uAway) * ss(-1.35, -.8, -length(vOwn.xz - vStone.y * 37.) / (vStone.w * (-1. - vStone.x))) * ss(.2, .8, n.y); // in a cairn, under the next stone
  vec4 o = texture(uLight, (vMiddle - vec2(${X0}., ${V0}.) + .5) / vec2(${MW}., ${MH}.)); vec3 from = o.gba * 2. - 1.003922; float seen = clamp((o.r + dot(from, n2)) / max(.4614 + dot(FREE, n2), .10), 0., 1.1) * mix(.68, 1., ss(-.7, .5, n.y));
  vec3 c = mix(rock, green, m), fires = fireLight(vWorld, n2), lit = c * (daylight(n2) * seen * shade + fires * (.4 + .6 * shade));
  vec3 view = normalize(cameraPosition - vWorld), even = normalize(n + bent * mix(.25, .80, uAway)); float nv = max(dot(even, view), .02), F = .03 + .97 * pow(1. - nv, 5.), gloss = .10 + .42 * ss(-.05, .35, mid + big * .6) * ss(.3, .9, n.y); gloss = mix(mix(gloss, .30 + .62 * gloss, uAway), .03, m); vec3 R = reflect(-view, even); float low = ss(-.25, .25, R.y); R.y = max(R.y, .02); R = normalize(R);
  lit += skyFrom(R) * (min(F, .7) * gloss * shade * shade * seen * low);
  if (fires.r > .002) for (int i = 0; i < ${FIRES}; i++) { vec3 to = uFires[i].xyz + vec3(0., .25, 0.) - vWorld; float q = dot(to, to); if (uFires[i].w > 0. && q < 900.) { float s = max(dot(R, to) / sqrt(q + 1e-4), 0.); s *= s; s *= s; s *= s; s *= s; lit += WARM * uFires[i].w * s * gloss * shade * (.04 + F) * 34. / (4. + q); } }
  gl_FragColor = vec4(finish(throughAir(scanned(lit, cameraPosition, vWorld, 0.), cameraPosition, vWorld)), 1.);
}`;
