// Block 1: Uncredited. A cube cut out of Xiao's ocean at night, with one light on it.
//
// Two draws: the water, whose cut sides stand against the glass, with the boat riding on it;
// and the glass around it, which also holds the mist and the glow in the air. Whichever way
// the glass is thrown, the water finds its level and the boat stays afloat.

import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, Quaternion, ShaderMaterial, Vector2, Vector3 } from 'three';
import { BLOCK, BOAT, mix, smooth } from '../../story.js';
import { LIGHT_GLSL, LIGHT_UNIFORMS, SKY_GLSL, SKY_UNIFORMS } from '../env.js';
import { NOISE_GLSL } from '../look.js';
import { AROUND_GLSL } from '../resin.js';

const HALF = BLOCK / 2 - 0.004; // the water stops a hair inside the glass
const SMALL = 0.29 / BOAT.length; // the boat is a good third of the cube long
const SURFACE = 0, CUT = 1, PAPER = 2;

// How the sea swings when the glass is moved: how fast, how soon it calms down, how easily it starts.
const SWAY = 5, DRAG = 1.5, PUSH = 0.5;

/**
 * The sea as a grid, its cut sides hanging from it, and the boat, in one mesh. Vertices of the
 * cut with k = 0 follow the sea, those with 1 stay where they are.
 */
function build(cells) {
  const position = [], part = [], index = [];
  const vertex = (x, y, z, kind, k) => { position.push(x, y, z); part.push(kind, k); return part.length / 2 - 1; };
  const plate = (y) => {
    const a = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => vertex(x * HALF, y, -z * y, CUT, 1)); // both face outwards
    index.push(a[0], a[1], a[2], a[2], a[1], a[3]);
  };

  const at = (i) => (i / cells) * 2 * HALF - HALF;
  for (let j = 0; j <= cells; j++) for (let i = 0; i <= cells; i++) vertex(at(i), 0, at(j), SURFACE, 0);
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * (cells + 1) + i, b = a + cells + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  plate(HALF);
  const sides = index.length;
  for (const [ux, uz, nx, nz] of [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0]]) {
    const first = part.length / 2;
    for (let i = 0; i <= cells; i++) for (const deep of [0, 1]) vertex(ux * at(i) + nx * HALF, -HALF * deep, uz * at(i) + nz * HALF, CUT, deep);
    for (let i = 0; i < cells; i++) { const a = first + i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  plate(-HALF);

  // The boat of boat.js in as few folds as will do. The second number is how bright the paper is.
  const fold = (points, bright) => {
    const ids = points.map(([x, y, z]) => vertex(x * SMALL, y * SMALL, z * SMALL, PAPER, bright));
    for (let i = 1; i < ids.length - 1; i++) index.push(ids[0], ids[i], ids[i + 1]);
  };
  for (const side of [1, -1]) {
    for (const end of [1, -1]) {
      const rim = [0, 0.3, 0.55, 0.8, 1].map((u) => [end * u * 1.7, 0.43 + 0.38 * u ** 1.7, side * 0.58 * (1 - u ** 2.2)]);
      const keel = [end * 1.1, 0, 0], foot = [0, 0, side * 0.2];
      fold([keel, ...rim], end > 0 ? 0.78 : 0.68);
      fold([keel, foot, rim[0]], end > 0 ? 0.9 : 0.82);
    }
  }
  for (const end of [1, -1]) fold([[end * 1.04, 0.05, 0], [0, 0.05, 0.12], [0, BOAT.height, 0]], end > 0 ? 1 : 0.84);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 2));
  geometry.setIndex(index);
  geometry.userData.sides = sides; // where they start in the index
  return geometry;
}

// ---------------------------------------------------------------------------------

