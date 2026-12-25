// Stellarune: a heavy die of blue-violet stone with a rune cut deep into each face.
// The light lives at the bottom of the cuts, so it hides and shows as the die turns.
//
//   public/home/runes.webp    the six runes as distance fields: grey 0.5 is the edge of the cut
//   public/home/compass.webp  the star compass engraved behind every rune

import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Matrix3, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { mix, smooth } from '../../story.js';
import { NOISE_GLSL, seeded } from '../look.js';

const HALF = 0.4;

// Light in the cuts: how it looks in the depth, and where it is hottest.
const IGNIST = { deep: '#ff5a14', hot: '#ffd79a', gain: 2.4 }; // it has a campfire to compete with
const TEMPEST = { deep: '#4a9dbd', hot: '#b9e6ec', gain: 0.62 };
const AETHER = { deep: '#ab9fe0', hot: '#f1ecfa', gain: 0.7 };

// `cell` is the rune's place in runes.webp. Opposite faces share a `turn`: they flare
// together, so wherever you look from, one of each pair is in view.
const FACES = [
  { out: [0, 0, 1], right: [1, 0, 0], cell: [0, 0], turn: 0, light: TEMPEST }, // thunder
  { out: [0, 0, -1], right: [-1, 0, 0], cell: [0, 1], turn: 0, light: TEMPEST }, // cross
  { out: [-1, 0, 0], right: [0, 0, 1], cell: [1, 0], turn: 1, light: IGNIST }, // fire
  { out: [1, 0, 0], right: [0, 0, -1], cell: [2, 0], turn: 1, light: AETHER }, // trident
  { out: [0, 1, 0], right: [1, 0, 0], cell: [1, 1], turn: 2, light: AETHER }, // bounce
  { out: [0, -1, 0], right: [1, 0, 0], cell: [2, 1], turn: 2, light: IGNIST }, // key
].map((f) => {
  const right = new Vector3(...f.right), out = new Vector3(...f.out);
  const up = out.clone().cross(right);
  return { ...f, right, up, out, frame: new Matrix3().set(right.x, up.x, out.x, right.y, up.y, out.y, right.z, up.z, out.z) };
});

