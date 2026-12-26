// Writes the plan of the planet as plain triangles for light.cpp:  node scene.mjs tmp/scene.bin
import { writeFileSync } from 'node:fs';
import { linear, paint } from '../../kit.js';
import { plan, plaster } from '../world.js';

const paints = { ...paint, ...plaster }, names = Object.keys(paints), WALK = { solid: 0, floor: 1, stairs: 2, water: 3, curb: 4, nothing: 5 };
export function scene() {
  const world = plan(), bones = [], ghost = []; let nv = 0, nt = 0;
  for (const it of world.things) { it.bone = bones.length; bones.push({ thing: it }); ghost.push(0); for (const m of it.moving) { bones.push({ thing: it, moving: m }); ghost.push(m.ghost ? 1 : 0); } for (const p of it.parts) { nv += p.mesh.p.length / 3; nt += p.mesh.i.length / 3; } }
  if (bones.length > 254) throw new Error(`${bones.length} things that move by themselves: too many for one byte`);
  return { world, bones, ghost, nv, nt, names, paints };
}
if (process.argv[2]) {
  const { world, bones, ghost, nv, nt } = scene(), head = 16 + names.length * 12 + bones.length, out = Buffer.alloc(head + nv * 32 + nt * 12); let o = 0, i = head + nv * 32, base = 0;
  for (const v of [nv, nt, names.length, bones.length]) o = out.writeInt32LE(v, o);
  for (const n of names) { const c = linear(paints[n]); for (const v of [c.r, c.g, c.b]) o = out.writeFloatLE(v, o); }
  for (const g of ghost) o = out.writeUInt8(g, o);
  for (const it of world.things) for (const p of it.parts) {
    const { p: P, n: N, i: I } = p.mesh;
    for (let k = 0; k < P.length; k += 3) {
      const l = Math.hypot(P[k], P[k + 1], P[k + 2]), up = (N[k] * P[k] + N[k + 1] * P[k + 1] + N[k + 2] * P[k + 2]) / l;
      for (const v of [P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2]]) o = out.writeFloatLE(v, o);
      o = out.writeUInt8(names.indexOf(p.paint), o); o = out.writeUInt8(p.top && up > p.top ? 255 : 0, o); o = out.writeUInt8((p.glow ? 1 : 0) + (p.water ? 2 : 0) + (p.print ? 4 : 0), o); o = out.writeUInt8(WALK[p.walk ?? 'solid'], o);
      o = out.writeUInt16LE(it.bone + (p.bone ?? 0), o); o = out.writeUInt16LE(it.bone, o);
    }
    for (const v of I) i = out.writeUInt32LE(v + base, i); base += P.length / 3;
  }
  writeFileSync(process.argv[2], out); console.log(`${world.things.length} things, ${bones.length} bones, ${nv} vertices, ${nt} triangles`);
}
