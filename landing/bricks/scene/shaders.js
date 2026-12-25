// How light behaves here. One sun with a soft edge, a peach sky, and light that is thrown back by the
// sunny ground and by the bricks themselves: the occupancy grid is also a small 3D picture of the
// world, and five wide cones look into it from every point.

import { BRICK, STUD } from './shapes.js';

/** How many looks at the sun and through the lens each pixel gets. */
export const effort = (small) => `#define SEEK ${small ? 7 : 10}\n#define SOFT ${small ? 12 : 18}\n#define LENS ${small ? 16 : 26}\n`;

const world = `
uniform mat4 uView, uLight;
uniform vec3 uEye;
uniform float uBend;
/** The world curves away from its middle. Only here: light and play happen in a flat one. */
vec3 bend(vec3 p) { p.y -= dot(p.xz, p.xz) * uBend; return p; }
`;

// ------------------------------------------------------------------ vertices

export const boxVertex = `${world}
layout(location = 0) in vec3 aCorner;
layout(location = 1) in vec3 aRound;
layout(location = 2) in vec4 iX;     // rows of the brick's matrix
layout(location = 3) in vec4 iY;
layout(location = 4) in vec4 iZ;
layout(location = 5) in vec4 iHalf;  // half size, seed
layout(location = 6) in vec4 iColor; // colour, glyph (below 0: none)
out vec3 vPlace, vNormal, vLocal, vFacing;
out vec4 vColor;
flat out vec4 vHalf;
void main() {
  const float R = 0.075;
  vec4 local = vec4(aCorner * (iHalf.xyz - R) + aRound * R, 1.0);
  vec3 p = vec3(dot(iX, local), dot(iY, local), dot(iZ, local));
#ifdef SHADOW
  gl_Position = uLight * vec4(p, 1.0);
#else
  vPlace = p;
  vLocal = local.xyz;
  vFacing = aRound;
  vNormal = vec3(dot(iX.xyz, aRound), dot(iY.xyz, aRound), dot(iZ.xyz, aRound));
  vColor = iColor;
  vHalf = iHalf;
  gl_Position = uView * vec4(bend(p), 1.0);
#endif
}`;

export const studVertex = `${world}
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 iX;
layout(location = 3) in vec4 iY;
layout(location = 4) in vec4 iZ;
layout(location = 5) in vec4 iColor;
out vec3 vPlace, vNormal, vLocal;
out vec4 vColor;
void main() {
  vec4 local = vec4(aPlace, 1.0);
  vec3 p = vec3(dot(iX, local), dot(iY, local), dot(iZ, local));
#ifdef SHADOW
  gl_Position = uLight * vec4(p, 1.0);
#else
  vPlace = p;
  vLocal = aPlace;
  vNormal = vec3(dot(iX.xyz, aNormal), dot(iY.xyz, aNormal), dot(iZ.xyz, aNormal));
  vColor = iColor;
  gl_Position = uView * vec4(bend(p), 1.0);
#endif
}`;

export const groundStudVertex = `${world}
uniform vec3 uGround;
uniform vec2 uFade;
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 iCell;
out vec3 vPlace, vNormal, vLocal;
out vec4 vColor;
void main() {
  vec3 p = vec3(iCell.x + aPlace.x, 0.0, iCell.y + aPlace.z);
  float stay = 1.0 - smoothstep(uFade.x, uFade.y, distance(uEye, p));
  p.y = aPlace.y * stay;
  vPlace = p;
  vLocal = aPlace;
  vNormal = normalize(mix(vec3(0, 1, 0), aNormal, stay));
  vColor = vec4(uGround, stay);
  gl_Position = uView * vec4(bend(p), 1.0);
}`;

export const groundVertex = `${world}
layout(location = 0) in vec2 aPlace;
out vec3 vPlace;
void main() {
  vPlace = vec3(aPlace.x, 0.0, aPlace.y);
  gl_Position = uView * vec4(bend(vPlace), 1.0);
}`;

export const screenVertex = `
out vec2 vUv;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  gl_Position = vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
}`;

export const depthFragment = `void main() {}`;

// ------------------------------------------------------------------ light

const air = `
uniform vec3 uHaze, uZenith;
uniform float uHorizon; // where the ground ends, as a height of the window from -1 to 1
/** Bright values are folded below 1 so that the smoothing of edges can cope with them. */
vec3 fold(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
/** The sky at a height of the window from 0 to 1. */
vec3 heaven(float y) {
  float up = clamp((y * 2.0 - 1.0 - uHorizon) / max(1.0 - uHorizon, 0.05), 0.0, 1.0);
  return mix(uHaze, uZenith, up * (1.6 - 0.6 * up));
}
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 vogel(int i, float n, float turn) {
  float a = float(i) * 2.39996323 + turn;
  return sqrt((float(i) + 0.5) / n) * vec2(cos(a), sin(a));
}
`;

