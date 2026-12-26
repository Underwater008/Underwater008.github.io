// The mountains: one net of triangles with the light already in their colours. What the painting shows from its eye is taken from the
// painting itself, projected onto the net; everything it does not show, or shows at a slant, comes from the land painted from above.
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { inflateSync } from 'three/addons/libs/fflate.module.js';
import { look, shared } from '../look.js';
import { delaunay } from './delaunay.js';

const NEAR = [-248, -48, 188, 688]; // what lies under the near land (z as in the bake), 12 m inside its border
export const ATLAS = [4096, 2048];
const RECTS = [[-2060, -350, 1.25, 0, 0, 2048, 2048], [400, -20, 3.2, 2048, 0, 1668, 1165], [-3700, 3180, 3.5, 2048, 1173, 1236, 550], [560, 5600, 5, 3296, 1173, 720, 330], [-3700, 9280, 9, 2048, 1731, 930, 317], [-3720, -1190, 5, 3724, 0, 346, 412]]; // bake/atlas.h

/** Points of the net out of land.bin (bake/pack.py), and its triangles. */
export function readNet(file) {
  const raw = inflateSync(new Uint8Array(file)), n = raw[0] | raw[1] << 8 | raw[2] << 16;
  const column = (k) => { const out = new Float64Array(n); let v = 0; for (let i = 0, o = 4 + k * 3 * n; i < n; i++, o++) { const q = raw[o] | raw[o + n] << 8 | raw[o + 2 * n] << 16; out[i] = v += q & 1 ? -(q + 1) / 2 : q / 2; } return out; };
  const x = column(0), z = column(1), y = column(2), all = delaunay(x, z), corners = [];
  for (let i = 0; i < n; i++) { x[i] = x[i] / 4 - 8000; z[i] = z[i] / 4 - 1200; y[i] = y[i] / 32 - 8; }
  for (let i = 0; i < all.length; i += 3) {
    const a = all[i], b = all[i + 1], c = all[i + 2]; if (Math.max(y[a], y[b], y[c]) < .02) continue; // the plain lies above it
    const mx = (x[a] + x[b] + x[c]) / 3, mz = (z[a] + z[b] + z[c]) / 3; if (mx > NEAR[0] && mz > NEAR[1] && mx < NEAR[2] && mz < NEAR[3]) continue;
    corners.push(a, b, c);
  }
  // near ones first, as seen from the shore: then most of what a ridge hides is never coloured
  const T = corners.length / 3, away = new Float32Array(T), order = new Uint32Array(T), sorted = new Uint32Array(T * 3); for (let t = 0; t < T; t++) { const [a, b, c] = [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]]; away[t] = Math.hypot((x[a] + x[b] + x[c]) / 3 - 20, (z[a] + z[b] + z[c]) / 3 - 600); order[t] = t; }
  order.sort((a, b) => away[a] - away[b]); for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) sorted[t * 3 + k] = corners[order[t] * 3 + k];
  return { n, x, y, z, corners: sorted };
}

/** The net as a geometry of three.js: z turned round, normals, places in the atlas. */
function geometryOf({ n, x, y, z, corners }) {
  const nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), home = new Uint8Array(n);
  for (let i = 0; i < corners.length; i += 3) {
    const a = corners[i], b = corners[i + 1], c = corners[i + 2], ux = x[b] - x[a], uy = y[b] - y[a], uz = z[b] - z[a], vx = x[c] - x[a], vy = y[c] - y[a], vz = z[c] - z[a];
    const px = uy * vz - uz * vy, py = uz * vx - ux * vz, pz = ux * vy - uy * vx; for (const k of [a, b, c]) { nx[k] -= px; ny[k] -= py; nz[k] -= pz; }
  }
  for (let i = 0; i < n; i++) { const k = RECTS.findIndex((r) => x[i] >= r[0] && z[i] >= r[1] && x[i] <= r[0] + r[2] * r[5] && z[i] <= r[1] + r[2] * r[6]); home[i] = k < 0 ? 0 : k; }
  // where two pieces of the atlas meet, corners exist twice
  const place = [], normal = [], uv = [], index = [], known = new Map();
  const corner = (i, k) => {
    const key = i * 8 + k; let at = known.get(key); if (at !== undefined) return at;
    const r = RECTS[k], l = Math.hypot(nx[i], ny[i], nz[i]) || 1; at = place.length / 3; known.set(key, at);
    place.push(x[i], y[i], -z[i]); normal.push(nx[i] / l, ny[i] / l, -nz[i] / l); uv.push((r[3] + (x[i] - r[0]) / r[2]) / ATLAS[0], (r[4] + (z[i] - r[1]) / r[2]) / ATLAS[1]); return at;
  };
  for (let i = 0; i < corners.length; i += 3) { const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]], k = Math.max(home[a], home[b], home[c]); index.push(corner(a, k), corner(b, k), corner(c, k)); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(place), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(place.length / 3 < 65536 ? new BufferAttribute(new Uint16Array(index), 1) : new BufferAttribute(new Uint32Array(index), 1));
  return g;
}

