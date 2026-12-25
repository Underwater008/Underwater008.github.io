// Woulder: a block of pale stone with moss on his head, a carved face, and hands and feet
// that float where you would expect them.

import { Bone, BoxGeometry, BufferGeometry, Color, DoubleSide, Euler, Float32BufferAttribute, Group, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Quaternion, ShaderChunk, Skeleton, SkinnedMesh, Uint8BufferAttribute, Vector3, Vector4 } from 'three';
import { clamp, handOf, mix, smooth } from '../story.js';
import { NOISE_GLSL, seeded } from './look.js';

// ---------------------------------------------------------------------------------
// Carving. A stone starts as a rough block and is shaped by flat cuts, like the real
// thing. A cut { n, d } keeps everything with n·p <= d.

const cut = ([nx, ny, nz, x, y, z]) => {
  const n = new Vector3(nx, ny, nz).normalize();
  return { n, d: n.x * x + n.y * y + n.z * z };
};
const flip = ({ n, d }) => ({ n: n.clone().negate(), d: -d });

/** Split a flat polygon along a cut: [what stays, what comes off]. */
function split(points, { n, d }) {
  const stays = [], off = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const da = n.dot(a) - d, db = n.dot(b) - d;
    if (da < 1e-6) stays.push(a);
    if (da > -1e-6) off.push(a);
    if (Math.min(da, db) < -1e-6 && Math.max(da, db) > 1e-6) {
      const p = a.clone().lerp(b, da / (da - db));
      stays.push(p);
      off.push(p);
    }
  });
  return [stays.length > 2 ? stays : null, off.length > 2 ? off : null];
}

/** The flat face that one cut leaves on a stone made by all of them. */
function faceOf(c, cuts) {
  const u = new Vector3(Math.abs(c.n.x) > 0.8 ? 0 : 1, Math.abs(c.n.x) > 0.8 ? 1 : 0, 0).cross(c.n).normalize();
  const v = c.n.clone().cross(u);
  const at = (a, b) => c.n.clone().multiplyScalar(c.d).addScaledVector(u, a).addScaledVector(v, b);
  let points = [at(-9, -9), at(9, -9), at(9, 9), at(-9, 9)];
  for (const other of cuts) if (other !== c && points) points = split(points, other)[0];
  return points;
}

/** `sides`: only for a sanded edge, the normals of the two faces it lies between. */
function face(points, n, cut = -1, sides = null) {
  const middle = new Vector3();
  points?.forEach((p) => middle.addScaledVector(p, 1 / points.length));
  return { points, n, cut, sides, middle, reach: Math.max(...(points ?? []).map((p) => p.distanceTo(middle))) };
}

/**
 * Carve a stone. Returns its faces.
 * @param {number[][]} shape  cuts as [normal xyz, a point on the cut xyz]
 * @param {object} o
 * @param {number} o.sand     how much the edges are sanded down
 * @param {number[][]} o.chips  [cut, cut, 0..1 along their edge, depth, run up, run down]
 */
function carve(shape, { sand = 0.01, chips = [], seed = 1 } = {}) {
  const rand = seeded(seed);
  const cuts = shape.map(cut);
  const rough = cuts.map((c) => faceOf(c, cuts));
  const edge = (i, j) => (rough[i] ?? []).filter((a) => rough[j]?.some((b) => a.distanceToSquared(b) < 1e-9)).sort((a, b) => a.y - b.y || a.x - b.x);

  // Sand the edges: a narrow, uneven strip comes off each one.
  const sanded = [];
  for (let i = 0; i < cuts.length; i++) for (let j = 0; j < i; j++) {
    const [a, b] = edge(i, j);
    if (!b) continue;
    const along = b.clone().sub(a), c = cuts[i].n.dot(cuts[j].n);
    const width = sand * Math.sqrt((1 - c) / (1 + c)); // a blunt edge needs less to come off
    const n = cuts[i].n.clone().add(cuts[j].n).normalize();
    n.addScaledVector(along, ((rand() - 0.5) * width * 1.2) / along.lengthSq()).normalize();
    sanded.push({ n, d: n.dot(a.clone().lerp(b, 0.5)) - width * (0.4 + rand()), sides: [cuts[i].n, cuts[j].n] });
  }
  const all = [...cuts, ...sanded];
  let faces = all.map((c, i) => face(faceOf(c, all), c.n, i, c.sides)).filter((f) => f.points);

  // Knock chips out of the edges: notches with two flat walls.
  for (const [i, j, t, depth, up, down] of chips) {
    const [a, b] = edge(i, j);
    if (!b) continue;
    const along = b.clone().sub(a).normalize();
    const out = cuts[i].n.clone().add(cuts[j].n).normalize();
    const side = along.clone().cross(out);
    const tip = a.clone().lerp(b, t).addScaledVector(out, -depth);
    const wall = (run, way) => {
      const n = out.clone().multiplyScalar(run).addScaledVector(along, way).addScaledVector(side, (rand() - 0.5) * 0.7).normalize();
      return { n, d: n.dot(tip) };
    };
    const q = [wall(up, -1), wall(down, 1)];
    faces = faces.flatMap((f) => {
      const [keep, rest] = split(f.points, q[0]);
      const [more, gone] = rest ? split(rest, q[1]) : [];
      return gone ? [keep, more].filter(Boolean).map((points) => ({ ...f, points })) : [f];
    });
    faces.push(face(faceOf(q[0], [...all, flip(q[1])]), q[0].n), face(faceOf(q[1], [...all, flip(q[0])]), q[1].n));
  }
  return faces.filter((f) => f.points);
}

/** Make neighbouring faces share their corners exactly, so nothing can crack open. */
function weld(faces) {
  const all = [];
  const same = (p) => {
    let q = all.find((o) => o.distanceToSquared(p) < 1e-9);
    if (!q) { q = p; q.faces = []; all.push(q); }
    return q;
  };
  for (const f of faces) f.points = f.points.map(same).filter((p, i, list) => p !== list[(i + 1) % list.length]);
  const line = new Vector3(), to = new Vector3();
  for (const f of faces) {
    f.points = f.points.flatMap((a, i) => {
      const b = f.points[(i + 1) % f.points.length];
      line.subVectors(b, a);
      const between = all.filter((p) => {
        if (p === a || p === b) return false;
        const t = to.subVectors(p, a).dot(line) / line.lengthSq();
        p.t = t;
        return t > 0 && t < 1 && to.addScaledVector(line, -t).lengthSq() < 1e-9;
      });
      return [a, ...between.sort((p, q) => p.t - q.t)];
    });
    for (const p of f.points) p.faces.push(f);
  }
  return faces;
}

/** Triangles for a stone, no edge longer than `limit`. The longest is always halved first, so neighbours agree. */
function tessellate(faces, limit, emit) {
  const to = new Vector3();
  const creases = new Map(); // where a facet ends; the pieces between its chips share them
  for (const f of faces) f.points.forEach((a, i) => {
    const b = f.points[(i + 1) % f.points.length];
    const other = a.faces.find((o) => o !== f && b.faces.includes(o));
    if (!creases.has(f.n)) creases.set(f.n, []);
    if (!other || other.n.dot(f.n) < 0.995) creases.get(f.n).push([a, b]);
  });
  for (const f of faces) {
    // Flat faces keep their own normal; a sanded edge bends from the face on one side to the other.
    const normalAt = (p) => {
      const beside = (f.sides ?? []).filter((n) => p.faces.some((o) => o.n === n));
      return beside.length ? beside.reduce((sum, n) => sum.add(n), new Vector3()).normalize() : f.n.clone();
    };
    const edgeAt = (p) => {
      if (f.sides) return 0;
      let d = 1;
      for (const [a, b] of creases.get(f.n)) d = Math.min(d, distanceToEdge(p, a, b));
      return d;
    };
    // No hand-cut face is quite flat: it falls away a little towards its edges.
    const swell = (p, n) => (f.sides ? n : n.addScaledVector(to.subVectors(p, f.middle), 0.15 / f.reach).normalize());
    const corner = (p, n) => ({ p, n: swell(p, n), edge: edgeAt(p) });
    const refine = (a, b, c) => {
      const ab = a.p.distanceTo(b.p), bc = b.p.distanceTo(c.p), ca = c.p.distanceTo(a.p);
      if (ab < bc || ab < ca) return bc >= ca ? refine(b, c, a) : refine(c, a, b);
      if (ab <= limit) return emit(a, b, c, f);
      const m = corner(a.p.clone().lerp(b.p, 0.5), f.sides ? a.n.clone().add(b.n).normalize() : f.n.clone());
      refine(a, m, c);
      refine(m, b, c);
    };
    const ring = f.points.map((p) => corner(p, normalAt(p)));
    const centre = centroid(f.points);
    const small = f.sides || f.points.every((p) => p.distanceTo(centre) < 0.25);
    const apex = small ? apexOf(f.points) : -1;
    if (apex >= 0) {
      ring.push(...ring.splice(0, apex));
      for (let i = 1; i < ring.length - 1; i++) refine(ring[0], ring[i], ring[i + 1]);
    } else {
      const hub = corner(centre, f.sides ? ring.reduce((sum, c) => sum.add(c.n), new Vector3()).normalize() : f.n.clone());
      ring.forEach((a, i) => refine(hub, a, ring[(i + 1) % ring.length]));
    }
  }
}

