// A hearth: a ring of stones somebody carried here once, old ash, charred ends; and the branches when they are laid.
import { BufferAttribute, BufferGeometry, Group, IcosahedronGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { look, shared } from '../look.js';
import { grainTexture } from './grain.js';

const STONES = 10, DEG = Math.PI / 180;
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A stone: a ball cut by planes and worn round again. */
function stone(random, long, high, wide, detail = 6) {
  const g = mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), p = g.getAttribute('position'), d = new Vector3(), cuts = [];
  for (let i = 0; i < 13; i++) cuts.push({ n: new Vector3(random() - .5, (random() - .5) * 1.1, random() - .5).normalize(), h: .56 + .34 * random() });
  const a = random() * 9, b = random() * 9;
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); let sum = 0; for (const c of cuts) { const k = d.dot(c.n); if (k > .05) sum += Math.exp(-34 * c.h / k); }
    const cut = Math.min(1.02, -Math.log(sum + Math.exp(-34)) / 34), chip = Math.sin(d.x * 9.1 + a) * Math.sin(d.z * 8.3 + b) * Math.sin(d.y * 8.7 + a), r = .16 + .84 * cut + .030 * Math.sin(d.x * 4.1 + a) * Math.sin(d.z * 3.7 + b) + .022 * chip;
    p.setXYZ(i, d.x * r * long, d.y * r * high, d.z * r * wide);
  }
  g.computeVertexNormals(); return g;
}
/** A branch from a to b, bent, with knots, thinner at the end. */
function branch(random, a, b, thick) {
  const RINGS = 13, SIDES = 9, from = new Vector3(...a), to = new Vector3(...b), axis = to.clone().sub(from), length = axis.length(); axis.divideScalar(length);
  const s = new Vector3(0, 1, 0).cross(axis).normalize(), u = axis.clone().cross(s), pos = [], along = [], index = [], bow = (random() - .5) * .05, bow2 = (random() - .5) * .04, o = random() * 9, knots = [random() * .8 + .1, random() * .8 + .1];
  const ring = (t, r, cap) => {
    for (let k = 0; k <= SIDES; k++) {
      const f = k / SIDES * 2 * Math.PI, knot = knots.reduce((sum, at, i) => sum + Math.exp(-(((t - at) / .035) ** 2)) * Math.max(0, Math.cos(f - o - i * 2)) * .55, 0), q = r * (1 + .10 * Math.sin(f * 3 + o + t * 7) + .07 * Math.sin(f * 2 + t * 19) + knot);
      const c = from.clone().addScaledVector(axis, t * length + (cap ? .004 * Math.sin(f * 2 + o) : 0)).addScaledVector(s, Math.sin(t * 3.1 + o) * bow + Math.cos(f) * q).addScaledVector(u, Math.sin(t * 5.3) * bow2 + Math.sin(f) * q);
      pos.push(c.x, c.y, c.z); along.push(t, cap ? 1 : 0, f);
    }
  };
  ring(0, 0, 1); ring(0, thick * .97, 1); for (let i = 0; i < RINGS; i++) { const t = i / (RINGS - 1); ring(t, thick * (1.08 - .38 * t), 0); } ring(1, thick * .69, 1); ring(1, 0, 1);
  const all = RINGS + 4; for (let i = 0; i < all - 1; i++) for (let k = 0; k < SIDES; k++) { const n = i * (SIDES + 1) + k, m = n + SIDES + 1; index.push(n, n + 1, m, n + 1, m + 1, m); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('along', new BufferAttribute(new Float32Array(along), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const tag = (g, name, size, value) => { const n = g.getAttribute('position').count, a = new Float32Array(n * size); for (let i = 0; i < n; i++) a.set(value, i * size); g.setAttribute(name, new BufferAttribute(a, size)); return g; };

let kept = null;
/** All shapes, once; every hearth uses them, turned another way. */
function shapes() {
  if (kept) return kept; const random = dice(4711), ring = [], stones = [], wood = [];
  for (let i = 0, a = 0; i < STONES; i++) {
    a += 360 / STONES * (.86 + .28 * random()); const big = .105 + .055 * random(), out = .435 + .045 * random(), x = Math.sin(a * DEG) * out, z = Math.cos(a * DEG) * out;
    const g = stone(random, big * (1.02 + .3 * random()), big * (.74 + .28 * random()), big * (.86 + .2 * random())); g.rotateZ((random() - .5) * .5); g.rotateX((random() - .5) * .4); g.rotateY(a * DEG + (random() - .5) * .7); g.translate(x, big * .40, z);
    tag(g, 'place', 3, [x, z, i]); tag(g, 'kind', 2, [random(), 0]); ring.push([x, z, big * 1.02]); stones.push(g);
  }
  for (let i = 0; i < 16; i++) { // charred ends from another day
    const a = random() * 6.28, r = .24 * Math.sqrt(random()), big = .012 + .016 * random(), g = stone(random, big * 1.6, big * .8, big, 1); g.rotateY(random() * 6); g.translate(Math.sin(a) * r, .018 + big * .3, Math.cos(a) * r); tag(g, 'place', 3, [0, 0, -1]); tag(g, 'kind', 2, [random(), 1]); stones.push(g);
  }
  for (const [a, b, r] of [[[-.05, .02, .16], [.21, .05, .30], .021], [[.10, .018, -.19], [-.12, .03, -.27], .018]]) { const g = branch(random, a, b, r); g.deleteAttribute('along'); tag(g, 'place', 3, [0, 0, -1]); tag(g, 'kind', 2, [random(), 1]); stones.push(g); }
  [[[-.31, .045, .07], [.28, .050, -.05], .027], [[-.09, .058, -.30], [.11, .096, .28], .025], [[.27, .035, .20], [-.11, .275, -.07], .022], [[-.28, .040, .19], [.10, .255, -.06], .020], [[.05, .040, -.33], [-.01, .300, .08], .023], [[-.33, .055, -.15], [.13, .190, .05], .017]]
    .forEach(([a, b, r], i) => wood.push(tag(branch(random, a, b, r), 'place', 3, [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2, i])));
  const plain = (g) => { const it = g.index ? g : mergeVertices(g); return it; };
  const RINGS = 26, ROUND = 56, disc = new BufferGeometry(), at = [0, 0, 0], index = [];
  for (let r = 1; r <= RINGS; r++) for (let k = 0; k < ROUND; k++) { const l = 1.35 * (r / RINGS) ** 1.25, a = k / ROUND * 2 * Math.PI; at.push(Math.sin(a) * l, 0, Math.cos(a) * l); }
  for (let k = 0; k < ROUND; k++) index.push(0, 1 + k, 1 + (k + 1) % ROUND);
  for (let r = 0; r < RINGS - 1; r++) for (let k = 0; k < ROUND; k++) { const a = 1 + r * ROUND + k, b = 1 + r * ROUND + (k + 1) % ROUND; index.push(a, a + ROUND, b, b, a + ROUND, b + ROUND); }
  disc.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); disc.setIndex(index);
  return (kept = { ring, stones: mergeGeometries(stones.map(plain)), wood: mergeGeometries(wood), disc });
}

const own = /* glsl */`
  uniform sampler3D uGrain; uniform vec3 uBase; uniform vec2 uTurn; uniform float uHeat, uPower;
  /** Light of this fire on things close to it: from the flame alone, so that their backs stay dark. */
  vec3 ownLight(vec3 p, vec3 n) { float sum = 0.; for (int i = 0; i < 3; i++) { vec3 to = uBase + vec3(0., .14 + .22 * float(i), 0.) - p; float q = dot(to, to); sum += max(dot(n, to) / sqrt(q + 1e-4) * .9 + .1, 0.) / (.16 + q); } return vec3(1., .34, .080) * sum * uPower * .62; }
  vec3 mirrored(vec3 p, vec3 n, float gloss) { vec3 v = normalize(cameraPosition - p), r = reflect(-v, n); r.y = max(r.y, .02); float f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.); return skyFrom(normalize(r)) * min(f, .7) * gloss; }`;

export function createHearth(land) {
  const { ring, stones, wood, disc } = shapes(), group = new Group(), lifts = new Float32Array(STONES), laid = new Float32Array(6), floor = disc.clone();
  const uniforms = { ...shared, uGrain: { value: grainTexture() }, uBase: { value: new Vector3() }, uTurn: { value: [1, 0] }, uHeat: { value: 0 }, uPower: { value: 0 }, uBurnt: { value: 0 }, uLift: { value: lifts }, uLaid: { value: laid }, uFrom: { value: .34 }, uShow: { value: 0 }, uRing: { value: ring.map((r) => new Vector3(...r)) } };
  const turned = 'vec3 turned(vec3 v) { return vec3(v.x * uTurn.x + v.z * uTurn.y, v.y, v.z * uTurn.x - v.x * uTurn.y); }';

  const rocks = new Mesh(stones, new ShaderMaterial({
    uniforms, vertexShader: `attribute vec3 place; attribute vec2 kind; uniform vec3 uBase; uniform vec2 uTurn; uniform float uLift[${STONES}], uShow; varying vec3 vWorld, vNormal2, vAt; varying vec2 vKind; ${turned}
      void main() { vAt = position; vKind = kind; vNormal2 = turned(normal); vec3 p = turned(position); int i = int(place.z + .5); if (place.z >= 0.) p.y += uLift[i]; p.y -= (1. - uShow) * .3; vWorld = uBase + p; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }`,
    fragmentShader: `${look} ${own} varying vec3 vWorld, vNormal2, vAt; varying vec2 vKind;
      void main() {
        vec3 q = vAt + vKind.x * 3.7, n = normalize(vNormal2); vec4 a = texture(uGrain, q * 1.3), b = texture(uGrain, q * 4.1), c = texture(uGrain, q * 11.);
        vec4 e = texture(uGrain, q * 27.); float pit = smoothstep(.40, .26, c.b * .6 + e.r * .4), crack = smoothstep(.030, .0, abs(b.r - .5 + (c.g - .5) * .22)) * step(.45, a.b);
        n = normalize(n + (vec3(b.r, b.g, a.g) - .5) * .70 + (vec3(c.r, c.b, c.g) - .5) * .80 + (vec3(e.r, e.b, e.g) - .5) * .45);
        vec3 rock = mix(vec3(.021, .022, .024), vec3(.066, .063, .058), smoothstep(.25, .75, vKind.x + (a.r - .5) * .6)) * (.45 + 1.1 * b.b) * (.60 + .8 * c.a) * (1. - .55 * pit) * (1. - .75 * crack);
        rock = mix(rock, vec3(.120, .124, .108), smoothstep(.57, .66, c.r * .45 + b.g * .35 + a.b * .20) * .55 * smoothstep(.0, .6, n.y)); // lichen
        vec2 in_ = -vAt.xz / max(length(vAt.xz), 1e-3); float foot = smoothstep(.0, .085, vAt.y + .012), inner = dot(vec2(vNormal2.x * uTurn.x - vNormal2.z * uTurn.y, vNormal2.z * uTurn.x + vNormal2.x * uTurn.y), in_);
        rock *= 1. - .80 * smoothstep(-.05, .75, inner + (a.g - .5) * .9) * smoothstep(.55, .25, length(vAt.xz) - .1); // soot
        float moss = smoothstep(.52, .62, a.b * .55 + a.r * .45 + .10 * n.y) * smoothstep(.35, .8, n.y) * (1. - smoothstep(-.3, .3, inner)) * step(.5, fract(vKind.x * 7.3)); rock = mix(rock, vec3(.150, .158, .032) * (.55 + .9 * c.r), moss * .9);
        if (vKind.y > .5) { rock = vec3(.0105, .010, .0098) * (.6 + b.b); foot = .8; }
        float ao = (.22 + .78 * foot) * (.62 + .38 * smoothstep(-.6, .5, n.y)), wet = smoothstep(.40, .62, a.g + .12 * n.y) * (1. - moss) * (1. - vKind.y) * (1. - uHeat * .8);
        vec3 light = rock * (daylight(n) * ao + ownLight(vWorld, n) * (.45 + .55 * foot)) + mirrored(vWorld, normalize(mix(n, normalize(vNormal2), .35)), (.08 + .62 * wet) * ao * (1. - .6 * pit)) * smoothstep(-.2, .5, n.y);
        float glow = vKind.y * uHeat * smoothstep(.50, .72, b.r + .10 * sin(uTime * .9 + vAt.x * 60.)); light += vec3(1., .17, .018) * glow * 1.6;
        gl_FragColor = vec4(finish(throughAir(scanned(light, cameraPosition, vWorld, 0.), cameraPosition, vWorld)), 1.);
      }`,
  }));

  const sticks = new Mesh(wood, new ShaderMaterial({
    uniforms, vertexShader: `attribute vec3 place, along; uniform vec3 uBase; uniform vec2 uTurn; uniform float uLaid[6], uShow, uFrom; varying vec3 vWorld, vNormal2, vAt, vAlong; varying float vWhich; ${turned}
      void main() { vAt = position; vAlong = along; vWhich = place.z; float l = uLaid[int(place.z + .5)], up = (1. - l) * uFrom; vec3 p = position; float tilt = (1. - l) * uFrom * 1.5; p.y += up + (p.x - place.x) * tilt; vNormal2 = turned(normal); vWorld = uBase + turned(p); gl_Position = l > .001 ? projectionMatrix * viewMatrix * vec4(vWorld, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: `${look} ${own} uniform float uBurnt; varying vec3 vWorld, vNormal2, vAt, vAlong; varying float vWhich;
      void main() {
        vec3 q = vec3(vAlong.x * 1.1 + vWhich * .37, cos(vAlong.z) * .13 + vWhich * .21, sin(vAlong.z) * .13), n = normalize(vNormal2); vec4 a = texture(uGrain, q * vec3(1.2, 3., 3.)), b = texture(uGrain, q * vec3(2.1, 11., 11.)), c = texture(uGrain, vAt * 7.);
        n = normalize(n + (vec3(b.r, b.g, a.g) - .5) * .8); vec3 bark = mix(vec3(.040, .034, .028), vec3(.115, .094, .070), smoothstep(.30, .72, b.r * .6 + a.r * .4)); bark = mix(bark, vec3(.20, .155, .098) * (.7 + .5 * c.r), vAlong.y);
        float in_ = 1. - smoothstep(.03, .30, length(vAt.xz) + (c.g - .5) * .16 - .05 * step(vAt.y, .09)), char_ = smoothstep(.42, .60, in_ * .55 + uBurnt * .55 + (a.g - .5) * .35) * step(.02, uBurnt);
        vec3 col = mix(bark, vec3(.0095, .009, .009) * (.6 + b.b), char_); float low = smoothstep(.0, .09, vAt.y + n.y * .03), ao = (.35 + .65 * low) * (1. - .45 * in_);
        vec3 light = col * (daylight(n) * ao + ownLight(vWorld, n)) + mirrored(vWorld, n, .10 * ao * (1. - char_));
        float crack = smoothstep(.54, .66, c.b * .5 + b.g * .5) * char_, front = smoothstep(.0, .5, char_) * smoothstep(1., .6, char_); // embers in the cracks, and where the fire is eating on
        light += vec3(1., .20, .022) * uHeat * (crack * (1.1 + 1.6 * smoothstep(.12, .02, vAt.y)) + front * 1.3) * (.8 + .2 * sin(uTime * 1.3 + vAt.x * 30. + vWhich * 2.));
        gl_FragColor = vec4(finish(throughAir(scanned(light, cameraPosition, vWorld, 0.), cameraPosition, vWorld)), 1.);
      }`,
  }));

  // ash, soot, and the shadows the stones throw: laid over the ground of the land
  const ash = new Mesh(floor, new ShaderMaterial({
    uniforms, transparent: true, premultipliedAlpha: true, blending: 5, blendSrc: 201, blendDst: 205, blendEquation: 100, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: `attribute float lift; uniform vec3 uBase; uniform vec2 uTurn; varying vec3 vWorld; varying vec2 vAt; ${turned}
      void main() { vAt = position.xz; vec3 p = turned(position); p.y = lift + .012; vWorld = uBase + p; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }`,
    fragmentShader: `${look} ${own} uniform vec3 uRing[${STONES}]; uniform float uShow; varying vec3 vWorld; varying vec2 vAt;
      void main() {
        float r = length(vAt); vec4 a = texture(uGrain, vec3(vAt * 1.1, .2)), b = texture(uGrain, vec3(vAt * 3.6, .6)), c = texture(uGrain, vec3(vAt * 9.5, .9));
        float ao = 1., throw_ = 0.; vec2 way = vAt / max(r, 1e-3);
        for (int i = 0; i < ${STONES}; i++) { vec2 to = vAt - uRing[i].xy; float d = length(to) - uRing[i].z * .86; ao *= 1. - .72 * exp(-max(d, 0.) / .038);
          float away = dot(vAt, normalize(uRing[i].xy)), off = abs(dot(vAt, vec2(-uRing[i].y, uRing[i].x)) / max(length(uRing[i].xy), 1e-3)), wide = uRing[i].z * .80 * away / .44; throw_ = max(throw_, smoothstep(wide * 1.25, wide * .55, off) * smoothstep(.46, .54, away) * smoothstep(1.02, .66, away)); }
        float edge = r + (a.r - .5) * .26 + (b.g - .5) * .10, ashy = smoothstep(.40, .30, edge), soot = smoothstep(.98, .40, edge) * .55;
        vec3 n = normalize(vec3((b.r - .5) * .9 + (c.r - .5) * .7, 1., (b.b - .5) * .9 + (c.g - .5) * .7)); vec3 col = mix(vec3(.013, .0125, .012), vec3(.088, .086, .082) * (.55 + .9 * b.r) * (.7 + .6 * c.r), smoothstep(.30, .62, a.g * .45 + b.r * .55 + (c.g - .5) * .25) * ashy);
        col = mix(col, vec3(.009), smoothstep(.60, .66, c.b * .55 + b.g * .45) * .85);
        vec3 light = col * (daylight(n) * ao + ownLight(vWorld, n) * mix(1., ao, .6)); float hot = smoothstep(.52, .70, b.b * .55 + c.g * .45 + .06 * sin(uTime * .8 + vAt.x * 25.)) * smoothstep(.27, .08, r); light += vec3(1., .19, .02) * hot * uHeat * 2.4;
        float cover = max(ashy, soot) * uShow, dark = (1. - ao * mix(1., .75, soot)) * uShow; dark = max(dark, throw_ * .62 * min(uPower, 1.) * uShow);
        float all = 1. - (1. - cover) * (1. - dark); if (all < .004) discard;
        gl_FragColor = vec4(finish(throughAir(scanned(light, cameraPosition, vWorld, 0.), cameraPosition, vWorld)) * cover * mix(1., 1. - dark, step(.45, r)), all);
      }`,
  }));
  const lift = new Float32Array(floor.getAttribute('position').count); floor.setAttribute('lift', new BufferAttribute(lift, 1));
  for (const m of [ash, rocks, sticks]) { m.frustumCulled = false; group.add(m); } ash.renderOrder = -5; group.visible = false;

  const hearth = {
    group, id: null, laid, uniforms,
    /** Puts the hearth to a place; the stones and the ash follow the ground there. */
    place(id, site, turn) {
      hearth.id = id; group.visible = true; uniforms.uBase.value.set(site.x, land.height(site.x, site.z), site.z); const c = Math.cos(turn), s = Math.sin(turn), y0 = uniforms.uBase.value.y; uniforms.uTurn.value = [c, s];
      const y = (x, z) => land.height(site.x + x * c + z * s, site.z + z * c - x * s) - y0; ring.forEach(([x, z], i) => { lifts[i] = y(x, z); });
      const p = floor.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); lift[i] = y(x, z) + .022 * Math.max(0, 1 - (r / .36) ** 2); } floor.getAttribute('lift').needsUpdate = true;
    },
    dispose() { for (const m of [ash, rocks, sticks]) m.material.dispose(); floor.dispose(); },
  };
  return hearth;
}
