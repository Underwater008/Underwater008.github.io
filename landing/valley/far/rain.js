// Light rain close to the eye: thin lines that fall through a box which moves along; seen from dark ground, lost against the sky.
import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusDstColorFactor, ShaderMaterial, Vector2, Vector3 } from 'three';
import { ramp, shared } from '../look.js';

export function createRain(count = 1100) {
  const seed = new Float32Array(count * 4 * 3), end = new Float32Array(count * 4 * 2), index = []; let s = 11; const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const a = random(), b = random(), c = random();
    for (let k = 0; k < 4; k++) { seed.set([a, b, c], (i * 4 + k) * 3); end.set([k & 1 ? 1 : -1, k >> 1], (i * 4 + k) * 2); }
    index.push(i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(seed, 3)); g.setAttribute('end', new BufferAttribute(end, 2)); g.setIndex(index);
  const uniforms = { ...shared, uFell: { value: new Vector3() }, uFall: { value: new Vector3(1.6, -8.5, .7) }, uPicture: { value: new Vector2(1, 1) } }; // how far it has fallen so far, how fast it falls
  const material = new ShaderMaterial({
    uniforms, transparent: true, side: DoubleSide, depthWrite: false, blending: CustomBlending, blendSrc: OneMinusDstColorFactor, blendDst: OneFactor,
    vertexShader: `${ramp} attribute vec2 end; uniform vec3 uFell, uFall; uniform vec2 uPicture; uniform float uRain; varying float vLight; varying vec2 vEnd;
      void main() {
        const vec3 BOX = vec3(24., 13., 24.); vec3 p = (fract(position + (uFell - cameraPosition) / BOX) - .5) * BOX; float r = length(p), fast = .75 + .5 * fract(position.x * 91.7);
        vec3 a = p, b = p + uFall * .030 * fast; vec4 A = projectionMatrix * vec4(mat3(viewMatrix) * a, 1.), B = projectionMatrix * vec4(mat3(viewMatrix) * b, 1.); vec4 at = end.y > .5 ? B : A;
        vec2 along = B.xy / max(B.w, .05) - A.xy / max(A.w, .05); along = normalize(along * uPicture + vec2(1e-5, 1e-5)); float wide = max(.0014 * projectionMatrix[1][1] * uPicture.y * .5 / max(at.w, .05), .55); // in pixels
        gl_Position = at; gl_Position.xy += vec2(-along.y, along.x) * end.x * (wide + .5) * 2. / uPicture * at.w; vEnd = vec2(end.x * (wide + .5) / wide, end.y);
        vLight = step(fract(position.z * 37.3), uRain) * smoothstep(1.2, 3., r) * smoothstep(12., 7., r) * mix(.10, .17, fract(position.y * 53.1)) * min(1., .55 / wide + .45); if (min(A.w, B.w) < .3 || vLight <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `${ramp} varying float vLight; varying vec2 vEnd; void main() { gl_FragColor = vec4(vec3(.80, .90, .96) * vLight * smoothstep(1., .3, abs(vEnd.x)) * smoothstep(0., .35, vEnd.y) * smoothstep(1., .6, vEnd.y), 1.); }`,
  });
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 20;
  mesh.onBeforeRender = (r) => r.getDrawingBufferSize(uniforms.uPicture.value);
  return {
    mesh,
    update(dt) { // counted in boxes, so that the numbers stay small
      const w = shared.uWind.value, f = uniforms.uFall.value, d = uniforms.uFell.value; f.set(w.x * (1 + 5 * w.z), -8.5, w.y * (1 + 5 * w.z)); d.addScaledVector(f, dt); d.x %= 24; d.y %= 13; d.z %= 24; mesh.visible = shared.uRain.value > .02;
    },
    dispose() { g.dispose(); material.dispose(); },
  };
}
