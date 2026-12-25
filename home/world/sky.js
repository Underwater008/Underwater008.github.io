// The sky: the colour of the air (skyColor in env.js), a few thousand stars, the Milky Way
// coming up out of the sea on the right, thin bands of cloud, the sun, and very far away
// three basalt stacks that make the rest of the world feel big.

import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Group, LinearFilter, LinearMipmapLinearFilter, Matrix3, Mesh, Points, RepeatWrapping, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { smooth } from '../story.js';
import { SKY_GLSL, SKY_UNIFORMS } from './env.js';
import { NOISE_GLSL, seeded } from './look.js';

const DEG = Math.PI / 180;
const STAR_COUNT = [7000, 12000, 21000]; // by quality tier

/** Paints a texture with a fragment shader, each time the function it returns is called. */
export function painter(renderer, target, fragmentShader, uniforms = {}) {
  const quad = new FullScreenQuad(new ShaderMaterial({
    uniforms, fragmentShader, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  }));
  return () => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    quad.render(renderer);
    renderer.setRenderTarget(before);
  };
}

// ---------------------------------------------------------------------------------
// Two paintings, made once at the start.

// The Milky Way, laid out flat: x along it from where it leaves the sea, y across, in degrees.
const MILKY = { from: -8, to: 88, half: 21 };
const MILKY_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  ${NOISE_GLSL}
  void main() {
    vec2 p = vec2(mix(${MILKY.from.toFixed(1)}, ${MILKY.to.toFixed(1)}, vUv.x), mix(-${MILKY.half.toFixed(1)}, ${MILKY.half.toFixed(1)}, vUv.y));
    vec2 bent = p + (vec2(fbm(p * 0.13 + 5.0), fbm(p * 0.13 + 27.0)) - 0.47) * vec2(9.0, 5.0);
    float across = bent.y - 1.2 * sin(p.x * 0.075 + 0.4);
    float heart = exp(-sq((p.x - 17.0) / 13.0)); // the bright middle of the galaxy
    float wide = mix(4.2, 6.4, heart);
    float glow = exp(-sq(across / wide)) + 0.16 * exp(-abs(across) / 7.0);
    float drifts = fbm(bent * vec2(0.17, 0.30) + 3.0), fine = fbm(p * vec2(0.9, 1.1) + 41.0);
    glow *= 0.25 + 1.5 * smoothstep(0.30, 0.74, drifts) + 0.9 * (fine - 0.45);
    glow *= mix(0.6, 1.5, heart);

    // dust: one dark river down the middle, and smoke coming off it
    float river = exp(-sq((across - 0.4 - 1.5 * sin(p.x * 0.11 + 2.2)) / 1.5));
    vec2 q = p * vec2(0.15, 0.36);
    q += (vec2(fbm(p * 0.24 + 7.0), fbm(p * 0.24 + 19.0)) - 0.47) * 2.4;
    float smoke = fbm(q * 1.2 + 31.0) * 0.62 + fbm(p * vec2(0.6, 1.0) + q * 0.8 + 11.0) * 0.38;
    float dust = smoothstep(0.42, 0.64, smoke * 0.88 + river * 0.27 - 0.02) * exp(-sq(across / 8.5));
    vec3 through = pow(vec3(0.10, 0.065, 0.05), vec3(dust));

    // so many stars that they run together: a fine dust of light, thickest where the band is
    float grains = pow(vnoise(p * 9.0 + 3.0), 5.0) * 2.4 + pow(vnoise(p * 21.0), 7.0) * 5.0;
    glow *= 0.72 + 0.5 * grains;
    vec3 light = mix(vec3(0.62, 0.86, 1.04), vec3(1.04, 0.88, 0.68), clamp(heart * 1.1 * exp(-sq(across / 6.0)), 0.0, 1.0));
    float ends = smoothstep(0.0, 0.05, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x)) * smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.8, 1.0, vUv.y));
    vec3 c = max(glow, 0.0) * light * through * ends;
    // square root, so 8 bits are enough for the dark; alpha: how much starlight gets through
    gl_FragColor = vec4(sqrt(c / 2.2) + (hash21(gl_FragCoord.xy) - 0.5) / 255.0, mix(1.0, 0.25, dust * ends));
  }`;

// Clouds, laid out by heading (x, repeats) and height above the horizon (y). Not a picture but
// a relief: the shader cuts it at some level, which keeps the edges sharp at any size.
// r long bars, g the marks of the brush in them
const CLOUDS = { span: 150, top: 26 };
const CLOUDS_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  ${NOISE_GLSL}
  float wrap(vec2 p, float n) { // noise that repeats every n cells in x
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define H(o) hash21(vec2(mod(i.x + o.x, n), i.y + o.y) + n * 0.31)
    return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y);
  }
  void main() {
    // rows get closer together towards the horizon, as a flat layer of cloud does
    float rows = 9.5 * log(1.0 + vUv.y * ${(CLOUDS.top / 2.6).toFixed(3)});
    vec2 p = vec2(vUv.x, rows);
    float sway = (wrap(vec2(p.x * 9.0, rows * 0.35), 9.0) - 0.5) * 1.5 + (wrap(vec2(p.x * 31.0, rows * 0.8 + 4.0), 31.0) - 0.5) * 0.35;
    p.y += sway;
    float bars = wrap(vec2(p.x * 7.0, p.y * 0.62), 7.0) * 0.55 + wrap(vec2(p.x * 19.0, p.y * 1.25 + 3.0), 19.0) * 0.30 + wrap(vec2(p.x * 47.0, p.y * 2.7 + 9.0), 47.0) * 0.15;
    float brush = wrap(vec2(p.x * 60.0, p.y * 9.0), 60.0) * 0.55 + wrap(vec2(p.x * 170.0, p.y * 21.0), 170.0) * 0.45;
    gl_FragColor = vec4(bars, brush, 0.0, 1.0);
  }`;

