// What the person takes away from the ground: light of the sky under coat and boots, light of a fire behind them. A small net lies
// on the ground around them; it knows both lights, so what is left of them has the right colour.
import { BufferAttribute, BufferGeometry, CustomBlending, DynamicDrawUsage, Mesh, ShaderMaterial, SrcColorFactor, Vector3, Vector4, ZeroFactor } from 'three';
import { look, shared } from '../look.js';
import { B } from './body.js';

const N = 31, CELL = .16, HALF = (N - 1) / 2, BIG = 1.13;
// balls that stand for the body: bone, place in the rest pose (from its joint, before scaling), radius
const BALLS = [
  ...[B.left, B.right].flatMap((s) => [[s.foot, 0, -.046, .035, .056], [s.foot, 0, -.052, -.130, .052]]), // a boot is a pair: heel and ball, and all that is between them
  ...[B.left, B.right].flatMap((s) => [[s.shin, 0, -.24, 0, .080], [s.thigh, 0, -.26, 0, .11]]),
  [B.pelvis, 0, -.38, 0, .27], [B.pelvis, 0, -.08, 0, .23], [B.chest, 0, .06, 0, .25], [B.head, 0, .08, 0, .15], [B.load, -.42, 0, 0, .20], [B.load, 0, 0, 0, .22], [B.load, .42, 0, 0, .20],
];

const vertexShader = 'varying vec3 vWorld, vN; void main() { vWorld = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
const fragmentShader = /* glsl */`
${look}
uniform vec4 uBalls[${BALLS.length}], uFlame; uniform vec3 uMiddle;
varying vec3 vWorld, vN;
/** How much of the sky a ball takes away, a little more than it really would. */
float hides(vec3 d, float r, vec3 up, float much) { float q = dot(d, d); return min(.95, much * min(r * r / q, 1.) * max(dot(up, d) / sqrt(q), 0.)); }
void main() {
  vec3 n = normalize(vN), up = normalize(n + .30 * KEY), to = uFlame.xyz - vWorld; float open = 1., warm = 1., long2 = max(dot(to, to), 1e-3);
  for (int i = 0; i < 4; i += 2) { vec3 a = uBalls[i].xyz, b = uBalls[i + 1].xyz - a, d = a + b * clamp(dot(vWorld - a, b) / dot(b, b), 0., 1.) - vWorld; open *= 1. - hides(d, uBalls[i].w, up, 1.7); }
  for (int i = 4; i < ${BALLS.length}; i++) open *= 1. - hides(uBalls[i].xyz - vWorld, uBalls[i].w, up, 1.45);
  if (uFlame.w > 0.) for (int i = 0; i < ${BALLS.length}; i++) { vec3 d = uBalls[i].xyz - vWorld; float r = uBalls[i].w, t = clamp(dot(d, to) / long2, 0., 1.), w = .05 + .30 * t; warm *= 1. - .93 * (1. - smoothstep(r - w, r + w, distance(d, to * t))) * smoothstep(.02, .12, t); }
  float edge = smoothstep(${(HALF * CELL).toFixed(2)}, ${(HALF * CELL * .62).toFixed(2)}, distance(vWorld.xz, uMiddle.xz)); open = mix(1., open, edge); warm = mix(1., warm, edge);
  vec3 day = daylight(n), fire = fireLight(vWorld, n); // on dark ground, as the picture shows it with and without them
  gl_FragColor = vec4(finish(.045 * (day * open + fire * warm)) / finish(.045 * (day + fire)), 1.);
}`;

export function createShadow(land, bones) {
  const place = new Float32Array(N * N * 3), normal = new Float32Array(N * N * 3), index = [], heights = new Float32Array(N * N), cells = new Int32Array(N * N * 2).fill(1 << 30), row = new Float32Array((N + 2) * (N + 2));
  for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const a = j * N + i, b = a - 1, c = a - N, d = c - 1; if ((i + j) & 1) index.push(a, c, b, c, d, b); else index.push(a, d, b, a, c, d); }
  const geometry = new BufferGeometry(), at = new BufferAttribute(place, 3), way = new BufferAttribute(normal, 3); at.setUsage(DynamicDrawUsage); way.setUsage(DynamicDrawUsage); geometry.setAttribute('position', at); geometry.setAttribute('normal', way); geometry.setIndex(index);
  const balls = BALLS.map(() => new Vector4()), flame = new Vector4(), middle = new Vector3(), v = new Vector3(); let ci = NaN, cj = NaN;
  const material = new ShaderMaterial({ uniforms: { ...shared, uBalls: { value: balls }, uFlame: { value: flame }, uMiddle: { value: middle } }, vertexShader, fragmentShader, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -40, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor });
  const mesh = new Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 1; // after the ground, before the person

  /** Heights are asked for once per cell; the net moves on by whole cells. */
  function lay() {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const gi = ci + i - HALF, gj = cj + j - HALF, k = (((gj % N) + N) % N) * N + ((gi % N) + N) % N; if (cells[k * 2] !== gi || cells[k * 2 + 1] !== gj) { cells[k * 2] = gi; cells[k * 2 + 1] = gj; heights[k] = land.height(gi * CELL, gj * CELL); }
      row[(j + 1) * (N + 2) + i + 1] = heights[k];
    }
    for (let i = 1; i <= N; i++) { row[i] = 2 * row[N + 2 + i] - row[2 * (N + 2) + i]; row[(N + 1) * (N + 2) + i] = 2 * row[N * (N + 2) + i] - row[(N - 1) * (N + 2) + i]; row[i * (N + 2)] = 2 * row[i * (N + 2) + 1] - row[i * (N + 2) + 2]; row[i * (N + 2) + N + 1] = 2 * row[i * (N + 2) + N] - row[i * (N + 2) + N - 1]; }
    for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 3) {
      const k = (j + 1) * (N + 2) + i + 1, dx = row[k - 1] - row[k + 1], dz = row[k - N - 2] - row[k + N + 2], l = Math.hypot(dx, 2 * CELL, dz); place[o] = (ci + i - HALF) * CELL; place[o + 1] = row[k] + .012; place[o + 2] = (cj + j - HALF) * CELL; normal[o] = dx / l; normal[o + 1] = 2 * CELL / l; normal[o + 2] = dz / l;
    }
    at.needsUpdate = way.needsUpdate = true;
  }
  return {
    mesh,
    update(x, y, z) {
      middle.set(x, y, z); const i = Math.round(x / CELL), j = Math.round(z / CELL); if (i !== ci || j !== cj) { ci = i; cj = j; lay(); }
      for (let k = 0; k < BALLS.length; k++) { const [b, dx, dy, dz, r] = BALLS[k], bone = bones[b]; v.set(dx, dy, dz).multiplyScalar(BIG).applyQuaternion(bone.turn).add(bone.at); balls[k].set(v.x, v.y, v.z, r * BIG); }
      flame.w = 0; let near = 36; for (const f of shared.uFires.value) { if (f.w <= 0) continue; const d = (f.x - x) ** 2 + (f.z - z) ** 2; if (d < near) { near = d; flame.set(f.x, f.y + .22, f.z, f.w); } }
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
