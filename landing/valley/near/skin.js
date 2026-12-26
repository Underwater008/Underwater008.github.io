// The skin of the lava: slabs lying on each other with broken rims, joints, shallow folds, cushions of moss, gravel washed
// between them. It is the ledge() of the painting (bake/render.cpp), spread over the whole way down. Twice the same: once for
// the graphics card, which draws it into maps around the camera (maps.js), once for the processor, for the feet.
// p = (x, v), v = -z. y: the ground without skin; m: moss (-1..1), slabs, gravel, sand (0..1); foot: size of a point there.

export const POOLS = [[21.5, 33, 1.7, .8, .2]]; // x, v, half length, half width, turn: from the painting
// The brook: x, v. It comes out from under the lava, crosses the trail, falls over the edge into a tarn, falls a second time and
// runs to the river: the way water takes over the finished land (bake/drain.mjs). CHANNEL is what bake/shape.cpp carved for it.
export const BROOK = [[-47.3, 238.7], [-43, 235.3], [-38, 233.1], [-35.8, 231], [-32.4, 225.5], [-27, 220.5], [-20, 220.1], [-11, 221.4], [-3, 214.3], [2, 212.5], [7, 208.4], [21, 202.9], [23.2, 204], [24.1, 208.5], [25.8, 216.5], [28.5, 218.8], [36, 220.8], [45, 221.3], [51, 218.6], [61, 218.6], [68, 220.9], [76.5, 221.2], [84, 224.4]];
export const CHANNEL = [[-57, 243], [-52, 240.5], [-47, 238.5], [-43, 235.3], [-38.5, 233.6], [-34.5, 230], [-30.5, 228.2], [-26, 224.5], [-20, 221], [-12, 217], [-3, 212], [9, 207], [20, 202], [33, 199], [48, 192], [63, 186]];
export const BOX = [-51, 87, 199, 243]; // where it runs
export const TARN = { x: -9, v: 220, level: 52.45 }, SHORE = [-24, 7, 205, 227, 101.6]; // the hollow under the first fall, filled up to its lip; it lies between these x, v, and x + .45 v
export const inTarn = (x, z) => x > SHORE[0] && x < SHORE[1] && z > SHORE[2] && z < SHORE[3] && x + .45 * z < SHORE[4];
const METRES = BROOK.reduce((all, p, i) => [...all, i ? all[i - 1] + Math.hypot(p[0] - BROOK[i - 1][0], p[1] - BROOK[i - 1][1]) : 0], []);

export const noise = /* glsl */`
uint hsh(int i, int j, uint s) { uint h = s * 0x9E3779B1u + uint(i) * 0x85EBCA6Bu + uint(j) * 0xC2B2AE35u; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; return h ^ (h >> 15); }
float lean(int i, int j, uint s, float dx, float dy) { float a = float(hsh(i, j, s) & 63u) * .0981747704; return cos(a) * dx + sin(a) * dy; }
float gn(float x, float y, uint s) {
  float kx = floor(x), ky = floor(y), a = x - kx, b = y - ky; int i = int(kx), j = int(ky);
  float u = a * a * a * (a * (a * 6. - 15.) + 10.), v = b * b * b * (b * (b * 6. - 15.) + 10.);
  return 1.5 * mix(mix(lean(i, j, s, a, b), lean(i + 1, j, s, a - 1., b), u), mix(lean(i, j + 1, s, a, b - 1.), lean(i + 1, j + 1, s, a - 1., b - 1.), u), v);
}
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
struct Cell { float f1, f2, x, y; uint id; };
Cell cells(float x, float y, uint s) {
  int xi = int(floor(x)), yi = int(floor(y)); Cell c = Cell(1e9, 1e9, 0., 0., 0u);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint h = hsh(xi + i, yi + j, s); float px = float(xi + i) + .5 + .95 * (float(h & 0xffffu) / 65535. - .5), py = float(yi + j) + .5 + .95 * (float(h >> 16) / 65535. - .5), d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < c.f1) { c.f2 = c.f1; c.f1 = d; c.x = px; c.y = py; c.id = h; } else if (d < c.f2) c.f2 = d;
  }
  c.f1 = sqrt(c.f1); c.f2 = sqrt(c.f2); return c;
}
float byte(uint id, int at) { return float((id >> at) & 255u) / 255.; }
/** How much of a detail of size L can be drawn with points of size foot: what is too fine must go, or it flickers. */
float fit(float L, float foot) { return ss(1.6, 4., L / foot); }
`;

