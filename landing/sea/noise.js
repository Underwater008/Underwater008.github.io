/** Four different clouds of noise in one picture that repeats without a seam. */
export function createNoise(gl) {
  const SIZE = 256, data = new Uint8Array(SIZE * SIZE * 4), sum = new Float32Array(SIZE * SIZE);
  let state = 20261226;
  const random = () => { state = Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((state ^ (state >>> 13)) >>> 0) / 4294967296; };
  for (let channel = 0; channel < 4; channel++) {
    sum.fill(0);
    let total = 0;
    for (let cells = 4, weight = 1; cells <= 64; cells *= 2, weight *= 0.55) {
      const grid = Float32Array.from({ length: cells * cells }, random), scale = cells / SIZE;
      total += weight;
      for (let y = 0; y < SIZE; y++) {
        const gy = y * scale, y0 = Math.floor(gy), fy = gy - y0, ty = fy * fy * (3 - 2 * fy), r0 = y0 * cells, r1 = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < SIZE; x++) {
          const gx = x * scale, x0 = Math.floor(gx), fx = gx - x0, tx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % cells;
          const upper = grid[r0 + x0] + (grid[r0 + x1] - grid[r0 + x0]) * tx, below = grid[r1 + x0] + (grid[r1 + x1] - grid[r1 + x0]) * tx;
          sum[y * SIZE + x] += weight * (upper + (below - upper) * ty);
        }
      }
    }
    for (let i = 0; i < sum.length; i++) data[i * 4 + channel] = Math.min(255, Math.max(0, Math.round(255 * ((sum[i] / total - 0.5) * 1.5 + 0.5))));
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
