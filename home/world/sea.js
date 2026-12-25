// The sea. Three sizes of wave, each made where it is cheapest:
//
//   swell   a few long Gerstner waves that really move the mesh, out to the horizon
//   chop    one small tile of ocean, summed from many waves every frame into a texture;
//           mip-mapped, so that far waves melt into roughness instead of sparkling
//   surf    two breakers, and a thin sheet that runs up the sand to `waterEdge` (tide.js)
//
// What we see is mostly reflection: the sky by Fresnel, the sun, the boat and the fire through
// the slopes of the waves, and a little light coming through the thin tops of the crests.

import { BufferAttribute, BufferGeometry, Color, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { CAST, mix, smooth } from '../story.js';
import { LIGHT_GLSL, LIGHT_UNIFORMS, SKY_GLSL, SKY_UNIFORMS } from './env.js';
import { NOISE_GLSL, seeded } from './look.js';
import { painter } from './sky.js';
import { SEA_LEVEL, TIDE_GLSL, beachHeight } from './tide.js';

const TAU = Math.PI * 2;

// Heading in degrees (0 rolls straight onto the beach, + = drifts right), length and height in metres.
const SWELL = [
  [9, 34, 0.30],
  [-16, 21, 0.17],
  [28, 13.5, 0.085],
  [-41, 8.6, 0.048],
  [17, 5.7, 0.028],
];
const HEAVY = 0.62; // below 1 the water moves slower than in nature, which makes it bigger
const CHOP = 0.012; // how steep the small waves are: the mean square of their slope
const DRAUGHT = 0.12; // how deep the keel of the boat lies under water

// ---------------------------------------------------------------------------------
// The tile of small waves: slope x, slope z, height, how squeezed the crest is

const chopFragment = (count) => /* glsl */ `
  varying vec2 vUv;
  uniform vec4 uWaves[${count}]; // whole cycles per tile in x and z, steepness, phase
  void main() {
    vec2 p = vUv * ${TAU.toFixed(6)};
    // Water leans into its crests: look the waves up at the place this bit of water came from.
    vec2 lean = vec2(0.0);
    for (int i = 0; i < ${count}; i++) {
      vec4 w = uWaves[i];
      lean += w.xy / dot(w.xy, w.xy) * w.z * cos(dot(w.xy, p) + w.w);
    }
    p -= lean * 1.6;
    vec2 slope = vec2(0.0);
    float height = 0.0, squeeze = 0.0;
    for (int i = 0; i < ${count}; i++) {
      vec4 w = uWaves[i];
      float a = dot(w.xy, p) + w.w, k = length(w.xy);
      slope += w.xy / k * w.z * cos(a);
      height += w.z / k * sin(a);
      squeeze += w.z * sin(a);
    }
    gl_FragColor = vec4(slope / max(1.0 - 1.6 * squeeze, 0.3), height, squeeze);
  }`;

/** Waves for the tile: whole cycles, so that it repeats without a seam, mostly running with the wind. */
function chopWaves(count) {
  const random = seeded(41);
  const waves = [];
  while (waves.length < count) {
    const along = waves.length / (count - 1);
    const k = 2.2 * (27 / 2.2) ** along; // even steps from long to short
    const a = (random() + random() + random() - 1.5) * 1.33 * mix(0.55, 1.3, along) - 0.18;
    const x = Math.round(Math.sin(a) * k), z = Math.round(Math.cos(a) * k);
    if (!x && !z) continue;
    waves.push({ x, z, steep: Math.sqrt((2 * CHOP) / count) * (0.75 + 0.5 * random()), phase: random() * TAU, speed: Math.sqrt(Math.hypot(x, z)) * 1.3 * HEAVY });
  }
  return waves;
}

// ---------------------------------------------------------------------------------
// Foam, drawn once: how long each spot keeps its foam. Cut it at any height, and the holes
// in the lace are bigger or smaller. r lace, b clouds, a grain

const FOAM_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  ${NOISE_GLSL}
  vec2 hash22(vec2 p) { return vec2(hash21(p + 3.7), hash21(p.yx * 1.31 + 9.1)); }
  float tiled(vec2 p, float n) { // value noise that repeats every n cells
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define H(o) hash21(mod(i + o, n) + n * 0.37)
    return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y);
  }
  float clouds(vec2 uv, float n) { return tiled(uv * n, n) * 0.5 + tiled(uv * n * 2.0, n * 2.0) * 0.27 + tiled(uv * n * 4.0, n * 4.0) * 0.15 + tiled(uv * n * 8.0, n * 8.0) * 0.08; }
  /** Round holes of many sizes: 0 in the middle of a hole, 1 on its rim, more in between. */
  float holes(vec2 uv, float n) {
    vec2 p = uv * n, i = floor(p), f = fract(p);
    float d = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(x, y), id = mod(i + o, n) + n * 1.7;
      vec2 c = o + 0.5 + (hash22(id) - 0.5) * 0.9;
      float r = mix(0.22, 0.78, pow(hash21(id + 5.0), 1.4));
      d = min(d, length(f - c) / r);
    }
    return d;
  }
  void main() {
    vec2 warp = vec2(clouds(vUv, 4.0), clouds(vUv + 0.37, 4.0)) - 0.5;
    vec2 q = vUv + warp * 0.10;
    float lace = min(holes(q, 7.0), min(holes(q + 0.31, 15.0) * 1.12, holes(q + 0.77 + warp * 0.03, 34.0) * 1.3));
    float grain = tiled(vUv * 128.0, 128.0) * 0.6 + tiled(vUv * 256.0, 256.0) * 0.4;
    gl_FragColor = vec4(clamp(lace / 1.5, 0.0, 1.0), 0.0, clouds(vUv + 0.13, 5.0), grain);
  }`;

// ---------------------------------------------------------------------------------
// The surface, shared by the vertex and the fragment shader

const SURFACE = /* glsl */ `
  uniform float uTime;
  uniform vec4 uSwell[${SWELL.length}]; // wave vector, height, phase
  uniform vec4 uBoat; // x, how far the water under it is from sea level, z, 1 while it floats
  uniform float uBoatWave; // what the swell alone would do there
  const float LEAN = 0.9;
  const float SEA = ${SEA_LEVEL.toFixed(2)};
  ${TIDE_GLSL}
  float sq(float x) { return x * x; }

  /** How deep the still water is; negative over dry sand. */
  float depthAt(vec2 p) { return SEA - beachHeight(p); }

  /** 1 around the boat … 0 away from it. */
  float byTheBoat(vec2 p) { vec2 d = p - uBoat.xz; return uBoat.w * exp(-dot(d, d) / 40.0); }

  /** Waves die away over the shelf, and lie down around the boat. */
  float calm(vec2 p) { return smoothstep(0.05, 2.8, depthAt(p)) * (1.0 - 0.6 * byTheBoat(p)); }

  float wobble(float x, float id) { return sin(x * 0.31 + id * 2.7) * 0.5 + sin(x * 0.83 - id * 4.1) * 0.27 + sin(x * 1.9 + id * 7.3) * 0.12; }

  /**
   * Two breakers on their way in, in step with waterEdge: one arrives each time the
   * sheet turns to run up the beach. Returns height, slope along z, foam.
   */
  vec3 breakers(vec2 p) {
    vec3 sum = vec3(0.0);
    if (p.y < -24.0) return sum;
    for (int i = 0; i < 2; i++) {
      float turn = (uTime * 0.52 + p.x * 0.10 + 1.5708) / 6.28319 + float(i) * 0.5;
      float id = floor(turn), u = turn - id; // 0 far out … 1 at the beach
      float strength = (i == 0 ? 1.0 : 0.62) * (1.0 - smoothstep(0.84, 1.0, u)); // all gone when it starts over
      float at = mix(-17.0, -4.3, pow(u, 0.85)) + wobble(p.x, id + float(i) * 5.0) * mix(1.5, 0.5, u);
      float s = p.y - at; // + on the beach side
      float width = s > 0.0 ? 0.34 : 1.5;
      float ridge = 0.24 * strength * smoothstep(0.12, 0.72, u) * exp(-s * s / (width * width));
      float torn = smoothstep(-0.35, 0.5, wobble(p.x * 1.7 + 4.0, id * 1.7) + 0.25);
      float spill = strength * smoothstep(0.46, 0.8, u) * mix(0.25, 0.85, torn);
      sum += vec3(ridge, -2.0 * s / (width * width) * ridge, spill * (s > 0.0 ? exp(-s * s * 9.0) : exp(s * 0.75)));
    }
    return sum;
  }
