// Time of day. One number, `dawn` (0 night → 1 morning), drives the colour of
// everything: sky, sea, fog, lights. Modules never invent their own lighting; they
// read the shared uniforms here (by reference, so updates are free).

import { Color, DirectionalLight, FogExp2, Group, HemisphereLight, PointLight, Vector3 } from 'three';
import { mix, smooth } from '../story.js';

/** A light's tint, or any colour that is not looked at directly. */
const tint = (hex, gain = 1) => new Color(hex).multiplyScalar(gain);

/**
 * A colour as it should look on screen: taken backwards through the film curve in post.js,
 * so the palette below can be picked by eye. `gain` pushes it brighter than paper white.
 */
function seen(hex, gain = 1) {
  const c = new Color(hex);
  for (const k of ['r', 'g', 'b']) {
    const y = Math.min(c[k], 0.98);
    const a = 2.51 - 2.43 * y, b = 0.03 - 0.59 * y;
    c[k] = ((Math.sqrt(b * b + 4 * a * 0.14 * y) - b) / (2 * a) / 1.25) * gain;
  }
  return c;
}

// The palette through the night. Sky, sea and fog are written as seen on screen. After them
// the lights: the sky dome (from above, from below, strength), the light over the sea (tint,
// strength) and the cool fill from behind the camera (tint, strength).
const KEYS = [
  {
    at: 0, // deep night
    zenith: seen('#02060b'), mid: seen('#05121a'), horizon: seen('#143440'), glow: tint('#5f9aa8', 0.05),
    fog: seen('#0a1a20'), sea: seen('#020c10'), seaLit: seen('#0f4247'), sun: tint('#ff7a45', 0),
    hemiSky: tint('#3a6473'), hemiGround: tint('#0d1112'), hemi: 0.5,
    sunTint: tint('#86b9c9'), sunLight: 0.55, moonTint: tint('#9cc3d4'), moon: 0.42, stars: 1,
  },
  {
    at: 0.14, // the first hint, low over the water
    zenith: seen('#030a15'), mid: seen('#0a1a2c'), horizon: seen('#24455a'), glow: tint('#ff9468', 0.12),
    fog: seen('#111f2a'), sea: seen('#03101a'), seaLit: seen('#164a55'), sun: tint('#ff6a3a', 0.2),
    hemiSky: tint('#486a86'), hemiGround: tint('#121417'), hemi: 0.56,
    sunTint: tint('#8fb0cf'), sunLight: 0.55, moonTint: tint('#93b4d6'), moon: 0.42, stars: 0.86,
  },
  {
    at: 0.3, // blue hour
    zenith: seen('#081433'), mid: seen('#182d54'), horizon: seen('#456080'), glow: tint('#ff8452', 0.46),
    fog: seen('#222f45'), sea: seen('#071724'), seaLit: seen('#2a5f70'), sun: tint('#ff5a2a', 1.4),
    hemiSky: tint('#6684b6'), hemiGround: tint('#1c1c23'), hemi: 0.78,
    sunTint: tint('#b3a2ba'), sunLight: 0.7, moonTint: tint('#8ea9da'), moon: 0.45, stars: 0.5,
  },
  {
    at: 0.45, // the band catches fire
    zenith: seen('#15294c'), mid: seen('#3c557c'), horizon: seen('#a07f78'), glow: tint('#ff8c40', 1.25),
    fog: seen('#46495e'), sea: seen('#0a1c2a'), seaLit: seen('#3d7480'), sun: tint('#ff8246', 3),
    hemiSky: tint('#7f96bb'), hemiGround: tint('#33292a'), hemi: 0.88,
    sunTint: tint('#ff9c68'), sunLight: 1.5, moonTint: tint('#93acd6'), moon: 0.42, stars: 0.24,
  },
  {
    at: 0.62, // the sun touches the sea
    zenith: seen('#274262'), mid: seen('#5f7890'), horizon: seen('#d38f5e'), glow: tint('#ff9440', 1.35),
    fog: seen('#76665f'), sea: seen('#0d212b'), seaLit: seen('#4f8a8c'), sun: tint('#ff5c28', 6.5),
    hemiSky: tint('#90a4c0'), hemiGround: tint('#46352d'), hemi: 0.88,
    sunTint: tint('#ff9a4e'), sunLight: 4.6, moonTint: tint('#9db3d6'), moon: 0.4, stars: 0.06,
  },
  {
    at: 0.82, // framed in the gate
    zenith: seen('#34536f'), mid: seen('#76899c'), horizon: seen('#df9a6a'), glow: tint('#ff9744', 1.3),
    fog: seen('#8f7867'), sea: seen('#112831'), seaLit: seen('#66a19b'), sun: tint('#ffa65c', 12),
    hemiSky: tint('#a2b5c9'), hemiGround: tint('#574437'), hemi: 0.92,
    sunTint: tint('#ffaa58'), sunLight: 7, moonTint: tint('#abc0da'), moon: 0.42, stars: 0,
  },
  {
    at: 1, // morning
    zenith: seen('#a3c0cd'), mid: seen('#d0dad9'), horizon: seen('#f2e6d0'), glow: tint('#ffe2b4', 0.8),
    fog: seen('#dccfbf'), sea: seen('#4d7f88'), seaLit: seen('#a9cdc6'), sun: tint('#ffe6b8', 16),
    hemiSky: tint('#dfe6ea'), hemiGround: tint('#8d7462'), hemi: 1.5,
    sunTint: tint('#ffe3bf'), sunLight: 4.4, moonTint: tint('#cfdde6'), moon: 0.35, stars: 0,
  },
];

