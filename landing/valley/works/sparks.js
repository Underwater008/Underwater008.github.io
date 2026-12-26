// A few sparks over the nearest fire: they shoot up, get caught by the swirl of hot air and go out.
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2 } from 'three';
import { shared } from '../look.js';

export function createSparks(count = 16) {
  const list = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, u: 0, v: 0, w: 0, age: 9, life: 1, seed: Math.random() * 9 })), quad = new InstancedBufferGeometry(); let wait = 0, burst = 0, dice = 7;
  const random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  quad.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage), way = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage); quad.setAttribute('at', at); quad.setAttribute('way', way);
  const size = new Vector2(), mesh = new Mesh(quad, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2, uniforms: { uSize: { value: size } },
    vertexShader: `attribute vec4 at; attribute vec3 way; uniform vec2 uSize; varying vec3 vAt; varying float vHot;
      void main() { vHot = at.w; vec4 a = projectionMatrix * viewMatrix * vec4(at.xyz, 1.), b = projectionMatrix * viewMatrix * vec4(at.xyz - way, 1.); vec2 p = a.xy / a.w * uSize, q = b.xy / b.w * uSize, d = q - p; float l = length(d); d = l > .01 ? d / l : vec2(0., 1.);
        float r = clamp(.0032 * projectionMatrix[1][1] * uSize.y / a.w, .55, 3.) + .8; vAt = vec3(position.x * r, position.y, r); vec2 s = mix(p - d * r, q + d * r, position.y) + vec2(-d.y, d.x) * position.x * r; gl_Position = at.w > .01 && a.w > .1 ? vec4(s / uSize * a.w, a.z, a.w) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec3 vAt; varying float vHot; void main() { float a = (1. - smoothstep(vAt.z - 1.3, vAt.z, abs(vAt.x))) * (1. - smoothstep(.55, 1., vAt.y)) * smoothstep(0., .25, vHot); gl_FragColor = vec4(mix(vec3(.95, .30, .05), vec3(1., .80, .42), smoothstep(.35, 1., vHot)), a); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 22;
  return {
    mesh, burst(n) { burst += n; },
    step(dt, x, y, z, power, renderSize) {
      wait -= dt * power; size.copy(renderSize);
      list.forEach((s, i) => {
        if (s.age >= s.life) {
          at.setXYZW(i, 0, 0, 0, 0); if (power < .2 || (wait > 0 && burst <= 0)) return; if (burst > 0) burst--; else wait = .22 + 1.1 * random() * random();
          const a = random() * 6.28, r = .16 * Math.sqrt(random()); Object.assign(s, { x: x + Math.sin(a) * r, y: y + .10 + .25 * random(), z: z + Math.cos(a) * r, u: (random() - .5) * .7, v: 1.3 + 1.6 * random(), w: (random() - .5) * .7, age: 0, life: .55 + 1.25 * random(), seed: random() * 40 });
        }
        s.age += dt; const w = shared.uWind.value, t = s.age + s.seed; // the hot air lifts, then lets go
        s.u += (Math.sin(t * 7.1) * 4.2 + Math.sin(t * 17.3 + 1) * 5. + (w.x * w.z * 1.3 - s.u) * 1.4) * dt; s.w += (Math.cos(t * 6.3 + 2) * 4.2 + Math.cos(t * 15.1) * 5. + (w.y * w.z * 1.3 - s.w) * 1.4) * dt; s.v += ((1.5 - s.age * .9) - s.v) * 1.6 * dt;
        s.x += s.u * dt; s.y += s.v * dt; s.z += s.w * dt; const old = s.age / s.life; at.setXYZW(i, s.x, s.y, s.z, Math.min(1, s.age * 30) * (1 - old * old) * (.8 + .2 * Math.sin(t * 31))); way.setXYZ(i, s.u * .022, s.v * .022, s.w * .022);
      });
      at.needsUpdate = way.needsUpdate = true;
    },
    dispose() { quad.dispose(); mesh.material.dispose(); },
  };
}
