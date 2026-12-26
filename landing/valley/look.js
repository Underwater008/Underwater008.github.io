// One light, one air and one film for everything in the valley, taken from the painting (../bake/render.cpp, works/painting.glsl.js).
// three.js axes: x right, y up, the valley opens towards -z. Metres.
//
// Every material is a ShaderMaterial with { uniforms: { ...shared, own: … } }, starts its fragment shader with `look`, works in
// linear light and ends with   gl_FragColor = vec4(finish(throughAir(scanned(colour, cameraPosition, vWorld, 0.), cameraPosition, vWorld)), alpha);
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat, Vector3, Vector4 } from 'three';

export const FIRES = 9; // seven works, the one far away, and one to spare

/** Four seamless tiles of soft noise, the same as in the painting: mist, clouds, wind on the water. */
function softNoise() {
  const N = 256, sum = new Float32Array(N * N * 4), turn = new Float32Array(512), perm = new Uint8Array(512); let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mix = (a, b, t) => a + (b - a) * t, fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = (random() * (i + 1)) | 0, t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) { perm[i + 256] = perm[i]; turn[i] = Math.cos(i * 2.399963); turn[i + 256] = Math.sin(i * 2.399963); }
  [[4, 5, 11], [6, 5, 57], [5, 4, 101], [22, 2, 163]].forEach(([base, octaves, salt], c) => {
    let whole = 0; for (let o = 0; o < octaves; o++) whole += .5 ** o;
    for (let o = 0; o < octaves; o++) {
      const cells = base << o, amp = .5 ** o / whole * .72;
      for (let y = 0; y < N; y++) {
        const v = y / N * cells, j = v | 0, fv = v - j, wv = fade(fv), j0 = perm[(j % cells + salt + o * 13) & 255], j1 = perm[((j + 1) % cells + salt + o * 13) & 255];
        for (let x = 0; x < N; x++) {
          const h = x / N * cells, i = h | 0, fh = h - i, wh = fade(fh), i1 = (i + 1) % cells, a = perm[j0 + i % 256], b = perm[j0 + i1], d = perm[j1 + i % 256], e = perm[j1 + i1];
          sum[(y * N + x) * 4 + c] += amp * mix(mix(turn[a] * fh + turn[a + 256] * fv, turn[b] * (fh - 1) + turn[b + 256] * fv, wh), mix(turn[d] * fh + turn[d + 256] * (fv - 1), turn[e] * (fh - 1) + turn[e + 256] * (fv - 1), wh), wv);
        }
      }
    }
  });
  const data = new Uint16Array(sum.length); for (let i = 0; i < sum.length; i++) data[i] = DataUtils.toHalfFloat(Math.min(1, Math.max(0, sum[i] + .5)));
  const t = new DataTexture(data, N, N, RGBAFormat, HalfFloatType); t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
  return t;
}

/** The same objects in every material: one change reaches all of them. */
export const shared = {
  uTime: { value: 0 },
  uDrift: { value: 0 }, // metres the mist and the clouds have moved so far
  uRain: { value: 1 },  // 1 as in the painting, 0 none
  uClear: { value: 0 }, // 0 as in the painting, 1 the cloud lets some light through
  uAway: { value: 0 },  // 0 at the eye of the painting, 1 everywhere else: there the air has more depth, and mist lies in the valley beside the spur
  uBright: { value: 1 }, // how far the lens is open: 1 for the painting, wider where the picture is full of black rock
  uNoise: { value: softNoise() },
  uWind: { value: new Vector3(.8, .6, .35) }, // direction over the ground (x, z), and how strong it blows right now (0..1)
  uFires: { value: Array.from({ length: FIRES }, () => new Vector4(0, -1e4, 0, 0)) }, // where the flame stands, and its power: 0 out, 1 a good fire
  uScan: { value: [new Vector4(0, 0, -1, 0), new Vector4(0, 0, -1, 0)] }, // the last two scans: where they went out (x, z), seconds since then (below 0: none), strength
};

/** Seconds until the ring of a scan has come this far: a stride near the person, then a leap over the plain. */
export const arrival = (d) => .9 * (1 - Math.exp(-d / 30)) + 1.25 * Math.log(1 + d / 1400);

let next = 0;
/** Sends a ring out over the land. */
export function scan(x, z, strength = 1) { shared.uScan.value[next].set(x, z, 0, strength); next = 1 - next; }
/** Lets the scans run; whoever owns the clock calls it once per step. */
export function runScans(dt) { for (const it of shared.uScan.value) if (it.z >= 0 && (it.z += dt) > 8) it.z = -1; }

/** Falling edges for shaders without `look`. */
export const ramp = /* glsl */`// smoothstep that may also fall: with edges the other way round the one of the language is undefined
float ramp(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
vec2 ramp(float a, float b, vec2 x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
vec3 ramp(float a, float b, vec3 x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
#define smoothstep ramp
`;