const _ab = new Vector3(), _ap = new Vector3();

function centroid(points) {
  const sum = new Vector3();
  let area = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const a = _ab.subVectors(points[i], points[0]).cross(_ap.subVectors(points[i + 1], points[0])).length();
    sum.addScaledVector(points[0], a).addScaledVector(points[i], a).addScaledVector(points[i + 1], a);
    area += 3 * a;
  }
  return area > 0 ? sum.divideScalar(area) : sum.copy(points[0]);
}

/** The corner from which a polygon fans out without slivers, or -1. */
function apexOf(points) {
  let best = -1, most = 1e-7;
  points.forEach((a, i) => {
    let least = 1;
    for (let k = 1; k < points.length - 1; k++) {
      _ab.subVectors(points[(i + k) % points.length], a);
      least = Math.min(least, _ab.cross(_ap.subVectors(points[(i + k + 1) % points.length], a)).length());
    }
    if (least > most) [best, most] = [i, least];
  });
  return best;
}

function distanceToEdge(p, a, b) {
  _ab.subVectors(b, a);
  _ap.subVectors(p, a);
  const t = Math.min(1, Math.max(0, _ap.dot(_ab) / _ab.lengthSq()));
  return _ap.addScaledVector(_ab, -t).length();
}

// ---------------------------------------------------------------------------------
// The model. Everything is made around the pivot it turns on, in metres. Front is +z;
// the open hand and the fire are on the -x side.

const PARTS = ['body', 'openArm', 'openHand', 'flowerArm', 'fist', 'footL', 'footR', 'bloom'];
const PART = Object.fromEntries(PARTS.map((name, i) => [name, i]));
const BLOOM = new Vector3(0.04, 0.325, 0.05); // where the flower sits, seen from the fist

const FACE = 0, LEFT = 1, RIGHT = 2, BACK = 3, CHIN = 11; // places in this list, for the chips
const BODY = [
  [0.02, 0.03, 1, 0, 0.7, 0.34],
  [-1, 0.02, 0.05, -0.425, 0.8, 0],
  [1, -0.17, 0.1, 0.435, 0.98, 0],
  [-0.05, -0.08, -1, 0, 0.7, -0.35],
  [0.1, 1, 0.06, 0, 1.345, 0], // crown
  [0.05, -1, 0.04, 0, 0, 0], // base
  [-0.23, 0.65, 0.72, -0.42, 0.98, 0.34], // the mossy slope that runs down to one shoulder
  [-0.93, 0.36, 0, -0.42, 1.05, 0],
  [0.8, 0.6, 0.12, 0.41, 1.2, 0],
  [-0.5, 0.86, -0.1, -0.2, 1.34, 0],
  [-0.98, -0.23, 0.05, -0.42, 0.52, 0.34],
  [0.12, -0.5, 0.86, 0, 0.07, 0.34],
  [0.75, -0.29, 0.6, 0.318, 0.48, 0.33],
  [0.2, 0.5, -0.8, 0, 1.2, -0.33],
];
const BODY_CHIPS = [
  [FACE, LEFT, 0.62, 0.028, 0.9, 3.2],
  [FACE, LEFT, 0.18, 0.02, 3, 1],
  [FACE, RIGHT, 0.7, 0.04, 2.4, 1.1],
  [FACE, CHIN, 0.4, 0.018, 1, 3],
  [LEFT, BACK, 0.5, 0.04, 1, 2],
];

/** A rough block, no two faces parallel. `taper` narrows the +y end. */
function block(w, h, d, seed, { taper = 0, cuts = [] } = {}) {
  const r = seeded(seed), j = () => (r() - 0.5) * 0.2;
  return [
    [1, j() + taper, j(), w / 2, 0, 0], [-1, j() + taper, j(), -w / 2, 0, 0],
    [j(), 1, j(), 0, h / 2, 0], [j(), -1, j(), 0, -h / 2, 0],
    [j(), j() + taper, 1, 0, 0, d / 2], [j(), j() + taper, -1, 0, 0, -d / 2],
    ...cuts,
  ];
}

