// How light lies on the blocks. The blocks are ordinary meshes; what darkens and colours them is worked out from their exact shapes:
//   own light    baked per vertex (bake.mjs): what a ring or an arch hides from itself, and what its own paint throws back
//   the others   per vertex: soft cones are sent towards the window and into the room, and every other block is asked how much of a
//                cone it fills. A bent block is first bent straight, so that every question is one about a box.
//   touching     per pixel: the tight dark line where two blocks meet
//   the floor    light from below is as dark as the page is there (floor.js)
import { ShaderMaterial, Vector3 } from 'three';
import { light, look } from '../look.js';
import { band, harmonics, windowBands } from './sh.js';

export const kinds = { bar: 0, cylinder: 1, ring: 2, arch: 3, arc: 4, ball: 5, cone: 6 };
const bands = windowBands(.5); // the window as wide as it looks from here: 29 degrees to each side

export const bodies = (count) => /* glsl */`
#define BLOCKS ${count}
uniform mat4 uBlockInv[BLOCKS];                      // from the world into the space of a block, its size taken out
uniform vec4 uBlockHalf[BLOCKS], uBlockBend[BLOCKS]; // half sizes, reach; kind, radius, spring of the arch, its foot
uniform vec4 uBlockAt[BLOCKS];                       // middle, reach in the world
uniform ivec3 uMany;                                 // blocks, cones, steps: as uniforms, so that no compiler takes its time to unroll the loops

/** Bends a block straight: x across, y along, z through it. */
vec3 straight(vec3 q, vec4 b) {
  if (b.x < .5) return q;
  if (b.x < 1.5) return vec3(length(q.xz), q.y, 0.);
  if (b.x < 2.5) return vec3(length(q.xy) - b.y, 0., q.z);
  if (b.x < 3.5) { float y = q.y - b.z; return vec3((y > 0. ? length(vec2(q.x, y)) : abs(q.x)) - b.y, 9. - (q.y - b.w), q.z); }
  if (b.x < 4.5) { vec2 c = vec2(q.x, b.y - q.y); return vec3(length(c) - b.y, atan(c.x, c.y) * b.y, q.z); }
  if (b.x < 5.5) return vec3(length(q), 0., 0.);
  return vec3((length(q.xz) - b.y * (.5 - q.y / b.z)) * b.z / length(b.yz) + 1., q.y, 0.);
}
float boxed(vec3 s, vec3 h) { vec3 d = abs(s) - h; return length(max(d, 0.)) + min(max(d.x, max(d.y, d.z)), 0.); }
float soft(float x) { x = clamp(x, -1., 1.); return .5 + x * (.75 - .25 * x * x); }
float slab(float x, float h, float r) { return soft((h - x) / r) - soft((-h - x) / r); }
/** How much of a soft cone (wide: tangent of its half angle) from p along a is filled by block i. */
float fills(int i, vec3 p, vec3 a, float wide) {
  vec3 q = (uBlockInv[i] * vec4(p, 1.)).xyz, v = normalize(mat3(uBlockInv[i]) * a), h = uBlockHalf[i].xyz;
  float R = uBlockHalf[i].w, along = -dot(q, v), off = length(q + v * max(along, 0.));
  if (along < -R || off > R + wide * (max(along, 0.) + R)) return 0.;
  float t = max(.03, along - R - 1.), most = 0.;
  for (int k = 0; k < uMany.z; k++) {
    vec3 s = straight(q + v * t, uBlockBend[i]); float r = wide * t + .012;
    most = max(most, slab(s.x, h.x, r) * slab(s.y, h.y, r) * slab(s.z, h.z, r));
    t += max(boxed(s, h) * .85, r * .55 + .03);
    if (t > along + R) break;
  }
  return min(1., most * 1.06);
}
`;

const vertex = (count) => /* glsl */`
${light} ${bodies(count)}
uniform int uMe; uniform vec3 uBlockTint[BLOCKS]; uniform sampler2D uFloor; uniform vec4 uFloorMap; uniform float uFloorOn;
attribute vec3 tangent;
varying vec3 vP, vN, vT, vSpill, vBelow; varying vec2 vUv; varying vec2 vNear; varying vec4 vOwn;
#ifdef OWN
attribute vec4 own0, own1, own2, own3, own4, own5, own6, own7; uniform vec4 uOwn[8]; uniform vec2 uOwnRoom;
#endif
const vec3 AROUND[6] = vec3[6](vec3(1., 0., 0.), vec3(-1., 0., 0.), vec3(0., 1., 0.), vec3(0., -1., 0.), vec3(0., 0., 1.), vec3(0., 0., -1.));
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vT = normalize(mat3(modelMatrix) * tangent); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
  vOwn = vec4(0.);
  #ifdef OWN
  vOwn = vec4(dot(own0, uOwn[0]) + dot(own1, uOwn[1]) + dot(own2, uOwn[2]) + dot(own3, uOwn[3]), own0.x * uOwnRoom.x, dot(own4, uOwn[4]) + dot(own5, uOwn[5]) + dot(own6, uOwn[6]) + dot(own7, uOwn[7]), own4.x * uOwnRoom.y);
  #endif

  float seen = 1., open = 1., all = 0.; vSpill = vec3(0.);
  vec3 p = vP + vN * .02, a = normalize(uKey + vN * max(0., .35 - dot(vN, uKey)));
  for (int k = 0; k < 6; k++) all += max(0., dot(vN, AROUND[k]) + .22);
  for (int i = 0; i < uMany.x; i++) {
    if (i == uMe) continue;
    vec3 to = uBlockAt[i].xyz - p; if (uBlockAt[i].w <= 0. || dot(to, vN) < -uBlockAt[i].w) continue; // not here, or behind this side
    seen *= 1. - fills(i, p, a, .52);
    float sum = 0.; vec3 from = vec3(0.);
    for (int k = 0; k < uMany.y; k++) { float f = dot(vN, AROUND[k]) + .22; if (f <= 0.) continue; float o = f * fills(i, p, normalize(AROUND[k] + vN * .35), .85); sum += o; from += AROUND[k] * o; }
    if (sum <= 0.) continue;
    sum /= all; open *= 1. - sum;
    vec3 m = -normalize(from + vec3(1e-4)); vSpill += uBlockTint[i] * sum * .85 * (KEY * window(dot(m, uKey)) + room(m));
  }
  vNear = vec2(seen, open);
  // light from below is as dark as the page is there
  float down = .5 - .5 * dot(vN, uUp), high = max(vP.y, 0.); vec2 at = (vP.xz + vN.xz * min(high, 1.5) * .9 - uFloorMap.xy) / uFloorMap.zw * .5 + .5;
  vBelow = mix(vec3(1.), textureLod(uFloor, at, clamp(log2(high * 9. + 1.), 0., 5.)).rgb, down * uFloorOn);
}`;

