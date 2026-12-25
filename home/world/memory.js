// What the fire remembers. When Woulder holds a block up to the flames, footage of that
// work burns into the air above them: a picture held in heat and smoke.
//
// `stage.memory.on` is driven by scroll, so everything is a function of it: the picture
// burns in from the lower middle, and burns away upwards into flakes. Scrolling back
// runs it backwards.

import {
  CustomBlending, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector2, Vector3, VideoTexture,
} from 'three';
import { works } from '../content.js';
import { BEAT } from '../story.js';
import { SKY_UNIFORMS } from './env.js';
import { NOISE_GLSL, seeded } from './look.js';

const RATIO = 9 / 16;
const FLAME_TOP = 0.8; // where the smoke that carries the picture leaves the fire

// ---------------------------------------------------------------------------------
// Footage

/**
 * What lab/make-clips.sh made: the second at which the poster was taken, so that the clip
 * can start from it, and black bars above and below, as a share of the height.
 */
const CLIPS = {
  uncredited: { still: 3 },
  junk: { still: 1, bars: 0.049 },
  masterworks: { still: 2.3 },
  stellarune: { still: 4.6 },
  fu: { still: 5.2 },
  erose: { still: 2 },
  udream: { still: 1.6 },
};

/** Posters for all works, and one video element that plays whichever is being shown. */
function createFootage(load, renderer, quality) {
  const posters = [];
  function poster(i) {
    if (!works[i]) return null;
    const t = posters[i] ??= load.texture(`/home/clips/${works[i].id}.webp`, { srgb: false });
    if (t.image && !t.userData.uploaded) { // as soon as it is there: later the upload would make the burning stutter
      renderer.initTexture(t);
      t.userData.uploaded = true;
    }
    return t;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  let video = null, texture = null;
  let playing = -1; // which work the video element holds
  let first = null; // the time of its first picture
  let moving = false; // it has gone on from there
  let stay = 0; // seconds the visitor has been looking at this work
  let seen = -1;

  /** A picture has come. A browser that holds the clip back still sends one, and it is black: wait for the next. */
  function arrived() {
    if (playing < 0) return;
    first ??= video.currentTime;
    moving ||= video.currentTime !== first;
  }

  function play(i) {
    if (!video) {
      video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'none' });
      for (const [name, value] of [['muted', ''], ['playsinline', ''], ['aria-hidden', 'true']]) video.setAttribute(name, value);
      // Safari plays only what is in the page and in view: one clear pixel in the corner will do
      video.style.cssText = 'position: fixed; left: 0; top: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none';
      document.body.append(video);
      if (video.requestVideoFrameCallback) (function next() { video.requestVideoFrameCallback(() => { arrived(); next(); }); })();
      else video.addEventListener('timeupdate', arrived);
      texture = new VideoTexture(video);
    }
    const { id } = works[i];
    playing = i;
    first = null;
    moving = false;
    video.src = `/home/clips/${id}${quality.tier < 2 ? '-small' : ''}.mp4#t=${CLIPS[id]?.still ?? 0}`;
    video.play().catch(() => {}); // refused or unsupported: the poster stays
  }

  function stop() {
    if (playing < 0) return;
    playing = -1;
    moving = false;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  return {
    poster,
    get texture() { return moving ? texture : null; },
    /** Keep the next poster at hand, and the right clip rolling once somebody stays to watch. */
    show(i, on, dt) {
      if (on === 0) return stop();
      poster(i + 1);
      stay = on > 0.1 && seen === i ? stay + dt : 0;
      seen = i;
      if (stay > 0.3 && playing !== i && !calm) play(i);
    },
  };
}

// ---------------------------------------------------------------------------------
// The picture

// Two ways to say where something is on the paper: `uv` runs 0..1 from the lower left corner,
// `p` has its zero in the middle and is 1 high.
const BURN_GLSL = /* glsl */ `
uniform float uTime, uFire, uOn, uLeaving, uDrop, uBars;
${NOISE_GLSL}

/** When the fire reaches a place: 0 first … about 1.3 last, for burning in and for burning away. */
float order(vec2 p) {
  float rough = (fbm(p * 3.1 + 3.0) - 0.47) * 0.55 + (vnoise(p * 17.0) - 0.5) * 0.07;
  float arrive = length((p - vec2(0.0, -0.52)) * vec2(0.74, 1.0));
  float leave = p.y + 0.5 + 0.10 * abs(p.x);
  return mix(arrive, leave, uLeaving) + rough;
}

/** How far behind the burning front a place is; negative where there is no picture. */
float front(float o) { return uLeaving > 0.5 ? o - (1.0 - uOn) * 1.7 + 0.30 : uOn * 1.75 - 0.25 - o; }
`;