const light = `${world}${air}
uniform vec3 uSun, uSunColor, uSky, uGlow, uBounce, uAhead;
uniform vec3 uLightX, uLightY, uLightUnit; // the sun's own axes; its window per unit of length
uniform vec3 uGridFrom, uGridSize;
uniform vec4 uHeld, uHeldAt;    // a brick in the air: middle and half size; cos, sin, underside, strength
uniform vec4 uGhost;            // where it would sit
uniform vec2 uGhostAt;          // height, strength
uniform vec3 uFocus;            // distance, strength, calm zone
uniform vec2 uHazeAt, uPixel;
uniform vec2 uCeiling;          // falling bricks come out of the light between these heights
uniform float uTime;
uniform sampler2DShadow uShadow;
uniform sampler2D uDepth;
uniform sampler3D uGrid;
out vec4 color;

const vec3 CELL = vec3(1.0, ${BRICK}, 1.0);

/** The sun through everything that stands in its way: sharp where things touch, soft far away. */
float sunlight(vec3 p, vec3 n, float turn) {
  vec3 at = (uLight * vec4(p + n * 0.03, 1.0)).xyz * 0.5 + 0.5;
  if (any(lessThan(at, vec3(0.0))) || any(greaterThan(at, vec3(1.0)))) return 1.0;
  vec2 slope = clamp(vec2(dot(n, uLightX), dot(n, uLightY)) / max(dot(n, uSun), 0.12), -4.0, 4.0);
  float ref = at.z - 0.035 * uLightUnit.z, near = 0.0, found = 0.0;
  for (int i = 0; i < SEEK; i++) {
    vec2 o = vogel(i, float(SEEK), turn) * 0.9;
    float z = textureLod(uDepth, at.xy + o * uLightUnit.xy, 0.0).r;
    if (z < ref + dot(o, slope) * uLightUnit.z) { near += z; found++; }
  }
  if (found < 0.5) return 1.0;
  float gap = (at.z - near / found) / uLightUnit.z;
  float soft = clamp(gap * 0.062, 0.028, 0.9), lit = 0.0;
  for (int i = 0; i < SOFT; i++) {
    vec2 o = vogel(i, float(SOFT), turn) * soft;
    lit += textureLod(uShadow, vec3(at.xy + o * uLightUnit.xy, ref + dot(o, slope) * uLightUnit.z), 0.0);
  }
  return lit / float(SOFT);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float drift(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Small morning clouds pass; the middle of the picture mostly stays in the sun. */
float clouds(vec3 p) {
  vec2 q = p.xz / 46.0 + uTime * vec2(0.035, 0.012);
  float n = drift(q) * 0.7 + drift(q * 2.3 + 7.1) * 0.3 + 0.24 * exp(-dot(p.xz, p.xz) / 1400.0);
  return mix(0.74, 1.0, smoothstep(0.26, 0.56, n));
}

float solid(ivec3 c) {
  if (c.y < 0) return 1.0;
  if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, ivec3(uGridSize)))) return 0.0;
  return texelFetch(uGrid, c, 0).a;
}

/** The fine dark line where a surface meets the next thing. */
float crease(vec3 p, vec3 n) {
  vec3 g = (p + n * 0.3 - uGridFrom) / CELL, cell = floor(g), f = g - cell - 0.5, a = abs(n);
  ivec3 c = ivec3(cell), s = ivec3(sign(f)), u, v;
  vec3 d = (0.5 - abs(f)) * CELL;
  vec2 e;
  if (a.y > max(a.x, a.z)) { u = ivec3(s.x, 0, 0); v = ivec3(0, 0, s.z); e = d.xz; }
  else if (a.x > a.z) { u = ivec3(0, s.y, 0); v = ivec3(0, 0, s.z); e = d.yz; }
  else { u = ivec3(s.x, 0, 0); v = ivec3(0, s.y, 0); e = d.xy; }
  float one = solid(c + u), two = solid(c + v), both = solid(c + u + v) * (1.0 - one) * (1.0 - two);
  return (1.0 - 0.62 * one * exp(-e.x / 0.17)) * (1.0 - 0.62 * two * exp(-e.y / 0.17)) * (1.0 - 0.5 * both * exp(-length(e) / 0.17));
}

/** What one wide cone meets: light from bricks in rgb, and how much gets past them. */
vec4 cone(vec3 from, vec3 dir) {
  vec4 r = vec4(0, 0, 0, 1);
  float t = 0.45, back = 0.42 + 1.15 * max(dot(-dir, uSun), 0.0);
  for (int i = 0; i < 4; i++) {
    vec4 v = textureLod(uGrid, (from + dir * t - uGridFrom) / (uGridSize * CELL), float(i) * 0.85);
    float a = min(v.a * (1.25 + float(i) * 0.6), 1.0);
    r.rgb += r.a * v.rgb * back;
    r.a *= 1.0 - a;
    t *= 2.35;
  }
  return r;
}

bool lonely(vec3 p) { return textureLod(uGrid, (vec3(p.x, 5.0, p.z) - uGridFrom) / (uGridSize * CELL), 3.0).a < 0.001; }

/** Low down the light comes over miles of sunny ground, higher up it is the sky's own. */
vec3 skyward(vec3 d) { return mix(uGlow, uSky, smoothstep(-0.1, 0.7, d.y)) * (1.0 + 0.4 * max(dot(d, uSun), 0.0)); }

/** Light that arrives from all around: sky, sunny ground, sunny bricks. */
vec3 around(vec3 p, vec3 n) {
  if (n.y > 0.9 && lonely(p)) return skyward(n) * 0.28 + (skyward(vec3(0.0, 0.55, 0.0)) + 0.02) * 0.72;
  vec3 t = normalize(abs(n.y) < 0.8 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(0, 0, 1))), b = cross(n, t);
  vec3 from = p + n * 0.55, sum = vec3(0);
  vec2 away = n.xz, sun = normalize(uSun.xz);
  float sunny = mix(0.34, 1.0, smoothstep(-0.9, 0.5, dot(away, sun)));
  for (int i = 0; i < 5; i++) {
    vec3 d = i == 0 ? n : normalize(n * 0.55 + (i < 3 ? t : b) * (i % 2 == 1 ? 0.84 : -0.84));
    vec4 c = cone(from, d);
    vec3 open = d.y < -0.05 ? uBounce * mix(sunny, 1.0, clamp(p.y * 0.035, 0.0, 0.5)) : skyward(d);
    sum += (c.rgb + c.a * open) * (i == 0 ? 0.28 : 0.18);
  }
  return sum;
}

/** Shadow of the brick in your hand on whatever lies below it. */
float held(vec3 p) {
  if (uHeldAt.w <= 0.0) return 1.0;
  vec2 q = p.xz - uHeld.xy;
  q = abs(vec2(uHeldAt.x * q.x - uHeldAt.y * q.y, uHeldAt.y * q.x + uHeldAt.x * q.y)) - uHeld.zw;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), h = uHeldAt.z - p.y;
  if (h < -0.05) return 1.0;
  float w = 0.35 + h * 0.8;
  return 1.0 - uHeldAt.w * smoothstep(w, -w, d) / (1.0 + h * 0.7);
}

vec3 withGhost(vec3 c, vec3 p, float pixel) {
  if (uGhostAt.y <= 0.0 || abs(p.y - uGhostAt.x) > 0.3) return c;
  vec2 q = abs(p.xz - (uGhost.xy + uGhost.zw) * 0.5) - (uGhost.zw - uGhost.xy) * 0.5 + 0.28;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.28;
  float line = 1.0 - smoothstep(0.07, 0.07 + pixel * 1.5, abs(d)), inside = 1.0 - smoothstep(-pixel, pixel, d);
  return mix(c, vec3(1.15, 1.1, 1.0), (max(line, inside * 0.28)) * uGhostAt.y);
}

/** Plastic: colour in the depth, a clear coat of light on top. */
vec3 plastic(vec3 p, vec3 n, vec3 base, float rough, float sun, vec3 ambient, float shut) {
  vec3 v = normalize(uEye - bend(p));
  float nl = max(dot(n, uSun), 0.0), nv = max(dot(n, v), 0.02);
  vec3 wide = max(abs(dFdx(n)), abs(dFdy(n)));
  rough = clamp(sqrt(rough * rough + min(dot(wide, wide) * 0.4, 0.16)), 0.05, 1.0);
  vec3 h = normalize(uSun + v);
  float nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0), a = rough * rough;
  float k = nh * nh * (a * a - 1.0) + 1.0;
  float gloss = a * a / (3.14159 * k * k) * 0.5 / max(mix(2.0 * nl * nv, nl + nv, a), 0.02);
  gloss *= 0.04 + 0.96 * pow(1.0 - vh, 5.0);
  vec3 direct = uSunColor * nl * sun;
  vec3 r = reflect(-v, n);
  float edge = 0.05 + 0.95 * pow(1.0 - nv, 5.0) * (1.0 - rough) * 0.8;
  vec4 mirror = lonely(p) ? vec4(0, 0, 0, 1) : cone(p + n * 0.55, r);
  vec3 room = r.y > 0.0 ? skyward(r) * 1.5 + uSunColor * 0.5 * pow(max(dot(r, uSun), 0.0), 12.0) * sun : uBounce;
  vec3 deep = base / max(base.r, max(base.g, base.b));
  return base * (direct + ambient * shut * mix(vec3(1), deep, 0.62)) + uSunColor * nl * sun * min(gloss * 2.2, 5.0) + edge * (mirror.rgb + mirror.a * room) * shut * 1.6;
}

/** Air between the lens and the thing, and how far out of focus it is. */
void finish(vec3 c, vec3 p) {
  vec3 b = bend(p);
  float far = distance(uEye, b), deep = dot(b - uEye, uAhead);
  c = mix(c, uHaze, smoothstep(uHazeAt.x, uHazeAt.y, far));
  c = mix(c, heaven(gl_FragCoord.y * uPixel.y), smoothstep(uCeiling.x, uCeiling.y, p.y));
  float blur = (deep - uFocus.x) / deep;
  blur = sign(blur) * max(abs(blur) - uFocus.z, 0.0) * uFocus.y;
  color = vec4(fold(max(c, 0.0)), clamp(blur, -1.0, 1.0) * 0.5 + 0.5);
}
`;