const fragment = (count) => /* glsl */`
precision highp float;
${look} ${bodies(count)}
uniform vec3 uPaint; uniform sampler2D uSkin; uniform vec4 uSkinAt; uniform ivec2 uTouch; uniform float uAgain, uNear; uniform int uMe;
varying vec3 vP, vN, vT, vSpill, vBelow; varying vec2 vUv; varying vec2 vNear; varying vec4 vOwn;
void main() {
  vec3 n = normalize(vN), t = normalize(vT - n * dot(vT, n)), view = normalize(cameraPosition - vP);
  // the hand that painted it: slow strokes, fine plaster grain
  mat2 turn = mat2(uSkinAt.z, uSkinAt.w, -uSkinAt.w, uSkinAt.z); vec4 skin = texture2D(uSkin, (turn * vUv) * .4 + uSkinAt.xy) * 2. - 1.;
  vec2 slope = (skin.xy * turn) * .085; vec3 m = normalize(n + t * slope.x + cross(n, t) * slope.y);
  vec3 colour = uPaint * (1. + skin.z * .035);

  float seen = vNear.x, open = vNear.y * (1. - vOwn.y);
  // two blocks close by: three steps away from the surface, how near is the other one there?
  for (int k = 0; k < 2; k++) {
    int i = uTouch[k]; if (i < 0) continue; vec3 q = (uBlockInv[i] * vec4(vP, 1.)).xyz, d = mat3(uBlockInv[i]) * n, h = uBlockHalf[i].xyz; vec4 b = uBlockBend[i];
    float c = .42 * clamp(1. - boxed(straight(q + d * .05, b), h) / .055, 0., 1.) + .34 * clamp(1. - boxed(straight(q + d * .16, b), h) / .17, 0., 1.) + .24 * clamp(1. - boxed(straight(q + d * .42, b), h) / .44, 0., 1.);
    seen *= 1. - .5 * c * c; open *= 1. - .8 * c;
  }

  // the window is not the sun: it stands a few steps away, so every side is a little brighter towards it than at its far end
  vec3 key = uKey - (vP - uBlockAt[uMe].xyz) * uNear; float falls = 1. / dot(key, key); key *= sqrt(falls);
  vec3 light = KEY * max(0., window(dot(m, key)) - max(vOwn.x, 0.)) * seen * falls + room(m) * open * vBelow;
  vec3 back = (KEY * max(vOwn.z, 0.) * vNear.x + room(n) * vOwn.w * vNear.y) * colour; // what its own paint throws back
  light += back / (1. - colour * uAgain) + vSpill;
  gl_FragColor = vec4(finish(colour * light + sheen(m, view, seen * (1. - vOwn.x), open)), 1.);
}`;

/** The material of one block. `world`: uniforms all blocks share; `own`: what addOwnLight() returned, or null. */
export function createPaint({ index, count, colour, own, world, skinAt }) {
  const uniforms = { ...world, uMe: { value: index }, uPaint: { value: colour }, uSkinAt: { value: skinAt }, uTouch: { value: [-1, -1] }, uAgain: { value: own?.again ?? 0 } };
  const material = new ShaderMaterial({ uniforms, vertexShader: vertex(count), fragmentShader: fragment(count), defines: own ? { OWN: 1 } : {} });
  if (!own) return { material, turn() {} };
  const eight = new Float32Array(32), h = new Float32Array(16), key = new Vector3(), { scales } = own, all = 1 / (.282095 * Math.PI);
  uniforms.uOwn = { value: eight }; uniforms.uOwnRoom = { value: [scales[0] * all, scales[16] * all] };
  return { material, turn(inverse, towards) { key.copy(towards).transformDirection(inverse); harmonics(key.x, key.y, key.z, h); for (let i = 0; i < 16; i++) { eight[i] = h[i] * bands[band[i]] * scales[i]; eight[i + 16] = h[i] * bands[band[i]] * scales[i + 16]; } } };
}
