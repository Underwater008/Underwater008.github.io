// Block 5: Fu 福, one of eighteen blessings. A torn sheet of red-dyed cloth with a brushed
// gold character, set in a thin clear tile, standing on its corner like a New Year
// decoration. The character is Xiao's own, lifted from a photograph (public/home/fu.webp:
// left half the distance to its edge, right half the relief of the brush). Everything
// inside the resin is one mesh and one shader.

import { BufferAttribute, BufferGeometry, Group, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, ShaderMaterial, ShapeUtils, Vector2, Vector3 } from 'three';
import { BLOCK } from '../../story.js';
import { NOISE_GLSL, seeded } from '../look.js';
import { CAST_GLSL, CAST_UNIFORMS, WALLS_FRAGMENT, WALLS_VERTEX, castOnce, createResin, seenThroughWalls } from '../resin.js';

const TILE = 0.25; // half the side of the clear tile
const EDGE = 0, CLOTH = 0.4, LEAF = 1; // what a vertex belongs to: torn edge to whole cloth, or gold leaf

/** Triangles with flat normals. `part` is one of the above, plus a random fraction for gold leaf. */
function createSoup() {
  const position = [], normal = [], part = [];
  const a = new Vector3(), b = new Vector3(), n = new Vector3();
  return {
    tri(corners, parts) {
      n.crossVectors(a.subVectors(corners[1], corners[0]), b.subVectors(corners[2], corners[0])).normalize();
      corners.forEach((p, i) => { position.push(...p); normal.push(...n); part.push(parts[i % parts.length]); });
    },
    build() {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
      g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1));
      return g;
    },
  };
}

const at = (p, z) => new Vector3(p.x, p.y, z);

function buildTile() {
  const soup = createSoup();
  const random = seeded(18);

  // the cloth: torn by hand, so each side is a slow wave with a bite out of it and a frayed edge
  const steps = 44, outer = [], inner = [];
  for (const bite of [0.006, 0.034, 0.014, 0.026]) {
    const [a, b, c] = [random() * 6, random() * 6, random() * 6], where = 0.25 + random() * 0.5, width = 0.08 + random() * 0.12;
    for (let i = 0; i < steps; i++) {
      const t = i / steps, half = TILE * 0.945;
      const nibble = 0.0035 * Math.sin(t * 31 + b) * Math.sin(t * 17 + c) + random() * 0.0055;
      const tear = 0.006 * (1 + Math.sin(t * 5 + a)) + bite * Math.exp(-(((t - where) / width) ** 2)) + nibble;
      const p = new Vector2(half - tear, half * (t * 2 - 1));
      p.multiplyScalar(1 - 0.2 * Math.max(0, p.length() / half - 1.27)); // no corner survives being torn
      p.rotateAround(new Vector2(), ((outer.length - i) / steps) * (Math.PI / 2) + Math.PI / 4);
      outer.push(p);
      inner.push(p.clone().multiplyScalar(1 - 0.024 / p.length()));
    }
  }
  const faces = ShapeUtils.triangulateShape(inner, []);
  for (const z of [0.0025, -0.0025]) {
    const turned = (points) => (z > 0 ? points : [...points].reverse());
    for (const f of faces) soup.tri(turned(f.map((i) => at(inner[i], z))), [CLOTH]);
    outer.forEach((p, i) => {
      const j = (i + 1) % outer.length;
      soup.tri(turned([at(p, z), at(outer[j], z), at(inner[j], z)]), turned([EDGE, EDGE, CLOTH]));
      soup.tri(turned([at(p, z), at(inner[j], z), at(inner[i], z)]), turned([EDGE, CLOTH, CLOTH]));
    });
  }

  // gold leaf: some pressed onto the cloth, some adrift in the resin
  for (let i = 0; i < 46; i++) {
    const loose = i > 27;
    let x, y;
    do { x = (random() * 2 - 1) * 0.32; y = (random() * 2 - 1) * 0.32; } while (Math.abs(x) + Math.abs(y) > 0.31 || (!loose && Math.hypot(x, y) < 0.17));
    const z = loose ? (random() < 0.75 ? 1 : -1) * (0.03 + random() * 0.12) : 0.0055;
    const size = (loose ? 0.004 : 0.0055) + 0.013 * random() ** 2.6;
    const tilt = loose ? 1.1 : 0.28;
    const u = new Vector3(1, 0, (random() - 0.5) * tilt).applyAxisAngle(new Vector3(0, 0, 1), random() * 6.3).normalize();
    const w = new Vector3(0, 0, 1).cross(u).add(new Vector3(0, 0, (random() - 0.5) * tilt)).normalize();
    const sides = 6 + Math.floor(random() * 4), long = 0.4 + random() * 0.5;
    const rim = Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + random() * 0.5, r = size * (0.42 + random() * 0.78);
      return new Vector3(x, y, z).addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r * long);
    });
    const middle = new Vector3(x, y, z + (random() - 0.3) * size * 0.35);
    const id = LEAF + (i + 0.5) / 46;
    for (let k = 0; k < sides; k++) soup.tri([middle, rim[k], rim[(k + 1) % sides]], [id]);
  }
  return soup.build();
}