const COLOURS = ['zenith', 'mid', 'horizon', 'glow', 'fog', 'sea', 'seaLit', 'sun', 'hemiSky', 'hemiGround', 'sunTint', 'moonTint'];
const NUMBERS = ['hemi', 'moon', 'sunLight', 'stars'];

/** Blend evenly to the eye: plain linear light would rush out of the dark. */
const even = (x, y, k) => mix(Math.sqrt(x), Math.sqrt(y), k) ** 2;
const blend = (out, a, b, k) => out.setRGB(even(a.r, b.r, k), even(a.g, b.g, k), even(a.b, b.b, k));

/**
 * GLSL: `vec3 skyColor(vec3 dir)` — the sky without stars or sun disc, in linear HDR.
 * Shared by the sky dome, the sea's reflections and anything that wants to match them.
 * Declare the uniforms once by including SKY_UNIFORMS, and pass `...env.uniforms`.
 */
export const SKY_UNIFORMS = /* glsl */ `
uniform vec3 uZenith, uMid, uHorizon, uGlow, uSunColor, uSunDir;
uniform float uDawn, uStars;
`;
export const SKY_GLSL = /* glsl */ `
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  // how far we look away from the sunrise: 0 straight at it … 1 behind us
  float away = 0.5 - 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5));
  float near = exp(-away * 11.0);
  // the coloured air stands tallest over the sunrise and sinks into the sea on both sides
  float rise = h * mix(1.9, 1.0, near);
  vec3 c = mix(uZenith, uMid, exp(-rise * 5.0));
  c = mix(c, uHorizon, exp(-rise * 15.0) * mix(mix(0.38, 0.62, smoothstep(0.0, 0.3, uDawn)), 1.0, near));
  // light welling up from under the horizon, then pouring out of the sun. On its long way
  // here the air has taken the blue out of it.
  float up = smoothstep(0.32, 0.72, uDawn), late = smoothstep(0.82, 1.0, uDawn);
  float a = sqrt(max(2.0 - 2.0 * dot(normalize(d), uSunDir), 0.0));
  c *= mix(vec3(1.0), vec3(1.10, 0.90, 0.68), up * (1.0 - late) * exp(-a * 4.0));
  c += uGlow * exp(-away * mix(30.0, 11.0, up)) * exp(-h * mix(34.0, 13.0, up)) * mix(0.8, 0.3, up);
  c += uGlow * up * (1.0 - 0.6 * late) * (0.24 * exp(-a * 7.0) + 1.1 * exp(-a * 24.0));
  // before sunrise the last strip of air over the water is thick enough to go dark again
  return c * (1.0 - 0.42 * exp(-h * 60.0) * (1.0 - up));
}
`;

