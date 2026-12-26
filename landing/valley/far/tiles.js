// Small seamless tiles, drawn once on the graphics card at the start: gravel in black sand, and what rock, rubble and moss do to light.
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, Mesh, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, WebGLRenderTarget } from 'three';
import { flat, screen } from './plain.js';

const noise = /* glsl */`
uint hash(ivec2 c, int n, uint s) { c = (c % n + n) % n; uint h = s * 0x9E3779B1u + uint(c.x) * 0x85EBCA6Bu + uint(c.y) * 0xC2B2AE35u; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; return h ^ (h >> 15); }
float lean(ivec2 c, int n, uint s, vec2 d) { float a = float(hash(c, n, s) & 255u) * .024543693; return cos(a) * d.x + sin(a) * d.y; }
/** Soft noise that repeats after n cells; p from 0 to 1. */
float soft(vec2 p, int n, uint s) { p *= float(n); vec2 k = floor(p), f = p - k, w = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 i = ivec2(k);
  return 1.5 * mix(mix(lean(i, n, s, f), lean(i + ivec2(1, 0), n, s, f - vec2(1., 0.)), w.x), mix(lean(i + ivec2(0, 1), n, s, f - vec2(0., 1.)), lean(i + 1, n, s, f - 1.), w.x), w.y); }
/** The same along one line. */
float line(float x, int n, uint s) { x *= float(n); float k = floor(x), f = x - k, w = f * f * f * (f * (f * 6. - 15.) + 10.); int i = int(k); float a = float(hash(ivec2(i, 0), n, s) & 255u) / 127.5 - 1., b = float(hash(ivec2(i + 1, 0), n, s) & 255u) / 127.5 - 1.; return mix(a, b, w); }
/** Nearest two of scattered points: distances, and the number of the nearest. m: cells across and down. */
vec3 cells(vec2 p, ivec2 m, uint s) { p *= vec2(m); ivec2 k = ivec2(floor(p)); vec2 best = vec2(9.); float id = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 c = k + ivec2(i, j); c.x = (c.x % m.x + m.x) % m.x; c.y = (c.y % m.y + m.y) % m.y; uint h = hash(c, 4096, s); vec2 q = vec2(k + ivec2(i, j)) + .5 + .9 * (vec2(float(h & 0xffffu), float(h >> 16)) / 65535. - .5) - p; float d = length(q);
    if (d < best.x) { best = vec2(d, best.x); id = fract(float(h % 9973u) * .61803); } else if (d < best.y) best.y = d; }
  return vec3(best, id); }
`;
/** First the heights (what() gives four numbers), then what follows from them (from()), so that slopes cost nothing extra. */
function tile(renderer, size, what, from) {
  const heights = new WebGLRenderTarget(size, size, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, depthBuffer: false });
  const target = new WebGLRenderTarget(size, size, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: true, depthBuffer: false }); target.texture.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy());
  const redraw = () => { const was = renderer.getRenderTarget(), scene = new Scene(); for (const [into, code] of [[heights, `${noise} ${what} void main() { gl_FragColor = what(vUv2); }`], [target, `uniform sampler2D uHeights; vec4 at(float x, float y) { return texture(uHeights, vUv2 + vec2(x, y) / ${size}.); } ${from} void main() { gl_FragColor = clamp(from(), 0., 1.); }`]]) {
    const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uHeights: { value: heights.texture } }, vertexShader: flat, fragmentShader: `varying vec2 vUv2; ${code}` })); quad.frustumCulled = false;
    scene.add(quad); renderer.setRenderTarget(into); renderer.render(scene, screen); scene.remove(quad); quad.geometry.dispose(); quad.material.dispose();
  }
  renderer.setRenderTarget(was); heights.dispose(); };
  redraw(); return { target, redraw };
}

/** 3.2 m of ground. rg: lean of the surface, b: how high (0..1), a: how light the stone is. */
export const gravelTile = (renderer) => tile(renderer, 1024, `
  vec4 what(vec2 p) {
    float h = .010 * soft(p, 5, 1u) + .006 * soft(p, 13, 2u) + .0022 * soft(p, 61, 3u) + .0012 * soft(p, 190, 4u), tone = .42 + .10 * soft(p, 150, 5u) + .06 * soft(p, 320, 9u); vec2 w = p + .006 * vec2(soft(p, 40, 6u), soft(p, 40, 7u));
    float wash = smoothstep(-.35, .45, soft(p, 4, 8u)); // stones lie together
    for (int i = 0; i < 4; i++) {
      int n = i == 0 ? 17 : i == 1 ? 37 : i == 2 ? 79 : 151; float size = 3.2 / float(n), many = i == 0 ? .16 : i == 1 ? .30 : i == 2 ? .52 : .60; vec3 c = cells(w, ivec2(n), uint(20 + i)); if (c.z > many * mix(.35, 1.25, wash)) continue;
      float q = fract(c.z * 7.3), r = .30 + .22 * q, d = 1. - c.x * c.x / (r * r); if (d <= 0.) continue; float top = size * (.30 * sqrt(d) * (.6 + .5 * q) - .10) + .004;
      if (top > h) { h = top; tone = mix(.22, .95, fract(c.z * 31.7) * fract(c.z * 17.1 + .3)) + .05 * soft(p, 240, 11u); }
    }
    return vec4(h * 20., tone, 0., 1.); }`, `
  vec4 from() { vec4 o = at(0., 0.); vec2 s = vec2(at(-1., 0.).r - at(1., 0.).r, at(0., -1.).r - at(0., 1.).r) / 20. / (2. * 3.2 / 1024.); vec3 n = normalize(vec3(s.x, 1., s.y)); return vec4(n.x * .5 + .5, n.z * .5 + .5, .35 + o.r * .8, o.g); }`);

