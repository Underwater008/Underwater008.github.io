// JUNK Consortium: a black plywood crate with a small white planet turning in it, lit from
// within. The member schools are pins in the planet. When the crate is shown off, the planet
// whirls round to them, they light up one after another, and lines run between them.
//
//   public/home/junk.webp    the site's lettering as a distance field, its headline below it
//   public/home/planet.webp  coastlines (above) and borders (below) as distance fields

import { CylinderGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, Path, Quaternion, ShaderMaterial, Shape, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, smooth } from '../../story.js';
import { NOISE_GLSL } from '../look.js';

const HALF = 0.4;
const THICK = 0.07; // of the boards
const RADIUS = 0.262; // of the planet
const CENTRE = new Vector3(0, 0.024, 0);
const TAU = Math.PI * 2;

// Schools on planetjunk.world: latitude, longitude. The lines follow this order.
const SCHOOLS = [
  [34.02, -118.28], // USC, Los Angeles
  [49.26, -123.25], // UBC, Vancouver
  [40.82, -96.7], // Nebraska, Lincoln
  [40.42, -86.92], // Purdue, West Lafayette
  [52.37, 4.9], // Nederlandse Filmacademie, Amsterdam
  [25.72, -80.28], // Miami
  [4.6, -74.07], // UEC, taken to be Externado de Colombia, Bogotá
  [25.73, -100.31], // UANL, Monterrey
  [21.3, -157.8], // Kamehameha Schools, Hawaii
];
const HOME = 1.2; // the turn that brings them to the front

/** A point on the planet, one unit from its middle. */
const onGlobe = ([lat, lon]) => {
  const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180;
  return new Vector3(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b));
};

