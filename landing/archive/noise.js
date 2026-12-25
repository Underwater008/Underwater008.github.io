// One square of smooth noise that repeats without a seam. Four kinds side by side:
// red and green are soft and broad, blue billows like cloud tops, alpha is fine.

const SIZE = 512;

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function octave(out, channel, cells, gain, billow, rnd) {
  const gx = new Float32Array(cells * cells), gy = new Float32Array(cells * cells);
  for (let i = 0; i < gx.length; i++) {
    const a = rnd() * Math.PI * 2;
    gx[i] = Math.cos(a); gy[i] = Math.sin(a);
  }
  const span = SIZE / cells;
  for (let y = 0; y < SIZE; y++) {
    const j = Math.floor(y / span), v = y / span - j, sv = v * v * v * (v * (v * 6 - 15) + 10);
    const row = j * cells, below = ((j + 1) % cells) * cells;
    for (let x = 0; x < SIZE; x++) {
      const i = Math.floor(x / span), u = x / span - i, su = u * u * u * (u * (u * 6 - 15) + 10), next = (i + 1) % cells;
      const a = gx[row + i] * u + gy[row + i] * v, b = gx[row + next] * (u - 1) + gy[row + next] * v;
      const c = gx[below + i] * u + gy[below + i] * (v - 1), d = gx[below + next] * (u - 1) + gy[below + next] * (v - 1);
      const top = a + (b - a) * su, value = top + (c + (d - c) * su - top) * sv;
      out[(y * SIZE + x) * 4 + channel] += gain * (billow ? Math.abs(value) : value);
    }
  }
}

function level(data, channel) { // mean one half, nearly everything between 0 and 1
  let mean = 0, spread = 0;
  const n = data.length / 4;
  for (let i = channel; i < data.length; i += 4) mean += data[i] / n;
  for (let i = channel; i < data.length; i += 4) spread += (data[i] - mean) ** 2 / n;
  const k = 0.18 / Math.sqrt(spread);
  for (let i = channel; i < data.length; i += 4) data[i] = Math.min(1, Math.max(0, 0.5 + (data[i] - mean) * k));
}

export function noiseTexture(gl) {
  const rnd = random(20);
  let data = new Float32Array(SIZE * SIZE * 4);
  for (let cells = 4, gain = 1; cells <= 64; cells *= 2, gain *= 0.5) {
    octave(data, 0, cells, gain, false, rnd);
    octave(data, 1, cells, gain, false, rnd);
    octave(data, 2, cells, gain, true, rnd);
  }
  for (let cells = 16, gain = 1; cells <= 128; cells *= 2, gain *= 0.6) octave(data, 3, cells, gain, false, rnd);
  for (let channel = 0; channel < 4; channel++) level(data, channel);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  // Half floats, because eight bits show as steps when a cloud fills the screen. Such a texture
  // cannot always make its own smaller copies, so they are made here.
  for (let size = SIZE, mip = 0; ; size /= 2, mip++) {
    gl.texImage2D(gl.TEXTURE_2D, mip, gl.RGBA16F, size, size, 0, gl.RGBA, gl.FLOAT, data);
    if (size === 1) break;
    const half = size / 2, small = new Float32Array(half * half * 4);
    for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) for (let c = 0; c < 4; c++) {
      const i = (y * 2 * size + x * 2) * 4 + c;
      small[(y * half + x) * 4 + c] = (data[i] + data[i + 4] + data[i + size * 4] + data[i + size * 4 + 4]) / 4;
    }
    data = small;
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return texture;
}
