// The GLSL. The wall is one window high (y from 0 to 1), x is 0 in the middle. Colours on the
// painted wall are kept as square roots, so that 8 bits are enough in the dark.

const HEAD = /* glsl */`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

const NOISE = /* glsl */`
uvec2 scramble(uvec2 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  return v ^ (v >> 16u);
}
vec2 rand2(vec2 cell) { return vec2(scramble(uvec2(ivec2(cell) + 32768))) / 4294967296.; }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 a = rand2(i) * 2. - 1., b = rand2(i + vec2(1, 0)) * 2. - 1., c = rand2(i + vec2(0, 1)) * 2. - 1., d = rand2(i + 1.) * 2. - 1.;
  return 1.35 * mix(mix(dot(a, f), dot(b, f - vec2(1, 0)), u.x), mix(dot(c, f - vec2(0, 1)), dot(d, f - 1.), u.x), u.y);
}
const mat2 TURN = mat2(.8, .6, -.6, .8);
float fbm(vec2 p, int octaves) {
  float sum = 0., a = .55;
  for (int i = 0; i < octaves; i++) { sum += a * noise(p); p = TURN * p * 2.04 + 17.3; a *= .5; }
  return sum;
}
// distance to the nearest of many scattered points, and a random number for that point
vec2 cells(vec2 p) {
  vec2 i = floor(p), best = vec2(9., 0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = i + vec2(x, y), r = rand2(c), v = c + r - p;
    float d = dot(v, v);
    if (d < best.x) best = vec2(d, fract(r.x * 37.7 + r.y * 11.3));
  }
  return vec2(sqrt(best.x), best.y);
}
// noise that fades out before the pixels are too coarse for it: it would beat against them
float fine(vec2 p, float f, float pixel) { return noise(p * f) * (1. - smoothstep(.20, .42, f * pixel)); }
vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
`;

export const SCREEN = HEAD + /* glsl */`
uniform vec4 uFrame; // texture → world: scale, offset
out vec2 vUv, vWorld;
void main() {
  vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vWorld = vUv * uFrame.xy + uFrame.zw;
  gl_Position = vec4(vUv * 2. - 1., 0, 1);
}`;

/** The rock as a height field. */
export const HEIGHT = HEAD + NOISE + /* glsl */`
in vec2 vWorld;
uniform float uPixel; // in world units
uniform vec4 uStage;  // a smoother patch: centre, half size
out float height;

// how far away the line f = 0 is, in world units
float away(float f) { return abs(f) / max(length(vec2(dFdx(f), dFdy(f))), 1e-7) * uPixel; }

float beds(vec2 s) { return fbm(vec2(s.x * 1.1, s.y * 5.2) + 50., 3); }
float layers(vec2 s) { return 2.7 * fbm(vec2(s.x * 1.6, s.y * 2.7) + 90., 5) + .9 * beds(s); }

