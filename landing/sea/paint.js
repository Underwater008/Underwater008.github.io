// How the sea and the sky are painted. The water is laid down in flat dabs, as with a broad brush: the deep, the body, light
// through thin crests, foam, and the path of the light in slivers. On it ride the characters, each of them one stroke: a small
// facet of water that leans a little differently than its neighbours, and so shows another piece of the sky, of the deep or
// of the light.
import { atlasGLSL } from './atlas.js';
import { TONES } from './day.js';
import { wakeGLSL } from './wake.js';

export const EYE = 2.7, EARTH = 2600; // metres: the eye above still water; a small earth brings the horizon near
const NEAR = 0.8, FAR = 1500, DEPTH = `(${((FAR + NEAR) / (FAR - NEAR)).toFixed(6)} * w - ${(2 * FAR * NEAR / (FAR - NEAR)).toFixed(6)})`;
export const RINGS = 10; // so many letters can be heard in the water at once

// First the swell, then the chop: length, height, heading (degrees off the line of sight), sharpness, phase.
export const WAVES = [
  [11, 0.36, 13, 1.5, 0.3],
  [7.1, 0.27, -11, 1.5, 2.1],
  [19, 0.22, 25, 1, 4.0],
  [4.4, 0.17, 22, 1.4, 1.0],
  [2.9, 0.09, -28, 1.3, 5.2],
  [1.9, 0.042, 6, 1, 3.3],
  [1.2, 0.020, -52, 0.8, 0.7],
];
export const NEXT = 3; // this one grows as it comes near: so there is a crest in the foreground at every moment

const common = (noise, crisp) => `#version 300 es
#define NOISE(at) ${noise}
#define CRISP(at) ${crisp}
precision highp float;
precision highp int;
uniform vec3 uTone[${TONES.length}];
${TONES.map((name, i) => `#define ${name} uTone[${i}]`).join('\n')}
uniform vec4 uLamp;  // the sun or the moon on the picture plane: aside, up, radius, how much of the disc is seen
uniform vec4 uAir;   // haze, cloud cover, flatness of the paint, time
uniform vec2 uCloud; // how high above the horizon the clouds begin, and how far the day has carried them
uniform vec4 uWater; // relief, roughness, foam, strength of the path
uniform vec3 uPulse; // a wave of light that runs towards us on the path: how far away, how strong; and how far the light itself flares up
uniform vec4 uFrame; // width, height, horizon (all in CSS pixels), focal length
uniform vec4 uType;  // where the words stand: right edge, lower edge, lower edge of the top line; 1: the light stands beside them, not below
uniform vec2 uStill; // how dark and how light the sky may be there
uniform sampler2D uNoise;
const float EYE = ${EYE.toFixed(2)}, EARTH = ${EARTH.toFixed(1)};