/**
 * GLSL: `vec3 lightAt(vec3 pos, vec3 n)` — the light reaching a matte surface, matching
 * what three.js lights do to a MeshStandardMaterial. Multiply by albedo. For custom shaders.
 * Include LIGHT_UNIFORMS once and pass `...env.uniforms`.
 */
export const LIGHT_UNIFORMS = /* glsl */ `
uniform vec3 uHemiSky, uHemiGround, uMoonLight, uMoonDir, uSunLight, uSunLightDir, uFireLight, uFireLightPos;
`;
export const LIGHT_GLSL = /* glsl */ `
vec3 fireAt(vec3 pos, vec3 n) {
  vec3 l = uFireLightPos - pos;
  float d2 = max(dot(l, l), 0.01);
  float w = clamp(1.0 - d2 * d2 / 160000.0, 0.0, 1.0); // reaches zero 20 units out
  return uFireLight * (w * w / d2) * max(dot(n, l) / sqrt(d2), 0.0) * 0.31831;
}
vec3 lightAt(vec3 pos, vec3 n) {
  vec3 c = mix(uHemiGround, uHemiSky, n.y * 0.5 + 0.5);
  c += uMoonLight * max(dot(n, uMoonDir), 0.0);
  c += uSunLight * max(dot(n, uSunLightDir), 0.0);
  return c * 0.31831 + fireAt(pos, n);
}
`;