const studs = `
/** Around the foot of each stud: contact in x, the stud's own small shadow in y. */
vec2 studLight(vec2 xz, float pixel, bool alone) {
  const float R = 0.3, H = ${STUD};
  vec2 q = fract(xz) - 0.5, s = -uSun.xz / uSun.y * H, to = sign(uSun.xz);
  float open = 1.0 - 0.5 * exp(-max(length(q) - R, 0.0) / 0.085), lit = 1.0;
  for (int i = 0; i < 4; i++) {
    if (alone && i > 0) break;
    vec2 d = q - vec2(i & 1, i >> 1) * to;
    float t = clamp(dot(d, s) / dot(s, s), 0.0, 1.0), soft = 0.018 + 0.05 * t + pixel * 0.7;
    lit = min(lit, smoothstep(-soft, soft, length(d - s * t) - R));
  }
  return mix(vec2(open, lit), vec2(0.9, 0.8), smoothstep(0.12, 0.45, pixel));
}
`;

// ------------------------------------------------------------------ surfaces

export const groundFragment = `${light}${studs}
uniform vec3 uGround;
in vec3 vPlace;
void main() {
  vec2 wide = fwidth(vPlace.xz);
  float pixel = max(wide.x, wide.y), turn = noise(gl_FragCoord.xy) * 6.2832;
  vec3 up = vec3(0, 1, 0);
  vec2 s = studLight(vPlace.xz, pixel, false);
  float sun = min(sunlight(vPlace, up, turn), s.y) * clouds(vPlace);
  float shut = crease(vPlace, up) * s.x * held(vPlace);
  vec3 c = plastic(vPlace, up, uGround, 0.36, sun, around(vPlace, up), shut);
  finish(withGhost(c, vPlace, pixel), vPlace);
}`;