void main() {
  vec2 p = vWorld + vec2(3.7, 1.9);
  vec2 warp = vec2(fbm(p * 1.5 + 7.3, 3), fbm(p * 1.5 + vec2(31.1, 12.9), 3));
  vec2 q = p + .20 * warp;

  // swells, and lumps that meet in creases
  float h = .150 * noise(q * 1.35 + vec2(4.2, 1.7)) + .072 * noise(q * 2.9 + vec2(13.1, 8.4));
  float lump = noise(q * 4.6 + vec2(2.7, 19.3));
  h += .040 * sqrt(lump * lump + .004) + .011 * noise(q * 8.3 + 3.);

  vec2 calm = (vWorld - uStage.xy) / uStage.zw;
  float wild = smoothstep(.55, 1.35, length(calm) + .25 * noise(p * 6.));

  // the bed of the rock dips to the left
  vec2 s = mat2(.956, .292, -.292, .956) * q;
  float bed = beds(s);
  h += .014 * bed;

  // shallow layers that have come off
  float layer = layers(s);
  float worn = wild * smoothstep(-.25, .45, noise(p * 2.1 + 33.));
  float steep = length(vec2(layers(s + vec2(.003, 0)), layers(s + vec2(0, .003))) - layer) / .003; // on the flat an edge would swell to a bead of wax
  h += .0100 * worn * smoothstep(8., 20., steep) * (floor(layer) + smoothstep(0., .07, fract(layer)) - layer);

  // fissures: long ones along the bed, fine ones across
  float jag = .10 * fbm(q * 9. + 5., 3);
  float f1 = noise(vec2(s.x * .75, s.y * 2.1) + vec2(71.3, 40.2) + jag);
  float open1 = wild * smoothstep(-.18, .42, noise(p * 1.9 + 81.));
  float d1 = away(f1);
  h -= .026 * open1 * exp(-d1 / (.0016 + .0052 * open1));
  h += .0075 * open1 * smoothstep(-.03, .03, f1);
  float f2 = noise(vec2(s.x * 3.1, s.y * 1.3) + vec2(15.3, 60.2) + 1.6 * jag);
  float open2 = wild * smoothstep(.05, .5, noise(p * 2.6 + 121.));
  h -= .012 * open2 * exp(-away(f2) / (.0010 + .0022 * open2));

  // pits
  float pocked = wild * smoothstep(-.1, .55, noise(p * 3.3 + 200.));
  vec2 pit = cells(p * 46. + 2. * warp);
  h -= .0036 * pocked * step(.72, pit.y) * (1. - smoothstep(.0, .12 + .55 * fract(pit.y * 9.), pit.x + .22 * noise(p * 90.)));
  pit = cells(p * 104. + 9.);
  h -= .0016 * pocked * step(.4, pit.y) * (1. - smoothstep(.0, .5, pit.x));

  // grain
  float rough = .55 + .45 * smoothstep(-.4, .5, noise(p * 4.1 + 61.));
  h += .0036 * noise(p * 21. + 3.) + rough * (.0016 * noise(p * 47.) + .00085 * fine(TURN * p, 101., uPixel));
  h += rough * (.00042 * fine(p, 210., uPixel) + .00022 * fine(TURN * p, 430., uPixel) + .11 * uPixel * (rand2(gl_FragCoord.xy).x - .5));
  height = h;
}`;

/** Halves the height field; its mipmaps serve for shadows and hollows. */
export const HALVE = HEAD + /* glsl */`
uniform sampler2D uHeight;
out vec4 low;
float at(ivec2 i) { return texelFetch(uHeight, i, 0).r; }
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy) * 2;
  low = vec4((at(i) + at(i + ivec2(1, 0)) + at(i + ivec2(0, 1)) + at(i + 1)) * .25);
}`;

/** Slopes, open sky and grain of every spot. */
export const ROCK = HEAD + NOISE + /* glsl */`
in vec2 vUv, vWorld;
uniform sampler2D uHeight, uLow;
uniform vec2 uSize; // of the wall in world units
uniform float uPixel;
out vec4 rock;
float at(ivec2 i) { return texelFetch(uHeight, clamp(i, ivec2(0), textureSize(uHeight, 0) - 1), 0).r; }
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy);
  float h = at(i);
  vec2 slope = vec2(at(i + ivec2(1, 0)) - at(i - ivec2(1, 0)), at(i + ivec2(0, 1)) - at(i - ivec2(0, 1))) / (2. * uPixel);

  float open = 0., turn = 6.2832 * rand2(vec2(i)).x, texels = float(textureSize(uLow, 0).y) / uSize.y;
  for (int d = 0; d < 7; d++) {
    float a = turn + 6.2832 * float(d) / 7.;
    vec2 dir = vec2(cos(a), sin(a));
    float horizon = 0.;
    for (int k = 0; k < 4; k++) {
      float reach = .0035 * pow(2.6, float(k));
      horizon = max(horizon, (textureLod(uLow, vUv + dir * reach / uSize, max(log2(reach * texels) - 2.6, 0.)).r - h) / reach);
    }
    open += 1. - horizon / sqrt(1. + horizon * horizon);
  }
  open /= 7.;

  float around = 0.;
  for (int d = 0; d < 6; d++) { float a = 1.0472 * float(d); around += textureLod(uLow, vUv + vec2(cos(a), sin(a)) * .006 / uSize, 1.5).r; }
  float grain = clamp(.5 + (h - around / 6.) * 170., 0., 1.);
  slope = slope / (1. + .55 * abs(slope));
  rock = vec4(slope * .25 + .5, open, grain) + (rand2(vec2(i) + 9.).xyxy - .5) / 255.;
}`;

/** The bare stone. */
export const STONE = HEAD + NOISE + /* glsl */`
in vec2 vUv, vWorld;
uniform sampler2D uRock;
out vec4 stone;
void main() {
  vec2 p = vWorld + vec2(3.7, 1.9);
  vec4 rock = texture(uRock, vUv);
  vec2 w = .12 * vec2(fbm(p * 3. + 4., 3), fbm(p * 3. + 14., 3));
  float a = fbm((p + w) * 1.9 + 21., 5), b = fbm((p + w) * vec2(3.1, 5.) + 47., 5), c = fbm(p * 17. + 3., 4);
  vec3 col = mix(srgb(222., 207., 181.), srgb(211., 180., 152.), smoothstep(-.35, .4, a));
  col = mix(col, srgb(192., 182., 164.), .75 * smoothstep(.0, .5, b));
  col = mix(col, srgb(186., 134., 100.), .50 * smoothstep(.12, .55, fbm((p + w) * 4.3 + 75., 5)));
  // water has run down here and left dark and light veils
  float run = fbm(vec2(p.x * 7. + 11. * w.y, p.y * 1.5 + 5. * w.x) + 33., 5);
  col = mix(col, srgb(134., 113., 95.), .42 * smoothstep(.12, .5, run) * smoothstep(-.2, .3, noise(p * 1.7 + 5.)));
  col *= 1. + .22 * c + .10 * noise(p * 130.);
  col *= mix(.50, 1.06, smoothstep(.45, 1., rock.b)) * mix(.80, 1.10, rock.a);
  stone = vec4(sqrt(clamp(col, 0., 1.)), 0.);
}`;

/** One hand, one dancer or one dot, on its own small rectangle. */
export const PATCH = HEAD + /* glsl */`
uniform vec4 uPlace; // x, y, angle, size
uniform vec4 uBox;   // lower left and upper right corner, in sizes
uniform float uSide;
uniform vec4 uWall;  // world → texture: scale, offset
out vec2 vP, vWorld, vUv;
void main() {
  vP = mix(uBox.xy, uBox.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  vec2 r = vec2(vP.x * uSide, vP.y);
  float s = sin(uPlace.z), c = cos(uPlace.z);
  vWorld = uPlace.xy + uPlace.w * vec2(c * r.x - s * r.y, s * r.x + c * r.y);
  vUv = vWorld * uWall.xy + uWall.zw;
  gl_Position = vec4(vUv * 2. - 1., 0, 1);
}`;

const SHAPE = /* glsl */`
uniform vec4 uBone[20];
uniform vec2 uThick[20];
uniform int uBones;
float bone(vec2 p, int i) {
  vec2 a = uBone[i].xy, ab = uBone[i].zw - a, ap = p - a;
  float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-8), 0., 1.);
  return length(ap - ab * t) - mix(uThick[i].x, uThick[i].y, t);
}
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float hand(vec2 p) {
  p.y -= -.46;
  float d = bone(p, 0);
  for (int i = 1; i < 6; i++) d = melt(d, bone(p, i), .07);
  d = melt(d, min(bone(p, 6), bone(p, 7)), .055);
  for (int i = 8; i < 20; i += 3) d = melt(d, min(min(bone(p, i), bone(p, i + 1)), bone(p, i + 2)), .022);
  return d;
}
float person(vec2 p) {
  float d = bone(p, 0);
  for (int i = 1; i < uBones; i++) d = melt(d, bone(p, i), .012);
  return d;
}
`;

/** Pigment. kind 0: blown around a hand, 1: a painted hand pressed on the rock, 2: a drawn person, 3: a dab,
 *  4: blown without a hand, 5: the rock under a hand, wiped */
export const PIGMENT = HEAD + NOISE + SHAPE + /* glsl */`
in vec2 vP, vWorld, vUv;
uniform sampler2D uRock;
uniform vec3 uColor; // square root
uniform float uSeed, uAge, uGrow;
uniform int uKind;
uniform float uPixel, uTexel; // in sizes, and in world units
out vec4 color;