/** The hillsides, for the mountains and for whoever has to meet them. Needs `look` before it. */
export const hillCode = /* glsl */`
uniform sampler2D uLand, uRough;
float roughFoot; void roughSteps(vec3 p) { vec3 a = dFdx(p), b = dFdy(p); roughFoot = max(sqrt(length(a) * length(b)), 1e-4); } // metres of ground in a pixel
vec4 rough(vec2 p, float size, float at) { return textureLod(uRough, p / size + at, log2(roughFoot * 720. / size)) * 2. - 1.; }
/** What the land painted from above does not hold: layers and cracks in the rock, rubble, cushions of moss. */
vec3 roughened(vec3 c, vec3 p, vec3 n) {
  float r = distance(p, cameraPosition); if (r > 5200.) return c; // nothing of it is left in the mist
  float steep = smoothstep(.86, .62, n.y), g = max(c.g, 1e-4), moss = smoothstep(.22, .62, 1. - c.b / g), snow = smoothstep(.28, .5, c.b), cliff = 0., fine = smoothstep(3000., 1800., r), k = smoothstep(.35, .65, n.z * n.z / max(n.x * n.x + n.z * n.z, 1e-4)); // k: the wall runs along x
  if (steep > 0.) {
    float up = p.y + 40. * (texture(uNoise, p.xz / 700.).g - .5); vec2 a = vec2(p.x, up), b = vec2(p.z, up); float big = 0., small = 0.;
    if (k < 1.) { big += (1. - k) * rough(b, 118., 0.).r; if (fine > 0.) small += (1. - k) * rough(b, 31., .37).r; } if (k > 0.) { big += k * rough(a, 118., 0.).r; if (fine > 0.) small += k * rough(a, 31., .37).r; }
    cliff = big * 1.1 + small * .9 * fine * mix(.6, 1., smoothstep(700., 150., r));
  }
  float rubble = 0., cushions = 0., grown = 0., grey = dot(c, vec3(.35, .5, .15));
  if (steep < 1. || moss > 0.) {
    vec4 f1 = rough(p.xz, 67., 0.), f2 = fine > 0. ? rough(p.xz, 17., .21) * fine : vec4(0.); rubble = f1.g * .7 + f2.g * .9; cushions = f1.b * .8 + f2.b * .9;
    grown = clamp(moss + (f1.a * 1.5 + f1.b * .9 + f2.b * .8) * moss * (1. - moss) * 4. - steep * .15 * moss, 0., 1.);
    grown = mix(grown, smoothstep(.36, .62, grown), smoothstep(1300., 300., r)); // seen from near, moss ends somewhere
  }
  c = mix(mix(c, grey * vec3(.93, 1., 1.10) * .88, smoothstep(0., .5, moss)), mix(grey * vec3(1.20, 1.24, .30) * 1.08, c, smoothstep(.5, 1., moss)), grown);
  return c * max(1. + mix(mix(rubble, cushions, grown), cliff, steep) * mix(1.15, .25, snow), .12);
}
/** The hillside at a place left of the plain (x -2060..500, z 350..-2210) as the mountains show it: lit, before scan and air. */
vec3 hillside(vec3 p, vec3 n) { roughSteps(p); vec2 uv = (vec2(p.x, -p.z) - vec2(-2060., -350.)) / 1.25 / vec2(4096., 2048.); vec3 c = texture(uLand, uv).rgb; return roughened(c * c / 1.1, p, n); }
`;

