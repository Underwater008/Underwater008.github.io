// What visitors leave behind: hands pressed into the sand, and the white flowers that
// open around them, and around everything else, when the sun comes up.
//
// A hand is a small patch of the very same sand (see shore.js) with a dent in it. A flower
// is the one Woulder holds: five round petals and a yolk. Its whole life, from under the
// sand to open and swaying, is one number per flower, worked out on the GPU.

import {
  BufferAttribute, DoubleSide, DynamicDrawUsage, Group, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, PlaneGeometry, RGFormat,
} from 'three';
import { NOISE_GLSL, seeded } from './look.js';
import { bake, beachMaterial, canvasFor, PLACES, shadowMaterial } from './shore.js';

const HANDS = 24; // the sand remembers this many
const PER_HAND = 3; // flowers that grow out of each

// ---------------------------------------------------------------------------------
// What is there before you come, for each staging.
//   hands    [x, z, turn, size]             flowers  [x, z, spread, how many]

const SPOTS = {
  wide: {
    hands: [
      [-2.95, 2.3, 0.35, 0.6], [-2.3, 2.75, -0.18, 0.57], [0.42, 2.15, -0.4, 0.56], [1.95, 1.75, 0.5, 0.56],
      [-3.75, 0.55, -0.7, 0.6], [2.2, 4.1, -0.25, 0.62], [4.4, 1.9, 0.9, 0.58], [-6.1, 1.2, -0.3, 0.6],
    ],
    flowers: [
      [-5.75, -1.85, 0.3, 16], [-2.2, -1.7, 0.45, 18], [-4.12, -1.72, 0.1, 4], [-3.4, -1.62, 0.2, 4], [2.32, 1.3, 0.14, 2], [3.6, 1.15, 0.3, 6],
      [2.95, 2.5, 0.35, 8], [4.0, 3.0, 0.4, 8], [2.2, 4.85, 0.45, 15], [-3.1, 4.5, 0.55, 13], [-6.4, 0.6, 0.9, 10],
    ],
  },
  tall: {
    hands: [[-0.5, 1.95, 0.25, 0.46], [0.95, 1.8, -0.3, 0.48], [0.7, 2.9, 0.4, 0.46], [-1.75, 0.5, -0.5, 0.5], [2.4, 3.0, 0.5, 0.5], [-2.8, -0.6, -0.4, 0.5]],
    flowers: [[-1.8, -1.75, 0.35, 18], [1.8, -1.75, 0.35, 16], [-1.95, 1.15, 0.45, 12], [1.85, 1.2, 0.28, 8], [-2.0, 0.1, 0.35, 8], [-0.95, 5.1, 0.32, 8], [0.95, 5.5, 0.3, 6]],
  },
};

// ---------------------------------------------------------------------------------
// Hands

/**
 * Four different right hands on one sheet, fingers up, each about one unit long. Every pad
 * presses in; the sand it moves is pushed up around the edge.
 * r: height, -1 is as deep as it gets. g: distance to the outline, positive outside.
 */
