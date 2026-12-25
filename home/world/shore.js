// The beach: black volcanic sand, the wet strip along the sea, basalt, driftwood, pebbles.
//
// Most of it is painted once. The whole beach, seen from above, goes into two textures:
// `relief` (the shape of the sand) and `shade` (for every spot, how high the fire and the
// sun must stand to reach it). One small tile holds the grains. What is left to do in a
// frame is the shadows of things that move, the edge of the water, and the light.

import {
  BufferAttribute, BufferGeometry, Camera, CatmullRomCurve3, CustomBlending, DoubleSide, Euler, Group, HalfFloatType,
  InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, MaxEquation, Mesh,
  OctahedronGeometry, OneFactor, Quaternion, RepeatWrapping, RGFormat, ShaderMaterial, UniformsLib, UniformsUtils,
  Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { BLOCK, BLOCKS, LINTEL } from '../story.js';
import { LIGHT_GLSL, LIGHT_UNIFORMS, SKY_GLSL, SKY_UNIFORMS } from './env.js';
import { NOISE_GLSL, seeded } from './look.js';
import { beachHeight, TIDE_GLSL } from './tide.js';

// ---------------------------------------------------------------------------------
// What lies where, for each staging. Nothing tall stands inside |x| < 6.4 (3.2 on phones),
// where the blocks may fly later.
//   columns  [x, z, how many, tallest, turn]        stones  [x, z, width, height, depth, turn]
//   wood     [x, z, turn]                           steps   lines Woulder has walked: [x, z, x, z]

export const PLACES = {
  wide: {
    columns: [[-17.6, -3.3, 26, 2.9, 0.5], [-15.2, -2.5, 8, 1.1, 0.9], [-29, -2.6, 14, 2.2, 0.1], [11.6, -3.0, 16, 2.0, 0.4]],
    stones: [
      [-13.4, -1.7, 1.3, 0.8, 1.0, 1.2], [-12.0, -2.2, 0.7, 0.4, 0.6, 0.3], [-19.8, -0.9, 2.2, 1.2, 1.6, 0.7], [-8.6, -2.3, 1.0, 0.6, 0.8, 0.4], [-7.5, -1.7, 0.5, 0.28, 0.42, 1.5],
      [9.0, -2.1, 1.7, 1.05, 1.2, -0.5], [7.6, -1.5, 0.8, 0.42, 0.62, 0.8], [5.55, -1.15, 0.55, 0.3, 0.46, 0.9],
    ],
    wood: [3.4, 2.9, -0.5],
    steps: [[7.4, 2.1, 3.5, 0.75], [2.55, 0.05, 1.95, -1.75], [2.25, -1.8, 2.9, 0.1]],
  },
  tall: {
    columns: [[-5.0, -2.8, 9, 1.4, 0.3], [5.2, -3.0, 9, 1.7, 0.7]],
    stones: [[-3.75, -1.9, 0.9, 0.55, 0.75, 0.4], [3.95, -2.0, 0.8, 0.5, 0.7, -0.5], [-2.5, -1.35, 0.4, 0.22, 0.34, 1.0], [2.35, -1.75, 0.34, 0.2, 0.3, 0.2]],
    wood: [-2.15, 1.5, -0.05],
    steps: [[4.2, 2.7, 1.85, 0.85], [1.2, -0.5, 0.4, -1.8]],
  },
};
const MAX_STONES = 16, MAX_STEPS = 24;
const MAP_SIZE = [1024, 1536, 2048]; // by quality tier, twice as wide as it is deep
const SMOOTH = '3.5'; // the mip level of the map that is about as coarse as the mesh

// ---------------------------------------------------------------------------------
// The map: the whole beach on one texture, finest around the fire.

const MAP_GLSL = /* glsl */ `
float squeeze(float x) { return sign(x) * log(abs(x) + sqrt(x * x + 1.0)); }
float stretch(float s) { return 0.5 * (exp(s) - exp(-s)); }
vec2 toMap(vec2 p) { return vec2(0.5 + squeeze(p.x / 5.0) / 5.76, 0.33 + squeeze(p.y / 5.0) / 4.0); }
vec2 fromMap(vec2 m) { return 5.0 * vec2(stretch((m.x - 0.5) * 5.76), stretch((m.y - 0.33) * 4.0)); }
const float LOW = -0.05, HIGH = 0.2; // range of the relief kept in the map, in metres
`;

/** The shape of the sand on top of beachHeight(), and how dry it is. */
const SAND_GLSL = /* glsl */ `
uniform vec4 uStones[${MAX_STONES}]; // x, z, radius, height
uniform vec3 uSteps[${MAX_STEPS}];   // x, z, heading
uniform vec2 uGate;
uniform vec4 uWood;                  // x, z, cos, sin of the way it lies

/** Wind ripples. Every cell adds a small patch of waves, so crests bend, fork and end. */
float ripples(vec2 p, float len) {
  p += 0.10 * (vec2(vnoise(p * 2.1), vnoise(p * 2.1 + 9.0)) - 0.5);
  float a = 1.12 + 1.7 * (vnoise(p * 0.19 + 4.0) - 0.5);
  vec2 dir = vec2(cos(a), sin(a)), q = p / (len * 4.0), cell = floor(q), sum = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) for (int k = 0; k < 3; k++) {
    vec2 c = cell + vec2(x, y), s = c + float(k) * vec2(17.3, 5.1);
    vec2 d = q - c - vec2(hash21(s), hash21(s + 31.7));
    float phase = 6.2832 * (dot(d, dir) * 4.0 * (0.85 + 0.3 * hash21(s + 11.0)) + hash21(s + 71.1));
    sum += exp(-4.6 * dot(d, d)) * vec2(cos(phase), sin(phase));
  }
  float t = fract(atan(sum.y, sum.x) / 6.2832 + 0.5);
  float wave = t < 0.68 ? smoothstep(0.0, 0.68, t) : 1.0 - smoothstep(0.68, 1.0, t);
  return pow(wave, 1.3) * smoothstep(0.02, 0.3, length(sum));
}

/** Scuffed by feet: shallow dents lying every which way, each with a soft rim. */
float scuffs(vec2 p) {
  vec2 cell = floor(p);
  float h = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(x, y);
    float r = hash21(c + 3.1), a = 6.2832 * hash21(c + 8.7);
    vec2 d = p - c - vec2(hash21(c), hash21(c + 19.0));
    d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    float e = length(d * vec2(1.0, 1.75)) / (0.42 + 0.3 * r);
    h += 0.4 * exp(-sq((e - 1.12) * 3.6)) - (1.0 - smoothstep(0.25, 1.0, e)) * (0.6 + 0.6 * r);
  }
  return h;
}

/** How far up the beach (z) the last big waves came. Every one leaves an arc. */
float swash(float x, float width, float seed) {
  float z = -9.0, cell = floor(x / width);
  for (int i = -1; i <= 1; i++) {
    float c = cell + float(i), r = hash11(c + seed), s = hash11(c * 1.7 + seed + 9.0);
    float d = (x - (c + 0.25 + 0.5 * r) * width) / (width * (0.62 + 0.4 * s));
    z = max(z, 0.4 * (s - 0.4) - 0.5 * d * d);
  }
  return z;
}

/** x: height above beachHeight(). y: 0 is a mirror of water, 0.3 damp, 1 pale and dry. */
vec2 sand(vec2 p) {
  float r = length(p);
  float wob = fbm(p * 0.8) - 0.47;
  float broad = fbm(p * 0.42 + 11.0) - 0.47;
  float inland = smoothstep(-2.0, -0.9, p.y + 0.9 * wob);
  float camp = 1.0 - smoothstep(2.0, 3.3, r + 2.4 * wob);
  float patches = smoothstep(0.34, 0.60, fbm(p * 0.45 + 2.0));

  float h = 0.008 * smoothstep(1.2, 2.4, r) + broad * 0.05 * smoothstep(1.8, 5.0, r);
  float wave = ripples(p, 0.29);
  h += (wave * mix(0.12, 1.0, patches) + 0.4 * ripples(p.yx * 1.1 + 30.0, 0.17) * (1.0 - patches)) * 0.016 * inland * (1.0 - camp);
  h += (scuffs(p / 0.4) * 0.011 + scuffs(p / 0.23 + 9.0) * 0.005) * camp;
  h += (vnoise(p * 9.0) - 0.5) * 0.004;
  float pale = 0.40 + 0.9 * broad + 0.24 * (wave - 0.45) * inland * (1.0 - camp) * patches;
  pale += 0.22 * camp * smoothstep(0.9, 1.5, r);

  // The brink above the sea is worn round, and heaped up here and there.
  float brink = exp(-sq((p.y + 2.45) / 0.55)) * smoothstep(1.7, 2.6, abs(p.x - uGate.x));
  h += (vnoise(vec2(p.x * 0.5 + 3.0, 7.0)) - 0.42) * brink * (0.17 + 0.12 * smoothstep(6.5, 10.0, abs(p.x)));
  h -= 0.022 * exp(-sq((p.y + 2.6) / 0.22));

  // Sand drifts up against the stones, and trails off behind them.
  for (int i = 0; i < ${MAX_STONES}; i++) {
    vec4 s = uStones[i];
    if (s.z <= 0.0) break;
    vec2 d = p - s.xy;
    float edge = max(length(d) - s.z * 0.72, 0.0) / (0.42 * s.z + 0.05);
    float along = dot(d, vec2(0.86, 0.5)), across = dot(d, vec2(-0.5, 0.86)) / (0.62 * s.z);
    float tail = smoothstep(0.0, s.z, along) * exp(-along / (2.4 * s.z) - across * across);
    h += min(s.w, 0.8) * (0.14 * exp(-edge * edge) + 0.1 * tail);
    pale += 0.12 * (exp(-edge * edge * 0.5) + tail);
  }

  vec2 w = p - uWood.xy;
  w = vec2(dot(w, uWood.zw), dot(w, vec2(-uWood.w, uWood.z))); // along it, across it
  float bank = exp(-sq((w.y - 0.04 * sin(3.0 * w.x)) / (0.17 + 0.05 * wob))) * (1.0 - smoothstep(0.5, 1.25, abs(w.x + 0.25)));
  h += 0.045 * bank;
  pale += 0.12 * bank;

  // Two heavy stone feet, over and over.
  for (int i = 0; i < ${MAX_STEPS}; i++) {
    vec3 s = uSteps[i];
    vec2 d = p - s.xy;
    d = vec2(d.x * cos(s.z) - d.y * sin(s.z), d.x * sin(s.z) + d.y * cos(s.z));
    d = abs(d / vec2(0.15, 0.2 - 0.03 * sign(d.y)));
    float e = pow(d.x * d.x * d.x + d.y * d.y * d.y, 0.333) + 0.26 * (vnoise(p * 10.0) - 0.5); // squarish, like Woulder's feet
    float foot = 1.0 - smoothstep(0.70, 1.0, e);
    h = mix(h, -0.026, foot) + 0.022 * vnoise(p * 6.0 + 4.0) * exp(-sq((e - 1.2) * 4.0));
    pale -= 0.2 * foot;
  }

  // What the water left: arcs of damp sand, the newest still wet, each edged with foam and shell dust.
  float fine = 0.05 * (vnoise(p * 7.0) - 0.5);
  float fresh = -2.28 + swash(p.x, 2.3, 3.0) + fine - p.y, old = -1.95 + swash(p.x, 3.1, 40.0) + fine - p.y;
  float dry = clamp(0.3 + 0.7 * pale, 0.3, 1.0);
  dry = mix(dry, 0.32 + 0.12 * vnoise(p * 1.7), smoothstep(-0.05, 0.12, old));
  float dust = smoothstep(0.35, 0.7, vnoise(p * vec2(5.0, 9.0)));
  dry += 0.30 * dust * (exp(-sq(old / 0.022)) + exp(-sq((fresh + 0.02) / 0.018)));
  dry = mix(dry, 0.0, smoothstep(0.0, 0.16, fresh));
  h -= 0.008 * smoothstep(-0.03, 0.05, fresh) * smoothstep(-3.0, -2.5, p.y);
  return vec2(h, clamp(dry, 0.0, 1.0));
}
`;

/**
 * One square metre of black sand: mostly dust and small grains, some grit, all of it shoved
 * together, the highest on top. rg slope, b tone, a a random number for every grain.
 */
const GRAIN_GLSL = /* glsl */ `
${NOISE_GLSL}
void lay(vec2 uv, float cells, float share, float rough, inout vec4 top, inout vec2 look) {
  vec2 p = uv * cells, cell = floor(p);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(x, y), id = mod(c, cells) + cells; // wraps round, so the tile repeats
    float r1 = hash21(id), r2 = hash21(id + 41.0), r3 = hash21(id + 87.0), r4 = hash21(id + 133.0);
    if (r4 > share) continue;
    float a = 3.1416 * r3, size = mix(0.28, 0.68, fract(r4 * 57.0) * r1);
    vec2 d = p - c - vec2(r1, r2);
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * d / size * vec2(1.0, 1.0 + 0.6 * r2);
    float e = pow(pow(abs(q.x), 2.6) + pow(abs(q.y), 2.6), 1.0 / 2.6); // rounder than a brick, squarer than a ball
    if (e >= 1.0) continue;
    float h = (0.4 * r1 + size * sqrt(1.0 - e * e)) / cells;
    if (h < top.z) continue;
    vec2 lean = vec2(r2, fract(r1 * 9.0)) - 0.5;                       // every grain has a flat face of its own
    top = vec4((d / size * e * e * 0.9 + lean) * rough, h, 0.0);
    look = vec2(fract(r3 * 5.0), 1.0 - smoothstep(0.55, 1.0, e));
  }
}
vec4 paint(vec2 uv) {
  vec4 top = vec4(0.0, 0.0, -1.0, 0.0);
  vec2 look = vec2(0.3, 0.4);
  lay(uv, 288.0, 1.0, 0.55, top, look);
  lay(uv + 0.37, 144.0, 0.42, 0.8, top, look);
  lay(uv + 0.71, 56.0, 0.09, 1.0, top, look);
  float tone = (0.22 + 0.5 * look.x * look.x + 0.55 * step(0.955, look.x)) * mix(0.4, 1.0, look.y);
  return vec4(top.xy * 0.5 + 0.5, clamp(tone, 0.0, 1.0), look.x);
}`;

/**
 * For every spot, the steepest rise between it and the fire (r) or the sun (g), how open the
 * sky is (b), and whether the sand lies bare there or under something (a).
 */
const SHADE_GLSL = /* glsl */ `
${MAP_GLSL}${TIDE_GLSL}
uniform sampler2D uHeights, uRelief;
uniform vec2 uToSun;
float top(vec2 p) { return textureLod(uHeights, toMap(p), 0.0).y; }

float rise(vec2 p, float h, vec2 dir, float width, float reach) {
  float sum = 0.0;
  for (int k = -2; k <= 2; k++) { // averaged over the width of the light
    vec2 d = normalize(dir + vec2(-dir.y, dir.x) * width * 0.5 * float(k));
    float s = 0.03, best = 0.0;
    for (int i = 0; i < 20; i++) {
      best = max(best, (top(p + d * min(s, reach)) - h) / s);
      s *= 1.26;
    }
    sum += best;
  }
  return sum * 0.2;
}
vec4 paint(vec2 uv) {
  vec2 p = fromMap(uv);
  float h = top(p), r = length(p);
  float fire = r < 16.0 && r > 0.9 ? rise(p, h, -p / r, 0.36 / r, r - 0.85) : 0.0;
  float sun = abs(p.x) < 14.0 && p.y < 12.0 ? rise(p, h, uToSun, 0.05, 6.0) : 0.0;
  float shut = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.399, s = 0.035 + 0.022 * float(i);
    shut += clamp((top(p + vec2(cos(a), sin(a)) * s) - h) / s, 0.0, 1.0);
  }
  float bare = beachHeight(p) + mix(LOW, HIGH, texture2D(uRelief, uv).a);
  return vec4(sqrt(fire * 0.5), sqrt(sun * 0.5), 1.0 - clamp(shut / 7.0, 0.0, 1.0), 1.0 - smoothstep(0.012, 0.05, h - bare));
}`;

/** rg: slope of the sand, b: paleness, a: height. From the heights alone. */
const RELIEF_GLSL = /* glsl */ `
${MAP_GLSL}${TIDE_GLSL}
uniform sampler2D uHeights;
uniform vec2 uTexel;
vec4 paint(vec2 uv) {
  vec2 x = vec2(uTexel.x, 0.0), y = vec2(0.0, uTexel.y), p = fromMap(uv);
  vec4 c = texture2D(uHeights, uv);
  float dx = (texture2D(uHeights, uv + x).y - texture2D(uHeights, uv - x).y) / (fromMap(uv + x).x - fromMap(uv - x).x);
  float dz = (texture2D(uHeights, uv + y).y - texture2D(uHeights, uv - y).y) / (fromMap(uv + y).y - fromMap(uv - y).y);
  vec3 n = normalize(vec3(-dx, 1.0, -dz));
  return vec4(n.xz * 0.5 + 0.5, c.x, clamp((c.y - beachHeight(p) - LOW) / (HIGH - LOW), 0.0, 1.0));
}`;

const quad = new FullScreenQuad();

/** Paint a texture once, on the GPU. `glsl` defines `vec4 paint(vec2 uv)`. */
export function bake(renderer, target, glsl, uniforms = {}) {
  const material = new ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv;\n${glsl}\nvoid main() { gl_FragColor = paint(vUv); }`,
  });
  const before = renderer.getRenderTarget();
  quad.material = material;
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(before);
  material.dispose();
}

export const canvasFor = (w, h, o = {}) => new WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8, ...o });

// ---------------------------------------------------------------------------------
// Light on the beach. Everything that lies on it is lit by the same few lines.

/** Filled in by create(); shared with everything made by beachMaterial(). */
const beach = {
  uRelief: { value: null }, uShade: { value: null }, uGrain: { value: null },
  uToBox: { value: Array.from({ length: 8 }, () => new Matrix4()) },
  uHalf: { value: Array.from({ length: 8 }, () => new Vector3()) },
  uBoxes: { value: 0 },
};

const GROUND_GLSL = /* glsl */ `
${NOISE_GLSL}${MAP_GLSL}${TIDE_GLSL}
uniform sampler2D uRelief;
uniform float uTime;

/** Height of the sand. The ripples are too fine for the mesh; they are only painted on. */
float sandHeight(vec2 p) { return beachHeight(p) + mix(LOW, HIGH, textureLod(uRelief, toMap(p), SMOOTH).a); }

/** Where the last few waves ended, sinking back slowly. */
float lastWave(float x) {
  float z = -99.0;
  for (int i = 0; i < 7; i++) z = max(z, waterEdge(x, uTime - 1.1 * float(i)) - 0.05 * float(i));
  return z + 0.5 * abs(2.0 * vnoise(vec2(x * 0.55, 3.0)) - 1.0) + 0.16 * abs(2.0 * vnoise(vec2(x * 1.7, 8.0)) - 1.0);
}
`;

const BEACH_VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
#include <fog_pars_vertex>
${GROUND_GLSL}
varying vec3 vPos;

/** Every vertex shader below ends with this. The normal only nudges the lookup of the sun's shadow. */
void place(vec3 pos, vec3 normal) {
  vPos = pos;
  vec4 worldPosition = vec4(pos, 1.0), mvPosition = viewMatrix * worldPosition;
  vec3 transformedNormal = mat3(viewMatrix) * normal;
  #include <shadowmap_vertex>
  #include <fog_vertex>
  gl_Position = projectionMatrix * mvPosition;
}
`;

const BEACH_FRAGMENT = /* glsl */ `
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <fog_pars_fragment>
${SKY_UNIFORMS}${LIGHT_UNIFORMS}
uniform float uTime;
${SKY_GLSL}${LIGHT_GLSL}${NOISE_GLSL}${MAP_GLSL}
uniform sampler2D uRelief, uShade, uGrain;
uniform mat4 uToBox[8];
uniform vec3 uHalf[8];
uniform int uBoxes;
varying vec3 vPos;

float boxDistance(vec3 p, vec3 h) { vec3 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }

/** How much of a light is left past a box. a: where we are, d: the way to the light, both seen from the box. */
float pastBox(vec3 a, vec3 d, vec3 h, float spread) {
  float size = length(h), nearest = clamp(-dot(a, d) / dot(d, d), 0.0, 1.0);
  if (length(a + d * nearest) > size + spread + 0.02) return 1.0; // nowhere near
  // Walking from the sand to the light, the distance to a box falls and then rises: find the turn.
  float lo = max(nearest - size / length(d), 0.0), hi = min(nearest + size / length(d), 1.0);
  for (int k = 0; k < STEPS; k++) {
    float mid = 0.5 * (lo + hi);
    vec3 q = a + d * mid, w = abs(q) - h;
    float far = max(w.x, max(w.y, w.z));
    vec3 g = far > 0.0 ? max(w, 0.0) : step(vec3(far), w);
    if (dot(g * sign(q), d) > 0.0) hi = mid; else lo = mid;
  }
  float t = 0.5 * (lo + hi), blur = 0.012 + spread * t; // no light is a point: shadows soften with distance
  return smoothstep(-blur, blur, boxDistance(a + d * t, h));
}

/** What is left of the fire (x), the sun (y) and the sky (z) between the blocks. */
vec3 pastBoxes(vec3 p) {
  vec3 seen = vec3(1.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uBoxes) break;
    vec3 h = uHalf[i], a = (uToBox[i] * vec4(p, 1.0)).xyz;
    seen.x *= pastBox(a, (uToBox[i] * vec4(uFireLightPos, 1.0)).xyz - a, h, 0.17);
    #ifndef USE_SHADOWMAP // by night the sun is only a glow over the sea, see env.js
      if (uDawn > 0.34) seen.y *= mix(1.0, pastBox(a, mat3(uToBox[i]) * uSunLightDir * 16.0, h, 0.3), smoothstep(0.34, 0.55, uDawn));
    #endif
    seen.z *= 1.0 - 0.8 * pow(max(1.0 - max(boxDistance(a, h), 0.0) / 0.45, 0.0), 3.0);
  }
  return seen;
}

/** The sun's own shadow map, with the true outline of everything. */
float sunSeen() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow s = directionalLightShadows[0];
    if (s.shadowIntensity > 0.0) return getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[0]);
  #endif
  return 1.0;
}

/** Is something that stands this high on the horizon still seen over the relief? */
float over(float stored, float height, float soft) { return smoothstep(-soft, soft, height - 2.0 * stored * stored); }
float fireHeight(vec3 pos, float r) { return (uFireLightPos.y - pos.y) / r; }
float sunHeight() { return uSunLightDir.y / length(uSunLightDir.xz); }

/** How much of the fire, the sun and the sky a point on the beach can see. */
struct Seen { float fire, sun, sky; };
Seen lookAround(vec3 pos) {
  vec4 shade = texture2D(uShade, toMap(pos.xz));
  float r = max(distance(pos.xz, uFireLightPos.xz), 0.3);
  vec3 boxes = pastBoxes(pos);
  return Seen(over(shade.r, fireHeight(pos, r), 0.02 + 0.12 / r) * boxes.x, over(shade.g, sunHeight(), 0.05) * boxes.y * sunSeen(), shade.b * boxes.z);
}

/** The same for the sand itself, which may lie under something. */
Seen lookUp(vec3 pos) {
  Seen s = lookAround(pos);
  float bare = texture2D(uShade, toMap(pos.xz)).a;
  s.fire *= bare; s.sun *= bare; s.sky *= 0.5 + 0.5 * bare;
  return s;
}

vec3 lightOn(vec3 pos, vec3 n, Seen s) {
  vec3 c = mix(uHemiGround, uHemiSky, n.y * 0.5 + 0.5) * s.sky;
  c += uMoonLight * max(dot(n, uMoonDir), 0.0) * (0.4 + 0.6 * s.sky);
  c += uSunLight * max(dot(n, uSunLightDir), 0.0) * s.sun;
  return c * 0.31831 + fireAt(pos, n) * s.fire;
}

/** 1 while a detail this big (in metres) can be drawn, 0 once it is finer than a pixel and would only flicker. */
float shown(float size) { return 1.0 - smoothstep(0.3, 0.9, length(fwidth(vPos)) / size); }

const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);

/** How much of a light from direction l bounces off wet ground to the eye. */
float shine(vec3 l, vec3 n, vec3 v) {
  vec3 h = normalize(l + v);
  return (0.04 + 0.96 * pow(1.0 - clamp(dot(v, h), 0.0, 1.0), 5.0)) * 3.1 * pow(max(dot(n, h), 0.0), 70.0);
}

/**
 * The finished sand. \`wave\` is where the last wave ended (z). \`dent\` is an extra slope pressed
 * into it, \`press\` how firmly (0..1): pressed sand is smooth, dark and damp.
 */
vec3 sandLook(vec3 pos, float wave, vec2 dent, float press, Seen s) {
  vec2 p = pos.xz;
  vec3 v = normalize(cameraPosition - pos);
  vec4 relief = texture2D(uRelief, toMap(p));
  vec3 even = vec3(relief.r * 2.0 - 1.0, 0.0, relief.g * 2.0 - 1.0);
  even.y = sqrt(max(1.0 - dot(even.xz, even.xz), 0.05));
  even = normalize(mix(even, vec3(0.0, 1.0, 0.0), 0.7 * press) + vec3(dent.x, 0.0, dent.y));
  float pale = max(relief.b - 0.3, 0.0) / 0.7;

  // One tile of grains laid twice, turned and mixed, so it never shows as a tile.
  vec4 a = texture2D(uGrain, p), b = texture2D(uGrain, TURN * p / 1.37 + 0.4);
  float k = smoothstep(0.35, 0.65, vnoise(p * 2.3));
  vec2 slope = mix(a.rg * 2.0 - 1.0, (b.rg * 2.0 - 1.0) * TURN, k);
  float tone = mix(a.b, b.b, k), grain = k > 0.5 ? b.a : a.a;

  // Wet: a mirror where the water has just been, then slowly drying sand.
  float film = smoothstep(0.0, 0.5, wave - p.y + 0.10 * (vnoise(p * vec2(1.6, 3.1)) - 0.5));
  film = max(film, 1.0 - smoothstep(0.03, 0.24, relief.b));
  float damp = max(max(film, 0.8 * press), max(0.85 * (1.0 - smoothstep(-2.9, -2.5, p.y)), 1.0 - smoothstep(0.26, 0.46, relief.b)));
  vec3 n = normalize(even + vec3(slope.x, 0.0, slope.y) * 0.62 * even.y * (1.0 - 0.75 * damp));

  vec3 albedo = mix(vec3(0.009, 0.0110, 0.0135), vec3(0.064, 0.069, 0.071), 0.06 + 0.94 * pale * pale);
  albedo *= mix(0.45, 2.3, tone) * mix(1.0, 0.45, damp) * (1.0 - 0.6 * press);
  s.fire *= 1.6 + 0.34 * min(length(p), 12.0); // a flame is taller than a point: it reaches further along the ground
  vec3 c = albedo * lightOn(pos, n, s);

  // Seen this flat, black sand gleams: every slope that leans away from us shows the glow over the
  // sea behind it, and a low sun even more.
  float low = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  float away = clamp(0.45 - 1.7 * dot(n.xz, normalize(v.xz)), 0.0, 1.0);
  vec3 glow = mix(skyColor(vec3(-v.x, 0.9, -v.z)), skyColor(vec3(-v.x, 0.05, -v.z)), s.sun);
  c += glow * pow(low, 1.4) * away * 0.72 * (0.35 + pale) * mix(0.6, 1.5, tone) * (1.0 - film) * s.sky;
  vec3 h = normalize(uSunLightDir + v);
  c += uSunLight * s.sun * albedo * 2.2 * pow(max(dot(n, h), 0.0), 7.0) * low * low;

  // Up close a few grains are tiny mirrors.
  c += (uSunLight * s.sun * 0.5 + fireAt(pos, n) * s.fire * 0.2) * shown(0.006) * smoothstep(0.984, 1.0, fract(grain * 7.0 + 3.0 * h.x + 2.0 * h.z)) * step(0.35, tone);

  // Damp sand shines.
  vec3 wet = normalize(mix(even, n, 0.12 + 0.4 * (1.0 - film)));
  float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(wet, v), 0.0, 1.0), 5.0);
  vec3 r = reflect(-v, wet);
  r.y *= 0.3; // rough water smears the bright horizon downwards
  float streaks = mix(0.45, 1.0, smoothstep(0.3, 0.7, vnoise(p * vec2(0.8, 2.6))));
  c += skyColor(r) * fresnel * (0.9 * film + 0.25 * damp * (1.0 - film)) * streaks * s.sky;
  vec3 l = uFireLightPos - pos;
  c += (damp - 0.8 * press) * (uFireLight / dot(l, l) * s.fire * shine(normalize(l), wet, v) + uSunLight * s.sun * 0.3 * shine(uSunLightDir, wet, v));
  return c;
}
`;

/** A material for something that lies on the beach, lit like the rest of it. */
export function beachMaterial({ env, quality }, vertex, fragment, uniforms = {}, options = {}) {
  return new ShaderMaterial({
    uniforms: { ...UniformsUtils.merge([UniformsLib.lights, UniformsLib.fog]), ...env.uniforms, ...beach, ...uniforms },
    vertexShader: BEACH_VERTEX + vertex, fragmentShader: BEACH_FRAGMENT + fragment,
    defines: { STEPS: [5, 6, 7][quality.tier], SMOOTH }, lights: true, fog: true, ...options,
  });
}

/** The shadow such a thing throws: the same vertex shader, seen from the sun. */
export function shadowMaterial({ env }, vertex, uniforms = {}) {
  return new ShaderMaterial({
    uniforms: { ...env.uniforms, ...beach, ...uniforms }, defines: { SMOOTH },
    vertexShader: `${GROUND_GLSL}void place(vec3 pos, vec3 normal) { gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0); }\n${vertex}`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
}

const SAND_VERTEX = /* glsl */ `
varying float vWave;
void main() {
  vWave = lastWave(position.x);
  place(vec3(position.x, sandHeight(position.xz), position.z), vec3(0.0, 1.0, 0.0));
}`;

const SAND_FRAGMENT = /* glsl */ `
varying float vWave;
void main() {
  gl_FragColor = vec4(sandLook(vPos, vWave, vec2(0.0), 0.0, lookUp(vPos)), 1.0);
  #include <fog_fragment>
}`;

const ROCK_VERTEX = /* glsl */ `
attribute vec3 aRock; // wear, height above the sand, which stone
varying vec3 vNormal, vRock;
void main() {
  vNormal = normal; vRock = aRock;
  place(position, normal);
}`;

/** Basalt painted by hand: flat brush strokes, pale flecks, moss where rain stays, lichen rings. */
const ROCK_FRAGMENT = /* glsl */ `
varying vec3 vNormal, vRock;
void main() {
  vec3 n = normalize(vNormal), v = normalize(cameraPosition - vPos);
  vec3 q = vPos + vRock.z * 17.0;
  vec3 side = normalize(cross(n, vec3(0.3, 0.9, 0.2)));
  float broad = fbm(q * 1.7), fine = mix(0.47, fbm(q * 9.0), shown(0.06));
  float brush = mix(0.5, vnoise(vec2(dot(q, side) * 5.0, dot(q, cross(n, side)) * 38.0)), shown(0.026));

  vec3 c = mix(vec3(0.048, 0.049, 0.060), vec3(0.120, 0.110, 0.108), smoothstep(0.35, 0.62, broad + 0.25 * (fine - 0.5) + 0.14 * n.y));
  c = mix(c, vec3(0.20, 0.195, 0.185), 0.75 * smoothstep(0.75, 0.95, n.y) * smoothstep(0.3, 0.55, broad)); // weathered tops
  c *= (0.75 + 0.5 * vRock.z) * (0.82 + 0.36 * brush);
  c *= 1.0 + 0.9 * vRock.x * smoothstep(0.3, 0.6, fine);                 // worn edges
  c = mix(c, vec3(0.30, 0.29, 0.27), 0.5 * smoothstep(0.80, 0.86, vnoise(q * 34.0)) * smoothstep(0.4, 0.6, broad) * shown(0.03)); // flecks
  float lichen = smoothstep(0.70, 0.74, vnoise(q * 9.0 + 9.0) + 0.24 * (fine - 0.5)) * smoothstep(0.5, 0.7, vnoise(q * 1.3 + 3.0));
  c = mix(c, vec3(0.20, 0.21, 0.165), 0.6 * lichen);
  float moss = smoothstep(0.60, 0.70, n.y * 0.55 + 0.7 * fbm(q * 2.6 + 5.0) - 0.12 + 0.2 * (fine - 0.5)) * step(0.02, n.y);
  c = mix(c, mix(vec3(0.034, 0.054, 0.020), vec3(0.115, 0.145, 0.040), fine * fine * 1.6), moss);
  c *= mix(0.4, 1.0, smoothstep(0.0, 0.22, vRock.y));                    // damp and dark at the foot

  Seen s = lookAround(vPos);
  s.sky = mix(0.55, 1.0, smoothstep(0.0, 0.4, vRock.y));
  vec3 light = c * lightOn(vPos, n, s);
  vec3 r = reflect(-v, n);
  light += skyColor(vec3(r.x, abs(r.y) * 0.3, r.z)) * (0.03 + 0.8 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.6)) * mix(0.4, 1.3, brush) * (1.0 - 0.4 * moss) * s.sky;
  gl_FragColor = vec4(light, 1.0);
  #include <fog_fragment>
}`;

/** Wood the sea has bleached: silver, with long fibres winding along the limb and a few open cracks. */
const WOOD_FRAGMENT = /* glsl */ `
varying vec3 vNormal, vRock; // vRock.x: how far round the limb, 0..1, plus a number for each limb
uniform vec4 uWood; // x, z, cos, sin of the way it lies
void main() {
  vec3 n = normalize(vNormal);
  float along = dot(vPos.xz - uWood.xy, uWood.zw);
  float around = vRock.x + 0.10 * along + 0.03 * vnoise(vec2(along * 4.0, vRock.x * 7.0));
  float fibre = 0.55 * mix(0.5, vnoise(vec2(along * 1.3, around * 26.0)), shown(0.03)) + 0.45 * mix(0.5, vnoise(vec2(along * 3.0, around * 70.0)), shown(0.012));
  float split = abs(vnoise(vec2(along * 0.6, around * 13.0) + 5.0) - 0.5) + 0.5 * (1.0 - smoothstep(0.48, 0.62, vnoise(vec2(along * 1.9, around * 4.0) + 9.0)));
  float open = 1.0 - smoothstep(0.02, 0.12, split); // cracks, along the grain
  vec3 c = mix(vec3(0.15, 0.142, 0.135), vec3(0.56, 0.54, 0.50), fibre) * (0.72 + 0.56 * vnoise(vec2(along * 2.2, around * 6.0)));
  c = mix(c, vec3(0.055, 0.045, 0.04), 0.85 * open);
  c *= mix(0.42, 1.0, smoothstep(-0.02, 0.09, vRock.y));
  vec3 boxes = pastBoxes(vPos);
  Seen s = Seen(boxes.x, boxes.y * sunSeen(), boxes.z * mix(0.5, 1.0, smoothstep(0.0, 0.16, vRock.y)));
  gl_FragColor = vec4(c * lightOn(vPos, n, s), 1.0);
  #include <fog_fragment>
}`;

const PEBBLE_VERTEX = /* glsl */ `
attribute float aTint;
varying vec3 vNormal;
varying float vTint, vUp;
void main() {
  mat3 m = mat3(instanceMatrix);
  vTint = aTint; vUp = position.y;
  vNormal = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));
  place((instanceMatrix * vec4(position, 1.0)).xyz, vNormal);
}`;

const PEBBLE_FRAGMENT = /* glsl */ `
varying vec3 vNormal;
varying float vTint, vUp;
void main() {
  vec3 n = normalize(vNormal), v = normalize(cameraPosition - vPos);
  // mostly basalt, some grey and lilac, now and then a pale crumb of shell
  vec3 c = mix(vec3(0.035, 0.036, 0.041), vec3(0.12, 0.112, 0.118), fract(vTint * 7.0) * fract(vTint * 7.0));
  if (vTint > 0.86) c = mix(vec3(0.42, 0.39, 0.34), vec3(0.58, 0.55, 0.50), fract(vTint * 31.0));
  c *= 0.75 + 0.5 * mix(0.5, vnoise(vPos * 60.0), shown(0.017));
  c *= mix(0.45, 1.0, smoothstep(-0.3, 0.5, vUp));
  Seen s = lookAround(vPos);
  gl_FragColor = vec4(c * lightOn(vPos, n, s) + skyColor(reflect(-v, n)) * 0.25 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0) * s.sky, 1.0);
  #include <fog_fragment>
}`;

// ---------------------------------------------------------------------------------
// Shapes

/** The sand's grid, finest around the fire. */
function grid(columns, rows) {
  const across = (s) => 5 * Math.sinh(s * 2.87), away = (s) => 5 * Math.sinh(s);
  const position = new Float32Array((columns + 1) * (rows + 1) * 3);
  const index = [];
  for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= columns; i++, k++) {
    position[k * 3] = across((i / columns) * 2 - 1);
    position[k * 3 + 2] = away(-1.25 + (2.67 + 1.25) * (j / rows));
    if (i < columns && j < rows) index.push(k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

/** Keep the part of a flat polygon that lies behind a cut. */
function clip(polygon, n, d) {
  const kept = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const da = a.dot(n) - d, db = b.dot(n) - d;
    if (da <= 0) kept.push(a);
    if (da <= 0 !== db <= 0) kept.push(a.clone().lerp(b, da / (da - db)));
  });
  return kept;
}

/** The faces left over when a block is cut flat by planes `{ n, d }`; `inset` shrinks each face. */
function facesOf(cuts, inset = 0) {
  return cuts.map((c) => {
    const u = new Vector3(c.n.y, c.n.z, -c.n.x).cross(c.n).normalize(), w = new Vector3().crossVectors(c.n, u);
    let face = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => new Vector3().copy(c.n).multiplyScalar(c.d).addScaledVector(u, a * 9).addScaledVector(w, b * 9));
    for (const o of cuts) if (o !== c) face = clip(face, o.n, o.d - inset * Math.sqrt(Math.max(0, 1 - c.n.dot(o.n) ** 2)));
    return face;
  });
}

/**
 * A stone: a few big flat cuts, then small chips knocked off its corners. The edges are
 * sanded: each face is drawn a little smaller, and the narrow strips between are shaded
 * from one face to the next. Returns flat arrays of position, normal and wear.
 */
function carve(cuts, { rand, chips = 5, chip = 0.12, bevel = 0.03 }) {
  for (let i = 0; i < chips; i++) {
    const corners = facesOf(cuts).flat().filter((p) => p.y > 0);
    const at = corners[Math.floor(rand() * corners.length)];
    const n = at.clone().normalize().add(new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5)).normalize();
    cuts.push({ n, d: Math.max(...corners.map((p) => p.dot(n))) - chip * (0.3 + rand()) });
  }
  const corners = [];
  facesOf(cuts, bevel).forEach((face, i) => { if (face.length > 2) for (const p of face) { p.normal = cuts[i].n; corners.push(p); } });
  const out = { position: [], normal: [], wear: [] };
  for (const face of new ConvexHull().setFromPoints(corners).faces) {
    const [a, b, c] = [face.edge.head().point, face.edge.next.head().point, face.edge.next.next.head().point];
    const wear = a.normal === b.normal && b.normal === c.normal ? 0 : 1;
    for (const p of [a, b, c]) { out.position.push(p.x, p.y, p.z); out.normal.push(p.normal.x, p.normal.y, p.normal.z); out.wear.push(wear); }
  }
  return out;
}

const cut = (x, y, z, d) => ({ n: new Vector3(x, y, z).normalize(), d });

function boulder(rand, [w, h, d]) {
  const tilt = () => (rand() - 0.5) * 0.7;
  const cuts = [
    cut(1, tilt() + 0.2, tilt(), w / 2), cut(-1, tilt() + 0.25, tilt(), w / 2), cut(tilt(), tilt() + 0.2, 1, d / 2), cut(tilt(), tilt() + 0.2, -1, d / 2),
    cut(tilt() * 0.8, 1, tilt() * 0.8, h * 0.9), cut(0, -1, 0, 0.25),
    cut(0.8, 0.5 + rand(), 0.7, Math.hypot(w, h, d) * 0.36), cut(-0.8, 0.6 + rand(), 0.5, Math.hypot(w, h, d) * 0.38), cut(0.2, 0.7, -0.9, Math.hypot(h, d) * 0.45),
  ];
  return carve(cuts, { rand, chips: 7, chip: 0.1 * h, bevel: 0.022 + 0.012 * h });
}

/** Basalt that cools slowly cracks into six-sided columns. A stand of them, broken off like stairs. */
function columns(rand, x, z, count, tallest, turn) {
  const r = 0.2, spots = [];
  for (let a = -6; a <= 6; a++) for (let b = -4; b <= 4; b++) spots.push([(a + b / 2) * 2 * r, b * Math.sqrt(3) * r]);
  const from = ([dx, dz]) => Math.hypot(dx * 0.62, dz * 1.2);
  spots.sort((a, b) => from(a) - from(b));
  const wide = 0.62 * Math.sqrt(count) * r * 2, side = Math.sign(x), c = Math.cos(turn), s = Math.sin(turn);
  return spots.slice(0, count).map(([dx, dz]) => {
    const px = x + dx * c + dz * s, pz = z - dx * s + dz * c;
    const climb = Math.min(1, Math.max(0, 0.5 + (0.5 * side * (px - x)) / wide - 0.35 * (pz - z))); // highest on the far side of the frame
    const height = 0.14 + tallest * climb ** 1.5 * (0.66 + 0.42 * rand());
    const cuts = Array.from({ length: 6 }, (_, k) => cut(Math.cos((k * Math.PI) / 3), 0.03 * (rand() - 0.5), Math.sin((k * Math.PI) / 3), r * (0.9 + 0.09 * rand())));
    cuts.push(cut((rand() - 0.5) * 0.24, 1, (rand() - 0.5) * 0.24, height), cut(0, -1, 0, 0.35));
    return { shape: carve(cuts, { rand, chips: 2, chip: 0.05, bevel: 0.018 }), x: px, y: beachHeight(px, pz), z: pz, turn, lean: 0.07 };
  });
}

/** The last footprints first: pairs of feet along a line. */
function walk([x0, z0, x1, z1], rand) {
  const long = Math.hypot(x1 - x0, z1 - z0), heading = Math.atan2(x1 - x0, z1 - z0), n = Math.max(2, Math.round(long / 0.46));
  return Array.from({ length: n + 1 }, (_, i) => {
    const side = i % 2 ? 0.17 : -0.17, k = i / n + (rand() - 0.5) * 0.04;
    return new Vector3(x0 + (x1 - x0) * k + Math.cos(heading) * side, z0 + (z1 - z0) * k - Math.sin(heading) * side, heading + (rand() - 0.5) * 0.3 + side);
  });
}

/** Join stones into one geometry. Each part is { shape, x, y, z, turn, lean }. */
function assemble(parts) {
  const position = [], normal = [], rock = [];
  const v = new Vector3(), m = new Matrix4();
  parts.forEach(({ shape, x, y, z, turn, lean = 0 }, id) => {
    m.makeRotationFromEuler(new Euler(lean, turn, lean * 0.6, 'YXZ')).setPosition(x, y, z);
    for (let i = 0; i < shape.wear.length; i++) {
      v.fromArray(shape.position, i * 3).applyMatrix4(m); position.push(v.x, v.y, v.z);
      rock.push(shape.wear[i], v.y - beachHeight(x, z), (id * 0.618) % 1);
      v.fromArray(shape.normal, i * 3).transformDirection(m); normal.push(v.x, v.y, v.z);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aRock', new BufferAttribute(new Float32Array(rock), 3));
  return g;
}

/**
 * A branch the sea has been turning over for years: bent, twisted, fluted, its ends worn round.
 * `grounded` leaves out what sticks up into the air, for the painted shadow.
 */
function driftwood(grounded = false) {
  const out = { position: [], normal: [], wear: [] };
  const limb = (points, thick, thin, rings, sides, twist) => {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const frames = curve.computeFrenetFrames(rings), long = curve.getLength(), position = [], index = [];
    for (let i = 0; i <= rings; i++) {
      const s = 0.4 * (i / rings) + 0.3 * (1 - Math.cos((i / rings) * Math.PI)); // closer together at the ends
      const middle = curve.getPoint(s), full = thick + (thin - thick) * s ** 0.8;
      const inwards = Math.min(1, (Math.min(s, 1 - s) * long) / (full * 0.7));
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const flutes = 0.13 * Math.sin(a * 3 + s * twist + 1) + 0.08 * Math.sin(a * 5 - s * twist * 1.7) + 0.05 * Math.sin(a * 2 + s * 23);
        const knot = 0.42 * Math.exp(-(((s - 0.62) * 17) ** 2)) * Math.max(0, Math.cos(a - 1.2));
        const r = grounded && middle.y - full > 0.07 ? 0 : full * (1 + flutes + knot) * Math.sqrt(1 - (1 - inwards) ** 2);
        const p = middle.clone().addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r);
        position.push(p.x, p.y, p.z);
        const n = (j + 1) % sides, here = i * sides;
        if (i < rings) index.push(here + j, here + n, here + sides + j, here + sides + j, here + n, here + sides + n);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const loose = g.toNonIndexed();
    out.position.push(...loose.attributes.position.array);
    out.normal.push(...loose.attributes.normal.array);
    for (let i = 0; i < index.length; i += 3) { // instead of wear: how far round the limb
      const js = index.slice(i, i + 3).map((k) => k % sides), closes = Math.max(...js) - Math.min(...js) > sides / 2;
      out.wear.push(...js.map((k) => sides + (closes && !k ? 1 : k / sides)));
    }
  };
  limb([[-1.2, 0.17, 0.08], [-0.75, 0.07, -0.09], [-0.1, 0.06, 0.02], [0.5, 0.09, 0.13], [0.95, 0.2, 0.05], [1.28, 0.42, -0.1]], 0.115, 0.036, 40, 14, 5);
  limb([[-0.42, 0.07, -0.02], [-0.24, 0.2, 0.15], [0.0, 0.29, 0.21], [0.16, 0.42, 0.33]], 0.062, 0.026, 16, 9, 3);
  limb([[0.42, 0.1, 0.1], [0.62, 0.17, 0.27], [0.72, 0.19, 0.42]], 0.044, 0.022, 10, 8, 2);
  return out;
}

/** Where the pebbles are: along the last high tide, around the stones, a few about the camp. */
function scatter(rand, layout, places, count) {
  const tall = layout.name === 'tall', spread = tall ? 5 : 15;
  const free = (x, z) => Math.hypot(x, z) > 1.45 && Math.hypot(x - layout.woulder.x, z - layout.woulder.z) > 0.72 && !(Math.abs(x - layout.gate.x) < 1.7 && Math.abs(z - layout.gate.z) < 0.62);
  const spots = [];
  while (spots.length < count) {
    const kind = rand();
    let x, z, big = 1;
    if (kind < 0.5) { // the tide line
      x = (rand() * 2 - 1) * spread;
      if (Math.sin(x * 2.1) + Math.sin(x * 0.83 + 1) < rand() * 1.6 - 1.1) continue;
      z = -2.42 + 0.16 * Math.sin(x * 0.55 + 0.6) + 0.07 * Math.sin(x * 1.7) + (rand() + rand() - 1) * 0.3;
    } else if (kind < 0.72 && places.stones.length) {
      const [sx, sz, w] = places.stones[Math.floor(rand() * places.stones.length)], a = rand() * 6.283, r = w * (0.5 + 0.8 * rand() * rand());
      x = sx + Math.cos(a) * r; z = sz + Math.sin(a) * r; big = 1.4;
    } else {
      const a = rand() * 6.283, r = 1.5 + 6 * rand() ** 1.5;
      x = Math.cos(a) * r; z = 0.4 + Math.sin(a) * r;
    }
    if (free(x, z)) spots.push({ x, z, size: (0.014 + 0.05 * rand() ** 3.2) * big, tint: rand() });
  }
  return spots;
}

// ---------------------------------------------------------------------------------

export function create(ctx) {
  const { env, renderer, quality } = ctx;
  const object = new Group();

  // The paintings
  const size = MAP_SIZE[quality.tier];
  const heights = canvasFor(size, size / 2, { type: HalfFloatType, format: RGFormat, generateMipmaps: false, minFilter: LinearFilter });
  const relief = canvasFor(size, size / 2), shade = canvasFor(size / 2, size / 4);
  const tile = quality.tier ? 1024 : 512;
  const grain = canvasFor(tile, tile, { wrapS: RepeatWrapping, wrapT: RepeatWrapping });
  bake(renderer, grain, GRAIN_GLSL);
  beach.uRelief.value = relief.texture;
  beach.uShade.value = shade.texture;
  beach.uGrain.value = grain.texture;

  const sand = new Mesh(grid(...[[80, 52], [96, 64], [112, 72]][quality.tier]), beachMaterial(ctx, SAND_VERTEX, SAND_FRAGMENT));
  sand.receiveShadow = true;
  sand.frustumCulled = false;
  sand.renderOrder = 5; // after what stands on it, which hides a good part

  const uWood = { value: new Vector4() };
  const rock = new Mesh(new BufferGeometry(), beachMaterial(ctx, ROCK_VERTEX, ROCK_FRAGMENT));
  const wood = new Mesh(new BufferGeometry(), beachMaterial(ctx, ROCK_VERTEX, WOOD_FRAGMENT, { uWood }));
  for (const m of [rock, wood]) m.receiveShadow = true; // the shadows they throw are painted, see `shade`

  const count = [150, 220, 280][quality.tier];
  const pebble = new OctahedronGeometry(1, 1);
  const corner = pebble.attributes.position, v = new Vector3();
  for (let i = 0; i < corner.count; i++) {
    v.fromBufferAttribute(corner, i);
    v.multiplyScalar(1 + 0.13 * Math.sin(v.x * 5 + v.y * 7) + 0.1 * Math.cos(v.z * 6 - v.y * 4));
    corner.setXYZ(i, v.x, v.y, v.z);
  }
  pebble.setAttribute('aTint', new InstancedBufferAttribute(new Float32Array(count), 1));
  const pebbles = new InstancedMesh(pebble, beachMaterial(ctx, PEBBLE_VERTEX, PEBBLE_FRAGMENT), count);
  pebbles.receiveShadow = true;
  pebbles.frustumCulled = false;
  object.add(sand, rock, wood, pebbles);

  // The same things seen from above, for the shadows of everything that never moves
  const topDown = new ShaderMaterial({
    side: DoubleSide, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: /* glsl */ `${MAP_GLSL}
      varying float vTop;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vTop = p.y;
        gl_Position = vec4(toMap(p.xz) * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: 'varying float vTop; void main() { gl_FragColor = vec4(-9.0, vTop, 0.0, 1.0); }',
  });
  const plan = new Group(), eye = new Camera();
  const rockPlan = new Mesh(rock.geometry, topDown), woodPlan = new Mesh(new BufferGeometry(), topDown), pebblePlan = new InstancedMesh(pebble, topDown, count);
  pebblePlan.instanceMatrix = pebbles.instanceMatrix;
  for (const m of [rockPlan, woodPlan, pebblePlan]) { m.frustumCulled = false; plan.add(m); }

  const uStones = { value: Array.from({ length: MAX_STONES }, () => new Vector4()) };
  const uSteps = { value: Array.from({ length: MAX_STEPS }, () => new Vector3()) };
  const uGate = { value: new Vector2() };

  function lay(layout) {
    const places = PLACES[layout.name], rand = seeded(7);
    const heaps = [...places.columns.map(([x, z, n, h]) => [x, z, 0.42 * Math.sqrt(n), h, 0.42 * Math.sqrt(n)]), ...places.stones];
    uStones.value.forEach((s, i) => {
      const [x, z, w, h, d] = heaps[i] ?? [0, 0, 0, 0, 0];
      s.set(x, z, (w + d) / 4, h);
    });
    const steps = places.steps.flatMap((line) => walk(line, rand));
    uSteps.value.forEach((s, i) => s.copy(steps[i] ?? s.set(0, -99, 0)));
    uGate.value.set(layout.gate.x, layout.gate.z);

    rock.geometry.dispose();
    rock.geometry = rockPlan.geometry = assemble([
      ...places.stones.map(([x, z, w, h, d, turn]) => ({ shape: boulder(rand, [w, h, d]), x, y: beachHeight(x, z), z, turn })),
      ...places.columns.flatMap((c) => columns(rand, ...c)),
    ]);
    const [wx, wz, turn] = places.wood;
    wood.geometry.dispose();
    woodPlan.geometry.dispose();
    wood.geometry = assemble([{ shape: driftwood(), x: wx, y: 0, z: wz, turn }]);
    woodPlan.geometry = assemble([{ shape: driftwood(true), x: wx, y: 0, z: wz, turn }]);
    uWood.value.set(wx, wz, Math.cos(turn), -Math.sin(turn));

    const m = new Matrix4(), e = new Euler(), q = new Quaternion(), at = new Vector3(), scale = new Vector3();
    scatter(rand, layout, places, count).forEach(({ x, z, size: s, tint }, i) => {
      q.setFromEuler(e.set((rand() - 0.5) * 0.6, rand() * 6.283, (rand() - 0.5) * 0.6));
      scale.set(s * (1 + 0.7 * rand()), s * (0.55 + 0.35 * rand()), s);
      pebbles.setMatrixAt(i, m.compose(at.set(x, beachHeight(x, z) + 0.012 + s * 0.3, z), q, scale));
      pebble.attributes.aTint.setX(i, tint);
    });
    pebbles.instanceMatrix.needsUpdate = pebble.attributes.aTint.needsUpdate = true;

    bake(renderer, heights, /* glsl */ `
      ${NOISE_GLSL}${MAP_GLSL}${TIDE_GLSL}${SAND_GLSL}
      vec4 paint(vec2 uv) { vec2 p = fromMap(uv), s = sand(p); return vec4(s.y, s.x + beachHeight(p), 0.0, 1.0); }`, { uStones, uSteps, uGate, uWood });
    const uHeights = { value: heights.texture };
    bake(renderer, relief, RELIEF_GLSL, { uHeights, uTexel: { value: [1 / size, 2 / size] } });
    const { autoClear } = renderer;
    renderer.setRenderTarget(heights);
    renderer.autoClear = false;
    renderer.render(plan, eye);
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(null);
    bake(renderer, shade, SHADE_GLSL, { uHeights, uRelief: beach.uRelief, uToSun: { value: [Math.sin(layout.sunHeading), -Math.cos(layout.sunHeading)] } });
    heights.dispose(); // only needed while painting
  }

  const box = new Matrix4(), one = new Vector3(1, 1, 1), up = new Vector3(0, 1, 0), at = new Vector3(), turn = new Quaternion();
  function addBox(pos, quat, w, h, d) {
    const i = beach.uBoxes.value++;
    beach.uToBox.value[i].copy(box.compose(pos, quat, one)).invert();
    beach.uHalf.value[i].set(w / 2, h / 2, d / 2);
  }

  let laid = null;
  return {
    object,
    update(stage) {
      const L = stage.layout;
      if (laid !== L.name) { laid = L.name; lay(L); }

      // Everything that reaches below the flame throws a shadow on the sand.
      beach.uBoxes.value = 0;
      addBox(at.copy(L.woulder).setY(0.75), turn.setFromAxisAngle(up, L.woulderYaw), 0.8, 1.5, 0.66);
      const flame = env.uniforms.uFireLightPos.value.y;
      for (let i = 0; i < BLOCKS; i++) {
        const b = stage.blocks[i], long = i === BLOCKS - 1;
        if (!b.visible || b.pos.z < -3.4 || b.pos.y - 0.45 * b.scale > flame + 0.1) continue;
        addBox(b.pos, b.quat, (long ? LINTEL[0] : BLOCK) * b.scale, (long ? LINTEL[1] : BLOCK) * b.scale, (long ? LINTEL[2] : BLOCK) * b.scale);
      }
    },
  };
}
