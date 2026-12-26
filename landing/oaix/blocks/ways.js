// The hair-thin lines on which the small pieces circle: each fades out behind its piece, as if the piece had drawn it.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { form, moons, onWay } from './poses.js';

const POINTS = 160;
export function createWays(group) {
  const side = [], phase = [], index = [], a = new Vector3(), screen = { value: new Vector2(1, 1) }, on = { value: 0 }, lines = []; let news = 0;
  for (let i = 0; i <= POINTS; i++) for (const s of [-1, 1]) { side.push(s); phase.push(i / POINTS); if (i < POINTS && s < 0) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  for (const id in moons) {
    const g = new BufferGeometry(), room = () => new BufferAttribute(new Float32Array(side.length * 3), 3); g.setAttribute('position', room()); g.setAttribute('next', room()); g.setAttribute('side', new BufferAttribute(new Float32Array(side), 1)); g.setAttribute('phase', new BufferAttribute(new Float32Array(phase), 1)); g.setIndex(index);
    const material = new ShaderMaterial({ uniforms: { uScreen: screen, uOn: on, uPiece: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: /* glsl */`attribute vec3 next; attribute float side, phase; uniform vec2 uScreen; varying float vSide, vPhase;
        void main() { vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.), b = projectionMatrix * modelViewMatrix * vec4(next, 1.); vec2 d = (b.xy / b.w - a.xy / a.w) * uScreen; d = length(d) > 1e-6 ? normalize(d) : vec2(1., 0.); a.xy += vec2(-d.y, d.x) * side * 2.4 / uScreen * a.w; gl_Position = a; vSide = side * 1.2; vPhase = phase; }`,
      fragmentShader: /* glsl */`precision highp float; uniform float uPiece, uOn; varying float vSide, vPhase;
        void main() { float behind = fract(uPiece - vPhase), a = exp(-behind * 17.) + .3 * exp(-(1. - behind) * 34.); a *= smoothstep(.011, .024, min(behind, 1. - behind)); // a little air around the piece
          gl_FragColor = vec4(vec3(.55, .52, .49), a * uOn * .46 * (1. - smoothstep(.35, 1.2, abs(vSide)))); }` });
    const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 11; group.add(mesh); lines.push({ id, mesh, material });
  }
  /** Lays the lines where the pieces go now. */
  function lay() { news = form.news; for (const { id, mesh } of lines) for (const [name, on] of [['position', 0], ['next', 1]]) { const it = mesh.geometry.attributes[name]; for (let i = 0; i < it.count; i++) { onWay(id, ((i >> 1) + on) / POINTS * 360, a); it.setXYZ(i, a.x, a.y, a.z); } it.needsUpdate = true; } }
  return { set(mood, amount, width, height) { on.value = amount; screen.value.set(width, height); if (amount > .004 && news !== form.news) lay(); for (const l of lines) { l.mesh.visible = amount > .004; l.material.uniforms.uPiece.value = (((mood.way[l.id] / 360) % 1) + 1) % 1; } }, dispose() { for (const l of lines) { l.mesh.geometry.dispose(); l.material.dispose(); } } };
}
