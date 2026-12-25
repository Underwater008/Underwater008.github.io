// Masterworks of Horror: a dozen booster packs, bundled tight with rubber bands. They stand like
// a pinwheel, so every side shows one whole pack and the edges of three more.
//
// The foil is a diffraction grating: it sends each colour of a light its own way, so an eye
// sees narrow bright streaks that slide as the block turns, and dark metal in between.
//
//   public/home/packs.webp       the Lovecraft and Poe packs side by side
//   public/home/packs-foil.webp  where bare foil shows: not through white or black ink, or the figures

import { BoxGeometry, BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Matrix4, Mesh, MeshStandardMaterial, Path, Quaternion, Shape, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SKY_GLSL, SKY_UNIFORMS } from '../env.js';
import { NOISE_GLSL, seeded } from '../look.js';

const HALF = 0.4;
const PACK = { w: 0.56, h: 0.796, d: 0.078, seal: 0.042 };
const STACK = 3; // packs per side
const STEP = 0.08; // from one to the next
const LOVECRAFT = 0, POE = 1;

/** One sealed pack: a cushion with flat, crimped ends. Its front faces +z. */
function packGeometry() {
  const around = 14; // points round the pack at one height: ten steps over the front, four behind
  const heights = [0.398, 0.356, 0.34, 0.312, 0.256, 0.12];
  const rows = [...heights, ...heights.map((y) => -y).reverse()];
  const position = [], index = [];
  const flatten = (v) => Math.sign(v) * Math.abs(v) ** 0.4; // between a circle and a box
  for (const y of rows) {
    const inside = Math.min(1, Math.max(0, (PACK.h / 2 - PACK.seal - Math.abs(y)) / 0.1));
    const full = Math.sqrt(1 - (1 - inside) ** 2);
    for (let i = 0; i < around; i++) {
      const a = i <= 10 ? Math.PI * (1 - i / 10) : (-Math.PI * (i - 10)) / 4;
      position.push(flatten(Math.cos(a)) * (PACK.w / 2) * (1 - 0.018 * full), y, flatten(Math.sin(a)) * (0.001 + (PACK.d / 2) * full));
    }
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < around; i++) {
    const a = j * around + i, b = j * around + ((i + 1) % around);
    index.push(a, a + around, b, b, a + around, b + around);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A rubber band round the bundle. */
function bandGeometry(y) {
  const square = (path, half, r) => path
    .absarc(half - r, -half + r, r, -Math.PI / 2, 0).absarc(half - r, half - r, r, 0, Math.PI / 2)
    .absarc(-half + r, half - r, r, Math.PI / 2, Math.PI).absarc(-half + r, -half + r, r, Math.PI, Math.PI * 1.5);
  const shape = square(new Shape(), HALF - 0.0005, 0.03);
  shape.holes.push(square(new Path(), HALF - 0.007, 0.024));
  return new ExtrudeGeometry(shape, { depth: 0.013, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, y - 0.0065, 0);
}

/** The cards themselves, standing in the middle. */
function deckGeometry(random) {
  const room = (HALF - STACK * STEP) * 2 - 0.01, count = 26, thick = room / count;
  return mergeGeometries(Array.from({ length: count }, (_, i) => colored(
    new BoxGeometry(room - random() * 0.01, 0.73 + random() * 0.008, thick * 0.94).toNonIndexed().translate(0, 0, (i + 0.5) * thick - room / 2),
    new Color('#efe6d2').multiplyScalar(0.7 + 0.3 * random()),
  )));
}

const colored = (geometry, color) => geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => color.toArray()).flat(), 3));