void main() {
  vec4 rock = texture(uRock, vUv);
  vec2 slope = (rock.rg - .5) * 4.;
  float dust = rand2(gl_FragCoord.xy + floor(uSeed) * 7.).x;
  float speck = .5 + .40 * fine(vWorld + uSeed, 420., uTexel) + .34 * fine(vWorld + uSeed, 170., uTexel);
  float grain = clamp(.44 * speck + .26 * dust + .30 * (1. - rock.a), 0., 1.); // powder lies in the pores
  vec2 q = vP + .007 * vec2(noise(vP * 11. + uSeed), noise(vP * 11. + uSeed + 31.)) + .0035 * slope * vec2(1, -1);
  float cover = 0.;

  if (uKind == 0 || uKind == 4) {
    float d = uKind == 0 ? hand(q) : max(length((q - vec2(0., .06)) * vec2(1., .8)) - .24, .004);
    // breath after breath, all around the hand
    float air = 0.;
    for (int i = 0; i < 9; i++) {
      vec2 r = rand2(vec2(uSeed * 17. + float(i), 3.)), k = rand2(vec2(uSeed * 5. + float(i), 11.));
      float a = (float(i) + r.x) * .698;
      vec2 v = (q - vec2(-.02 + cos(a) * .29, .10 + sin(a) * .40)) / (.17 + .15 * r.y);
      air += (.35 + .95 * k.x) * exp(-dot(v, v)) * smoothstep(.0, .4, uGrow * 1.5 - .5 * k.y);
    }
    float out_ = max(d + .035 * noise(q * 5. + uSeed + 7.), 0.);
    air = (.45 + .75 * min(air, 1.4)) * (.95 * exp(-out_ / .085) + .42 * exp(-out_ * out_ / .045));
    air *= smoothstep(-.66, -.16, q.y + .20 * noise(q * 3. + uSeed));
    air *= .80 + .55 * fbm(q * 7. + uSeed * 3., 3);
    air *= clamp(1. + .35 * dot(slope, vec2(.5, .7)), .5, 1.4);
    float soft = mix(.005, .028, smoothstep(-.3, .6, noise(q * 3.7 + uSeed + 51.)));
    float edge = smoothstep(-soft, soft * .6 + uPixel, d);
    air = clamp(air * uGrow, 0., 1.2) * edge;
    cover = smoothstep(grain - .27, grain + .27, air * 1.02 - .05);
    cover = mix(cover, clamp(air, 0., 1.), .22) * smoothstep(.0, .05, air) * (1. - .20 * smoothstep(.25, .75, grain));
    // splashes further out
    vec2 drop = cells(vWorld * 118. + uSeed);
    float wet = step(.88, drop.y) * smoothstep(.015, .12, air) * edge;
    float round_ = .05 + .24 * fract(drop.y * 43.) * fract(drop.y * 97.) + .035 * noise(vWorld * 260.);
    cover = max(cover, wet * (1. - smoothstep(round_, round_ + .09, drop.x)) * .8);
  } else if (uKind == 5) {
    float d = hand(q);
    cover = (1. - smoothstep(-.012, uPixel, d)) * smoothstep(-.60, -.30, q.y) * uGrow * clamp(.86 + .45 * fbm(q * 7. + uSeed, 3), 0., 1.);
  } else if (uKind == 1) {
    float d = hand(q);
    float touch = (1. - smoothstep(-.016, uPixel, d)) * (.62 + .75 * fbm(q * 8. + uSeed, 3));
    touch *= 1. - .75 * exp(-dot((q - vec2(.0, -.12)) * vec2(8., 6.), (q - vec2(.0, -.12)) * vec2(8., 6.)));
    touch *= smoothstep(-.52, -.36, q.y);
    cover = smoothstep(grain - .22, grain + .22, touch);
  } else {
    float d = uKind == 2 ? person(q + .013 * vec2(noise(q * 7. + uSeed), noise(q * 7. + uSeed + 9.))) + .006 * noise(q * 19. + uSeed)
                         : length(q * vec2(1., q.y > 0. ? 1. : .84)) - .46 - .07 * noise(q * 1.7 + uSeed);
    cover = (1. - smoothstep(-uPixel * 1.1, uPixel * 1.1, d)) * smoothstep(grain - .55, grain + .05, (uKind == 2 ? 1.0 : .85) + .3 * noise(q * 7. + uSeed));
  }
  // where the rock has flaked, the paint went with it
  float lost = smoothstep(.10, .34, fbm(vWorld * 7.5 + 11. + uSeed * .13, 5) + .20 * (rock.a - .5));
  cover *= 1. - uAge * .85 * lost;
  vec3 tint = uColor * (1. + .13 * noise(vWorld * 19. + uSeed) + .10 * noise(vWorld * 64. + uSeed) + .16 * (rock.a - .5) + .10 * (dust - .5));
  color = vec4(clamp(tint, 0., 1.), clamp(cover, 0., 1.) * (1. - .30 * uAge) * .96);
}`;

/** Lime that has grown over the old paint. */
export const LIME = HEAD + NOISE + /* glsl */`
in vec2 vUv, vWorld;
uniform sampler2D uRock;
out vec4 lime;
void main() {
  vec2 p = vWorld + vec2(3.7, 1.9);
  vec4 rock = texture(uRock, vUv);
  vec2 w = vec2(fbm(p * 2.2 + 91., 4), fbm(p * 2.2 + 57., 4));
  float veil = fbm(vec2(p.x * 4.8, p.y * 2.1) + 1.9 * w + 12., 6);
  float thick = smoothstep(.20, .62, veil + .16 * (rock.a - .5));
  float crust = smoothstep(.42, .60, fbm(p * 8. + 3. * w + 140., 5) + .15 * rock.a) * smoothstep(.0, .4, noise(p * 2.4 + 44.));
  float a = clamp(.62 * thick + .8 * crust, 0., .85) * (.75 + .25 * rock.b);
  lime = vec4(sqrt(srgb(226., 214., 192.)) * (1. + .05 * noise(p * 60.)), a);
}`;

/** The hands that are awake: how far inside one is, and how near. */
export const AWAKE = HEAD + SHAPE + /* glsl */`
in vec2 vP;
uniform float uGlow;
out vec4 color;
void main() {
  float d = hand(vP);
  float inside = (1. - smoothstep(-.030, .012, d)) * smoothstep(-.80, -.40, vP.y);
  float near = exp(-max(d, 0.) / .10) * smoothstep(.0, .22, .5 - abs(vP.x) * .7) * smoothstep(-.80, -.30, vP.y) * (1. - smoothstep(.60, .86, vP.y));
  color = vec4(inside, near, 0, 0) * uGlow;
}`;

/** Torch, ember and film. */
export const LIGHT = HEAD + /* glsl */`
in vec2 vUv;
uniform sampler2D uLow, uRock, uPaint, uAwake;
uniform vec2 uHalf;     // half the window
uniform vec4 uWall;     // world → texture
uniform vec4 uTorch;    // where it is, and the end of its tail
uniform vec3 uFlame;    // height above the wall, power, tail
uniform vec2 uFire;     // the fire below: x, power
uniform vec2 uEye;
uniform vec3 uText;     // right edge, top, top of the line below
uniform float uTime;
out vec4 color;