/** A cube worn round by years of rolling, with a few corners and edges knocked off. */
function dieGeometry() {
  const random = seeded(7);
  const round = 0.052;
  const spread = (a) => a * (random() * 2 - 1);
  const corners = [], bites = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const n = new Vector3(x + spread(0.45), y + spread(0.45), z + spread(0.45)).normalize();
    const reach = (HALF - round) * (Math.abs(n.x) + Math.abs(n.y) + Math.abs(n.z)) + round;
    corners.push({ n, d: reach - 0.006 - 0.034 * random() ** 1.5 });
  }
  for (let i = 0; i < 9; i++) {
    const along = i % 3, side = () => (random() < 0.5 ? -1 : 1);
    const c = new Vector3().setComponent(along, spread(0.27));
    const r = 0.1 + 0.08 * random(), off = (HALF - round * 0.3) + (r - 0.01 - 0.008 * random()) * Math.SQRT1_2;
    c.setComponent((along + 1) % 3, side() * off).setComponent((along + 2) % 3, side() * off);
    bites.push({ c, r });
  }
  const q = new Vector3();
  const box = (p) => {
    q.set(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)).subScalar(HALF - round);
    return Math.hypot(Math.max(q.x, 0), Math.max(q.y, 0), Math.max(q.z, 0)) + Math.min(Math.max(q.x, q.y, q.z), 0) - round;
  };
  const chipped = (p) => Math.max(...corners.map((c) => p.dot(c.n) - c.d), ...bites.map((b) => b.r - p.distanceTo(b.c)));
  const solid = (p) => Math.max(box(p), chipped(p));

  // rows are closer together towards the edges, where the shape is
  const rows = [0, 0.13, 0.26, 0.39, 0.51, 0.62, 0.72, 0.8, 0.86, 0.91, 0.955, 1];
  const steps = [...rows.slice(1).reverse().map((v) => -v), ...rows];
  const position = [], normal = [], face = [], fresh = [], index = [];
  const p = new Vector3(), dir = new Vector3(), g = new Vector3();
  FACES.forEach((f, side) => {
    const base = position.length / 3;
    for (const v of steps) for (const u of steps) {
      p.copy(f.out).addScaledVector(f.right, u).addScaledVector(f.up, v).multiplyScalar(HALF);
      dir.copy(p).clampScalar(-HALF + round, HALF - round).sub(p).normalize();
      for (let i = 0; i < 24; i++) p.addScaledVector(dir, solid(p));
      for (const k of ['x', 'y', 'z']) {
        const e = 0.004, at = p[k];
        p[k] = at + e; const more = solid(p);
        p[k] = at - e; g[k] = more - solid(p);
        p[k] = at;
      }
      g.normalize();
      position.push(p.x, p.y, p.z);
      normal.push(g.x, g.y, g.z);
      face.push(side);
      fresh.push(chipped(p));
    }
    const n = steps.length;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = base + j * n + i;
      index.push(a, a + 1, a + n + 1, a, a + n + 1, a + n);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('face', new Float32BufferAttribute(face, 1));
  geometry.setAttribute('fresh', new Float32BufferAttribute(fresh, 1));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX_PARS = /* glsl */ `
attribute float face, fresh;
uniform mat3 uFrame[6];
varying vec3 vPos, vToEye;
varying vec2 vOnFace;
varying mat3 vFrame;
varying float vFresh;
flat varying int vSide;
`;
const VERTEX = /* glsl */ `
vSide = int(face + 0.5);
vFresh = fresh;
vPos = position;
mat3 frame = uFrame[vSide];
vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
vToEye = (eye - position) * frame;            // along right, up, out
vOnFace = (position * frame).xy / ${HALF};
vFrame = normalMatrix * frame;
`;

const FRAGMENT_PARS = /* glsl */ `
varying vec3 vPos, vToEye;
varying vec2 vOnFace;
varying mat3 vFrame;
varying float vFresh;
flat varying int vSide;
uniform sampler2D uRunes, uCompass;
uniform vec2 uCell[6];
uniform vec3 uDeep[6], uHot[6], uStone, uWash, uWorn, uInk;
uniform float uGlow[6], uClock;
${NOISE_GLSL}

// Everything about the cuts is measured in face units: 1 is half the die.
const float DEPTH = 0.085;
const float SLOPE = 5.0;   // how steep the walls are

/** Distance to the edge of the cut, positive inside it. Blur picks a smaller, softer mipmap. */
float cutAt(vec2 p, float blur) {
  vec2 at = (p * vec2(0.5, -0.5) + 0.5 + uCell[vSide]) / vec2(3.0, 2.0);
  return (textureLod(uRunes, vec2(at.x, 1.0 - at.y), blur).r - 0.5) * 0.1875;
}
float cutAt(vec2 p) { return cutAt(p, 0.0); }

/** Follow the eye down into the cut. Returns the place it lands and how deep that is. */
vec3 lookInto(vec2 p, vec3 eye) {
  vec2 slide = -eye.xy / max(eye.z, 0.05);
  float room = 1.0 / (length(slide) + 1.0 / SLOPE), z = 0.0;
  for (int i = 0; i < STEPS; i++) z = min(z + max(cutAt(p + slide * z) - z / SLOPE, 0.0) * room, DEPTH);
  return vec3(p + slide * z, z);
}

vec3 bump(vec3 n, float height) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec3 a = cross(py, n), b = cross(n, px);
  float det = dot(px, a);
  return normalize(abs(det) * n - sign(det) * (dFdx(height) * a + dFdy(height) * b));
}

void carve(inout vec3 colour, inout vec3 n, inout float rough, inout vec3 light) {
  float broad = fbm(vPos * 5.0), fine = fbm(vPos * 26.0 + 4.0);
  vec2 a = abs(vOnFace);

  // the stone: a dark wash with the brush still showing in it
  vec2 q = mat2(0.88, 0.47, -0.47, 0.88) * vOnFace + float(vSide) * 3.7;
  float strokes = vnoise(q * vec2(4.0, 34.0)) * 0.6 + vnoise(q * vec2(9.0, 80.0)) * 0.4;
  colour = mix(uStone, uWash, smoothstep(0.36, 0.66, broad + (strokes - 0.5) * 0.35));
  colour *= 0.7 + 0.35 * fine + 0.3 * strokes;
  float field = (1.0 - smoothstep(0.6, 0.7, max(a.x, a.y))); // the panel inside the frame, stained darker
  colour *= 1.0 - field * (0.5 + 0.25 * strokes);

  // edges drybrushed pale, with strokes that run across the edge; and the fresh breaks
  vec3 e = ${HALF} - abs(vPos);
  float edge = max(min(e.x, e.y), min(max(e.x, e.y), e.z));
  vec2 b = a.x > a.y ? vOnFace.yx : vOnFace;
  float bristle = vnoise(b * vec2(26.0, 9.0) + float(vSide) * 9.0) * 0.4 + vnoise(b * vec2(74.0, 22.0)) * 0.35 + vnoise(vPos * 120.0) * 0.25;
  float worn = 0.85 * smoothstep(-0.12, 0.42, 1.12 - edge / 0.042 - bristle * 0.7 - broad * 0.75);
  worn = max(worn, smoothstep(-0.005, -0.0015, vFresh) * (0.35 + 0.8 * fine * strokes));

  // the compass, half rubbed away
  float compass = texture2D(uCompass, vOnFace * 0.5 + 0.5).r * smoothstep(0.32, 0.56, broad + (fine - 0.5) * 0.4);

  float s = cutAt(vOnFace);
  float pixel = max(fwidth(vOnFace.x) + fwidth(vOnFace.y), 1e-4) * 0.6;
  float cut = smoothstep(-pixel, pixel, s);

  // the lip of the cut catches the brush too
  worn = max(worn, 0.55 * smoothstep(-0.028, -0.004, s) * smoothstep(0.35, 0.6, strokes));
  colour = mix(colour, uInk, compass * 0.32);
  colour = mix(colour, uWorn * (0.7 + 0.6 * fine), worn);
  rough = mix(0.86, 0.6, worn);
  n = bump(n, (fine * 0.005 + strokes * 0.0011) * (1.0 - cut) - compass * 0.0008);

  // a little light spills over the lip; the frame gets less of everything than the rune
  vec3 eye = normalize(vToEye);
  float glow = uGlow[vSide] * mix(0.22, 1.0, (1.0 - smoothstep(0.64, 0.7, max(a.x, a.y))));
  float near = smoothstep(0.02, 0.7, cutAt(vOnFace, 5.5) / 0.1875 + 0.5) * (0.6 + 0.8 * strokes);
  light += mix(uDeep[vSide], uHot[vSide], 0.35) * colour * sqrt(glow) * (0.3 * near + 0.3 * exp(min(s, 0.0) * 70.0));
  light += uDeep[vSide] * compass * glow * glow * 0.02;

  cut *= smoothstep(0.03, 0.12, eye.z);
  if (cut <= 0.0) return;

  vec3 at = lookInto(vOnFace, eye);
  float here = cutAt(at.xy), down = at.z / DEPTH;
  float bottom = smoothstep(0.88, 1.0, down);
  vec2 rise = vec2(cutAt(at.xy + vec2(0.012, 0.0)) - here, cutAt(at.xy + vec2(0.0, 0.012)) - here) / 0.012;
  vec3 wall = normalize(vFrame * normalize(vec3(rise * SLOPE * (1.0 - bottom), 1.0)));

  // light wells up from the floor and climbs the walls
  float flow = fbm(vec3(at.xy * 5.0, uClock * 0.12 + float(vSide) * 7.0));
  vec3 inside = mix(uDeep[vSide], uHot[vSide], 0.4 * down * down) * (0.03 + 1.7 * down * down)
    + uHot[vSide] * bottom * (0.3 + 2.6 * max(flow - 0.2, 0.0)) * min(0.35 + glow * 0.5, 1.2);

  colour = mix(colour, uWash * (0.9 + 0.4 * fine) * mix(0.6, 0.15, down), cut); // little light finds its way in
  n = normalize(mix(n, wall, cut));
  light = mix(light, inside * glow, cut);
}
`;

function dieMaterial({ load, quality }) {
  const runes = load.texture('/home/runes.webp', { srgb: false });
  const compass = load.texture('/home/compass.webp', { srgb: false });
  for (const t of [runes, compass]) { // fine lines must blur, not sparkle, from far away
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
  }

  const uniforms = {
    uRunes: { value: runes },
    uCompass: { value: compass },
    uFrame: { value: FACES.map((f) => f.frame) },
    uCell: { value: FACES.map((f) => new Vector2(...f.cell)) },
    uDeep: { value: FACES.map((f) => new Color(f.light.deep).multiplyScalar(f.light.gain)) },
    uHot: { value: FACES.map((f) => new Color(f.light.hot).multiplyScalar(f.light.gain)) },
    uGlow: { value: FACES.map(() => 0) },
    uClock: { value: 0 },
    uStone: { value: new Color('#5a5383') },
    uWash: { value: new Color('#2f294d') },
    uWorn: { value: new Color('#d0c8de') },
    uInk: { value: new Color('#a59cd0') },
  };
  const material = new MeshStandardMaterial();
  material.defines = { STEPS: quality.tier > 0 ? 6 : 4 };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FRAGMENT_PARS}`)
      .replace('#include <emissivemap_fragment>', 'carve(diffuseColor.rgb, normal, roughnessFactor, totalEmissiveRadiance);');
  };
  material.customProgramCacheKey = () => 'stellarune';
  return { material, uniforms };
}

/** A few sparks that leave the runes and drift up. */
function createMotes(count, glow) {
  const random = seeded(21);
  const quad = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.attributes.position);
  const from = [], seed = [];
  for (let i = 0; i < count; i++) {
    const side = [0, 2, 3, 0, 4, 2, 1][i % 7], f = FACES[side];
    const p = f.out.clone().addScaledVector(f.right, random() * 1.2 - 0.6).addScaledVector(f.up, random() * 1.2 - 0.6).multiplyScalar(HALF);
    from.push(p.x, p.y, p.z, side);
    seed.push(random(), random(), random(), random());
  }
  geometry.setAttribute('from', new InstancedBufferAttribute(new Float32Array(from), 4));
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(seed), 4));
  geometry.instanceCount = count;
  const uniforms = { uGlow: glow, uHot: { value: FACES.map((f) => new Color(f.light.hot).lerp(new Color(f.light.deep), 0.3)) }, uOut: { value: FACES.map((f) => f.out) }, uClock: { value: 0 }, uFocus: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 from, seed;
      uniform vec3 uHot[6], uOut[6];
      uniform float uGlow[6], uClock, uFocus;
      varying vec2 vAt;
      varying vec3 vLight;
      void main() {
        int side = int(from.w + 0.5);
        float age = fract(uClock * mix(0.1, 0.2, seed.x) + seed.y);
        vec3 p = from.xyz + uOut[side] * (0.01 + 0.09 * sqrt(age));
        p.y += (0.08 + 0.2 * seed.z) * age * age + 0.03 * age;
        p.xz += 0.018 * sin(uClock * (0.6 + seed.z) + seed.w * 40.0) * age;
        vAt = position.xy * 2.0;
        vLight = uHot[side] * uFocus * min(uGlow[side], 1.4) * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.45, 1.0, age));
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        view.xy += position.xy * mix(0.008, 0.017, seed.w * seed.w) * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt;
      varying vec3 vLight;
      void main() {
        float d = dot(vAt, vAt);
        gl_FragColor = vec4(vLight * (1.6 * exp(-d * 9.0) + 0.25 * exp(-d * 3.0)) * (1.0 - smoothstep(0.6, 1.0, d)), 1.0);
      }`,
  });
  const object = new Mesh(geometry, material);
  object.frustumCulled = false;
  return { object, uniforms };
}

export function create(ctx) {
  const { material, uniforms } = dieMaterial(ctx);
  const die = new Mesh(dieGeometry(), material);
  die.castShadow = die.receiveShadow = true;
  const motes = createMotes([10, 16, 22][ctx.quality.tier], uniforms.uGlow);
  const object = new Group();
  object.add(die, motes.object);

  return {
    object,
    size: [HALF * 2, HALF * 2, HALF * 2],
    update({ t }, focus) {
      uniforms.uClock.value = motes.uniforms.uClock.value = t;
      motes.uniforms.uFocus.value = focus;
      motes.object.visible = focus > 0.01;
      FACES.forEach((f, i) => {
        const since = (((t / 5.4 - f.turn / 3) % 1) + 1) % 1; // each pair waits its turn
        const flare = smooth(0, 0.1, since) * (1 - smooth(0.12, 0.62, since));
        const rest = 0.34 + 0.05 * Math.sin(t * 0.7 + i * 2);
        uniforms.uGlow.value[i] = mix(rest, 0.5 + 1.5 * flare, focus);
      });
    },
  };
}