vec3 toScreen(vec3 lab) {
  vec3 lms = vec3(lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z, lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z, lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z);
  vec3 c = mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.7076147010) * (lms * lms * lms);
  c = clamp(c, 0.00001, 1.0);
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 ramp(float t) {
  float n = 6.0, i = floor(t * n), part = t * n - i;
  t = (i + mix(part, smoothstep(0.4, 0.6, part), uAir.z)) / n;
  vec3 c = mix(EDGE, LOW, smoothstep(0.0, 0.12, t));
  c = mix(c, MID, smoothstep(0.10, 0.32, t));
  c = mix(c, HIGH, smoothstep(0.28, 0.58, t));
  return mix(c, TOP, smoothstep(0.52, 1.0, t));
}
// The colour of the sky in one direction, aside and up as on the picture plane.
vec3 skyAt(vec2 at) {
  vec2 off = at - uLamp.xy;
  float near = exp(-off.x * off.x * 2.6);
  vec3 c = ramp(max(at.y, 0.0) / (0.27 + 0.13 * near));
  off *= vec2(3.4, 7.0) / (1.0 + 0.45 * uPulse.z);
  return mix(c, GLOW, (0.8 + 0.2 * uPulse.z) * exp(-dot(off, off)));
}
// How much of the air stands before something this far away.
float hazeAt(float z) { float h = uAir.x; return h * smoothstep(mix(24.0, 3.0, h * h), mix(120.0, 42.0, h), z); }
// How thick the clouds are: long flat bars that crowd together towards the horizon.
float cloudAt(vec2 at) {
  float v = log(max(at.y, 0.0) + 0.04);
  float n = 0.68 * NOISE(vec2(at.x * 0.16 + 0.0003 * uAir.w + uCloud.y, v * 0.42)).x + 0.32 * NOISE(vec2(at.x * 0.5 - 0.0002 * uAir.w + 2.0 * uCloud.y, v * 1.1)).y;
  return n - mix(0.72, 0.36, uAir.y) - 0.25 * (1.0 - smoothstep(uCloud.x - 0.01, uCloud.x + 0.03, at.y)) - 0.5 * smoothstep(0.13, 0.3, at.y) * (1.0 - uAir.y * uAir.y);
}
// Where the words stand the sky keeps still. Every bar of cloud ends in a place of its own.
float wordsAt(vec2 px) {
  float v = log(max(uFrame.z - px.y, 0.0) / uFrame.w + 0.04), wild = NOISE(vec2(0.31, v * 0.9)).w, from = uType.x + (0.01 + 0.26 * wild * wild) * uFrame.x;
  float along = px.x / uFrame.w, end = uType.y + 0.045 * uFrame.w * NOISE(vec2(along * 0.3, 0.21)).x + 0.012 * uFrame.w * NOISE(vec2(along * 1.7, 0.57)).z;
  float beside = (1.0 - smoothstep(from, from + 0.08 * uFrame.x, px.x)) * (1.0 - smoothstep(end, end + 0.014 * uFrame.w, px.y));
  float under = uType.z + 0.10 * uFrame.w * NOISE(vec2(along * 0.4, 0.73)).y;
  return max(beside, 1.0 - smoothstep(under, under + 0.03 * uFrame.w, px.y));
}
`;

const inVertex = common('textureLod(uNoise, at, 0.0)', 'textureLod(uNoise, at, 0.0)'), inFragment = common('texture(uNoise, at)', 'texture(uNoise, at, -1.5)');

const waves = `
uniform vec4 uLens;            // focal length over half the window, middle of the picture, all in clip units
uniform vec4 uWave[${WAVES.length}];  // wave vector, height, phase
uniform vec4 uForm[${WAVES.length}];  // heading, sideways reach, length
uniform float uLift;           // 0: the water that answers only changes the characters, nothing moves
${wakeGLSL}

vec4 project(vec3 p) {
  float w = p.z;
  return vec4(p.x * uLens.x + uLens.z * w, (p.y - w * w / (2.0 * EARTH) - EYE) * uLens.y + uLens.w * w, ${DEPTH}, w);
}

// Where the water carries a point of the still surface, and which way the surface runs there; along0, away0: without the
// small quick waves. stir: how high the water that answers stands here, and how white it is.
vec3 ride(vec2 at, float coarse, out vec3 along, out vec3 away, out vec3 along0, out vec3 away0, out vec2 stir) {
  vec3 p = vec3(at.x, 0.0, at.y);
  along = vec3(1.0, 0.0, 0.0); away = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < ${WAVES.length}; i++) {
    vec4 wave = uWave[i], form = uForm[i];
    float fade = 1.0 - smoothstep(0.35, 0.9, coarse / form.w); // waves too short for these rows would only be noise
    if (i == ${NEXT}) fade *= 1.7 - 0.7 * smoothstep(5.0, 15.0, at.y);
    float angle = dot(wave.xy, at) + wave.w, c = cos(angle) * fade, s = sin(angle) * fade;
    p += vec3(-form.x * form.z * s, wave.z * c, -form.y * form.z * s);
    along += vec3(-form.x * form.z * wave.x * c, -wave.z * wave.x * s, -form.y * form.z * wave.x * c);
    away  += vec3(-form.x * form.z * wave.y * c, -wave.z * wave.y * s, -form.y * form.z * wave.y * c);
    if (i == ${NEXT}) { along0 = along; away0 = away; }
  }
  vec2 slope;
  wakeAt(at, stir, slope);
  p.y += stir.x * at.y * uLift;
  along.y += slope.x * uLift; away.y += slope.y * uLift;
  return p;
}
`;

const paint = `
vec3 toEye(vec3 p) { return normalize(vec3(-p.x, EYE - p.y + p.z * p.z / (2.0 * EARTH), -p.z)); }

