// Bakes how a block shades itself: node oaix/blocks/bake.mjs  → own-light.js (a few seconds).
// For every vertex of ring and arch: sixteen numbers for the directions its own body hides (weighted by the cosine),
// and sixteen for the light that comes back from there after one bounce on white paint.
import { writeFileSync } from 'node:fs';
import { SOFT, fine, shapes } from './cast.js';
import { harmonics, slices } from './sh.js';
const { hypot, abs, max, min, sin, cos, atan2, PI } = Math, RAYS = 2600;

function distance({ kind, half: [hx, hs, hz], radius: m, spring, foot }) {
  const box = (a, b, c = -9) => { a += SOFT; b += SOFT; c += SOFT; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - SOFT; };
  if (kind === 'ring') return (x, y, z) => box(abs(hypot(x, y) - m) - hx, abs(z) - hz);
  if (kind === 'arch') return (x, y, z) => (y > spring ? box(abs(hypot(x, y - spring) - m) - hx, abs(z) - hz) : box(abs(abs(x) - m) - hx, abs(z) - hz, foot - y));
  return (x, y, z) => { const a = hs / m, q = atan2(x, m - y), r = hypot(x, y - m), over = abs(q) - a; if (over <= 0) return box(abs(r - m) - hx, abs(z) - hz, over * m); const u = r * cos(over) - m, v = r * sin(over); return box(abs(u) - hx, abs(z) - hz, v); };
}
const dirs = []; for (let i = 0; i < RAYS; i++) { const z = 1 - 2 * (i + .5) / RAYS, r = Math.sqrt(1 - z * z), a = i * 2.399963229; dirs.push([r * cos(a), r * sin(a), z, ...harmonics(r * cos(a), r * sin(a), z)]); }
const dw = 4 * PI / RAYS, parts = [];

for (const name of ['ring', 'arch']) { // an arc hides only four hundredths of the room from itself
  const g = shapes[name].make(fine), p = g.attributes.position.array, n = g.attributes.normal.array, count = p.length / 3, d = distance(shapes[name]), t0 = Date.now();
  const D = new Float32Array(count * 16), T = new Float32Array(count * 16), I = new Float32Array(count * 16), hits = [];
  let worst = 0; for (let v = 0; v < count; v++) worst = max(worst, abs(d(p[v * 3], p[v * 3 + 1], p[v * 3 + 2])));
  const cell = .16, map = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`; for (let v = 0; v < count; v++) { const k = key(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); map.has(k) ? map.get(k).push(v) : map.set(k, [v]); }
  const nearest = (x, y, z) => { let best = -1, far = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const v of map.get(key(x + i * cell, y + j * cell, z + k * cell)) ?? []) { const q = hypot(p[v * 3] - x, p[v * 3 + 1] - y, p[v * 3 + 2] - z); if (q < far) { far = q; best = v; } } return best; };
  // the ring looks the same all the way round: one slice is enough
  const slice = name === 'ring' ? slices(g.attributes.position, fine.around).flatMap(([first, columns]) => Array.from({ length: columns }, (_, i) => first + i)) : null;
  const all = [...Array(count).keys()];
  for (const v of all) {
    const nx = n[v * 3], ny = n[v * 3 + 1], nz = n[v * 3 + 2], ox = p[v * 3] + nx * .004, oy = p[v * 3 + 1] + ny * .004, oz = p[v * 3 + 2] + nz * .004, list = [];
    for (const w of dirs) {
      const c = w[0] * nx + w[1] * ny + w[2] * nz; if (c <= 0) continue;
      let t = .006, hit = false; for (let i = 0; i < 60 && t < 4.5; i++) { const q = d(ox + w[0] * t, oy + w[1] * t, oz + w[2] * t); if (q < .0012) { hit = t > .02; break; } t += max(q, .002); }
      const to = hit ? D : T; for (let k = 0; k < 16; k++) to[v * 16 + k] += c * dw * w[3 + k];
      if (hit) list.push(nearest(ox + w[0] * t, oy + w[1] * t, oz + w[2] * t), c);
    }
    hits[v] = list;
  }
  for (const v of all) for (let h = 0; h < hits[v].length; h += 2) { const q = hits[v][h]; if (q >= 0) for (let k = 0; k < 16; k++) I[v * 16 + k] += hits[v][h + 1] * dw / PI * T[q * 16 + k]; }
  // how much of the light that has bounced once hits the body again, on average
  let first = 0, second = 0; for (const v of all) { first += I[v * 16]; for (let h = 0; h < hits[v].length; h += 2) { const q = hits[v][h]; if (q >= 0) second += hits[v][h + 1] * dw / PI * I[q * 16]; } }
  const keep = slice ?? all, scale = new Float32Array(33), bytes = new Int8Array(keep.length * 32); scale[32] = second / first;
  for (let k = 0; k < 16; k++) { for (const v of keep) { scale[k] = max(scale[k], abs(D[v * 16 + k]), 1e-6); scale[k + 16] = max(scale[k + 16], abs(I[v * 16 + k]), 1e-6); } keep.forEach((v, i) => { bytes[i * 32 + k] = Math.round(D[v * 16 + k] / scale[k] * 127); bytes[i * 32 + k + 16] = Math.round(I[v * 16 + k] / scale[k + 16] * 127); }); }
  parts.push({ name, scale: [...scale].map((x) => +x.toPrecision(5)), bytes });
  let most = 0; for (const v of keep) most = max(most, D[v * 16] / .282095 / PI);
  console.log(name, `${count} vertices, ${g.index.count / 3} triangles, kept ${keep.length}, off the surface by at most ${worst.toFixed(4)}, darkest point sees ${(100 - most * 100).toFixed(0)} % of the room, comes back twice ${scale[32].toFixed(2)}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
writeFileSync(new URL('own-light.js', import.meta.url), `// made by bake.mjs: how ring and arch shade themselves\nexport const ownLight = {\n${parts.map(({ name, scale, bytes }) => `  ${name}: { scale: ${JSON.stringify(scale)},\n    data: '${Buffer.from(bytes.buffer).toString('base64')}' },`).join('\n')}\n};\n`);