/** Smooth value noise, 0..1. */
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - X), v = s(y - Y), w = s(z - Z);
  const at = (i, j, k) => {
    let h = Math.imul(X + i, 374761393) + Math.imul(Y + j, 668265263) + Math.imul(Z + k, 1440662683);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

/** Moss on the body: metres inside its ragged edge. Low over the shoulder by the fire, thin on the other side. */
function capOfMoss({ x, y, z }) {
  let edge = 0.985 + 0.37 * smooth(-0.4, 0.42, x) + 0.05 * smooth(0.1, -0.3, z);
  edge -= 0.2 * Math.exp(-((x + 0.4) ** 2 + (z - 0.32) ** 2) / 0.012); // the spill over the corner
  edge += 0.1 * (noise(x * 9 + 3, y * 9, z * 9) - 0.5) + 0.07 * (noise(x * 24, y * 24 + 5, z * 24) - 0.5);
  return y - edge;
}

function sculpt(tier) {
  const stone = { position: [], normal: [], paint: [], bone: [] };
  const soft = { position: [], normal: [], color: [], moss: [], bone: [], weight: [] };
  const place = new Matrix4(), turning = new Matrix3(), q = new Quaternion(), one = new Vector3(1, 1, 1);

  /** Carve a stone, stand it in its part, and let moss grow on it where `moss(p)` > 0. */
  function add(part, shape, { at = [0, 0, 0], turn = [0, 0, 0], moss, ...options } = {}) {
    place.compose(new Vector3(...at), q.setFromEuler(new Euler(...turn)), one);
    turning.setFromMatrix4(place);
    const faces = weld(carve(shape, options));
    tessellate(faces, moss ? 0.15 : 0.18, (a, b, c, f) => {
      if (moss && Math.min(moss(a.p), moss(b.p), moss(c.p)) > 0.05) return; // nobody will ever see it
      for (const v of [a, b, c]) {
        const p = v.p.clone().applyMatrix4(place), n = v.n.clone().applyMatrix3(turning);
        stone.position.push(p.x, p.y, p.z);
        stone.normal.push(n.x, n.y, n.z);
        stone.paint.push(v.edge, moss ? moss(v.p) : -1, PART[part], part === 'body' && f.cut === FACE ? 1 : 0);
        stone.bone.push(PART[part]);
      }
    });
    if (moss) grow(part, faces, moss);
  }

  const put = (part, p, n, colour, moss, bloom = 0) => {
    soft.position.push(p.x, p.y, p.z);
    soft.normal.push(n.x, n.y, n.z);
    soft.color.push(...colour);
    soft.moss.push(moss);
    soft.bone.push(PART[part], PART.bloom, 0, 0);
    soft.weight.push(1 - bloom, bloom, 0, 0);
  };

  /** A cushion of moss, some 3 cm thick, over a stone, and blades standing up from it. */
  function grow(part, faces, moss) {
    const rand = seeded(77 + soft.bone.length);
    const points = new Map(), triangles = [];
    const point = (v) => {
      const key = `${Math.round(v.p.x * 1e4)} ${Math.round(v.p.y * 1e4)} ${Math.round(v.p.z * 1e4)}`;
      let o = points.get(key);
      if (!o) points.set(key, (o = { p: v.p.clone(), out: new Vector3(), n: new Vector3(), m: moss(v.p) }));
      o.out.add(v.n);
      return o;
    };
    tessellate(faces, 0.08, (a, b, c) => {
      const t = [point(a), point(b), point(c)];
      if (Math.max(t[0].m, t[1].m, t[2].m) > 0) triangles.push(t);
    });
    for (const o of points.values()) {
      const { x, y, z } = o.p;
      o.h = Math.sqrt(smooth(0, 0.07, o.m));
      const lumps = 0.45 + 0.75 * noise(x * 12, y * 12, z * 12) + 0.35 * noise(x * 31, y * 31, z * 31);
      o.p.addScaledVector(o.out.normalize(), o.h * 0.03 * lumps - 0.012 * (1 - smooth(-0.03, 0.01, o.m)));
      o.p.applyMatrix4(place);
      o.out.applyMatrix3(turning);
    }
    const ab = new Vector3(), ac = new Vector3();
    for (const t of triangles) {
      ab.subVectors(t[1].p, t[0].p);
      ac.subVectors(t[2].p, t[0].p);
      ab.cross(ac);
      t.area = ab.length() / 2;
      for (const o of t) o.n.add(ab);
    }
    for (const o of points.values()) o.n.normalize();
    // Vertex colour holds the paint's recipe: tone, then how deep inside the edge.
    const recipe = (p, m) => [0.75 + 0.5 * noise(p.x * 7, p.y * 7, p.z * 7), clamp(m / 0.08), 0];
    for (const t of triangles) for (const o of t) put(part, o.p, o.n, recipe(o.p, o.m), 0.5);

    // Tufts: three blades from one root, standing on top, hanging where the cushion ends.
    const density = [200, 480, 800][tier]; // per square metre
    const root = new Vector3(), up = new Vector3(), across = new Vector3(), lean = new Vector3(), n = new Vector3(), spot = new Vector3();
    for (const t of triangles) {
      const fringe = Math.min(t[0].h, t[1].h, t[2].h) < 0.8;
      let count = t.area * density * (part !== 'body' ? 0.7 : t[0].n.z < -0.2 ? 0.2 : fringe ? 1.7 : 0.75); // most of them where they show
      count = Math.floor(count) + (rand() < count % 1 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        let u = rand(), v = rand();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const mixed = (key, out) => out.copy(t[0][key]).multiplyScalar(1 - u - v).addScaledVector(t[1][key], u).addScaledVector(t[2][key], v);
        const m = t[0].m * (1 - u - v) + t[1].m * u + t[2].m * v;
        if (m < 0.004) continue;
        const inside = smooth(0.01, 0.06, m), paint = recipe(mixed('p', root), Math.max(m, 0.03));
        mixed('n', n).normalize();
        up.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).addScaledVector(n, 1.1);
        up.y += mix(-1.1, 0.4, inside);
        up.normalize();
        lean.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(up).normalize();
        const long = mix(0.024, 0.015, inside) * (0.7 + 0.6 * rand()), wide = 0.0045 + 0.002 * rand();
        for (const side of [-1, 0, 1]) {
          across.copy(lean).multiplyScalar(wide);
          spot.copy(root).addScaledVector(lean, side * wide * 1.2).addScaledVector(n, -0.003);
          put(part, across.clone().negate().add(spot), n, paint, 0.6);
          put(part, across.add(spot), n, paint, 0.6);
          put(part, spot.addScaledVector(up, long * (side ? 0.75 : 1)).addScaledVector(lean, side * long * 0.45), n, paint, 1);
        }
      }
    }
  }

  add('body', BODY, { sand: 0.012, seed: 4, chips: BODY_CHIPS, moss: capOfMoss });

  // The open hand. The palm is y = 0 facing up, fingers point to +x, the thumb to +z.
  add('openHand', block(0.2, 0.15, 0.3, 11, { cuts: [[-0.75, 0.1, 0.66, -0.075, -0.07, 0.115], [-0.7, 0.05, -0.72, -0.07, -0.07, -0.115], [0.6, -0.75, 0.1, 0.05, -0.05, 0], [0.1, -0.7, -0.7, 0, -0.05, -0.11], [0.2, -0.6, 0.75, 0, -0.05, 0.12]] }), { at: [-0.01, -0.075, 0], sand: 0.008, seed: 5 });
  // Fingers are four uneven little rocks: across the hand, length, width, thickness, lift.
  [[0.112, 0.098, 0.068, 0.095, 0.02], [0.036, 0.132, 0.078, 0.104, 0.12], [-0.042, 0.112, 0.07, 0.092, 0.05], [-0.113, 0.082, 0.06, 0.08, 0]].forEach(([z, long, wide, thick, lift], i) => {
    const tip = long / 2 - 0.02, side = i % 2 ? -1 : 1;
    add('openHand', block(long, thick, wide, 20 + i, { taper: 0.04, cuts: [[0.74, 0.12, 0.66 * side, tip, 0, wide * 0.3 * side], [0.7, -0.68, -0.2 * side, tip, -thick * 0.25, 0]] }), { at: [0.097 + long / 2, -0.055 + lift * 0.1, z], turn: [0.06 * side, z * -1.1, 0.08 + lift], sand: 0.006, seed: 30 + i });
  });
  add('openHand', block(0.135, 0.09, 0.08, 27, { cuts: [[0.75, 0.1, 0.62, 0.045, 0, 0.02], [0.7, -0.6, -0.3, 0.045, -0.02, 0]] }), { at: [0.05, -0.055, 0.19], turn: [0.1, -0.55, 0.1], sand: 0.007, seed: 36 });

  // Forearms: with its hand each makes one long wedge, narrow at the elbow. The pivot is
  // the wrist, the elbow is at -y, the broad side lies along z. A little moss clings to one corner.
  const armMoss = (s) => ({ x, y, z }) => 0.5 * z - 0.4 * (y + 0.02) + 0.45 * s * x - 0.045 + 0.14 * (noise(x * 15, y * 15, z * 15 + 9) - 0.5);
  add('openArm', block(0.17, 0.32, 0.22, 12, { taper: -0.12, cuts: [[0.85, -0.45, 0.25, 0.05, -0.1, 0.04], [-0.6, -0.7, -0.3, -0.03, -0.12, -0.05], [0.1, -0.7, 0.75, 0, -0.12, 0.05]] }), { at: [0, -0.16, 0], sand: 0.01, seed: 7, moss: armMoss(-1) });
  add('flowerArm', block(0.17, 0.3, 0.23, 13, { taper: -0.12, cuts: [[-0.85, -0.45, 0.25, -0.05, -0.1, 0.04], [0.6, -0.7, -0.3, 0.03, -0.11, -0.05], [-0.1, -0.7, 0.75, 0, -0.11, 0.05]] }), { at: [0, -0.15, 0], sand: 0.01, seed: 8, moss: armMoss(1) });

  // The fist. The stem goes through the pivot along y; knuckles face +z.
  add('fist', block(0.2, 0.27, 0.14, 14, { cuts: [[0.7, 0.7, 0.2, 0.06, 0.1, 0], [-0.7, 0.6, 0.3, -0.07, 0.1, 0]] }), { at: [0.02, 0, -0.07], sand: 0.008, seed: 9 });
  // Four uneven wedges: height, width, thickness, how far it sticks out, twist.
  [[0.09, 0.19, 0.06, 0.072, -0.1], [0.02, 0.225, 0.074, 0.084, 0.05], [-0.052, 0.205, 0.066, 0.07, -0.04], [-0.112, 0.16, 0.052, 0.062, 0.12]].forEach(([y, wide, thick, z, twist], i) => {
    const side = i % 2 ? -1 : 1;
    add('fist', block(wide, thick, 0.105, 40 + i, { cuts: [[-0.75, 0.1 * side, 0.66, -wide * 0.33, 0, 0.032], [0.72, 0.2 * side, 0.66, wide * 0.3, 0, 0.034]] }), { at: [0.008 * side, y, z], turn: [0.06 * side, twist, 0.07 * (i - 1.2)], sand: 0.006, seed: 50 + i });
  });
  add('fist', block(0.2, 0.08, 0.09, 45, { cuts: [[-0.8, 0.6, 0, -0.08, 0.02, 0]] }), { at: [-0.015, 0.155, 0.045], turn: [0.1, 0.45, 0.1], sand: 0.007, seed: 56 });

  // Feet: two flat boulders. The ground is y = 0.
  const toeMoss = (s) => ({ x, y, z }) => y - 0.02 + 0.25 * (s * x) - 0.3 * z + 0.14 * (noise(x * 13 + s, y * 13, z * 13) - 0.5);
  add('footL', block(0.37, 0.145, 0.46, 16, { taper: 0.25, cuts: [[-0.2, 0.8, 0.55, 0, 0.05, 0.1], [-0.7, 0.3, 0.7, -0.12, 0, 0.17], [0.7, 0.2, 0.7, 0.13, 0, 0.17]] }), { at: [0, 0.0725, 0], sand: 0.01, seed: 11, moss: toeMoss(1) });
  add('footR', block(0.35, 0.14, 0.44, 17, { taper: 0.25, cuts: [[0.25, 0.82, 0.5, 0, 0.045, 0.09], [-0.7, 0.3, 0.7, -0.11, 0, 0.16], [0.75, 0.2, 0.62, 0.12, 0, 0.16]] }), { at: [0, 0.07, 0], sand: 0.01, seed: 12, moss: toeMoss(-1) });

  // The flower: a stem through the fist, five fat petals and a yolk.
  const GREEN = [0.06, 0.15, 0.03], WHITE = [0.96, 0.94, 0.9], YOLK = [0.98, 0.4, 0.03];
  const sheet = (part, nu, nv, at, colour, bloom, flipped = false) => {
    const p = [], n = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, e = 1e-3, k = clamp(v, 0.02, 0.98); // step off the poles
      const a = at(u, v), du = at(u + e, k).sub(at(u - e, k)), dv = at(u, k + e).sub(at(u, k - e));
      p.push(a);
      n.push(du.cross(dv).multiplyScalar(flipped ? -1 : 1).normalize());
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      for (const k of flipped ? [a, c, b, b, c, d] : [a, b, c, b, d, c]) put(part, p[k], n[k], colour((k % (nu + 1)) / nu, Math.floor(k / (nu + 1)) / nv), 0, bloom(p[k]));
    }
  };
  const stemWeight = (p) => smooth(0.1, BLOOM.y, p.y);
  sheet('fist', 5, 7, (u, v) => {
    const y = mix(-0.25, BLOOM.y, v), a = u * Math.PI * 2, bend = smooth(0.05, BLOOM.y, y) ** 2, r = mix(0.011, 0.0085, v);
    return new Vector3(BLOOM.x * bend + Math.cos(a) * r, y, BLOOM.z * bend - Math.sin(a) * r);
  }, () => GREEN, stemWeight);
  const inBloom = (x, y, z) => new Vector3(x, y, z).applyEuler(new Euler(-0.2, 0, 0)).add(BLOOM);
  for (let k = 0; k < 5; k++) for (const side of [1, -1]) {
    const a = (k / 5) * Math.PI * 2 + Math.PI / 2 + 0.1, c = Math.cos(a), s = Math.sin(a), size = 1 + 0.06 * Math.sin(k * 2.4);
    sheet('fist', 4, 8, (u, v) => {
      const e = u * 2 - 1, y = 0.5 - 0.5 * Math.cos(Math.PI * v), round = Math.sin(Math.PI * clamp(v));
      const x = e * (0.051 * size * round * mix(0.62, 1, smooth(0, 0.6, y)) + 0.003), r = 0.018 + 0.122 * size * y;
      return inBloom(c * r - s * x, s * r + c * x, 0.03 * y * y - 0.01 + 5 * x * x + side * 0.008 * round * (1 - e * e));
    }, (u, v) => {
      // lilac towards the yolk and along the lower left, as in the concept art
      const e = (u * 2 - 1) * Math.sin(Math.PI * v), y = v * 2 - 1;
      const shade = Math.max(1 - smooth(0.08, 0.42, v), smooth(0.25, 0.95, -0.55 * (c * y - s * e) - 0.83 * (s * y + c * e)));
      return WHITE.map((w, i) => w * mix(1, [0.5, 0.53, 0.8][i], shade));
    }, () => 1, side > 0);
  }
  sheet('fist', 14, 3, (u, v) => {
    const a = u * Math.PI * 2, b = (v * Math.PI) / 2;
    return inBloom(Math.cos(a) * Math.cos(b) * 0.033, Math.sin(a) * Math.cos(b) * 0.033, 0.008 + Math.sin(b) * 0.008);
  }, () => YOLK, () => 1);

  const geometry = (o, extra) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(o.position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(o.normal, 3));
    for (const [name, list, size] of extra) g.setAttribute(name, new Float32BufferAttribute(list, size));
    return g;
  };
  const stones = geometry(stone, [['aPaint', stone.paint, 4]]);
  stones.setAttribute('skinIndex', new Uint8BufferAttribute(stone.bone.flatMap((b) => [b, 0, 0, 0]), 4));
  stones.setAttribute('skinWeight', new Uint8BufferAttribute(stone.bone.flatMap(() => [1, 0, 0, 0]), 4));
  const greens = geometry(soft, [['color', soft.color, 3], ['aMoss', soft.moss, 1], ['skinWeight', soft.weight, 4]]);
  greens.setAttribute('skinIndex', new Uint8BufferAttribute(soft.bone, 4));
  return { stones, greens };
}

