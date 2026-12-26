// The body as one mesh in one draw call. Everything that can move by itself is a bone in one small texture: limbs, the knots of
// the skirt, the ropes, every single branch. In the rest pose (the painting's) no bone is turned; a bone is a joint and a turn.
import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Mesh, NearestFilter, Quaternion, RGBAFormat, ShaderMaterial, Vector3 } from 'three';
import { look, shared } from '../look.js';

export const B = {
  pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4,
  left: { clav: 5, arm: 6, fore: 7, hand: 8, fingers: 9, tips: 10, thumb: 11, thigh: 19, shin: 20, foot: 21, toe: 22 },
  right: { clav: 12, arm: 13, fore: 14, hand: 15, fingers: 16, tips: 17, thumb: 18, thigh: 23, shin: 24, foot: 25, toe: 26 },
  load: 27, staff: 28, skirt: 32, tail: 128, loops: 135, branch: 167,
};
export const COLS = 16, ROWS = 6, LINKS = 7, RING = 16, BRANCHES = 30;
const WIDE = 96;

const vertexShader = /* glsl */`
uniform highp sampler2D uBones; uniform int uLaid;
attribute vec4 aSurface, aBone, aWeight;
varying vec3 vWorld, vTurned, vRest; varying vec4 vSurface; varying float vLaid;
mat3x4 bone(float b) { int i = int(b + .5), x = (i % ${WIDE / 3}) * 3, y = i / ${WIDE / 3}; return mat3x4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0)); }
void main() {
  mat3x4 m = bone(aBone.x) * aWeight.x;
  if (aWeight.y > 0.) m += bone(aBone.y) * aWeight.y;
  if (aWeight.z > 0.) m += bone(aBone.z) * aWeight.z;
  if (aWeight.w > 0.) m += bone(aBone.w) * aWeight.w;
  int branch = int(aBone.x + .5) - 167; vLaid = branch >= 0 && ((uLaid >> branch) & 1) == 1 ? 1. : 0.;
  vRest = position * 2.4; vSurface = aSurface; vTurned = vec4(normal, 0.) * m;
  vec4 w = modelMatrix * vec4(vec4(vRest, 1.) * m, 1.); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */`
${look}
uniform float uLoad;
varying vec3 vWorld, vTurned, vRest; varying vec4 vSurface; varying float vLaid;

