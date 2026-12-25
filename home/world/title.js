// The name in the sky. Every star hangs at its own distance, so XIAO only lines up from
// one spot: the opening camera. Move, and it falls apart into ordinary stars.

import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, LineSegments, Points, ShaderMaterial, Vector3 } from 'three';
import { smooth } from '../story.js';
import { seeded } from './look.js';

const DEG = Math.PI / 180;

// Letters as strokes, 1 unit tall, drawn from star to star.
const ring = (n, rx, ry) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (i / n) * Math.PI * 2 + Math.PI / 2 + Math.PI / n;
  return [rx + Math.cos(a) * rx, 0.5 + Math.sin(a) * ry];
});
const LETTERS = [
  { width: 0.78, strokes: [[[0, 1], [0.39, 0.5], [0.78, 0]], [[0.76, 1], [0.39, 0.5], [0.02, 0]]] }, // X
  { width: 0.02, strokes: [[[0, 1], [0.02, 0.48], [0, 0]]] }, // I
  { width: 0.86, strokes: [[[0, 0], [0.19, 0.42], [0.43, 1], [0.68, 0.42], [0.86, 0]], [[0.19, 0.42], [0.68, 0.42]]] }, // A
  { width: 1.0, strokes: [ring(9, 0.5, 0.5)] }, // O
];
const GAP = 0.62;

/** Star positions for a staging: { stars, lines, anchors }. Anchors are the seven lowest, where the threads are tied. */
export function starName(L) {
  const random = seeded(28);
  const eye = L.shots[0].pos;
  const total = LETTERS.reduce((w, l) => w + l.width, 0) + GAP * (LETTERS.length - 1);
  const half = Math.tan(L.titleSpan * DEG);
  const size = (2 * half) / total;
  const base = Math.tan(L.titleRise * DEG);
  const place = (u, v, wobble) => {
    const x = u * size - half + (random() - 0.5) * wobble, y = base + v * size + (random() - 0.5) * wobble;
    const far = 60 * (230 / 60) ** random();
    return new Vector3(x, y, -1).normalize().multiplyScalar(far).add(eye);
  };

  const stars = [], lines = [], anchors = [];
  let left = 0;
  for (const letter of LETTERS) {
    const corners = new Map(); // strokes that meet share a star
    const corner = ([u, v]) => {
      const key = `${u.toFixed(2)},${v.toFixed(2)}`;
      if (!corners.has(key)) {
        const at = place(left + u, v, size * 0.035);
        corners.set(key, { at, u: left + u, v });
        stars.push({ at, size: 3.1 + random() * 1.5, light: 3.2 + random() * 3 });
      }
      return corners.get(key).at;
    };
    for (const stroke of letter.strokes) {
      for (let i = 1; i < stroke.length; i++) {
        const [a, b] = [stroke[i - 1], stroke[i]];
        lines.push([corner(a), corner(b)]);
        const n = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 7);
        for (let k = 1; k < n; k++) {
          const t = (k + (random() - 0.5) * 0.7) / n;
          stars.push({ at: place(left + a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, size * 0.05), size: 1.1 + random() * 0.9, light: 0.5 + random() * 1.1 });
        }
      }
    }
    // The lowest star on each side of the letter (just one for the I).
    const low = [...corners.values()].filter((c) => c.v < 0.2).sort((a, b) => a.u - b.u);
    anchors.push(low[0].at);
    if (low.length > 1) anchors.push(low.at(-1).at);
    left += letter.width + GAP;
  }
  return { stars, lines, anchors };
}

export function create({ env, renderer }) {
  const object = new Group();
  const uniforms = { uTime: env.uniforms.uTime, uStars: env.uniforms.uStars, uPixel: { value: 1 }, uName: { value: 0 }, uDraw: { value: 0 } };
  const glowing = { uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false };

  const points = new Points(new BufferGeometry(), new ShaderMaterial({
    ...glowing,
    vertexShader: /* glsl */ `
      attribute vec3 aStar; // size in css px, brightness, seed
      uniform float uTime, uStars, uPixel, uName;
      varying vec3 vLight;
      void main() {
        float twinkle = 1.0 + 0.16 * sin(uTime * (1.1 + aStar.z * 1.7) + aStar.z * 40.0);
        vec3 tint = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.9, 0.76), step(0.72, fract(aStar.z * 7.3)));
        vLight = tint * aStar.y * twinkle * uStars * mix(0.1, 1.0, uName);
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        gl_PointSize = aStar.x * uPixel * 3.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 6.0; // 1 = the star's radius
        float a = (1.0 - smoothstep(0.35, 1.05, d)) + 0.10 * exp(-d * d * 0.55);
        gl_FragColor = vec4(vLight * a, 1.0);
      }`,
  }));
  const web = new LineSegments(new BufferGeometry(), new ShaderMaterial({
    ...glowing,
    vertexShader: /* glsl */ `
      attribute vec2 aAlong; // 0..1 along the line, order
      varying vec2 vAlong;
      void main() { vAlong = aAlong; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAlong;
      uniform float uName, uDraw, uStars;
      void main() {
        float drawn = smoothstep(0.0, 0.02, uDraw * 2.2 - vAlong.y - vAlong.x);
        float ends = smoothstep(0.0, 0.12, vAlong.x) * (1.0 - smoothstep(0.88, 1.0, vAlong.x)); // stop short of the stars
        gl_FragColor = vec4(vec3(0.62, 0.86, 0.95) * 0.5 * drawn * ends * uName * uStars, 1.0);
      }`,
  }));
  points.frustumCulled = web.frustumCulled = false;
  points.renderOrder = web.renderOrder = -5;
  object.add(points, web);

  let built = null;
  function build(L) {
    built = L;
    const { stars, lines } = starName(L);
    const random = seeded(7);
    points.geometry.dispose();
    points.geometry = new BufferGeometry().setFromPoints(stars.map((s) => s.at));
    points.geometry.setAttribute('aStar', new BufferAttribute(new Float32Array(stars.flatMap((s) => [s.size, s.light, random()])), 3));
    web.geometry.dispose();
    web.geometry = new BufferGeometry().setFromPoints(lines.flat());
    web.geometry.setAttribute('aAlong', new BufferAttribute(new Float32Array(lines.flatMap((_, i) => [0, i / lines.length, 1, i / lines.length])), 2));
  }

  return {
    object,
    update(stage) {
      if (built !== stage.layout) build(stage.layout);
      uniforms.uPixel.value = renderer.getPixelRatio();
      uniforms.uName.value = stage.title;
      uniforms.uDraw.value = 1 - smooth(0, 0.3, stage.intro);
      object.visible = env.uniforms.uStars.value > 0.02;
    },
  };
}