// ---------------------------------------------------------------------------------
// The paint. Stone is painted like a miniature: a warm pale ground, cool patches dragged
// on with an almost dry brush, spatter from a toothbrush, light scraped along the edges.
// The face is carved in the shader, so it can blink and talk and still have depth.

const hex = (h) => { const c = new Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

const PAINT_GLSL = /* glsl */ `
  // hide what is finer than a pixel; w is the pixel's size on the stone
  float shown(float size, float w) { return (1.0 - smoothstep(.3, .9, w / size)); }
  float spatter(vec2 p, float cell, float amount, float w) {
    vec2 i = floor(p / cell), f = p / cell - i - .5;
    vec2 o = (vec2(hash21(i + 3.1), hash21(i + 7.7)) - .5) * .56;
    float r = .05 + .17 * sq(hash21(i + 5.3)), s = w / cell * .8 + .02;
    float d = length((f - o) * vec2(1., .75 + .5 * hash21(i + 9.1)));
    return step(1. - amount, hash21(i + 1.7)) * (1.0 - smoothstep(r - s, r + s, d)) * min(1., r / s);
  }
  // tilt the normal by a height in metres (Mikkelsen); never steeper than a brush stroke
  vec3 emboss(vec3 n, vec3 pos, float h, float w) {
    vec3 dx = dFdx(pos), dy = dFdy(pos), a = cross(dy, n), b = cross(n, dx);
    vec2 slope = clamp(vec2(dFdx(h), dFdy(h)), -.2 * w, .2 * w);
    float det = dot(dx, a);
    return normalize(abs(det) * n - sign(det) * (slope.x * a + slope.y * b));
  }
  float cloudy(vec3 p) { return .62 * vnoise(p) + .38 * vnoise(p * 2.3 + 7.); }
`;

const FACE_GLSL = /* glsl */ `
  uniform vec4 uEyes;  // where they look (x, y), how open, how bent: + asleep, - laughing
  uniform vec4 uMouth; // open, half width, smile
  const vec2 FACE = vec2(-.005, .765);

  float eye(vec2 p) {
    vec2 r = mix(vec2(.06, .009), vec2(.05, .068), uEyes.z);
    p.y += uEyes.w * .032 * (1. - p.x * p.x / (r.x * r.x));
    float a = length(p / r), b = length(p / (r * r));
    return a * (a - 1.) / max(b, 1e-4);
  }
  float mouth(vec2 p) {
    float s = p.x / uMouth.y, open = uMouth.x;
    p.y -= uMouth.z * (s * s - 1.);
    float drop = open * .095 * sqrt(max(0., 1. - s * s));
    p.y += drop * .5;
    float r = .0105, d = length(vec2(max(abs(p.x) - uMouth.y + r, 0.), max(abs(p.y) - drop * .5, 0.))) - r;
    if (drop > 0. && abs(p.y) < drop * .5) d = max(-r - (drop * .5 - abs(p.y)), abs(p.x) - uMouth.y);
    return d / sqrt(1. + sq(2. * uMouth.z * s / uMouth.y));
  }
  /** Distance to the edge of the carving, negative inside. x: eyes, y: mouth */
  float carving(vec2 p) {
    p -= FACE + uEyes.xy;
    return min(min(eye(p - vec2(-.125, 0.)), eye(p - vec2(.125, 0.))), mouth(p - vec2(uEyes.x * .15, -.082)));
  }
  float hollow(float d) { return .032 * (1.0 - smoothstep(-.013, .002, d)); }
`;

/**
 * What a photographer would do. The fire stands beside and a little behind him, so his face
 * would stay dark: for him alone its light is brought round to the front, close enough to
 * fall off across the stone, and a little paler. The side it does not reach gets a cool
 * fill, the undersides a glow from the lit sand, and every edge catches some sky.
 */
const KEY_LIGHT = new Vector3(-1.95, 0.9, 0.3); // from where he stands
const LIGHT_UNIFORMS = 'uniform vec3 uKey, uHemiSky, uMoonLight, uFireLight;';
const staged = (shader) => shader
  .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace('pointLight = pointLights[ i ];', `
    pointLight = pointLights[ i ];
    pointLight.position = (viewMatrix * vec4(uKey, 1.)).xyz;
    pointLight.color = pointLight.color.r * vec3(.5, .225, .09);`))
  .replace('#include <lights_fragment_end>', `
    irradiance += uMoonLight * vec3(1.2, 1., 1.05) * .8 * smoothstep(-.1, 1., dot(normal, vec3(.86, .3, .42)));
    irradiance += uFireLight * .01 * (1.0 - smoothstep(-1., .1, dot(normal, viewMatrix[1].xyz)));
    #include <lights_fragment_end>
    reflectedLight.indirectSpecular += uHemiSky * .22 * pow(1. - saturate(dot(normal, geometryViewDir)), 4.);`);