const VERTEX = /* glsl */ `
attribute float aPart;
uniform mat3 uTurn; // the tile's own turning inside the block
varying vec3 vLocal, vWorld, vNormalWorld;
varying float vPart;
${WALLS_VERTEX}
void main() {
  vLocal = position;
  vPart = aPart;
  vec3 p = uTurn * position;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vNormalWorld = mat3(modelMatrix) * uTurn * normal;
  gl_Position = throughWall(p);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vLocal, vWorld, vNormalWorld;
varying float vPart;
uniform mat3 uTurn;
uniform sampler2D uFu, uSeal;
uniform float uTime, uFocus;
${CAST_UNIFORMS}
${NOISE_GLSL}
${CAST_GLSL}
${WALLS_FRAGMENT}
const float CHARACTER = 0.42;           // side of the square the character is drawn in
const vec3 GOLD = vec3(1.0, 0.7, 0.29);

vec2 page(vec2 uv, float half_) { return vec2((clamp(uv.x, 0.01, 0.99) + half_) * 0.5, clamp(uv.y, 0.01, 0.99)); }
float distanceIn(vec2 uv) { return (texture2D(uFu, page(uv, 0.0)).g - 0.5) * 0.109 * CHARACTER; } // + inside the stroke
float reliefIn(vec2 uv) { return texture2D(uFu, page(uv, 1.0)).g; }

void main() {
  float shown = cutToWall();
  vec3 view = normalize(vWorld - cameraPosition);
  vec3 n = normalize(vNormalWorld);
  mat3 block = blockAxes(), turn = block * uTurn;
  vec2 q = vLocal.xy;
  float pixel = length(fwidth(vLocal)) * 0.7;
  vec3 c;

  if (vPart > 0.9) {
    // gold leaf: crumpled foil. Now and then one of them catches the light.
    float id = fract(vPart) * 46.0;
    vec3 crumple = vec3(vnoise(vLocal * 210.0 + id), vnoise(vLocal * 210.0 + id + 7.0), vnoise(vLocal * 210.0 + id + 13.0)) - 0.5;
    c = GOLD * (0.35 + 1.4 * smoothstep(0.2, 0.8, 0.5 + crumple.z)) * metalInside(vWorld, normalize(n + crumple * 1.8), view, block);
    float since = fract(uTime * 0.045 + hash11(floor(id) + 3.0)) - 0.5;
    c += GOLD * uFocus * 2.6 * exp(-since * since * 3600.0) * (0.4 + crumple.x + crumple.y);
  } else {
    // red crepe, clouded where the dye pooled, torn along the edge
    float edge = vPart / 0.4;
    vec2 rib = mat2(0.7071, -0.7071, 0.7071, 0.7071) * q;
    float fray = vnoise(rib * vec2(330.0, 90.0)) * 0.7 + vnoise(q * 150.0) * 0.5;
    float torn = edge - fray * 0.42;
    shown *= clamp(torn / fwidth(torn) + 0.5, 0.0, 1.0);
    if (shown < 0.01) discard;

    vec3 off = lightInside(vWorld, n, block), through = lightInside(vWorld, -n, block);
    float pool = smoothstep(0.34, 0.62, fbm(q * 5.0 + 3.0) * 0.75 + 0.25 * fbm(q * 17.0) + 0.08 * (1.0 - smoothstep(0.04, 0.24, length(q))));
    vec3 red = mix(vec3(0.56, 0.062, 0.026), vec3(0.23, 0.007, 0.009), pool);
    float thin = 0.45 * smoothstep(0.56, 0.74, fbm(q * 62.0)) + 0.8 * (1.0 - smoothstep(0.1, 0.95, edge + 0.4 * fbm(q * 50.0) - 0.2));
    red = mix(red, vec3(0.66, 0.15, 0.04), thin); // orange where the paper is worn and along the tear
    float fine = 1.0 - smoothstep(0.2, 0.6, pixel * 150.0);
    red *= 1.0 + fine * (0.13 * sin((rib.x + 0.0022 * vnoise(q * 40.0)) * 900.0) + 0.3 * (vnoise(rib * vec2(260.0, 26.0)) - 0.5));
    red *= 0.8 + 0.4 * vnoise(q * 22.0 + 5.0);

    vec2 uv = q / CHARACTER + 0.5;
    float d = distanceIn(uv);
    float soak = 0.003 + 0.009 * vnoise(q * 34.0);
    float ink = 1.0 - smoothstep(soak * 0.3, soak + 0.001, -d);
    c = red * off * 0.7 + red * (0.3 + red) * through + off * 0.014;
    if (vLocal.z > 0.0) {
      // the character: gold brushed thickly over ink
      vec2 e = vec2(2.0 / 512.0, 0.0);
      float relief = reliefIn(uv);
      vec2 slope = vec2(relief - reliefIn(uv + e.xy), relief - reliefIn(uv + e.yx)) * 1.1;
      vec2 bank = vec2(d - distanceIn(uv + e.xy), d - distanceIn(uv + e.yx)) / (e.x * CHARACTER) * (1.0 - smoothstep(0.0, 0.006, d));
      vec3 m = normalize(n + turn * vec3(slope + bank * 0.4, 0.0));
      float paint = smoothstep(-pixel * 0.6, pixel * 0.6 + 0.0006, d) * smoothstep(0.05, 0.28, relief + d * 40.0);
      c = mix(c, vec3(0.012, 0.007, 0.008) * (off + 0.2), ink * 0.92);
      c = mix(c, mix(vec3(0.62, 0.36, 0.11), GOLD, relief) * (0.35 + 1.1 * relief * relief + 0.45 * relief) * metalInside(vWorld, m, view, block), paint);
    } else {
      // the back: ink that came through, the chip's aerial, and the seal stamped in gold
      c = mix(c, vec3(0.05, 0.002, 0.002) * (off + through), ink * 0.7);
      vec2 s = vec2(-q.x, q.y);
      float label = 1.0 - smoothstep(0.124, 0.127, max(abs(s.x), abs(s.y)));
      c *= mix(1.0, 0.72, label);
      float r = length(s * vec2(1.0, 0.92));
      float wire = smoothstep(0.55, 0.85, sin(r * 900.0)) * smoothstep(0.052, 0.056, r) * (1.0 - smoothstep(0.112, 0.116, r));
      wire = mix(wire, 0.3 * step(0.054, r) * step(r, 0.114), smoothstep(0.2, 0.8, pixel * 143.0));
      c = mix(c, vec3(0.62, 0.6, 0.6) * metalInside(vWorld, n, view, block), wire * 0.55);
      vec4 stamp = texture2D(uSeal, s / 0.27 + 0.5);
      float gilt = smoothstep(0.10, 0.34, stamp.r - stamp.g) * label;
      c = mix(c, GOLD * 0.9 * metalInside(vWorld, normalize(n + (vnoise(vLocal * 160.0) - 0.5) * 0.4), view, block), gilt);
    }
  }
  gl_FragColor = vec4(c, shown);
}`;