export const studFragment = `${light}
in vec3 vPlace, vNormal, vLocal;
in vec4 vColor;
void main() {
  vec3 n = normalize(vNormal), foot = vec3(vPlace.x, vPlace.y - vLocal.y, vPlace.z), up = vec3(0, 1, 0);
  vec2 wide = fwidth(vPlace.xz);
  float turn = noise(gl_FragCoord.xy) * 6.2832;
  float sun = sunlight(vPlace, n, turn) * clouds(vPlace);
  float shut = mix(crease(foot, up), 1.0, 0.35) * mix(0.5, 1.0, smoothstep(0.0, 0.16, vLocal.y)) * held(vPlace);
  vec3 ambient = mix(uBounce * 0.42, around(foot, up), clamp(n.y * 0.6 + 0.5, 0.0, 1.0));
  vec3 c = plastic(vPlace, n, vColor.rgb, 0.24, sun, ambient, shut);
  finish(withGhost(c, foot, max(wide.x, wide.y)), vPlace);
}`;

export const boxFragment = `${light}${studs}
uniform sampler2D uGlyphs;
uniform vec3 uInk;
in vec3 vPlace, vNormal, vLocal, vFacing;
in vec4 vColor;
flat in vec4 vHalf;
void main() {
  vec3 n = normalize(vNormal), f = normalize(vFacing), a = abs(f);
  float turn = noise(gl_FragCoord.xy) * 6.2832, seed = vHalf.w;
  // no moulded face is perfectly flat: each one bows in a little and leans its own way
  vec3 bow = vLocal / vHalf.xyz * 0.04 + (fract(seed * vec3(17.0, 31.0, 53.0)) - 0.5) * 0.06;
  vec3 m = normalize(n + bow * step(0.99, max(a.x, max(a.y, a.z))));
  vec3 base = vColor.rgb;

  if (vColor.a >= 0.0) {
    vec2 at = clamp(vLocal.xy / vHalf.y, -1.0, 1.0);
    float g = floor(vColor.a + 0.5);
    vec2 uv = (vec2(mod(g, 8.0), floor(g / 8.0)) + vec2(at.x, -at.y) * 0.5 + 0.5) / 8.0;
    float ink = texture(uGlyphs, uv).r;
    if (f.z > 0.9) base = mix(base, uInk, ink);
  }

  float shut = crease(vPlace, n), sun = 1.0;
  vec2 wide = fwidth(vPlace.xz);
  float pixel = max(wide.x, wide.y);
  if (n.y > 0.9) { vec2 s = studLight(vPlace.xz, pixel, true); shut *= s.x; sun = s.y; }
  // the gap between two bricks that touch is dark, a free edge is not
  vec3 g = (vPlace - n * 0.2 - uGridFrom) / CELL;
  ivec3 c = ivec3(floor(g));
  vec3 e = smoothstep(0.12, 0.62, abs(n)), w = sign(n);
  float gap = max(e.x * solid(c + ivec3(w.x, 0, 0)), max(e.y * solid(c + ivec3(0, w.y, 0)) * (n.y > 0.0 ? 0.55 : 1.0), e.z * solid(c + ivec3(0, 0, w.z))));
  shut *= 1.0 - 0.45 * gap;
  sun *= 1.0 - 0.66 * gap;
  base = mix(base, base * base, gap * 0.7);
  if (dot(n, uSun) > 0.0) sun *= sunlight(vPlace, n, turn) * clouds(vPlace);
  shut *= held(vPlace);
  vec3 lit = plastic(vPlace, m, base, 0.25 + 0.06 * fract(seed * 7.0), sun, around(vPlace, n), shut);
  finish(n.y > 0.9 ? withGhost(lit, vPlace, pixel) : lit, vPlace);
}`;

