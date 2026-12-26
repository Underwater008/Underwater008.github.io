// The figure as an object: one mesh of soft shapes, bent by hand in the vertex shader, and its shadow on the ground.
// Eight simple solids (head, trunk, arms, legs, shoes) follow the pose; every point of the figure and of the ground near it asks them
// how much of the window and of the room they hide. So all its shadows are exact and soft, without a shadow picture.
//
// The figure's own space: x to its right, y up, -z ahead, one unit tall, the ground at y = 0.
import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DstColorFactor, Matrix4, Mesh, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { linear } from '../kit.js';
import { look, shared } from '../look.js';
import { SOLIDS, solids } from './solids.js';

/** Where the joints are when it stands straight. */
export const rest = {
  hip: new Vector3(.055, .25, 0), waist: new Vector3(0, .29, 0), neck: new Vector3(0, .515, 0), shoulder: new Vector3(.098, .446, .004),
  ankle: new Vector3(0, .058, .014), leg: .192, arm: .178, head: .243, headUp: .242, hand: .036, toe: -.074, heel: .046,
};
const PAINTS = ['white', 'orange', 'navy', 'black'].map(linear), [WHITE, ORANGE, NAVY, BLACK] = [0, 1, 2, 3];
export const TRUNK = 0, CHEST = 1, HEAD = 2, EYES = 3, HANDS = 4, SHOES = 6, ARMS = 8, LEGS = 10; // bones 0..7, then four limbs; left is first
const SOLID = { head: 0, trunk: 1, arms: 2, legs: 4, shoes: 6 };

const parts = [];
/** A closed surface: at(u, v, out), u once around, v from one end to the other. ribs: how many ridges around, from v to v. */
function surface(at, around, along, { part, paint, solid, ribs = null, mirror = false, ring = false, open = false }) { // ring: closed in both directions; open: the far end is not a point but a hole that something else hides
  const position = [], normal = [], rib = [], index = [], p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), n = new Vector3(), middle = new Vector3(), e = 1e-3, row = around + 1;
  for (let j = 0; j <= along; j++) for (let i = 0; i <= around; i++) {
    const u = i / around, v = j / along, w = ring ? v : Math.min(Math.max(v, 3e-3), 1 - 3e-3);
    at(u, v, p); at(u + e, w, a); at(u - e, w, b); at(u, w + e, c); at(u, w - e, d);
    n.crossVectors(a.sub(b), c.sub(d)).normalize(); position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); middle.add(p);
    rib.push(ribs ? u * ribs.count * Math.PI * 2 : 0, ribs && v >= ribs.from && v <= ribs.to ? 1 : 0);
    if (i < around && j < along) { const k = j * row + i; if (j > 0 || ring) index.push(k, k + 1, k + row + 1); if (j < along - 1 || ring || open) index.push(k, k + row + 1, k + row); }
  }
  // normals away from the middle, triangles facing the way their normals do
  middle.multiplyScalar(3 / position.length); const at3 = (list, k, o) => o.fromArray(list, k * 3);
  let out = 0; for (let k = 0; k < position.length / 3; k++) out += at3(position, k, a).sub(middle).dot(at3(normal, k, b));
  if (out < 0) for (let k = 0; k < normal.length; k++) normal[k] *= -1; // holds for a ring too: its outer half is the larger one
  let facing = 0; for (let k = 0; k < index.length; k += 3) { at3(position, index[k], a); at3(position, index[k + 1], b).sub(a); at3(position, index[k + 2], c).sub(a); facing += b.cross(c).dot(at3(normal, index[k], d)); }
  if (facing < 0) for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2], index[k + 1]];
  parts.push({ position, normal, rib, index, part, paint, solid });
  if (mirror) {
    const flip = (list) => list.map((x, k) => (k % 3 ? x : -x)), back = index.slice(); for (let k = 0; k < back.length; k += 3) [back[k + 1], back[k + 2]] = [back[k + 2], back[k + 1]];
    parts.push({ position: flip(position), normal: flip(normal), rib, index: back, part: part + 1, paint, solid: solid + 1 });
  }
}
/** A smooth curve through rows of numbers: (v, k) → the k-th number at v = 0..1. Every row of the list becomes one ring of points. */
function curve(rows) {
  const n = rows.length - 1;
  return (v, k) => {
    const x = Math.min(Math.max(v, 0), 1) * n, i = Math.min(Math.floor(x), n - 1), t = x - i, p = rows[i][k], q = rows[i + 1][k], a = (q - (rows[i - 1] ?? rows[i])[k]) / (i ? 2 : 1), b = ((rows[i + 2] ?? rows[i + 1])[k] - p) / (i < n - 1 ? 2 : 1);
    return p * (2 * t ** 3 - 3 * t * t + 1) + a * (t ** 3 - 2 * t * t + t) + q * (3 * t * t - 2 * t ** 3) + b * (t ** 3 - t * t);
  };
}
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
/** An egg around a point: half axes, how full it is, a tilt around x, and how much of it there is, from below. */
const egg = (x, y, z, rx, ry, rz, { full = 1, tilt = 0, much = 1 } = {}) => (u, v, o) => {
  const a = u * TAU, b = v * Math.PI * much, w = sin(b) ** full, Y = -cos(b) * ry, Z = w * sin(a) * rz; o.set(x + w * cos(a) * rx, y + Y * cos(tilt) - Z * sin(tilt), z + Y * sin(tilt) + Z * cos(tilt));
};