// How thin the water is: 1 at the edge of a crest, 0 in the deep. Every wave has its own crest, however low it runs.
float thinAt(float y, float pinch) { return 0.45 * y / uWater.x + 1.15 * (1.0 - pinch); }
// What a facet of water shows. Below its surface: the deep, the body, and light that comes through a thin crest.
// Laid down in flat tones, as with a broad brush.
vec3 insideAt(vec3 n, float thin, float z) {
  float t = smoothstep(-0.7, 0.6, thin) * 4.0, i = floor(t);
  vec3 c = mix(DEEP, BODY, mix(t, i + smoothstep(0.44, 0.56, t - i), 0.85) / 4.0);
  return mix(c, GLASS, (0.5 * smoothstep(0.62, 0.68, thin) + 0.5 * smoothstep(1.0, 1.06, thin)) * smoothstep(0.0, 0.3, -n.z) * (1.0 - 0.8 * smoothstep(9.0, 30.0, z)));
}
// On its surface: a piece of the sky, and how much of it. The farther the water, the more it is sky, and the lower that sky.
vec4 mirrorAt(vec3 n, vec3 v, float z) {
  float c = clamp(dot(n, v), 0.0, 1.0), rough = uWater.y;
  vec3 r = reflect(-v, n);
  float much = pow(1.0 - c, 5.0 * exp(-3.2 * rough)) / (1.0 + 16.0 * rough * sqrt(rough)) * 1.3;
  much = mix(much, 0.9, (0.85 - 1.6 * rough) * smoothstep(6.0, 45.0, z));
  float low = 1.0 - 0.97 * smoothstep(3.0, 11.0, z);
  return vec4(skyAt(vec2(r.x, (max(r.y, 0.0) + 0.3 * rough) * low) / max(r.z, 0.2)), clamp(much, 0.0, 0.92));
}
// How far a facet is from throwing the light at us, as a difference of slopes. Up and down counts less than aside:
// so the path of a low light still reaches our feet, and does not shrink to a thread at the horizon.
vec2 missAt(vec3 n, vec3 v) {
  vec3 h = v + normalize(vec3(uLamp.x, uLamp.y, 1.0));
  return (n.xz / max(n.y, 0.2) - h.xz * vec2(1.0, 0.55) / max(h.y, 0.15)) * vec2(1.0, 0.36);
}
// The dabs of the brush, flat, some rows high and many characters long: a lot between 0 and 1. text: column, and height in dabs.
float dabAt(vec2 text) {
  return 0.6 * CRISP(text * vec2(0.0046, 1.0) + vec2(0.004 * uAir.w, 0.0)).z + 0.4 * CRISP(text * vec2(0.012, 2.25) - vec2(0.005 * uAir.w, 0.0)).y;
}
// The ground of the path: embers, and in the middle of them flames. It lies on the water in slivers, a row or two high.
float sliverAt(vec2 text) { return 0.62 * CRISP(text * vec2(0.0085, 3.7) + vec2(0.006 * uAir.w, 0.2)).y + 0.38 * CRISP(text * vec2(0.021, 7.9) - vec2(0.007 * uAir.w, 0.0)).x; }
vec2 pathAt(vec3 n, vec3 v, float sliver, float edge) {
  vec2 miss = missAt(n, v);
  float light = min(uWater.w, 1.0) * exp(-dot(miss, miss) / (2.0 * 0.021));
  return smoothstep(sliver - edge, sliver + edge, vec2(0.93 * light, 1.12 * light - 0.42));
}
`;

const surfaceVertex = `${inVertex}${waves}
layout(location = 0) in vec3 aPlace; // x, z, distance to the next row of characters
layout(location = 1) in vec2 aText;  // column of the character that stands here, and height in dabs of the brush
out vec3 vAt; out vec3 vNormal; out float vPinch; out float vTorn; out vec2 vText;
void main() {
  vec3 along, away, along0, away0; vec2 stir;
  vAt = ride(aPlace.xy, aPlace.z, along, away, along0, away0, stir);
  vTorn = stir.y;
  vNormal = normalize(cross(away, along));
  vPinch = along.x * away.z - along.z * away.x;
  vText = aText;
  gl_Position = project(vAt);
}`;
const surfaceFragment = `${inFragment}${paint}
in vec3 vAt; in vec3 vNormal; in float vPinch; in float vTorn; in vec2 vText;
out vec4 colour;
void main() {
  vec3 v = toEye(vAt);
  vec4 brush = texture(uNoise, vAt.xz * vec2(0.05, 0.16));
  vec3 n = normalize(vNormal + vec3(brush.x - 0.5, 0.0, brush.y - 0.5) * 1.1 * uWater.y);
  vec4 mirror = mirrorAt(n, v, vAt.z);
  // Far away a wave is no hill: thin slivers of every tone lie across it, few of them sky.
  float far = smoothstep(3.0, 9.0, vAt.z), other = 0.35 * CRISP(vText * vec2(0.0061, 1.2) + vec2(0.006 * uAir.w, 0.37)).x + 0.65 * CRISP(vText * vec2(0.011, 5.3) + vec2(0.008 * uAir.w, 0.11)).z, thinly = 0.012 + 0.7 * fwidth(other);
  vec3 skin = mix(mix(mirror.rgb - vec3(0.09, 0.0, 0.0), FAR, 0.35), mix(FAR, mirror.rgb - vec3(0.05, 0.0, 0.0), 0.42 * smoothstep(0.59 - thinly, 0.59 + thinly, other)), far);
  float dab = dabAt(vText), edge = 0.012 + 0.7 * fwidth(dab), shows = smoothstep(dab - edge, dab + edge, 0.02 + 1.05 * mix(mirror.a, 0.3 + 0.5 * mirror.a, far));
  vec3 c = mix(insideAt(n, thinAt(vAt.y, vPinch) + 1.2 * (dab - 0.5), vAt.z), skin, mix(max(0.4 * mirror.a, 0.6 * smoothstep(7.0, 32.0, vAt.z)), mix(0.62, 0.95, far), shows));
  float sliver = sliverAt(vText);
  vec2 path = pathAt(n, v, sliver, 0.02 + 0.7 * fwidth(sliver));
  c = mix(c, mix(c, EMBER, 0.8) - vec3(0.04, 0.0, 0.0), 0.9 * path.x);
  c = mix(c, mix(EMBER, FLAME, 0.7) - vec3(0.05, 0.0, 0.0), 0.85 * path.y);
  c.x -= 0.03 - (brush.z - 0.5) * 0.04;
  float streak = CRISP(vText * vec2(0.009, 1.9) + vec2(0.5, 0.008 * uAir.w)).w; // a storm draws its foam out into veins
  float froth = vPinch + 0.9 * (texture(uNoise, vAt.xz * vec2(0.13, 0.34)).w - 0.5) + 1.0 - uWater.z - 0.45 * (streak - 0.5) - vTorn * (0.35 + 1.1 * streak);
  c = mix(c, SHADE - vec3(0.06, 0.0, 0.0), 0.75 * smoothstep(0.86, 1.05, uWater.z) * smoothstep(0.58, 0.58 + 2.0 * edge, streak + 0.16 * (0.75 - froth)));
  c = mix(c, SHADE - vec3(0.05, 0.0, 0.0), 0.8 * (1.0 - smoothstep(0.49, 0.52, froth)));
  c = mix(c, mix(SHADE, FOAM, 0.55), 0.85 * (1.0 - smoothstep(0.33, 0.36, froth)));
  c = mix(c, EDGE, hazeAt(vAt.z));
  colour = vec4(toScreen(c), 1.0);
}`;

const rowsVertex = `${inVertex}${waves}${paint}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aGlyph; // x, z, size, distance to the next row
layout(location = 2) in float aRow;  // height in dabs of the brush
uniform vec4 uRing[${RINGS}];  // letters that fell in: where, aside and ln away, how far their ring has come, and which
uniform float uHeard[${RINGS}]; // how loud each of them still is
out vec2 vCell;
flat out vec2 vInk; // how much thinner the stroke is while the brush lifts, weight
flat out vec4 vTone;
${atlasGLSL}

