// Two lighter meshes over the vertices of planet.bin, for pictures in which nobody misses a triangle: `shade` for the shadow picture (what was only
// split for the light is put together again), `tiny` for the round map. bake.sh runs it at the end; alone:  node thin.mjs ../planet.bin
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
const file = process.argv[2] ?? new URL('../planet.bin', import.meta.url), data = gunzipSync(readFileSync(file)), size = data.readUInt32LE(0), head = JSON.parse(data.subarray(4, 4 + size).toString()), start = 4 + size;
const types = { Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array }, raw = {}; for (const [name, [at, length, type]] of Object.entries(head.parts)) { const T = types[type]; raw[name] = new T(data.buffer.slice(data.byteOffset + start + at, data.byteOffset + start + at + length * T.BYTES_PER_ELEMENT)); }
const sum = (a) => { const b = a.slice(); for (let k = 1; k < b.length; k++) b[k] += b[k - 1]; return b; }, unit = head.span / 32767, n = head.vertices, x = sum(raw.x), y = sum(raw.y), z = sum(raw.z), bone = sum(raw.bone);
const index = new Uint32Array(raw.index.length); for (let k = 0, high = 0; k < index.length; k++) { index[k] = high - raw.index[k]; if (raw.index[k] === 0) high++; }

/** Vertices move onto a neighbour as long as no surface they ever belonged to is further than `far` away. */
function thin(far) {
  const same = new Map(), point = new Uint32Array(n), who = []; for (let v = 0; v < n; v++) { const key = `${x[v]},${y[v]},${z[v]},${bone[v]}`; let p = same.get(key); if (p === undefined) { same.set(key, p = who.length); who.push(v); } point[v] = p; }
  const N = who.length, P = new Float64Array(N * 3), at = Array.from({ length: N }, () => new Set()), faces = [], planes = Array.from({ length: N }, () => []), edges = new Map();
  for (let p = 0; p < N; p++) { const v = who[p]; P[p * 3] = x[v] * unit; P[p * 3 + 1] = y[v] * unit; P[p * 3 + 2] = z[v] * unit; }
  const normal = (a, b, c) => { a *= 3; b *= 3; c *= 3; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); return l < 1e-9 ? null : [nx / l, ny / l, nz / l, l]; };
  const plane = (m, p) => [m[0], m[1], m[2], -(m[0] * P[p * 3] + m[1] * P[p * 3 + 1] + m[2] * P[p * 3 + 2])];
  for (let k = 0; k < index.length; k += 3) {
    const t = [point[index[k]], point[index[k + 1]], point[index[k + 2]]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const m = normal(...t); if (!m) continue; const f = faces.length; faces.push(t); const own = plane(m, t[0]);
    for (let i = 0; i < 3; i++) { at[t[i]].add(f); planes[t[i]].push(own); const a = t[i], b = t[(i + 1) % 3], key = a < b ? a * N + b : b * N + a, e = edges.get(key); if (e) e.n++; else edges.set(key, { a, b, n: 1, m }); }
  }
  for (const { a, b, n: many, m } of edges.values()) if (many === 1) { // an open edge stays where it is
    const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], w = [ey * m[2] - ez * m[1], ez * m[0] - ex * m[2], ex * m[1] - ey * m[0]], l = Math.hypot(...w); if (l < 1e-9) continue; const own = plane(w.map((c) => c / l), a); planes[a].push(own); planes[b].push(own);
  }
  const off = (list, p) => { let worst = 0; const a = P[p * 3], b = P[p * 3 + 1], c = P[p * 3 + 2]; for (const e of list) { const d = Math.abs(e[0] * a + e[1] * b + e[2] * c + e[3]); if (d > worst) { worst = d; if (d > far) return d; } } return worst; };
  const tidy = (list) => { const seen = new Set(); return list.filter((e) => { const key = e.map((c) => Math.round(c * 500)).join(); if (seen.has(key)) return false; seen.add(key); return true; }); }; for (let p = 0; p < N; p++) planes[p] = tidy(planes[p]);
  for (let pass = 0, gone = 1; gone && pass < 40; pass++) {
    gone = 0; for (let p = 0; p < N; p++) {
      if (!at[p].size) continue; const near = new Set(); for (const f of at[p]) for (const q of faces[f]) if (q !== p) near.add(q); let best = -1, least = far; for (const q of near) { const d = off(planes[p], q); if (d < least) { least = d; best = q; } } if (best < 0) continue;
      let fine = true; for (const f of at[p]) { const t = faces[f]; if (t.includes(best)) continue; const was = normal(...t), now = normal(...t.map((c) => (c === p ? best : c))); if (!now || was && was[0] * now[0] + was[1] * now[1] + was[2] * now[2] < .5) { fine = false; break; } } if (!fine) continue;
      for (const f of at[p]) { const t = faces[f]; if (t.includes(best)) { for (const c of t) if (c !== p) at[c].delete(f); faces[f] = null; } else { t[t.indexOf(p)] = best; at[best].add(f); } } at[p].clear(); planes[best] = tidy(planes[best].concat(planes[p])); planes[p] = []; gone++;
    }
  }
  const out = []; for (const t of faces) if (t) out.push(...t.map((p) => who[p])); return out;
}
/** Triangles in the order of their vertices, then every number as the step from the one before. */
function pack(list) { const t = []; for (let k = 0; k < list.length; k += 3) { let [a, b, c] = list.slice(k, k + 3); while (a > b || a > c) [a, b, c] = [b, c, a]; t.push([a, b, c]); } t.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const out = new Int32Array(list.length); let last = 0; t.flat().forEach((v, k) => { out[k] = v - last; last = v; }); return out; }

const old = Object.keys(head.parts).filter((name) => name !== 'shade' && name !== 'tiny'), made = { shade: pack(thin(.012)), tiny: pack(thin(.07)) }, chunks = [], parts = {}; let to = 0;
const put = (name, a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; parts[name] = [to, a.length, a.constructor.name]; chunks.push(b, Buffer.alloc(pad)); to += b.length + pad; }; for (const name of old) put(name, raw[name]); for (const name in made) put(name, made[name]);
const json = Buffer.from(JSON.stringify({ ...head, parts })), pad = Buffer.alloc((4 - (json.length + 4) % 4) % 4, 32), length = Buffer.alloc(4); length.writeUInt32LE(json.length + pad.length); const all = gzipSync(Buffer.concat([length, json, pad, ...chunks]), { level: 9 }); writeFileSync(file, all);
console.log(`planet.bin ${(all.length / 1024).toFixed(0)} KB; triangles: ${index.length / 3}, in the shadow picture ${made.shade.length / 3}, on the map ${made.tiny.length / 3}`);