float dot3(vec3 p) { p = fract(p * .3183099 + vec3(.71, .113, .419)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float grain(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(dot3(i), dot3(i + vec3(1, 0, 0)), f.x), mix(dot3(i + vec3(0, 1, 0)), dot3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(dot3(i + vec3(0, 0, 1)), dot3(i + vec3(1, 0, 1)), f.x), mix(dot3(i + vec3(0, 1, 1)), dot3(i + 1.), f.x), f.y), f.z);
}
/** A normal bent by a height that is known only per pixel. */
vec3 bent(vec3 n, vec3 p, float h) {
  vec3 px = dFdx(p), py = dFdy(p), a = cross(py, n), b = cross(n, px); float det = dot(px, a);
  vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(det) * n - g);
}
/** Light of the fires on a body: from one side, so that its form shows, and the ground around the fire sends a little of it back. */
vec3 warmth(vec3 p, vec3 n, float ao) {
  float sum = 0.;
  for (int i = 0; i < 9; i++) {
    vec3 to = uFires[i].xyz - p; float q = dot(to, to); if (uFires[i].w <= 0. || q > 900.) continue;
    float k = max(dot(n, to) / sqrt(q + 1e-4), 0.); sum += uFires[i].w * (k * k * (1.6 - .6 * k) * mix(ao, 1., .4) + ao * (.05 + .10 * max(-n.y, 0.))) * 7.6 / (1.4 + q) * smoothstep(900., 300., q);
  }
  return WARM * sum;
}
void main() {
  float kind = floor(vSurface.w * 255. + .5), tone = vSurface.z, far = distance(cameraPosition, vWorld), near = smoothstep(16., 5., far);
  float ao = mix(vSurface.y, vSurface.x, uLoad); ao *= ao;
  if (vLaid > .5) ao = .80;
  vec3 n = normalize(vTurned), eye = (cameraPosition - vWorld) / max(far, 1e-3), c, glow = vec3(0.); float gloss, fuzz = 0., h = 0.;
  if (kind < 1.5) { // coat and trousers: heavy wet cloth
    float soft = grain(vRest * 9.), fine = grain(vRest * vec3(70., 46., 70.)), thread = grain(vRest * vec3(260., 200., 260.));
    c = kind < .5 ? vec3(.0215, .0228, .0262) : vec3(.0262, .0252, .0238); fuzz = .040;
    c *= (.46 + 1.08 * tone) * (.80 + .40 * soft) * (.90 + .20 * thread * near + .10 * (1. - near));
    gloss = .16 + .30 * smoothstep(.45, .8, soft); h = (fine * .0011 + thread * .00035) * near;
  } else if (kind < 4.5) { // boots, gloves, straps: leather
    float worn = grain(vRest * 24.);
    c = kind < 2.5 ? vec3(.0190, .0170, .0148) : kind < 3.5 ? vec3(.0300, .0235, .0180) : vec3(.0470, .0370, .0270);
    c *= (.55 + .90 * tone) * (.72 + .56 * worn); gloss = kind < 2.5 ? .55 : .34; h = worn * .0010 * near;
    if (kind < 2.5) c = mix(c, vec3(.030, .029, .026), smoothstep(.16, .02, vRest.y) * smoothstep(.35, .7, worn) * .8); // the dirt of the way
  } else if (kind < 5.5) { // bark, streaked along the branch
    float streak = grain(vRest * vec3(9., 150., 150.)), patchy = grain(vRest * vec3(14., 30., 30.));
    c = mix(vec3(.050, .040, .031), vec3(.122, .098, .071), tone) * (.50 + .90 * streak) * (.74 + .52 * patchy);
    c = mix(c, vec3(.10, .115, .085), smoothstep(.66, .82, patchy) * .55); gloss = .20; h = streak * .0014 * near;
  } else if (kind < 6.5) { // a cut end: rings, gone grey, and the bark around them
    float ring = tone + .20 * (grain(vRest * 60.) - .5), line = grain(vec3(ring * 11., vRest.xy * 5.));
    c = mix(vec3(.215, .174, .122), vec3(.125, .112, .095), grain(vRest * 22.)) * (.66 + .52 * line) * (1. - .30 * smoothstep(.22, .02, ring));
    c = mix(c, vec3(.042, .037, .031), smoothstep(.78, .92, ring)); gloss = .12; }
  else if (kind < 7.5) { c = vec3(.0125, .0122, .0118); gloss = .25; }
  else { c = vec3(.0030, .0032, .0036); gloss = 0.; }
  if (vLaid > .5) for (int i = 0; i < 9; i++) { // what lies in a fire is black at its end, and glows in its cracks
    vec3 d = vWorld - uFires[i].xyz; if (uFires[i].w <= 0.) continue; float burnt = smoothstep(.52, .16, length(d * vec3(1., .55, 1.)) + .16 * (grain(vRest * 40.) - .5));
    float crack = grain(vRest * vec3(34., 70., 70.)); c = mix(c, vec3(.0052), burnt); gloss *= 1. - burnt; glow += vec3(1., .20, .025) * (uFires[i].w * burnt * smoothstep(.50, .72, crack) * (2.2 + 1.1 * sin(uTime * 2.3 + crack * 19.)));
  }
  if (h > 0.) n = bent(n, vWorld, h);
  float nv = clamp(dot(n, eye), 0., 1.); vec3 r = reflect(-eye, n);
  vec3 lit = c * (daylight(n) * ao + warmth(vWorld, n, ao));
  lit += skyFrom(r) * (.022 + .50 * pow(1. - nv, 5.)) * mix(gloss, .25 + .75 * gloss, uAway) * ao * smoothstep(-.35, .25, r.y); // like the rock around them they are wet with rain
  lit += daylight(n) * (fuzz * mix(1., 1.7, uAway) * pow(1. - nv, 3.) * ao) + glow; // wet wool is lighter where one looks along it
  gl_FragColor = vec4(finish(throughAir(scanned(lit, cameraPosition, vWorld, 1.), cameraPosition, vWorld)), 1.);
}`;

export class Bone { constructor(rest) { this.rest = rest; this.at = rest.clone(); this.turn = new Quaternion(); } }

export async function createBody(url = new URL('./person.bin', import.meta.url)) {
  const file = await fetch(url); if (!file.ok) throw new Error(`${url}: ${file.status}`);
  const data = await file.arrayBuffer(), [magic, V, I, P] = new Uint32Array(data, 0, 5); if (magic !== 0x4b4c4157) throw new Error('walker: not a body');
  let at = 20; const take = (Type, n) => { const a = new Type(data, at, n); at += a.byteLength; return a; };
  const joints = take(Float32Array, P * 3), wood = take(Float32Array, BRANCHES * 11), palms = take(Float32Array, 18), rest = (i) => new Vector3().fromArray(joints, i * 3);
  const place = take(Int16Array, V * 3); at += at % 4;
  const four = (Type) => { const flat = take(Type, V * 4), o = new Type(V * 4); for (let k = 0; k < 4; k++) for (let i = 0; i < V; i++) o[i * 4 + k] = flat[k * V + i]; return o; };
  const way = four(Int8Array), surface = four(Uint8Array), bone = four(Uint8Array), weight = four(Uint8Array), index = take(Uint16Array, I);
  for (let i = 0; i < V; i++) surface[i * 4 + 3] = way[i * 4 + 3];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(place, 3, true)); geometry.setAttribute('normal', new BufferAttribute(way, 4, true));
  geometry.setAttribute('aSurface', new BufferAttribute(surface, 4, true)); geometry.setAttribute('aBone', new BufferAttribute(bone, 4)); geometry.setAttribute('aWeight', new BufferAttribute(weight, 4, true));
  geometry.setIndex(new BufferAttribute(index, 1));

  const rows = Math.ceil(P * 3 / WIDE), palette = new Float32Array(WIDE * rows * 4), texture = new DataTexture(palette, WIDE, rows, RGBAFormat, FloatType); texture.minFilter = texture.magFilter = NearestFilter;
  const material = new ShaderMaterial({ uniforms: { ...shared, uBones: { value: texture }, uLoad: { value: 1 }, uLaid: { value: 0 } }, vertexShader, fragmentShader });
  const mesh = new Mesh(geometry, material); mesh.frustumCulled = false; // the branches they laid stay behind, far from them
  const origin = new Vector3(), bones = Array.from({ length: 29 }, (_, i) => new Bone(rest(i)));

  /** Bone i: its joint is at x y z in the world, turned by the rows of a matrix. */
  function set(i, x, y, z, a, b, c, d, e, f, g, h, k) {
    x -= origin.x; y -= origin.y; z -= origin.z; const o = i * 12, r = i * 3, u = joints[r], v = joints[r + 1], w = joints[r + 2];
    palette[o] = a; palette[o + 1] = b; palette[o + 2] = c; palette[o + 3] = x - a * u - b * v - c * w;
    palette[o + 4] = d; palette[o + 5] = e; palette[o + 6] = f; palette[o + 7] = y - d * u - e * v - f * w;
    palette[o + 8] = g; palette[o + 9] = h; palette[o + 10] = k; palette[o + 11] = z - g * u - h * v - k * w;
  }
  function turned(i, p, q, s = 1) {
    const { x, y, z, w } = q, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    set(i, p.x, p.y, p.z, (1 - yy - zz) * s, (xy - wz) * s, (xz + wy) * s, (xy + wz) * s, (1 - xx - zz) * s, (yz - wx) * s, (xz - wy) * s, (yz + wx) * s, (1 - xx - yy) * s);
  }
  for (let i = 0; i < P; i++) set(i, joints[i * 3], joints[i * 3 + 1], joints[i * 3 + 2], 1, 0, 0, 0, 1, 0, 0, 0, 1);
  return {
    mesh, bones, joints, wood, palms, rest, set, turned, origin, palette, // origin: where the mesh stands; numbers on the graphics card stay small
    /** Everything set, on to the graphics card. */
    flush() { for (let i = 0; i < 29; i++) turned(i, bones[i].at, bones[i].turn); texture.needsUpdate = true; },
    set load(x) { material.uniforms.uLoad.value = x; },
    /** Branch i is out of the bundle now: light reaches it from everywhere. */
    laid(i) { material.uniforms.uLaid.value |= 1 << i; },
    dispose() { geometry.dispose(); material.dispose(); texture.dispose(); },
  };
}
