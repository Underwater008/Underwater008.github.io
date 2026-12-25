// An X-ray photograph adds things up: every petal, thread and grain on the way of the ray leaves its
// thickness in one buffer (red: how much, green: how much of it is warm), in any order. Then the film
// is developed.

const head = `#version 300 es
precision highp float;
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

export const petalVertex = `${head}
layout(location = 0) in vec2 aLeaf;    // -1..1 from margin to margin, 0..1 from claw to tip
layout(location = 1) in vec4 iPlace;   // middle of the flower, its size
layout(location = 2) in vec4 iTurn;    // quaternion of the flower
layout(location = 3) in vec4 iPose;    // direction around the axis, opening, curl, curl of the tip
layout(location = 4) in vec4 iForm;    // length, half width, cup, distance of the claw from the axis
layout(location = 5) in vec4 iEdge;    // width of the tip, height of the widest place, notch, roundness
layout(location = 6) in vec4 iCloth;   // ruffle, pleats, seed, twist
layout(location = 7) in vec4 iInk;     // thickness, kind of veins, blur, how far the clearing in the heart reaches
${lens}
out vec2 vLeaf;
out vec3 vNormal, vAcross, vRay;
flat out vec4 vInk;
flat out float vSeed;

vec3 petal(vec2 g) {
  float s = g.x, v = g.y, len = iForm.x, seed = iCloth.z, wide = iEdge.y;
  float grow = sin(1.5708 * min(v / wide, 1.));
  float fall = v > wide ? pow(max(0., cos(1.5708 * (v - wide) / (1. - wide))), .8) : 1.;
  float w = (.15 + .85 * mix(grow, grow * grow, .45)) * (iEdge.x + (1. - iEdge.x) * fall);
  w *= 1. + .10 * sin(v * 5. + seed * 50.) * s + .035 * sin(v * 17. + seed * 31. + s * 3.);
  float x = s * w * iForm.y * len;

  float corner = 1. - sqrt(1. - s * s * .97);
  float torn = iEdge.w * .07 * (sin(s * 7. + seed * 60.) + .6 * sin(s * 13. + seed * 90.));
  float top = 1. - iEdge.w * corner - iEdge.z * exp(-s * s * 26.) + torn;
  float t = v * (1. + (top - 1.) * v);

  float a = iPose.y, b = abs(iPose.z) < .02 ? .02 : iPose.z, dir = a + b * t;
  vec3 mid = vec3(iForm.w + len * (cos(a) - cos(dir)) / b, 0., len * (sin(dir) - sin(a)) / b);
  vec3 up = vec3(-cos(dir), 0., sin(dir));

  float c = max(.02, iForm.z * mix(1.3, .55, v)) / len;
  float side = sin(c * x) / c, lift = (1. - cos(c * x)) / c;
  float margin = smoothstep(.2, 1., max(abs(s), v * v)) * v;
  float ruffle = sin(s * 5.1 + v * 7.3 + seed * 40.) + .6 * sin(s * 9.7 - v * 11. + seed * 71.);
  float pleat = sin(s * 10. + seed * 20. + 1.6 * sin(v * 3. + seed * 9.)) + .5 * sin(s * 21. + seed * 33. + v * 2.);
  lift += len * (iCloth.x * margin * ruffle + iCloth.y * v * (1.2 - .5 * v) * pleat);
  lift -= len * iPose.w * t * t * t * t;

  side += len * (fract(seed * 13.7) - .5) * .34 * t * t;
  float tw = iCloth.w * v, ct = cos(tw), st = sin(tw);
  return mid + vec3(0., side * ct - lift * st, 0.) + up * (side * st + lift * ct);
}

vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
vec3 around(vec3 p) {
  float c = cos(iPose.x), s = sin(iPose.x);
  return turn(iTurn, vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z));
}

void main() {
  vec2 e = vec2(aLeaf.x > 0. ? -.02 : .02, aLeaf.y > .5 ? -.015 : .015);
  vec3 p = petal(aLeaf);
  vec3 across = (petal(aLeaf + vec2(e.x, 0.)) - p) * sign(e.x);
  vec3 along = (petal(aLeaf + vec2(0., e.y)) - p) * sign(e.y);
  vec3 n = cross(across, along);
  vec3 at = lean(iPlace.xyz + iPlace.w * around(p));
  vNormal = around(n / max(length(n), 1e-12));
  vAcross = around(across / max(length(across), 1e-9));
  vRay = vec3(-uEye.xy * uEye.z, uEye.z) - at;
  vLeaf = aLeaf;
  vInk = iInk;
  vSeed = iCloth.z;
  gl_Position = project(at);
}`;

export const petalFragment = `${head}
uniform sampler2DArray uLeaf;  // red: veins, green: slope of the creases
in vec2 vLeaf;
in vec3 vNormal, vAcross, vRay;
flat in vec4 vInk;
flat in float vSeed;
out vec4 ink;
const float CREASE = .7, VEINS = 2.5;

