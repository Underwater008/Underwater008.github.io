// Fetches and unpacks planet.bin (written by bake/pack.mjs) and the light on the ground.
import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from 'three';

async function unzip(buffer) {
  if (new Uint8Array(buffer, 0, 2).join() !== '31,139') return buffer; // a server may have unpacked it already
  if (typeof DecompressionStream === 'function') return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js'); const out = gunzipSync(new Uint8Array(buffer)); return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}
/** The differences become numbers again. */
function sum(a) { for (let k = 1; k < a.length; k++) a[k] += a[k - 1]; return a; }

export async function loadPlanet() {
  const file = await fetch(new URL('./planet.bin', import.meta.url)); if (!file.ok) throw new Error(`planet.bin: ${file.status}`);
  const data = await unzip(await file.arrayBuffer()), size = new DataView(data).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))), start = 4 + size;
  const types = { Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array }, part = (name) => { const [at, length, type] = head.parts[name]; return new types[type](data, start + at, length); };
  const n = head.vertices, spot = new Int16Array(n * 4), lean = new Int8Array(n * 4), light = new Uint8Array(n * 4), weave = (out, names) => names.forEach((name, c) => { const a = sum(part(name)); for (let k = 0; k < n; k++) out[k * 4 + c] = a[k]; });
  weave(spot, ['x', 'y', 'z', 'bone']); weave(lean, ['nx', 'ny', 'nz', 'floor']); weave(light, ['r', 'g', 'b', 'code']);
  const back = part('index'), index = n > 65535 ? new Uint32Array(back.length) : new Uint16Array(back.length); for (let k = 0, high = 0; k < back.length; k++) { index[k] = high - back[k]; if (back[k] === 0) high++; }
  const list = (name) => (head.parts[name] ? Uint32Array.from(sum(part(name))) : index); // lighter meshes over the same vertices: bake/thin.mjs
  return { head, spot, lean, light, index, shade: list('shade'), tiny: list('tiny'), height: sum(part('height')), dist: sum(part('dist')), who: sum(part('who')) };
}

export async function loadGroundLight() {
  const image = new Image(); image.src = new URL('./light.webp', import.meta.url).href; await image.decode();
  const map = new Texture(image); Object.assign(map, { colorSpace: SRGBColorSpace, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4, flipY: false, needsUpdate: true });
  return map;
}