// Along a thin edge the normal turns so quickly that a pixel which only just touches it would
// overshoot and glitter. Centroid sampling keeps the normal inside the part that is covered.
const steady = (shader) => shader.replace(/#include <normal_pars_(vertex|fragment)>/, (_, stage) => ShaderChunk[`normal_pars_${stage}`].replace('varying vec3 vNormal', 'centroid varying vec3 vNormal'));

function stoneMaterial(light, tier) {
  const material = new MeshStandardMaterial({ roughness: 0.92 });
  material.defines.STEPS = [8, 10, 14][tier]; // how finely the carving is looked into
  const uniforms = { uEyes: { value: new Vector4(0, 0, 1, 0) }, uMouth: { value: new Vector4(0, 0.152, 0.062, 0) } };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, light);
    s.vertexShader = steady(s.vertexShader)
      .replace('#include <common>', `#include <common>
        attribute vec4 aPaint;
        varying vec4 vPaint;
        varying vec3 vSpot, vFlat, vToEye, vRight, vUp;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vPaint = aPaint; vSpot = position; vFlat = normal;
        mat3 turning = mat3(modelViewMatrix) * mat3(skinMatrix);
        vRight = turning[0]; vUp = turning[1];
        vToEye = transpose(turning) * -mvPosition.xyz;`);
    s.fragmentShader = staged(steady(s.fragmentShader))
      .replace('#include <common>', `#include <common>
        ${LIGHT_UNIFORMS}
        varying vec4 vPaint; // distance to an edge, distance into moss, part, is it the face
        varying vec3 vSpot, vFlat, vToEye, vRight, vUp;
        ${NOISE_GLSL}${PAINT_GLSL}${FACE_GLSL}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 p = vSpot + vPaint.z * vec3(3.7, 1.9, 5.3), side = abs(vFlat);
          vec2 st = side.x > .62 ? p.zy : side.y > .62 ? p.xz : p.xy; // each side is painted on its own
          float w = length(fwidth(vSpot));
          bool body = vPaint.z < .5;
          // an almost dry brush, dragged a little sideways, over the grain of the stone
          mat3 askew = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6); // so the noise shows no grid
          vec3 r = askew * p;
          float grain = mix(.5, .5 * vnoise(r * 150.) + .5 * vnoise(r * 331.), shown(.005, w));
          float bristle = .55 * vnoise(p * vec3(26., 52., 26.) + 3.) + .45 * mix(.5, vnoise((r + p * 3.) * vec3(18., 40., 18.)), shown(.006, w));

          // the ground: warm, pale, washed on in thin layers, freckled
          float layers = cloudy(p * 3.1 + 40.) * 9. + (bristle - .5) * .7, layer = floor(layers) + smoothstep(0., .16, fract(layers));
          vec3 c = mix(${hex('#cbc1aa')}, ${hex('#f0e9d6')}, smoothstep(.36, .68, cloudy(p * 1.5 + 4.) + (bristle - .5) * .14));
          c *= (.93 + .14 * grain) * (.82 + .04 * layer);
          c = mix(c, ${hex('#94846e')}, .32 * spatter(st + 21., .042, .75, w + .006) + .26 * spatter(st + 27., .021, .6, w + .003));
          float flank = body ? smoothstep(.5, .85, side.x) : 0.;
          c *= body ? mix(vec3(1.), vec3(.78, .85, .96), flank) : vec3(.76, .78, .82);

          // cool patches, dry-brushed at their edges. On the front they are where the concept
          // art has them: below the moss and low on the fire's side. The face stays clean.
          float patches = (fbm(p * 2.4 + 11.) - (body ? .58 : .5)) * 4.;
          if (vPaint.w > .5) {
            vec2 q = vSpot.xy;
            patches = max(1. - length((q - vec2(-.38, .86)) / vec2(.19, .26)), 1. - length((q - vec2(-.21, .33)) / vec2(.36, .27)));
            patches = max(patches, 1. - length((q - vec2(.02, .02)) / vec2(.3, .13))) + (fbm(p * 4.2 + 11.) - .47) * 1.5;
          }
          patches += (bristle - .5) * .42 + (grain - .5) * .34;
          float cool = smoothstep(-.03, .06, patches);
          c = mix(c, ${hex('#8c7c84')}, .5 * smoothstep(-.42, -.05, patches) * (1. - cool));
          c = mix(c, mix(${hex('#4c526a')}, ${hex('#737b93')}, vnoise(p * 6.)) * (.88 + .24 * grain), (.88 - .4 * flank) * cool);
          // spatter: loose drops all over, and a cloud of it beside his smile
          float drops = spatter(st + 3., .05, .34, w) + spatter(st + 8., .083, .2, w);
          float spray = .7 * smoothstep(.3, .55, vnoise(p * 3.1 + 20.) + .3 * vSpot.x);
          if (vPaint.w > .5) spray = max(spray, 1.25 * exp(-dot(vSpot.xy - vec2(.24, .5), (vSpot.xy - vec2(.24, .5)) * vec2(26., 12.))));
          float fine = spatter(st, .02, .5, w) + spatter(st + 13., .031, .5, w);
          c = mix(c, ${hex('#fffcf2')}, min(1., drops * min(1., spray * 1.5) + fine * spray) * (.95 - .5 * cool));
          // light scraped along the edges
          float wear = (1.0 - smoothstep(.003, .014, vPaint.x - .03 * (bristle - .42))) * smoothstep(.26, .5, vnoise(p * 13.));
          c = mix(c, ${hex('#f2ead8')}, .7 * wear);
          float h = .0011 * bristle + .0004 * grain;

          // under the moss it is dark and stained
          float lip = smoothstep(body ? -.11 : -.035, 0., vPaint.y + (body ? .05 : .02) * (bristle - .5));
          c = mix(c, c * ${hex('#6f8050')} * 1.6, .7 * lip);
          c *= 1. - .6 * smoothstep(body ? -.035 : -.02, 0., vPaint.y);
          // sand clings to whatever stands on it
          if (body) c *= mix(.6, 1., smoothstep(-.02, .3, vSpot.y));
          if (vPaint.z > 4.5) c *= mix(${hex('#8a6a55')} * .8, vec3(.9), smoothstep(-.01, .1, vSpot.y + .04 * (bristle - .5)));

          normal = emboss(normal, -vViewPosition, h, w);

          if (vPaint.w > .5) {
            vec2 q = vSpot.xy;
            float d = carving(q), aa = w * .6;
            if (d < .02) {
              // look into the carving along the line of sight
              vec2 slide = -vToEye.xy / max(vToEye.z, .2 * length(vToEye)), at = q;
              float z = 0., stepZ = .034 / float(STEPS), cutAt = hollow(d);
              for (int i = 0; i < STEPS; i++) {
                if (z >= cutAt) break;
                z += stepZ;
                at = q + slide * z;
                cutAt = hollow(carving(at));
              }
              float di = carving(at), e = .0012;
              vec2 g = vec2(carving(at + vec2(e, 0.)) - di, carving(at + vec2(0., e)) - di) / e;
              float steep = (hollow(di - e) - hollow(di)) / e;
              vec3 n = normalize(vec3(-g * steep, 1.));
              float in01 = (1.0 - smoothstep(-aa, aa, d));
              vec3 inside = mix(${hex('#25242e')}, ${hex('#66636f')}, smoothstep(.2, 2.2, steep)) * (.8 + .4 * grain);
              float rim = (1.0 - smoothstep(.0035, .0075 + aa, abs(d - .003)));
              c = mix(c, ${hex('#f3ead6')}, .8 * rim * (1. - in01));
              c = mix(c, inside, in01);
              vec3 N = normalize(cross(vRight, vUp));
              normal = normalize(mix(normal, normalize(vRight * n.x + vUp * n.y + N * n.z), (1.0 - smoothstep(-.002, .006, d))));
            }
          }
          diffuseColor.rgb = c;
        }`);
  };
  material.customProgramCacheKey = () => 'woulder stone';
  return material;
}