const HAND_GLSL = /* glsl */ `
${NOISE_GLSL}
float edge = 9.0, light = 1.0;
void pad(vec2 p, vec2 a, vec2 b, float ra, float rb, float weight) {
  vec2 d = b - a;
  float h = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0), e = length(p - a - d * h) - mix(ra, rb, h);
  float k = clamp(0.5 + 0.5 * (edge - e) / 0.035, 0.0, 1.0);
  edge = mix(edge, e, k) - 0.035 * k * (1.0 - k); // melts together with the others
  light *= 1.0 - weight * (1.0 - smoothstep(-0.085, 0.015, e));
}
void finger(vec2 p, vec2 base, float turn, float len, float r, float s) {
  turn += 0.14 * (hash11(s) - 0.5);
  len *= 0.95 + 0.1 * hash11(s + 3.0);
  float push = 0.82 + 0.3 * hash11(s + 7.0);
  vec2 d = vec2(sin(turn), cos(turn)), bow = vec2(d.y, -d.x) * 0.02 * (hash11(s + 5.0) - 0.5);
  pad(p, base, base + d * len * 0.97, r * 0.88, r * 0.84, 0.0);
  pad(p, base + d * len * 0.10, base + d * len * 0.36 + bow, r * 0.98, r * 0.93, 0.35 * push);
  pad(p, base + d * len * 0.52 + bow, base + d * len * 0.66 + bow, r * 0.95, r * 0.90, 0.45 * push);
  pad(p, base + d * len * 0.86, base + d * len * 0.98, r * 1.02, r * 0.94, 0.95 * push);
}
vec4 paint(vec2 uv) {
  vec2 p = (fract(uv * 2.0) - 0.5) * 1.5;
  float s = 10.0 * (floor(uv.x * 2.0) + 2.0 * floor(uv.y * 2.0)) + 1.0;
  p += 0.02 * (vec2(vnoise(p * 7.0 + s), vnoise(p * 7.0 + s + 50.0)) - 0.5);
  finger(p, vec2(-0.150, 0.045), -0.24, 0.350, 0.054, s);
  finger(p, vec2(-0.045, 0.075), -0.05, 0.395, 0.056, s + 1.0);
  finger(p, vec2(0.062, 0.055), 0.13, 0.360, 0.053, s + 2.0);
  finger(p, vec2(0.158, -0.005), 0.38, 0.280, 0.046, s + 3.0);
  finger(p, vec2(-0.150, -0.215), -0.86, 0.295, 0.062, s + 4.0);
  pad(p, vec2(-0.135, -0.030), vec2(0.140, -0.075), 0.088, 0.078, 0.75);
  pad(p, vec2(-0.110, -0.170), vec2(-0.045, -0.385), 0.098, 0.088, 0.85);
  pad(p, vec2(0.115, -0.150), vec2(0.080, -0.390), 0.090, 0.085, 0.75);
  pad(p, vec2(0.000, -0.080), vec2(0.015, -0.380), 0.140, 0.095, 0.0);
  float inside = 1.0 - smoothstep(-0.030, 0.012, edge);
  float rim = exp(-sq((edge - 0.028) / 0.024)) * (0.08 + 0.30 * vnoise(p * 26.0 + s));
  return vec4(rim - inside * (1.0 - 0.48 * light), edge, 0.0, 1.0);
}`;

const HAND_VERTEX = /* glsl */ `
attribute vec4 aHand;  // x, z, turn, size (0: nobody yet)
attribute vec4 aPrint; // which hand, right 1 or left -1, when, how weathered
varying vec2 vTile;                // -0.5..0.5 across the print
varying vec2 vSheet;               // where this print is on the sheet
varying vec4 vPrint;               // cos and sin of the turn, side, size
varying vec3 vStory;               // age, weather, wave
void main() {
  vTile = position.xy;
  vSheet = vec2(mod(aPrint.x, 2.0), floor(aPrint.x * 0.5));
  vPrint = vec4(cos(aHand.z), sin(aHand.z), aPrint.y, aHand.w);
  vec2 q = vec2(position.x * aPrint.y, -position.y) * aHand.w * 1.5;
  vec2 p = aHand.xy + vec2(q.x * vPrint.x - q.y * vPrint.y, q.x * vPrint.y + q.y * vPrint.x);
  vStory = vec3(uTime - aPrint.z, aPrint.w, lastWave(p.x));
  vec3 pos = vec3(p.x, sandHeight(p), p.y);
  place(pos, vec3(0.0, 1.0, 0.0));
  // The same spot on screen, a hair nearer, so it never fights with the sand below.
  gl_Position = projectionMatrix * viewMatrix * vec4(pos + normalize(cameraPosition - pos) * 0.03, 1.0);
}`;

