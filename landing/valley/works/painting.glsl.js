// The painting of the first picture. The land was painted once, offline, in two layers with their distance; everything that
// lives is added here, per pixel: a small step of the eye between the layers, moving water, banks of mist, the fire, rain, and the scan.
// uGone lets the ring of a scan take it away: behind the ring stands the real land.

import { ramp } from '../look.js';

export const vertex = `in vec3 position; void main() { gl_Position = vec4(position, 1.); }`;

export const fragment = `precision highp float;
precision highp sampler2D;

uniform vec2 uSize;
uniform vec4 uView;    // turn, tilt (radians), half width and half height of the picture at distance 1
uniform vec2 uEye;     // metres the eye has moved: right, up
uniform vec2 uScan;    // seconds since each of the last two scans went out
uniform vec4 uQuiet[2]; // where words stand: left, bottom, right, top in pixels
uniform vec3 uHand;    // the pointer in pixels, and how lively it is
uniform float uTime, uDrift, uGust, uFire, uCalm, uDark, uWords, uNamed;
uniform float uGone;   // seconds since the scan went out that takes the painting away; below 0: it stays
uniform sampler2D uBack, uFront, uBackFar, uFrontFar, uNoise;
out vec4 colour;
${ramp}

const float DEG = .017453293, EYE = 134.5;
const vec4 BACK = vec4(-44., 44., -34., 21.), FRONT = vec4(-44., 44., -34., 5.); // degrees painted: left, right, bottom, top
const vec2 MAN = vec2(-2.75, 45.);      // metres: right, ahead
const vec2 FIRE = vec2(5.07, -5.745);   // degrees
const float FIRE_AWAY = 1335.;

vec2 onto(vec2 a, vec4 box) { return vec2((a.x - box.x) / (box.y - box.x), (box.w - a.y) / (box.w - box.z)); }

/** Distance over ground, one more value, and whether an edge runs through here. Filtered by hand because it is packed into bytes. */
vec3 far(sampler2D map, vec2 uv, float near, float span) {
  ivec2 size = textureSize(map, 0); vec2 p = uv * vec2(size) - .5; ivec2 i = ivec2(floor(p)); vec2 f = p - floor(p);
  ivec2 lim = size - 1;
  vec3 a = texelFetch(map, clamp(i, ivec2(0), lim), 0).rgb, b = texelFetch(map, clamp(i + ivec2(1, 0), ivec2(0), lim), 0).rgb;
  vec3 c = texelFetch(map, clamp(i + ivec2(0, 1), ivec2(0), lim), 0).rgb, d = texelFetch(map, clamp(i + 1, ivec2(0), lim), 0).rgb;
  vec4 l = (vec4(a.r, b.r, c.r, d.r) * 128. + vec4(a.g, b.g, c.g, d.g)) * 255. * span / 16383.;
  vec2 lo = min(l.xy, l.zw), hi = max(l.xy, l.zw); float r = near * exp(mix(mix(l.x, l.y, f.x), mix(l.z, l.w, f.x), f.y));
  float seam = smoothstep(1.5, 3.2, (max(hi.x, hi.y) - min(lo.x, lo.y)) / (.011 + r * 1.5e-5));
  return vec3(r, mix(mix(a.b, b.b, f.x), mix(c.b, d.b, f.x), f.y) * 255. / 248., seam);
}

vec4 noise(vec2 p) { return texture(uNoise, p); }

// ---------------------------------------------------------------- the scan

/** When the ring gets there, in seconds: a stride on the ledge, then a leap over the plain. */
float arrival(float d) { return .9 * (1. - exp(-d / 30.)) + 1.25 * log(1. + d / 1400.); }

float line(float x, float w) { return (1. - smoothstep(.15, 1.05, abs(fract(x - .5) - .5) / max(w, 1e-6))) * smoothstep(.42, .16, w); }

/** Lines of equal height; their spacing grows with distance so that the eye always gets the same density. */
float contours(float h, float w, float r) {
  float s = log2(r / 90.), k = floor(s), f = s - k, a = exp2(k);
  return max(max(line(h / a, w / a) * (1. - f) * .55, line(h / (a * 2.), w / (a * 2.)) * .62), line(h / (a * 8.), w / (a * 8.)));
}

/** How much light the scans leave on this piece of ground: x the lines, y the ring itself. */
vec2 scan(float h, float w, float r, float d, float even, float seam) {
  vec2 px = gl_FragCoord.xy, sum = vec2(0.), to = (px - uHand.xy) / uSize.y;
  float hand = uHand.z * exp(-dot(to, to) / .0125), at = arrival(d), aw = max(fwidth(at), 1e-5);
  seam = max(seam, smoothstep(1.2, 2.6, fwidth(log(r)) / (.011 + r * 1.5e-5)));
  if (max(uScan.x, uScan.y) < 0. && hand < .004) return sum;
  float drawn = contours(h, w, r) * (1. - seam); sum.x = drawn * hand;
  if (uCalm > .5) sum.x = max(sum.x, drawn * uScan.x * .75);
  else for (int i = 0; i < 2; i++) {
    float since = (i == 0 ? uScan.x : uScan.y) - at; if ((i == 0 ? uScan.x : uScan.y) < 0. || since < -aw * 2.) continue;
    float after = step(0., since), whole = (1. - smoothstep(.03, .07, aw)) * (1. - seam); // no light on the seams between near and far
    float ring = (1. - smoothstep(.4, 1.3, abs(since) / aw)) * whole, echo = after * line(since / .075, aw / .075) * exp(-max(since, 0.) * 7.) * even;
    float stay = smoothstep(0., .10, since) * exp(-max(since, 0.) * .75) * (1. - smoothstep(1.9, 3.3, since));
    sum = max(sum, vec2(drawn * stay, max(ring, echo * .55) + after * exp(-max(since, 0.) * 16.) * .085 * whole));
  }
  for (int i = 0; i < 2; i++) { vec2 o = max(uQuiet[i].xy - px, px - uQuiet[i].zw); sum *= mix(1., smoothstep(-.005, .055, max(o.x, o.y) / uSize.y), i == 0 ? uNamed : 1.); }
  return sum;
}

vec3 mark(vec3 c, vec2 s) { // light on dark ground, graphite on snow and water, and there the ring is weaker
  float bright = smoothstep(.30, .46, dot(c, vec3(.3, .6, .1)));
  return mix(c, mix(vec3(.86, .95, 1.), vec3(.05, .07, .085), bright), clamp(s.x * .85 + s.y * (1. - .6 * bright), 0., 1.));
}

// ---------------------------------------------------------------- air

vec3 sky(vec2 a) {
  float up = max(a.y + 1., 0.);
  vec3 c = mix(vec3(.82, .862, .89), vec3(.47, .525, .57), 1. - exp(-up * up / 420.));
  // the under side of the clouds, a flat ceiling seen at an angle
  float t = 1. / tan(max(up + 3., 3.) * DEG); vec2 p = vec2(tan(a.x * DEG) * t, t) * .055 + vec2(uDrift * .00012, uDrift * .00005);
  float n = noise(p * vec2(1., .8)).r * .6 + noise(p * 2.7 + .3).g * .4;
  c *= 1. + (n - .5) * .46 * smoothstep(1., 12., up);
  c += vec3(.10, .095, .08) * exp(-dot(a - vec2(33., 13.), a - vec2(33., 13.)) / 500.);
  return c;
}

/** Banks of mist: sheets standing between the ridges, each only in front of what is farther away. */
vec4 mist(vec2 a, float r) {
  const int N = 6;
  const float D[N] = float[N](760., 2050., 2900., 4200., 5700., 8300.);
  const float H[N] = float[N](95., 85., 190., 330., 520., 850.);
  const float K[N] = float[N](.42, .50, .55, .74, .82, .86);
  float tanEl = tan(a.y * DEG); vec4 sum = vec4(0., 0., 0., 1.);
  for (int i = 0; i < N; i++) {
    float y = EYE + D[i] * tanEl, behind = smoothstep(.72, i < 3 ? 1.75 : 1.2, r / D[i]);
    if (behind <= 0. || y > H[i] * 1.6 || y < -60.) continue;
    float x = D[i] * a.x * DEG, k = float(i), L = 900. + D[i] * .42;
    float n = noise(vec2((x - uDrift * (.9 + .1 * k)) / L + k * .37, y / (L * .42) + k * .21 + uTime * .0016)).r * .62
            + noise(vec2((x - uDrift * 1.5) / (L * .36) + k * .13, y / (L * .19) - uTime * .003)).g * .38;
    float v = n + .80 * (1. - max(y, 0.) / H[i]) - .42, m = K[i] * smoothstep(.12, .92, v) * behind * mix(.45, 1., smoothstep(-20., 45., y));
    if (i == 0) m *= smoothstep(-9., -15., a.x);
    vec3 c = mix(vec3(.66, .715, .755), vec3(.80, .84, .87), smoothstep(.25, .75, n) * .7 + .3 * k / 5.);
    sum.rgb += sum.a * m * c; sum.a *= 1. - m;
  }
  return sum;
}

// ---------------------------------------------------------------- fire, seen from far away

vec3 fire(vec3 c, vec2 a, float r, float water) {
  vec2 q = a - FIRE; if (abs(q.x) > 9. || q.y > 9. || q.y < -7.) return c;
  float t = uTime, breath = .88 + .12 * sin(t * 5.1 + 1.7 * sin(t * 1.9)) * (1. - .7 * uCalm), power = uFire * breath;
  // smoke: one thread, paler than the ground, darker than the mist
  float y = q.y - .14;
  if (y > 0. && y < 5.6) {
    float curl = noise(vec2(y * .13 - t * .019, .31)).r - .5, fine = noise(vec2(y * .40 - t * .050, .62)).g - .5;
    float x = .13 * pow(y, 1.5) + uGust * .22 * pow(y, 1.6) + curl * 1.15 * y / (1. + .22 * y) + fine * .30 * min(y, 1.6);
    float w = .036 + .046 * pow(y, 1.12), d = (q.x - x) / w;
    float puff = noise(vec2(q.x * .30 + .1, y * .20 - t * .034)).g * .7 + noise(vec2(q.x * .8, y * .62 - t * .09)).r * .5;
    float dens = exp(-d * d) * smoothstep(0., .22, y) * (1. - smoothstep(2.2, 5.6, y)) * (.55 + .85 * puff) * (.70 + .22 * uFire);
    c = mix(c, mix(vec3(.24, .235, .23), vec3(.36, .385, .405), smoothstep(.2, 2.6, y)), clamp(dens, 0., .82));
  }
  // light on the wet sand, and its long reflection in the water
  c += vec3(1., .34, .07) * (.42 * power * exp(-q.x * q.x / .30 - (q.y + .03) * (q.y + .03) / .0032) + .10 * power * exp(-q.x * q.x / 1.6 - q.y * q.y / .05)) * step(q.y, .06);
  if (q.y < 0.) {
    float dn = -q.y, j = (noise(vec2(dn * 1.9 + t * .05, a.x * .05 - t * .03)).b - .5) * (.10 + .36 * dn), wd = .055 + .085 * dn;
    float rip = .45 + .9 * noise(vec2(a.x * .23, dn * 3.4 + t * .11)).a;
    c = mix(c, vec3(2.3, .74, .14), clamp(water * power * 1.15 * rip * exp(-(q.x + j) * (q.x + j) / (wd * wd)) * exp(-dn / .62) * smoothstep(0., .10, dn), 0., .9));
  }
  // the flame
  float hf = .60 * (.72 + .28 * uFire) * (.55 + .45 * power), v = q.y / hf;
  if (v > -.2 && v < 1.5) {
    float bend = (noise(vec2(v * .10 - t * .16, .7)).a - .5) * .20 * max(v, 0.) + uGust * .05 * v, w = .150 * (.8 + .2 * uFire) * sqrt(max(v + .10, 0.)) * pow(max(1. - v, 0.), .75) * 1.7;
    float f = smoothstep(w + .018, w * .25, abs(q.x - bend)) * smoothstep(-.10, .02, v) * step(v, 1.);
    c = mix(c, mix(vec3(2.6, .72, .10), vec3(5., 3.1, 1.5), smoothstep(.35, .95, f * (1.15 - .75 * v))), clamp(f * 1.6, 0., 1.));
  }
  float rr = length(q * vec2(1., 1.1) - vec2(0., .18));
  c += vec3(1., .40, .11) * power * (.80 * exp(-rr * rr / .085) + .34 * exp(-rr / .50) + .070 * exp(-rr / 1.9));
  return c;
}

// ---------------------------------------------------------------- rain

float rain(vec2 p, float size, float speed) {
  p.x += p.y * (.10 + .25 * uGust); vec2 g = p * vec2(size, size * .15); float col = floor(g.x), h = fract(sin(col * 91.7 + size) * 4375.5);
  g.y += uTime * speed * (.8 + .4 * h) + h * 31.; float s = fract(sin(col * 17.3 + floor(g.y) * 57.1) * 9631.7);
  float x = abs(fract(g.x) - .25 - .5 * s), w = fwidth(g.x), y = fract(g.y);
  return (1. - smoothstep(w * .3, w * 1.1, x)) * smoothstep(.0, .4, y) * (1. - smoothstep(.4, .5 + .4 * s, y)) * step(.80, s);
}

/** Soft shoulder for the white air, and a toe that lets the rock go black. */
vec3 film(vec3 c) { c = max(c, 0.); c *= (c + .010) / (c + .024); return c * (1.10 + c * .11) / (1. + c * .26); }

void main() {
  vec2 p = gl_FragCoord.xy / uSize * 2. - 1.;
  vec3 d = vec3(p.x * uView.z, p.y * uView.w, 1.);
  float ct = cos(uView.y), st = sin(uView.y); d.yz = vec2(d.y * ct + d.z * st, d.z * ct - d.y * st);
  vec2 a = vec2(atan(d.x, d.z) + uView.x, atan(d.y, length(d.xz))) / DEG;

  // painted at 40 points per degree: how many of them fall into one pixel (a little sharper than exact)
  float lod = max(log2(max(max(length(dFdx(a)), length(dFdy(a))) * 40., 1e-3)) - .3, 0.);

  // the ledge: find the painted point that the moved eye now sees here
  vec4 front = vec4(0.); vec2 s = a; float r = a.y < -.5 ? clamp(9. / tan(-a.y * DEG), 11., 47.) : 47., cx = cos(a.x * DEG), sx = sin(a.x * DEG);
  vec3 g;
  for (int i = 0; i < 3; i++) {
    s = vec2(a.x + uEye.x * cx / r / DEG, atan(tan(a.y * DEG) * (1. - uEye.x * sx / r) + uEye.y / r) / DEG);
    g = far(uFrontFar, onto(s, FRONT), 9., 2.2); r = g.x;
  }
  float man = step(.1, g.y), loose = max(g.y - .15, 0.) / .85;
  vec2 t = s; t.x += loose * (.050 * uGust + .022 * sin(uTime * 2.3 + s.y * 9.)) * (1. - uCalm);
  vec2 fuv = onto(t, FRONT); front = textureLod(uFront, fuv, lod); front.a *= smoothstep(0., .002, fuv.y);
  float fr = s.y * DEG, fh = EYE + r * tan(fr), fd = length(vec2(r * sin(s.x * DEG), r * cos(s.x * DEG)) - MAN), fw = fwidth(fh);
  vec2 fs = scan(fh, fw, r, fd, 0., g.z) * (1. - man);

  vec3 c = vec3(0.);
  vec2 bs = a; vec3 b = far(uBackFar, onto(a, BACK), 60., 5.6);
  if (abs(uEye.y) > .5) for (int i = 0; i < 2; i++) { bs = a + vec2(uEye.x, uEye.y) / max(b.x, 200.) / DEG; b = far(uBackFar, onto(bs, BACK), 60., 5.6); }
  a = bs; float tanEl = tan(a.y * DEG), bh = EYE + b.x * tanEl;
  vec2 ground = b.x * vec2(sin(a.x * DEG), cos(a.x * DEG)); float bd = length(ground - MAN), slope = smoothstep(1., 5., bh);
  float cut = bh + .42 * smoothstep(300., 1500., b.x) * b.x; // planes that lean towards us: level ones would be seen edge-on and look straight
  if (max(max(uScan.x, uScan.y), uHand.z) > .003) { // lines fade before a ridge ends instead of breaking up along it
    vec2 t = 1.5 / vec2(textureSize(uBackFar, 0)), q = onto(a, BACK);
    b.z = max(b.z, max(far(uBackFar, q + vec2(0., t.y), 60., 5.6).z, max(far(uBackFar, q - vec2(0., t.y), 60., 5.6).z, max(far(uBackFar, q + vec2(t.x, 0.), 60., 5.6).z, far(uBackFar, q - vec2(t.x, 0.), 60., 5.6).z))));
  }
  vec2 bscan = scan(cut, fwidth(cut), b.x, bd, 1. - slope, b.z); bscan.x *= slope;
  if (front.a < .996) {
    float water = b.y;
    if (water > .9) { // small waves shake the mirrored picture up and down, but not at the banks
      vec2 q = ground / vec2(90., 260.); float n = noise(q + vec2(uTime * .010, uTime * .016)).g - .5, m = noise(q * .31 - uTime * .004).r;
      bs.y += smoothstep(.95, 1., water) * n * (.06 + .30 * m * m) * smoothstep(3000., 600., b.x) * (1. - .6 * uCalm);
    }
    vec4 land = textureLod(uBack, onto(bs, BACK), lod);
    vec3 over = sky(a);
    c = land.rgb;
    if (water > .02) c *= 1. + water * (noise(ground / vec2(260., 640.) + uTime * .0035).r - .5) * .42;
    c = mark(c, bscan * mix(1., .55, smoothstep(3000., 9000., b.x)));
    vec4 m = mist(a, b.x); c = c * m.a + m.rgb;
    c = mark(c, bscan * vec2(.35, .12) * (1. - m.a)); // it shines through a little
    float cover = noise(vec2((ground.x - uDrift * 1.2) / 5200., bh / 2600. + ground.y / 9000.)).r;
    c = mix(c, over, smoothstep(520., 1060., bh + (cover - .5) * 900.) * smoothstep(1800., 3200., b.x) * .95);
    c = mix(over, c, land.a);
    c = fire(c, a, b.x, water);
  }
  vec3 near = front.rgb * .5;
  near = mark(near, fs * vec2(.62, .9) * smoothstep(-.98, -.45, p.y));
  c = mix(c, near, front.a);

  if (uCalm < .5) {
    vec2 q = vec2(p.x * uSize.x / uSize.y, p.y); float shade = 1. - smoothstep(.02, .45, dot(c, vec3(.33)));
    c += vec3(.75, .82, .88) * (rain(q, 88., 9.) * .022 + rain(q + 3.7, 52., 7.) * .024) * shade;
  }

  c = film(c);
  c *= 1. - .34 * smoothstep(-.35, -1.1, p.y) * front.a * (uGone < 0. ? 1. : smoothstep(.45, 0., uGone)); // the lowest part stays quiet under the words, until the land comes
  for (int i = 0; i < 2; i++) { // under words the ground never gets brighter than white letters can bear
    vec2 o = max(uQuiet[i].xy - gl_FragCoord.xy, gl_FragCoord.xy - uQuiet[i].zw) / uSize.y; float under = 1. - smoothstep(-.004, .055, max(o.x, o.y)); under *= under * (i == 0 ? uNamed : uWords);
    c *= (1. - .35 * under * float(i)) * mix(1., 1. / (1. + dot(c, vec3(.2126, .7152, .0722)) / .13), under);
  }
  c *= uDark;
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
  float stay = 1.;
  if (uGone >= 0.) { // behind the ring stands the land itself; the far ridges and the sky follow softly
    float ledge = 1. - smoothstep(-.005, .005, uGone - arrival(fd)), plain = (1. - smoothstep(-.005, .005, uGone - arrival(bd))) * (1. - smoothstep(1.5, 2.7, uGone));
    stay = mix(plain, ledge * (1. - smoothstep(1.1, 1.3, uGone)), front.a);
  }
  colour = vec4(clamp(c, 0., 1.) + grain * .016, stay);
}`;