float hash(vec2 p) { vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }

vec3 film(vec3 c) { // AgX, after Troy Sobotka
  c = mat3(.842479, .0423282, .0423757, .0784336, .8784686, .0784336, .0792237, .0791661, .879143) * c;
  c = clamp((log2(max(c, 1e-6)) + 12.47393) / 16.5, 0., 1.);
  vec3 c2 = c * c, c4 = c2 * c2;
  c = 15.5 * c4 * c2 - 40.14 * c4 * c + 31.96 * c4 - 6.868 * c2 * c + .4298 * c2 + .1191 * c - .00232;
  c = pow(clamp(c, 0., 1.), vec3(1.32));
  c = max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.08), 0.);
  return clamp(mat3(1.196879, -.0528969, -.0529716, -.0980209, 1.151903, -.0980434, -.0990297, -.0989612, 1.1510737) * c, 0., 1.);
}

void main() {
  vec2 p = (vUv * 2. - 1.) * uHalf + vec2(0, .5);
  vec2 wall = p;
  p += uEye * textureLod(uLow, p * uWall.xy + uWall.zw, 2.).r;
  p = wall + uEye * textureLod(uLow, p * uWall.xy + uWall.zw, 1.).r;
  vec2 uv = p * uWall.xy + uWall.zw;
  float h = textureLod(uLow, uv, 0.).r;
  vec4 rock = texture(uRock, uv);
  vec4 paint = texture(uPaint, uv);
  vec3 stone = paint.rgb * paint.rgb;
  vec2 slope = (rock.rg - .5) * 4.;
  slope = slope / max(1. - .55 * abs(slope), .2);
  vec3 n = normalize(vec3(-slope, 1.));

  // the torch, drawn out along its tail when it moves
  vec2 ab = uTorch.zw - uTorch.xy;
  float t = clamp(dot(p - uTorch.xy, ab) / max(dot(ab, ab), 1e-5), 0., 1.);
  vec3 to = vec3(uTorch.xy + ab * t - p, uFlame.x - h);
  float far2 = dot(to, to), far = sqrt(far2);
  vec3 l = to / far;
  float d2 = dot(to.xy, to.xy);
  float pool = mix(1., uFlame.z, t) / (1. + d2 * 17. + d2 * d2 * 26.);

  float shade = 0., start = hash(gl_FragCoord.xy);
  float end = min(1., .16 / max(to.z, .02)), texel = 1. / (float(textureSize(uLow, 0).y) * uWall.y);
  for (int i = 0; i < 16; i++) {
    float s = (float(i) + start) / 16.; s = s * s * end + .004;
    float over = textureLod(uLow, uv + to.xy * s * uWall.xy, max(log2(.0065 * s / texel), 0.)).r - (h + to.z * s) - .0006 - .0012 * s - .12 * texel;
    shade = max(shade, over / (s * .11 + .0012));
  }
  float lit = (1. - smoothstep(0., 1., shade)) * smoothstep(.30, .86, rock.b);

  float ndl = pow(max(dot(n, l), 1e-4), .8);
  float sky = rock.b;
  vec3 tint = mix(vec3(1., .58, .30), vec3(1., .85, .65), smoothstep(.05, .75, pool));
  vec3 light = tint * uFlame.y * pool * (4.0 * ndl * lit + .26 * sky);

  // the fire on the ground, somewhere below
  vec3 b = vec3(uFire.x - p.x, -.16 - p.y, .26);
  float low = 1. / (1. + dot(b, b) * 1.5);
  b = normalize(b);
  light += vec3(1., .43, .18) * uFire.y * low * low * (max(dot(n, b), 0.) * 1.35 * smoothstep(.30, .9, sky) + .12 * sky);
  light += vec3(.0150, .0112, .0098) * sky;

  // the words stand in the shade, and nothing there gets brighter than they can bear
  vec2 lean = p + (slope * .014 + h * vec2(.9, .6));
  vec2 beyond = max(lean - uText.xy - vec2(-.02, .02), 0.) * vec2(.52, 1.);
  float below = max(lean.y - uText.z, 0.);
  float behind = 1. - (1. - exp(-dot(beyond, beyond) / .016)) * (1. - .92 * exp(-below * below / .011)), words = 1. - .84 * behind;
  light *= words;

  vec3 c = stone * light;

  // hands that pass a word on
  vec2 awake = texture(uAwake, uv).rg * words;
  c += (stone * 1.1 + .10) * vec3(1., .60, .27) * awake.r * sky * .9;
  c += stone * vec3(1., .46, .17) * awake.g * (.25 + .75 * sky) * .16;

  // smoke in the light
  c += vec3(1., .62, .34) * .012 * uFlame.y * pool;

  float glare = words * uFlame.y * pool * 2.4;
  c *= mix(vec3(1.), vec3(1.10, .76, .50), behind * glare / (glare + .10)) / (1. + behind * glare / .062); // only embers

  color = vec4(film(c), 1.);
  float g = hash(gl_FragCoord.xy + fract(uTime) * 61.) + hash(gl_FragCoord.yx + 17. + fract(uTime) * 37.) - 1.;
  color.rgb += g * (.010 + .5 / 255.);
}`;
