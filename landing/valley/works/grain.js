// A small seamless block of noise in three directions: for flames, bark, stone and ash. r, g: soft and independent, b: finer, a: finest.
import { Data3DTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

const N = 32; let kept = null;
export function grainTexture() {
  if (kept) return kept;
  const out = new Uint8Array(N ** 3 * 4), fade = (t) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
  let seed = 11; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  [[4, 2], [4, 2], [8, 1], [16, 1]].forEach(([base, octaves], c) => {
    const sum = new Float32Array(N ** 3); let total = 0;
    for (let o = 0; o < octaves; o++) {
      const cells = base << o, amp = .5 ** o, g = new Float32Array(cells ** 3 * 3); total += amp;
      for (let i = 0; i < cells ** 3; i++) { const u = random() * 2 - 1, a = random() * 6.2832, r = Math.sqrt(1 - u * u); g.set([r * Math.cos(a), r * Math.sin(a), u], i * 3); }
      const slope = (i, j, k, x, y, z) => { const n = (((k % cells) * cells + (j % cells)) * cells + (i % cells)) * 3; return g[n] * x + g[n + 1] * y + g[n + 2] * z; };
      for (let z = 0, n = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, n++) {
        const u = (x + .5) / N * cells, v = (y + .5) / N * cells, w = (z + .5) / N * cells, i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, d = w - k, A = fade(a), B = fade(b), D = fade(d);
        const e = (kk, dd) => mix(mix(slope(i, j, kk, a, b, dd), slope(i + 1, j, kk, a - 1, b, dd), A), mix(slope(i, j + 1, kk, a, b - 1, dd), slope(i + 1, j + 1, kk, a - 1, b - 1, dd), A), B);
        sum[n] += amp * mix(e(k, d), e(k + 1, d - 1), D);
      }
    }
    let most = 0; for (const s of sum) most = Math.max(most, Math.abs(s));
    for (let n = 0; n < sum.length; n++) out[n * 4 + c] = Math.round((sum[n] / most * .5 + .5) * 255);
  });
  kept = new Data3DTexture(out, N, N, N); kept.format = RGBAFormat; kept.type = UnsignedByteType; kept.unpackAlignment = 1;
  kept.wrapS = kept.wrapT = kept.wrapR = RepeatWrapping; kept.minFilter = kept.magFilter = LinearFilter; kept.needsUpdate = true;
  return kept;
}