/** What the walls of the block mirror: a dim red diamond with a smudge of gold. */
const MIRRORED = /* glsl */ `
  float t = -from.z / dir.z;
  vec2 q = from.xy + dir.xy * t;
  float cover = (1.0 - smoothstep(0.30, 0.325, abs(q.x) + abs(q.y) + 0.03 * vnoise(q * 30.0))) * step(0.0, t) * step(t, reach);
  vec3 world = worldPoint(uTurn * vec3(q, 0.0)), n = toWorld(uTurn * vec3(0.0, 0.0, -sign(dir.z)));
  vec3 red = mix(vec3(0.34, 0.03, 0.014), vec3(0.12, 0.003, 0.004), smoothstep(0.36, 0.60, fbm(q * 5.0 + 3.0)));
  float gold = smoothstep(0.45, 0.7, vnoise(q * 22.0)) * (1.0 - smoothstep(0.12, 0.2, length(q)));
  return vec4(red * (lightAt(world, n) * 0.7 + lightAt(world, -n) * 0.4) + vec3(0.30, 0.18, 0.06) * gold * lightAt(world, n), cover * 0.85);`;

/** Around the cloth: the edges of the clear tile, and dye that ran before the resin set. */
const BLED = /* glsl */ `
  float side = sign(from.z);
  vec3 toFront = toWorld(uTurn * vec3(0.0, 0.0, side));
  vec2 q = from.xy - dir.xy * from.z / dir.z;
  vec3 world = worldPoint(uTurn * vec3(q, 0.0));
  float cloth = (1.0 - smoothstep(-0.012, 0.012, abs(q.x) + abs(q.y) - 0.315)) * step(0.0, -from.z / dir.z);

  // the tile's two rims, the far one hidden behind the cloth
  float line = 0.0, within = 0.0;
  for (float z = -1.0; z < 2.0; z += 2.0) {
    float t = (z * 0.024 - from.z) / dir.z;
    vec2 at = from.xy + dir.xy * t;
    vec2 d = abs(mat2(0.7071, -0.7071, 0.7071, 0.7071) * at) - ${(TILE - 0.045).toFixed(4)};
    float rim = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.045;
    float shown = step(0.0, t) * (z == side ? 1.0 : 1.0 - cloth);
    float wide = max(0.0016, pixel * 0.7);
    line += shown * (1.0 - smoothstep(0.0, wide, abs(rim))) * 0.0016 / wide * (0.35 + 1.1 * vnoise(at * 9.0 + z));
    within += shown * (1.0 - smoothstep(-wide, wide, rim)) * z * side;
  }
  vec3 light = lightAt(world, toFront) + lightAt(world, toWorld(uTurn * normalize(vec3(q, 0.001))));
  vec4 c = vec4(vec3(1.0, 0.62, 0.55) * (light * 0.9 + uHorizon * 0.5), 1.0) * min(line, 1.0) * 0.75;
  c += vec4(vec3(0.34, 0.07, 0.06) * light * 0.5, 0.3) * abs(within) * (1.0 - cloth) * (1.0 - c.a) * 0.5;

  // dye: a stain close to the edge, and a few drips
  float past = abs(q.x) + abs(q.y) - 0.292, below = step(q.y, 0.0);
  float stain = smoothstep(-0.02, 0.01, past) * (1.0 - smoothstep(0.0, 0.034, past)) * 0.4 * vnoise(q * 40.0);
  float lane = floor(q.x * 34.0), run = hash11(lane + 5.0);
  float middle = (lane + 0.35 + 0.3 * hash11(lane + 9.0)) / 34.0 + 0.0016 * sin(q.y * 60.0 + lane);
  float far = -(q.y + 0.292 - abs(middle)) / (0.085 * run * run + 0.01), thin = mix(0.0046, 0.0014, clamp(far, 0.0, 1.0));
  float drip = below * (1.0 - smoothstep(0.3, 1.0, far)) * smoothstep(-0.3, 0.0, far) * (1.0 - smoothstep(0.0, thin + pixel, abs(q.x - middle))) * step(0.4, run) * step(abs(middle), 0.24);
  float a = max(stain, drip * 0.7) * (1.0 - cloth * 0.9) * step(0.0, -from.z / dir.z);
  vec3 dye = vec3(0.42, 0.022, 0.016) * (lightAt(world, toFront) + lightAt(world, -toFront));
  return c + vec4(dye, 1.0) * a * (1.0 - c.a);`;

export function create(ctx) {
  const { env, load, quality } = ctx;
  const size = [BLOCK, BLOCK, BLOCK];
  const map = (url, srgb) => Object.assign(load.texture(url, { srgb }), { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, anisotropy: 8 });
  const turn = new Matrix4();
  const uniforms = {
    ...env.uniforms,
    uFu: { value: map('/home/fu.webp', false) },
    uSeal: { value: map('/home/linen-seal.webp', true) },
    uFocus: { value: 0 },
    uTurn: { value: new Matrix3() },
    uHalf: { value: new Vector3(...size).multiplyScalar(0.5) },
  };
  const tile = castOnce(new Mesh(seenThroughWalls(buildTile()), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, alphaToCoverage: quality.msaa > 0 })));

  const object = new Group();
  object.add(tile, createResin(ctx, { size, tint: '#d6e4e8', clarity: 0.9, mirrored: MIRRORED, bled: BLED, turn: uniforms.uTurn }).object);

  return {
    object,
    size,
    update({ t }, focus = 0) {
      uniforms.uFocus.value = focus;
      uniforms.uTurn.value.setFromMatrix4(turn.makeRotationY(Math.sin(t * 0.42) * 0.42 * focus));
    },
  };
}