/** Shared by the dome and the stars: how much cloud is in the way, looking along d. */
const CLOUD_GLSL = /* glsl */ `
  uniform sampler2D tClouds;
  uniform float uTime;
  vec2 cloudUv(vec3 d) {
    return vec2(atan(d.x, -d.z) / ${(CLOUDS.span * DEG).toFixed(4)} + uTime * 0.00012, clamp(asin(clamp(d.y, -1.0, 1.0)) / ${(CLOUDS.top * DEG).toFixed(4)}, 0.004, 1.0));
  }
  float cloud(vec2 uv, float level) {
    vec2 t = texture2D(tClouds, uv).rg;
    float relief = t.r + (t.g - 0.5) * 0.16;
    return smoothstep(level, level + 0.13, relief) * (1.0 - smoothstep(0.45, 1.0, uv.y));
  }
`;

// ---------------------------------------------------------------------------------

const domeVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0)).xyww;
  }`;

const domeFragment = /* glsl */ `
  varying vec3 vDir;
  uniform sampler2D tMilky;
  uniform mat3 uGalaxy;
  uniform vec4 uName; // the window the star name stands in: half width, foot, head, how much it shows
  uniform vec3 uMeteor[2];
  uniform float uMeteorLight, uPixel;
  ${SKY_UNIFORMS}
  ${SKY_GLSL}
  ${CLOUD_GLSL}
  float sq(float x) { return x * x; }

  void main() {
    vec3 d = normalize(vDir);
    vec3 c = skyColor(d);
    if (d.y < -0.01) { gl_FragColor = vec4(c, 1.0); return; } // nobody sees this: sea and sand are in front
    float air = exp(-max(d.y, 0.0) * 16.0); // how much haze we look through
    float cloudy = 0.0;

    if (d.y < 0.46) {
      vec2 uv = cloudUv(d);
      float level = mix(0.60, 0.565, smoothstep(0.2, 0.7, uDawn));
      cloudy = cloud(uv, level) * smoothstep(0.0, 0.03, d.y);
      // The light comes from below: the lower edge of a band is lit, its back is not.
      float under = clamp(cloudy - cloud(uv - vec2(0.0, 0.010 + uv.y * 0.028), level) * 0.95, 0.0, 1.0);
      float toward = pow(max(dot(normalize(d.xz), normalize(uSunDir.xz)), 0.0), 8.0);
      float day = smoothstep(0.15, 0.5, uDawn), late = smoothstep(0.84, 1.0, uDawn);
      vec3 shade = mix(mix(uZenith, uMid, 0.35) * 0.62, c, 0.22 + 0.5 * late);
      vec3 lit = uGlow * (0.12 + 0.62 * toward) + uHorizon * 0.42 + uMid * 0.2;
      vec3 body = mix(c * 0.62, shade, day) + lit * under * mix(0.10, 0.8, day);
      c = mix(c, body, cloudy * mix(0.55, 0.85, day) * (1.0 - 0.7 * late));
    }

    if (uStars > 0.01) {
      vec3 g = uGalaxy * d; // along, across
      vec2 lane = vec2(atan(g.y, g.x), asin(clamp(g.z, -1.0, 1.0))) / ${DEG.toFixed(6)};
      vec2 uv = vec2((lane.x - ${MILKY.from.toFixed(1)}) / ${(MILKY.to - MILKY.from).toFixed(1)}, lane.y / ${(MILKY.half * 2).toFixed(1)} + 0.5);
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
        vec3 m = texture2D(tMilky, uv).rgb;
        vec2 at = d.xy / max(-d.z, 0.01);
        float quiet = uName.w * (1.0 - smoothstep(uName.x - 0.02, uName.x + 0.10, abs(at.x))) * (1.0 - smoothstep(uName.z - 0.01, uName.z + 0.09, at.y));
        c += m * m * 2.2 * vec3(0.047, 0.052, 0.056) * uStars * uStars * exp(-air * vec3(1.6, 2.0, 2.6)) * (1.0 - cloudy) * (1.0 - 0.8 * quiet);
      }
      if (uMeteorLight > 0.0) {
        vec3 path = uMeteor[1] - uMeteor[0];
        float k = clamp(dot(d - uMeteor[0], path) / dot(path, path), 0.0, 1.0);
        float off = length(d - uMeteor[0] - path * k) / (uPixel * mix(0.7, 1.05, k));
        c += vec3(0.82, 0.93, 1.0) * uMeteorLight * uStars * k * k * k * exp(-off * off);
      }
    }

    if (uDawn > 0.3) {
      // The sun, a little flattened by the air when it is low. Its rim is darker and redder
      // than its middle, and so is its foot, down in the haze.
      vec3 right = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
      vec2 s = vec2(dot(d, right), (d.y - uSunDir.y) * (1.0 + 0.13 * (1.0 - smoothstep(0.0, 0.05, uSunDir.y)))) / 0.0245;
      float r = length(s), soft = 0.03 + uPixel * 45.0;
      float disc = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, r)) * step(0.0, dot(d, uSunDir));
      vec3 limb = pow(vec3(max(1.0 - min(r * r, 1.0), 0.02)), vec3(0.10, 0.26, 0.42));
      vec3 foot = exp(-vec3(0.15, 0.75, 1.7) * exp(-max(d.y, 0.0) * 42.0));
      c += uSunColor * foot * 0.10 * exp(-max(r - 1.0, 0.0) * 1.9) * smoothstep(-0.004, 0.004, d.y) * (1.0 - cloudy * 0.5);
      c = mix(c, uSunColor * limb * foot, disc * (1.0 - cloudy * 0.55));

      // An upside-down rainbow, high over the sun. Hardly there.
      float arc = smoothstep(0.88, 1.0, uDawn);
      if (arc > 0.0) {
        vec3 over = normalize(vec3(uSunDir.x, 1.45 * length(uSunDir.xz), uSunDir.z));
        float band = (acos(clamp(dot(d, over), -1.0, 1.0)) / ${DEG.toFixed(6)} - 25.0) / 1.5; // 0 inside (violet) … 1 outside (red)
        float side = dot(normalize(d.xz), normalize(uSunDir.xz));
        vec3 colours = exp(-vec3(sq((band - 0.80) / 0.26), sq((band - 0.50) / 0.24), sq((band - 0.20) / 0.26)));
        c += colours * vec3(0.017, 0.012, 0.017) * arc * smoothstep(0.93, 0.995, side) * (1.0 - smoothstep(over.y - 0.12, over.y + 0.05, d.y));
      }
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