export function createEnv(scene) {
  const now = {};
  for (const k of COLOURS) now[k] = KEYS[0][k].clone();
  for (const k of NUMBERS) now[k] = KEYS[0][k];

  const uniforms = {
    uTime: { value: 0 },
    uDawn: { value: 0 },
    uStars: { value: 1 },
    uZenith: { value: now.zenith },
    uMid: { value: now.mid },
    uHorizon: { value: now.horizon },
    uGlow: { value: now.glow },
    uFogColor: { value: now.fog },
    uSea: { value: now.sea },
    uSeaLit: { value: now.seaLit },
    uSunColor: { value: now.sun },
    uSunDir: { value: new Vector3(0, 0.04, -1).normalize() },
    uFire: { value: 1 }, // flicker × how alive the fire is, about 0.2 to 1.2
    uFirePos: { value: new Vector3(0, 0.75, 0) },
    uFireColor: { value: new Color('#ff7a2e') },
    // the same lights three.js uses, for lightAt()
    uHemiSky: { value: new Color() }, uHemiGround: { value: new Color() },
    uMoonLight: { value: new Color() }, uMoonDir: { value: new Vector3(-5, 8, 7).normalize() },
    uSunLight: { value: new Color() }, uSunLightDir: { value: new Vector3(0, 1, 0) },
    uFireLight: { value: new Color() }, uFireLightPos: { value: new Vector3() },
  };

  // Four lights, always four, so no material ever recompiles:
  //   hemi  the whole sky
  //   moon  a cool fill from behind the camera
  //   sun   light from over the sea: a cold rim at night, the sun itself from dawn on
  //   fire  the only warm thing in the dark
  const lights = new Group();
  const hemi = new HemisphereLight(now.hemiSky, now.hemiGround, now.hemi);
  const moon = new DirectionalLight(now.moonTint, now.moon);
  moon.position.set(-5, 8, 7);
  const sun = new DirectionalLight(now.sunTint, now.sunLight);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 5.4, bottom: -2.8, near: 1, far: 46 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 2.5;
  sun.shadow.autoUpdate = false; // rendered only while there is a sun
  sun.shadow.needsUpdate = true;
  const fire = new PointLight('#ff8a40', 26, 20, 2);
  fire.position.copy(uniforms.uFirePos.value);
  lights.add(hemi, moon, sun, sun.target, fire);
  scene.add(lights);
  scene.fog = new FogExp2(now.fog, 0.016);

  let sunHeading = 0;
  const flicker = (t) => 1 + 0.09 * Math.sin(t * 11.3) * Math.sin(t * 7.1 + 1) + 0.07 * Math.sin(t * 3.7 + 2) + 0.05 * Math.sin(t * 23.0);

  const env = {
    uniforms,
    now,
    lights: { hemi, moon, sun, fire },
    /** Turn the sunrise to line up with the gate for the current layout. */
    setSunHeading(rad) { sunHeading = rad; },
    /** 0..1 extra heat, e.g. when a block is held up to the fire. */
    stoke: 0,
    update(t, dawn) {
      let i = 0;
      while (i < KEYS.length - 2 && dawn > KEYS[i + 1].at) i++;
      const a = KEYS[i], b = KEYS[i + 1];
      const k = Math.min(1, Math.max(0, (dawn - a.at) / (b.at - a.at)));
      for (const c of COLOURS) blend(now[c], a[c], b[c], k);
      for (const n of NUMBERS) now[n] = mix(a[n], b[n], k);

      uniforms.uTime.value = t;
      uniforms.uDawn.value = dawn;
      uniforms.uStars.value = now.stars;

      // The sun rises through the gate: just under the sea at 0.3, in the opening at 0.82.
      const lift = dawn < 0.82 ? mix(-2.4, 2.1, smooth(0.28, 0.82, dawn)) : mix(2.1, 3.6, (dawn - 0.82) / 0.18);
      const el = (lift * Math.PI) / 180;
      const dir = uniforms.uSunDir.value.set(Math.sin(sunHeading) * Math.cos(el), Math.sin(el), -Math.cos(sunHeading) * Math.cos(el));

      // At night this light is the cold glow above the sea. It sinks as the sun comes up, and
      // stays a little higher than the disc, so the long shadows end on the beach.
      const lit = mix(mix(0.6, 0.16, smooth(0.1, 0.42, dawn)), 0.24, smooth(0.85, 1, dawn));
      sun.position.set(dir.x * 22, Math.tan(lit) * 22, dir.z * 22);
      sun.target.position.set(0, 0.6, 1.5);
      sun.intensity = now.sunLight;
      sun.color.copy(now.sunTint);
      sun.shadow.intensity = smooth(0.34, 0.55, dawn);
      if (sun.shadow.intensity > 0) sun.shadow.needsUpdate = true;
      moon.intensity = now.moon;
      moon.color.copy(now.moonTint);
      hemi.intensity = now.hemi;
      hemi.color.copy(now.hemiSky);
      hemi.groundColor.copy(now.hemiGround);

      const alive = mix(1, 0.34, smooth(0.45, 1, dawn)) * (1 + 0.35 * env.stoke);
      uniforms.uFire.value = flicker(t) * alive;
      fire.intensity = 26 * uniforms.uFire.value;
      fire.position.set(Math.sin(t * 9) * 0.03, 0.78 + Math.sin(t * 13) * 0.03, 0.05 + Math.cos(t * 7) * 0.03);

      uniforms.uHemiSky.value.copy(hemi.color).multiplyScalar(hemi.intensity);
      uniforms.uHemiGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
      uniforms.uMoonLight.value.copy(moon.color).multiplyScalar(moon.intensity);
      uniforms.uSunLight.value.copy(sun.color).multiplyScalar(sun.intensity);
      uniforms.uSunLightDir.value.copy(sun.position).sub(sun.target.position).normalize();
      uniforms.uFireLight.value.copy(fire.color).multiplyScalar(fire.intensity);
      uniforms.uFireLightPos.value.copy(fire.position);

      scene.fog.color.copy(now.fog);
      scene.fog.density = mix(0.014, 0.02, dawn);
    },
  };
  return env;
}