/** three's standard material with our own GLSL in it: `paint` may change colour, normal, roughness and light. */
function painted(name, { uniforms, vertexPars = '', vertex = '', pars, paint }) {
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPos, vN;\n${vertexPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPos = position; vN = normal;\n${vertex}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nvarying vec3 vPos, vN;\n${pars}`)
      .replace('#include <emissivemap_fragment>', `${paint}(diffuseColor.rgb, normal, roughnessFactor, totalEmissiveRadiance);`);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

const BUMP_GLSL = /* glsl */ `
vec3 bump(vec3 n, float height) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec3 a = cross(py, n), b = cross(n, px);
  float det = dot(px, a);
  return normalize(abs(det) * n - sign(det) * (dFdx(height) * a + dFdy(height) * b));
}
`;

// ---------------------------------------------------------------------------------
// The crate: six boards, four of them with a window. JUNK is routed into them and painted white.

const WINDOW = { x: -0.302, y: -0.123, w: 0.604, h: 0.425, r: 0.05 };

const roundedRect = (path, { x, y, w, h, r }) => path
  .absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  .absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
  .absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
  .absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);

function crateGeometry() {
  const soft = 0.024;
  const board = (open) => {
    // rounder than the bevel, or the corners shrink to nothing and the face falls apart
    const shape = roundedRect(new Shape(), { x: -HALF, y: -HALF, w: HALF * 2, h: HALF * 2, r: soft * 1.2 });
    if (open) shape.holes.push(roundedRect(new Path(), WINDOW));
    return new ExtrudeGeometry(shape, { depth: THICK - soft * 2, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 3, curveSegments: 2 })
      .translate(0, 0, HALF - THICK + soft);
  };
  const axle = new CylinderGeometry(0.009, 0.009, HALF * 1.9, 8).toNonIndexed().rotateX(TILT.x).rotateZ(TILT.z).translate(0, CENTRE.y, 0);
  return mergeGeometries([
    ...[0, 1, 2, 3].map((i) => board(true).rotateY((i * Math.PI) / 2)),
    board(false).rotateX(Math.PI / 2),
    board(false).rotateX(-Math.PI / 2),
    axle,
  ]);
}

const TILT = { x: 0.3, z: -0.16 }; // the planet's axis leans, and shows us its north

const CRATE_GLSL = /* glsl */ `
uniform sampler2D uWord;
uniform vec3 uBlack, uWash, uWood, uWhite, uCentre;
uniform float uLamp;
${NOISE_GLSL}
${BUMP_GLSL}

const float WORD_Y = -0.2616;  // middle of the lettering
const float DEPTH = 0.013;

/** Distance to the edge of the letters, positive inside them. */
float cutAt(vec2 p) {
  vec2 at = vec2(0.5 + p.x * 1.32044, 0.60417 + (p.y - WORD_Y) * 3.5211);
  return (textureLod(uWord, at, 0.0).r - 0.5) * 0.03846;
}

float boxDistance(vec2 p, vec2 middle, vec2 size) {
  vec2 d = abs(p - middle) - size;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

void build(inout vec3 colour, inout vec3 n, inout float rough, inout vec3 light) {
  vec3 a = abs(vPos), m = abs(vN);
  float under = ${HALF} - max(a.x, max(a.y, a.z)); // how far below the outer faces
  bool side = m.y < max(m.x, m.z);
  // where we are on this board, seen from outside
  vec2 p = !side ? vPos.xz : m.z > m.x ? vec2(vPos.x * sign(vN.z), vPos.y) : vec2(-vPos.z * sign(vN.x), vPos.y);
  float board = dot(sign(vN) * step(0.7, m), vec3(1.0, 5.0, 3.0)) * 3.1;

  float broad = fbm(vPos * 4.0), fine = fbm(vPos * 30.0 + 2.0);
  float pixel = max(fwidth(p.x) + fwidth(p.y), 1e-5) * 0.6;
  // grain, each layer of it only while the lines are wider than a pixel
  float grain = 0.5 + (vnoise(p * vec2(7.0, 90.0) + board) - 0.5) * 0.7 * (1.0 - smoothstep(0.003, 0.006, pixel))
    + (vnoise(p * vec2(16.0, 260.0) + board) - 0.5) * 0.5 * (1.0 - smoothstep(0.001, 0.002, pixel));
  float strokes = vnoise(p * vec2(9.0, 60.0) + 40.0 + board);

  // black paint, thin enough to show the brush and the grain
  colour = mix(uBlack, uWash, smoothstep(0.35, 0.65, broad + (strokes - 0.5) * 0.5));
  colour *= 0.75 + 0.35 * grain + 0.2 * fine;
  rough = 0.6 + 0.3 * strokes;

  // rubbed off on the corners: along the outside, and around the window
  vec3 e = ${HALF} - a;
  float edge = max(min(e.x, e.y), min(max(e.x, e.y), e.z));
  float opening = side ? boxDistance(p, vec2(${WINDOW.x + WINDOW.w / 2}, ${WINDOW.y + WINDOW.h / 2}), vec2(${WINDOW.w / 2}, ${WINDOW.h / 2})) : 1.0;
  float scuff = vnoise(vPos * 46.0) * 0.6 + vnoise(vPos * 130.0) * 0.4;
  float rub = min(edge, max(opening, 0.0) * 0.8);
  float worn = (1.0 - smoothstep(-0.002, 0.004, rub - 0.006 - 0.03 * max(broad - 0.42, 0.0) - (scuff - 0.5) * 0.012));

  // the cut edge of plywood, layer by layer
  float layer = under / 0.0125;
  float ply = smoothstep(0.004, 0.012, under) * (1.0 - smoothstep(${THICK - 0.012}, ${THICK - 0.006}, under)) * step(edge, 1.0);
  vec3 wood = uWood * (0.72 + 0.4 * grain + 0.2 * fine);
  vec3 layers = wood * mix(0.62, 1.0, smoothstep(0.35, 0.5, abs(fract(layer * 0.5) - 0.5) * 2.0 + (fine - 0.5) * 0.3));
  colour = mix(colour, wood, worn * (0.55 + 0.45 * scuff));
  colour = mix(colour, layers, ply);
  rough = mix(rough, 0.85, max(worn, ply));

  if (side && under < 0.004) {
    // the headline of the site, small, in the corner
    vec2 q = (p - vec2(-0.355, 0.334)) / vec2(0.19, 0.0421);
    float ink = texture2D(uWord, vec2(mix(32.0, 357.0, q.x) / 1024.0, 1.0 - mix(380.0, 308.0, q.y) / 384.0)).r;
    ink *= step(0.0, min(q.x, q.y)) * step(max(q.x, q.y), 1.0) * (1.0 - smoothstep(0.5, 0.85, fine));
    colour = mix(colour, uWhite * 0.8, ink);
  }

  // the planet lights everything that faces it
  vec3 to = uCentre - vPos;
  float d2 = dot(to, to);
  float lamp = max(dot(vN, to) / sqrt(d2), 0.0) * ${(RADIUS * RADIUS).toFixed(4)} / d2 * uLamp;

  n = bump(n, (grain * 0.001 + fine * 0.001) * (1.0 - ply * 0.5));

  float s = side && under < 0.002 && abs(p.y - WORD_Y) < 0.11 ? cutAt(p) : -1.0;
  float cut = smoothstep(-pixel, pixel, s);
  colour = mix(colour, wood * 0.7, 0.6 * smoothstep(-0.0045, 0.0, s) * smoothstep(0.42, 0.6, fine) * (1.0 - cut));
  light += colour * lamp;
  if (cut <= 0.0) return;

  // look down into the letter: black walls, white floor
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), vN));
  vec3 eye = vec3(dot(vToEye, right), vToEye.y, dot(vToEye, vN));
  vec2 slide = -eye.xy / max(eye.z, 0.05 * length(eye));
  float room = 1.0 / (length(slide) + 0.1), z = 0.0;
  for (int i = 0; i < STEPS; i++) z = min(z + max(cutAt(p + slide * z) - z * 0.1, 0.0) * room, DEPTH);
  vec2 at = p + slide * z;
  float bottom = smoothstep(0.93, 1.0, z / DEPTH);

  // the logo is printed in tiles, each a slightly different shade
  vec2 word = vec2(at.x / 0.71 + 0.5, 0.5 - (at.y - WORD_Y) / 0.1867);
  vec2 tile = floor(vec2(mod(word.x * 1570.5, 406.1) / 117.4, word.y * 3.0));
  float tone = hash21(tile + floor(word.x * 1570.5 / 406.1) * 9.0 + 0.5);
  float corner = smoothstep(0.0, 0.01, cutAt(at));
  vec3 white = uWhite * (0.8 + 0.2 * tone) * (0.84 + 0.3 * vnoise(at * vec2(30.0, 190.0))) * mix(0.42, 1.0, corner);
  vec3 inside = mix(colour * 0.7, white, bottom);
  colour = mix(colour, inside, cut);
  rough = mix(rough, 0.9, cut);
  light = mix(light, inside * uLamp * 0.3 * bottom, cut);
}
`;

// ---------------------------------------------------------------------------------
// The planet: white, printed with fine black outlines, a lamp inside.

const PLANET_GLSL = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uWhite, uInk;
uniform float uLamp;
${NOISE_GLSL}
${BUMP_GLSL}
void print(inout vec3 colour, inout vec3 n, inout float rough, inout vec3 light) {
  vec3 u = normalize(vPos);
  vec2 at = vec2(atan(u.x, u.z) * 0.1591549 + 0.5, clamp(asin(clamp(u.y, -1.0, 1.0)) * 0.3183099 + 0.5, 0.004, 0.996));
  float coast = (textureLod(uMap, vec2(at.x, 0.5 + 0.5 * at.y), 0.0).r - 0.5) * 0.1; // radians, positive on land
  float border = textureLod(uMap, vec2(at.x, 0.5 * at.y), 0.0).r * 0.05;
  float pixel = length(fwidth(u)) * 0.7;

  float w = max(0.0042, pixel * 0.62);
  float ink = 1.0 - smoothstep(w - pixel * 0.5, w + pixel * 0.5, abs(coast));
  float fence = (1.0 - smoothstep(w * 0.55, w * 0.55 + pixel, border)) * 0.6 * (1.0 - smoothstep(0.007, 0.016, pixel)) * step(0.0, coast);
  float land = smoothstep(-0.006, 0.006, coast);
  float chalk = fbm(u * 9.0);

  colour = uWhite * mix(0.8, 1.0, land) * (0.9 + 0.2 * chalk);
  colour = mix(colour, uInk, max(ink * 0.92, fence));
  rough = 0.88;
  // the lamp is brightest where the paper faces us; the crate keeps daylight off the poles
  float facing = max(dot(n, normalize(vViewPosition)), 0.0);
  n = bump(n, land * 0.0022 + chalk * 0.0012);
  light += colour * uLamp * (0.16 + 0.84 * facing * facing);
  colour *= 0.35 + 0.65 * (1.0 - smoothstep(0.45, 0.95, abs(u.y + 0.1)));
}
`;