const HAND_FRAGMENT = /* glsl */ `
uniform sampler2D uHand;
varying vec2 vTile, vSheet;
varying vec4 vPrint;
varying vec3 vStory;

vec2 hand(vec2 q) { return texture2D(uHand, (clamp(q, -0.49, 0.49) + 0.5 + vSheet) * 0.5, 2.5 * vStory.y).rg; }
/** Directions on the beach, seen on the print, and back. */
vec2 toPrint(vec2 d) { return vec2(dot(d, vPrint.xy) * vPrint.z, dot(d, vec2(vPrint.y, -vPrint.x))); }
vec2 toBeach(vec2 d) { return vPrint.xy * d.x * vPrint.z + vec2(vPrint.y, -vPrint.x) * d.y; }

void main() {
  float wide = 1.5 * vPrint.w, deep = 0.066 * vPrint.w * (1.0 - 0.5 * vStory.y); // metres
  vec2 here = hand(vTile);
  const vec2 e = vec2(0.005, 0.0);
  vec2 slope = vec2(hand(vTile + e.xy).x - hand(vTile - e.xy).x, hand(vTile + e.yx).x - hand(vTile - e.yx).x) / (2.0 * e.x) * deep / wide;

  // Its own walls stand between its floor and a low light.
  vec2 fire = toPrint(normalize(uFireLightPos.xz - vPos.xz)), sun = toPrint(normalize(uSunLightDir.xz)), rise = vec2(0.0);
  for (int i = 1; i <= 6; i++) {
    float s = 0.016 * float(i);
    rise = max(rise, (vec2(hand(vTile + fire * s).x, hand(vTile + sun * s).x) - here.x) * deep / (s * wide));
  }
  float press = smoothstep(0.02, 0.40, -here.x);
  Seen seen = lookUp(vPos);
  seen.fire *= smoothstep(-0.12, 0.12, fireHeight(vPos, length(vPos.xz)) - rise.x);
  seen.sun *= smoothstep(-0.10, 0.10, sunHeight() - rise.y);
  seen.sky *= 1.0 - 0.55 * press;
  vec3 light = sandLook(vPos, vStory.z, -toBeach(slope), press * (1.0 - 0.4 * vStory.y), seen);

  // Just made: for two seconds the outline is an ember.
  float age = vStory.x;
  if (age < 5.0) {
    float coal = vnoise(vTile * 42.0 + vec2(0.0, age * 0.8)), heat = exp(-age * 1.3) * smoothstep(0.0, 0.12, age);
    float line = exp(-sq((here.y - 0.010 * coal) / mix(0.006, 0.013, coal)));
    heat *= 0.25 + 1.1 * coal * coal;
    light += line * (vec3(5.6, 1.15, 0.16) * heat + vec3(5.0, 3.0, 1.0) * heat * heat * heat) + press * vec3(0.16, 0.03, 0.005) * heat;
  }
  vec2 fade = 1.0 - smoothstep(0.40, 0.49, abs(vTile));
  gl_FragColor = vec4(light, fade.x * fade.y);
  #include <fog_fragment>
}`;

// ---------------------------------------------------------------------------------
// Flowers

const PETAL = 0, YOLK = 1, STEM = 2, LEAF = 3;

/**
 * One flower as a list of parts, still flat: position holds how far along, how far across,
 * and which petal or leaf. The shader gives it its shape. The last triangles are a simpler
 * flower that only throws the shadow.
 */
function flowerGeometry() {
  const position = [], kind = [], index = [], shadow = [];
  const point = (type, along, across, k = 0) => { position.push(along, across, k); return kind.push(type) - 1; };
  /** A strip two points wide, pointed at the ends where a row is a single number. */
  const strip = (type, k, rows) => {
    const at = rows.map(([u, pointed]) => (pointed ? [point(type, u, 0, k)] : [point(type, u, -1, k), point(type, u, 1, k)]));
    for (let i = 1; i < at.length; i++) {
      const a = at[i - 1], b = at[i];
      if (a.length > 1) index.push(a[0], a[1], b[0]);
      if (b.length > 1) index.push(b[0], a[a.length - 1], b[1]);
    }
    return at;
  };
  for (let k = 0; k < 5; k++) {
    const at = strip(PETAL, k, [[0, true], [0.1], [0.36], [0.68], [0.92], [1, true]]);
    shadow.push(at[0][0], at[3][0], at[3][1], at[3][0], at[5][0], at[3][1]);
  }
  const middle = point(YOLK, 0, 0), rim = Array.from({ length: 6 }, (_, i) => point(YOLK, 1, (i / 6) * Math.PI * 2));
  rim.forEach((a, i) => index.push(middle, a, rim[(i + 1) % 6]));
  const stem = strip(STEM, 0, [[0], [0.34], [0.67], [1]]);
  shadow.push(stem[0][0], stem[0][1], stem[3][0], stem[3][0], stem[0][1], stem[3][1]);
  for (const side of [-1, 1]) strip(LEAF, side, [[0, true], [0.4], [1, true]]);

  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 1));
  g.setIndex([...index, ...shadow]);
  g.userData = { flower: index.length, shadow: shadow.length };
  g.setDrawRange(0, index.length);
  return g;
}

