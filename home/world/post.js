// The camera. The scene arrives as linear light and leaves as a photograph: bloom, lens,
// film, grain. And the world made of writing: while a visitor talks to Woulder, the same
// photograph is set in type, and the type is the manifesto.

import {
  BufferGeometry, Camera, DataTexture, DepthTexture, Float32BufferAttribute, FloatType, HalfFloatType, Matrix4,
  Mesh, NearestFilter, RedFormat, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget,
} from 'three';
import { manifesto } from '../content.js';
import { clamp, mix, smooth } from '../story.js';
import { seeded } from './look.js';

/** The film curve. Every module is judged through this, so keep it in one place. */
export const FILM_GLSL = /* glsl */ `
vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1./2.4))-.055, step(.0031308, c)); }
`;

const LUMA_GLSL = 'float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }';
const DEVELOP_GLSL = /* glsl */ `
${FILM_GLSL} ${LUMA_GLSL}
uniform float uExposure;
vec3 develop(vec3 light) { return toSRGB(film(light * uExposure)); }
`;

// ---------------------------------------------------------------------------------
// Full-screen passes. `const p = pass(shader, uniforms)`, then `p.render(target)`; null is the screen.

const triangle = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
const vertexShader = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const flat = new Camera(); // the triangle is already where it should be