/** What a rough surface does to the light of the sky, 1/2: nothing. r: a cliff in beds (across: along the cliff, up: up), g: rubble, b: cushions of moss, a: large soft patches. */
export const roughTile = (renderer) => tile(renderer, 1024, `
  /** Beds of lava with upright joints: how far each block stands out, darker in the cracks. n: beds in the tile, m: blocks along one. */
  float beds(vec2 p, int n, int m, uint s) {
    float y = p.y * float(n) + .55 * line(p.y, n / 2, s) + .30 * soft(p, m, s + 1u) + .10 * soft(p, m * 5, s + 2u), k = floor(y), f = y - k; int row = (int(k) % n + n) % n;
    float x = p.x * float(m) + 7.31 * float(row) + .10 * soft(p, m * 4, s + 3u), c = floor(x), near = 9., out1 = 0.;
    for (int i = -1; i <= 1; i++) { int q = (int(c) + i); int wrap = ((q - int(floor(7.31 * float(row)))) % m + m) % m; uint h = hash(ivec2(wrap, row), 4096, s + 4u); float at = c + float(i) + .5 + .8 * (float(h & 0xffffu) / 65535. - .5), d = abs(x - at); if (d < near) { near = d; out1 = float(h >> 16) / 65535.; } }
    float joint = 9.; for (int i = -1; i <= 1; i++) { int q = (int(c) + i); int wrap = ((q - int(floor(7.31 * float(row)))) % m + m) % m; uint h = hash(ivec2(wrap, row), 4096, s + 4u); float at = c + float(i) + .5 + .8 * (float(h & 0xffffu) / 65535. - .5), o = abs(x - at); if (o > near + 1e-4) joint = min(joint, (o - near) * .5); }
    float bed = float(hash(ivec2(3, row), 4096, s + 5u) & 255u) / 255., over = smoothstep(0., .22, f) * (1. - .35 * smoothstep(.55, 1., f)); // each bed: undercut below, worn back above
    return (bed * .8 + out1 * .7) * over - .30 * (1. - smoothstep(0., .07, joint)) * (.4 + .6 * out1);
  }
  vec4 what(vec2 p) {
    float a = beds(p, 8, 5, 50u) + .42 * beds(p + .37, 22, 12, 60u) + .16 * beds(p + .11, 58, 31, 70u) + .20 * soft(p, 38, 10u) + .12 * soft(p, 97, 11u) + .30 * soft(p * vec2(1., 1.), 6, 12u);
    float b = .5 * soft(p, 7, 21u); for (int i = 0; i < 3; i++) { int n = i == 0 ? 13 : i == 1 ? 31 : 71; vec3 c = cells(p + .01 * vec2(soft(p, 30, 22u), soft(p, 30, 23u)), ivec2(n), uint(24 + i)); if (c.z < (i == 0 ? .3 : .62)) b = max(b, (i == 0 ? .9 : i == 1 ? .62 : .42) * (1. - c.x * c.x * 3.2) * (.5 + c.z) + .1); } b += .15 * soft(p, 110, 27u);
    vec2 w = p + .030 * vec2(soft(p, 11, 31u), soft(p, 11, 32u)) + .008 * vec2(soft(p, 60, 38u), soft(p, 60, 39u)); vec3 e = cells(w, ivec2(23), 33u), f = cells(w, ivec2(61), 34u), g = cells(w, ivec2(131), 35u);
    float m = .34 * (1. - e.x * e.x * 1.3) * (.4 + e.z) + .34 * (1. - f.x * f.x * 1.5) * (.3 + f.z) + .22 * (1. - g.x * g.x * 1.6) + .55 * soft(p, 8, 36u) + .40 * soft(p, 19, 40u) + .20 * soft(p, 170, 37u);
    return vec4(a, b, m, .5 + .5 * (soft(p, 3, 41u) + .5 * soft(p, 7, 42u))); }`, `
  vec4 from() { vec4 o = at(0., 0.), l = at(-1.5, 0.), r = at(1.5, 0.), d = at(0., -1.5), u = at(0., 1.5), wide = (at(-9., 0.) + at(9., 0.) + at(0., -9.) + at(0., 9.) + at(-24., 0.) + at(24., 0.) + at(0., -24.) + at(0., 24.)) * .125;
    // tops of ledges look at the sky, undersides do not; the light comes a little from the right; what lies deep is dark
    return vec4(.5 + .30 * (d.r - u.r) + .10 * (l.r - r.r) + .20 * (o.r - wide.r), .5 + .35 * (l.g - r.g) + .22 * (u.g - d.g) + .40 * (o.g - wide.g), .5 + .38 * (l.b - r.b) + .24 * (u.b - d.b) + .50 * (o.b - wide.b), o.a); }`);