const FOOTAGE_GLSL = /* glsl */ `
uniform sampler2D uPoster, uVideo;
uniform float uLive;
uniform vec2 uParallax;

/** The film curve of post.js backwards, so that what is in the file is what is on screen. */
vec3 unfilm(vec3 y) {
  vec3 a = 2.51 - 2.43 * y, b = 0.03 - 0.59 * y;
  return (sqrt(b * b + 0.56 * a * y) - b) / (2.5 * a);
}

/** The footage is a little smaller than its paper, so that the burnt edge costs nothing. */
const float MARGIN = 1.1;
vec2 inFootage(vec2 uv) { return (uv - 0.5) * MARGIN + 0.5 + uParallax; }

vec3 frame(vec2 uv) { return mix(texture2D(uPoster, uv).rgb, texture2D(uVideo, uv).rgb, uLive); }

/** dx, dy: how far one pixel goes across the paper. */
vec3 footage(vec2 uv, vec2 dx, vec2 dy) {
  uv = 1.0 - abs(1.0 - abs(inFootage(uv))); // the margin is painted with what lies next to it
  dx *= MARGIN; dy *= MARGIN;
  vec3 c = 0.25 * (frame(uv + 0.125 * dx + 0.375 * dy) + frame(uv - 0.125 * dx - 0.375 * dy)
                 + frame(uv + 0.375 * dx - 0.125 * dy) + frame(uv - 0.375 * dx + 0.125 * dy));
  c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  // white is paper by firelight, not a lamp
  float l = max(max(c.r, c.g), max(c.b, 1e-4));
  float soft = l < 0.35 ? l : 0.35 + 0.5 * (1.0 - exp((0.35 - l) / 0.5));
  return c * (soft / l) * mix(vec3(1.0), vec3(1.0, 0.94, 0.85), smoothstep(0.15, 0.9, l));
}
`;