void main() {
  float s = vLeaf.x, v = vLeaf.y;
  vec2 uv = vec2((fract(vSeed * 7.) > .5 ? s : -s) * .5 + .5, v);
  vec2 cloth = mix(texture(uLeaf, vec3(uv, 0.), vInk.z).rg, texture(uLeaf, vec3(uv, 1.), vInk.z).rg, vInk.y);

  vec3 n = vNormal / max(length(vNormal), 1e-5), across = vAcross / max(length(vAcross), 1e-5);
  float far = length(vRay);
  vec3 ray = vRay / max(far, 1e-5);
  vec3 creased = n + across * (cloth.g * 2. - 1.) * CREASE;
  float face = abs(dot(creased, ray)) / max(length(creased), 1e-4);

  // the way of the ray through a thin sheet: longer the more it is seen from the side
  float way = 1. / sqrt(face * face + .022);
  float rim = min((1. - abs(s)) / max(fwidth(s), 1e-5), (1. - v) / max(fwidth(v), 1e-5));
  float edge = smoothstep(0., 1.6 + vInk.z * 5., rim);

  float inside = min(1. - abs(s), (1. - v) * 1.6);
  float tissue = mix(.3, 1., smoothstep(0., .6, inside)) + 2.2 * exp(-v * 6.5);
  float clearing = smoothstep(vInk.w * .3 - .02, vInk.w * 1.5 + .001, v);
  float amount = vInk.x * clearing * (tissue * .62 + cloth.r * VEINS) * way * edge * smoothstep(.12, 1., far);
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
layout(location = 2) in vec4 iShape;   // angle, slenderness, petals (0: a grain), how far open
layout(location = 3) in vec4 iInk;     // thickness, warmth, blur
${lens}
uniform vec2 uSize;
out vec2 vAt;
flat out vec4 vShape, vInk;
void main() {
  vec4 a = project(lean(iPlace.xyz));
  float px = iPlace.w * uLens.y * uSize.y * .5 / max(a.w, .05), drawn = max(px, 1.15);
  float room = (drawn + 1.) / drawn;
  vAt = aCorner * room;
  vShape = iShape;
  vInk = vec4(iInk.x * (px * px) / (drawn * drawn) * smoothstep(.2, 1.2, a.w), iInk.y, iInk.z, 1. / drawn);
  float c = cos(iShape.x), s = sin(iShape.x);
  vec2 d = aCorner * vec2(1., mix(1., iShape.y, smoothstep(1.2, 3., px))) * (drawn + 1.);
  gl_Position = vec4(a.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y) * 2. / uSize * a.w, a.zw);
}`;

export const grainFragment = `${head}
in vec2 vAt;
flat in vec4 vShape, vInk;
out vec4 ink;
void main() {
  float r = length(vAt), amount;
  float ball = sqrt(max(0., 1. - r * r));
  if (vShape.z < 1.) amount = mix(ball, ball * ball * ball * ball, vInk.z);
  else {
    float dot1 = vInk.w;                 // one pixel, in sizes of the flower
    float lobe = .5 + .5 * cos(atan(vAt.y, vAt.x + 1e-6) * vShape.z);
    float reach = mix(.3, .98, lobe * lobe * vShape.w);
    float leaf = 1. - smoothstep(max(0., reach * .5 - dot1), reach, r);
    float core = max(.17, dot1 * .8);
    amount = leaf * .34 * (.35 + r) * (1. - smoothstep(.2, .5, dot1)) + 1.35 * exp(-r * r / (core * core));
  }
  amount *= vInk.x;
  ink = vec4(amount, amount * vInk.y * (vShape.z < 1. ? 1. : exp(-r * r * 9.)), 0., 0.);
}`;

export const fullVertex = `${head}
out vec2 vUv;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  gl_Position = vec4(vUv * 2. - 1., 0., 1.);
}`;

export const developFragment = `${head}
uniform sampler2D uInk;
uniform vec2 uSize;       // of the canvas, in its pixels
uniform vec4 uQuiet[3];   // where type stands: middle and half size, in pixels
uniform float uHush[3];
uniform float uDot;       // canvas pixels per CSS pixel
uniform float uGrain;     // a number that changes a few times a second
uniform float uReach;      // how softly the light falls off around the type, in CSS pixels
in vec2 vUv;
out vec4 colour;
const float EXPOSURE = 2.5, DODGE = .5, EDGE = .45;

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
  float light = 1. - exp(-t * EXPOSURE);
  light = light * mix(light, 1., .05);
  float warm = clamp(sharp.g / max(sharp.r, 1e-3), 0., 1.);
  vec3 c = light * mix(vec3(.935, .962, .99), vec3(1., .925, .80), warm);

  vec2 px = vec2(vUv.x, 1. - vUv.y) * uSize;
  float hush = 0.;
  for (int i = 0; i < 3; i++) {
    vec2 d = max(abs(px - uQuiet[i].xy) - uQuiet[i].zw, 0.) / (uReach * uDot);
    hush += (1. - hush) * uHush[i] * exp(-dot(d, d));
  }
  c /= 1. + c * hush * 3.4;

  float g = hash(gl_FragCoord.xy + uGrain) + hash(gl_FragCoord.xy + uGrain + 71.7) - 1.;
  c += g * (.006 + .03 * light * (1. - light));
  colour = vec4(max(c, 0.) + vec3(.004, .0045, .006), 1.);
}`;