const passesFor = (renderer) => (fragmentShader, uniforms, defines = {}) => {
  const mesh = new Mesh(triangle, new ShaderMaterial({ vertexShader, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false;
  return {
    uniforms,
    /** Build the shader before it is needed: compiling in the middle of a scroll would be felt. */
    warm(target) {
      renderer.setRenderTarget(target);
      renderer.compile(mesh, flat);
    },
    render(target) {
      renderer.setRenderTarget(target);
      renderer.render(mesh, flat);
    },
  };
};

const buffer = (options) => new WebGLRenderTarget(1, 1, { depthBuffer: false, ...options });
const NEAREST = { minFilter: NearestFilter, magFilter: NearestFilter };

// ---------------------------------------------------------------------------------
// Bloom: light scattered in the glass. Everything leaks a few percent of itself into its
// surroundings, near and far. There is no threshold and nothing is added, it only moves.

const SHRINK = /* glsl */ `
${LUMA_GLSL}
varying vec2 vUv;
uniform sampler2D tFrom;
uniform vec2 uTexel;
/** Clamped, because the smoothed edge of a shape can come out as less than no light. */
vec3 at(float x, float y) { return min(max(vec3(0.), texture2D(tFrom, vUv + vec2(x, y) * uTexel).rgb), 60.); }
void main() {
  vec3 middle = (at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) * .25;
#ifdef CHEAP
  gl_FragColor = vec4(middle, 1.);
#else
  // thirteen taps, read as five overlapping boxes, so that nothing pulses as it moves
  vec3 a = at(-2., 2.), b = at(0., 2.), c = at(2., 2.), d = at(-2., 0.), e = at(0., 0.), f = at(2., 0.), g = at(-2., -2.), h = at(0., -2.), i = at(2., -2.);
  vec3 box[5] = vec3[5](middle * 4., a + b + d + e, b + c + e + f, d + e + g + h, e + f + h + i);
  vec4 sum = vec4(0.);
  for (int n = 0; n < 5; n++) {
    vec3 light = box[n] * .25;
    float weight = n == 0 ? .5 : .125;
  #ifdef FIRST
    weight /= 1. + luma(light); // one star or spark must not light up a whole tile
  #endif
    sum += vec4(light, 1.) * weight;
  }
  gl_FragColor = vec4(sum.rgb / sum.a, 1.);
#endif
}`;

const GROW = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tFine, tWide;
uniform vec2 uTexel;
vec3 at(float x, float y) { return texture2D(tWide, vUv + vec2(x, y) * uTexel).rgb; }
void main() {
  vec3 wide = at(0., 0.) * .25
    + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * .125
    + (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.)) * .0625;
  gl_FragColor = vec4(mix(texture2D(tFine, vUv).rgb, wide, .7), 1.);
}`;

function createBloom(pass, tier) {
  const levels = [3, 5, 7][tier];
  const down = Array.from({ length: levels }, () => buffer({ type: HalfFloatType }));
  const up = down.slice(1).map(() => buffer({ type: HalfFloatType }));
  const from = { tFrom: { value: null }, uTexel: { value: new Vector2() } };
  const both = { tFine: { value: null }, tWide: { value: null }, uTexel: { value: new Vector2() } };
  const shrinkFirst = pass(SHRINK, from, tier ? { FIRST: '' } : { CHEAP: '' });
  const shrink = pass(SHRINK, from, tier ? {} : { CHEAP: '' });
  const grow = pass(GROW, both);

  return {
    glow: up[0].texture, // the scattered light
    blur: (level) => down[Math.min(level, levels - 1)].texture, // the scene, half as big with every level
    haze: (level) => up[Math.min(level, levels - 2)].texture, // only the glow that is wider than that level
    resize(w, h) {
      down.forEach((t, i) => {
        const size = (tier ? 2 : 4) * 2 ** i;
        t.setSize(Math.max(1, Math.round(w / size)), Math.max(1, Math.round(h / size)));
        up[i]?.setSize(t.width, t.height);
      });
    },
    render(scene) {
      down.forEach((t, i) => {
        const source = i ? down[i - 1] : scene;
        from.tFrom.value = source.texture;
        from.uTexel.value.set(1 / source.width, 1 / source.height);
        (i ? shrink : shrinkFirst).render(t);
      });
      for (let i = levels - 2; i >= 0; i--) {
        const wide = up[i + 1] ?? down[i + 1];
        both.tFine.value = down[i].texture;
        both.tWide.value = wide.texture;
        both.uTexel.value.set(1 / wide.width, 1 / wide.height);
        grow.render(up[i]);
      }
    },
  };
}

// ---------------------------------------------------------------------------------
// The photograph

/** Film grain: noise without its finest and its slowest waves. Laid down pixel for pixel, scaling it would show as a pattern. */
function grainTexture(dpr) {
  const size = 256;
  const random = seeded(7);
  const average = (from, reach) => {
    const slide = (a, dx, dy) => a.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += a[(((i >> 8) + k * dy) & 255) * size + ((i + k * dx) & 255)];
      return sum / (2 * reach + 1);
    });
    return slide(slide(from, 1, 0), 0, 1);
  };
  const dense = dpr > 1.25;
  const white = Float32Array.from({ length: size * size }, () => random() + random() + random() - 1.5);
  const soft = average(white, 1);
  const slow = average(white, dense ? 3 : 2);
  const grain = white.map((v, i) => mix(v, soft[i], dense ? 1 : 0.5) - slow[i]);
  const spread = Math.sqrt(grain.reduce((sum, v) => sum + v * v, 0) / grain.length);
  const t = new DataTexture(grain.map((v) => v / spread), size, size, RedFormat, FloatType);
  t.needsUpdate = true;
  return t;
}

const PHOTOGRAPH_GLSL = /* glsl */ `
${DEVELOP_GLSL}
varying vec2 vUv;
uniform sampler2D tScene, tGlow, tNear, tGrain;
uniform vec2 uSize;
uniform ivec2 uShift;
uniform float uVignette, uNear, uDpr;

vec3 photograph(vec2 uv) {
  vec3 light = min(max(vec3(0.), texture2D(tScene, uv).rgb), 100.);
#ifdef FOREGROUND
  // the sand right in front of the lens is a little soft
  if (uv.y < uNear) {
    float soft = (1.0 - smoothstep(0., uNear, uv.y));
    vec2 r = 2.2 * uDpr * soft / uSize;
    vec3 blur = texture2D(tNear, uv + r * vec2(.9, .4)).rgb + texture2D(tNear, uv + r * vec2(-.4, .9)).rgb
      + texture2D(tNear, uv + r * vec2(-.9, -.4)).rgb + texture2D(tNear, uv + r * vec2(.4, -.9)).rgb;
    light = mix(light, blur * .25, min(soft * 1.6, 1.));
  }
#endif
  vec3 glow = texture2D(tGlow, uv).rgb;
  light = mix(light, glow, .07);
  // halation: very bright light bounces off the back of the film and comes out red
  light += vec3(1., .3, .1) * max(luma(glow) - .9, 0.) * .06;
  vec2 q = (uv - .5) * vec2(1., .86);
  light *= 1. - uVignette * smoothstep(.1, .45, dot(q, q));
  return develop(light);
}

/** Strongest in the mid-darks, never quite absent: it also hides the steps of 8-bit colour. */
vec3 grain(vec3 c, float amount) {
  float l = luma(c), speck = texelFetch(tGrain, (ivec2(gl_FragCoord.xy) + uShift) & 255, 0).r;
  return c + speck * (.0033 + amount * .044 * l * exp(-l * 4.5));
}`;

const PRINT = /* glsl */ `
${PHOTOGRAPH_GLSL}
void main() { gl_FragColor = vec4(grain(photograph(vUv), 1.), 1.); }`;

// ---------------------------------------------------------------------------------
// The world made of writing

/** The characters in glyphs.webp, in order, and how they are laid out. home/lab/make-glyphs.mjs draws them. */
export const GLYPHS = ` !"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_\`abcdefghijklmnopqrstuvwxyz{|}~‘’“”–—…¶·é`;
export const TYPE = { cell: [34, 60], columns: 35, weights: [300, 350, 450, 750, 900] };

const LINES = Math.ceil(GLYPHS.length / TYPE.columns);
const SETTLE = 0.2; // how far behind the ring the writing has calmed down, as a share of its whole way

// The ring is a dome of light that grows out of the fire. Against the sky it is a circle;
// where it stands on the ground it follows the ground.
const DOME_GLSL = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uUnproject;
uniform vec3 uEye;
/** From the camera to whatever is seen at uv. */
vec3 sight(vec2 uv) {
  vec4 p = uUnproject * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.);
  return p.xyz / p.w - uEye;
}`;

// By night light letters on black, by day ink on paper. Day comes the way it does outside:
// first where it is brightest.
const DAYLIGHT_GLSL = /* glsl */ `
uniform float uNight;
float daylight(float l) { return smoothstep(uNight - .08, uNight + .08, l); }`;

// Type at the size of the screen's own pixels: the exact average of the big letter under each one.
const CAST = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSheet;
uniform vec2 uPixel;
void main() {
  float ink = 0.;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) ink += texture2D(tSheet, vUv + (vec2(x, y) - 1.5) * .25 * uPixel).r;
  gl_FragColor = vec4(ink / 16.);
}`;

// One texel per character: rgb the colour of its ink, a its weight (0 light … 1 black).
const COMPOSE = /* glsl */ `
${DEVELOP_GLSL} ${DOME_GLSL} ${DAYLIGHT_GLSL}
uniform sampler2D tScene, tSoft, tHaze;
uniform vec2 uCell;
uniform float uLift;
/** Letters cover a third of the page at most, so the night has to be written brighter than it is. */
float lift(float l) { return 1. - exp(-uLift * l); }
void main() {
  vec2 uv = gl_FragCoord.xy * uCell;
  uv.y = 1. - uv.y;
  vec3 sum = vec3(0.), peak = vec3(0.);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 5; x++) {
    vec3 c = film(max(texture2D(tScene, uv + ((vec2(x, y) + .5) / vec2(5., 8.) - .5) * uCell).rgb, 0.) * uExposure);
    sum += c;
    peak = max(peak, c);
  }
  vec3 c = toSRGB(mix(sum / 40., peak, .12)); // without the peak there would be no stars
  float l = luma(c), around = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++)
    around += lift(luma(develop(texture2D(tSoft, uv + vec2(x, y) * vec2(2.6, 1.6) * uCell).rgb))) / 25.;

  // things are set in bold, the world they stand in is set light
  vec3 at = uEye + sight(uv);
  float solid = smoothstep(0., .12, at.y) * (1.0 - smoothstep(6.5, 7.5, length(at.xz)));

  float t = lift(l);
  t = clamp(t + .6 * (t - around), t * .65, 1.);
  t = mix(t, .25 + .75 * t, solid);
  vec4 night = vec4(c / max(l, .02) * (.08 + .92 * t), mix(t, .5 + .5 * t, solid));
  vec3 dark = max(mix(vec3(l), c, 1.5), 0.) * min(1., mix(.2, .12, solid) / max(l, .01)); // ink, a little richer than what it describes
  vec4 day = vec4(dark, mix(1. - l, 1. - .4 * l, solid));
  gl_FragColor = mix(night, day, daylight(luma(develop(texture2D(tHaze, uv).rgb))));
}`;

const WRITE = /* glsl */ `
${PHOTOGRAPH_GLSL} ${DOME_GLSL} ${DAYLIGHT_GLSL}
#define COLUMNS ${TYPE.columns}
#define LINES ${LINES}
#define WEIGHTS ${TYPE.weights.length}
#define SETTLE ${SETTLE.toFixed(3)}
uniform sampler2D tCells, tType, tText, tHaze, tAround;
uniform ivec2 uCell;
uniform int uLength, uColumns;
uniform vec3 uHearth;
uniform vec2 uWoulder;
uniform float uFront, uReach, uTime, uThink, uTalk;

/** How far the dome has to grow to cover what is seen along a ray: 0 at the fire, 1 in the last corner. */
float domeAt(vec3 ray) {
  vec3 fire = uHearth - uEye;
  float nearest = clamp(dot(fire, ray) / dot(ray, ray), 0., 1.);
  return min(distance(fire, ray * nearest) / uReach, 1.);
}

float hash(ivec2 p) {
  uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  return float(n ^ (n >> 15)) / 4294967295.;
}

/** The ink a character leaves on one pixel of its cell. */
float ink(int glyph, ivec2 pixel, float weight) {
  float w = clamp(weight, 0., .999) * float(WEIGHTS - 1);
  ivec2 p = ivec2(glyph % COLUMNS, glyph / COLUMNS + int(w) * LINES) * uCell + pixel;
  p.y = textureSize(tType, 0).y - 1 - p.y;
  return mix(texelFetch(tType, p, 0).r, texelFetch(tType, p - ivec2(0, LINES * uCell.y), 0).r, fract(w));
}

vec3 writing(vec3 photo, vec2 uv) {
  ivec2 pixel = ivec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y), cell = pixel / uCell;
  vec2 middle = (vec2(cell) + .5) * vec2(uCell) / uSize;
  float order = domeAt(sight(vec2(middle.x, 1. - middle.y)));
  float age = (uFront - order) / SETTLE;

  // The manifesto, in reading order. Every seven seconds a pulse from the fire moves it on by one letter.
  float beat = (uTime - order * 2.5) / 7.;
  int i = cell.y * uColumns + cell.x + uLength + int(floor(beat));
  // Right behind the ring the letters are still looking for their place.
  if (age < .15 + .85 * hash(cell)) i = int(hash(cell + int(floor(age * 6.)) * 7) * float(uLength));
  int glyph = int(texelFetch(tText, ivec2(i % uLength, 0), 0).r * 255. + .5);

  // Fresh letters are heavier. So are those the pulse passes, the ripples that run out from
  // Woulder while he thinks, and the words around him when he speaks.
  float far = length((middle - uWoulder) * vec2(uSize.x / uSize.y, 1.));
  float fresh = max(1. - clamp(age, 0., 1.), .4 * exp(-fract(beat) * 14.));
  fresh = max(fresh, uThink * exp(-far * 2.) * pow(max(.5 + .5 * sin(far * 24. - uTime * 5.), 0.), 6.));
  fresh = max(fresh, uTalk * exp(-far * far * 14.) * .6);

  vec4 type = texelFetch(tCells, cell, 0);
  vec3 haze = develop(texture2D(tHaze, uv).rgb);
  float day = daylight(luma(haze));
  float weight = type.a + fresh * .4;
  // Each letter still carries the outline of what it stands in front of.
  float outline = (luma(photo) + .03) / (luma(develop(texture2D(tAround, uv).rgb)) + .03);
  vec3 colour = type.rgb * clamp(outline, .1, 1.5) * (1. + fresh * mix(1., -.5, day));
  vec3 black = mix(haze * .16, photo * .37, type.a * .7) + vec3(.012, .018, .022);
  vec3 white = mix(mix(vec3(1., .98, .93), haze, .25), photo, .45);
  vec3 page = mix(mix(black, white, day), colour, ink(glyph, pixel - cell * uCell, weight) * min(.5 + .5 * weight, 1.));
  // Woulder's face stays a picture. By the pixel, or it would break up into the cells of the letters.
  float face = length((vec2(uv.x, 1. - uv.y) - uWoulder) * vec2(uSize.x / uSize.y, 1.));
  page = mix(page, photo, (1. - smoothstep(.05, .085, face)) * .85 * clamp(age, 0., 1.));
  if (uFront > .999 + SETTLE) return page;

  // The photograph flares up as the ring reaches it, and goes out behind it.
  vec3 ray = sight(uv);
  float dome = domeAt(ray), behind = uFront - dome;
  float leaving = (1.0 - smoothstep(.9, 1.02, uFront));
  float flare = (1.0 - smoothstep(0., .07, abs(behind))) * leaving;
  vec3 image = mix(photo * (1. + 1.2 * flare * (1. - photo)), page, smoothstep(0., .3 * SETTLE, behind));

  // The ring: one bright contour, three fading ones behind it, and the line where the far side
  // stands on the sea. (Along the outline of things the distance jumps, there is no line to draw.)
  float line = 0., px = max(fwidth(dome), 1e-5) * uDpr;
  if (px < .012) {
    float glint = .55 + .45 * sin(uv.x * 7. - uv.y * 5. - uTime * .8); // light sliding along a glass rim
    line = (.35 + .65 * glint) * (1.0 - smoothstep(.3, 1.4, abs(behind) / px))
      + .35 * (1.0 - smoothstep(.2, 1., abs(behind - .035) / px))
      + .22 * (1.0 - smoothstep(.2, 1., abs(behind - .08) / px))
      + .13 * (1.0 - smoothstep(.2, 1., abs(behind - .135) / px));
  }
  float foot = distance(uHearth - uEye, ray) / uReach;
  px = max(fwidth(foot), 1e-5) * uDpr;
  if (px < .012 && behind > .01) line += .3 * (1.0 - smoothstep(.2, 1., abs(uFront - foot) / px));
  vec3 light = mix(vec3(1., .66, .34), vec3(1., .9, .76), smoothstep(.05, .7, uFront));
  return image + light * line * leaving * (1. - image * .6);
}

void main() { gl_FragColor = vec4(grain(writing(photograph(vUv), vUv), .5), 1.); }`;

function createWriting({ renderer, camera, env, load }, pass, film, bloom, print, defines) {
  const letters = [...`${manifesto.join(' ¶ ')} ¶ `].map((c) => Math.max(0, GLYPHS.indexOf(c)));
  const text = new DataTexture(Uint8Array.from(letters), letters.length, 1, RedFormat);
  text.needsUpdate = true;

  const sheet = load.texture('/home/glyphs.webp', { srgb: false });
  const type = buffer({ format: RedFormat, ...NEAREST });
  const cells = buffer({ type: HalfFloatType, ...NEAREST });
  const shared = {
    tScene: print.tScene, uExposure: print.uExposure,
    tDepth: { value: film.depthTexture }, uUnproject: { value: new Matrix4() }, uEye: { value: new Vector3() },
    tHaze: { value: bloom.haze(2) },
    uNight: { value: 1 }, // how bright a place has to be to be written as day
  };
  const cast = pass(CAST, { tSheet: { value: sheet }, uPixel: { value: new Vector2() } });
  const compose = pass(COMPOSE, { ...shared, tSoft: { value: bloom.blur(2) }, uCell: { value: new Vector2() }, uLift: { value: 3 } });
  const write = pass(WRITE, {
    ...print, ...shared,
    tCells: { value: cells.texture }, tType: { value: type.texture }, tText: { value: text }, tAround: { value: bloom.blur(3) },
    uCell: { value: new Vector2(1, 1) }, uLength: { value: letters.length }, uColumns: { value: 1 },
    uHearth: { value: new Vector3(0, 0.6, 0) }, uWoulder: { value: new Vector2() },
    uFront: { value: 0 }, uReach: { value: 1 }, uTime: env.uniforms.uTime, uThink: { value: 0 }, uTalk: { value: 0 },
  }, defines);

  const fire = new Vector3();
  const v = new Vector3();
  /** How big the dome is when it reaches the last corner of the picture. */
  function reach() {
    const from = shared.uEye.value;
    fire.copy(write.uniforms.uHearth.value).sub(from);
    let far = 0;
    for (let i = 0; i < 4; i++) {
      v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(camera).sub(from).normalize();
      const ground = v.y < 0 ? -from.y / v.y : Infinity;
      far = Math.max(far, v.multiplyScalar(clamp(v.dot(fire), 0, ground)).distanceTo(fire));
    }
    return far;
  }

  let ready = false;
  return {
    resize(w, h, dpr) {
      const phone = w < h;
      const cw = Math.round((phone ? 7 : 8.5) * dpr);
      const ch = Math.round((phone ? 12.5 : 15) * dpr);
      const columns = Math.ceil(w / cw);
      cells.setSize(columns, Math.ceil(h / ch));
      compose.uniforms.uCell.value.set(cw / w, ch / h);
      write.uniforms.uCell.value.set(cw, ch);
      write.uniforms.uColumns.value = columns;
      type.setSize(TYPE.columns * cw, LINES * TYPE.weights.length * ch);
      cast.uniforms.uPixel.value.set(1 / type.width, 1 / type.height);
      ready = false;
    },
    /** Get the type ready as soon as it has loaded, so that nobody has to wait for it later. */
    prepare() {
      if (ready || !sheet.image?.width) return;
      cast.render(type);
      compose.warm(cells);
      write.warm(null);
      ready = true;
    },
    render(stage) {
      shared.uEye.value.setFromMatrixPosition(camera.matrixWorld);
      shared.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      shared.uNight.value = mix(1.1, -0.1, smooth(0.42, 0.64, stage.dawn));
      compose.uniforms.uLift.value = mix(4.5, 1.6, smooth(0, 0.35, stage.dawn));
      compose.render(cells);

      const u = write.uniforms;
      u.uReach.value = reach();
      u.uFront.value = stage.text * (1 + SETTLE);
      u.uThink.value = stage.think;
      u.uTalk.value = stage.talk;
      v.copy(stage.layout.woulder).setY(0.88).project(camera);
      u.uWoulder.value.set(0.5 + v.x / 2, 0.5 - v.y / 2);
      write.render(null);
    },
  };
}

// ---------------------------------------------------------------------------------

/**
 * `render(scene, camera, stage)` draws the finished frame. `stage.text` 0..1 is how far the
 * ring has swept: 0 is the photograph and costs nothing extra, 1 is all writing.
 */
export function create(ctx) {
  const { renderer, quality, camera } = ctx;
  const pass = passesFor(renderer);
  const film = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: quality.msaa, depthTexture: new DepthTexture(1, 1) });
  const bloom = createBloom(pass, quality.tier);
  const uniforms = {
    tScene: { value: film.texture }, tGlow: { value: bloom.glow }, tNear: { value: bloom.blur(0) }, tGrain: { value: grainTexture(quality.dpr) },
    uExposure: { value: 1.25 }, uVignette: { value: 0 }, uNear: { value: 0 },
    uSize: { value: new Vector2(1, 1) }, uDpr: { value: 1 }, uShift: { value: new Vector2() },
  };
  const defines = quality.tier === 2 ? { FOREGROUND: '' } : {};
  const print = pass(PRINT, uniforms, defines);
  const writing = createWriting(ctx, pass, film, bloom, uniforms, defines);

  /** The height in the picture below which the sand is closer than three quarters of the way to the fire. */
  function nearEdge() {
    const { fov, matrixWorld, position } = camera;
    const tilt = Math.asin(-matrixWorld.elements[9]);
    const down = Math.atan2(position.y, 0.74 * position.length());
    return clamp(0.5 - Math.tan(down + tilt) / Math.tan((fov * Math.PI) / 360) / 2, 0, 0.3);
  }

  return {
    resize(w, h, dpr = 1) {
      film.setSize(w, h);
      bloom.resize(w, h);
      writing.resize(w, h, dpr);
      uniforms.uSize.value.set(w, h);
      uniforms.uDpr.value = dpr;
    },
    render(scene, view, stage) {
      const written = stage.text > 0.0005;
      film.resolveDepthBuffer = written; // only the ring needs to know where things are
      renderer.setRenderTarget(film);
      renderer.render(scene, view);
      bloom.render(film);

      const frame = Math.floor(stage.t * 12); // the grain changes as slowly as film
      uniforms.uShift.value.set((frame * 97) % 256, (frame * (frame % 13) * 57) % 256);
      uniforms.uVignette.value = mix(0.26, 0.1, smooth(0.5, 1, stage.dawn));
      uniforms.uNear.value = nearEdge();

      writing.prepare();
      if (written) writing.render(stage);
      else print.render(null);
    },
  };
}