/** Moss, petals and stem. */
function softMaterial(light) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, light);
    s.vertexShader = steady(s.vertexShader)
      .replace('#include <common>', '#include <common>\nattribute float aMoss;\nvarying float vMoss;\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMoss = aMoss; vSpot = position;');
    s.fragmentShader = staged(steady(s.fragmentShader))
      .replace('#include <common>', `#include <common>\n${LIGHT_UNIFORMS}\nvarying float vMoss;\nvarying vec3 vSpot;\n${NOISE_GLSL}${PAINT_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `
        if (vMoss > .25) {
          // vColor: tone, how deep inside the edge. Painted in flat steps, dark to light.
          float rough = vnoise(vSpot * 70.) - .5, deep = smoothstep(0., 1., vColor.g + .3 * rough);
          float s = vColor.r * mix(.42, 1., sqrt(deep)) + .4 * (fbm(vSpot * 4.) - .5) + .16 * rough + .07 * smoothstep(.6, 1., vMoss);
          vec3 c = mix(${hex('#163528')}, ${hex('#3d7434')}, smoothstep(.36, .66, s));
          c = mix(c, ${hex('#769a3e')}, smoothstep(.74, .86, s));
          c = mix(c, ${hex('#afc25a')}, smoothstep(1.02, 1.14, s));
          diffuseColor.rgb = c * (.8 + .4 * vnoise(vSpot * 120.));
        } else diffuseColor.rgb = vColor;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vMoss > .55) normal *= faceDirection; // blades are lit like the cushion they grow on')
      // petals and the tips of the moss let light through from behind
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void lightThrough(const in IncidentLight l, vec3 pos, vec3 n, vec3 v, vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r) {
          RE_Direct_Physical(l, pos, n, v, cn, m, r);
          float side = dot(n, l.direction);
          float through = vMoss < .25 ? vColor.g * (.16 + .8 * max(-side, 0.)) : .5 * smoothstep(.6, 1., vMoss) * max(-side, 0.);
          r.directDiffuse += l.color * BRDF_Lambert(m.diffuseColor) * through;
        }
        #undef RE_Direct
        #define RE_Direct lightThrough`);
  };
  material.customProgramCacheKey = () => 'woulder soft';
  return material;
}

// ---------------------------------------------------------------------------------
// The performance. Every frame starts from standing still, the moods of the story are laid
// over that, and springs carry the stone there. So it has weight, it never jumps, and it
// can be scrubbed both ways.

/** Some numbers on damped springs. Solved exactly: no slow frame or leap can upset them. The first step goes all the way. */
class Spring {
  constructor(size, stiffness, damping) {
    this.at = new Float64Array(size);
    this.speed = new Float64Array(size);
    this.goal = new Float64Array(size);
    this.fade = stiffness * damping;
    this.swing = stiffness * Math.sqrt(1 - damping ** 2);
    this.fresh = true;
  }
  step(dt) {
    if (this.fresh) {
      this.fresh = false;
      this.at.set(this.goal);
      return;
    }
    const e = Math.exp(-this.fade * dt), c = e * Math.cos(this.swing * dt), s = (e * Math.sin(this.swing * dt)) / this.swing;
    for (let i = 0; i < this.at.length; i++) {
      const x = this.at[i] - this.goal[i], v = this.speed[i], pull = v + this.fade * x;
      this.at[i] = this.goal[i] + x * c + pull * s;
      this.speed[i] = v * c - (this.fade * pull + this.swing ** 2 * x) * s;
    }
  }
}

const v3 = (a) => new Vector3(...a);
const unit = (a) => v3(a).normalize();

/** A pose of a hand: where it is, how it is turned (its x and y axes), where the elbow is. */
const pose = (at, x, y, elbow) => {
  const X = unit(x), Z = X.clone().cross(v3(y)).normalize();
  const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(X, Z.clone().cross(X), Z));
  return { at: v3(at), turn, elbow: v3(elbow) };
};
/** ... of the fist: which way the stem points, which way the knuckles. */
const fist = (at, stem, knuckles, elbow) => pose(at, v3(stem).cross(v3(knuckles)).toArray(), stem, elbow);

// The open hand: position, fingers, palm, elbow.
const OPEN = {
  rest: pose([-0.36, 0.38, 0.5], [0.72, -0.6, 0.25], [0.25, 0.2, -0.95], [-0.72, 0.68, 0.36]),
  asleep: pose([-0.6, 0.18, 0.5], [0.42, -0.22, 0.85], [0.1, -1, -0.05], [-0.78, 0.34, 0.1]),
  seek: pose([-0.24, 1.13, 0.58], [0.93, -0.06, 0.2], [0, -0.75, -0.6], [-0.72, 0.82, 0.5]),
  hello: pose([-0.7, 1.16, 0.34], [-0.12, 1, 0.05], [0.25, 0, 1], [-0.64, 0.7, 0.18]),
  tell: pose([-0.62, 0.64, 0.44], [-0.72, 0.55, 0.42], [0.35, 0.72, 0.6], [-0.44, 0.34, 0.52]),
  think: pose([-0.13, 0.56, 0.5], [0.5, 0.86, 0.1], [0.3, -0.1, -1], [-0.4, 0.2, 0.52]),
  heart: pose([-0.24, 0.42, 0.5], [0.95, 0.2, 0.1], [0.1, 0, -1], [-0.7, 0.36, 0.36]),
  cheer: pose([-0.7, 1.46, 0.12], [-0.3, 1, 0.1], [0.35, 0.1, 1], [-0.62, 1, 0.04]),
  tickled: pose([-0.34, 0.46, 0.5], [0.9, 0.1, 0.3], [0.2, 0, -1], [-0.74, 0.46, 0.24]),
  under: pose([0, 0, 0], [0.32, -0.15, 0.95], [0, 1, 0.16], [-0.2, -0.6, -0.1]), // a block, seen from handOf()
};
// The hand with the flower: position, stem, knuckles, elbow.
const FIST = {
  rest: fist([0.62, 0.6, 0.38], [-0.02, 1, 0.1], [0.12, 0, 1], [0.56, 0.4, 0]),
  asleep: fist([0.52, 0.22, 0.44], [0.62, 0.75, 0.25], [-0.35, 0, 1], [0.7, 0.3, 0.04]),
  think: fist([0.64, 0.5, 0.32], [0.12, 1, 0.12], [0.1, 0, 1], [0.62, 0.34, -0.06]),
  brace: fist([0.68, 0.48, 0.3], [0.3, 1, 0.1], [0.1, 0, 1], [0.62, 0.42, -0.1]),
  offer: fist([0.55, 0.74, 0.88], [-0.04, 1, 0.24], [-0.16, 0, 1], [0.62, 0.52, 0.44]),
  cheer: fist([0.7, 1.42, 0.12], [0.3, 1, 0.12], [-0.1, 0, 1], [0.62, 1, -0.08]),
  tickled: fist([0.44, 0.6, 0.5], [0.3, 1, 0.2], [-0.4, 0, 1], [0.66, 0.44, 0.1]),
};

/** A hand and the forearm that follows it. `heel` is where they meet, `broad` the forearm's wide side. */
class Limb {
  constructor(hand, arm, { heel, broad, stiffness, damping }) {
    Object.assign(this, { hand, arm, heel: v3(heel), broad: v3(broad) });
    this.goal = { at: new Vector3(), turn: new Quaternion(), elbow: new Vector3() };
    this.reach = new Spring(3, stiffness, damping);
    this.bend = new Spring(3, 11, 0.8);
    this.thin = new Vector3();
    this.along = new Vector3();
    this.wide = new Vector3();
    this.basis = new Matrix4();
  }
  set({ at, turn, elbow }) {
    this.goal.at.copy(at);
    this.goal.turn.copy(turn);
    this.goal.elbow.copy(elbow);
  }
  blend({ at, turn, elbow }, k) {
    if (k < 0.001) return;
    this.goal.at.lerp(at, k);
    this.goal.turn.slerp(turn, k);
    this.goal.elbow.lerp(elbow, k);
  }
  /** Hands belong to the body: they turn and lean with it. */
  carry(lean) {
    this.goal.at.applyQuaternion(lean);
    this.goal.elbow.applyQuaternion(lean);
    this.goal.turn.premultiply(lean);
  }
  step(dt, lift) {
    const { hand, arm, reach, bend, thin, along, wide } = this;
    hand.quaternion.slerp(this.goal.turn, reach.fresh ? 1 : 1 - Math.exp(-14 * dt));
    this.goal.at.toArray(reach.goal);
    this.goal.elbow.toArray(bend.goal);
    reach.step(dt);
    bend.step(dt);
    hand.position.fromArray(reach.at);
    const wrist = arm.position.copy(this.heel).applyQuaternion(hand.quaternion).add(hand.position);
    along.fromArray(bend.at).sub(wrist).negate().normalize();
    wide.copy(this.broad).applyQuaternion(hand.quaternion);
    thin.crossVectors(along, wide).normalize();
    arm.quaternion.setFromRotationMatrix(this.basis.makeBasis(thin, along, wide.crossVectors(thin, along)));
    arm.position.addScaledVector(along, -0.012);
    hand.position.y += lift;
    arm.position.y += lift;
  }
}