export function createMountains(net, uniforms) {
  const geometry = geometryOf(net);
  const material = new ShaderMaterial({
    uniforms: { ...shared, ...uniforms },
    vertexShader: `varying vec3 vWorld, vUp; varying vec2 vUv2; void main() { vWorld = position; vUp = normal; vUv2 = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `${look}
      uniform sampler2D uPaint, uPaintFar; uniform float uEdge[45];
      varying vec3 vWorld, vUp; varying vec2 vUv2;

      /** What the painting shows at p, without its air. ok: whether it shows it at all, and from near enough. */
      vec3 painted(vec3 p, vec3 n, out float ok) {
        float r = length(p.xz), az = degrees(atan(p.x, -p.z)), el = degrees(atan(p.y - 134.5, r)); vec2 uv = vec2((az + 44.) / 88., (21. - el) / 55.), ux = dFdx(uv), uy = dFdy(uv); ok = 0.;
        if (uv.x < .002 || uv.x > .998 || uv.y < .002 || uv.y > .998) return vec3(0.);
        float k = clamp((az + 44.) / 2., 0., 43.99), edge = mix(uEdge[int(k)], uEdge[int(k) + 1], fract(k)); if (el < edge - 2.2) return vec3(0.); // behind the ledge
        ivec2 size = textureSize(uPaintFar, 0), i = clamp(ivec2(uv * vec2(size) - .5), ivec2(0), size - 2);
        vec2 a = texelFetch(uPaintFar, i, 0).rg, b = texelFetch(uPaintFar, i + ivec2(1, 0), 0).rg, c = texelFetch(uPaintFar, i + ivec2(0, 1), 0).rg, d = texelFetch(uPaintFar, i + 1, 0).rg;
        vec4 l = 60. * exp((vec4(a.r, b.r, c.r, d.r) * 128. + vec4(a.g, b.g, c.g, d.g)) * 255. * 5.6 / 16383.);
        float lo = min(min(l.x, l.y), min(l.z, l.w)), hi = max(max(l.x, l.y), max(l.z, l.w));
        vec4 paint = textureGrad(uPaint, uv, ux, uy);
        ok = smoothstep(.030, .012, max(lo / r - 1., r / hi - 1.)) * smoothstep(.55, .95, paint.a);
        vec3 from = normalize(p - vec3(0., 134.5, 0.)), to = normalize(p - cameraPosition); // is it stretched from here?
        float was = length(p - vec3(0., 134.5, 0.)) / max(abs(dot(from, n)), .05), is = distance(p, cameraPosition) / max(abs(dot(to, n)), .05);
        ok *= 1. - smoothstep(1.6, 4.5, was / is);
        ok *= smoothstep(.002, .05, uv.x) * smoothstep(.998, .95, uv.x) * smoothstep(.002, .05, uv.y) * smoothstep(edge - 2.2, edge - .2, el); // the painting ends softly
        float left = exp(-pow(r / 6000., 1.75)); return max((paint.rgb - airIn(from) * (1. - left)) / left, 0.);
      }
      ${hillCode}
      void main() {
        vec3 n = normalize(vUp), c = texture(uLand, vUv2).rgb; float ok; vec3 seen = painted(vWorld, n, ok); roughSteps(vWorld);
        c = c * c / 1.1; if (ok < .99) c = roughened(c, vWorld, n);
        c = mix(c, seen, ok) * (1. + uClear * (.06 + vec3(1.05, .88, .58) * max(dot(n, KEY), 0.) * .9)) + .04 * fireLight(vWorld, n);
        gl_FragColor = vec4(finish(throughAir(scanned(c, cameraPosition, vWorld, 0.), cameraPosition, vWorld)), 1.);
      }`,
  });
  const mesh = new Mesh(geometry, material); mesh.frustumCulled = false;
  return { mesh, geometry, material };
}