const FOIL_GLSL = /* glsl */ `
varying vec3 vAt, vRight;
varying vec2 vPrint;
uniform sampler2D uArt, uFoil;
uniform vec3 uSweep, uSweepColour;
uniform float uShow;
${SKY_UNIFORMS}
${SKY_GLSL}
${NOISE_GLSL}

// the grating under this pixel
vec3 across, along;  // view space: over the grooves, and with them
float metal;         // how much of it shows
float busy;          // 1 where it is too crumpled for a pixel to hold one streak: many dim ones, blurred
float silver;        // how far the colours have run together

/** Colour of a wavelength in nanometres. The bands are wide and run into each other: foil is no prism. */
vec3 spectrum(float nm) {
  vec3 d = (nm - vec3(612.0, 546.0, 464.0)) / vec3(66.0, 56.0, 46.0);
  float violet = (nm - 415.0) / 30.0;
  return exp(-d * d) * vec3(1.0, 0.82, 1.0) + vec3(0.14, 0.0, 0.14) * exp(-violet * violet);
}

/** What the grating sends from the light at l to the eye at v: a streak across the grooves, a faint veil beside it. */
vec3 diffract(vec3 l, vec3 v, vec3 n) {
  vec3 h = l + v;
  float miss = dot(h, along);
  float path = abs(dot(h, across)) * 1250.0; // nm from groove to groove: colours that fit it once, twice, three times add up
  vec3 c = spectrum(path) + 0.62 * spectrum(path / 2.0) + 0.36 * spectrum(path / 3.0);
  c = mix(c, vec3(dot(c, vec3(0.4, 0.4, 0.2))), 0.14 + 0.8 * silver);
  miss *= miss;
  return c * mix(exp(-miss * 40.0) + 0.16 * exp(-miss * 4.0), 0.22 * exp(-miss * 3.0), busy) * smoothstep(0.0, 0.2, dot(n, l));
}

vec3 bump(vec3 n, float height) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec3 a = cross(py, n), b = cross(n, px);
  float det = dot(px, a);
  return normalize(abs(det) * n - sign(det) * (dFdx(height) * a + dFdy(height) * b));
}

/** Folds in the film, running in from the seals. */
float pleats(vec2 p, float seed, float pixel) {
  return 0.7 * vnoise(vec2(p.x * 40.0 + seed, p.y * 5.0)) * (1.0 - smoothstep(0.006, 0.014, pixel))
    + 0.3 * vnoise(vec2(p.x * 92.0 + seed, p.y * 9.0)) * (1.0 - smoothstep(0.003, 0.006, pixel));
}

void wrap(inout vec4 colour, inout vec3 n, inout float rough, inout float metalness, inout vec3 light) {
  vec2 p = vAt.xy;
  vec2 uv = p / vec2(${PACK.w}, 0.8) + 0.5;
  vec3 v = normalize(vViewPosition);
  float pixel = max(length(fwidth(vAt)), 1e-5);
  float seed = vPrint.y * 17.0;
  float fromSeal = ${(PACK.h / 2 - PACK.seal).toFixed(3)} - abs(p.y); // negative on the crimped ends
  float crimp = (1.0 - smoothstep(-0.002, 0.002, fromSeal));
  bool front = vAt.z > 0.0;

  // the ends are cut in a zigzag
  float tooth = abs(fract(p.x * 44.0) - 0.5) * 2.0;
  colour.a = clamp((${(PACK.h / 2).toFixed(3)} - 0.007 * tooth - abs(p.y)) / pixel + 0.5, 0.0, 1.0);

  vec2 sheet = vec2((clamp(uv.x, 0.004, 0.996) + vPrint.x) * 0.5, uv.y);
  vec3 art = texture2D(uArt, sheet).rgb;
  metal = texture2D(uFoil, sheet).r;
  if (!front) { art = vec3(0.02, 0.022, 0.03); metal = 0.5; }
  float fold = smoothstep(0.86, 0.97, abs(p.x) / ${PACK.w / 2}); // the narrow sides, creased where the film is pulled round
  art *= 1.0 - 0.6 * fold;
  metal = mix(metal, 0.9, 0.7 * fold);
  metal = mix(metal, 0.85, crimp * 0.7);

  // foil remembers every hand that held it: soft dents, and creases down the narrow sides
  float dents = 0.6 * vnoise(vec2(p.x * 9.0 + seed, p.y * 6.0 + vAt.z * 20.0)) + 0.25 * vnoise(vec2(p.x * 20.0, p.y * 15.0 + seed));
  float creases = 0.7 * vnoise(vec2(p.y * 7.0 + seed, vAt.z * 42.0 + p.y * 5.0)) + 0.3 * vnoise(vec2(p.y * 17.0 - seed, vAt.z * 64.0 - p.y * 11.0));
  n = bump(n, dents * 0.008 * (1.0 - fold) + creases * fold * 0.013 * (1.0 - smoothstep(0.003, 0.009, pixel)));
  busy = clamp(length(fwidth(n)) * 3.0 - 0.15, 0.0, 1.0);

  // pleats beside the seals, fine ribs across them. When the ribs are too fine to see, plain silver
  vec3 right = normalize(vRight - n * dot(vRight, n)), up = cross(n, right);
  float ribs = crimp * (1.0 - smoothstep(0.002, 0.004, pixel));
  float deep = 0.009 * exp(-17.0 * max(fromSeal, 0.0)) * (1.0 - crimp), pleat = pleats(p, seed, pixel);
  n -= right * (deep * (pleats(p + vec2(0.002, 0.0), seed, pixel) - pleat) / 0.002 + 0.3 * cos(p.x * 460.0) * ribs);
  n = normalize(n - up * deep * 17.0 * pleat * sign(p.y));
  busy = max(busy, crimp * (1.0 - ribs));
  silver = max(busy, crimp * 0.6);
  // edge-on, or far away on the narrow sides, foil would only sparkle
  float far = fold * smoothstep(0.004, 0.011, pixel);
  metal *= smoothstep(0.02, 0.3, dot(n, v)) * (1.0 - 0.8 * far);

  // the grooves circle the brightest thing on the pack, like the tracks of a record
  vec2 heart = vPrint.x < 0.5 ? vec2(-0.006, -0.056) : vec2(-0.165, -0.05);
  vec2 q = p - heart;
  float r = length(q);
  float turn = atan(q.y, q.x) + (vnoise(vec2(atan(q.y, q.x) * 11.0, r * 9.0 + seed)) - 0.5) * 0.75 * smoothstep(0.02, 0.12, r);
  vec2 way = mix(vec2(cos(turn), sin(turn)), vec2(1.0, 0.0), max(crimp, float(!front)));
  right = normalize(vRight - n * dot(vRight, n));
  across = right * way.x + cross(n, right) * way.y;
  along = cross(n, across);

  // ink lies over the metal and tints it
  vec3 tint = mix(vec3(1.0), sqrt(max(art, 0.0)), 0.45);
  colour.rgb = art * (1.0 - 0.45 * metal);
  metalness = metal * 0.35;
  rough = mix(mix(0.48, 0.3, metal), 0.2, fold) + 0.5 * busy + 0.35 * far;
  vec3 mirrored = inverseTransformDirection(reflect(-v, n), viewMatrix);
  light += tint * metal * skyColor(mirrored) * 0.6 * smoothstep(-0.4, 0.2, mirrored.y);

  // held up to be looked at, it gets a little light of its own, and a lamp is carried past
  if (uShow > 0.0) {
    float lamp = max(dot(n, uSweep), 0.0);
    light += uShow * uSweepColour * (tint * metal * diffract(uSweep, v, n) * 2.4 + art * (0.22 + 0.6 * lamp * lamp));
  }
  metal *= dot(tint, vec3(0.333));
  if (colour.a <= CUT) discard;
}
`;