/** 1 at `x = 0`, gone at `width` on both sides. */
const blip = (x, width) => 1 - smooth(0, width, Math.abs(x));
/** 1 between two moments, with soft ends. */
const during = (x, from, to) => smooth(from - 0.2, from, x) * (1 - smooth(to, to + 0.2, x));
const chance = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** 1 while the eyes are shut in a blink. Now and then he blinks twice. */
function blinking(t) {
  const n = Math.floor(t / 3.7), at = t - n * 3.7 - 1.2 - chance(n) * 1.8;
  return Math.max(blip(at, 0.09), chance(n + 9) > 0.7 ? blip(at - 0.3, 0.09) : 0);
}

export function create({ env, quality }) {
  const object = new Group();
  const { stones, greens } = sculpt(quality.tier);
  const bone = {};
  const bones = PARTS.map((name) => {
    const b = (bone[name] = new Bone());
    b.rotation.order = 'YXZ';
    object.add(b);
    return b;
  });
  bone.fist.add(bone.bloom);
  bone.bloom.position.copy(BLOOM);
  const skeleton = new Skeleton(bones, bones.map((b) => (b === bone.bloom ? new Matrix4().setPosition(BLOOM.clone().negate()) : new Matrix4())));
  const { uHemiSky, uMoonLight, uFireLight } = env.uniforms;
  const light = { uKey: { value: new Vector3() }, uHemiSky, uMoonLight, uFireLight };
  const stoneLook = stoneMaterial(light, quality.tier);
  for (const [geometry, material] of [[stones, stoneLook], [greens, softMaterial(light)]]) {
    const mesh = new SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new Matrix4());
    mesh.castShadow = true;
    mesh.receiveShadow = material === stoneLook; // the sun may shine through moss and petals
    mesh.frustumCulled = false;
    mesh.raycast = () => {}; // a poke finds the boxes below instead
    object.add(mesh);
  }
  const { uEyes, uMouth } = stoneLook.userData.uniforms;

  // Boxes are easier to hit than the true outline: himself, the flower, the free hand.
  for (const [part, size, middle] of [
    ['body', [1.04, 1.7, 0.9], [0, 0.6, 0.05]],
    ['fist', [0.36, 0.76, 0.4], [0.02, 0.11, 0]],
    ['openHand', [0.42, 0.3, 0.5], [0.08, -0.08, 0.02]],
  ]) {
    const box = new Mesh(new BoxGeometry(...size).translate(...middle));
    box.visible = false;
    bone[part].add(box);
  }

  const body = new Spring(7, 9, 0.62); // yaw, pitch, roll, x, y, z, stretch
  const gaze = new Spring(2, 22, 0.8);
  const sway = new Spring(2, 8, 0.22); // the flower on its stem
  const open = new Limb(bone.openHand, bone.openArm, { heel: [-0.1, -0.08, 0], broad: [0, 0, 1], stiffness: 13, damping: 0.72 });
  const grip = new Limb(bone.fist, bone.flowerArm, { heel: [0.02, -0.01, -0.15], broad: [0, 1, 0], stiffness: 11, damping: 0.66 });

  const UP = new Vector3(0, 1, 0), FRONT = new Vector3(0, 0, 1);
  const look = new Vector3(), under = { ...OPEN.under, at: new Vector3(), elbow: new Vector3() };
  const lean = new Quaternion(), turn = new Quaternion(), tilt = new Euler(0, 0, 0, 'YXZ');
  const m = {}; // the moods of this frame, 0..1
  let speaking, waving = 0, joy = 0;

  function readMoods(stage, dt) {
    const { t, p, talk, think, poke, layout: L, woulder: { awake, raise, offer, cheer } } = stage;
    m.awake = awake;
    m.asleep = 1 - smooth(0.2, 0.8, awake);
    m.start = smooth(0.17, 0.26, awake) * (1 - smooth(0.32, 0.55, awake));
    m.alert = smooth(0.3, 0.6, awake);
    m.raise = raise;
    m.offer = offer;
    m.talk = talk;
    m.poke = poke;
    m.laugh = smooth(0.12, 0.4, poke);
    m.load = Math.sin(Math.PI * smooth(0.7, 1, raise)); // the weight arrives, he gives a little, then pushes back

    // Letters come and go; the hands move with whole sentences.
    const words = talk > 0.05 ? 1 : 0;
    speaking = mix(speaking ?? words, words, 1 - Math.exp(-4 * dt));
    m.speak = speaking * m.alert;

    // Joy, from the story or because the gate came down: small hops, as if the beach were a drum.
    joy = stage.cheer ? 1 : Math.max(0, joy - dt * 0.7);
    stage.cheer = 0; // once is enough, and the next crash counts again
    m.cheer = Math.max(smooth(0.3, 1, cheer), smooth(0, 0.3, joy));
    const beat = (t * 1.9) % 1;
    m.air = m.cheer * 4 * beat * (1 - beat);
    m.land = m.cheer * (blip(beat, 0.16) + blip(beat - 1, 0.16));
    m.wonder = think * (1 - m.cheer) * m.alert;

    m.seek = m.alert * (1 - smooth(1.84, 1.94, p)); // a hand over his eyes: is that a boat?

    // One wave hello, and a few to say goodbye at the very end of the page.
    const hello = smooth(1.86, 1.98, p) * (1 - smooth(2.2, 2.36, p)), bye = smooth(L.end - 0.7, L.end - 0.3, p);
    waving = hello + bye > 0.02 ? waving + dt : 0;
    m.wave = Math.max(hello * (1 - smooth(2.6, 3.6, waving)), bye * (1 - smooth(2.6, 3.6, waving % 8))) * m.alert * (1 - m.wonder);
  }

  function poseBody(stage) {
    const { t, layout: L, pointer } = stage;
    // What he looks at: the eyes get there at once, then the whole block follows as far as it
    // will go. He likes to stand a little turned towards the fire.
    look.copy(stage.woulder.look).sub(object.position).applyAxisAngle(UP, -L.woulderYaw);
    const far = Math.hypot(look.x, look.z);
    const watch = smooth(3, 6, look.z) * m.alert; // looking at the visitor
    const showing = m.raise * watch * (1 - m.wonder), beat = t % 15;
    const above = showing * during(beat, 5, 6.5), aside = showing * during(beat, 10, 12); // a glance at the block, one at its memory
    const yaw = Math.atan2(look.x, look.z) * smooth(0.3, 1.2, far) * m.alert + 0.45 * m.wonder - 0.7 * aside;
    const pitch = Math.atan2(look.y - 0.95, far) * m.alert + 0.35 * m.wonder + 0.8 * above + 0.3 * aside;
    const breath = Math.sin(t * mix(1.5, 1.1, m.asleep)), idle = Math.sin(t * 0.61), idle2 = Math.sin(t * 0.97 + 1);

    const g = body.goal;
    g[0] = clamp(yaw * 0.8 - 0.27 * m.alert * (1 - 0.6 * m.offer), -0.85, 0.7) + 0.05 * m.laugh * Math.sin(t * 19);
    g[1] = -0.03 - 0.16 * clamp(pitch, -0.4, 0.9) + m.asleep * (0.09 + 0.02 * breath) + 0.13 * m.offer - 0.05 * m.raise - 0.1 * m.start - 0.09 * m.poke
      + 0.03 * m.speak * Math.sin(t * 6.3) - 0.03 * m.wonder;
    g[2] = 0.13 * m.asleep - 0.06 * m.raise + 0.06 * m.offer + 0.012 * idle + 0.006 * idle2 + 0.05 * m.wonder * Math.sin(t * 1.1)
      + 0.05 * m.laugh * Math.sin(t * 23) + 0.02 * m.speak * Math.sin(t * 3.1) + 0.03 * m.wave;
    g[3] = 0.012 * idle + 0.03 * m.raise - 0.02 * m.asleep;
    g[4] = 0.15 - 0.115 * m.asleep + 0.005 * breath + 0.07 * m.start - 0.03 * m.load + 0.36 * (Math.abs(g[1]) + Math.abs(g[2])) * (1 - 0.8 * m.asleep); // stone rocks on its edge
    g[5] = 0.04 * m.offer - 0.03 * m.start - 0.04 * m.poke;
    g[6] = 1 + breath * mix(0.006, 0.014, m.asleep) + 0.05 * m.start - 0.035 * m.load - 0.05 * m.poke;
    lean.setFromEuler(tilt.set(g[1] * 0.6, g[0] * mix(0.62, 1, Math.max(m.seek, m.wonder)), g[2] * 0.6));

    gaze.goal[0] = clamp((yaw - body.at[0]) * 0.1, -0.055, 0.055) * m.alert + 0.008 * idle2 * m.alert + 0.016 * pointer.x * watch;
    gaze.goal[1] = clamp(pitch * 0.05, -0.02, 0.035) * m.alert + 0.03 * m.wonder - 0.012 * m.asleep + 0.01 * pointer.y * watch;
  }

  function poseOpenHand({ t, layout: L }) {
    const { goal } = open;
    open.set(OPEN.rest);
    goal.at.y += 0.012 * Math.sin(t * 1.2);
    open.blend(OPEN.tell, 0.85 * m.speak * (1 - m.offer));
    goal.at.x += 0.05 * m.speak * Math.sin(t * 2.3);
    goal.at.y += 0.06 * m.speak * Math.sin(t * 3.1);
    open.blend(OPEN.heart, m.offer);
    open.blend(OPEN.think, m.wonder);
    open.blend(OPEN.seek, m.seek);
    open.blend(OPEN.hello, m.wave);
    goal.turn.premultiply(turn.setFromAxisAngle(FRONT, 0.32 * m.wave * Math.sin(t * 8.5)));
    goal.at.x += 0.06 * m.wave * Math.sin(t * 8.5 + 0.5);
    open.blend(OPEN.cheer, m.cheer);
    open.blend(OPEN.asleep, m.asleep);
    open.blend(OPEN.tickled, m.laugh);
    open.carry(lean);
    if (m.raise > 0.001) {
      handOf(L, under.at).sub(object.position).applyAxisAngle(UP, -L.woulderYaw);
      under.at.y += 0.018 * Math.sin(t * 1.3) - 0.05 * m.load;
      under.elbow.copy(OPEN.under.elbow).add(under.at);
      open.blend(under, m.raise);
      const round = Math.sin(Math.PI * m.raise); // out and around, not through his own head
      goal.at.x -= 0.34 * round;
      goal.at.z += 0.1 * round;
      goal.elbow.x -= 0.3 * round;
    }
  }

  function poseFist({ t }) {
    const { goal } = grip;
    grip.set(FIST.rest);
    goal.at.y += 0.012 * Math.sin(t * 1.2 + 2) + 0.03 * m.speak * Math.sin(t * 2.7 + 1);
    grip.blend(FIST.brace, m.raise);
    grip.blend(FIST.think, m.wonder);
    grip.blend(FIST.offer, m.offer);
    goal.at.z += 0.05 * m.offer * Math.sin(t * 1.4); // here, take it
    grip.blend(FIST.cheer, m.cheer);
    grip.blend(FIST.asleep, m.asleep);
    grip.blend(FIST.tickled, m.laugh * 0.7);
    grip.carry(lean);
  }

  function poseFace({ t }) {
    const wake = smooth(0.17, 0.25, m.awake) * (1 - blip(m.awake - 0.42, 0.05)) * (1 - blip(m.awake - 0.55, 0.05));
    const smiling = Math.max(m.laugh, m.cheer);
    const lids = wake * (1 - blinking(t) * m.alert) * (1 - smiling) * (1 - 0.35 * m.load);
    uEyes.value.set(gaze.at[0], gaze.at[1], lids * (1 + 0.1 * m.start), mix(1 - smooth(0.1, 0.5, lids), -1.25, smiling));
    mouth(0, 0.152, 0.062, 1);
    mouth(0.08 + 0.06 * Math.sin(t * 1.1), 0.05, 0.02, m.asleep);
    mouth(0, 0.075, 0.008, m.wonder);
    mouth(0, 0.162, 0.07, m.offer);
    mouth(0.5, 0.05, 0.004, m.start);
    mouth(Math.max(0.85 * m.talk, uMouth.value.x), 0.12, 0.05, m.speak * mix(0.4, 1, m.talk));
    mouth(0.85, 0.15, 0.066, smiling);
  }
  /** Blend towards a mouth: how far open, half its width, how much of a smile. */
  function mouth(gape, half, smile, k) {
    const v = uMouth.value;
    v.set(mix(v.x, gape, k), mix(v.y, half, k), mix(v.z, smile, k), 0);
  }

  function stepFoot(foot, side) {
    foot.position.set(side * (0.205 + 0.03 * m.raise + 0.01 * m.asleep), 0.07 * m.asleep + 0.2 * m.air, mix(0.15 + 0.02 * m.raise, 0.6, m.asleep) - side * 0.02);
    foot.rotation.set(-0.5 * m.asleep - 0.35 * m.air, side * (0.27 + 0.1 * m.raise) + body.at[0] * 0.4, 0);
  }

  // What lies on his head is a hat: it goes along with every nod, giggle and hop.
  const calm = [], still = new Matrix4(), moved = new Matrix4(), upright = new Quaternion(), size = new Vector3();
  function wearHats({ dt, blocks }) {
    const { at } = body;
    if (!blocks.some((b) => b.worn > 0)) { // how he stands when nothing is funny
      const k = m.laugh > 0 || m.cheer > 0 ? 0 : 1 - Math.exp(-2 * dt);
      at.forEach((v, i) => { calm[i] = mix(calm[i] ?? v, v, k); });
      return;
    }
    const [yaw, pitch, roll, x, y, z, tall] = calm, across = 1 / Math.sqrt(tall);
    object.updateMatrix();
    bone.body.updateMatrix();
    still.compose(look.set(x, y, z), upright.setFromEuler(tilt.set(pitch, yaw, roll)), size.set(across, tall, across)).premultiply(object.matrix).invert();
    moved.multiplyMatrices(object.matrix, bone.body.matrix).multiply(still);
    turn.multiplyQuaternions(object.quaternion, bone.body.quaternion).multiply(upright.premultiply(object.quaternion).invert());
    for (const b of blocks) {
      if (!b.worn) continue;
      b.pos.lerp(look.copy(b.pos).applyMatrix4(moved), b.worn);
      b.quat.premultiply(upright.identity().slerp(turn, b.worn));
    }
  }

  function update(stage) {
    const { t, dt, layout: L } = stage;
    object.position.copy(L.woulder);
    object.rotation.y = L.woulderYaw;
    light.uKey.value.copy(L.woulder).add(KEY_LIGHT);
    readMoods(stage, dt);
    poseBody(stage);
    poseOpenHand(stage);
    poseFist(stage);

    body.step(dt);
    gaze.step(dt);
    const b = body.at, tall = b[6] * (1 + 0.06 * m.air - 0.09 * m.land), across = 1 / Math.sqrt(tall);
    bone.body.rotation.set(b[1], b[0], b[2]);
    bone.body.position.set(b[3], b[4] + 0.24 * m.air, b[5]);
    bone.body.scale.set(across, tall, across);
    wearHats(stage);
    stepFoot(bone.footL, -1);
    stepFoot(bone.footR, 1);
    open.step(dt, 0.26 * m.air);

    const vx = grip.reach.speed[0], vz = grip.reach.speed[2];
    grip.step(dt, 0.26 * m.air);
    sway.goal[0] = 0.05 * Math.sin(t * 1.7) + 0.55 * m.asleep;
    sway.goal[1] = 0.05 * Math.sin(t * 1.3 + 1) - 0.25 * m.asleep;
    sway.speed[0] -= (grip.reach.speed[2] - vz) * 1.6; // the flower lags behind the hand
    sway.speed[1] += (grip.reach.speed[0] - vx) * 1.6;
    sway.step(dt);
    bone.bloom.rotation.set(sway.at[0], 0, sway.at[1]);

    poseFace(stage);
  }

  return { object, update, hit: object };
}