const WAYS = BROOK.map((p, i) => { const a = BROOK[Math.max(0, i - 1)], b = BROOK[Math.min(BROOK.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }); // where it runs at each corner
export const brookCode = /* glsl */`
/** The brook: distance to its middle, how far down it one is (0..1), how far to its left or right, and metres along it; to: where it runs. */
vec4 flow(vec2 p, out vec2 to) {
  to = vec2(1., 0.); if (p.x < ${BOX[0]}. || p.x > ${BOX[1]}. || p.y < ${BOX[2]}. || p.y > ${BOX[3]}.) return vec4(99., 0., 99., 0.);
  const vec2 B[${BROOK.length}] = vec2[${BROOK.length}](${BROOK.map(([x, v]) => `vec2(${x.toFixed(2)}, ${v.toFixed(2)})`).join(', ')}); const vec2 T[${BROOK.length}] = vec2[${BROOK.length}](${WAYS.map(([x, v]) => `vec2(${x.toFixed(3)}, ${v.toFixed(3)})`).join(', ')}); const float S[${BROOK.length}] = float[${BROOK.length}](${METRES.map((q) => q.toFixed(2)).join(', ')});
  p += mix(.5, .2, ss(-39., -36., p.x)) * vec2(gn(p.x / 2.1, p.y / 2.1, 481u), gn(p.x / 2.1, p.y / 2.1, 482u)); vec4 best = vec4(1e9, 0., 0., 0.);
  for (int i = 0; i < ${BROOK.length - 1}; i++) { vec2 e = B[i + 1] - B[i], d = p - B[i]; float t = clamp(dot(d, e) / dot(e, e), 0., 1.), q = length(d - e * t); if (q < best.x) { best = vec4(q, (float(i) + t) / ${BROOK.length - 1}., e.x * d.y < e.y * d.x ? -q : q, mix(S[i], S[i + 1], t)); to = mix(T[i], T[i + 1], t); } }
  to = normalize(to); return best;
}
vec2 brook(vec2 p) { vec2 to; return flow(p, to).xy; }
`;

export const skin = /* glsl */`
struct Skin { float y, moss, gap, pool, fill, rim, tone; };
${brookCode}/** steep: how much the ground without skin rises per metre; it only decides which steps are too fine to be drawn. */
Skin skinAt(float x, float z, float y, vec4 m, float foot, float steep) {
  float f55 = fit(.55, foot), y0 = y, wx = x + .50 * gn(x / 2.3, z / 2.3, 110u) + .13 * f55 * gn(x / .55, z / .55, 111u), wz = z + .50 * gn(x / 2.3, z / 2.3, 112u) + .13 * f55 * gn(x / .55, z / .55, 113u);
  float s = y + .055 * wx - .075 * wz + .30 * gn(wx / 4.1, wz / 4.1, 105u) + .07 * fit(.8, foot) * gn(wx / .8, wz / .8, 106u);
  float u = s / .62, f = u - floor(u), g = ss(.36, .64, f), on = ss(-.35, .2, gn(x / 9., z / 9., 107u)) * m.y * fit(.62 / (steep + .1), foot); y += on * .5704 * (g - f); float rim = on * ss(.30, .40, f) * ss(.66, .56, f);
  float mask = .5 + .62 * gn(x / 8.5, z / 8.5, 114u) + .30 * gn(x / 2.6, z / 2.6, 115u) + .16 * fit(.7, foot) * gn(x / .7, z / .7, 117u) + m.x - .5 * rim * mix(1., .12, ss(.05, .16, foot));
  float moss = ss(.52, .66, mask), h = 0., gap = 0., tone = .5;
  { // long blocks, some of their joints open
    Cell c = cells(wx / 5.2 + .10 * wz, wz / 2.3, 120u); float r = byte(c.id, 5), tx = byte(c.id, 13) - .5, tz = byte(c.id, 21) - .5, joint = (1. - ss(0., .05, c.f2 - c.f1)) * ss(-.25, .25, gn(x / 3.7, z / 3.7, 121u)) * ss(.30, .08, foot), k = min(1., m.y * 1.6);
    h += k * (.24 * (r + 1.3 * (tx * (wx / 5.2 + .10 * wz - c.x) + tz * (wz / 2.3 - c.y))) - .20 * joint * (1. - .8 * moss)); gap = k * joint * (1. - .5 * moss);
  }
  { // shallow folds
    float f1 = gn(wx / 1.5 + 1.2 * gn(wx / 3., wz / 3., 124u), wz / .55, 125u), k = 1. - abs(gn(wx / .62, wz / .41, 129u)); h += (.045 * f1 * f55 - .050 * k * k * k * fit(.41, foot)) * (1. - moss) * (1. - .8 * m.w);
    if (foot < .09) h += (.017 * abs(gn(wx / .19, wz / .15, 132u)) + .009 * abs(gn(wx / .083, wz / .071, 133u)) - .007) * (1. - moss); // its crust: small lumps
  }
  float grit = ss(.12, .42, gn(x / 4.4, z / 4.4, 126u) + .35 * fit(1.1, foot) * gn(x / 1.1, z / 1.1, 127u)), soft = 0., hard = 0., open = ss(-.05, .45, gn(x / .57, z / .57, 145u) + .3 * gn(x / .21, z / .21, 146u)); grit = max(grit, m.z); // open: here and there the cushions leave a hole
  for (int i = 0; i < 3; i++) { // cushions where there is moss, stones where there is grit
    float L = i == 0 ? .95 : i == 1 ? .40 : .17, a = i == 0 ? .13 : i == 1 ? .085 : .04, w = ss(1.2, 3., L / foot); if (w <= 0.) break;
    Cell c = cells(wx / L, wz / L, i == 0 ? 122u : i == 1 ? 128u : 123u); float r = byte(c.id, 5), dome = max(0., 1. - c.f1 * c.f1 * 2.2), edge = ss(0., .30, c.f2 - c.f1), stone = grit * (r > .45 ? 1. : .25) * (L < .9 ? 1. : .35) * (1. - moss);
    soft += w * a * moss * (.85 * dome + .40 * r * edge) * mix(.72, 1., edge); hard += w * a * stone * dome * edge * (.5 + r); gap = max(gap, w * (1. - edge) * (moss * (.40 + .45 * open) + .65 * stone)); tone = mix(tone, r, w * stone * edge);
  }
  h += soft + hard + .09 * moss; // it lies on top
  if (foot < .12) h += (.004 + .016 * moss) * gn(x / .10, z / .10, 131u);
  if (foot < .05) h += (.001 + .010 * moss) * gn(x / .043, z / .043, 130u);
  float fill = 0.;
  if (m.z > .02) { // gravel and sand lie in whatever is low
    float level = y0 + (mix(-.42, .20, m.z) + .07 * gn(x / 1.9, z / 1.9, 140u) + .03 * gn(x / .6, z / .6, 141u)) * (1. - m.w), d = level - y - h * .8; fill = ss(-.03, .04, d);
    float fine = hard * (1. - m.w) + .012 * m.w * gn(x / .9 + .6 * gn(x / 2.4, z / 2.4, 142u), z / .21, 143u); if (foot < .05) fine += .006 * gn(x / .05, z / .05, 144u);
    float a = y + h, b = level + fine, k = clamp(.5 + .5 * (b - a) / .05, 0., 1.); y = mix(a, b, k) + .05 * k * (1. - k); h = 0.; moss *= 1. - fill; gap *= 1. - .6 * fill;
  }
  float pool = 0.; // rain that stayed
  ${POOLS.map((p) => `{ float dx = wx - ${p[0].toFixed(2)}, dz = wz - ${p[1].toFixed(2)} - ${p[4].toFixed(2)} * dx; pool = max(pool, ss(0., .10, 1. - length(vec2(dx / ${p[2].toFixed(2)}, dz / ${p[3].toFixed(2)})) + .22 * gn(x / .9, z / .9, 118u))); }`).join('\n  ')}
  vec2 b = brook(vec2(x, z)); if (b.x < 3.) pool = max(pool, ss(.66, .44, b.x + .30 * gn(x / .8, z / .8, 483u)) * (1. - ss(.050, .080, hard)) * ss(0., .02, b.y) * ss(1.5, .9, steep)); // stones stand in it; where it falls, surface.js draws it on the bare wall
  if (x > ${SHORE[0]}. && x < ${SHORE[1]}. && z > ${SHORE[2]}. && z < ${SHORE[3]}. && x + .45 * z < ${SHORE[4]}) { float tarn = ss(${(TARN.level + .09).toFixed(2)}, ${(TARN.level + .03).toFixed(2)}, y0 + .05 * gn(x / .7, z / .7, 484u)); y = mix(y, y0, tarn); pool = max(pool, tarn); }
  y += h * (1. - pool) - .10 * pool;
  return Skin(y, moss * (1. - pool), max(gap, rim * mix(.5, .22, ss(.05, .16, foot))) * (1. - pool), pool, fill * (1. - pool), rim, tone);
}`;

// ---------------------------------------------------------------- the same for the processor: only the height

const C = new Float64Array(64), S = new Float64Array(64); for (let i = 0; i < 64; i++) { C[i] = Math.cos(i * .0981747704); S[i] = Math.sin(i * .0981747704); }
const hsh = (i, j, s) => { let h = (Math.imul(s, 0x9E3779B1) + Math.imul(i, 0x85EBCA6B) + Math.imul(j, 0xC2B2AE35)) | 0; h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); return (h ^ h >>> 15) >>> 0; };
const lean = (i, j, s, dx, dy) => { const h = hsh(i, j, s) & 63; return C[h] * dx + S[h] * dy; };
export function gn(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
  const p = lean(i, j, s, a, b), q = lean(i + 1, j, s, a - 1, b), r = lean(i, j + 1, s, a, b - 1), t = lean(i + 1, j + 1, s, a - 1, b - 1); const n = p + (q - p) * u; return 1.5 * (n + (r + (t - r) * u - n) * v);
}
export const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cell = { f1: 0, f2: 0, x: 0, y: 0, id: 0 };
function cells(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y); let f1 = 1e9, f2 = 1e9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h = hsh(xi + i, yi + j, s), px = xi + i + .5 + .95 * ((h & 0xffff) / 65535 - .5), py = yi + j + .5 + .95 * ((h >>> 16) / 65535 - .5), d = (px - x) * (px - x) + (py - y) * (py - y); if (d < f1) { f2 = f1; f1 = d; cell.x = px; cell.y = py; cell.id = h; } else if (d < f2) f2 = d; }
  cell.f1 = Math.sqrt(f1); cell.f2 = Math.sqrt(f2); return cell;
}
const byte = (id, at) => (id >>> at & 255) / 255;
let down = 0; // how far down the brook the last question was
/** Distance to the middle of the brook. */
export function brook(x, z) {
  const a = .5 - .3 * ss(-39, -36, x), px = x + a * gn(x / 2.1, z / 2.1, 481), pz = z + a * gn(x / 2.1, z / 2.1, 482), n = BROOK.length - 1; let best = 1e9;
  for (let i = 0; i < n; i++) { const ax = BROOK[i][0], az = BROOK[i][1], ex = BROOK[i + 1][0] - ax, ez = BROOK[i + 1][1] - az, t = Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez))), q = Math.hypot(px - ax - t * ex, pz - az - t * ez); if (q < best) { best = q; down = (i + t) / n; } }
  return best;
}
/** Distance to the channel that was carved for it: where the stones were laid out. */
export function channel(x, z) {
  const px = x + .5 * gn(x / 2.1, z / 2.1, 481), pz = z + .5 * gn(x / 2.1, z / 2.1, 482); let best = 1e9;
  for (let i = 0; i < CHANNEL.length - 1; i++) { const ax = CHANNEL[i][0], az = CHANNEL[i][1], ex = CHANNEL[i + 1][0] - ax, ez = CHANNEL[i + 1][1] - az, t = Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez))); best = Math.min(best, Math.hypot(px - ax - t * ex, pz - az - t * ez)); }
  return best;
}
const SIZES = [[.95, .13, 122], [.40, .085, 128], [.17, .04, 123]];
/** What the last call of skinAt found besides the height. */
export const found = { moss: 0, fill: 0, pool: 0 };
export function skinAt(x, z, y, mx, my, mz, mw, steep = 0, foot = .012) {
  const y0 = y, wx = x + .50 * gn(x / 2.3, z / 2.3, 110) + .13 * gn(x / .55, z / .55, 111), wz = z + .50 * gn(x / 2.3, z / 2.3, 112) + .13 * gn(x / .55, z / .55, 113);
  const s = y + .055 * wx - .075 * wz + .30 * gn(wx / 4.1, wz / 4.1, 105) + .07 * gn(wx / .8, wz / .8, 106), u = s / .62, f = u - Math.floor(u), g = ss(.36, .64, f), on = ss(-.35, .2, gn(x / 9, z / 9, 107)) * my;
  y += on * .5704 * (g - f); const rim = on * ss(.30, .40, f) * ss(.66, .56, f);
  let moss = ss(.52, .66, .5 + .62 * gn(x / 8.5, z / 8.5, 114) + .30 * gn(x / 2.6, z / 2.6, 115) + .16 * gn(x / .7, z / .7, 117) + mx - .5 * rim), h = 0;
  { const c = cells(wx / 5.2 + .10 * wz, wz / 2.3, 120), r = byte(c.id, 5), tx = byte(c.id, 13) - .5, tz = byte(c.id, 21) - .5, joint = (1 - ss(0, .05, c.f2 - c.f1)) * ss(-.25, .25, gn(x / 3.7, z / 3.7, 121)), k = Math.min(1, my * 1.6);
    h += k * (.24 * (r + 1.3 * (tx * (wx / 5.2 + .10 * wz - c.x) + tz * (wz / 2.3 - c.y))) - .20 * joint * (1 - .8 * moss)); }
  { const f1 = gn(wx / 1.5 + 1.2 * gn(wx / 3, wz / 3, 124), wz / .55, 125), k = 1 - Math.abs(gn(wx / .62, wz / .41, 129)); h += (.045 * f1 - .050 * k * k * k) * (1 - moss) * (1 - .8 * mw);
    if (foot < .09) h += (.017 * Math.abs(gn(wx / .19, wz / .15, 132)) + .009 * Math.abs(gn(wx / .083, wz / .071, 133)) - .007) * (1 - moss); }
  let grit = Math.max(mz, ss(.12, .42, gn(x / 4.4, z / 4.4, 126) + .35 * gn(x / 1.1, z / 1.1, 127))), soft = 0, hard = 0;
  for (const [L, a, seed] of SIZES) { const w = ss(1.2, 3, L / foot); if (w <= 0) break; const c = cells(wx / L, wz / L, seed), r = byte(c.id, 5), dome = Math.max(0, 1 - c.f1 * c.f1 * 2.2), edge = ss(0, .30, c.f2 - c.f1), stone = grit * (r > .45 ? 1 : .25) * (L < .9 ? 1 : .35) * (1 - moss); soft += w * a * moss * (.85 * dome + .40 * r * edge) * (.72 + .28 * edge); hard += w * a * stone * dome * edge * (.5 + r); }
  h += soft + hard + .09 * moss; if (foot < .12) h += (.004 + .016 * moss) * gn(x / .10, z / .10, 131); if (foot < .05) h += (.001 + .010 * moss) * gn(x / .043, z / .043, 130);
  let fill = 0;
  if (mz > .02) {
    const level = y0 + (-.42 + .62 * mz + .07 * gn(x / 1.9, z / 1.9, 140) + .03 * gn(x / .6, z / .6, 141)) * (1 - mw); fill = ss(-.03, .04, level - y - h * .8);
    let fine = hard * (1 - mw) + .012 * mw * gn(x / .9 + .6 * gn(x / 2.4, z / 2.4, 142), z / .21, 143); if (foot < .05) fine += .006 * gn(x / .05, z / .05, 144);
    const a = y + h, b = level + fine, k = Math.min(1, Math.max(0, .5 + .5 * (b - a) / .05)); y = a + (b - a) * k + .05 * k * (1 - k); h = 0; moss *= 1 - fill;
  }
  let pool = 0; for (const p of POOLS) { const dx = wx - p[0], dz = wz - p[1] - p[4] * dx; if (Math.abs(dx) < 4 && Math.abs(dz) < 3) pool = Math.max(pool, ss(0, .10, 1 - Math.hypot(dx / p[2], dz / p[3]) + .22 * gn(x / .9, z / .9, 118))); }
  if (x > BOX[0] && x < BOX[1] && z > BOX[2] && z < BOX[3]) { const b = brook(x, z); if (b < 3) pool = Math.max(pool, ss(.66, .44, b + .30 * gn(x / .8, z / .8, 483)) * (1 - ss(.050, .080, hard)) * ss(0, .02, down) * ss(1.5, .9, steep)); }
  if (inTarn(x, z)) { const tarn = ss(TARN.level + .09, TARN.level + .03, y0 + .05 * gn(x / .7, z / .7, 484)); y += (y0 - y) * tarn; pool = Math.max(pool, tarn); }
  found.moss = moss * (1 - pool); found.fill = fill * (1 - pool); found.pool = pool;
  return y + h * (1 - pool) - .10 * pool;
}
