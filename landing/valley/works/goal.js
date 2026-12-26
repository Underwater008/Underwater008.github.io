// A small answer on the ground where somebody taps: a thin ring that draws together around the spot and is gone.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, ShaderMaterial } from 'three';

export function createGoal(land) {
  const N = 56, position = new BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(DynamicDrawUsage), side = new BufferAttribute(new Float32Array((N + 1) * 2), 1), index = [], geometry = new BufferGeometry();
  for (let i = 0; i <= N; i++) { side.setX(i * 2, -1); side.setX(i * 2 + 1, 1); if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  geometry.setAttribute('position', position); geometry.setAttribute('side', side); geometry.setIndex(index);
  const strength = { value: 0 }, mesh = new Mesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { uStrength: strength },
    vertexShader: 'attribute float side; varying float vSide; void main() { vSide = side; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vSide; uniform float uStrength; void main() { gl_FragColor = vec4(vec3(.93, .97, 1.), (1. - smoothstep(.2, 1., abs(vSide))) * uStrength); }',
  }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 10; let age = 9, x = 0, z = 0, scale = 1;
  return {
    mesh,
    /** far: how far it is from the eye, so that it can be seen from there. */
    show(px, pz, far) { x = px; z = pz; age = 0; scale = Math.max(1, far / 16); mesh.visible = true; },
    update(dt) {
      if (!mesh.visible) return; age += dt; if (age > 1.1) { mesh.visible = false; return; }
      const t = age / 1.1, r = (.30 + .75 * Math.exp(-age * 5.5)) * scale, w = .014 * scale; strength.value = Math.min(1, age * 14) * (1 - t * t) * .95;
      for (let i = 0; i <= N; i++) { const a = i / N * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a); for (let k = 0; k < 2; k++) { const q = r + (k ? w : -w), px = x + s * q, pz = z + c * q; position.setXYZ(i * 2 + k, px, land.height(px, pz) + .03 * scale, pz); } }
      position.needsUpdate = true;
    },
  };
}
