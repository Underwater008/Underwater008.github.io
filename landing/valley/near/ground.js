// The ground as numbers: what feet stand on. Heights every half metre from a file, between them a smooth spline.
// The grid counts z away from the eye of the painting (as the bake does): v = -z of three.js.

export const X0 = -260, V0 = -60, D = .5, NX = 921, NV = 1521, X1 = X0 + (NX - 1) * D, V1 = V0 + (NV - 1) * D;

async function unzip(url) {
  const file = await fetch(url); if (!file.ok) throw new Error(`${url}: ${file.status}`);
  return new Uint8Array(await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
/** Unpacks heights.bin (see bake/pack.py) into metres. */
export async function loadHeights(url) {
  const bytes = await unzip(url), n = NX * NV, q = new Int32Array(n), h = new Float32Array(n);
  for (let j = 0, c = 0; j < NV; j++) for (let i = 0; i < NX; i++, c++) {
    const z = bytes[c] | bytes[c + n] << 8, r = z & 1 ? -(z + 1 >> 1) : z >> 1;
    q[c] = r + (i ? j ? q[c - 1] + q[c - NX] - q[c - NX - 1] : q[c - 1] : j ? q[c - NX] : 0); h[c] = q[c] / 100 - 4;
  }
  return h;
}

/** Water stands in a hollow: raises the ground around (x, v) to a level. */
export function flood(h, { x, v, level }) {
  const open = [Math.round((v - V0) / D) * NX + Math.round((x - X0) / D)]; let n = 0;
  while (open.length) { const c = open.pop(); if (h[c] >= level) continue; h[c] = level; n++; open.push(c - 1, c + 1, c - NX, c + NX); }
  return n;
}

export const MW = 461, MH = 761;
/** Takes a lump out of the river: nothing of ours is there any more, Far draws its water. */
export function clear(h, masks, { x, v, r }) {
  for (let j = Math.ceil(v - r - V0); j <= v + r - V0; j++) for (let i = Math.ceil(x - r - X0); i <= x + r - X0; i++) masks[(j * MW + i) * 4 + 3] = 255;
  for (let j = Math.ceil((v - r - V0) / D); j <= (v + r - V0) / D; j++) for (let i = Math.ceil((x - r - X0) / D); i <= (x + r - X0) / D; i++) h[j * NX + i] = Math.min(h[j * NX + i], -.3);
}
/** Unpacks masks.bin or light.bin: four bytes every metre. */
export async function loadPlanes(url) {
  const bytes = await unzip(url), n = MW * MH, out = new Uint8Array(n * 4);
  for (let k = 0, c = 0; k < 4; k++) for (let j = 0, q = k; j < MH; j++) for (let i = 0; i < MW; i++, c++, q += 4) out[q] = bytes[c] + (i ? j ? out[q - 4] + out[q - MW * 4] >> 1 : out[q - 4] : j ? out[q - MW * 4] : 0);
  return out;
}
/** Reads four bytes at (x, v), filtered as a texture is; into out, 0..1. */
export function readPlanes(a, x, v, out) {
  const u = Math.min(MW - 1.0001, Math.max(0, x - X0)), w = Math.min(MH - 1.0001, Math.max(0, v - V0)), i = u | 0, j = w | 0, s = u - i, t = w - j, k = (j * MW + i) * 4, n = MW * 4;
  for (let c = 0; c < 4; c++) out[c] = ((a[k + c] * (1 - s) + a[k + 4 + c] * s) * (1 - t) + (a[k + n + c] * (1 - s) + a[k + n + 4 + c] * s) * t) / 255;
  return out;
}

/** Cubic B-spline through the grid h: the same sum as in the shader. */
export function spline(h, x, v) {
  const a = Math.min(NX - 3.001, Math.max(1, (x - X0) / D)), b = Math.min(NV - 3.001, Math.max(1, (v - V0) / D)), i = a | 0, j = b | 0, s = a - i, t = b - j;
  const s2 = s * s, s3 = s2 * s, t2 = t * t, t3 = t2 * t, r = 1 - s, u = 1 - t;
  const w0 = r * r * r / 6, w1 = (3 * s3 - 6 * s2 + 4) / 6, w2 = (-3 * s3 + 3 * s2 + 3 * s + 1) / 6, w3 = s3 / 6;
  let k = (j - 1) * NX + i - 1;
  const p = h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3; k += NX;
  const q = h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3; k += NX;
  const y = h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3; k += NX;
  const z = h[k] * w0 + h[k + 1] * w1 + h[k + 2] * w2 + h[k + 3] * w3;
  return p * (u * u * u / 6) + q * ((3 * t3 - 6 * t2 + 4) / 6) + y * ((-3 * t3 + 3 * t2 + 3 * t + 1) / 6) + z * (t3 / 6);
}