// Out of a flowing number the character next to it. Halfway between two the brush lifts: the stroke grows thin, changes, and comes back.
float settle(float state, inout float down) { float cell = floor(state + 0.5); down = min(down, 1.0 - smoothstep(0.38, 0.5, abs(state - cell))); return cell; }
float hash(int n) { uint h = uint(n) * 2654435761u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return float(h >> 8) / 16777216.0; }

void main() {
  vec3 along, away, along0, away0; vec2 stir;
  float step_ = aGlyph.w, seed = hash(gl_InstanceID), odd = fract(seed * 13.0), time = uAir.w;
  vec3 p = ride(aGlyph.xy, step_, along, away, along0, away0, stir);
  vec3 normal = normalize(cross(away, along)), v = toEye(p);
  float pixels = aGlyph.z * uFrame.w / p.z, fine = 1.0 - smoothstep(6.0, 15.0, pixels);

  // This stroke is its own small facet. Neighbours in a row lean alike, a few characters long, and change their mind slowly.
  float row = fract(aGlyph.y * 3.17), place = aGlyph.x / aGlyph.z * 0.021;
  vec4 one = textureLod(uNoise, vec2(place + 0.011 * time, row), 0.0), two = textureLod(uNoise, vec2(place * 1.13 - 0.009 * time, row + 0.41), 0.0);
  vec2 lean = (one.xy + two.zw - 1.0) * 3.2 + (vec2(seed, odd) - 0.5) * 0.6;
  vec3 facet = normalize(normal + vec3(lean.x, 0.0, lean.y) * uWater.y);

  float pinch = along.x * away.z - along.z * away.x, thin = thinAt(p.y, pinch);
  // A painter does not mix the sky into the water, he sets one next to the other: this stroke shows either.
  vec4 mirror = mirrorAt(facet, v, 0.45 * p.z); // a higher sky than the ground under it, so that the two differ
  float dice = clamp(0.5 + 0.9 * (one.z + two.x - 1.0) + 0.35 * (odd - 0.5), 0.0, 1.0);
  float shows = smoothstep(dice - 0.12, dice + 0.12, 0.12 + 0.95 * sqrt(mirror.a));
  vec3 inside = insideAt(facet, thin + 0.4 * lean.y, p.z);
  inside.x += 0.05 + 0.03 * lean.x;
  vec3 tone = mix(inside, mirror.rgb, shows);
  tone = mix(tone, BAR, shows * smoothstep(0.62, 0.7, two.y) * 0.8);
  tone.yz *= 1.12;

  // The light: broken on the facets that happen to be held right.
  float sliver = sliverAt(vec2(aGlyph.x / (0.6 * aGlyph.z), aRow));
  vec2 miss = missAt(facet, v), calm_ = missAt(normal, v), path = pathAt(normal, v, sliver, 0.05);
  float in_ = exp(-dot(calm_, calm_) / (2.0 * 0.018));
  float glint = min(uWater.w, 1.3) * exp(-dot(miss, miss) / (2.0 * 0.022)) * smoothstep(0.02, 0.25, in_);
  float behind = log(p.z / uPulse.x), pulse = uPulse.y * exp(-9.0 * behind * behind) * in_;
  glint = max(max(glint, 0.45 * path.x), pulse * (0.6 + 0.4 * odd)); // no stroke stays dark on the ground of the path
  float heat = glint * (0.35 + 0.6 * in_) + 0.22 * lean.x + 0.5 * pulse + 0.3 * fine * in_ + 0.16 * path.x + 0.2 * path.y;
  vec3 fire = mix(mix(EMBER, FLAME, smoothstep(0.15, 0.4, heat)), HEART, smoothstep(0.58, 0.82, heat));
  float lit = smoothstep(0.12, 0.35, glint);
  tone = mix(tone, fire, lit);

  float froth = pinch + 0.9 * (textureLod(uNoise, p.xz * vec2(0.13, 0.34), 0.0).w - 0.5) + 1.0 - uWater.z - 1.3 * stir.y;
  float foam = 1.0 - smoothstep(0.5, 0.62, froth + 0.2 * (odd - 0.5));
  tone = mix(tone, mix(FOAM, SHADE, smoothstep(0.3, 0.55, froth + 0.3 * lean.x)), foam);

  // What the water does here decides the character: a face turned to us is dark and nearly empty,
  // backs and crests gather the lines, foam and light take the heavy ones. The colour may flash with every ripple,
  // the character follows the slow swell: so nothing runs through the alphabet in the blink of an eye.
  vec3 normal0 = normalize(cross(away0, along0)), facet0 = normalize(normal0 + vec3(lean.x, 0.0, lean.y) * uWater.y);
  vec2 miss0 = missAt(facet0, v), calm0 = missAt(normal0, v);
  float pinch0 = along0.x * away0.z - along0.z * away0.x, in0 = exp(-dot(calm0, calm0) / (2.0 * 0.018));
  float glow = min(uWater.w, 1.3) * exp(-dot(miss0, miss0) / (2.0 * 0.03)) * smoothstep(0.0, 0.3, in0);
  glow = max(max(glow, 0.45 * pathAt(normal0, v, sliver, 0.12).x), pulse * (0.6 + 0.4 * odd));
  float gust = sin(dot(aGlyph.xy, vec2(0.62, 0.41)) + 0.31 * time) * sin(dot(aGlyph.xy, vec2(-0.37, 0.83)) - 0.23 * time);
  float steep = length(vec2(along0.y, away0.y)), crest = smoothstep(0.3, 0.9, thinAt(p.y, pinch0)), face = smoothstep(0.02, 0.3, -normal0.z);
  float risen = smoothstep(0.001, 0.008, stir.x), sunk = smoothstep(0.001, 0.008, -stir.x);
  float state = 2.5 + 2.0 * smoothstep(0.04, 0.28, steep) * (1.0 - 0.3 * face * (1.0 - crest)) + 1.8 * crest + 1.2 * gust + 1.4 * lean.y;
  state = max(state, 1.0 + (4.3 + 3.3 * odd * odd * glow) * glow);
  state = mix(max(state, 1.0 + 4.6 * risen), 1.0, 0.8 * sunk);
  state = clamp(state + (seed - 0.5) * 1.5, 1.0, 8.0);
  state = max(state, 1.0 + 1.6 * fine); // far away no single dots

  // Half lying, half standing, and never taller than the room to the next row allows.
  vec3 right = normalize(along), up = normalize(vec3(0.0, 1.0, 0.0) + normalize(away));
  vec4 here = project(p), next = project(p + away * step_), top = project(p + up * aGlyph.z);
  float room = (next.y / next.w - here.y / here.w) / max(top.y / top.w - here.y / here.w, 1e-5);

  float down = 1.0, foamy = froth + 0.65 * (pinch0 - pinch) + 0.2 * (odd - 0.5), high = 2.3, cell;
  if (foamy < 0.58) cell = 7.0 + step(0.55, odd); // foam is # and @
  else cell = settle(state, down);
  down = min(down, smoothstep(0.0, 0.07, abs(foamy - 0.58)));
  if (cell > 5.0) { // where the rows crowd together, only flat characters lie
    float tight = 0.2 + 0.2 * seed; // not all at the same moment
    down = min(down, smoothstep(0.0, 0.05, abs(room - tight)));
    if (room < tight) cell = 4.0 + step(0.3, odd);
  }
  if (cell == 1.0 && fract(seed * 7.0) < 0.5) cell = 0.0; // still water is . and ·
  if (cell > 6.0) high = cell == 7.0 ? 1.5 : 1.15; // the tall ones fill their row and leave the next one alone

  // A letter that fell in runs through the rows: where its ring passes, they all say the same. Only where there is room to read it.
  float told = 0.0, what = 0.0;
  vec2 cellAt = vec2(aGlyph.x / aGlyph.y, log(aGlyph.y)), cellOf = vec2(0.6 * aGlyph.z, step_) / aGlyph.y;
  for (int i = 0; i < ${RINGS}; i++) {
    vec2 to = abs(cellAt - uRing[i].xy);
    float far = length(to) + 1e-4, half_ = 0.5 * max(cellOf.x * to.x, cellOf.y * to.y) / far; // a line one character thick
    float now = uHeard[i] * (1.0 - smoothstep(0.95, 1.15, abs(far - uRing[i].z) / half_));
    if (now > told) { told = now; what = uRing[i].w; }
  }
  told *= smoothstep(0.24, 0.42, room);
  if (told > 0.4) { cell = what; high = 2.1; down = 1.0; }
  down = min(down, smoothstep(0.0, 0.2, abs(told - 0.4)));
  tone = mix(tone, mix(FOAM, HEART, 0.5), 0.92 * smoothstep(0.1, 0.7, told));

  float squash = clamp(high * room, 0.36, 1.0);
  up *= squash;
  bool ringed = cell == 8.0; // an @ would lose its ring first and be an a: it fades instead
  vInk.x = (ringed ? 0.04 : 0.25) * (1.0 - down);
  vInk.y = clamp(0.55 + 0.45 * max(lit * glint, foam) + 0.3 * crest + 0.3 * shows + 0.6 * fine + 0.9 * (1.0 - squash), 0.0, 1.0);
  vInk.y = mix(vInk.y, 0.6, told);

  tone = mix(tone, EDGE, hazeAt(p.z) * (1.0 - 0.5 * lit));
  vTone = vec4(toScreen(tone), smoothstep(0.0, 0.3 * v.y, dot(normal, v)) * (ringed ? down : min(1.0, 4.0 * down))); // it is gone before a crest can hide it at one blow

  float reach = aGlyph.z * CELL_EM * 0.5 * (1.0 + 0.2 * risen);
  vec4 at = project(p + (right * aCorner.x + up * aCorner.y) * reach);
  float w = max(p.z - aGlyph.z * 0.5 - step_ * 0.5, 1.0); // as deep as its middle, and a little before the water
  at.z = ${DEPTH} / w * at.w;
  gl_Position = at;
  vCell = inCell(aCorner, cell);
}`;

// Letters in the air: always upright to us, sunk where the water stands before them.
const lettersVertex = `${inVertex}${waves}
uniform vec3 uInk;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aPlace; // x, y, z, size
layout(location = 2) in vec4 aGlyph; // character, turn, weight, strength
out vec2 vCell;
flat out vec2 vInk; flat out vec4 vTone;
${atlasGLSL}
void main() {
  float c = cos(aGlyph.y), s = sin(aGlyph.y);
  vec2 corner = mat2(c, s, -s, c) * aCorner * aPlace.w * CELL_EM * 0.5;
  gl_Position = project(aPlace.xyz + vec3(corner, 0.0));
  vCell = inCell(aCorner, aGlyph.x);
  vInk = vec2(0.0, aGlyph.z);
  vec4 middle = project(aPlace.xyz);
  float over = (0.5 - 0.5 * middle.y / middle.w) * uFrame.y - uFrame.z; // over the sky a letter is ink, over the water it is light
  vTone = vec4(toScreen(mix(uInk, mix(FOAM, HEART, 0.5), smoothstep(-0.02, 0.09, over / uFrame.w))), aGlyph.w);
}`;

const inkFragment = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
in vec2 vCell;
flat in vec2 vInk;
flat in vec4 vTone;
out vec4 colour;
${atlasGLSL}
void main() {
  float field = fieldAt(uAtlas, vCell, vInk.y) - vInk.x;
  float cover = clamp((field - 0.5) / max(fwidth(field), 0.001) + 0.5, 0.0, 1.0) * vTone.a;
  colour = vec4(vTone.rgb * cover, cover);
}`;

