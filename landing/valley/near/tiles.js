// What one sees of rock, moss, gravel and broken faces from close by: four seamless tiles, drawn once by the graphics card at the start.
// r, g: how the surface leans (0.5: level), b: height, a: how light it is (0.5: as the maps say).
import { ClampToEdgeWrapping, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, UnsignedByteType, WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';

export const TILE = { rock: 0, moss: 1, gravel: 2, face: 3 }, METRES = [1.3, .9, 1.1, 7];

const code = /* glsl */`precision highp float; precision highp int;
uniform int uWhat; uniform float uSize; out vec4 o;
uint hsh(ivec2 p, uint s) { uint h = s * 0x9E3779B1u + uint(p.x) * 0x85EBCA6Bu + uint(p.y) * 0xC2B2AE35u; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; return h ^ (h >> 15); }
ivec2 wrap(ivec2 p, ivec2 n) { return ((p % n) + n) % n; }
float lean(ivec2 k, ivec2 n, uint s, vec2 d) { float a = float(hsh(wrap(k, n), s) & 63u) * .0981747704; return cos(a) * d.x + sin(a) * d.y; }
/** Soft noise, n cells to the tile. p: 0..1 */
float gn(vec2 p, ivec2 n, uint s) {
  p *= vec2(n); vec2 f = floor(p), a = p - f; ivec2 k = ivec2(f); vec2 u = a * a * a * (a * (a * 6. - 15.) + 10.);
  return 1.5 * mix(mix(lean(k, n, s, a), lean(k + ivec2(1, 0), n, s, a - vec2(1., 0.)), u.x), mix(lean(k + ivec2(0, 1), n, s, a - vec2(0., 1.)), lean(k + ivec2(1, 1), n, s, a - vec2(1., 1.)), u.x), u.y);
}
float gn(vec2 p, int n, uint s) { return gn(p, ivec2(n), s); }
/** Distance to the nearest and the second nearest point, its number, and where it is. */
struct Cell { float f1, f2; uint id; vec2 to; };
Cell cells(vec2 p, ivec2 n, uint s) {
  p *= vec2(n); ivec2 k = ivec2(floor(p)); Cell c = Cell(9., 9., 0u, vec2(0.));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 q = k + ivec2(i, j); uint h = hsh(wrap(q, n), s); vec2 d = vec2(q) + .5 + .9 * (vec2(float(h & 0xffffu), float(h >> 16)) / 65535. - .5) - p; float l = dot(d, d); if (l < c.f1) { c.f2 = c.f1; c.f1 = l; c.id = h; c.to = d; } else if (l < c.f2) c.f2 = l; }
  c.f1 = sqrt(c.f1); c.f2 = sqrt(c.f2); return c;
}
float byte(uint id, int at) { return float((id >> at) & 255u) / 255.; }
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
vec2 bend(vec2 p, int n, float k, uint s) { return p + k * vec2(gn(p, n, s), gn(p, n, s + 1u)); }
/** Faces of broken stone: the highest of many tilted planes, one for every point nearby. y: height in cells, edge: 0 where two faces meet. */
struct Face { float y, edge; uint id; };
Face broken(vec2 p, ivec2 n, uint s, float tilt) {
  p *= vec2(n); ivec2 k = ivec2(floor(p)); Face f = Face(-9., 0., 0u); float b = -9.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { ivec2 q = k + ivec2(i, j); uint h = hsh(wrap(q, n), s), g = hsh(wrap(q, n), s + 77u); vec2 d = p - vec2(q) - .5 - .9 * (vec2(float(h & 0xffffu), float(h >> 16)) / 65535. - .5); float y = .45 * (byte(g, 16) - .5) + 2. * tilt * dot(vec2(byte(g, 0), byte(g, 8)) - .5, d) - .55 * dot(d, d); if (y > f.y) { b = f.y; f.y = y; f.id = g; } else b = max(b, y); }
  f.edge = f.y - b; return f;
}
/** Round cushions that have grown together. x: height in cells, y: which cushion, softly */
vec2 soft(vec2 p, int n, uint s) {
  p *= float(n); ivec2 k = ivec2(floor(p)); float sum = 0., own = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 q = k + ivec2(i, j); uint h = hsh(wrap(q, ivec2(n)), s); vec2 d = p - vec2(q) - .5 - .9 * (vec2(float(h & 0xffffu), float(h >> 16)) / 65535. - .5); float w = exp(-5.5 * dot(d, d)) * (.45 + 1.1 * byte(h, 5)); sum += w; own += w * byte(h, 13); }
  return vec2(log(sum + .006) / 5.5, own / max(sum, 1e-5));
}

/** Height in metres, and how light the place is (0: as it is). */
vec2 rock(vec2 p) { // basalt: hewn and weathered faces, grain, holes left by gas, a few cracks
  float big = gn(bend(p, 6, .03, 11u), 4, 1u) * .6 + gn(p, 9, 2u) * .4, mid = gn(p, 21, 3u), hewn = ss(-.35, .25, gn(p, 3, 9u));
  Face a = broken(bend(p, 17, .014, 5u), ivec2(7, 8), 6u, .5), b = broken(bend(p, 41, .005, 7u), ivec2(24, 22), 8u, .55); float grain = gn(p, 61, 4u) * .6 + gn(p, 127, 5u) * .5, dust = gn(p, 262, 10u);
  float h = .011 * big + .0040 * mid - .074 * a.y * mix(.55, 1., hewn) + .021 * b.y * mix(.25, 1., hewn) + .0017 * grain + .0005 * dust, where = ss(-.15, .35, gn(p, 6, 8u)), dark = 0.;
  for (int i = 0; i < 2; i++) { ivec2 n = i == 0 ? ivec2(54) : ivec2(96); Cell c = cells(bend(p, 31, .004, 9u), n, 12u + uint(i)); float r = .12 + .32 * byte(c.id, 3) * byte(c.id, 11), k = ss(r, r * .45, c.f1) * where * step(.35, byte(c.id, 19)); h -= (i == 0 ? .0046 : .0025) * k; dark = max(dark, k); }
  float crack = ss(.022, .0, a.edge) * ss(.05, .35, gn(p, 4, 17u)), worn = ss(.09, .0, a.edge) * (1. - crack); h -= .0060 * crack;
  return vec2(h, .34 * grain + .22 * dust + .24 * big + .22 * mid + .34 * (byte(a.id, 24) - .5) + .30 * (byte(b.id, 24) - .5) * hewn + .16 * worn - .60 * dark - .80 * crack);
}
vec2 moss(vec2 p) { // woolly cushions, grown together
  vec2 a = soft(bend(p, 11, .016, 21u), 6, 22u), b = soft(bend(p, 31, .007, 23u), 19, 24u), d = soft(p, 47, 28u); Cell c = cells(bend(p, 60, .002, 29u), ivec2(103), 25u); float star = max(0., 1. - c.f1 * 1.35) * (.45 + .55 * byte(c.id, 7)), wool = gn(p, 71, 26u), fine = gn(p, 190, 30u);
  return vec2(.055 * a.x + .0145 * b.x + .0062 * d.x + .0034 * star + .0016 * wool + .0007 * fine, .62 * (star - .34) + .30 * wool + .34 * fine + .75 * (b.x + .16) + 1.05 * (d.x + .16) + .45 * (a.x + .16) + .30 * (a.y - .5) + .26 * (b.y - .5) + .24 * gn(p, 13, 27u));
}
vec2 gravel(vec2 p) { // stones the size of a fist down to a pea, and sand between them
  float h = .0015 * gn(p, 90, 31u), light = -.50 + .22 * gn(p, 120, 32u) + .16 * gn(p, 240, 42u);
  for (int i = 3; i >= 0; i--) { ivec2 n = i == 0 ? ivec2(11) : i == 1 ? ivec2(20) : i == 2 ? ivec2(39) : ivec2(74); float size = 1.1 / float(n.x); Cell c = cells(bend(p, n.x * 2, .10 / float(n.x), 33u + uint(i)), n, 37u + uint(i)); float r = byte(c.id, 4), there = step(i == 0 ? .66 : i == 1 ? .42 : .22, byte(c.id, 21));
    float e = ss(.02, .30, c.f2 - c.f1) * ss(.62, .40, c.f1); vec2 t = vec2(byte(c.id, 2), byte(c.id, 12)) - .5; float top = size * (.10 + .34 * r + .26 * (1. - c.f1 * c.f1 * 1.8) + .5 * dot(t, c.to)), own = byte(c.id, 13); float k = e * there; if (k > .01 && top * k > h) { h = mix(h, top + .0006 * gn(p, 150, 43u), k); light = mix(light, (own - .46) * .72 + .55 * ss(.90, .99, own) + .20 * gn(p, 110, 41u) + .16 * gn(p, 236, 44u), k); } }
  return vec2(h, light);
}
vec2 face(vec2 p) { // a broken cliff, 7 m: standing blocks, a few beds, splinters. p.y is up
  float w = gn(p, ivec2(3, 4), 52u), bed = p.y * 3. + .42 * w + .10 * gn(p, ivec2(13, 6), 53u), kb = floor(bed), fb = bed - kb; uint hb = hsh(wrap(ivec2(0, int(kb)), ivec2(1, 3)), 54u);
  Face a = broken(bend(p, 5, .030, 51u) + vec2(byte(hb, 11), 0.), ivec2(8, 5), 56u, .75), b = broken(bend(p, 19, .010, 57u), ivec2(21, 14), 58u, .8), c = broken(bend(p, 61, .003, 59u), ivec2(58, 43), 60u, .8);
  float open = ss(-.05, .3, gn(p, ivec2(6, 3), 55u)), gap = ss(.045, .0, min(fb, 1. - fb)) * open, line = p.x * 6. + .55 * gn(p, ivec2(5, 4), 65u) + .12 * gn(p, ivec2(17, 19), 66u), split = ss(.035, .0, abs(fract(line) - .5)) * ss(.0, .3, gn(p, ivec2(7, 5), 61u)), chip = ss(.035, .0, b.edge) * ss(.05, .4, gn(p, 9, 67u));
  float h = (byte(hb, 3) - .5) * .26 - .34 * a.y + .135 * b.y - .040 * c.y - .10 * gap - .11 * split - .02 * chip + .006 * gn(p, 90, 62u) + .003 * gn(p, 210, 68u);
  return vec2(h, -.75 * split - .55 * gap - .40 * chip + .26 * (byte(a.id, 24) - .5) + .34 * (byte(b.id, 24) - .5) + .26 * (byte(c.id, 24) - .5) + .26 * gn(p, 40, 63u) + .20 * gn(p, 150, 69u) + .24 * gn(p, ivec2(4, 9), 64u) + .26 * gn(p, ivec2(27, 3), 70u));
}
uniform sampler2D uFirst; uniform int uPass;
float high(ivec2 q) { int n = int(uSize); vec3 c = floor(texelFetch(uFirst, ((q % n) + n) % n, 0).rgb * 255. + .5); return (c.r * 256. + c.g) / 65535.; }
void main() {
  float tall = uWhat == 0 ? 15. : uWhat == 1 ? 16. : uWhat == 2 ? 13. : 1.15, metres = uWhat == 0 ? ${METRES[0]} : uWhat == 1 ? ${METRES[1]} : uWhat == 2 ? ${METRES[2]} : ${METRES[3].toFixed(1)};
  if (uPass == 0) { vec2 p = gl_FragCoord.xy / uSize, c = uWhat == 0 ? rock(p) : uWhat == 1 ? moss(p) : uWhat == 2 ? gravel(p) : face(p); float h = floor(clamp((uWhat == 2 ? 0. : uWhat == 1 ? .75 : .5) + c.x * tall, 0., 1.) * 65535. + .5), a = floor(h / 256.); o = vec4(a / 255., (h - a * 256.) / 255., clamp(.5 + .5 * c.y, 0., 1.), 1.); return; }
  ivec2 q = ivec2(gl_FragCoord.xy); float k = uSize / (2. * metres * tall); vec3 n = normalize(vec3((high(q - ivec2(1, 0)) - high(q + ivec2(1, 0))) * k, (high(q - ivec2(0, 1)) - high(q + ivec2(0, 1))) * k, 1.));
  o = vec4(n.xy * .5 + .5, high(q), texelFetch(uFirst, q, 0).b);
}`;

export function createTiles(renderer, sharp = 4, size = 512) {
  const target = new WebGLArrayRenderTarget(size, size, 4, { depthBuffer: false, format: RGBAFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: Math.min(sharp, renderer.capabilities.getMaxAnisotropy()) }); target.texture.wrapR = ClampToEdgeWrapping;
  const first = new WebGLRenderTarget(size, size, { depthBuffer: false, format: RGBAFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter });
  const material = new RawShaderMaterial({ glslVersion: GLSL3, uniforms: { uWhat: { value: 0 }, uSize: { value: size }, uPass: { value: 0 }, uFirst: { value: null } }, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: code, depthTest: false, depthWrite: false }), u = material.uniforms;
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new Mesh(new PlaneGeometry(2, 2), material); quad.frustumCulled = false; scene.add(quad);
  function draw() {
    const was = renderer.getRenderTarget(); for (let k = 0; k < 4; k++) { u.uWhat.value = k; u.uFirst.value = null; u.uPass.value = 0; renderer.setRenderTarget(first); renderer.render(scene, camera); u.uFirst.value = first.texture; u.uPass.value = 1; renderer.setRenderTarget(target, k); renderer.render(scene, camera); }
    renderer.setRenderTarget(null); const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(target.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture(); renderer.setRenderTarget(was);
  }
  return { texture: target.texture, draw, ready: renderer.compileAsync(scene, camera).then(draw), dispose() { first.dispose(); target.dispose(); material.dispose(); quad.geometry.dispose(); } };
}