export const skyFragment = `${air}
in vec2 vUv;
out vec4 color;
void main() {
  color = vec4(fold(heaven(vUv.y)), 0.5);
}`;

// ------------------------------------------------------------------ the photograph

export const lensFragment = `${air}
uniform sampler2D uScene;
uniform vec2 uPixel;
uniform float uBlur, uTime;
in vec2 vUv;
out vec4 color;
vec4 look(vec2 uv) {
  vec4 t = texture(uScene, uv);
  t.rgb /= max(1.0 - max(t.r, max(t.g, t.b)), 0.04);
  t.a = t.a * 2.0 - 1.0;
  return t;
}
/** Straight up to the shoulder, then each colour bends towards white on its own, as film does. */
vec3 develop(vec3 c) {
  const float S = 0.62;
  return mix(c, S + (1.0 - S) * tanh((c - S) / (1.0 - S)), step(S, c));
}
void main() {
  vec4 mid = look(vUv);
  vec3 sum = mid.rgb;
  float size = abs(mid.a) * uBlur, total = 1.0;
  if (size > 0.45) {
    float turn = noise(gl_FragCoord.xy) * 6.2832;
    for (int i = 0; i < LENS; i++) {
      vec2 o = vogel(i, float(LENS), turn) * size;
      vec4 s = look(vUv + o * uPixel);
      float r = abs(s.a) * uBlur;
      if (s.a > mid.a) r = min(r, size * 2.0);
      sum += mix(sum / total, min(s.rgb, 3.0), smoothstep(length(o) - 0.7, length(o) + 0.7, r));
      total += 1.0;
    }
    sum /= total;
  }
  vec2 q = vUv - 0.5;
  vec3 c = develop(max(sum, 0.0) * (1.0 - 0.22 * dot(q, q)));
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float grain = noise(gl_FragCoord.xy + 17.0) + noise(gl_FragCoord.yx + 71.0) - 1.0;
  color = vec4(c + grain * 0.007, 1.0);
}`;