const FLOWER_VERTEX = /* glsl */ `
attribute float aKind;
attribute vec4 aSpot; // x, z, height, width
attribute vec4 aMood; // which way it faces, how far it leans, when it opens, a random number
attribute float aBorn; // when it was planted
uniform float uFlowers;
uniform vec3 uSunLightDir;
varying vec3 vNormal, vPart;

/** A curve that leaves at angle a from the axis and arrives at angle b: x outwards, y along the axis. */
vec2 arc(float a, float b, float u) {
  float k = b - a;
  if (abs(k) < 0.03) k = 0.03;
  return vec2(cos(a) - cos(a + k * u), sin(a + k * u) - sin(a)) / k;
}

void main() {
  float r1 = aMood.w, r2 = fract(r1 * 7.31), r3 = fract(r1 * 23.7);
  // 0 is under the sand, 1 is wide open. Whoever is planted late still takes a few seconds.
  float life = clamp(min((uFlowers - aMood.z) / 0.34, (uTime - aBorn) / 4.0), 0.0, 1.0);
  float up = smoothstep(0.0, 0.62, life), open = smoothstep(0.42, 1.0, life);
  open += 0.10 * sin(open * 3.1416) * open;                  // a little past, then back
  open *= 0.93 + 0.07 * sin(uTime * 0.6 + r2 * 6.0);

  // The stem straightens as it rises and bends to a slow wind; the head looks up from the ground
  // to its own bit of sky.
  vec2 face = vec2(sin(aMood.x), cos(aMood.x));
  float wind = 0.6 * sin(uTime * 0.7 + aSpot.x * 0.6 + aSpot.y * 0.35) + 0.4 * sin(uTime * 1.27 + aSpot.x * 1.1 + r1 * 6.0);
  vec2 lean = face * mix(0.55, aMood.y * 0.55, open) + vec2(0.86, 0.5) * (0.05 + 0.07 * wind);
  float tall = aSpot.z * up, s = aKind == 2.0 ? position.x : aKind == 3.0 ? 0.06 + 0.05 * position.z * r2 : 1.0;
  vec3 root = vec3(aSpot.x, sandHeight(aSpot.xy) - 0.01, aSpot.y);
  vec3 stem = root + vec3(lean.x * s * s, s, lean.y * s * s) * tall;
  float tilt = mix(1.9, aMood.y, open) + 0.10 * wind;
  vec3 axis = normalize(vec3(face.x * sin(tilt), cos(tilt), face.y * sin(tilt)));
  vec3 side = normalize(cross(axis, vec3(0.13, 0.2, 0.97))), fore = cross(side, axis);

  vec3 pos, n;
  vPart = vec3(aKind, position.x, position.y);
  if (aKind == 0.0) { // a petal: curled around the bud, then flat and a little cupped
    float size = aSpot.w * 0.47 * mix(0.75, 1.0, open) * smoothstep(0.02, 0.3, life);
    float k = position.z, u = position.x, own = hash11(k + r1 * 9.0) - 0.5;
    float turn = k * 1.25664 + r3 * 6.28 + 0.16 * own;
    vec3 outward = side * cos(turn) + fore * sin(turn), along = cross(axis, outward);
    float a = mix(0.75, 1.20, open), b = mix(-0.72, 1.46 + 0.35 * own, open), at = a + (b - a) * u;
    vec2 c = arc(a, b, u) * size;
    float wide = 0.92 * sqrt(max(u * (1.0 - u), 0.0)) * mix(0.7, 1.0, smoothstep(0.0, 0.55, u)) * mix(0.5, 1.0 + 0.1 * own, open) * size;
    float bend = max(mix(0.21, 1.1, open) * size, 1e-5), w = position.y * wide / bend;
    pos = stem + axis * (c.y + 0.004 + 0.004 * k * (1.0 - open)) + outward * (c.x + 0.13 * size - bend * (1.0 - cos(w))) + along * bend * sin(w);
    n = normalize(cross(along * cos(w) - outward * sin(w), outward * sin(at) + axis * cos(at)));
  } else if (aKind == 1.0) { // the yolk
    float size = aSpot.w * 0.115 * smoothstep(0.1, 0.5, open);
    vec3 d = side * cos(position.y) + fore * sin(position.y);
    pos = stem + axis * (0.008 + size * 0.75 * (1.0 - position.x)) + d * size * position.x;
    n = normalize(mix(axis, d, 0.75 * position.x));
  } else if (aKind == 2.0) { // the stem, a ribbon that always shows its broad side
    vec3 bow = vec3(lean.x * 2.0 * s, 1.0, lean.y * 2.0 * s), across = normalize(cross(bow, cameraPosition - stem));
    pos = stem + across * position.y * 0.0062 * mix(1.25, 0.8, s);
    n = normalize(cross(across, bow) + across * position.y * 0.8);
  } else { // a leaf
    float turn = aMood.x + 1.9 * position.z + r2 * 2.0, u = position.x, size = aSpot.z * 0.42 * up;
    vec3 d = vec3(sin(turn), 0.0, cos(turn)), w = vec3(d.z, 0.0, -d.x);
    pos = stem + (d * u + vec3(0.0, 0.62 * u - 0.42 * u * u, 0.0)) * size + w * position.y * size * 0.13;
    n = normalize(vec3(0.0, 1.0, 0.0) - d * 0.3 + w * position.y * 0.4);
  }
  if (life <= 0.0) pos = root - vec3(0.0, 0.5, 0.0);
  vNormal = n;
  place(pos, uSunLightDir); // thin things must not shade themselves
}`;