// ---------------------------------------------------------------------------------
// Schools and the lines between them.

const PIN = { head: 0.0115, height: 0.017 };

function pinGeometry() {
  const up = new Vector3(0, 1, 0), turn = new Quaternion();
  return mergeGeometries(SCHOOLS.map((school, i) => {
    const pin = mergeGeometries([
      new SphereGeometry(PIN.head, 8, 5).translate(0, RADIUS + PIN.height, 0),
      new CylinderGeometry(0.002, 0.002, PIN.height, 4, 1, true).translate(0, RADIUS + PIN.height / 2, 0),
    ]).applyQuaternion(turn.setFromUnitVectors(up, onGlobe(school)));
    return pin.setAttribute('order', new Float32BufferAttribute(new Array(pin.attributes.position.count).fill(i / SCHOOLS.length), 1));
  }));
}

const VISIT_GLSL = /* glsl */ `
uniform float uShown, uClock;
/** Goes past 0 when this school's turn has come, and past 1 when the line has reached the next one. */
float reached(float order) { return (uShown - 0.5 - order * 0.45) * ${(SCHOOLS.length / 0.45).toFixed(1)}; }
/** Afterwards a light keeps running round: how long ago it left this school, 0..1 of the whole round. */
float since(float order) { return fract(uClock * 0.11 - order); }
`;

