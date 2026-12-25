// Twelve small worlds behind openings. Each is painted in layers: a plane further behind the
// opening slides further when the viewer moves, so at(0) is the opening and at(2.4) the sky.
// Colours are written as #rrggbb and turned into vec3 when the shader is put together.

const colours = (glsl) => glsl.replace(/#([0-9a-f]{6})\b/gi, (_, hex) => `vec3(${[0, 2, 4].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(',')})`);

const head = `#version 300 es
precision highp float;
precision highp sampler2D;
`;

// The white everything floats in, and fades into.
const air = `
float ramp(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); } // either way round
vec3 air(vec2 uv) {
  float light = ramp(1.25, .0, length((uv - vec2(.36, .66)) * vec2(1., .9)));
  return mix(#e4e7ea, #fafaf9, light);
}
float speck(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

export const vertex = `${head}
in vec2 corner;
uniform vec4 right, up, centre;
uniform vec2 size;
uniform float margin;
out vec2 P;
void main() {
  P = corner * (size + margin);
  gl_Position = centre + right * P.x + up * P.y;
}`;

export const backdrop = {
  vertex: `${head}
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`,
  fragment: colours(`${head}
uniform vec2 canvas;
out vec4 color;
${air}
void main() {
  color = vec4(air(gl_FragCoord.xy / canvas) + (speck(gl_FragCoord.xy) - .5) / 160., 1.);
}`),
};

const common = `${head}
in vec2 P;              // where on the opening; the unit is the side of a square of the same area
out vec4 color;
uniform sampler2D noise;
uniform vec2 size;      // half the opening
uniform vec3 eye;       // the viewer, seen from the opening
uniform vec2 shift;     // how far the view slides per unit of depth
uniform float spread;   // how much more of it one sees per unit of depth
uniform float soft;     // out of focus
uniform float t, wake, seed;
uniform float fog;      // 0 here, 1 gone into the white
uniform vec2 canvas;
uniform vec4 quiet;     // a calm place for the type while a world fills the screen: centre, half size
uniform vec4 hush;      // and the tone it calms down to
uniform vec4 spill;     // the light that falls out into the white: colour, strength
uniform float halo;     // and how far it reaches

float W;                // how wide an edge is: a pixel, or more when out of focus
${air}
float sat(float x) { return clamp(x, 0., 1.); }
float hash(float n) { n = fract(n * .1031 + .117); n *= n + 33.33; n *= n + n; return fract(n); }
vec4 N(vec2 q) { return texture(noise, q); }
float cut(float x) { return ramp(-W, W, x); }
float ragged(float x) { float w = max(W, .75 * fwidth(x)); return ramp(-w, w, x); }
vec2 at(float depth) { return P * (1. + depth * spread) + shift * depth; }

// The ragged top of a wood of firs, 0 to 1.
float fir_(float x, float k) {
  float i = floor(x), f = abs(fract(x) - .5) * 2.;
  float spire = 1. - pow(f, .62) + .07 * sin(f * 34.) * (1. - f) * f;
  return (.30 + .70 * hash(i * 1.7 + k * 57.)) * spire;
}
float firs(float x, float k) {
  float tree = max(fir_(x, k), fir_(x * 1.37 + .41, k + 3.) * .86);
  return mix(tree, .36, ramp(.2, .8, fwidth(x)));
}
`;

const finish = `
void main() {
  vec2 pixel = fwidth(P);
  W = .7 * max(pixel.x, pixel.y) + soft;
  vec2 inside = size - abs(P);
  vec2 cover = vec2(cut(inside.x), cut(inside.y));
  float a = cover.x * cover.y;
  vec2 uv = gl_FragCoord.xy / canvas;
  float off = length(max(-inside, 0.)) / halo;
  float glow = spill.a * (1. - fog) * exp(-off * off * 3.2) * ramp(1., .6, off);
  if (a < .003) { color = vec4(spill.rgb * glow, glow); return; }

  vec3 c = paint();
  c = mix(#0e1118, #fffcf6, clamp(c, 0., 1.));
  c *= 1. + (N(P * 9. + seed).a - .5) * .018; // paper

  // An opening has a thickness: its white sides show when one looks in at an angle.
  vec2 slope = (P - eye.xy) / eye.z;
  vec2 past = abs(P + slope * .032) - size;
  float side = max(cut(past.x), cut(past.y));
  vec3 jamb = past.x > past.y ? mix(#ffffff, #cfd4d9, step(0., slope.x)) : mix(#ffffff, #b9c0c7, step(0., slope.y));
  c = mix(c, mix(jamb, c, .22), side);

  // Under the type a world calms down: a wide soft shadow in its own colours, or light where the type is black.
  if (hush.a > 0.) {
    vec2 q = max(abs(uv - quiet.xy) - quiet.zw * .7, 0.) * vec2(canvas.x / canvas.y, uv.y > quiet.y ? 1.5 : .8);
    float near = hush.a * exp(-dot(q, q) * 5.5);
    c = hush.r + hush.g + hush.b < 1.5 ? c * mix(vec3(1.), .08 + .8 * hush.rgb, near) : mix(c, hush.rgb, near);
  }

  // Mist lies between here and there, not quite evenly.
  float veil = sat(fog + fog * (1. - fog) * 1.6 * (N(uv * vec2(.5, .35) + vec2(seed * .3, t * .003)).r - .5 + (.5 - uv.y) * .3));
  c = mix(c, air(uv), veil);
  c += (speck(gl_FragCoord.xy + fract(t) * 61.) - .5) / 110.;
  color = vec4(mix(spill.rgb * glow, clamp(c, 0., 1.), a), mix(glow, 1., a));
}`;

// ---------------------------------------------------------------------------------------------

const sun = `
vec3 paint() {
  vec2 s = at(2.2);
  float low = -size.y, flow = t * .005;
  float n = N(vec2(s.x * .14 + flow, s.y * .42 + seed)).r - .5;
  float y = s.y + n * .13;
  vec3 c = mix(#f6dcc8, #e2b9aa, ramp(-.12, .24, y));
  c = mix(c, #a69fae, ramp(.14, .80, y));
  vec2 q = s - vec2(.015 + (seed - .5) * .12, .16);
  float r = length(q);
  c = mix(c, #ff9d72, (.55 + .25 * wake) * exp(-r * r * 13.));
  vec3 disc = mix(#dd2a18, #f4583a, sat(.5 - q.y * 2.4));
  float veil = ramp(.09, -.20, q.y + n * .30);
  c = mix(c, mix(disc, c, veil * (.82 - .45 * wake)), cut(.172 - r));
  for (int i = 0; i < 5; i++) {
    float f = float(i) / 4., d = mix(1.9, .3, f);
    vec2 g = at(d);
    float x = g.x * mix(.46, .24, f) + seed * 3.1 + f * 1.7;
    float top = mix(-.035, low * .92, f) + (N(vec2(x, f * .61 + .1)).r - .5) * mix(.17, .40, f);
    float below = top - g.y, sink = below;
    if (i > 1) below += firs(g.x * mix(70., 15., f), f) * mix(.016, .120, f * f);
    float mist = ramp(-.02, mix(.16, .34, f), sink + (N(vec2(g.x * .4 + flow * (2. + f * 3.), g.y * .9 + f)).g - .5) * .30);
    vec3 ridge = mix(mix(#d9b0a5, #8d7683, sat(f * 2.)), #23263a, sat(f * 1.9 - .9));
    ridge = mix(ridge, mix(#f3d6c4, #b99aa0, f), mist * mix(.9, .55, f));
    c = mix(c, ridge, ragged(below));
  }
  return c;
}`;

const sea = `
vec3 dusk(float y) {
  vec3 c = mix(#fbd2a4, #e58f78, ramp(0., .11, y));
  c = mix(c, #82708f, ramp(.05, .30, y));
  return mix(c, #22315a, ramp(.20, .78, y));
}
vec3 paint() {
  vec2 s = at(2.4);
  float horizon = mix(-.06, .04, seed), y = s.y - horizon;
  vec3 c;
  if (y > 0.) {
    c = dusk(y);
    float n = N(vec2(s.x * .13 + seed + t * .0015, s.y * .85)).r + (N(vec2(s.x * .35 + seed, s.y * 2.6)).a - .5) * .35;
    float cloud = ramp(.50, .74, n) * ramp(.0, .10, y);
    c = mix(c, mix(#f0a184, #39406b, ramp(.02, .30, y)), cloud * .8);
  } else {
    float down = -y, far = .035 / (down + .035);
    vec2 g = at(mix(.3, 2.4, far));
    float z = .16 / (down + .012);
    vec2 w = vec2(g.x * z, z);
    float swell = N(w * vec2(.80, 1.10) + vec2(.010, .030) * t).a * .9 + N(w * vec2(1.9, 2.6) + vec2(-.018, .041) * t).a * .7 + N(w * vec2(.30, .36) + vec2(.004, .012) * t).a * .5 - 1.05;
    swell *= 1. + wake * .7;
    float lift = down * .85 + .07 + swell * .42;
    c = mix(#101a33, dusk(max(lift, 0.)), mix(.45, .92, far));
    float path = exp(-g.x * g.x * mix(22., 5., far));
    c += #ffb184 * path * ramp(.10, .55, swell + far * .20) * .75;
    c = mix(c, #f3b592, far * far * far * .6);
  }
  return mix(c, #f9c39b, .5 * exp(-abs(y) * 70.));
}`;

const snow = `
float fir(vec2 q, float h, float k) {
  float y = q.y / h, saw = fract(y * 6.5 + k * 3.);
  float w = h * .20 * (1. - y) * (1. - .42 * saw) + h * .012;
  return cut(w - abs(q.x)) * cut(q.y + h * .03) * step(y, 1.);
}
vec3 paint() {
  vec2 s = at(2.2);
  float n = N(vec2(s.x * .25 + t * .003, s.y * .5 + seed)).r - .5;
  vec3 c = mix(#eceeec, #a9bccb, ramp(-.08, .62, s.y + n * .30));
  vec2 q = s - vec2(-.17, .24);
  c = mix(c, #ffffff, .5 * exp(-dot(q, q) * 24.));
  c = mix(c, #ffffff, .9 * cut(.047 - length(q)));
  vec2 g = at(1.7);
  float top = .015 + (N(vec2(g.x * .3 + seed, .3)).r - .5) * .16 + firs(g.x * 46., 1.) * .020;
  c = mix(c, mix(#b3c3cf, #e4e9ea, ramp(0., .14, top - g.y)), cut(top - g.y));

  g = at(1.);
  float hill = -.095 - g.x * .06 + (N(vec2(g.x * .16 + seed, .7)).r - .5) * .10;
  float fold = N(vec2(g.x * .22 + g.y * .25, g.y * 1.1 + seed)).r;
  vec3 field = mix(#fbfaf6, #c3d3e2, ramp(.38, .80, fold + sat(-g.y) * .38));
  float cell = .082, id = floor(g.x / cell), trees = 0., shade = 0.;
  float below = hill - g.y;
  vec2 thrown = vec2(g.x - below * 1.15, below * 1.35);
  float id2 = floor(thrown.x / cell);
  for (float i = -1.; i <= 1.; i++) {
    float k = id + i, r = hash(k * 3.3 + seed * 90.);
    float there = step(-.06, k * cell) + step(abs(k * cell + .20), .041);
    float sway = (.004 + wake * .010) * sin(t * 1.3 + k * 1.9);
    vec2 root = vec2((k + .5 + (r - .5) * .5) * cell, hill);
    vec2 p = g - root;
    float h = mix(.11, .215, hash(k * 7.7 + seed * 31.));
    trees = max(trees, there * fir(vec2(p.x - sway * sat(p.y / h), p.y), h, r));
    k = id2 + i; r = hash(k * 3.3 + seed * 90.);
    there = step(-.06, k * cell) + step(abs(k * cell + .20), .041);
    h = mix(.11, .215, hash(k * 7.7 + seed * 31.));
    float w = h * .16 * (1. - thrown.y / h);
    shade = max(shade, there * ramp(-.012 - W, .012 + W, w - abs(thrown.x - (k + .5 + (r - .5) * .5) * cell)) * step(thrown.y, h));
  }
  field = mix(field, #8fabc8, shade * .55 * step(0., below));
  c = mix(c, field, cut(below));
  vec3 bark = mix(#8fa3ae, #1d2e36, sat(.35 + (g.y - hill) * 11.));
  c = mix(c, bark, trees);
  for (float i = 0.; i < 3.; i++) {
    vec2 f = at(.7 - i * .32) * (9. - i * 2.6) + vec2(t * (.10 + .05 * i) + sin(t * .3 + i) * .4, t * (.34 + .1 * i));
    vec2 k = floor(f); f = fract(f) - .5;
    float r = hash(k.x * 13.1 + k.y * 71.7 + i * 5.);
    float flake = ramp(.07 + W * 5., .0, length(f - (vec2(r, fract(r * 57.)) - .5) * .7));
    c = mix(c, #ffffff, flake * step(.55 - wake * .3, r) * .8 / (1. + W * 60.));
  }
  return c;
}`;

const rain = `
// One drop after another in every cell of the water: its wave, and its splash.
vec2 ring(vec2 s, float cell, float k) {
  float far = 1. / (size.y * 1.25 - s.y + .12);               // the water runs away towards the top
  vec2 g = vec2(s.x * far, far * 1.05) / cell + k * vec2(3.71, 9.13) + seed * 17., id = floor(g);
  float h = hash(id.x * 17.3 + id.y * 131.7 + k * 7. + seed * 53.);
  float beat = t * .17 + h * 7., phase = fract(beat), n = floor(beat);
  vec2 c = id + .5 + (vec2(hash(h * 91. + n * 3.1), hash(h * 47. + n * 7.7)) - .5) * .30;
  // back to where one sees it, so that every ring lies flat
  float there = (c.y - k * 9.13 - seed * 17.) * cell / 1.05;
  vec2 p = vec2((c.x - k * 3.71 - seed * 17.) * cell / there, size.y * 1.25 + .12 - 1. / there);
  vec2 q = (s - p) * vec2(there, there * there * 1.05) / cell;
  float r = length(q), pixel = W * 1.5 * there / cell;
  float broad = .020 + .030 * phase, band = max(broad, pixel * 1.2);
  float x = (r - phase * .33) / band, on = step(.25, h);
  float fade = (1. - phase) * (1. - phase) * broad / band * on;
  return vec2(sin(x * 2.2) * exp(-x * x * .26) * fade, ramp(.03 + pixel, 0., r) * ramp(.10, .0, phase) * on);
}
vec3 paint() {
  vec2 s = at(.7);
  float up = sat(s.y / (size.y * 2.2) + .5);
  vec2 w = ring(s, .95, 1.) + ring(s, .62, 2.) * .8 + ring(s, .41, 3.) * .6;
  vec2 m = at(2.4);
  float ripple = N(vec2(s.x * 1.4, s.y * 5. + t * .02)).a - .5;
  float cloud = N(vec2(m.x * .30 + w.x * .04 + ripple * .02 + seed, m.y * .16 + w.x * .05)).r;
  vec3 c = mix(#080c11, #35454e, ramp(.10, 1., up + w.x * .10));
  c = mix(c, #c2ccca, ramp(.40, .86, cloud + (up - .5) * .22) * ramp(.12, 1.05, up) * .85);
  c += #c6d6da * (w.x * .42 + w.y * .7);
  return max(c, #06090d);
}`;

const poppies = `
vec3 paint() {
  vec2 s = at(2.2);
  float low = -size.y, horizon = .10 + (seed - .5) * .06;
  float n = N(vec2(s.x * .2 + t * .002 + seed, s.y * .7)).r - .5;
  vec3 c = mix(#f7ecd7, #a9c3cc, ramp(horizon - .04, .80, s.y + n * .34));
  float top = horizon + .012 + (N(vec2(s.x * .35 + seed, .2)).r - .5) * .07 + (N(vec2(s.x * 2.2, .6)).a - .5) * .014;
  c = mix(c, mix(#93a596, #c3c8ab, ramp(0., .05, top - s.y)), cut(top - s.y));

  vec2 g = at(mix(1.7, .4, sat((horizon - s.y) * 2.2)));
  float down = sat((horizon - g.y) / (horizon - low));
  vec3 field = mix(#c9c79a, #7d9058, ramp(0., .28, down));
  field = mix(field, #2f4a33, ramp(.2, 1., down));
  float gust = N(vec2(g.x * .35 - t * .035, down * .5 + seed)).r;
  float blade = N(vec2(g.x * 2.6 / (.22 + down) + gust * .5, down * 1.1)).a;
  field *= .78 + .34 * blade + .20 * gust;
  field = mix(field, #cf4a30, .55 * ramp(.50, .80, N(vec2(g.x * .5 + seed, down * 1.4)).r + (blade - .5) * .5) * ramp(.02, .10, down) * ramp(.55, .12, down));
  c = mix(c, field, cut(horizon - g.y));

  for (int i = 0; i < 8; i++) {
    float f = float(i) / 7., big = mix(.0085, .092, f * f), row = mix(horizon - .022, low * .80, pow(f, 1.25));
    vec2 p = at(mix(1.6, .15, f));
    float wind = (N(vec2(p.x * .5 - t * .05, f * .7 + seed)).g - .5) * (1.1 + wake * 1.6);
    float cell = big * mix(2.2, 3.4, f), x = p.x / cell + float(i) * 3.7 + seed * 11., id = floor(x);
    float r = hash(id * 7.3 + float(i) * 31.7), r2 = hash(id * 3.1 + float(i) * 11.9), r3 = hash(id * 5.9 + float(i) * 3.3);
    if (r < .30) continue;
    vec2 q = vec2((fract(x) - .5 - (r2 - .5) * .42) * cell, p.y - row - (r3 - .35) * big * 3.4) / big;
    float bend = wind * 1.4;
    if (f > .3) {
      float stalk = cut((.045 - abs(q.x + bend * q.y * .16 * abs(q.y + .2))) * big) * step(q.y, 0.) * ramp(-5.5, -1., q.y);
      c = mix(c, mix(#4d6b43, #1f3527, f), stalk * .9);
    }
    q.x += bend * .12; q.x += q.y * bend * .35;
    float k = .80 + .30 * r2, tilt = (r - .65) * .5;
    q.y += q.x * tilt;
    float back = length((q - vec2(.02, .12)) * vec2(1., 1.55) / k) + .03 * sin(q.x * 13. + r * 6.);
    vec2 a = (q - vec2(-.21, -.05)) * vec2(1.22, 1.30) / k, b = (q - vec2(.20, -.09)) * vec2(1.16, 1.34) / k;
    float da = length(a) + .03 * sin(a.y * 11. + r * 6.), db = length(b) + .03 * sin(b.y * 10. + r3 * 6.);
    float front = min(da, db), petal = max(cut((.50 - back) * big), cut((.44 - front) * big));
    float light = sat(.40 + q.y * 1.0 + (db < da ? -.10 : .06));
    vec3 red = mix(#a81a12, #f2492a, ramp(.0, .85, light));
    red = mix(red, #ff8f63, ramp(.34, .44, front) * light * .55);
    vec3 inner = mix(#8d140f, #d8331f, sat(q.y * 2.2));
    inner = mix(inner, #21101a, ramp(.17, .06, length((q - vec2(.0, .10)) * vec2(1., 1.7))) * ramp(.25, .6, f));
    red = mix(inner, red, cut((.44 - front) * big));
    red = mix(red, #d9694c, (1. - f) * .35);
    c = mix(c, red, petal);
  }
  return c;
}`;

const clouds = `
vec3 paint() {
  vec2 s = at(2.4);
  float low = -size.y;
  vec3 c = mix(#fbe6cd, #a9cadb, ramp(-.04, .26, s.y));
  c = mix(c, #3f73a8, ramp(.10, .95, s.y));
  float wisp = N(vec2(s.x * .16 + t * .002, s.y * 1.3 + seed)).r;
  c = mix(c, #ffffff, ramp(.55, .95, wisp) * .35);
  for (int i = 0; i < 7; i++) {
    float f = float(i) / 6.;
    vec2 g = at(mix(2.2, .2, f));
    float x = g.x * mix(.62, .22, f) + seed * 5. + f * 2.31 + t * .0022 * (1. + f * 3.) * (1. + wake * .1);
    float puff = N(vec2(x, f * .37 + .05)).b * .62 + N(vec2(x * 3.1, f * .7 + t * .002)).b * .26 + N(vec2(g.x * 1.3, g.y * 1.3 + f)).b * .12;
    float top = mix(.03, low * .84, pow(f, .85)) + (puff - .42) * mix(.10, .50, f);
    float below = top - g.y, w = W + mix(.004, .018, f);
    float relief = N(vec2(g.x * mix(1.5, .55, f) + f, g.y * mix(2.2, .8, f) + f * .3)).b;
    float light = exp(-max(below, 0.) * mix(20., 5.5, f)) * .75 + (relief - .5) * .75 + .16;
    vec3 body = mix(#8197bb, #dfe3ea, sat(light * 1.5));
    body = mix(body, #fff6e8, sat(light * 1.7 - .62));
    body = mix(body, #f5dfcb, (1. - f) * (1. - f) * .7);
    c = mix(c, body, ramp(-w, w, below));
  }
  return c;
}`;

const dunes = `
vec3 paint() {
  vec2 s = at(2.4);
  float low = -size.y;
  vec3 c = mix(#f3dfc4, #8fb0b8, ramp(-.02, .78, s.y + (N(vec2(s.x * .2, s.y * .5 + seed)).r - .5) * .16));
  for (int i = 0; i < 3; i++) {
    float f = float(i) / 2.;
    vec2 g = at(mix(2.1, 1.4, f));
    float n = N(vec2(g.x * .22 + seed * 2. + f * .37, .13 + f * .3)).r;
    float top = .055 - f * .075 + (n - .5) * .17, lit = N(vec2(g.x * .22 + seed * 2. + f * .37 + .035, .13 + f * .3)).r - n;
    vec3 sand = mix(#b98a7c, #eac19b, ramp(-.09, .07, -lit));
    c = mix(c, mix(sand, #f0d6ba, .62 - f * .3), cut(top - g.y));
  }
  // the great dune: one crest from the summit down to the viewer, light on its left, shadow on its right
  vec2 g = at(.9);
  vec2 peak = vec2(.10 + (seed - .5) * .2, .125);
  vec2 q = g - peak;
  float slope_ = q.x < 0. ? -q.x * .36 - q.x * q.x * .10 : q.x * .30 + sqrt(q.x * q.x + .0009) * .24 - .0072;
  float top = peak.y - slope_ + (N(vec2(g.x * .5, .4)).r - .5) * .018;
  float fall = max(peak.y - g.y, 0.);
  float crest = peak.x + sin(fall * 5.2) * .13 * ramp(0., .25, fall) - fall * .34;
  float side = g.x - crest, dark = ramp(-W * 1.2, W * 1.2, side);
  float grainy = sin((g.y * 150. + g.x * 34.) / (1. + fall * 2.2) + N(g * vec2(.7, 1.2)).r * 16.);
  float fine = ramp(.55, .12, fwidth(g.y * 150.)) / (1. + soft * 400.);
  vec3 light = mix(#f7cf9d, #dd9560, ramp(0., .60, fall + side * .35));
  light *= 1. + grainy * .035 * fine * ramp(.0, .2, fall);
  light = mix(light, #ffe6bd, exp(-abs(side) * 46.) * .6);
  vec3 shade = mix(#8a5550, #4c3145, ramp(0., .55, fall - side * .10));
  shade = mix(shade, #b07a66, exp(-side * 26.) * .25);
  c = mix(c, mix(light, shade, dark), cut(top - g.y));
  // sand blowing off the crest
  float blow = N(vec2(g.x * .5 - t * .05, g.y * 2.4 + g.x * .3)).r;
  c = mix(c, #fbe3c0, ramp(.45, .85, blow) * exp(-abs(g.y - top - .012) * 60.) * ramp(-.02, .2, q.x) * ramp(.6, .1, q.x) * (.25 + .6 * wake));
  // in front, already in shadow
  g = at(.3);
  top = low * .62 + (N(vec2(g.x * .22 + seed + .4, .8)).r - .5) * .20 - g.x * .10;
  float below = top - g.y;
  c = mix(c, mix(#6f4149, #2f2236, ramp(0., .30, below)) + #ffb070 * .16 * exp(-below * 40.), cut(below));
  return c;
}`;

const night = `
float stars(vec2 p, float cell, float k, float size_) {
  vec2 q = p / cell, id = floor(q); q = fract(q) - .5;
  float r = hash(id.x * 7.1 + id.y * 157.3 + k * 31.), r2 = hash(r * 391. + k), r3 = hash(r * 173. + 5.);
  float d = length(q - (vec2(r2, r3) - .5) * .8) * cell, w = max(size_ * (.5 + r3), W * 1.05);
  float twinkle = .75 + .25 * sin(t * (.7 + r2 * 1.6) + r * 40.);
  return exp(-d * d / (w * w)) * pow(r, 7.) * twinkle * min(1., size_ * size_ * 2.2 / (w * w));
}
vec3 paint() {
  vec2 s = at(2.6);
  float low = -size.y;
  float y = s.y - low * .5;
  vec3 c = mix(#5f8c97, #1d3a5c, ramp(-.05, .34, y));
  c = mix(c, #0a1230, ramp(.15, .95, y));
  float a = .62 + (seed - .5) * .5;
  vec2 m = mat2(cos(a), sin(a), -sin(a), cos(a)) * (s - vec2(.02, .10));
  float cloud = N(m * vec2(.5, .8) + seed).r, dust = N(m * vec2(.8, 1.7) + .3).g;
  float river = exp(-m.y * m.y * 26.) * (.35 + .9 * cloud);
  river *= 1. - .75 * ramp(.45, .78, dust) * exp(-m.y * m.y * 90.);
  c += (#7f93c4 * .55 + #d9b7a0 * .22 * exp(-m.y * m.y * 60.)) * river * ramp(-.02, .4, y);
  float light = stars(s, .045, 1., .0030) * .9 + stars(s + .3, .11, 2., .0048) * 1.3 + stars(m, .026, 3., .0021) * river * 1.5;
  c += #fff3e0 * light * ramp(-.02, .25, y) * 1.5;
  vec2 g = at(1.5);
  float top = low * .48 + (N(vec2(g.x * .26 + seed, .45)).r - .5) * .22;
  c = mix(c, mix(#27455a, #3f6572, ramp(0., .12, top - g.y)), cut(top - g.y));
  g = at(.6);
  top = low * .66 + (N(vec2(g.x * .2 + seed + .3, .9)).r - .5) * .24 + firs(g.x * 30., 2.) * .026;
  c = mix(c, #0a1220, ragged(top - g.y));
  return c;
}`;

const aurora = `
vec3 paint() {
  vec2 s = at(2.4);
  float low = -size.y, shore = low * .46;
  float under = shore - s.y;
  float wave = under > 0. ? (N(vec2(s.x * .7, under * 6. + t * .02)).a - .5) * .05 : 0.;
  vec2 p = vec2(s.x + wave, under > 0. ? shore + under * 1.25 : s.y);
  vec3 c = mix(#1d4a58, #0c1b36, ramp(shore, .62, p.y));
  for (float i = 0.; i < 3.; i++) {
    float x = p.x + (N(vec2(p.x * .28 + i * .31 + seed, t * .0045 + i * .2)).r - .5) * .55;
    float foot = .10 + i * .13 + shore * .35 + (N(vec2(p.x * .24 + i * .43 + seed, t * .0035 + i * .3)).g - .5) * .55;
    float v = p.y - foot;
    float ray = N(vec2(x * 1.25 + i * .2, v * .05 + t * .006)).a * .6 + N(vec2(x * .5 + i, t * .004)).r * .6;
    float glow = ramp(-.035 - W, .03 + W, v) * exp(-max(v, 0.) * mix(4.4, 3.0, i * .5)) * ramp(.22, .85, ray);
    vec3 tint = mix(#a6f2c4, #3e9c9c, sat(v * 3.4));
    tint = mix(tint, #6b5a9c, sat(v * 2.2 - .55));
    c += tint * glow * (.85 - i * .22) * (1. + wake * .25);
  }
  if (under > 0.) c = mix(c * .72, #0a1626, sat(under * 1.1));
  vec2 g = at(1.6);
  float peak = N(vec2(g.x * .33 + seed, .62)).b * .7 + N(vec2(g.x * .9 + seed, .2)).b * .3;
  float line = .05 + peak * .19 - .02, h = abs(g.y - shore);
  vec2 f = vec2(g.x * .42 + seed + h * .5, h * .55);
  float face = N(f).r - N(f + vec2(.045, -.030)).r;                 // light from the upper left
  vec3 rock = mix(#14263c, #7ba6b2, ramp(-.16, .26, face + (h - .10) * .9) * .85);
  rock = g.y < shore ? mix(rock * .62, #0a1626, .35) : rock;
  c = mix(c, rock, cut(line * (g.y < shore ? .9 : 1.) - h));
  c = mix(c, #5f949b, .45 * exp(-abs(s.y - shore) * 130.));
  return c;
}`;

const grass = `
vec3 paint() {
  vec2 s = at(2.2);
  float low = -size.y;
  float n = N(vec2(s.x * .2 + t * .003 + seed, s.y * .6)).r - .5;
  vec3 c = mix(#f8f4da, #a8cfda, ramp(-.05, .78, s.y + n * .22));
  c = mix(c, #ffffff, ramp(.10, .34, n) * .8 * ramp(-.02, .25, s.y));
  float hill = .02 + (N(vec2(s.x * .25 + seed, .35)).r - .5) * .12;
  c = mix(c, mix(#9db98e, #d5d9a4, ramp(0., .08, hill - s.y)), cut(hill - s.y));
  for (int i = 0; i < 9; i++) {
    float f = float(i) / 8.;
    vec2 g = at(mix(1.7, .05, f));
    float root = mix(-.06, low * 1.18, f), tall = mix(.05, .52, f), cell = mix(.0075, .046, f);
    float y = (g.y - root) / tall;
    float gust = N(vec2(g.x * .32 - t * .045, f * .45 + seed)).r - .5 + .35 * (N(vec2(g.x * .9 - t * .09, f)).g - .5);
    float lean = (.30 + gust * (1.1 + wake * 1.3)) * tall * .55;
    float yy = max(y, 0.);
    float cover_ = 0.; float tip = 0.;
    for (float k = 0.; k < 2.; k++) {
      float x = (g.x - lean * yy * yy) / cell + k * .5 + f * 13. + k * 7.3, id = floor(x), r = hash(id * 1.31 + f * 91. + k * 17.);
      float h = .55 + .45 * r, bow = (hash(id * 2.7 + k) - .5) * .9 * yy * yy;
      float w = .30 * (1. - yy / h);
      float blade = ramp(-W / cell, W / cell, w - abs(fract(x) - .5 - bow * .5)) * step(yy, h);
      cover_ = max(cover_, blade);
      tip = max(tip, blade * r);
    }
    float mass = ramp(.34, -.05, y);
    vec3 green = mix(#1f4630, #7ea23f, ramp(-.1, .75, y));
    green = mix(green, #e3dc7c, sat(y * 1.25 - .35 + gust * .7) * .85);
    green = mix(green, #cfd6a0, (1. - f) * .55);
    green *= .86 + .28 * tip;
    c = mix(c, green, max(cover_, mass));
  }
  return c;
}`;

const arches = `
float arch(vec2 q, float w, float spring) { return max(abs(q.x) - w, q.y > spring ? length(vec2(q.x, q.y - spring)) - w : -1.); }
vec3 paint() {
  float low = -size.y, floor_ = low * .52, k = clamp(size.y / .42, .85, 1.7), pitch = .36 * k, w = .118 * k, spring = floor_ + .30 * k;
  vec2 s = at(2.6), a = at(.55), b = at(.95);
  float off = (seed - .5) * pitch;
  // beyond: a calm sea under the moon
  float horizon = floor_ + .10;
  vec3 c = mix(#b7cbd2, #4d7394, ramp(horizon, horizon + .26, s.y));
  c = mix(c, #1b3158, ramp(horizon + .12, horizon + .75, s.y));
  vec2 m = s - vec2(pitch * .5 - off, floor_ + .33 * k);
  c += #cfdde0 * .35 * exp(-dot(m, m) * 30.);
  c = mix(c, #fffbea, cut(.040 - length(m)));
  if (s.y < horizon) {
    float d = horizon - s.y;
    c = mix(#86a6b4, #2a4a68, sat(d * 9.));
    float glit = N(vec2(s.x * 1.1, d * 9. + t * .02)).a + N(vec2(s.x * 2.1, d * 14. - t * .03)).a - 1.;
    c += #f3f3e2 * ramp(-.05, .35, glit) * exp(-m.x * m.x * max(12., 90. - 300. * d)) * .7;
  }
  // the arcade: front edge, thickness, back edge
  vec2 fa = vec2(mod(a.x + off, pitch) - pitch * .5, a.y), fb = vec2(mod(b.x + off, pitch) - pitch * .5, b.y);
  fb.x = fa.x + (b.x - a.x);
  float front = arch(fa, w, spring), back = arch(fb, w, spring);
  vec3 wall = mix(#33486a, #22304f, ramp(floor_, floor_ + .8, a.y));
  wall *= .90 + .22 * N(a * vec2(.9, .9) + seed).r;
  wall = mix(wall, #48638a, .35 * exp(-max(front, 0.) * 26.));
  float cornice = spring + w + .11 * k;
  wall = mix(wall, #5f7ba0, cut(.006 - abs(a.y - cornice)) * .8);
  wall *= 1. - .30 * ramp(.03, 0., cornice - a.y) * step(a.y, cornice);
  vec3 reveal = mix(#7f9cb8, #dfe7e4, ramp(-.04, .10, fa.x * sign(.0001 + b.x - a.x) + .04));
  float roof = cornice + .16 * k;
  vec3 stone = mix(wall, mix(reveal, #5b7698, ramp(spring, spring + w, a.y) * .7), cut(-front));
  float open_ = cut(-front) * cut(-back);
  float over = cut(a.y - roof);
  c = mix(stone, mix(c, mix(#1d3259, #141f42, ramp(0., .5, a.y - roof)), over), max(open_, over));
  // the floor, and the moonlight that falls through
  if (a.y < floor_ + W * 2.) {
    vec2 g = at(.45);
    float d = max(floor_ - g.y, 0.);
    vec3 ground = mix(#2a3c5e, #17213a, sat(d * 2.6));
    float x = (g.x - d * .55) / (1. + d * 1.4);
    vec2 q = vec2(mod(x + off, pitch) - pitch * .5, d * .85 + floor_);
    float patch_ = ramp(.004 + d * .035 + W, -.004 - d * .035 - W, arch(q, w * .94, spring - .03));
    ground = mix(ground, mix(#dfe9e6, #8fb0c6, sat(d * 2.4)), patch_ * .88);
    ground *= .94 + .12 * N(vec2(g.x * 1.4, d * 5.)).a;
    c = mix(c, ground, cut(floor_ - a.y));
  }
  return c;
}`;

const wood = `
vec3 paint() {
  vec2 s = at(2.4);
  float low = -size.y;
  float n = N(vec2(s.x * .3 + t * .005, s.y * .4 + seed)).r - .5;
  vec3 mist = mix(#a8bcb6, #eef0e2, ramp(.95, 0., length(s - vec2(-.12, .22)) + n * .35));
  vec3 c = mist;
  for (int i = 0; i < 7; i++) {
    float f = float(i) / 6.;
    vec2 g = at(mix(2.1, .1, f));
    float cell = mix(.068, .50, f * f * .6 + f * .4), x = g.x / cell + float(i) * 3.3 + seed * 7., id = floor(x);
    float r = hash(id * 3.7 + float(i) * 13.), r2 = hash(id * 9.1 + float(i) * 5.), r3 = hash(id * 1.9 + float(i) * 23.);
    float ground = mix(-.13, low * .93, f) + (N(vec2(g.x * .4 + f, f * .4 + seed)).r - .5) * .12;
    float foot = sat(1. - (g.y - ground) * mix(16., 5., f));
    float hw = cell * mix(.055, .115, r3) * (1. + foot * foot * .55) * (1. - .16 * g.y);
    float dx = (fract(x) - .5 - (r - .5) * .55) * cell + (r2 - .5) * .10 * g.y + (N(vec2(g.y * .5, id * .17 + f)).r - .5) * hw * .7;
    float trunk = cut(hw - abs(dx)) * step(.16, r2);
    float shade = ramp(-hw, hw * .6, dx);
    vec3 bark = mix(mix(#7f948c, #131f20, f), mix(#5d746e, #0a1214, f), shade);
    bark += #f3e7bd * .34 * f * ramp(-hw * .55, -hw, dx);
    bark *= .86 + .28 * N(vec2(dx / hw * .10 + r, g.y * .55)).a;
    c = mix(c, mix(bark, mist, .70 * (1. - f) * (1. - f) + .05), trunk);
    float fern = N(vec2(g.x * mix(2.4, .8, f), .3 + f)).a * mix(.02, .10, f);
    vec3 moss = mix(mix(#aebfa9, #22362a, f), mist, .45 * (1. - f));
    moss *= .85 + .3 * N(g * vec2(1.3, 2.) + f).r;
    c = mix(c, moss, cut(ground + fern - g.y));
    float drift = N(vec2(g.x * .25 + t * .008 * (1. + f), g.y * .7 + f * .4)).g;
    c = mix(c, mist, ramp(.42, .85, drift - (g.y - ground) * .55) * (.60 - .42 * f));
  }
  float beam = N(vec2((s.x + s.y * .55) * .8 + t * .001, .5)).r;
  c += #fff2cf * .22 * ramp(.48, .85, beam) * ramp(-.5, .5, s.y) * (1. + wake * .5);
  return c;
}`;

/**
 * From the darkest to the lightest.
 *   wakes   how much faster time runs in it under the pointer
 *   glow    the light that falls out of its window, and `warmth`, how much of it
 *   ink     the type one can read inside
 *   calm    what it fades to beneath the type, and `hush`, how far
 */
export const worlds = [
  { name: 'night', paint: night, wakes: 3, glow: '6f93d8', warmth: 0.5, ink: 'white', calm: '0a1224', hush: 0.4 },
  { name: 'aurora', paint: aurora, wakes: 6, glow: '62b8b4', warmth: 0.4, ink: 'white', calm: '0b1a2c', hush: 0.5 },
  { name: 'arches', paint: arches, wakes: 2.2, glow: '7fa2dc', warmth: 0.5, ink: 'white', calm: '17223c', hush: 0.72 },
  { name: 'rain', paint: rain, wakes: 1.6, glow: '8fa3ae', warmth: 0.25, ink: 'white', calm: '0b1116', hush: 0.25 },
  { name: 'sea', paint: sea, wakes: 2, glow: 'e79a90', warmth: 0.8, ink: 'white', calm: '141f3a', hush: 0.6 },
  { name: 'wood', paint: wood, wakes: 9, glow: 'a9c0b4', warmth: 0.35, ink: 'white', calm: '1d2b2b', hush: 0.7 },
  { name: 'sun', paint: sun, wakes: 16, glow: 'f29a7c', warmth: 1.0, ink: 'white', calm: '3b3049', hush: 0.72 },
  { name: 'dunes', paint: dunes, wakes: 5, glow: 'e8b184', warmth: 0.8, ink: 'white', calm: '4a2b40', hush: 0.78 },
  { name: 'poppies', paint: poppies, wakes: 2.2, glow: 'e0cf9a', warmth: 0.7, ink: 'white', calm: '25402f', hush: 0.7 },
  { name: 'grass', paint: grass, wakes: 2.2, glow: 'bcd486', warmth: 0.6, ink: 'white', calm: '23462c', hush: 0.75 },
  { name: 'clouds', paint: clouds, wakes: 16, glow: '8fb9de', warmth: 0.8, ink: 'black', calm: 'f3ede6', hush: 0.6 },
  { name: 'snow', paint: snow, wakes: 2.6, glow: 'a9c2da', warmth: 0.5, ink: 'black', calm: 'f6f7f6', hush: 0.5 },
];

export const fragment = (world) => colours(common + world.paint + finish);
