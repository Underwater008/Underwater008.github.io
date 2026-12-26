// An X-ray photograph adds things up: every petal, thread and grain on the way of the ray leaves its
// thickness in one buffer (red: how much, green: how much of it is warm), in any order. Then the film
// is developed, and white ink is drawn on it.

const head = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
`;

const lens = `
uniform vec4 uLens;  // focal length x, y; where the middle is, x, y
uniform vec3 uEye;   // lean x, y; distance to what we look at
vec4 project(vec3 p) {
  float w = uEye.z - p.z;
  return vec4(p.xy * uLens.xy + uLens.zw * w, w - .2, w); // cut off at w = .1: petals pass through the camera
}
vec3 lean(vec3 p) { return vec3(p.xy + uEye.xy * p.z, p.z); }
`;

/** The picture is held back where type stands, so that it can always be read. */
const quiet = `
uniform vec4 uQuiet[4];   // middle and half size, in pixels of the page
uniform float uHush[4];
uniform float uReach;     // how softly the light falls off around the type, in the same pixels
uniform float uDot;       // pixels of the canvas for one of the page
float hushAt(vec2 px) {
  float hush = 0.;
  px /= uDot;
  for (int i = 0; i < 4; i++) {
    vec2 d = max(abs(px - uQuiet[i].xy) - uQuiet[i].zw, 0.) / uReach;
    hush += (1. - hush) * uHush[i] * exp(-dot(d, d));
  }
  return hush;
}
`;

/** The surface of a petal: the ribs come from the program, the cloth (cup, ruffles, pleats) from here. */
const leaf = `
layout(location = 1) in vec4 iPlace;   // middle of the flower, its size
layout(location = 2) in vec4 iTurn;    // quaternion of the flower
layout(location = 3) in vec4 iPose;    // row in uRibs, direction around the axis, cup, twist
layout(location = 4) in vec4 iCloth;   // ruffle, pleats, seed, sway
layout(location = 5) in vec4 iInk;     // thickness, kind of veins, blur, how far the clearing in the heart reaches
layout(location = 6) in vec4 iGrow;    // how far the film has come out
uniform sampler2D uRibs;               // a row for each petal: away from the axis, along it, angle to it, half width
const float STEPS = 32.;

vec3 petal(vec2 g) {
  float s = g.x, v = clamp(g.y, 0., 1.), seed = iCloth.z;
  float at = v * STEPS, i = min(floor(at), STEPS - 1.);
  ivec2 p = ivec2(int(i), int(iPose.x));
  vec4 rib = mix(texelFetch(uRibs, p, 0), texelFetch(uRibs, p + ivec2(1, 0), 0), at - i);
  float x = s * rib.w * (1. + .09 * sin(v * 5. + seed * 50.) * s + .03 * sin(v * 17. + seed * 31. + s * 3.));

  float c = max(.02, iPose.z * mix(1.3, .55, v));
  float side = sin(c * x) / c, lift = (1. - cos(c * x)) / c;
  float margin = smoothstep(.2, 1., abs(s)) * v;
  float ruffle = sin(s * 5.1 + v * 7.3 + seed * 40.) + .6 * sin(s * 9.7 - v * 11. + seed * 71.);
  float pleat = sin(s * 10. + seed * 20. + 1.6 * sin(v * 3. + seed * 9.)) + .5 * sin(s * 21. + seed * 33. + v * 2.);
  lift += rib.w * (iCloth.x * margin * ruffle + iCloth.y * v * pleat);
  side += iCloth.w * v * v;

  float tw = iPose.w * v, ct = cos(tw), st = sin(tw);
  vec3 up = vec3(-cos(rib.z), 0., sin(rib.z));
  return vec3(rib.x, side * ct - lift * st, rib.y) + up * (side * st + lift * ct);
}

vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
vec3 around(vec3 p) {
  float c = cos(iPose.y), s = sin(iPose.y);
  return turn(iTurn, vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z));
}
vec3 inSpace(vec2 g) { return lean(iPlace.xyz + iPlace.w * around(petal(g))); }
`;

export const petalVertex = `${head}
layout(location = 0) in vec2 aLeaf;    // -1..1 from margin to margin, 0..1 from claw to tip
${lens}${leaf}
out vec2 vLeaf;
out vec3 vNormal, vAcross, vRay;
flat out vec4 vInk;
flat out vec2 vSeed;