`;

const vertexShader = /* glsl */ `
  varying vec3 vWorld, vAir;
  varying vec2 vRest;
  varying float vSwell;
  ${SURFACE} ${SKY_UNIFORMS} ${SKY_GLSL}
  void main() {
    vec2 p = position.xz;
    vRest = p;
    float still = calm(p) * (1.0 - smoothstep(160.0, 420.0, -p.y));
    vec3 w = vec3(p.x, 0.0, p.y);
    for (int i = 0; i < ${SWELL.length}; i++) {
      vec4 s = uSwell[i];
      float a = dot(s.xy, p) - s.w;
      w.y += s.z * sin(a) * still;
      w.xz += normalize(s.xy) * s.z * LEAN * cos(a) * still;
    }
    vSwell = w.y;
    w.y += SEA + breakers(p).x + (uBoat.y - uBoatWave) * byTheBoat(p);
    // over the beach the water is a thin sheet lying on the sand
    w.y = max(w.y, beachHeight(p) + 0.022);
    vWorld = w;
    vAir = skyColor(vec3(w.x - cameraPosition.x, 0.0, w.z - cameraPosition.z));
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); // the last row lies past the far plane, on the horizon
  }`;

const fragmentShader = /* glsl */ `
  uniform float uChopVariance;
  uniform vec3 uSea, uSeaLit, uBoatLight;
  uniform vec4 uHull; // the way it points (x, z), sailing, how far the wake bends
  uniform sampler2D tChop, tFoam;
  varying vec3 vWorld, vAir;
  varying vec2 vRest;
  varying float vSwell;
  ${SKY_UNIFORMS} ${LIGHT_UNIFORMS}
  ${SKY_GLSL} ${LIGHT_GLSL}
  ${SURFACE}

  /**
   * A light seen in moving water: the share of the little facets inside this pixel that
   * tilt just right. mean = the slope we can see, variance = slopes too small to see.
   */
  float glitter(vec3 toLight, vec3 toEye, vec2 mean, float variance) {
    vec3 h = normalize(toLight + toEye);
    float y = max(h.y, 0.05);
    vec2 need = -h.xz / y - mean;
    return exp(-0.5 * dot(need, need) / variance) / (6.2832 * variance * sq(sq(y)));
  }

  /** Foam that is left when \`amount\` of it has survived: 1 a full sheet, 0.3 lace, 0 nothing. */
  float lace(vec2 uv, float amount, float blur) {
    float cut = 1.0 - amount, soft = 0.09 + blur;
    vec4 t = texture2D(tFoam, uv);
    // thin at the rim of every hole, where one sees through it
    return smoothstep(cut - soft, cut + soft, t.r) * mix(0.5, 1.0, smoothstep(cut, cut + 0.4, t.r)) * mix(0.6, 1.0, t.a) * smoothstep(0.0, 0.12, amount);
  }

  void main() {
    float edge = waterEdge(vWorld.x, uTime);
    float inside = edge - vWorld.z; // how far behind the edge of the sheet
    float cover = clamp(inside / clamp(fwidth(inside), 1e-4, 0.5), 0.0, 1.0); // one soft pixel along the beach
    if (cover <= 0.0) discard;

    vec3 toEye = cameraPosition - vWorld;
    float dist = length(toEye);
    toEye /= dist;
    vec2 fx = dFdx(vRest), fy = dFdy(vRest); // the patch of water behind this pixel
    float reach = 0.5 * log2(dot(fx, fx) + dot(fy, fy) + 1e-7); // its size, in doublings of a metre

    // ---- The slope of the water. What is too small for the pixel comes back as roughness.
    float still = calm(vRest);
    vec2 slope = vec2(0.0);
    float squeeze = 0.0, variance = 0.0006;
    for (int i = 0; i < ${SWELL.length}; i++) {
      vec4 s = uSwell[i];
      float a = dot(s.xy, vRest) - s.w;
      float keep = exp(-(sq(dot(s.xy, fx)) + sq(dot(s.xy, fy))) * 0.06);
      slope += s.xy * s.z * cos(a) * keep;
      squeeze += length(s.xy) * s.z * sin(a) * keep;
      variance += 0.5 * dot(s.xy, s.xy) * s.z * s.z * (1.0 - keep * keep) * still;
    }
    slope *= still / max(1.0 - LEAN * squeeze * still, 0.4);
    vec3 surf = breakers(vRest);
    slope.y += surf.y;

    // gusts: the wind roughens the water in long patches and leaves others smooth
    float gust = smoothstep(0.30, 0.68, texture2D(tFoam, vRest / vec2(120.0, 47.0) + uTime * 0.0016).b);
    float ripple = mix(0.22, mix(0.62, 1.18, gust), still);
    ripple = max(ripple, 0.55 * byTheBoat(vRest)); // it bobs
    // the same tile three times, turned and scaled, so that it never shows as a tile
    const mat2 turnB = mat2(0.81, 0.59, -0.59, 0.81), turnC = mat2(0.94, 0.34, -0.34, 0.94);
    vec4 a = texture2D(tChop, vRest / 29.0 + 0.61);
    vec4 b = texture2D(tChop, turnB * vRest / 9.1);
    vec2 c3 = texture2D(tChop, turnC * vRest / 2.7 + 0.37).xy * turnC;
    vec2 b2 = b.xy * turnB;
    slope += a.xy * 0.8 * still + (b2 + c3 * 0.9) * ripple;
    variance += uChopVariance * ripple * ripple * (0.64 * smoothstep(-1.4, 4.2, reach) + smoothstep(-3.1, 2.6, reach) + 0.81 * smoothstep(-4.9, 0.8, reach));
    vec2 ds = abs(dFdx(slope)) + abs(dFdy(slope));
    variance += 0.2 * min(dot(ds, ds), 0.06);
    float rough = sqrt(variance);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

    // ---- Sky. At a low angle we see the sides of waves that face us, so rough water mirrors higher up.
    vec3 mirror = reflect(-toEye, n);
    mirror.y = abs(mirror.y);
    float fresnel = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 5.0 * exp(-2.69 * rough)) / (1.0 + 22.7 * rough * sqrt(rough));
    float up = smoothstep(0.34, 0.60, uDawn);
    // out at sea, against a low sun, it is mostly the shaded sides of the waves: deep and cold
    vec3 shade = mix(vec3(1.0), vec3(0.66, 0.74, 0.80), up * (1.0 - smoothstep(0.82, 1.0, uDawn)) * smoothstep(0.0, 0.4, still));
    vec3 c = skyColor(normalize(mirror + vec3(0.0, rough * 1.1, 0.0))) * shade * fresnel;

    // ---- Firelight. Straight on from the eye through the flame, the little faces that look
    // back at the beach catch it, the nearest most of all.
    vec2 toFire = uFireLightPos.xz - vWorld.xz;
    float far = length(toFire);
    float beyond = (vWorld.z - uFireLightPos.z) / (cameraPosition.z - uFireLightPos.z);
    float streak = exp(-sq((vWorld.x - mix(uFireLightPos.x, cameraPosition.x, beyond)) / (0.9 + 0.22 * far)));
    float face = clamp(dot(b2 + c3 * 1.3, -toFire / far) * 2.0 - 0.10, 0.0, 1.0);
    c += uFireLight * face * face * streak * 0.026 * exp(-far * 0.15);
    // and the light on anything that is not a mirror: foam, and sand under clear water
    vec3 matte = normalize(vec3(n.x * 1.4, 1.0, n.z * 1.4 + 0.25));
    vec3 light = lightAt(vWorld, matte) - fireAt(vWorld, matte) * (1.0 - streak);

    // ---- The water's own colour, light through the thin tops of waves, sand under the shallows.
    float crest = smoothstep(-0.1, 0.75, vSwell + surf.x * 1.6 + b.z * 0.5);
    float against = pow(max(dot(-toEye.xz, normalize(uSunDir.xz)) * 0.5 + 0.5, 0.0), 6.0);
    float film = max(vWorld.y - beachHeight(vWorld.xz) - 0.022, 0.0);
    float clear = exp(-film * 4.0);
    vec3 body = uSea + uSeaLit * (crest * crest * (0.10 + 0.6 * against * uDawn) + 0.10 * exp(-max(depthAt(vRest), 0.0) * 1.4));
    body = mix(body, light * vec3(0.036, 0.035, 0.034), clear);
    c += body * (1.0 - fresnel);

    // ---- The road of light under the sun, and a wide dim one around it. At night the same two
    // are a cold gleam from beyond the horizon that draws the backs of the waves.
    vec3 lamp = normalize(mix(vec3(uSunDir.x, 0.13, uSunDir.z), uSunDir, up));
    vec3 halo = normalize(mix(vec3(uSunDir.x * 0.5, 0.42, uSunDir.z), uSunDir, up));
    vec3 lampColor = mix(uHorizon * 0.010, uSunColor * 0.0018, up);
    float path = glitter(lamp, toEye, slope, variance + mix(0.035, 0.0, up))
      + mix(1.2, 0.35, up) * glitter(halo, toEye, slope * mix(1.0, 0.8, up), variance * mix(1.0, 3.0, up) + mix(0.026, 0.012, up));
    path *= 0.02 + 0.98 * pow(1.0 - clamp(dot(normalize(lamp + toEye), toEye), 0.0, 1.0), 5.0);
    c += min(lampColor * path / max(toEye.y, 0.04), vec3(10.0));

    // ---- The boat: a wavering image of it in the water, and the light it spills around itself.
    vec2 toBoat = vRest - uBoat.xz, bow = uHull.xy;
    float astern = -dot(toBoat, bow), abeam = dot(toBoat, vec2(-bow.y, bow.x)) - uHull.w * sq(max(astern, 0.0));
    if (uBoat.w > 0.0) {
      // Follow the mirrored ray to the upright plane through the middle of the boat, facing us.
      vec2 outward = normalize(cameraPosition.xz - uBoat.xz), across = vec2(-outward.y, outward.x);
      float t = dot(vWorld.xz - uBoat.xz, outward) / max(-dot(mirror.xz, outward), 0.02);
      if (t > 0.0) {
        vec3 hit = vWorld + mirror * t;
        float x = abs(dot(hit.xz - uBoat.xz, across)), y = hit.y - SEA - uBoat.y + ${DRAUGHT}; // from the middle of the keel
        // Is that inside its outline? Something between how it looks from the side (x) and from
        // the front (y): a short foot, ends that rise, the peak in the middle. Sizes as in boat.js.
        vec2 turned = abs(vec2(dot(bow, across), dot(bow, outward)));
        float wide = length(turned * vec2(1.1 + 0.75 * y, 0.2 + 0.88 * min(y, 0.43)));
        float u = min(x / dot(turned, vec2(1.7, 0.58)), 1.0);
        float top = max(0.43 + 0.38 * mix(1.0 - u * u, u * u, turned.x), 1.31 - 1.31 * x / dot(turned, vec2(1.04, 0.2)));
        float soft = 0.04 + rough * t * 1.1;
        float seen = (1.0 - smoothstep(wide - soft, wide + soft, x)) * (1.0 - smoothstep(top - soft, top + soft, y));
        // the lamp lies low in the hull, so that is where the paper glows most
        vec2 lamp = vec2(max(x - 0.8 * turned.x, 0.0), y - 0.2);
        seen /= 1.0 + 3.0 * dot(lamp, lamp) / (1.0 + soft * soft * 4.0);
        c += uBoatLight * uBoat.w * mix(0.12, 1.0, uHull.z) * seen * fresnel * 0.7 * exp(-t * 0.05) / (1.0 + soft * 0.6);
      }
      float oval = length(vec2(max(abs(astern) - 1.2, 0.0), abeam));
      c += uBoatLight * uBoat.w * vec3(0.52, 0.74, 0.94) * (0.09 * exp(-oval * 1.2) + 0.013 / (1.0 + oval * oval * 0.2)) * (0.6 + 0.8 * crest);
    }

    // ---- The air between us and the far water
    c = mix(c, vAir, (1.0 - exp(-dist / 420.0)) * mix(0.9, 0.5, smoothstep(0.3, 0.7, uDawn)));

    // ---- Foam: a bead at the very edge of the sheet, lace stretched out behind it, the
    // breakers, torn flecks on the backs of the swell, and the wake of the boat.
    float blur = clamp((reach + 5.0) * 0.07, 0.0, 0.5);
    float running = 0.5 + 0.5 * cos(uTime * 0.52 + vWorld.x * 0.10); // 1 the sheet runs up, 0 it drains
    vec2 drift = vec2(vWorld.x, vWorld.z - edge * 0.75); // foam is carried along, not quite as fast
    float patchy = texture2D(tFoam, vWorld.xz / 17.0 + uTime * 0.002).b;
    float bead = smoothstep(0.0, 0.03, inside) * exp(-inside * mix(16.0, 7.0, running));
    float sheet = exp(-inside * 1.25) * mix(0.34, 0.62, running) + surf.z * 0.75;
    float flecks = smoothstep(0.26, 0.6, vSwell + a.z * 1.6 + b.w * 0.5) * smoothstep(0.42, 0.62, patchy) * still;
    float foam = lace(drift / 2.3, clamp(sheet + (patchy - 0.5) * 0.5, 0.0, 1.0), blur);
    foam = max(foam, bead * (0.55 + 0.45 * texture2D(tFoam, drift / 0.9).a));
    foam = max(foam, lace(vRest * vec2(0.8, 1.0) / 5.3, flecks * 0.42, blur) * 0.7);
    if (uHull.z * uBoat.w > 0.0) {
      float s = max(astern - 0.4, 0.0), v = max(astern + 1.7, 0.0);
      float trail = exp(-sq(abeam / (0.42 + 0.055 * s))) * exp(-s / 8.0) * smoothstep(0.6, 1.8, astern);
      float arms = exp(-sq((abs(abeam) - 0.34 - 0.30 * v) / (0.14 + 0.03 * max(astern, 0.0)))) * exp(-v / 3.6) * smoothstep(-1.8, -1.1, astern);
      foam = max(foam, lace(vRest / 2.9, clamp(trail * 0.85 + arms * 0.6, 0.0, 1.0) * uHull.z, blur));
    }
    vec3 foamLight = light * 0.62 + uBoatLight * uBoat.w * 0.24 / (1.0 + dot(toBoat, toBoat) * 0.35);
    c = mix(c, foamLight, foam * 0.92);

    // ---- At the very edge the real sand shows through; deeper down its colour is part of the body.
    float open = clear * smoothstep(-4.4, -3.9, vWorld.z) * (1.0 - fresnel) * (1.0 - foam * 0.9);
    gl_FragColor = vec4(max(c - body * open, 0.0), 1.0 - open) * cover;
  }`;

/** Rows get longer and wider apart with distance; the last one is past the horizon. */
function grid(columns, rows) {
  const position = new Float32Array((columns + 1) * (rows + 1) * 3), index = [];
  let i = 0;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const z = r === rows ? -60000 : -2.4 - 17 * v - 700 * v ** 4.2;
    const half = 44 - z * 1.05;
    for (let c = 0; c <= columns; c++) {
      const u = (c / columns) * 2 - 1;
      position[i++] = half * Math.sign(u) * Math.abs(u) ** 1.25;
      position[i++] = 0;
      position[i++] = z;
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const k = r * (columns + 1) + c, up = k + columns + 1;
    index.push(k, k + 1, up, up, k + 1, up + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

export function create({ env, renderer, quality }) {
  const modest = quality.tier === 0;
  const tile = (size, options) => new WebGLRenderTarget(size, size, {
    wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: modest ? 2 : 4, ...options,
  });
  const foam = tile(512);
  painter(renderer, foam, FOAM_FRAGMENT)();

  const waves = chopWaves(modest ? 22 : 40);
  const phases = waves.map((w) => new Vector4(w.x, w.z, w.steep, 0));
  const chop = tile(modest ? 128 : 256, { type: HalfFloatType });
  const paintChop = painter(renderer, chop, chopFragment(waves.length), { uWaves: { value: phases } });

  const swell = SWELL.map(([heading, length, height]) => {
    const k = TAU / length, a = (heading * Math.PI) / 180;
    return { wave: new Vector4(Math.sin(a) * k, Math.cos(a) * k, height, 0), speed: Math.sqrt(9.81 * k) * HEAVY };
  });
  const uniforms = {
    ...env.uniforms,
    tChop: { value: chop.texture },
    tFoam: { value: foam.texture },
    uChopVariance: { value: waves.reduce((sum, w) => sum + 0.5 * w.steep * w.steep, 0) },
    uSwell: { value: swell.map((s) => s.wave) },
    uBoat: { value: new Vector4(0, 0, -46, 0) },
    uBoatWave: { value: 0 },
    uBoatLight: { value: new Color('#ffeccc').multiplyScalar(1.5) },
    uHull: { value: new Vector4(0, 1, 0, 0) },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true });
  const object = new Mesh(modest ? grid(80, 70) : grid(128, 104), material);
  object.frustumCulled = false;
  object.renderOrder = -8; // after the stars, before anything else that is see-through

  /** The swell alone, at a point: the same sum as in the vertex shader. */
  function swellAt(x, z) {
    let y = 0;
    for (const { wave } of swell) y += wave.z * Math.sin(wave.x * x + wave.y * z - wave.w);
    return y * smooth(0.05, 2.8, SEA_LEVEL - beachHeight(x, z));
  }

  const past = new Vector3();
  return {
    object,
    update(stage) {
      for (const s of swell) s.wave.w = (s.speed * stage.t) % TAU;
      for (let i = 0; i < waves.length; i++) phases[i].w = waves[i].phase - ((waves[i].speed * stage.t) % TAU);
      paintChop();

      // The water rises to meet the boat. Its light goes out while the resin sets around it.
      const b = stage.boat, floats = b.cast ? 0 : 1 - smooth(CAST - 0.14, CAST, stage.p);
      uniforms.uBoat.value.set(b.pos.x, b.pos.y + DRAUGHT - SEA_LEVEL, b.pos.z, floats);
      uniforms.uBoatWave.value = swellAt(b.pos.x, b.pos.z) * (1 - 0.6 * floats);
      // The wake follows the way it came: how far has the path bent, some metres back?
      const bowX = -Math.cos(b.yaw), bowZ = Math.sin(b.yaw);
      let bend = 0;
      if (b.sailing > 0) {
        stage.layout.boatPath.getPoint(Math.max(0, b.k - 0.22), past).sub(b.pos);
        const back = -(past.x * bowX + past.z * bowZ);
        if (back > 1) bend = (past.x * -bowZ + past.z * bowX) / (back * back);
      }
      uniforms.uHull.value.set(bowX, bowZ, b.sailing, bend);
    },
  };
}