const pictureVertex = /* glsl */ `
uniform vec2 uSize;
uniform float uTime, uDrop;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  // the card is larger than the picture: smoke above and beside it, and down to the flames
  vUv = vec2(mix(-0.2, 1.2, uv.x), uv.y < 0.2 ? mix(-uDrop, 0.0, uv.y / 0.2) : mix(0.0, 1.35, (uv.y - 0.2) / 0.8));
  vec2 p = (vUv - 0.5) * vec2(1.0, ${RATIO});
  // hot air fills it like a sail
  float belly = 1.0 - 2.4 * p.x * p.x;
  float wave = sin(p.x * 5.0 - uTime * 0.5) * 0.010 + sin(p.x * 3.0 + p.y * 7.0 - uTime * 0.8) * 0.007;
  vec3 at = vec3(p.x, p.y + 0.018 * belly + wave * 0.5, 0.10 * belly + wave);
  vec4 w = modelMatrix * vec4(at * uSize.x, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const pictureFragment = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
${SKY_UNIFORMS}
${BURN_GLSL}
${FOOTAGE_GLSL}

void main() {
  vec2 p = (vUv - 0.5) * vec2(1.7778, 1.0), dx = dFdx(vUv), dy = dFdy(vUv);
  float t = uTime;

  // Two edges, both measured in p and positive inside. \`held\` is the rim of the paper at rest:
  // no straight sides, the fire has been at it, most of all at the corners. \`burn\` is where
  // the fire is right now.
  vec2 e = abs(p) - vec2(0.8889, 0.5 - uBars) + 0.16;
  float held = 0.16 - length(max(e, 0.0)) - min(max(e.x, e.y), 0.0), lost = 0.0;
  if (held < 0.3) {
    vec2 q = p - vec2(0.0, t * 0.010);
    float corner = smoothstep(0.45, 0.95, length(p * vec2(0.62, 1.0)));
    held += (fbm(q * 3.3 + 11.0) - 0.47) * mix(0.17, 0.40, corner) + (fbm(q * 19.0) - 0.47) * 0.035 - 0.03 - 0.05 * corner + 0.004 * sin(t * 0.7);
    lost = smoothstep(0.35, 0.75, vnoise(p * 2.1 + vec2(4.0, -t * 0.03)));
  }
  float burn = uOn < 1.0 ? front(order(p)) : 1.0;
  float d = min(held, burn);
  float moving = 1.0 - smoothstep(0.0, 0.06, burn - held); // 1 along the fire, 0 along the resting rim

  // in places the paper ends in a burnt line, in others it just turns into smoke
  float a = smoothstep(0.0, mix(0.02, 0.15, lost * (1.0 - moving)), d);
  vec3 c = vec3(0.0);
  if (a > 0.0) {
    vec2 uv = vUv;
    vec3 burnt = vec3(1.0);
    float hot = 0.0;
    if (d < 0.3) {
      // the air shimmers where it is hot, along the edge, and is still in the middle
      uv += (vec2(vnoise(p * 9.0 - vec2(0.0, t * 1.3)), vnoise(p * 9.0 + vec2(7.0, -t * 1.1))) - 0.5) * 0.022 * exp(-d * 16.0);
      // brown, then black: it has burnt from the edge of the paper up to the footage
      vec2 rest = (vec2(0.5, 0.5 - uBars) - abs(inFootage(vUv) - 0.5)) * vec2(1.7778, 1.0);
      float whole = min(d, min(rest.x, rest.y) * 1.4 + 0.035 + (fbm(p * 13.0) - 0.47) * 0.08);
      burnt = mix(vec3(0.13, 0.045, 0.018), vec3(1.0), smoothstep(0.0, 0.08, whole + (vnoise(p * 60.0) - 0.5) * 0.014));
      // fresh from the fire it still glows
      hot = (1.0 - uLeaving) * (1.0 - smoothstep(0.85, 1.0, uOn)) * exp(-burn * 13.0) * (0.35 + 0.9 * vnoise(p * 8.0 - t * 0.2));
    }
    c = (unfilm(footage(uv, dx, dy) * burnt) * (1.0 - 0.6 * hot) + vec3(0.75, 0.13, 0.018) * hot * hot) * a;
  }

  // The thin line that burns. At rest a few embers are left, crawling along the rim, and the
  // lower edge of the paper catches a little firelight.
  if (d < 0.3) {
    float air = vnoise(p * 5.0 + vec2(t * 0.16, -t * 0.22)) * 0.6 + vnoise(p * 19.0 - vec2(0.0, t * 0.4)) * 0.4;
    float alive = mix(smoothstep(0.66, 0.80, air - 0.16 * p.y) * (1.0 - lost), smoothstep(0.26, 0.70, air), moving);
    float line = exp(-abs(d - 0.006) * mix(210.0, 85.0, alive * alive)) * smoothstep(0.0, 0.06, uOn);
    float g = line * alive * mix(0.8, 1.3, moving) * (0.6 + 0.4 * uFire);
    c += vec3(2.2 * g, 0.55 * g * g, 0.09 * g * g * g) + vec3(0.10, 0.022, 0.004) * exp(-abs(d) * 30.0) * alive;
    c += vec3(0.075, 0.030, 0.011) * line * uFire * (1.0 - lost) * (1.0 - smoothstep(-0.5, 0.75, p.y));
  }

  // Smoke: a few soft veils that climb from the flames, open under the picture and close over it.
  if (a < 1.0) {
    float rise = (p.y + 0.5 + uDrop) / uDrop;  // 0 at the flames, 1 at the lower edge of the picture
    float wide = mix(0.07, 0.85, smoothstep(-0.1, 1.35, rise)) * mix(1.0, 0.55, smoothstep(0.35, 0.9, p.y));
    float drift = p.y * 2.6 - t * 0.24;
    float sway = fbm(vec2(p.x * 1.6 + 4.0, drift)) - 0.47;
    float u = p.x / wide + (0.28 * sin(p.y * 8.0 - t * 0.7) + 0.13 * sin(p.y * 17.0 - t * 1.2 + 2.0) + sway) * smoothstep(0.0, 0.5, rise);
    float fold = 1.0 - abs(2.0 * vnoise(vec2(u * 2.3 + sway * 2.0, drift * 0.5 + 9.0)) - 1.0);
    float veil = (fold * fold * fold * 0.75 + 0.25 * smoothstep(0.35, 0.7, sway + 0.47)) * (0.45 + fbm(vec2(u * 5.0, drift * 1.5)));
    veil *= exp(-u * u * 1.7) * smoothstep(0.0, 0.45, rise) * (1.0 - smoothstep(0.5, 0.85, p.y));
    veil *= 0.24 * smoothstep(0.0, 0.5, uOn) * (1.0 - a);
    veil *= 1.0 - smoothstep(0.5, 0.69, abs(vUv.x - 0.5)); // gone before the card ends
    // lit by the flames below, the smouldering edge, and the sky
    float lit = uFire * (exp(-max(vWorld.y - 0.8, 0.0) * 1.7) + 0.32 * exp(-abs(p.y + 0.5) * 4.5) + 0.05);
    c += (uMid * 1.5 + uHorizon * 0.5 + vec3(0.42, 0.17, 0.065) * lit + vec3(0.040, 0.022, 0.013) * uFire) * veil;
    a += veil;
  }

  if (a + c.r < 0.002) discard;
  gl_FragColor = vec4(c, a);
}`;

