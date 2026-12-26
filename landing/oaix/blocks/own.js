// Puts the baked own light (bake.mjs) onto a geometry: eight attributes of four small numbers.
import { InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import { ownLight } from './own-light.js';
import { slices, turnZ } from './sh.js';

export function addOwnLight(name, geometry, around) {
  const own = ownLight[name]; if (!own) return null;
  const text = atob(own.data), kept = text.length / 32, position = geometry.attributes.position, count = position.count, all = new Float32Array(count * 32), read = (i) => { const v = text.charCodeAt(i); return (v > 127 ? v - 256 : v) / 127; };
  if (name === 'ring') {
    const slice = new Float32Array(kept * 32), scale = own.scale; let from = 0; for (let i = 0; i < slice.length; i++) slice[i] = read(i) * scale[i % 32];
    const most = new Float32Array(32); // turning mixes the numbers of a band, so all are scaled anew
    for (const [first, columns, rows] of slices(position, around)) { for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) for (const half of [0, 16]) turnZ(slice, (from + i) * 32 + half, j / around * Math.PI * 2, all, (first + j * columns + i) * 32 + half); from += columns; }
    for (let i = 0; i < all.length; i++) most[i % 32] = Math.max(most[i % 32], Math.abs(all[i]), 1e-6);
    for (let i = 0; i < all.length; i++) all[i] /= most[i % 32]; own.scales = most;
  } else { if (kept !== count) throw new Error(`own light of ${name}: baked for ${kept} vertices, there are ${count}; run bake.mjs`); for (let i = 0; i < all.length; i++) all[i] = read(i); own.scales = Float32Array.from(own.scale); }
  const buffer = new InterleavedBuffer(Int8Array.from(all, (x) => Math.round(x * 127)), 32);
  for (let k = 0; k < 8; k++) geometry.setAttribute(`own${k}`, new InterleavedBufferAttribute(buffer, 4, k * 4, true));
  return { scales: own.scales, again: own.scale[32] };
}