void main() {
  vec2 on = vec2(aLeaf.x, clamp(aLeaf.y, .012, .988)); // at the very ends a petal has no width, and no direction
  vec2 e = vec2(aLeaf.x > 0. ? -.02 : .02, aLeaf.y > .5 ? -.02 : .02);
  vec3 p = petal(on);
  vec3 across = (petal(on + vec2(e.x, 0.)) - p) * sign(e.x);
  vec3 along = (petal(on + vec2(0., e.y)) - p) * sign(e.y);
  vec3 n = cross(across, along);
  vNormal = around(n / max(length(n), 1e-12));
  vAcross = around(across / max(length(across), 1e-9));
  vec3 at = inSpace(aLeaf);
  vRay = vec3(-uEye.xy * uEye.z, uEye.z) - at;
  vLeaf = aLeaf;
  vInk = iInk;
  vSeed = vec2(iCloth.z, iGrow.x);
  gl_Position = project(at);
}`;

export const petalFragment = `${head}
uniform sampler2DArray uLeaf;  // red: veins, green: slope of the creases
in vec2 vLeaf;
in vec3 vNormal, vAcross, vRay;
flat in vec4 vInk;
flat in vec2 vSeed;
out vec4 ink;
const float CREASE = .55, VEINS = 2.5, FOLD = 1.6, ROLL = 1.8;

void main() {
  float s = vLeaf.x, v = vLeaf.y;
  vec2 uv = vec2((fract(vSeed.x * 7.) > .5 ? s : -s) * .5 + .5, v);
  vec2 cloth = mix(texture(uLeaf, vec3(uv, 0.), vInk.z).rg, texture(uLeaf, vec3(uv, 1.), vInk.z).rg, vInk.y);

  vec3 n = vNormal / max(length(vNormal), 1e-5), across = vAcross / max(length(vAcross), 1e-5);
  float far = length(vRay);
  vec3 ray = vRay / max(far, 1e-5);
  vec3 creased = n + across * (cloth.g * 2. - 1.) * CREASE;
  float face = abs(dot(creased, ray)) / max(length(creased), 1e-4);

  // the way of the ray through a thin sheet: longer the more it is seen from the side; a fold finer than a pixel is averaged
  float turn = fwidth(dot(n, ray)) * FOLD, way = 1. / sqrt(face * face + .022 + turn * turn);
  float rim = min((1. - abs(s)) / max(fwidth(s), 1e-5), (1. - v) / max(fwidth(v), 1e-5));
  float edge = smoothstep(0., 1.6 + vInk.z * 5., rim);

  float inside = min(1. - abs(s), (1. - v) * 1.6);
  float tissue = mix(.3, 1., smoothstep(0., .6, inside)) + 1.6 * exp(-v * 7.) + ROLL * exp(-inside * 30.) * smoothstep(.1, .5, v); // the margin is a little rolled
  float clearing = smoothstep(vInk.w * .3 - .02, vInk.w * 1.5 + .001, v);
  float grown = smoothstep(0., .3, vSeed.y * 1.3 - v);
  float amount = vInk.x * clearing * grown * (tissue * .62 + cloth.r * VEINS) * way * edge * smoothstep(.12, 1., far);
  ink = vec4(amount > 0. ? min(amount, 40.) : 0., 0., 0., 0.); // one broken number would become a black square
}`;

export const threadVertex = `${head}
layout(location = 0) in vec2 aAlong;   // 0..1 along, -1..1 across
layout(location = 1) in vec4 iFrom;    // where it starts, how thick
layout(location = 2) in vec4 iBend;    // control point, density
layout(location = 3) in vec4 iTo;      // where it ends, warmth
${lens}
uniform vec2 uSize;
out float vSide;
out vec2 vInk;
void main() {
  float t = aAlong.x, r = 1. - t;
  vec3 p = lean(iFrom.xyz * r * r + iBend.xyz * 2. * r * t + iTo.xyz * t * t);
  vec3 q = lean(iFrom.xyz * r * r + iBend.xyz * 2. * r * t + iTo.xyz * t * t
    + ((iBend.xyz - iFrom.xyz) * r + (iTo.xyz - iBend.xyz) * t) * .05);
  vec4 a = project(p), b = project(q);
  vec2 d = (b.xy / max(b.w, .05) - a.xy / max(a.w, .05)) * uSize;
  vec2 n = vec2(-d.y, d.x) / max(length(d), 1e-6);
  float px = iFrom.w * mix(1.25, .8, t) * uLens.y * uSize.y * .5 / max(a.w, .05);
  float drawn = max(px, .75);
  vSide = aAlong.y * (drawn + .5) / drawn;
  vInk = vec2(iBend.w * px / drawn * smoothstep(.2, 1., a.w) * smoothstep(0., .3, t), iTo.w);
  gl_Position = vec4(a.xy + n * aAlong.y * (drawn + .5) * 2. / uSize * a.w, a.zw);
}`;

export const threadFragment = `${head}
in float vSide;
in vec2 vInk;
out vec4 ink;
void main() {
  float amount = max(0., vInk.x) * sqrt(max(0., 1. - vSide * vSide));
  ink = vec4(amount, amount * vInk.y, 0., 0.);
}`;

export const grainVertex = `${head}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iPlace;   // where, radius
layout(location = 2) in vec4 iInk;     // angle, slenderness, thickness, warmth
${lens}
uniform vec2 uSize;
out vec2 vAt;
flat out vec3 vInk;
void main() {
  vec4 a = project(lean(iPlace.xyz));
  float px = iPlace.w * uLens.y * uSize.y * .5 / max(a.w, .05), drawn = max(px, 1.15);
  vAt = aCorner * (drawn + 1.) / drawn;
  vInk = vec3(iInk.z * (px * px) / (drawn * drawn) * smoothstep(.2, 1.2, a.w), iInk.w, step(.99, iInk.y));
  float c = cos(iInk.x), s = sin(iInk.x);
  vec2 d = aCorner * vec2(1., mix(1., iInk.y, smoothstep(1.2, 3., px))) * (drawn + 1.);
  gl_Position = vec4(a.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y) * 2. / uSize * a.w, a.zw);
}`;

export const grainFragment = `${head}
in vec2 vAt;
flat in vec3 vInk;
out vec4 ink;
void main() {
  float r2 = dot(vAt, vAt), left = max(0., 1. - r2);
  float sac = sqrt(left) - sqrt(max(0., .62 - r2)) * .72, dust = left * left * 1.3; // hollow: the ray finds most of it at the rim; dust in the light has no rim
  float amount = vInk.x * mix(sac, dust, vInk.z) * 1.25;
  ink = vec4(amount, amount * vInk.y, 0., 0.);
}`;

export const fullVertex = `${head}
out vec2 vUv;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`;

export const developFragment = `${head}
uniform sampler2D uInk;
uniform vec2 uSize;        // of the canvas, in its pixels
uniform float uGrain;      // a number that changes a few times a second
uniform float uLight;      // 0: the film is still black
${quiet}
in vec2 vUv;
out vec4 colour;
const float EXPOSURE = 2.8, DODGE = .8, EDGE = .6, HARD = .4;