// A few quiet rows of characters in the clouds.
const cloudVertex = `${inVertex}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aPlace; // aside, up (as on the picture plane), size in CSS pixels
out vec2 vCell;
flat out vec2 vInk; flat out vec4 vTone;
${atlasGLSL}
void main() {
  vec2 at = aPlace.xy, off = at - uLamp.xy, px = vec2(0.5 * uFrame.x + at.x * uFrame.w, uFrame.z - at.y * uFrame.w);
  float thick = cloudAt(at), odd = fract(float(gl_InstanceID) * 0.61803);
  float towards = thick - cloudAt(at + normalize(vec2(-off.x, abs(off.y) + 0.05)) * vec2(0.05, 0.012));
  float rim = smoothstep(0.0, 0.05, towards) * (0.25 + 0.75 * exp(-dot(off, off) / 0.12));
  float state = clamp(2.0 + 30.0 * thick + 1.2 * (odd - 0.5), 1.0, 5.0), cell = floor(state + 0.5);
  float lifted = smoothstep(0.4, 0.5, abs(state - cell));
  vInk = vec2(0.25 * lifted, 0.45);
  vec3 tone = mix(BAR, RIM, clamp(rim + 0.45, 0.0, 1.0));
  vTone = vec4(toScreen(tone), smoothstep(-0.03, 0.0, thick) * (1.0 - smoothstep(0.03, 0.10, thick)) * smoothstep(0.0, 0.015, at.y) * (1.0 - wordsAt(px)) * 0.85 * min(1.0, 4.0 - 4.0 * lifted));
  vec2 corner = px + aCorner * aPlace.z * CELL_EM * 0.5 * vec2(1.0, -1.0);
  gl_Position = vec4(corner / uFrame.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.99998, 1.0);
  vCell = inCell(aCorner, cell);
}`;