// The sea lives in level space: the middle of the cube, but the world's axes. The beach is always
// seen from the front, so the boat always shows its side.
const SEA = /* glsl */ `
uniform float uTime, uSwell, uLamp;
uniform vec2 uTilt;                       // how far the sea still leans along with the glass
const float HALF = ${HALF.toFixed(4)};
const vec2 BOAT = vec2(0.08, 0.03);       // where it floats
const vec2 AHEAD = vec2(0.997, -0.072);   // where it is heading

/** How much the sea rises along d. It climbs towards the back, so it can be seen from the front. */
float climb(vec2 d) { return -0.19 * d.y - dot(uTilt, d); }
/** The long waves, which carry the boat. */
float waves(vec2 p) {
  return uSwell * (0.034 * sin(dot(p, vec2(6.2, 4.4)) - uTime * 0.72) + 0.022 * sin(dot(p, vec2(-8.1, 9.3)) - uTime * 1.05 + 1.3));
}
float swell(vec2 p) { return -0.02 + climb(p) + waves(p); }
/** Short, steep waves, 0..1. Each one pulls the next ones towards its crest, as wind-blown water does. */
float chop(vec2 p) {
  float sum = 0.0, all = 0.0, a = 1.0, f = 14.5, speed = 1.0;
  float turn[6] = float[6](1.25, 1.95, 0.72, 2.42, 1.52, 0.25); // most run towards the front
  for (int i = 0; i < 6; i++) {
    vec2 d = vec2(cos(turn[i]), sin(turn[i]));
    float x = dot(d, p) * f - uTime * speed + float(i) * 1.7;
    float w = exp(sin(x) - 1.0);
    p -= d * w * cos(x) * a * 0.55 / f;
    sum += w * a; all += a;
    a *= 0.74; f *= 1.42; speed *= 1.17;
  }
  return sum / all;
}
/** How much the water gives way to the hull. */
float hull(vec2 p) {
  vec2 q = p - BOAT;
  q = vec2(dot(q, AHEAD), dot(q, vec2(-AHEAD.y, AHEAD.x)));
  q *= vec2(4.6, 8.5);
  return exp(-pow(dot(q, q), 1.5));
}
float sea(vec2 p) { return swell(p) + (chop(p) - 0.42) * 0.100 * uSwell * (1.0 - 0.92 * hull(p)) - 0.010 * hull(p); }

/** The boat's own axes: ahead, up, across. Waves rock it, the climb of the sea does not. */
mat3 aboard() {
  const float E = 0.10;
  vec2 rock = vec2(waves(BOAT - vec2(E, 0.0)) - waves(BOAT + vec2(E, 0.0)), waves(BOAT - vec2(0.0, E)) - waves(BOAT + vec2(0.0, E))) / (4.4 * E) + uTilt;
  vec3 up = normalize(vec3(rock.x, 1.0, rock.y));
  vec3 ahead = normalize(vec3(AHEAD.x, 0.0, AHEAD.y) - up * dot(vec3(AHEAD.x, 0.0, AHEAD.y), up));
  return mat3(ahead, up, cross(ahead, up));
}
vec3 waterline() { return vec3(BOAT.x, swell(BOAT) + 0.004, BOAT.y); }
const vec3 LAMP = vec3(1.0, 0.86, 0.66);  // paper lit from within
`;

const WATER_VERTEX = /* glsl */ `
${SEA}
attribute vec2 aPart;
varying vec3 vLocal, vLevel, vWorld;
flat varying vec2 vPart;
void main() {
  mat3 turn = mat3(modelMatrix) / length(modelMatrix[0]); // from the glass into level space
  vec3 p = position;
  vPart = aPart;
  if (aPart.x > 1.5) p = (waterline() + aboard() * p) * turn;
  else if (aPart.y < 0.5) {
    // Follow this line up the glass to the sea. If the glass stands straight, the first step gets there.
    float steep = turn[1].y - climb(turn[1].xz);
    p.y = 0.0;
    for (int i = 0; i < 4; i++) { vec3 q = turn * p; p.y += (sea(q.xz) - q.y) / steep; }
    if (aPart.x > 0.5) p.y = clamp(p.y, -HALF, HALF);
  }
  vLocal = p;
  vLevel = turn * p;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const WATER_FRAGMENT = /* glsl */ `
${SKY_UNIFORMS}
${LIGHT_UNIFORMS}
${SKY_GLSL}
${LIGHT_GLSL}
${AROUND_GLSL}
${NOISE_GLSL}
${SEA}
uniform mat4 modelMatrix;
uniform sampler2D uFoam;
varying vec3 vLocal, vLevel, vWorld;
flat varying vec2 vPart;

/** Water keeps its own colour: in the yellow light of a sunrise plain teal would turn to moss. */
vec3 inWater(vec3 light) { return mix(vec3(dot(light, vec3(0.3, 0.5, 0.2))), light, 0.3); }

