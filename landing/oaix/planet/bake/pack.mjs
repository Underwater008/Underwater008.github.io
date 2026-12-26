// Packs what light.cpp wrote into planet.bin (gzip: a JSON head, then the arrays) and the map for map.py:  node pack.mjs tmp/out ../planet.bin
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { scene } from './scene.mjs';

const [from, to] = process.argv.slice(2), { world, bones, paints } = scene(), SPAN = 18, round = (v, n = 1e4) => (Array.isArray(v) ? v.map((x) => round(x, n)) : Math.round(v * n) / n);
// --- mesh: vertices in the order in which the triangles use them, every number as the difference to the one before
const mesh = readFileSync(`${from}.mesh`), nv = mesh.readInt32LE(0), nt = mesh.readInt32LE(4), V = 8, L = V + nv * 32, I = L + nv * 3;
const tri = Array.from({ length: nt }, (_, k) => k), boneOf = (k) => mesh.readUInt16LE(V + mesh.readUInt32LE(I + k * 12) * 32 + 28); tri.sort((a, b) => boneOf(a) - boneOf(b) || a - b);
const order = new Map(), index = new Uint32Array(nt * 3); { let j = 0; for (const k of tri) for (let c = 0; c < 3; c++) { const v = mesh.readUInt32LE(I + (k * 3 + c) * 4); if (!order.has(v)) order.set(v, order.size); index[j++] = order.get(v); } }
const n = order.size, spot = [0, 1, 2].map(() => new Int16Array(n)), lean = [0, 1, 2].map(() => new Int8Array(n)), light = [0, 1, 2].map(() => new Uint8Array(n)), code = new Uint8Array(n), bone = new Uint8Array(n), floor = new Uint8Array(n);
for (const [v, k] of order) {
  const o = V + v * 32; for (let c = 0; c < 3; c++) { spot[c][k] = Math.round(mesh.readFloatLE(o + c * 4) / SPAN * 32767); lean[c][k] = Math.round(mesh.readFloatLE(o + 12 + c * 4) * 127); light[c][k] = mesh[L + v * 3 + c]; }
  const flags = mesh[o + 26]; code[k] = mesh[o + 24] + 16 * (flags & 1) + 32 * (flags >> 1 & 1); floor[k] = mesh[o + 25] >> 1; bone[k] = mesh.readUInt16LE(o + 28);
}
const delta = (a) => { const d = new a.constructor(a.length); let last = 0; for (let k = 0; k < a.length; k++) { d[k] = a[k] - last; last = a[k]; } return d; };
const back = new Uint32Array(index.length); { let high = 0; for (let k = 0; k < index.length; k++) { back[k] = high - index[k]; if (index[k] === high) high++; } }
const wide = back.reduce((a, b) => Math.max(a, b), 0) > 65535, links = wide ? back : Uint16Array.from(back);
// --- where one can walk
const walk = readFileSync(`${from}.walk`), W = walk.readInt32LE(0), height = new Uint16Array(W * W), dist = new Int8Array(W * W);
for (let k = 0; k < W * W; k++) { height[k] = Math.round(Math.max(0, walk.readFloatLE(4 + k * 4)) * 5000); dist[k] = Math.max(-127, Math.min(127, Math.round(walk.readFloatLE(4 + (W * W + k) * 4) * 79))); }
// --- which thing darkens the ground where, at a quarter of the map's size
const map = readFileSync(`${from}.map`), M = map.readInt32LE(0), D = 512, step = M / D, who = new Uint8Array(D * D); for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { const count = new Map(); for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) { const w = map[4 + M * M * 12 + (y * step + j) * M + x * step + i]; if (w !== 255) count.set(w, (count.get(w) ?? 0) + 1); } let best = 0; who[y * D + x] = 255; for (const [w, c] of count) if (c > best) { best = c; who[y * D + x] = w; } }
{ const rgb = Buffer.alloc(M * M * 3), f = new Float32Array(map.buffer.slice(map.byteOffset + 4, map.byteOffset + 4 + M * M * 12)), srgb = (x) => (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055); for (let k = 0; k < rgb.length; k++) rgb[k] = Math.round(Math.min(1, srgb(Math.max(0, f[k]))) * 255); writeFileSync(`${from}.rgb`, rgb); console.log('map size', M); }

const parts = { x: delta(spot[0]), y: delta(spot[1]), z: delta(spot[2]), nx: delta(lean[0]), ny: delta(lean[1]), nz: delta(lean[2]), r: delta(light[0]), g: delta(light[1]), b: delta(light[2]), code: delta(code), bone: delta(bone), floor: delta(floor), index: links, height: delta(height), dist: delta(dist), who: delta(who) };
const head = { R: world.R, span: SPAN, vertices: n, triangles: nt, paints, walk: W, who: D, wide,
  bones: bones.map(({ thing: t, moving: m }) => ({ ...(m ? { of: t.bone, name: m.name, pivot: round(m.pivot) } : { id: t.id, place: t.place ?? undefined, at: round([t.x, t.y], 100) }), right: round(t.frame.right), up: round(t.frame.up), front: round(t.frame.front), ...(m ? {} : { base: t.base, size: round(t.size ?? 0, 100), tall: round(t.tall ?? 0, 100) }) })),
  places: Object.fromEntries(Object.entries(world.places).map(([id, p]) => [id, { dir: round(p.dir, 1e5), stand: round(p.stand, 1e5), right: round(p.right, 1e5), front: round(p.front, 1e5), height: p.height, size: p.size, base: p.base, letter: p.letter }])), obstacles: world.obstacles ?? [], parts: {} };
let at = 0; const chunks = []; for (const [name, a] of Object.entries(parts)) { while (at % 4) { chunks.push(Buffer.alloc(1)); at++; } head.parts[name] = [at, a.length, a.constructor.name]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); at += b.length; }
const json = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (json.length + 4) % 4) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(json.length + pad.length); const all = gzipSync(Buffer.concat([size, json, pad, ...chunks]), { level: 9 }); writeFileSync(to, all);
console.log(`planet.bin ${(all.length / 1024).toFixed(0)} KB: ${n} vertices, ${nt} triangles, head ${(json.length / 1024).toFixed(0)} KB`, Object.entries(parts).map(([k, a]) => `${k} ${(gzipSync(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).length / 1024).toFixed(0)}`).join(', '));