function createLines(uniforms) {
  const N = 18, along = [], index = [];
  for (let i = 0; i <= N; i++) along.push(i / N, -1, 0, i / N, 1, 0);
  for (let i = 0; i < N * 2; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(along, 3)); // x: how far along, y: which side
  geometry.setIndex(index);
  const from = [], to = [];
  SCHOOLS.forEach((school, i) => {
    const next = i === SCHOOLS.length - 1 ? SCHOOLS[0] : SCHOOLS[i + 1];
    from.push(...onGlobe(school).toArray(), i / SCHOOLS.length);
    to.push(...onGlobe(next).toArray());
  });
  geometry.setAttribute('from', new InstancedBufferAttribute(new Float32Array(from), 4));
  geometry.setAttribute('to', new InstancedBufferAttribute(new Float32Array(to), 3));
  geometry.instanceCount = SCHOOLS.length;
  const lines = new Mesh(geometry, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: 2,
    vertexShader: /* glsl */ `
      attribute vec4 from;
      attribute vec3 to;
      varying vec3 vLine;
      vec3 on(float s) {
        float angle = acos(clamp(dot(from.xyz, to), -1.0, 1.0));
        vec3 p = (sin((1.0 - s) * angle) * from.xyz + sin(s * angle) * to) / sin(angle);
        return p * (${(RADIUS + PIN.height).toFixed(4)} + 0.045 * angle * sin(s * 3.14159));
      }
      void main() {
        vLine = vec3(position.xy, from.w);
        vec4 a = modelViewMatrix * vec4(on(position.x), 1.0), b = modelViewMatrix * vec4(on(position.x + 0.01), 1.0);
        a.xyz += normalize(cross(b.xyz - a.xyz, a.xyz)) * position.y * 0.0032 * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * a;
      }`,
    fragmentShader: /* glsl */ `
      ${VISIT_GLSL}
      varying vec3 vLine;
      uniform vec3 uSpark;
      void main() {
        float off = (vLine.x - since(vLine.z) * ${SCHOOLS.length.toFixed(1)}) * 9.0, spark = exp(-off * off);
        float a = (1.0 - smoothstep(0.45, 1.0, abs(vLine.y))) * smoothstep(0.0, 0.06, reached(vLine.z) - vLine.x);
        gl_FragColor = vec4(uSpark * (0.75 + 2.6 * spark), a * (0.75 + 0.25 * spark));
      }`,
  }));
  lines.frustumCulled = false;
  return lines;
}