// Every light in the scene goes through the grating as well as over the paint.
const LIGHTS_GLSL = /* glsl */ `
void RE_Direct_Foil(const in IncidentLight directLight, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, p, n, v, coat, material, reflectedLight);
  float bright = dot(directLight.color, vec3(0.4, 0.4, 0.2));
  vec3 paler = mix(directLight.color, vec3(bright), 0.5); // or a fire would have no blue to split
  reflectedLight.directSpecular += min(paler * diffract(directLight.direction, v, n) * metal * 1.1, vec3(3.0));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Foil
`;

export function create({ env, load, quality }) {
  const art = load.texture('/home/packs.webp'), foil = load.texture('/home/packs-foil.webp', { srgb: false });
  for (const t of [art, foil]) { // printed fine, seen small
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
  }
  const uniforms = {
    ...env.uniforms,
    uArt: { value: art }, uFoil: { value: foil },
    uSweep: { value: new Vector3(0, 0, 1) }, uSweepColour: { value: new Color('#ffe3bd') }, uShow: { value: 0 },
  };
  const material = new MeshStandardMaterial({ alphaToCoverage: true });
  material.defines = { CUT: quality.msaa ? '0.0' : '0.5' };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 print; varying vec3 vAt, vRight; varying vec2 vPrint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vPrint = print; vRight = normalMatrix * instanceMatrix[0].xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FOIL_GLSL}\n${LIGHTS_GLSL}`)
      .replace('#include <emissivemap_fragment>', 'wrap(diffuseColor, normal, roughnessFactor, metalnessFactor, totalEmissiveRadiance);');
  };
  material.customProgramCacheKey = () => 'masterworks';

  const random = seeded(31);
  const packs = new InstancedMesh(packGeometry(), material, STACK * 4);
  const print = [], place = new Matrix4(), spin = new Matrix4(), tilt = new Quaternion(), one = new Vector3(1, 1, 1), lean = new Vector3(0, 0, 1);
  for (let side = 0; side < 4; side++) for (let i = 0; i < STACK; i++) {
    const at = new Vector3(-0.12 + random() * 0.004, (random() - 0.5) * 0.004, HALF - PACK.d / 2 - 0.001 - i * STEP);
    place.compose(at, tilt.setFromAxisAngle(lean, (random() - 0.5) * 0.012), one);
    packs.setMatrixAt(side * STACK + i, spin.makeRotationY((side * Math.PI) / 2).multiply(place));
    print.push((side + i) % 2 ? POE : LOVECRAFT, random());
  }
  packs.geometry.setAttribute('print', new InstancedBufferAttribute(new Float32Array(print), 2));
  packs.scale.set(0.985, 1, 0.985); // room for the bands

  const rubber = new Color('#c08a34');
  const inside = new Mesh(
    mergeGeometries([deckGeometry(random), ...[0.155, -0.2].map((y) => colored(bandGeometry(y), rubber))]),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  );

  const object = new Group();
  object.add(packs, inside);
  for (const mesh of object.children) mesh.castShadow = mesh.receiveShadow = true;

  return {
    object,
    size: [HALF * 2, HALF * 2, HALF * 2],
    update({ t }, focus) {
      // from the right, where the face that Woulder turns to us can catch it
      const a = 0.75 + Math.sin(t * 0.5) * 0.7;
      uniforms.uSweep.value.set(Math.sin(a) * 0.9, 0.36 + 0.12 * Math.sin(t * 0.31), Math.cos(a) * 0.9).normalize();
      uniforms.uShow.value = focus;
    },
  };
}