// a smooth look at a small version of the picture
vec2 around(float level) {
  vec2 size = vec2(textureSize(uInk, int(level))), at = vUv * size - .5, f = fract(at), i = at - f;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3, p = (i - .5 + w1 / a) / size, q = (i + 1.5 + w3 / b) / size;
  return (textureLod(uInk, vec2(p.x, p.y), level).rg * a.x + textureLod(uInk, vec2(q.x, p.y), level).rg * b.x) * a.y
       + (textureLod(uInk, vec2(p.x, q.y), level).rg * a.x + textureLod(uInk, vec2(q.x, q.y), level).rg * b.x) * b.y;
}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 sharp = clamp(texture(uInk, vUv).rg, 0., 60.), wide = clamp(around(5.), 0., 60.);
  float near = clamp(around(3.).r, 0., 60.);
  float t = max(sharp.r * .45, sharp.r + (sharp.r - near) * EDGE) + wide.r * .05; // film exaggerates tone along edges
  t /= 1. + wide.r * DODGE + near * .07;                       // held back in the darkroom, so that dense parts keep their drawing
  float light = 1. - exp(-t * EXPOSURE * uLight);
  light = mix(light, light * light * (3. - 2. * light), HARD); // a hard paper: thin tissue sinks into the black, folds stand out
  float warm = clamp(sharp.g / max(sharp.r, 1e-3), 0., 1.);
  vec3 c = light * mix(vec3(.935, .962, .99), vec3(1., .925, .80), warm);

  float hush = hushAt(vec2(vUv.x, 1. - vUv.y) * uSize);
  c /= 1. + c * hush * 10.;

  float g = hash(gl_FragCoord.xy + uGrain) + hash(gl_FragCoord.xy + uGrain + 71.7) - 1.;
  c += g * (.006 + .03 * light * (1. - light));
  colour = vec4(max(c, 0.) + vec3(.004, .0045, .006), 1.);
}`;

/** A line on a petal, drawn with a pen: it bends with the petal because it asks the same ribs. */
export const inkVertex = `${head}
layout(location = 0) in vec2 aAlong;   // 0..1 along, -1..1 across
layout(location = 7) in vec4 iWay;     // on the leaf: from (s, v) to (s, v)
layout(location = 8) in vec4 iPen;     // from where to where of it is drawn, how white, how wide in pixels
${lens}${leaf}${quiet}
uniform vec2 uSize;
out float vSide;
flat out float vWide;
out float vInk;
vec2 way(float u) { return vec2(mix(iWay.x, iWay.z, u * (2. - u)), mix(iWay.y, iWay.w, u)); }
void main() {
  float u = mix(iPen.x, iPen.y, aAlong.x), e = u > .5 ? -.02 : .02;
  vec4 a = project(inSpace(way(u))), b = project(inSpace(way(u + e)));
  vec2 at = a.xy / max(a.w, .05);
  vec2 d = (b.xy / max(b.w, .05) - at) * uSize * sign(e);
  vec2 n = vec2(-d.y, d.x) / max(length(d), 1e-6);
  float room = iPen.w * .5 + 1., away = way(u).y;
  if (iWay.w > iWay.y + .5) away -= max(0., iWay.y - .06); // a line that sets out further from the heart does so just as softly
  vSide = aAlong.y * room;
  vWide = iPen.w * .5;
  vInk = iPen.z * (1. - hushAt((at * vec2(.5, -.5) + .5) * uSize)) * smoothstep(.2, 1., a.w) * smoothstep(-.02, .3, away); // in the heart there would be too many
  gl_Position = vec4(a.xy + n * aAlong.y * room * 2. / uSize * a.w, 0., a.w);
}`;

/** A line in the air: arcs and radii. */
export const strokeVertex = `${head}
layout(location = 0) in vec2 aAlong;
layout(location = 1) in vec4 iFrom;    // where it starts, how wide in pixels
layout(location = 2) in vec4 iBend;    // control point, how white at the start
layout(location = 3) in vec4 iTo;      // where it ends, how white there
${lens}${quiet}
uniform vec2 uSize;
out float vSide;
flat out float vWide;
out float vInk;
void main() {
  float t = aAlong.x, r = 1. - t;
  vec3 p = iFrom.xyz * r * r + iBend.xyz * 2. * r * t + iTo.xyz * t * t;
  vec3 d3 = (iBend.xyz - iFrom.xyz) * r + (iTo.xyz - iBend.xyz) * t;
  vec4 a = project(lean(p)), b = project(lean(p + d3 * .02));
  vec2 at = a.xy / max(a.w, .05), d = (b.xy / max(b.w, .05) - at) * uSize;
  vec2 n = vec2(-d.y, d.x) / max(length(d), 1e-6);
  float room = iFrom.w * .5 + 1.;
  vSide = aAlong.y * room;
  vWide = iFrom.w * .5;
  vInk = mix(iBend.w, iTo.w, t) * (1. - hushAt((at * vec2(.5, -.5) + .5) * uSize)) * smoothstep(.2, 1., a.w);
  gl_Position = vec4(a.xy + n * aAlong.y * room * 2. / uSize * a.w, 0., a.w);
}`;

export const inkFragment = `${head}
in float vSide;
flat in float vWide;
in float vInk;
out vec4 colour;
void main() {
  float a = clamp(vWide + .5 - abs(vSide), 0., 1.) * clamp(vInk, 0., 1.);
  colour = vec4(a);
}`;

/** The point of the pen. */
export const pointVertex = `${head}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 iPlace;   // where, radius in pixels
layout(location = 2) in vec4 iInk;     // how white, glow
${lens}
uniform vec2 uSize;
out vec2 vAt;
flat out vec3 vInk;
void main() {
  vec4 a = project(lean(iPlace.xyz));
  float room = iPlace.w * 9.;
  vAt = aCorner * room;
  vInk = vec3(iPlace.w, iInk.xy);
  gl_Position = vec4(a.xy + aCorner * room * 2. / uSize * a.w, 0., a.w);
}`;

export const pointFragment = `${head}
in vec2 vAt;
flat in vec3 vInk;
out vec4 colour;
void main() {
  float r = length(vAt), glow = max(0., 1. - r / (vInk.x * 9.));
  float a = clamp(vInk.x + .5 - r, 0., 1.) * vInk.y + glow * glow * glow * vInk.z;
  colour = vec4(clamp(a, 0., 1.));
}`;