// ---------------------------------------------------------------------------------
// Flakes: sparks that fly up and become the picture, then pieces of it that burn off and rise

const flakeVertex = /* glsl */ `
attribute vec4 aHome; // place on the picture, size, seed
uniform vec2 uSize;
varying vec2 vUv, vCorner;
varying vec3 vState; // how burnt, how visible, seed
${BURN_GLSL}
void main() {
  vec2 home = aHome.xy;
  float seed = aHome.w;
  vec2 p = (home - 0.5) * vec2(1.7778, 1.0);
  float d = front(order(p));
  float gone, size;
  vec3 at = vec3((home - 0.5) * vec2(1.0, ${RATIO}), 0.09);
  if (uLeaving > 0.5) {
    gone = clamp(-d / 0.55, 0.0, 1.0);            // 0 still part of the picture … 1 burnt up
    float g = gone * (0.6 + 0.8 * fract(seed * 7.3));
    at.y += 0.34 * g * (1.0 + g) + 0.012 * sin(uTime * 1.1 + seed * 40.0) * gone;
    at.x += (0.05 * sin(g * 5.0 + seed * 20.0 + uTime * 0.35) + 0.05 * (fract(seed * 3.1) - 0.4)) * g;
    at.z += 0.16 * g * (fract(seed * 5.7) - 0.2);
    size = aHome.z * (1.0 - 0.75 * gone);
    vState = vec3(gone, smoothstep(0.0, 0.03, gone) * (1.0 - smoothstep(0.7, 1.0, gone)), seed);
  } else {
    gone = clamp((0.05 - d) / 0.40, 0.0, 1.0);    // 1 still in the flames … 0 arrived
    vec2 fire = vec2((fract(seed * 11.0) - 0.5) * 0.08, -0.5 - uDrop * 0.9) * vec2(1.0, ${RATIO});
    at.xy = mix(at.xy, fire, gone * gone * (3.0 - 2.0 * gone));
    at.x += 0.05 * sin(gone * 6.0 + seed * 30.0 + uTime * 0.5) * gone * (1.0 - gone) * 4.0;
    size = aHome.z * 0.22;
    vState = vec3(1.4, smoothstep(0.0, 0.08, gone) * (1.0 - smoothstep(0.75, 1.0, gone)), seed);
  }
  // tumble
  float a = seed * 60.0 + uTime * (fract(seed * 9.0) - 0.5) * 1.6 + gone * 5.0;
  float b = seed * 33.0 + uTime * (fract(seed * 4.0) - 0.5) * 2.2 + gone * 4.0;
  vec3 x = vec3(cos(a), sin(a), 0.0) * mix(1.0, cos(b), min(gone * 3.0, 1.0));
  vec3 y = vec3(-sin(a), cos(a), 0.3 * sin(b));
  vCorner = position.xy * 2.0;
  vUv = home + (x.xy * position.x + y.xy * position.y) * size * vec2(1.0, 1.7778);
  if (vState.y < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * modelViewMatrix * vec4((at + (x * position.x + y * position.y) * size) * uSize.x, 1.0);
}`;