const FLOWER_FRAGMENT = /* glsl */ `
varying vec3 vNormal, vPart;
void main() {
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float u = clamp(vPart.y, 0.0, 1.0); // interpolation runs past the ends on the outline
  vec3 c, through; // colour from the front, and of the light that comes through from behind
  if (vPart.x < 0.5) {
    float vein = 0.95 + 0.05 * sin(vPart.z * 11.0 + 3.0 * u);
    c = mix(vec3(0.52, 0.53, 0.66), vec3(0.88, 0.87, 0.85), smoothstep(0.02, 0.5, u)) * vein;
    through = vec3(0.60, 0.56, 0.50) * mix(0.45, 1.0, u) * vein;
  } else if (vPart.x < 1.5) {
    c = mix(vec3(0.95, 0.50, 0.05), vec3(0.72, 0.23, 0.01), u * u);
    through = vec3(0.10, 0.04, 0.0);
  } else {
    c = mix(vec3(0.035, 0.070, 0.022), vec3(0.085, 0.165, 0.040), u);
    through = c * 0.7;
  }
  Seen s = lookAround(vPos);
  s.sky = max(s.sky, 0.7);
  gl_FragColor = vec4(c * lightOn(vPos, n, s) + through * lightOn(vPos, -n, s), 1.0);
  #include <fog_fragment>
}`;

// ---------------------------------------------------------------------------------

const instanced = (geometry, name, count, size = 4) => {
  const a = new InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
  geometry.setAttribute(name, a);
  geometry.instanceCount = count;
  return a;
};

