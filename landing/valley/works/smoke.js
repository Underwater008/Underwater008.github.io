// Smoke: one thread from every fire. It is a chain of puffs that leave the flame one after the other and go where the wind takes each of them;
// a ribbon is drawn through them. When the wind turns, the turn travels up the thread.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, ShaderMaterial } from 'three';
import { look, shared } from '../look.js';

const K = 30, LIFE = 10.5, EVERY = LIFE / (K - 2);

export function createSmoke(count) {
  const at = new Float32Array(count * K * 3), age = new Float32Array(count * K), born = new Float32Array(count * K), first = new Uint8Array(count).fill(1), clocks = new Float32Array(count), counts = new Float32Array(count), alive = new Uint8Array(count).fill(K);
  const V = count * (K + 1) * 2, position = new BufferAttribute(new Float32Array(V * 3), 3).setUsage(DynamicDrawUsage), along = new BufferAttribute(new Float32Array(V * 3), 3).setUsage(DynamicDrawUsage), look1 = new BufferAttribute(new Float32Array(V * 4), 4).setUsage(DynamicDrawUsage), side = new BufferAttribute(new Float32Array(V), 1), index = [];
  for (let i = 0; i < count; i++) for (let k = 0; k <= K; k++) { const n = (i * (K + 1) + k) * 2; side.setX(n, -1); side.setX(n + 1, 1); if (k < K) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  const geometry = new BufferGeometry(); geometry.setAttribute('position', position); geometry.setAttribute('along', along); geometry.setAttribute('puff', look1); geometry.setAttribute('side', side); geometry.setIndex(index);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2, uniforms: shared,
    vertexShader: `attribute vec3 along; attribute vec4 puff; attribute float side; varying vec3 vWorld; varying vec4 vPuff; varying float vSide;
      void main() { vec3 to = cameraPosition - position, a = cross(along, to); float l = length(a); a = l > 1e-5 ? a / l : vec3(1., 0., 0.); vPuff = puff; vSide = side; vWorld = position + a * side * puff.x; gl_Position = puff.w > .002 ? projectionMatrix * viewMatrix * vec4(vWorld, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: `${look} varying vec3 vWorld; varying vec4 vPuff; varying float vSide;
      void main() { // vPuff: half width, time of birth, age 0..1, density
        float old = vPuff.z, u = vSide, t = vPuff.y, px = fwidth(t); vec4 a = texture2D(uNoise, vec2(t * .085, .1 + u * .04)), b = texture2D(uNoise, vec2(t * .33 + .3, u * .16 + .5)), c1 = texture2D(uNoise, vec2(t * .86 + u * .22, u * .34 + a.g * .3 + t * .05));
        b = mix(vec4(.5), b, 1. - smoothstep(.12, .45, px)); c1 = mix(vec4(.5), c1, 1. - smoothstep(.05, .22, px)); // from afar only the thread is left
        // two strands that cross and part again, and a veil around them
        float loose = 2.3 + 1.9 * smoothstep(0., .35, old), one = u + (a.r - .5) * loose + (b.r - .5) * 1.25, two = u - (a.g - .5) * loose * 1.15 + (b.g - .5) * 1.35, fine = mix(17., 6., smoothstep(0., .5, old));
        float body = exp(-one * one * fine) * (.30 + 1.35 * b.g) + .80 * exp(-two * two * fine * 1.3) * (.20 + 1.4 * b.a) + .17 * exp(-u * u * 3.);
        float edge = 1. - smoothstep(.45, 1., abs(u)), dens = vPuff.w * edge * smoothstep(.05, .90, body * (.25 + 1.5 * c1.r));
        vec3 c = mix(vec3(.175, .180, .186), vec3(.40, .425, .445), smoothstep(.02, .42, old)) * (.80 + .40 * c1.g) + min(fireLight(vWorld, vec3(0., -1., 0.)) * .05, vec3(.16, .07, .03)) * (1. - smoothstep(0., .07, old)); // only the first hand's breadth is lit from below
        if (dens < .004) discard; gl_FragColor = vec4(finish(throughAir(c, cameraPosition, vWorld)), clamp(dens, 0., .9));
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 15;

  return {
    mesh,
    /** One fire: where its flame stands (y: the top of the logs), its size, how much it smokes, and how much of a second passes for it. */
    step(i, x, y, z, size, amount, dt, white = 0, slim = 1) {
      const o = i * K, W = shared.uWind.value, s = size, t = dt / Math.sqrt(s), clock = shared.uTime.value, lean = 1.25 * Math.min(1, slim * slim * 1.5); // what is big hangs more upright
      if (first[i]) { // it has been burning for a while when one sees it first
        first[i] = 0; for (let k = 0; k < K; k++) { const a = k * EVERY, n = o + k; age[n] = a; born[n] = -a; const up = .55 * a + 1.25 * (1 - Math.exp(-a * .9)); at[n * 3] = W.x * W.z * .42 * a + .12 * Math.sin(a * 1.3 + i) * a * .3; at[n * 3 + 1] = up; at[n * 3 + 2] = W.y * W.z * .42 * a + .12 * Math.cos(a * 1.1 + i) * a * .3; } counts[i] = 0; clocks[i] = 0;
      }
      clocks[i] += t; counts[i] += t;
      if (clocks[i] >= EVERY) { clocks[i] -= EVERY; for (let k = K - 1; k > 0; k--) { const n = o + k, m = n - 1; at[n * 3] = at[m * 3]; at[n * 3 + 1] = at[m * 3 + 1]; at[n * 3 + 2] = at[m * 3 + 2]; age[n] = age[m]; born[n] = born[m]; } at[o * 3] = at[o * 3 + 1] = at[o * 3 + 2] = 0; age[o] = clocks[i]; born[o] = counts[i]; alive[i] = Math.min(K, alive[i] + 1); }
      for (let k = 0; k < K; k++) {
        const n = o + k, a = (age[n] += t), p = n * 3, X = at[p], Y = at[p + 1], Z = at[p + 2], free = 1 - Math.exp(-a * .55), swirl = .52 * Math.min(1, .12 + a * .55), small = swirl * .5 * Math.min(1, slim * 1.1) ** 2;
        at[p] += t * (W.x * W.z * lean * free + swirl * Math.sin(Y * 1.15 + clock * .31 / Math.sqrt(s) * 1.7 + i * 2.1) * .55 + small * Math.sin(Y * 2.9 - born[n] * 1.3)); at[p + 2] += t * (W.y * W.z * lean * free + swirl * Math.cos(Y * .95 - clock * .27 / Math.sqrt(s) * 1.7 + i) * .55 + small * Math.cos(Y * 2.6 + born[n] * 1.7)); at[p + 1] += t * (.50 + 1.35 * Math.exp(-a * .8) + .16 * Math.sin(born[n] * 1.2) * Math.exp(-a * 1.1)); // no puff may ever overtake the one before it
      }
      // sharp bends smear out while the thread grows wide: without that the ribbon would fold over itself where a gust began
      for (let k = Math.min(K, alive[i]) - 2; k > 0; k--) { const p = (o + k) * 3, soft = Math.min(.45, t * (1.2 + age[o + k] * .7)); for (let e = 0; e < 3; e += 2) at[p + e] += ((at[p + e - 3] + at[p + e + 3]) * .5 - at[p + e]) * soft; }
      for (let k = 0; k <= K; k++) {
        const n = o + Math.min(k, alive[i]) - 1, v = (i * (K + 1) + k) * 2, head = k === 0 || !alive[i], a = head ? 0 : age[n], X = head ? 0 : at[n * 3], Y = head ? 0 : at[n * 3 + 1], Z = head ? 0 : at[n * 3 + 2];
        const kk = Math.min(k, alive[i]), p = Math.max(0, kk - 4) + o, q = Math.min(Math.max(0, alive[i] - 1), kk + 2) + o, root = kk < 4, tx = at[q * 3] - (root ? 0 : at[p * 3]), ty = at[q * 3 + 1] - (root ? 0 : at[p * 3 + 1]), tz = at[q * 3 + 2] - (root ? 0 : at[p * 3 + 2]), l = Math.hypot(tx, ty, tz) || 1, old = Math.min(1, a / LIFE);
        const wide = (.19 + .60 * old ** .75 + .50 * old * old) * s * slim, dens = amount * Math.min(1, a / .5 + .05) * (1 - old) ** 1.4 * Math.max(0, 1 - Math.max(0, old - .45) / .45) ** 1.3 * (.62 + .3 * white) * (alive[i] < K ? Math.max(0, Math.min(1, (alive[i] - 1 - k) / 9)) ** 1.5 : 1); // the head of young smoke is thin
        for (let e = 0; e < 2; e++) { position.setXYZ(v + e, x + X * s, y + Y * s, z + Z * s); along.setXYZ(v + e, tx / l, ty / l + .5, tz / l); look1.setXYZW(v + e, wide, (head ? counts[i] : born[n]) + i * 7.3, old, dens); }
      }
    },
    done() { position.needsUpdate = along.needsUpdate = look1.needsUpdate = true; },
    start(i) { first[i] = 0; alive[i] = 0; at.fill(0, i * K * 3, (i + 1) * K * 3); age.fill(0, i * K, (i + 1) * K); clocks[i] = 0; },
    dispose() { geometry.dispose(); mesh.material.dispose(); },
  };
}