export const look = /* glsl */`
uniform float uTime, uDrift, uRain, uClear, uAway, uBright;
uniform sampler2D uNoise;
uniform vec3 uWind;
uniform vec4 uFires[${FIRES}];
uniform vec4 uScan[2];

${ramp}
const vec3 KEY = vec3(.70105, .58421, -.40894); // towards the bright place in the clouds: right, behind the far ridges
const vec3 WARM = vec3(1., .36, .09);           // light of a fire

/** What the white sky sends from direction d. */
vec3 skyFrom(vec3 d) {
  float up = max(d.y, 0.), k = max(dot(d, KEY), 0.), k2 = k * k, k4 = k2 * k2;
  return vec3(.66, .72, .78) * (.62 + .38 * up) + vec3(1., .985, .94) * (1.15 * k4 * k4 * k + .30 * k2 * sqrt(k)) + uClear * vec3(.9, .74, .46) * k4 * k4;
}

/** Its light on a surface with normal n that sees the whole sky; multiply with how much of it is really seen, and with the colour. */
vec3 daylight(vec3 n) {
  vec3 e = vec3(.3608, .3837, .4038) + vec3(.3907, .4153, .4369) * n.y - vec3(.0640, .0630, .0601) * n.z + vec3(.1096, .1080, .1031) * n.x
    + vec3(.0995, .0980, .0936) * n.x * n.y - vec3(.0581, .0572, .0546) * n.y * n.z - vec3(.0146, .0149, .0149) * (3. * n.z * n.z - 1.)
    - vec3(.0603, .0594, .0567) * n.x * n.z - vec3(.0096, .0110, .0126) * (n.x * n.x - n.y * n.y);
  return max(e, 0.) + vec3(.012, .013, .014) + uClear * vec3(.50, .42, .28) * max(dot(n, KEY), 0.);
}

/** Light of the fires on a point; multiply with the colour. */
vec3 fireLight(vec3 p, vec3 n) {
  float sum = 0.;
  for (int i = 0; i < ${FIRES}; i++) {
    vec3 to = uFires[i].xyz - p; float q = dot(to, to); if (uFires[i].w <= 0. || q > 2500.) continue;
    sum += uFires[i].w * (.25 + .75 * max(dot(n, to) / sqrt(q + 1e-4), 0.)) * 9. / (1.5 + q) * smoothstep(2500., 900., q);
  }
  return WARM * sum;
}

/** The sky as one sees it: the under side of the clouds, a low ceiling, brighter on the right behind the ridges. */
vec3 skySeen(vec3 d) {
  float h = max(length(d.xz), 1e-4), el = degrees(atan(d.y, h)), up = max(el + 1., 0.);
  vec3 c = mix(vec3(.82, .862, .89), vec3(.47, .525, .57), 1. - exp(-up * up / 420.));
  vec2 p = vec2(d.x, -d.z) / (h * max(-d.z / h, .64)) / tan(radians(clamp(up + 3., 3., 89.))) * .055 + uDrift * vec2(.00012, .00005);
  float n = texture(uNoise, p * vec2(1., .8)).r * .6 + texture(uNoise, p * 2.7 + .3).g * .4;
  c *= 1. + (n - .5) * .46 * smoothstep(1., 12., up);
  if (d.z > 0. && el < 11. && el > -3.) { // behind the eye of the painting nothing was painted: two ridges far off in the mist
    float side = d.x / h, open = smoothstep(.10, .40, d.z / h), a = 1.2 + 11. * (texture(uNoise, vec2(side * .40 + .13, .31)).g * .8 + texture(uNoise, vec2(side * 1.7, .77)).b * .2 - .32), b = .2 + 9. * (texture(uNoise, vec2(side * .62 + .57, .12)).g * .75 + texture(uNoise, vec2(side * 2.6, .43)).b * .25 - .34);
    c = mix(c, mix(vec3(.80, .84, .87), vec3(.56, .615, .655), smoothstep(-.5, 5., el)), open * .62 * smoothstep(.05, -.05, el - a)); c = mix(c, mix(vec3(.79, .83, .86), vec3(.40, .45, .49), smoothstep(-.3, 4., el)), open * .70 * smoothstep(.05, -.05, el - b));
  }
  vec2 q = vec2(degrees(atan(d.x, -d.z)) - 33., el - 13.);
  c += vec3(.10, .095, .08) * exp(-dot(q, q) / 500.); if (uClear <= 0.) return c;
  float k = max(dot(d, KEY), 0.); // the cover breaks up: some blue behind it, and light from the right
  return mix(c, vec3(.40, .53, .68), uClear * .62 * smoothstep(.50, .66, n) * smoothstep(3., 14., up)) + uClear * vec3(.42, .33, .18) * pow(k, 7.);
}

/** The colour of the air in a direction. */
vec3 airIn(vec3 d) { float el = degrees(asin(clamp(d.y, -1., 1.))); return mix(vec3(.60, .655, .70), vec3(.70, .75, .785), exp(-max(el + 1., 0.) / 5.)); }

/** Banks of mist: sheets standing in rings around the eye of the painting, between the ridges, each only in front of what is farther away.
    From other places one sees them move past each other; what is close to the eye thins out. rgb: their light, a: what is left of the land. */
vec4 mist(vec3 eye, vec3 p) {
  const float D[6] = float[6](760., 2050., 2900., 4200., 5700., 8300.), H[6] = float[6](95., 85., 190., 330., 520., 850.), K[6] = float[6](.42, .50, .55, .74, .82, .86);
  vec2 to = p.xz - eye.xz; float r = max(length(to), 1e-3), slope = (p.y - eye.y) / r, b = dot(eye.xz, to) / r, ee = dot(eye.xz, eye.xz); vec4 sum = vec4(0., 0., 0., 1.);
  for (int i = 0; i < 6; i++) {
    float c = ee - D[i] * D[i], q = b * b - c; if (q <= 0.) continue;
    float t = c > 0. ? -b - sqrt(q) : -b + sqrt(q); if (t < 60.) continue;
    float y = eye.y + slope * t, behind = smoothstep(.72, i < 3 ? 1.75 : 1.2, r / t) * smoothstep(60., 620., t); if (behind <= 0. || y > H[i] * 1.6 || y < -60.) continue;
    vec2 at = eye.xz + to / r * t; float az = atan(at.x, -at.y), x = D[i] * az, k = float(i), L = 900. + D[i] * .42;
    float n = texture(uNoise, vec2((x - uDrift * (.9 + .1 * k)) / L + k * .37, y / (L * .42) + k * .21 + uTime * .0016)).r * .62
            + texture(uNoise, vec2((x - uDrift * 1.5) / (L * .36) + k * .13, y / (L * .19) - uTime * .003)).g * .38;
    n = mix(n, .5, smoothstep(2.3, 2.9, abs(az)));
    float m = K[i] * smoothstep(.12, .92, n + .80 * (1. - max(y, 0.) / H[i]) - .42) * behind * mix(.45, 1., smoothstep(-20., 45., y));
    if (i == 0) m *= smoothstep(-.157, -.262, az);
    m *= 1. - .30 * uClear; sum.rgb += sum.a * m * mix(vec3(.66, .715, .755), vec3(.80, .84, .87), smoothstep(.25, .75, n) * .7 + .3 * k / 5.); sum.a *= 1. - m;
  }
  return sum;
}

/** Low mist over the plain: veils that drift past each other, only for those who have come down to them. */
vec4 veil(vec3 eye, vec3 p, float r) {
  float low = smoothstep(90., 16., eye.y); vec4 sum = vec4(0., 0., 0., 1.); if (low <= 0. || r < 70.) return sum;
  const float T[3] = float[3](75., 210., 560.); vec3 d = (p - eye) / r;
  for (int i = 0; i < 3; i++) {
    float t = T[i], y = eye.y + d.y * t, behind = smoothstep(.95, 2.1, r / t); if (behind <= 0. || y > 60.) continue;
    vec2 at = eye.xz + d.xz * t - uDrift * vec2(.55, .24) * (.35 + .1 * float(i)); float high = 5. + 7. * float(i), n = texture(uNoise, at / (150. + 260. * float(i)) + vec2(float(i) * .37, y / (high * 14.))).r;
    float m = low * behind * smoothstep(.40, .78, n + .12 * exp(-max(y, 0.) / high)) * exp(-max(y, 0.) / high) * (i == 0 ? .16 : i == 1 ? .30 : .42);
    sum.rgb += sum.a * m * vec3(.70, .755, .79); sum.a *= 1. - m;
  }
  return sum;
}

/** Mist that lies in the valley left of the spur, up to the foot of the mountain: level sheets one above the other, seen from above. */
vec4 lying(vec3 eye, vec3 p) {
  vec4 sum = vec4(0., 0., 0., 1.); if (uAway <= 0. || p.y > 66. || eye.y < 14.) return sum;
  const float Y[4] = float[4](66., 44., 26., 11.), K[4] = float[4](.30, .42, .52, .55);
  for (int i = 0; i < 4; i++) {
    float y = Y[i], under = y - p.y, over = eye.y - y; if (under <= 0. || over <= 0.) continue;
    vec2 at = mix(eye.xz, p.xz, over / (eye.y - p.y)), q = at - uDrift * vec2(.32, .10) * (1. + .22 * float(i)); if (at.x > -20. || at.y > 60.) continue;
    float n = texture(uNoise, q / vec2(610., 830.) + float(i) * .31).r * .64 + texture(uNoise, q / vec2(190., 270.) + float(i) * .17 + uTime * .0012).g * .36, side = at.x + 150. + 40. * float(i - 1) * .5;
    float m = K[i] * uAway * smoothstep(.34, .72, n + .20 * smoothstep(60., -190., side)) * smoothstep(75., -75., side) * smoothstep(0., 19., under + (n - .55) * 44.) * smoothstep(4., 46., over) * smoothstep(60., -60., at.y) * smoothstep(-1250., -700., at.y);
    sum.rgb += sum.a * m * mix(vec3(.60, .66, .70), vec3(.76, .805, .835), smoothstep(.36, .70, n)); sum.a *= 1. - m;
  }
  return sum;
}

/** What is left of c after its way from p to the eye: air, mist, and the clouds that cut off the peaks. */
vec3 throughAir(vec3 c, vec3 eye, vec3 p) {
  vec3 to = p - eye; float r = max(length(to), 1e-3); vec3 d = to / r;
  c = mix(airIn(d), c, exp(-pow(r / 6000., 1.75) - uAway * .19 * (1. - exp(-max(r - 210., 0.) / 640.))));
  if (r < 70.) return c;
  vec4 l = lying(eye, p); c = c * l.a + l.rgb;
  vec4 m = mist(eye, p); c = c * m.a + m.rgb; m = veil(eye, p, r); c = c * m.a + m.rgb;
  float R = length(p.xz); if (p.y < 60. || R < 1800.) return c;
  float cover = texture(uNoise, vec2((p.x - uDrift * 1.2) / 5200., p.y / 2600. - p.z / 9000.)).r;
  return mix(c, skySeen(d), smoothstep(520., 1060., p.y + (cover - .5) * 900.) * smoothstep(1800., 3200., R) * .95);
}

float scanArrival(float d) { return .9 * (1. - exp(-d / 30.)) + 1.25 * log(1. + d / 1400.); }
float thinLine(float x, float w) { return (1. - smoothstep(.15, 1.05, abs(fract(x - .5) - .5) / max(w, 1e-6))) * smoothstep(.42, .16, w); }
/** Lines of equal height; their spacing grows with the distance r to the eye, so that it always gets the same density. */
float contours(float h, float w, float r) {
  float s = log2(max(r, 1.) / 90.), k = floor(s), f = s - k, a = exp2(k);
  return max(max(thinLine(h / a, w / a) * (1. - f) * .55, thinLine(h / (a * 2.), w / (a * 2.)) * .62), thinLine(h / (a * 8.), w / (a * 8.)));
}
/** What the scans draw on the ground at p: rings running over it, lines of height that stay a while. Light on dark ground, graphite on
    snow and water. Call it on the lit colour, before throughAir. flat_: 1 on the plain and on water, where lines of height mean nothing. */
vec3 scanned(vec3 c, vec3 eye, vec3 p, float flat_) {
  if (max(uScan[0].z, uScan[1].z) < 0.) return c;
  float r = distance(eye, p), h = p.y + .42 * smoothstep(300., 1500., r) * r, drawn = contours(h, max(fwidth(h), 1e-5), r) * (1. - flat_), lines = 0., ring = 0.;
  for (int i = 0; i < 2; i++) {
    float at = scanArrival(distance(uScan[i].xy, p.xz)), aw = max(fwidth(at), 1e-5), since = uScan[i].z - at; if (uScan[i].z < 0. || since < -aw * 2.) continue;
    float whole = 1. - smoothstep(.03, .07, aw), after = step(0., since), s = max(since, 0.);
    float echo = after * thinLine(since / .075, aw / .075) * exp(-s * 7.) * flat_;
    lines = max(lines, uScan[i].w * drawn * smoothstep(0., .10, since) * exp(-s * .75) * (1. - smoothstep(1.9, 3.3, since)));
    ring = max(ring, uScan[i].w * (max((1. - smoothstep(.4, 1.3, abs(since) / aw)) * whole, echo * .55) + after * exp(-s * 16.) * .085 * whole));
  }
  float bright = smoothstep(.30, .46, dot(c, vec3(.3, .6, .1)));
  return mix(c, mix(vec3(.86, .95, 1.), vec3(.05, .07, .085), bright), clamp(lines * .85 + ring * (1. - .6 * bright), 0., 1.));
}

/** Soft shoulder for the white air, a toe that lets the rock go black; then sRGB and a little grain. The last line of every material. */
vec3 finish(vec3 c) {
  c = max(c * uBright, 0.); c *= (c + .010) / (c + .024); c = c * (1.10 + c * .11) / (1. + c * .26);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  return clamp(c, 0., 1.) + (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .016;
}
`;