export function create(ctx) {
  const { camera, renderer, quality } = ctx;
  const object = new Group();

  const sheet = canvasFor(...(quality.tier ? [1024, 1024] : [512, 512]), { type: HalfFloatType, format: RGFormat });
  bake(renderer, sheet, HAND_GLSL);
  const patch = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1, 5, 5));
  const aHand = instanced(patch, 'aHand', HANDS), aPrint = instanced(patch, 'aPrint', HANDS);
  const prints = new Mesh(patch, beachMaterial(ctx, HAND_VERTEX, HAND_FRAGMENT, { uHand: { value: sheet.texture } }, { transparent: true, depthWrite: false, side: DoubleSide }));
  prints.renderOrder = -2; // right after the sand, before anything else that is see-through

  // First the wild flowers, then a few for every hand.
  const wild = [60, 120, 230][quality.tier], total = wild + HANDS * PER_HAND;
  const flower = flowerGeometry(), triangles = flower.userData;
  const aSpot = instanced(flower, 'aSpot', total), aMood = instanced(flower, 'aMood', total), aBorn = instanced(flower, 'aBorn', total, 1);
  const uFlowers = { value: 0 };
  const field = new Mesh(flower, beachMaterial(ctx, FLOWER_VERTEX, FLOWER_FRAGMENT, { uFlowers }, { side: DoubleSide }));
  field.castShadow = true;
  field.customDepthMaterial = shadowMaterial(ctx, FLOWER_VERTEX, { uFlowers });
  field.onBeforeShadow = () => flower.setDrawRange(triangles.flower, triangles.shadow);
  field.onAfterShadow = () => flower.setDrawRange(0, triangles.flower);
  for (const m of [prints, field]) { m.receiveShadow = true; m.frustumCulled = false; object.add(m); }

  let now = 0, next = 0, laid = null;

  /** Plant flower `i`. `wait` 0..1: how long it lets the others go first. */
  function plant(i, x, z, wait, born, rand) {
    const tall = 0.13 + 0.2 * rand() ** 1.4;
    aSpot.setXYZW(i, x, z, tall, 0.115 + 0.06 * rand() + tall * 0.12);
    aMood.setXYZW(i, (rand() + rand() - 1) * 2.2, 0.35 + 0.75 * rand(), wait * 0.66, rand());
    aBorn.setX(i, born);
    aSpot.needsUpdate = aMood.needsUpdate = aBorn.needsUpdate = true;
  }

  function press(x, z, turn, size, seed, born, weather) {
    const rand = seeded(seed), i = next;
    next = (next + 1) % HANDS;
    aHand.setXYZW(i, x, z, turn, size);
    aPrint.setXYZW(i, Math.floor(rand() * 4), rand() < 0.55 ? 1 : -1, born, weather);
    aHand.needsUpdate = aPrint.needsUpdate = true;
    for (let k = 0; k < PER_HAND; k++) {
      const a = rand() * 6.283, r = size * (0.42 + 0.3 * rand()), stays = k < 2 || rand() < 0.5;
      plant(wild + i * PER_HAND + k, x + Math.cos(a) * r, z + Math.sin(a) * r, stays ? 0.05 + 0.2 * rand() : 9, born + 1 + 0.5 * k, rand);
    }
  }

  function lay(L) {
    const spots = SPOTS[L.name], rand = seeded(23);
    next = 0;
    aHand.array.fill(0);
    for (let i = 0; i < total; i++) aMood.setZ(i, 9);
    spots.hands.forEach(([x, z, turn, size], i) => press(x, z, turn, size, 40 + i * 7, -100, 0.35 + 0.5 * rand()));

    // The clusters above, and one at the foot of every stone.
    const clusters = [...spots.flowers, ...PLACES[L.name].stones.map(([x, z, w]) => [x, z + w * 0.45, w * 0.5, 4 + 4 * w])];
    const sum = clusters.reduce((all, c) => all + c[3], 0);
    let i = 0;
    for (const [x, z, spread, n] of clusters) {
      for (let k = Math.round((n / sum) * wild); k > 0 && i < wild; k--) {
        const a = rand() * 6.283, r = spread * Math.sqrt(rand()) * (rand() < 0.12 ? 2.2 : 1);
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.8;
        // They open in a wave that starts at the gate and at the hands.
        const far = Math.min(Math.hypot(px - L.gate.x, pz - L.gate.z) - 1.2, ...spots.hands.map(([hx, hz]) => Math.hypot(px - hx, pz - hz) + 1.5));
        plant(i++, px, pz, Math.min(1, Math.max(0, far / 8 + 0.12 * (rand() - 0.5))), -100, rand);
      }
    }
  }

  return {
    object,
    /** Press a visitor's hand into the sand at (x, z), fingers pointing away from them. */
    addHand(x, z, seed = 1) {
      const rand = seeded(seed ^ 0x5bd1e995), away = Math.atan2(x - camera.position.x, camera.position.z - z);
      press(x, z, away + (rand() - 0.5) * 0.9, 0.54 + 0.1 * rand(), seed, now, 0);
    },
    update(stage) {
      now = stage.t;
      if (laid !== stage.layout.name) { laid = stage.layout.name; lay(stage.layout); }
      uFlowers.value = stage.flowers;
      field.visible = stage.flowers > 0;
    },
  };
}
