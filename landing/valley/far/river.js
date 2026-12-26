// The plain in numbers: the same noise, the same river as in the painting (bake/render.cpp), once for the processor and once for shaders.
// Here z counts away from the eye of the painting, as in the bake: z = -z of three.js. Metres.

const C = new Float64Array(64), S = new Float64Array(64);
for (let i = 0; i < 64; i++) { C[i] = Math.cos(i * 6.2831853 / 64); S[i] = Math.sin(i * 6.2831853 / 64); }

function dots(i, j, s, dx, dy) {
  let h = (Math.imul(s, 0x9E3779B1) + Math.imul(i, 0x85EBCA6B) + Math.imul(j, 0xC2B2AE35)) | 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15; h &= 63;
  return C[h] * dx + S[h] * dy;
}
/** Gradient noise, about -1..1. */
export function gnoise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
  const p = dots(i, j, s, a, b), q = dots(i + 1, j, s, a - 1, b), r = dots(i, j + 1, s, a, b - 1), t = dots(i + 1, j + 1, s, a - 1, b - 1);
  return 1.5 * (p + (q - p) * u + (r + (t - r) * u - p - (q - p) * u) * v);
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const valleyX = (z) => 180 + .085 * (z - 700) + 170 * Math.sin(z / 1500 + .4) * smooth(500, 2500, z);

/** Metres from the bank, above 0 in the water. */
export function river(x, z) {
  const wx = x + 26 * gnoise(x / 210, z / 210, 201) + 9 * gnoise(x / 63, z / 63, 202) + 3 * gnoise(x / 19, z / 19, 203);
  const wz = z + 26 * gnoise(x / 210, z / 210, 204) + 9 * gnoise(x / 63, z / 63, 205) + 3 * gnoise(x / 19, z / 19, 206);
  const u = wx - valleyX(wz), W = 430 + 90 * gnoise(wz / 1300, 2.2, 207); let best = -1e9;
  for (let i = 0; i < 9; i++) {
    const L = 520 + 60 * (i % 4), c = W * ((i - 4) / 5.2 + .62 * gnoise(wz / L, 3.1 * i, 210 + i) + .17 * gnoise(wz / (L * .31), 7.7 * i, 230 + i));
    best = Math.max(best, (i % 3 === 0 ? 25 : i % 3 === 1 ? 13 : 7) * (.72 + 1.1 * gnoise(wz / 330, 5.3 * i, 250 + i)) - Math.abs(u - c) * .86);
  }
  for (let i = 0; i < 7; i++) {
    const L = 260 + 40 * (i % 3), c = W * ((i - 3) / 3.4 + .55 * gnoise(wz / L, 4.7 * i, 270 + i) + .16 * gnoise(wz / (L * .33), 6.1 * i, 280 + i));
    const w = 3.6 * (.35 + 1.3 * gnoise(wz / 240, 8.3 * i, 290 + i)); best = Math.max(best, w - 1.5 * (1 - smooth(.55, .8, w)) + .35 * smooth(.65, .8, w) * (1 - smooth(1.1, 2.4, w)) - Math.abs(u - c) * .8); // no brooks thinner than a step
  }
  const pool = (px, pz, a, b) => (1 - Math.hypot((wx - px) / a, (wz - pz) / b)) * Math.min(a, b);
  best = Math.max(best, pool(-42, 775, 165, 125), pool(112, 1242, 150, 84));
  return Math.min(best, (Math.hypot((wx - 138) / 190, (wz - 1426) / 112) - 1) * 60); // black sand under the far fire
}

/** Height of the sand above the water (y = 0), or of the bed below it, for a distance d to the bank. */
export function sand(x, z, d) {
  if (d > 0) return -(.40 * (1 - Math.exp(-d / 5)) + .22 * smooth(18, 60, d));
  const s = -d;
  return .34 * (1 - Math.exp(-s / 7)) + .42 * smooth(6, 55, s) + (.16 * gnoise(x / 23, z / 23, 401) + .05 * gnoise(x / 7, z / 7, 402)) * smooth(1, 16, s);
}

export const glsl = /* glsl */`
float dots(int i, int j, uint s, float dx, float dy) {
  uint h = s * 0x9E3779B1u + uint(i) * 0x85EBCA6Bu + uint(j) * 0xC2B2AE35u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  float a = float(h & 63u) * .0981747704; return cos(a) * dx + sin(a) * dy;
}
float gnoise(vec2 p, uint s) {
  vec2 k = floor(p), f = p - k, w = f * f * f * (f * (f * 6. - 15.) + 10.); int i = int(k.x), j = int(k.y);
  return 1.5 * mix(mix(dots(i, j, s, f.x, f.y), dots(i + 1, j, s, f.x - 1., f.y), w.x), mix(dots(i, j + 1, s, f.x, f.y - 1.), dots(i + 1, j + 1, s, f.x - 1., f.y - 1.), w.x), w.y);
}
float valleyX(float z) { return 180. + .085 * (z - 700.) + 170. * sin(z / 1500. + .4) * smoothstep(500., 2500., z); }
float river(vec2 p) {
  vec2 q = p + 26. * vec2(gnoise(p / 210., 201u), gnoise(p / 210., 204u)) + 9. * vec2(gnoise(p / 63., 202u), gnoise(p / 63., 205u)) + 3. * vec2(gnoise(p / 19., 203u), gnoise(p / 19., 206u));
  float u = q.x - valleyX(q.y), W = 430. + 90. * gnoise(vec2(q.y / 1300., 2.2), 207u), best = -1e9;
  for (int i = 0; i < 9; i++) {
    float k = float(i), L = 520. + 60. * float(i % 4), c = W * ((k - 4.) / 5.2 + .62 * gnoise(vec2(q.y / L, 3.1 * k), uint(210 + i)) + .17 * gnoise(vec2(q.y / (L * .31), 7.7 * k), uint(230 + i)));
    best = max(best, (i % 3 == 0 ? 25. : i % 3 == 1 ? 13. : 7.) * (.72 + 1.1 * gnoise(vec2(q.y / 330., 5.3 * k), uint(250 + i))) - abs(u - c) * .86);
  }
  for (int i = 0; i < 7; i++) {
    float k = float(i), L = 260. + 40. * float(i % 3), c = W * ((k - 3.) / 3.4 + .55 * gnoise(vec2(q.y / L, 4.7 * k), uint(270 + i)) + .16 * gnoise(vec2(q.y / (L * .33), 6.1 * k), uint(280 + i)));
    float w = 3.6 * (.35 + 1.3 * gnoise(vec2(q.y / 240., 8.3 * k), uint(290 + i))); best = max(best, w - 1.5 * (1. - smoothstep(.55, .8, w)) + .35 * smoothstep(.65, .8, w) * (1. - smoothstep(1.1, 2.4, w)) - abs(u - c) * .8);
  }
  best = max(best, (1. - length((q - vec2(-42., 775.)) / vec2(165., 125.))) * 125.);
  best = max(best, (1. - length((q - vec2(112., 1242.)) / vec2(150., 84.))) * 84.);
  return min(best, (length((q - vec2(138., 1426.)) / vec2(190., 112.)) - 1.) * 60.);
}`;