// ---------------------------------------------------------------------------------
// Stars are points of light, so they are drawn as the lens would: a tiny soft dot, never
// smaller than about a pixel. Fainter stars get darker, not smaller, and nothing crawls.

const starVertex = /* glsl */ `
  attribute vec3 aStar; // brightness, warmth, seed
  uniform sampler2D tMilky;
  uniform mat3 uGalaxy;
  uniform vec4 uName;
  uniform float uStars, uPixels; // height of the picture in real pixels
  varying vec3 vLight;
  varying float vSize;
  ${CLOUD_GLSL}
  void main() {
    vec3 d = position;
    gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(d, 1.0)).xyww;

    float light = aStar.x;
    // dust in front of the Milky Way hides what is behind it
    vec3 g = uGalaxy * d;
    vec2 uv = vec2((atan(g.y, g.x) / ${DEG.toFixed(6)} - ${MILKY.from.toFixed(1)}) / ${(MILKY.to - MILKY.from).toFixed(1)}, asin(clamp(g.z, -1.0, 1.0)) / ${(MILKY.half * 2 * DEG).toFixed(6)} + 0.5);
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) light *= texture2D(tMilky, uv).a;
    // no star outshines the letters of the name
    vec2 at = d.xy / max(-d.z, 0.01);
    float inside = uName.w * (1.0 - smoothstep(uName.x, uName.x + 0.06, abs(at.x))) * smoothstep(uName.y - 0.05, uName.y, at.y) * (1.0 - smoothstep(uName.z, uName.z + 0.05, at.y));
    light = mix(light, min(light * 0.6, 0.35), inside);

    float air = exp(-max(d.y, 0.0) * 14.0);
    float twinkle = sin(uTime * (1.6 + aStar.z * 2.3) + aStar.z * 91.0) * 0.6 + sin(uTime * (3.1 + aStar.z * 1.7) + aStar.z * 37.0) * 0.4;
    light *= 1.0 + twinkle * mix(0.10, 0.5, air);
    light *= 1.0 - cloud(cloudUv(d), 0.60);
    light = max(light * uStars - 0.05 * (1.0 - uStars), 0.0) * smoothstep(0.0, 0.05, d.y);
    vec3 tint = mix(vec3(0.70, 0.85, 1.12), vec3(1.16, 0.88, 0.62), aStar.y);
    vLight = light * tint * exp(-air * vec3(0.9, 1.5, 2.3));

    float px = uPixels / 900.0;
    float radius = max(0.62 * sqrt(px), 0.60) * (1.0 + 0.35 * log2(1.0 + light)); // of the soft dot, in pixels
    vLight *= px * px * 0.38 / (radius * radius);
    vSize = ceil(radius * 3.2) * 2.0 + 1.0;
    gl_PointSize = vSize;
    vSize /= radius;
    if (light < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

const starFragment = /* glsl */ `
  varying vec3 vLight;
  varying float vSize;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * vSize;
    gl_FragColor = vec4(vLight * exp(-0.5 * dot(p, p)), 1.0);
  }`;

function starGeometry(count, galaxy) {
  const random = seeded(2021);
  const position = new Float32Array(count * 3), star = new Float32Array(count * 3);
  const d = new Vector3(), g = new Vector3();
  for (let i = 0; i < count; ) {
    const heading = (random() * 2 - 1), u = Math.sign(heading) * Math.abs(heading) ** 1.25 * 105 * DEG;
    const up = random() * 0.92, flat = Math.sqrt(1 - up * up);
    d.set(Math.sin(u) * flat, up, -Math.cos(u) * flat);
    // faint stars crowd towards the Milky Way
    g.copy(d).applyMatrix3(galaxy);
    const crowd = Math.exp(-((Math.asin(g.z) / DEG / 7.5) ** 2));
    if (random() > 0.3 + 0.7 * crowd) continue;
    const light = random() < crowd * 0.7 ? 0.022 * random() ** -0.4 : 0.028 * random() ** -0.72;
    position.set([d.x, d.y, d.z], i * 3);
    star.set([Math.min(light, 4.2), Math.min(1, Math.max(0, 0.34 + (random() + random() - 1) * 0.55 + (random() < 0.09 ? 0.5 : 0))), random()], i * 3);
    i++;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aStar', new BufferAttribute(star, 3));
  return geometry;
}

// ---------------------------------------------------------------------------------
// Sea stacks: skylines cut out of dark card. Pairs of x, height; metres, 380 metres away.

const STACKS = [
  [-7, 0, -6.2, 2.2, -5.4, 3.0, -4.9, 5.6, -4.2, 6.4, -3.8, 9.2, -3.3, 10.4, -2.9, 9.7, -2.5, 7.9, -1.9, 7.5, -1.5, 5.2, -0.9, 4.9, -0.4, 6.3, 0.1, 6.8, 0.5, 5.9, 1.0, 3.6, 1.9, 3.0, 2.6, 1.3, 3.6, 0],
  [6.6, 0, 7.0, 1.9, 7.4, 2.4, 7.7, 5.0, 8.1, 7.4, 8.4, 7.9, 8.7, 6.3, 9.1, 5.7, 9.4, 3.0, 10.0, 2.1, 10.6, 0],
  [13.4, 0, 13.8, 1.0, 14.5, 1.6, 15.1, 1.4, 15.7, 2.1, 16.2, 1.2, 17.1, 0],
];
function stackGeometry() {
  const position = [], index = [];
  for (const line of STACKS) {
    const base = position.length / 3;
    for (let i = 0; i < line.length; i += 2) position.push(line[i], -3, 0, line[i], line[i + 1] - 0.35, 0);
    for (let i = 0; i < line.length / 2 - 1; i++) { const a = base + i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(index);
  return geometry;
}

// ---------------------------------------------------------------------------------

export function create({ env, renderer, quality }) {
  const paint = (width, height, fragment, options) => {
    const target = new WebGLRenderTarget(width, height, { depthBuffer: false, magFilter: LinearFilter, wrapT: ClampToEdgeWrapping, ...options });
    painter(renderer, target, fragment)();
    return { value: target.texture };
  };
  const fine = quality.tier === 2 ? 2 : 1;

  // The Milky Way is a great circle. It leaves the sea on the right and leans in over the camera.
  const foot = 27 * DEG, steep = 60 * DEG;
  const x = new Vector3(Math.sin(foot), 0, -Math.cos(foot));
  const y = new Vector3(-Math.cos(foot) * Math.cos(steep), Math.sin(steep), -Math.sin(foot) * Math.cos(steep));
  const z = new Vector3().crossVectors(x, y);
  const galaxy = new Matrix3().set(...x, ...y, ...z);

  const uniforms = {
    ...env.uniforms,
    tMilky: paint(1024 * fine, 448 * fine, MILKY_FRAGMENT, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter }),
    tClouds: paint(2048, 512, CLOUDS_FRAGMENT, { minFilter: LinearFilter, wrapS: RepeatWrapping }),
    uGalaxy: { value: galaxy },
    uName: { value: new Vector4(0.35, 0.06, 0.22, 1) },
    uPixel: { value: 0.001 }, // angle of one pixel
    uPixels: { value: 900 },
    uMeteor: { value: [new Vector3(0, 0, -1), new Vector3(0, 0, -1)] },
    uMeteorLight: { value: 0 },
  };

  const dome = new Mesh(new BoxGeometry(2, 2, 2), new ShaderMaterial({ uniforms, vertexShader: domeVertex, fragmentShader: domeFragment, side: BackSide, depthWrite: false }));
  const stars = new Points(starGeometry(STAR_COUNT[quality.tier], galaxy), new ShaderMaterial({ uniforms, vertexShader: starVertex, fragmentShader: starFragment, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  const stacks = new Mesh(stackGeometry(), new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vPos, vDir; void main() { vPos = position; vec4 w = modelMatrix * vec4(position, 1.0); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vPos, vDir;
      uniform vec3 uSea;
      ${SKY_UNIFORMS} ${SKY_GLSL} ${NOISE_GLSL}
      void main() {
        vec3 air = skyColor(normalize(vDir));
        // the lower down, the more spray and air in front of it
        float haze = mix(0.40, 0.52, uDawn) + 0.16 * exp(-max(vPos.y, 0.0) * 0.4);
        vec3 rock = uSea * 0.5 + air * 0.12 * vnoise(vPos.xy * vec2(1.7, 0.6));
        gl_FragColor = vec4(mix(rock, air, haze), 1.0);
      }`,
  }));
  dome.frustumCulled = stars.frustumCulled = false;
  dome.renderOrder = 10; // after everything solid, so that only the sky we see is painted
  stars.renderOrder = -9; // first of the see-through things

  const object = new Group();
  object.add(dome, stars, stacks);

  const size = new Vector2();
  let staged = null;
  function arrange(L) {
    staged = L;
    const tall = L.name === 'tall', at = (tall ? 7.4 : 22.6) * DEG;
    stacks.position.set(Math.sin(at) * 380, 0, -Math.cos(at) * 380);
    stacks.rotation.y = -at;
    stacks.scale.setScalar(tall ? 0.75 : 1);
    const half = Math.tan(L.titleSpan * DEG), rise = Math.tan(L.titleRise * DEG);
    uniforms.uName.value.set(half, rise, rise + half * 0.45, 1);
  }

  // A shooting star about every half minute. Where and when depends only on the clock.
  const EVERY = 27;
  const fall = { turn: -1, start: 0, life: 1, heading: 0, height: 0, way: 1, slope: 0, length: 0 };
  function wish(turn) {
    const random = seeded(turn * 7919 + 13);
    fall.turn = turn;
    fall.start = turn * EVERY + 3 + random() * (EVERY - 6);
    fall.life = 0.55 + random() * 0.35;
    fall.heading = (random() * 34 - 17) * DEG;
    fall.height = (9 + random() * 8) * DEG;
    fall.way = random() < 0.5 ? -1 : 1;
    fall.slope = 0.35 + random() * 0.35;
    fall.length = (7 + random() * 6) * DEG;
  }
  /** The place on its path a share `s` of the way along. */
  function along(s, out) {
    const heading = fall.heading + fall.way * s * fall.length, height = fall.height - s * fall.length * fall.slope;
    out.set(Math.sin(heading) * Math.cos(height), Math.sin(height), -Math.cos(heading) * Math.cos(height));
  }
  function meteor(t) {
    const turn = Math.floor(t / EVERY);
    if (turn !== fall.turn) wish(turn);
    const k = (t - fall.start) / fall.life;
    const light = k > 0 && k < 1.4 ? smooth(0, 0.15, k) * (1 - smooth(0.7, 1.4, k)) : 0;
    uniforms.uMeteorLight.value = light * 1.3;
    if (!light) return;
    along(Math.max(0, k - 0.5), uniforms.uMeteor.value[0]);
    along(Math.min(k, 1), uniforms.uMeteor.value[1]);
  }

  return {
    object,
    update(stage) {
      if (staged !== stage.layout) arrange(stage.layout);
      renderer.getDrawingBufferSize(size);
      uniforms.uPixels.value = size.y;
      uniforms.uPixel.value = (2 * Math.tan((stage.cam.fov * DEG) / 2)) / size.y;
      uniforms.uName.value.w = stage.title;
      stars.visible = env.uniforms.uStars.value > 0.01;
      meteor(stage.t);
    },
  };
}
