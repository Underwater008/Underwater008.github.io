// The surface of painted wood: slow strokes of a brush, a little plaster grain. One tile, kept as slopes (r, g) and tone (b).
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

export function createSkin(size = 512) {
  let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, all = size * size, height = new Float32Array(all), tones = new Float32Array(all), left = new Uint16Array(size), right = new Uint16Array(size), part = new Float32Array(size), row = new Float32Array(size), fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  /** Adds smooth noise that repeats after the tile, nx × ny knots, to the height and to the tone. */
  const noise = (nx, ny, high, tone) => {
    const knots = Float32Array.from({ length: nx * ny }, () => chance() * 2 - 1); for (let x = 0; x < size; x++) { const u = x / size * nx, i = Math.floor(u); left[x] = i % nx; right[x] = (i + 1) % nx; part[x] = fade(u - i); }
    let last = -1, a = 0, b = 0;
    for (let y = 0; y < size; y++) {
      const v = y / size * ny, j = Math.floor(v), f = fade(v - j); if (j !== last) { last = j; a = (j % ny) * nx; b = ((j + 1) % ny) * nx; }
      for (let x = 0; x < size; x++) { const l = left[x], r = right[x], p = part[x], n = (knots[a + l] + (knots[a + r] - knots[a + l]) * p) * (1 - f) + (knots[b + l] + (knots[b + r] - knots[b + l]) * p) * f; row[x] = n; }
      for (let x = 0, i = y * size; x < size; x++, i++) { height[i] += row[x] * high; tones[i] += row[x] * tone; }
    }
  };
  noise(8, 22, 2.6, .4); noise(30, 84, .5, .15); noise(5, 7, 4.5, .6); noise(22, 30, 1.3, 0); noise(size / 2, size / 2, .2, 0); noise(size, size, .11, .2);
  const data = new Uint8Array(all * 4), slope = (d) => { d *= .8; return 128 + 127 * (d < -1 ? -1 : d > 1 ? 1 : d); };
  for (let y = 0; y < size; y++) {
    const up = ((y + size - 1) % size) * size, here = y * size, down = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) { const i = (here + x) * 4, t = tones[here + x]; data[i] = slope(height[here + (x ? x - 1 : size - 1)] - height[here + (x + 1 < size ? x + 1 : 0)]); data[i + 1] = slope(height[up + x] - height[down + x]); data[i + 2] = 128 + 127 * (t < -1 ? -1 : t > 1 ? 1 : t); data[i + 3] = 255; }
  }
  const texture = new DataTexture(data, size, size); texture.wrapS = texture.wrapT = RepeatWrapping; texture.magFilter = LinearFilter; texture.minFilter = LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true;
  return texture;
}