// ---------------------------------------------------------------------------------

export function create({ load, quality }) {
  const word = load.texture('/home/junk.webp', { srgb: false });
  word.minFilter = LinearMipmapLinearFilter;
  word.generateMipmaps = true;

  const lamp = { value: 0 }, shown = { value: -1 }, clock = { value: 0 };
  const white = { value: new Color('#f1ede3') }, spark = { value: new Color('#ff8f33') };

  const crateMaterial = painted('junk-crate', {
    uniforms: {
      uWord: { value: word }, uLamp: lamp, uWhite: white, uCentre: { value: CENTRE },
      uBlack: { value: new Color('#26272b') }, uWash: { value: new Color('#141518') }, uWood: { value: new Color('#c9b08c') },
    },
    vertexPars: 'varying vec3 vToEye;',
    vertex: 'vToEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;',
    pars: `varying vec3 vToEye;\n#define STEPS ${quality.tier > 0 ? 7 : 5}\n${CRATE_GLSL}`,
    paint: 'build',
  });
  const crate = new Mesh(crateGeometry(), crateMaterial);

  const planet = new Mesh(new SphereGeometry(RADIUS, 36, 24), painted('junk-planet', {
    uniforms: { uMap: { value: load.texture('/home/planet.webp', { srgb: false, repeat: true }) }, uLamp: lamp, uWhite: white, uInk: { value: new Color('#0d0e10') } },
    pars: PLANET_GLSL,
    paint: 'print',
  }));

  const pins = new Mesh(pinGeometry(), painted('junk-pins', {
    uniforms: { uShown: shown, uClock: clock, uSpark: spark },
    vertexPars: 'attribute float order; varying float vOrder;',
    vertex: 'vOrder = order;',
    pars: `varying float vOrder; uniform vec3 uSpark; ${VISIT_GLSL}
      void light(inout vec3 colour, inout vec3 n, inout float rough, inout vec3 light) {
        float on = smoothstep(0.0, 0.8, reached(vOrder)), ago = since(vOrder);
        colour = vec3(0.012);
        rough = 0.35;
        light += uSpark * on * (0.9 + 4.0 * smoothstep(0.0, 0.015, ago) * exp(-ago * 9.0));
      }`,
    paint: 'light',
  }));
  const lines = createLines({ uShown: shown, uClock: clock, uSpark: spark });

  const globe = new Group(); // turns about its own axis
  globe.add(planet, pins, lines);
  const stand = new Group();
  stand.position.copy(CENTRE);
  stand.rotation.set(TILT.x, 0, TILT.z, 'ZXY');
  stand.add(globe);
  const object = new Group();
  object.add(crate, stand);
  for (const mesh of [crate, planet, pins]) mesh.castShadow = mesh.receiveShadow = true;

  let angle = HOME, speed = 0, goal = HOME, showing = false; // the planet, turning about its axis

  return {
    object,
    size: [HALF * 2, HALF * 2, HALF * 2],
    update({ t, dt }, focus) {
      // The show takes its time, however fast the page is scrolled. Only the first frame jumps.
      const first = shown.value < 0;
      shown.value = first ? focus : shown.value + clamp(focus - shown.value, -dt * 0.7, dt * 0.3);
      const now = shown.value;

      // A spring pulls the planet round to its schools, the long way. Let go, it drifts on.
      if (focus > 0 && !showing && !first) while (goal - angle < Math.PI) goal += TAU;
      showing = focus > 0;
      const pull = showing ? 2.8 * smooth(0, 0.4, now) : 0;
      speed += dt * (pull * (pull * (goal + Math.sin(t * 0.4) * 0.06 - angle) - 2 * speed) + Math.max(0, 1 - pull) * (0.12 - speed));
      angle += dt * speed;

      globe.rotation.y = angle;
      lamp.value = 0.13 + 0.27 * smooth(0, 0.6, now);
      clock.value = t;
      lines.visible = now > 0.5;
    },
  };
}