void main() {
  vec3 view = normalize(vWorld - cameraPosition);
  vec3 lamp = waterline() + vec3(0.0, 0.035, 0.0);

  if (vPart.x > 1.5) { // the boat: a lantern, and by day plain paper
    vec3 fold = normalize(cross(dFdx(vWorld), dFdy(vWorld)) + 1e-12);
    float bright = vPart.y * (gl_FrontFacing ? 1.0 : 1.15);
    gl_FragColor = vec4(mix(vec3(1.0, 0.80, 0.55), vec3(1.0, 0.91, 0.76), bright) * bright * bright * uLamp + vec3(0.72, 0.70, 0.66) * (lightAt(vWorld, fold) + 0.4 * lightAt(vWorld, -fold)), 1.0);
    return;
  }

  vec3 to = lamp - vLevel;
  float near = 1.0 / (0.010 + dot(to, to)) * 0.010; // 1 at the lamp

  if (vPart.x > 0.5) { // the cut: teal under the surface, black at the bottom
    float d = sea(vLevel.xz) - vLevel.y;
    if (!gl_FrontFacing || d < -0.002) discard; // its inner side, or no water in this corner of the glass
    float shafts = 0.86 + 0.28 * vnoise(vec3((vLevel.xz + vLevel.y * 0.45) * 13.0, uTime * 0.12));
    vec3 c = vec3(0.012, 0.050, 0.053) * exp(-d * 13.0) * shafts + vec3(0.0009, 0.0030, 0.0042);
    vec3 m = abs(vLocal), n = normalize(mat3(modelMatrix) * (sign(vLocal) * step(m.yzx, m) * step(m.zxy, m)));
    c += vec3(0.05, 0.16, 0.15) * exp(-d * 9.0) * inWater(lightAt(vWorld, normalize(n + vec3(0.0, 0.6, 0.0))));
    c += vec3(0.16, 0.50, 0.44) * near * exp(-d * 6.0) * uLamp;
    float skin = max(0.0035, fwidth(d));
    c += vec3(0.16, 0.24, 0.24) * exp(-d * d / (skin * skin)) * (0.25 + 6.0 * near); // the waterline on the glass
    gl_FragColor = vec4(c, 1.0);
    return;
  }

  // the surface
  if (abs(vLocal.y) > HALF) discard; // it goes on outside of the glass
  vec2 p = vLevel.xz;
  const float E = 0.004;
  float h = sea(p);
  vec3 n = vec3(h - sea(p + vec2(E, 0.0)), E, h - sea(p + vec2(0.0, E)));
  vec2 r = p * 34.0 + vec2(uTime * 0.25, -uTime * 0.2);
  float w = fbm(r);
  n.xz += vec2(w - fbm(r + vec2(0.35, 0.0)), w - fbm(r + vec2(0.0, 0.35))) * E * 1.5;
  n = normalize(n);

  float crest = chop(p);
  vec2 q = p - BOAT;
  float behind = -dot(q, AHEAD), across = dot(q, vec2(-AHEAD.y, AHEAD.x)) - 0.10 * behind * behind;
  float wake = smoothstep(-0.12, 0.03, behind) * exp(-sq(across / (0.018 + 0.13 * max(behind, 0.0)))) * exp(-max(behind, 0.0) * 1.6);

  // foam: solid where it is fresh, torn into threads as it ages
  vec2 drift = AHEAD * uTime * 0.012;
  float lace = max(texture2D(uFoam, (p + drift) * vec2(1.1, 3.6)).r, texture2D(uFoam, (p - drift) * vec2(1.9, 5.4) + 0.4).r * 0.96);
  float fresh = 0.13 + 0.36 * smoothstep(0.50, 0.80, crest) + 0.75 * wake;
  float foam = smoothstep(1.0 - fresh, 1.0 - fresh + 0.22, lace) * smoothstep(0.08, 0.4, fresh);

  float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(-view, n), 0.0, 1.0), 5.0);
  vec3 mirror = reflect(view, n);
  vec3 bounce = vec3(mirror.x, abs(mirror.y), mirror.z);
  vec3 c = vec3(0.0012, 0.0050, 0.0062);
  c += vec3(0.010, 0.050, 0.052) * smoothstep(0.42, 0.85, crest);                   // thin water at the crests
  c += vec3(0.03, 0.11, 0.115) * inWater(lightAt(vWorld, n));
  float against = pow(max(dot(view, uSunLightDir), 0.0), 3.0);
  c += vec3(0.022, 0.082, 0.086) * inWater(uSunLight) * against * smoothstep(0.30, 0.80, crest);
  c = mix(c, min(around(vWorld, bounce), vec3(3.0)), fresnel * 0.8);
  c += vec3(0.62, 0.68, 0.70) * foam * (lightAt(vWorld, n) + vec3(0.040, 0.050, 0.053));

  // the lantern on the water: a pool around it, and its broken reflection
  float facing = max(dot(n, normalize(to)), 0.0);
  c += LAMP * near * facing * uLamp * (vec3(0.05, 0.13, 0.12) + 0.45 * foam);
  float along = max(dot(to, mirror), 0.0);
  float miss = length(to - mirror * along);
  c += LAMP * uLamp * 1.1 * exp(-miss * miss * 700.0) * step(1e-4, along) * (0.25 + 0.75 * fresnel);
  gl_FragColor = vec4(c, 1.0);
}`;

const GLASS_VERTEX = /* glsl */ `
varying vec3 vLocal, vWorld, vEye, vSide;
void main() {
  vLocal = position;
  vSide = normal;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const GLASS_FRAGMENT = /* glsl */ `
${SKY_UNIFORMS}
${LIGHT_UNIFORMS}
${SKY_GLSL}
${LIGHT_GLSL}
${AROUND_GLSL}
${NOISE_GLSL}
${SEA}
uniform mat4 modelMatrix;
varying vec3 vLocal, vWorld, vEye, vSide;
vec3 toWorld(vec3 d) { return normalize(mat3(modelMatrix) * d); }

void main() {
  mat3 turn = mat3(modelMatrix) / length(modelMatrix[0]); // from the glass into level space
  const float WALL = ${(BLOCK / 2).toFixed(3)};
  vec3 local = clamp(vLocal, -WALL, WALL); // on the outline of the block, interpolation runs past its edge
  vec3 dir = normalize(local - vEye);
  dir += 1e-5 * vec3(lessThan(abs(dir), vec3(1e-5)));
  vec3 n = normalize(vSide);
  vec3 far = (sign(dir) * WALL - local) / dir;
  float reach = max(min(far.x, min(far.y, far.z)), 0.0);
  vec3 out_ = local + dir * reach;

  // how long the view stays in the air: down to the sea, taken as a slope without its waves
  vec3 from = turn * local, ray = turn * dir;
  float above = from.y - swell(BOAT) - climb(from.xz - BOAT), fall = ray.y - climb(ray.xz);
  float a = above > 0.0 ? 0.0 : fall > 0.0 ? -above / fall : reach;
  float b = above > 0.0 && fall < 0.0 ? min(reach, above / -fall) : reach;
  a = min(a, reach); b = max(b, a);
  bool open = b >= reach - 1e-4 && above > 0.0; // nothing but air in between

  vec3 c = vec3(0.0);
  float cover = 0.0;

  // breath of the sea: thick on the water, gone a hand above it
  const float THIN = 13.0;
  float ha = max(above + fall * a, 0.0), hb = max(above + fall * b, 0.0);
  float k = fall * THIN;
  float haze = abs(k) > 0.05 ? (exp(-ha * THIN) - exp(-hb * THIN)) / k : (b - a) * exp(-ha * THIN);
  vec3 mid = from + ray * (a + b) * 0.5;
  haze *= 0.35 + 1.3 * fbm(vec3(mid.x * 7.0 + uTime * 0.05, mid.y * 11.0 - uTime * 0.03, mid.z * 7.0));
  float mist = 1.0 - exp(-max(haze, 0.0) * 2.4);
  vec3 air = lightAt(vWorld, vec3(0.0, 1.0, 0.0)) * 0.35 + vec3(0.012, 0.028, 0.031);

  // the lantern in that air
  vec3 to = waterline() + vec3(0.0, 0.04, 0.0) - from;
  float along = dot(to, ray), m = sqrt(max(dot(to, to) - along * along, 0.0) + 0.0040);
  float halo = (atan((b - along) / m) - atan((a - along) / m)) / m;
  c += LAMP * uLamp * halo * 0.0046 * (0.7 + 0.6 * mist);
  c += air * mist;
  cover = mist;

  // the far edges of the glass, where nothing hides them
  float width = max(0.004, length(fwidth(vLocal)) * 0.7);
  if (open) {
    vec3 e = max(WALL - abs(out_), 0.0);
    float line = exp(-max(min(e.x, e.y), min(max(e.x, e.y), e.z)) / width);
    vec3 side = normalize(sign(out_) * exp(-e * 40.0));
    c = mix(c, lightAt((modelMatrix * vec4(out_, 1.0)).xyz, toWorld(side)) * 0.35 + vec3(0.010, 0.022, 0.022), line * 0.7);
    cover = max(cover, line * 0.7);
  }

  // the near walls
  vec3 N = toWorld(n);
  vec3 view = normalize(vWorld - cameraPosition);
  float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(-view, N), 0.0, 1.0), 5.0);
  c = c * (1.0 - fresnel) + min(around(vWorld, reflect(view, N)), vec3(5.0)) * fresnel;
  vec3 s = abs(n);
  float corner = smoothstep(0.01, 0.22, 1.0 - max(s.x, max(s.y, s.z)));
  corner *= mix(1.0, 0.45, 1.0 - s.y); // the upright ones must not cut the picture in two
  c += corner * (vec3(0.62, 0.86, 0.84) * lightAt(vWorld, N) * 0.5 + vec3(0.010, 0.026, 0.026));
  cover = max(cover, max(fresnel, corner * 0.45));
  gl_FragColor = vec4(c, cover);
}`;

// The glass looks the same after any quarter turn, so the side nearest to the top may as well be the top.
const SIDES = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map((v) => new Vector3(...v));
const TURNS = SIDES.map((side) => new Quaternion().setFromUnitVectors(SIDES[0], side));

export function create({ env, look, load, quality }) {
  const foam = load.texture('/home/foam.webp', { srgb: false, repeat: true });
  foam.generateMipmaps = true;
  foam.minFilter = LinearMipmapLinearFilter;
  const uniforms = { ...env.uniforms, uFoam: { value: foam }, uSwell: { value: 1 }, uLamp: { value: 1 }, uTilt: { value: new Vector2() } };

  const water = new Mesh(build([28, 40, 50][quality.tier]), new ShaderMaterial({ uniforms, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, side: DoubleSide }));
  water.castShadow = true;
  water.onBeforeShadow = () => water.geometry.setDrawRange(water.geometry.userData.sides, Infinity); // the sides cast the same shadow
  water.onBeforeRender = () => water.geometry.setDrawRange(0, Infinity);
  const glass = new Mesh(look.softBox(BLOCK - 0.004, BLOCK - 0.004, BLOCK - 0.004, 0.012, 3), new ShaderMaterial({
    uniforms, vertexShader: GLASS_VERTEX, fragmentShader: GLASS_FRAGMENT, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
  }));
  glass.castShadow = true; // like the resin blocks above it, or the gate's shadow would have a gap
  glass.renderOrder = 2; // in front of the picture in the smoke, like them
  const cube = new Group(), object = new Group();
  cube.add(water, glass);
  object.add(cube);
  const side = new Vector3(), top = new Vector3();
  const lean = new Vector2(), swing = new Vector2(), was = new Vector3(), speed = new Vector3(), now = new Vector3();

  /** Water is slower than glass. Every change of speed sets it swinging. */
  function slosh(dt) {
    if (!(dt > 0)) return;
    now.subVectors(object.position, was);
    if (now.length() > 1) now.set(0, 0, 0); // put somewhere else, not moved
    now.divideScalar(dt);
    swing.x += (now.x - speed.x) * PUSH - (SWAY * SWAY * lean.x + DRAG * swing.x) * dt;
    swing.y += (now.z - speed.z) * PUSH - (SWAY * SWAY * lean.y + DRAG * swing.y) * dt;
    lean.addScaledVector(swing.clampLength(0, 2), dt).clampLength(0, 0.3);
    speed.copy(now);
    was.copy(object.position);
  }

  return {
    object,
    size: [BLOCK, BLOCK, BLOCK],
    update({ t, dt = 0, dawn }, focus) {
      slosh(dt);
      top.y = -1;
      for (let i = 0; i < SIDES.length; i++) {
        side.copy(SIDES[i]).applyQuaternion(object.quaternion);
        if (side.y > top.y) { top.copy(side); cube.quaternion.copy(TURNS[i]); }
      }
      // A little tilt takes the water along, towards whoever looks. Beyond that it stays level, and calm.
      uniforms.uTilt.value.set(top.x, top.z).multiplyScalar(smooth(0.80, 0.97, top.y) / top.y).add(lean);
      uniforms.uSwell.value = (1 + 0.35 * focus) * mix(0.45, 1, smooth(0.6, 0.95, top.y));
      uniforms.uLamp.value = (1 + 0.5 * focus) * (1 - 0.5 * dawn) * (1 + 0.05 * Math.sin(t * 1.1) + 0.03 * Math.sin(t * 2.7));
    },
  };
}
