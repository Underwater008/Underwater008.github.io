// Loose stones on the plain around the eye. Each belongs to its place on the ground: the one who walks passes them, they do not come along.
import { AddEquation, CustomBlending, DoubleSide, DstColorFactor, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, ZeroFactor } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { look, shared } from '../look.js';
import { gnoise, river, sand } from './river.js';

const S = 3.1, N = 18; // squares of 3.1 m, 18 by 18 of them around the eye
const chance = (i, j, k) => { let h = (Math.imul(i, 0x85EBCA6B) + Math.imul(j, 0xC2B2AE35) + Math.imul(k, 0x9E3779B1)) | 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296; };

/** free(x, z, size): may a stone lie here? */
export function createStones(uniforms, free) {
  const round = new IcosahedronGeometry(1, 1); round.deleteAttribute('normal'); round.deleteAttribute('uv'); const body = mergeVertices(round, 1e-3), P = body.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = 1 + .24 * gnoise(x * 1.3 + 7.1, y * 1.3 + z * .9, 501) + .10 * gnoise(z * 2.9, x * 2.7 + y * 2.2, 502); P.setXYZ(i, x * r, Math.max(y * r, -.5), z * r); }
  body.computeVertexNormals();
  const all = Array.from(body.index.array), seen = []; for (let i = 0; i < all.length; i += 3) if (Math.max(P.getY(all[i]), P.getY(all[i + 1]), P.getY(all[i + 2])) > -.35) seen.push(all[i], all[i + 1], all[i + 2]); body.setIndex(seen); // nobody sees their undersides
  const at = new InstancedBufferAttribute(new Float32Array(N * N * 4), 4), kind = new InstancedBufferAttribute(new Float32Array(N * N * 4), 4); at.setUsage(DynamicDrawUsage); kind.setUsage(DynamicDrawUsage); // at: place and size, kind: turn, how flat, how long, how light
  const stone = new InstancedBufferGeometry(); stone.setIndex(body.index); stone.setAttribute('position', P); stone.setAttribute('normal', body.attributes.normal);
  const spot = new InstancedBufferGeometry(), disc = new PlaneGeometry(2, 2); spot.setIndex(disc.index); spot.setAttribute('position', disc.attributes.position);
  for (const g of [stone, spot]) { g.setAttribute('at', at); g.setAttribute('kind', kind); g.instanceCount = 0; }

  const place = `attribute vec4 at, kind; uniform vec3 uEye; varying vec3 vWorld; mat2 turned() { float c = cos(kind.x), s = sin(kind.x); return mat2(c, s, -s, c); } float grown() { return at.w * smoothstep(${(S * N * .48).toFixed(1)}, ${(S * N * .33).toFixed(1)}, distance(uEye.xz, at.xz)); }`;
  const vertexShader = `${place} varying vec3 vNormal2; varying float vLight, vFoot; varying vec2 vOwn;
    void main() { float size = grown(); vec3 q = position * vec3(kind.z, kind.y, 1.); q.xz = turned() * q.xz; vec3 n = normal / vec3(kind.z, kind.y, 1.); n.xz = turned() * n.xz; vNormal2 = n; vLight = kind.w; vOwn = position.xz + position.y; vFoot = q.y + .16;
      vWorld = at.xyz + q * size; gl_Position = size > .001 ? projectionMatrix * viewMatrix * vec4(vWorld, 1.) : vec4(2., 2., 2., 1.); }`;
  const material = new ShaderMaterial({ uniforms: { ...shared, ...uniforms }, vertexShader, fragmentShader: `${look} uniform sampler2D uGravel; varying vec3 vWorld, vNormal2; varying float vLight, vFoot; varying vec2 vOwn;
    void main() {
      vec4 g = texture(uGravel, vOwn * .11 + vLight * 7.), h = texture(uGravel, vOwn * .37 + vLight * 3.); vec3 n = normalize(normalize(vNormal2) + vec3(g.r - .5, 0., g.g - .5) * .9 + vec3(h.r - .5, 0., h.g - .5) * .5), view = normalize(cameraPosition - vWorld), R = reflect(-view, n); R.y = abs(R.y);
      float open = mix(.30, 1., smoothstep(0., .55, vFoot)) * (.55 + .45 * max(n.y, 0.)), wet = 1. - smoothstep(.02, .10, vWorld.y), F = .04 + .5 * pow(1. - max(dot(n, view), 0.), 4.);
      vec3 c = mix(vec3(.026, .027, .030), vec3(.105, .104, .100), vLight * vLight) * (.35 + g.a * .9 + h.a * .5) * (1. - .45 * wet) * (daylight(n) * open + fireLight(vWorld, n) * 1.6) + skyFrom(R) * F * open * mix(.45, .9, wet) * (.35 + .65 * uRain);
      gl_FragColor = vec4(finish(throughAir(scanned(c, cameraPosition, vWorld, 1.), cameraPosition, vWorld)), 1.);
    }` });
  const mesh = new Mesh(stone, material), cut = new Mesh(stone, new ShaderMaterial({ uniforms: material.uniforms, vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false }));
  const shade = new Mesh(spot, new ShaderMaterial({ uniforms: material.uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: DstColorFactor, blendDst: ZeroFactor,
    vertexShader: `${place} varying vec2 vOwn; void main() { float size = grown(); vOwn = position.xy; vec2 q = turned() * (position.xy * vec2(kind.z, 1.) * 1.75) * size; vWorld = vec3(at.x + q.x, at.y + .02, at.z + q.y); gl_Position = size > .001 && at.y > .03 ? projectionMatrix * viewMatrix * vec4(vWorld, 1.) : vec4(2., 2., 2., 1.); gl_Position.z -= .0012 * gl_Position.w; }`,
    fragmentShader: 'varying vec2 vOwn; varying vec3 vWorld; void main() { gl_FragColor = vec4(vec3(1. - .62 * smoothstep(1., .35, length(vOwn))), 1.); }' }));
  for (const m of [mesh, cut, shade]) m.frustumCulled = false; cut.renderOrder = -5; shade.renderOrder = 10;

  const home = new Int32Array(N * N * 2).fill(1 << 30), lies = new Float32Array(N * N * 8); // what lies in each square: at and kind, size 0: nothing
  function lay(slot, i, j) {
    const o = slot * 8, x = (i + .15 + .7 * chance(i, j, 1)) * S, z = (j + .15 + .7 * chance(i, j, 2)) * S, size = .07 + .40 * chance(i, j, 3) ** 4; lies[o + 3] = 0;
    if (chance(i, j, 4) > .14 + .95 * Math.max(0, gnoise(x / 26, z / 26, 411) + .12)) return;
    const d = river(x, -z), y = sand(x, -z, d); if (d > -.4 && y + size * .9 < .03 || !free(x, z, size)) return;
    lies[o] = x; lies[o + 1] = y + size * .10; lies[o + 2] = z; lies[o + 3] = size; lies[o + 4] = chance(i, j, 5) * 6.283; lies[o + 5] = .50 + .30 * chance(i, j, 6); lies[o + 6] = 1 + .5 * chance(i, j, 7); lies[o + 7] = chance(i, j, 8);
  }
  return {
    mesh, cut, shade, get triangles() { return mesh.visible ? stone.instanceCount * (body.index.count / 3 + 2) : 0; },
    follow(eye, all = false) { // only squares that are new get a stone
      const ci = Math.floor(eye.x / S), cj = Math.floor(eye.z / S), near = eye.y < 40; mesh.visible = cut.visible = shade.visible = near; if (!near) return; let changed = false;
      for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
        const i = a + N * Math.round((ci - a) / N), j = b + N * Math.round((cj - b) / N), slot = b * N + a; if (!all && home[slot * 2] === i && home[slot * 2 + 1] === j) continue;
        home[slot * 2] = i; home[slot * 2 + 1] = j; lay(slot, i, j); changed = true;
      }
      if (!changed) return; let count = 0;
      for (let o = 0; o < lies.length; o += 8) if (lies[o + 3] > 0) { for (let k = 0; k < 4; k++) { at.array[count * 4 + k] = lies[o + k]; kind.array[count * 4 + k] = lies[o + 4 + k]; } count++; }
      stone.instanceCount = spot.instanceCount = count; at.needsUpdate = kind.needsUpdate = true;
    },
    dispose() { for (const m of [mesh, cut, shade]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
