// Where one can walk on the finished planet, as a picture seen from above the pole:  node walk-map.mjs [planet.bin] [walk.ppm]
// dark: walls, trees, water; brown: too close to them; blue: higher ground; yellow: cannot be reached from home; lines: ways from home.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { direction } from '../world.js';

const file = process.argv[2] ?? new URL('../planet.bin', import.meta.url), to = process.argv[3] ?? new URL('./tmp/walk.ppm', import.meta.url);
globalThis.fetch = async () => new Response(readFileSync(file));
const { loadPlanet } = await import('../load.js'), { createWalk } = await import('../walk.js');
const data = await loadPlanet(), { head } = data, walk = createWalk(data, head.R, head.bones.filter((b) => b.id === 'stone').map((b) => new Vector3(...b.up)));
const stand = Object.fromEntries(Object.entries(head.places).map(([k, p]) => [k, new Vector3(...p.stand).normalize()])), N = 900, SPAN = 21, d = new Vector3(), room = new Float32Array(N * N), high = new Float32Array(N * N), px = Buffer.alloc(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { d.set(...direction((i / N * 2 - 1) * SPAN, (j / N * 2 - 1) * SPAN)); room[j * N + i] = walk.room(d); high[j * N + i] = walk.ground(d) - head.R; }
const reach = new Uint8Array(N * N), pixel = (v) => { const y = Math.acos(Math.min(1, v.y)) * head.R, l = Math.hypot(v.x, v.z) || 1; return [Math.round((v.x / l * y / SPAN * .5 + .5) * N), Math.round((v.z / l * y / SPAN * .5 + .5) * N)]; }, [hx, hy] = pixel(stand.home), stack = [hy * N + hx]; reach[stack[0]] = 1;
while (stack.length) { const k = stack.pop(), x = k % N, y = (k / N) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, q = Y * N + X; if (X >= 0 && Y >= 0 && X < N && Y < N && !reach[q] && room[q] >= .27) { reach[q] = 1; stack.push(q); } } }
for (let k = 0; k < N * N; k++) { const h = Math.min(1, high[k] / 1.2); px.set(room[k] < 0 ? [40, 40, 44] : room[k] < .27 ? [150, 120, 120] : reach[k] ? [235 - h * 120, 235 - h * 60, 225] : [250, 190, 60], k * 3); }
const dot = (v, r, c) => { const [i, j] = pixel(v); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r && i + a >= 0 && i + a < N && j + b >= 0 && j + b < N) px.set(c, ((j + b) * N + i + a) * 3); };
for (const [id, v] of Object.entries(stand)) {
  const way = walk.route(stand.home, v), all = [stand.home, ...way]; let far = 0; for (let k = 1; k < all.length; k++) { far += all[k].angleTo(all[k - 1]) * head.R; for (let j = 0; j <= 60; j++) dot(d.copy(all[k - 1]).lerp(all[k], j / 60).normalize(), 1, [40, 90, 200]); } dot(v, 5, [220, 40, 40]);
  console.log(`${id.padEnd(12)} room at the stand ${walk.room(v).toFixed(2)}   way from home ${far.toFixed(1)}   ends ${(way.at(-1).angleTo(v) * head.R).toFixed(2)} before it`);
}
mkdirSync(new URL('./tmp/', import.meta.url), { recursive: true }); writeFileSync(to, Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), px]));