const flakeFragment = /* glsl */ `
varying vec2 vUv, vCorner;
varying vec3 vState;
uniform float uTime;
${FOOTAGE_GLSL}
void main() {
  float around = atan(vCorner.y, vCorner.x);
  float r = length(vCorner) * (1.1 + 0.35 * sin(around * 2.0 + vState.z * 50.0) + 0.22 * sin(around * 5.0 + vState.z * 90.0));
  float px = fwidth(r);
  float a = (1.0 - smoothstep(0.9 - px, 0.9 + px, r)) * vState.y;
  if (a < 0.004) discard;
  float burnt = vState.x;
  float rim = smoothstep(0.55 - burnt * 0.6, 0.9, r) * smoothstep(-0.7, 0.7, sin(around + vState.z * 40.0)); // it smoulders along one side
  vec3 c = unfilm(footage(vUv, dFdx(vUv), dFdy(vUv)) * mix(vec3(1.0), vec3(0.05, 0.035, 0.03), smoothstep(0.05, 0.55, burnt)));
  float pulse = 0.6 + 0.4 * sin(uTime * 2.3 + vState.z * 70.0);
  c += vec3(1.7, 0.33, 0.045) * rim * pulse * (1.0 - smoothstep(0.5, 0.95, burnt)) + step(1.2, burnt) * vec3(2.6, 0.5, 0.07);
  gl_FragColor = vec4(c * a, a * (burnt > 1.2 ? 0.2 : 1.0));
}`;

// ---------------------------------------------------------------------------------

export function create({ env, quality, load, renderer }) {
  const object = new Group();
  const footage = createFootage(load, renderer, quality);
  const uniforms = {
    ...env.uniforms,
    uPoster: { value: null },
    uVideo: { value: null },
    uLive: { value: 0 },
    uOn: { value: 0 },
    uLeaving: { value: 0 },
    uSize: { value: new Vector2(1, RATIO) },
    uDrop: { value: 0.4 },
    uBars: { value: 0 },
    uParallax: { value: new Vector2() },
  };
  const material = (vertexShader, fragmentShader) => new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
  });

  const picture = new Mesh(new PlaneGeometry(1, 1, 28, 20), material(pictureVertex, pictureFragment));
  picture.renderOrder = 1;

  const count = [90, 180, 280][quality.tier];
  const rand = seeded(21);
  const homes = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) homes.set([0.03 + rand() * 0.94, 0.03 + rand() * 0.94, 0.007 + rand() * rand() * 0.024, rand()], i * 4);
  const quad = new PlaneGeometry(1, 1);
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.attributes.position = quad.attributes.position;
  g.setAttribute('aHome', new InstancedBufferAttribute(homes, 4));
  g.instanceCount = count;
  const flakes = new Mesh(g, material(flakeVertex, flakeFragment));
  flakes.renderOrder = 7;

  for (const m of [picture, flakes]) { m.frustumCulled = false; object.add(m); }
  const eye = new Vector3();

  return {
    object,
    update(stage) {
      const { index, on } = stage.memory;
      const { pos, width } = stage.layout.memory, height = width * RATIO;
      footage.show(index, on, stage.dt);
      const poster = stage.p > 1 && footage.poster(index); // the first one on the way over
      object.visible = on > 0.001 && (stage.warming || !!poster.image?.width);
      if (!object.visible) { uniforms.uLive.value = 0; return; }
      flakes.visible = on < 1;

      const video = footage.texture;
      uniforms.uPoster.value = poster;
      uniforms.uVideo.value = video ?? poster;
      uniforms.uLive.value = video ? Math.min(1, uniforms.uLive.value + stage.dt * 2.5) : 0;

      uniforms.uOn.value = on;
      uniforms.uLeaving.value = stage.p > BEAT.works + index + 0.02 ? 1 : 0; // the first half of a beat burns in
      uniforms.uSize.value.set(width, height);
      uniforms.uDrop.value = (pos.y - height / 2 - FLAME_TOP) / height;
      uniforms.uBars.value = CLIPS[works[index].id]?.bars ?? 0;

      object.position.copy(pos);
      eye.copy(stage.cam.pos).sub(pos);
      object.rotation.y = Math.atan2(eye.x, eye.z);
      uniforms.uParallax.value.set(eye.x, eye.y - 0.4).multiplyScalar(0.006); // it lies a little behind its burnt edge
    },
  };
}