function build() {
  const { head: R } = rest, middle = rest.neck.y + rest.headUp;
  // Head: a turned ball. Eyes: two black beads pressed into it, a little below its middle.
  surface(egg(0, middle, 0, R, R, R), 36, 24, { part: HEAD, paint: WHITE, solid: SOLID.head });
  for (const side of [-1, 1]) {
    const bead = egg(0, 0, -R * .986, .0195, .029, .011), turn = side * .36, tilt = -.10;
    surface((u, v, o) => { bead(u, v, o); const y = o.y * cos(tilt) - o.z * sin(tilt), z = o.y * sin(tilt) + o.z * cos(tilt); o.set(o.x * cos(turn) - z * sin(turn), middle + y, o.x * sin(turn) + z * cos(turn)); }, 12, 8, { part: EYES, paint: BLACK, solid: SOLID.head });
  }
  // Sweater: height, half width, half depth, how far the belly is forward. It puffs a little over its hem.
  const trunk = [
    [.2400, 0, 0, 0], [.2370, .058, .050, 0], [.2375, .108, .093, 0], [.2420, .1305, .1125, .001], [.2515, .1380, .1195, .002], [.2625, .1385, .1200, .002], [.2710, .1362, .1178, .002], [.2780, .1398, .1215, .003], [.2890, .1458, .1280, .005], [.3060, .1490, .1318, .006],
    [.3280, .1488, .1322, .007], [.3540, .1450, .1290, .006], [.3820, .1384, .1230, .005], [.4100, .1290, .1140, .003], [.4360, .1165, .1030, .001], [.4590, .1035, .0925, 0], [.4785, .0900, .0830, 0], [.4925, .0720, .0675, 0], [.4995, .0420, .0395, 0], [.5010, 0, 0, 0],
  ], t = curve(trunk);
  surface((u, v, o) => { const a = u * TAU, c = cos(a), s = sin(a), k = (Math.abs(c) ** 2.35 + Math.abs(s) ** 2.35) ** (-1 / 2.35); o.set(c * k * t(v, 1), t(v, 0), s * k * t(v, 2) - t(v, 3)); }, 34, trunk.length - 1, { part: TRUNK, paint: ORANGE, solid: SOLID.trunk, ribs: { count: 44, from: .11, to: .33 } });
  // Collar: a soft roll the head rests in.
  surface((u, v, o) => { const a = u * TAU, b = v * TAU, r = .0865 + cos(b) * .0255; o.set(cos(a) * r, .5015 + sin(b) * .0235, sin(a) * r * .96); }, 32, 9, { part: CHEST, paint: ORANGE, solid: SOLID.trunk, ribs: { count: 30, from: -1, to: 2 }, ring: true });
  // Trousers: the seat, hidden above by the sweater, and two short legs with a turned-up end.
  surface(egg(0, .243, 0, .117, .040, .101, { full: .8, much: .6 }), 20, 5, { part: TRUNK, paint: NAVY, solid: SOLID.trunk, open: true });
  limb([[0, 0], [0, .036], [.04, .056], [.16, .0615], [.36, .0610], [.58, .0590], [.78, .0580], [.86, .0572], [.885, .0585], [.90, .0606], [.95, .0613], [.99, .0600], [1.01, .0550], [1.01, 0]], rest.leg, 18, { part: LEGS, paint: NAVY, solid: SOLID.legs });
  // Sleeves with ribbed cuffs.
  limb([[-.16, 0], [-.14, .018], [-.08, .0335], [.04, .0440], [.22, .0480], [.42, .0500], [.60, .0516], [.72, .0514], [.785, .0490], [.815, .0456], [.845, .0470], [.90, .0486], [.955, .0476], [.99, .0430], [1, .034], [1, 0]], rest.arm, 18, { part: ARMS, paint: ORANGE, solid: SOLID.arms, ribs: { count: 16, from: .58, to: .90 } });
  // Hands: mittens, pointing down from the wrist, thumbs ahead. Without the part inside the cuff: a point of thin triangles there would sparkle through it.
  surface(egg(0, -.034, -.002, .0345, .057, .0425, { full: .86, much: .8 }), 16, 10, { part: HANDS, paint: WHITE, solid: SOLID.arms, mirror: true, open: true });
  surface(egg(.005, -.037, -.0385, .0155, .0300, .0155, { full: .9, tilt: .62 }), 10, 7, { part: HANDS, paint: WHITE, solid: SOLID.arms, mirror: true });
  // Shoes: round caps, broader at the toe.
  surface((u, v, o) => {
    const a = u * TAU, b = v * Math.PI, w = sin(b) ** (b < Math.PI / 2 ? .42 : .74), ahead = -sin(a); // ahead: 1 at the toe
    o.set(cos(a) * w * (.0445 + .0045 * ahead), (.5 - .5 * cos(b)) * (.0635 - .0095 * ahead * w), sin(a) * w * .0645 - .014);
  }, 20, 12, { part: SHOES, paint: BLACK, solid: SOLID.shoes, mirror: true });

  function limb(rows, long, around, options) { // rows: place along the limb 0..1, radius
    const c = curve(rows), add = (side) => {
      surface((u, v, o) => { const a = u * TAU, r = c(v, 1); o.set(cos(a) * r, c(v, 0) * long, sin(a) * r); }, around, rows.length - 1, { ...options, part: options.part + side, solid: options.solid + side });
      const { position } = parts.at(-1); for (let k = 1; k < position.length; k += 3) position[k] /= long;
    };
    add(0); add(1);
  }
}