const skyVertex = `#version 300 es
layout(location = 0) in vec2 aCorner;
out vec2 vAt; // CSS pixels from the upper left
uniform highp vec4 uFrame;
void main() {
  vAt = (aCorner * vec2(0.5, -0.5) + 0.5) * uFrame.xy;
  gl_Position = vec4(aCorner, 0.99999, 1.0);
}`;
const skyFragment = `${inFragment}
in vec2 vAt;
out vec4 colour;
void main() {
  float f = uFrame.w;
  vec2 at = vec2(vAt.x - 0.5 * uFrame.x, uFrame.z - vAt.y) / f;
  vec4 brush = texture(uNoise, vec2(at.x * 0.22, at.y * 1.9));
  vec3 c = skyAt(at + vec2(0.0, (brush.x - 0.5) * 0.10 * smoothstep(0.0, 0.05, at.y)));

  vec2 off = (at - uLamp.xy) * f;
  float px = fwidth(vAt.x);
  float disc = clamp((uLamp.z * f - length(off)) / px + 0.5, 0.0, 1.0) * uLamp.w * smoothstep(-0.02, 0.03, at.y);
  c = mix(c, DISC, disc);

  float thick = cloudAt(at), soft = mix(0.05, 0.008, uAir.z);
  float cloud = smoothstep(-soft, soft, thick) * smoothstep(0.002, 0.012, at.y);
  float towards = thick - cloudAt(at + normalize(vec2(-off.x, abs(off.y) + 0.05 * f)) * vec2(0.05, 0.012)); // thinner on the side of the light
  float rim = smoothstep(0.0, 0.05, towards) * (0.25 + 0.75 * exp(-dot(off, off) / (f * f * 0.12)));
  float words = wordsAt(vAt);
  c = mix(c, mix(BAR, RIM, rim), 0.92 * cloud * (1.0 - words));

  c.x += (brush.z - 0.5) * 0.02;
  float held = clamp(c.x, uStill.x, uStill.y), less = min(1.0, held / c.x); // what has to be darker is a bank of cloud: orange must not turn brown
  words *= min(1.0, 1.0 - uType.w * (1.08 * exp(1.1 - 1.1 * max(1.0, length(off) / (uLamp.z * f))) - 0.08)); // but not the light beside them, nor the air close to it
  c = mix(c, vec3(held, mix(c.yz * less, BAR.yz, min(1.0, 2.5 - 2.5 * less))), words);
  if (at.y < 0.0) c = mix(mix(DEEP, BODY, 0.4), EDGE, at.y > -0.02 ? uAir.x : 0.0); // the thin line of the horizon, and what is seen where a wave lifts the near edge of the sea
  colour = vec4(toScreen(c), 1.0);
}`;

/** What draws each part of the picture: how it is placed, and how it is painted. */
export const shaders = {
  surface: [surfaceVertex, surfaceFragment], sky: [skyVertex, skyFragment],
  clouds: [cloudVertex, inkFragment], rows: [rowsVertex, inkFragment], letters: [lettersVertex, inkFragment],
};