function merged() {
  build();
  const count = parts.reduce((n, p) => n + p.position.length / 3, 0), position = new Float32Array(count * 3), normal = new Float32Array(count * 3), rib = new Float32Array(count * 2), kind = new Uint8Array(count * 4), index = [];
  let at = 0;
  for (const p of parts) {
    const n = p.position.length / 3; position.set(p.position, at * 3); normal.set(p.normal, at * 3); rib.set(p.rib, at * 2);
    for (let i = 0; i < n; i++) kind.set([p.part, p.paint, p.solid, 0], (at + i) * 4);
    for (const i of p.index) index.push(i + at); at += n;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setAttribute('aRib', new BufferAttribute(rib, 2)); g.setAttribute('aKind', new BufferAttribute(kind, 4)); g.setIndex(index);
  parts.length = 0; return g;
}

const asked = /* glsl */`uniform vec4 uSolid[${SOLIDS * 2}]; uniform vec3 uTint[${SOLIDS}]; uniform float uSeen; ${solids}`;

const vertexShader = /* glsl */`
attribute vec4 aKind; attribute vec2 aRib;
uniform mat4 uBone[8]; uniform vec4 uLimb[16]; uniform vec3 uPaint[4];
varying vec3 vP, vN, vKey, vColour, vRest; varying vec2 vRib; flat varying ivec2 vOwn;
void main() {
  int part = int(aKind.x + .5); vec3 p, n;
  if (part < 8) {
    mat4 m = uBone[part]; if (part == 0) { float w = smoothstep(.26, .45, position.y); m = uBone[0] * (1. - w) + uBone[1] * w; }
    p = (m * vec4(position, 1.)).xyz; n = mat3(m) * normal;
  } else {
    int i = (part - 8) * 4; vec3 a = uLimb[i].xyz, b = uLimb[i + 1].xyz, c = uLimb[i + 2].xyz; float t = position.y, thin = uLimb[i].w;
    vec3 along = normalize(mix(b - a, c - b, clamp(t, 0., 1.))), side = normalize(cross(along, uLimb[i + 3].xyz)), front = cross(side, along);
    p = mix(mix(a, b, t), mix(b, c, t), t) + (side * position.x + front * position.z) * thin; n = side * normal.x + along * normal.y + front * normal.z;
  }
  vP = p; vN = n; vRest = position; vRib = aRib; vOwn = ivec2(aKind.z + .5, part); vColour = uPaint[int(aKind.y + .5)];
  vKey = uKey * mat3(modelMatrix); // the window, in the figure's space
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;

const fragmentShader = /* glsl */`
uniform mat4 modelMatrix; varying vec3 vP, vN, vKey, vColour, vRest; varying vec2 vRib; flat varying ivec2 vOwn;
${asked}
void main() {
  vec3 n = normalize(vN), key = normalize(vKey), colour = vColour; vec4 at = modelMatrix * vec4(vP, 1.); float seen = uSeen * PLANET(at.xyz + normalize(mat3(modelMatrix) * n) * .05), open = 1., sunny = seen; vec3 bounce = vec3(0.);
  // ribs of the collar, the cuffs and the hem, as long as they are wider than a pixel or two
  float fine = (1. - smoothstep(.9, 2.2, fwidth(vRib.x))) * vRib.y, wave = cos(vRib.x);
  if (fine > .001) {
    vec3 px = dFdx(vP), py = dFdy(vP), a = cross(py, n), b = cross(n, px); float det = dot(px, a), h = wave * .0024 * fine;
    n = normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b)); colour *= 1. - .16 * fine * (.5 - .5 * wave);
  }
  for (int i = 0; i < ${SOLIDS}; i++) {
    if (i == vOwn.x) continue; vec4 a = uSolid[i * 2], b = uSolid[i * 2 + 1];
    float room = hidesRoom(vP, n, a, b) * .92; open *= 1. - room; bounce += uTint[i] * room * .34;
    seen *= 1. - hidesWindow(vP, key, a, b);
  }
  open *= 1. - .55 * exp(-max(vP.y, 0.) * 9.) * (.5 - .5 * n.y); // close above the ground, facing it
  float below = .5 - .5 * n.y; bounce += vec3(.215, .140, .082) * below * below * open * mix(.4, 1., sunny); // the sunny floor shines back up, warm
  vec3 world = normalize(mat3(modelMatrix) * n), away = normalize(cameraPosition - at.xyz);
  vec3 c = lit(colour, world, seen, open, bounce) + sheen(world, away, seen, open) * (vOwn.x == 0 ? 1. : .5);
  float edge = 1. - max(dot(world, away), 0.); if (vOwn.x == 1 || vOwn.y == 8 || vOwn.y == 9) c += colour * edge * edge * edge * .20 * open; // the wool of the sweater catches light at its rim
  if (vOwn.y == 3) c += pow(max(dot(world, normalize(uKey + away)), 0.), 60.) * .55 * seen; // eyes are wet
  gl_FragColor = vec4(finish(c), 1.);
}`;

/** The same solids, seen from the ground: a cloth that lies on it and only darkens. It reaches as far as the shadow falls in the view that is being drawn. */
const LONG = 22, WIDE = 14, POINTS = (LONG + 1) * (WIDE + 1), REACH = 2.15, BREADTH = 1.56, SHIFT = .44;
const shadowVertex = /* glsl */`
uniform vec4 uHeight[${Math.ceil(POINTS / 4)}]; uniform vec4 uCloth; varying vec3 vP, vKey; varying vec2 vEdge;
void main() {
  vec2 a = (uv.x - .5) * ${REACH} * uCloth.xy + (uv.y - .5) * ${BREADTH} * vec2(-uCloth.y, uCloth.x) + uCloth.zw;
  vP = vec3(a.x, uHeight[gl_VertexID >> 2][gl_VertexID & 3], a.y); vEdge = uv; vKey = uKey * mat3(modelMatrix);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP + vec3(0., .006, 0.), 1.);
}`;
const shadowFragment = /* glsl */`
uniform mat4 modelMatrix; varying vec3 vP, vKey; varying vec2 vEdge; uniform vec3 uGround;
${asked}
void main() {
  vec3 key = normalize(vKey), n = vec3(0., 1., 0.), bounce = vec3(0.); float seen = 1., open = 1., sun = uSeen * PLANET((modelMatrix * vec4(vP, 1.)).xyz);
  for (int i = 0; i < ${SOLIDS}; i++) {
    vec4 a = uSolid[i * 2], b = uSolid[i * 2 + 1]; float room = hidesRoom(vP, n, a, b) * .94;
    open *= 1. - room; bounce += uTint[i] * room * .16; seen *= 1. - hidesWindow(vP, key, a, b);
  }
  vec2 e = min(vEdge, 1. - vEdge); float whole = smoothstep(0., .12, e.x) * smoothstep(0., .16, e.y);
  whole *= smoothstep(.90, .98, abs(normalize(cross(dFdx(vP), dFdy(vP)) + vec3(0., 1e-9, 0.)).y)); // not where the cloth hangs down from an edge
  seen = mix(1., seen, whole); open = mix(1., open, whole);
  vec3 with = finish(lit(uGround, uUp, seen * sun, open, bounce * whole)), without = finish(lit(uGround, uUp, sun, 1., vec3(0.)));
  gl_FragColor = vec4(clamp(with / max(without, 1e-3), 0., 1.), 1.);
}`;

/** height(x, z): how high the ground is there, in the figure's space. shade: the planet's own shadows, { uniforms, glsl: float planetSeen(vec3 world) }. */
export function createBody(height = () => 0, shade = null) {
  const sun = shade ? `${shade.glsl}\n#define PLANET(world) planetSeen(world)\n` : '#define PLANET(world) 1.\n';
  const bones = Array.from({ length: 8 }, () => new Matrix4()), limbs = Array.from({ length: 16 }, () => new Vector4()), solid = Array.from({ length: SOLIDS * 2 }, () => new Vector4()), up = { value: new Vector3(0, 1, 0) }, seen = { value: 1 };
  const tint = [WHITE, ORANGE, ORANGE, ORANGE, NAVY, NAVY, BLACK, BLACK].map((i) => new Vector3(PAINTS[i].r, PAINTS[i].g, PAINTS[i].b));
  const own = { ...shared, ...shade?.uniforms, uUp: up, uSolid: { value: solid }, uTint: { value: tint }, uSeen: seen };
  const mesh = new Mesh(merged(), new ShaderMaterial({ uniforms: { ...own, uBone: { value: bones }, uLimb: { value: limbs }, uPaint: { value: PAINTS } }, vertexShader: `uniform vec3 uKey;${vertexShader}`, fragmentShader: look + sun + fragmentShader }));

  const cloth = new BufferGeometry(), uv = new Float32Array(POINTS * 2), index = [], heights = new Float32Array(Math.ceil(POINTS / 4) * 4), lie = new Vector4(), ground = linear('ground');
  for (let k = 0; k < POINTS; k++) { const i = k % (LONG + 1), j = (k - i) / (LONG + 1); uv.set([i / LONG, j / WIDE], k * 2); if (i < LONG && j < WIDE) index.push(k, k + LONG + 2, k + 1, k, k + LONG + 1, k + LONG + 2); }
  cloth.setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 3), 3)); cloth.setAttribute('uv', new BufferAttribute(uv, 2)); cloth.setIndex(index);
  const shadow = new Mesh(cloth, new ShaderMaterial({
    uniforms: { ...own, uGround: { value: new Vector3(ground.r, ground.g, ground.b) }, uHeight: { value: heights }, uCloth: { value: lie } }, vertexShader: `uniform vec3 uKey;${shadowVertex}`, fragmentShader: look + sun + shadowFragment,
    blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mesh.frustumCulled = shadow.frustumCulled = false; shadow.renderOrder = 1;

  const tmp = new Vector3(), turn = new Matrix4();
  const before = (_, __, ___, ____, material) => { up.value.setFromMatrixColumn(mesh.matrixWorld, 1).normalize(); material.uniformsNeedUpdate = true; };
  mesh.onBeforeRender = before;
  shadow.onBeforeRender = (...all) => {
    before(...all); tmp.copy(shared.uKey.value).transformDirection(turn.copy(shadow.matrixWorld).invert()); // away from the window
    const l = Math.hypot(tmp.x, tmp.z), c = l > 1e-3 ? -tmp.x / l : 1, s = l > 1e-3 ? -tmp.z / l : 0; lie.set(c, s, c * SHIFT, s * SHIFT);
    for (let k = 0; k < POINTS; k++) { const a = (uv[k * 2] - .5) * REACH, b = (uv[k * 2 + 1] - .5) * BREADTH; heights[k] = height(a * c - b * s + lie.z, a * s + b * c + lie.w); }
  };
  return {
    mesh, shadow, bones, limbs, solid, seen, triangles: mesh.geometry.index.count / 3 + LONG * WIDE * 2,
    /** After the pose is set: the solids follow it. */
    settle() {
      const at = (i, v, r) => solid[i].set(v.x, v.y, v.z, r);
      tmp.set(0, rest.neck.y + rest.headUp, 0).applyMatrix4(bones[HEAD]); at(0, tmp, rest.head * .985); at(1, tmp, rest.head * .985);
      tmp.set(0, .415, -.002).applyMatrix4(bones[CHEST]); at(2, tmp, .112); tmp.set(0, .335, -.005).applyMatrix4(bones[TRUNK]); at(3, tmp, .112);
      for (let i = 0; i < 2; i++) {
        at(4 + i * 2, limbs[i * 4], .043); tmp.set(0, -.045, 0).applyMatrix4(bones[HANDS + i]); at(5 + i * 2, tmp, .043);
        at(8 + i * 2, limbs[8 + i * 4], .056); at(9 + i * 2, limbs[10 + i * 4], .056);
        tmp.set(0, .030, rest.heel - .033).applyMatrix4(bones[SHOES + i]); at(12 + i * 2, tmp, .033); tmp.set(0, .027, rest.toe + .033).applyMatrix4(bones[SHOES + i]); at(13 + i * 2, tmp, .033);
      }
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); cloth.dispose(); shadow.material.dispose(); },
  };
}
