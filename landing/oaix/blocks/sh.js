// Spherical harmonics up to the third band: sixteen numbers that describe light or darkness from all directions, z is the pole.
export function harmonics(x, y, z, out = new Float32Array(16)) {
  const xx = x * x, yy = y * y, zz = z * z;
  out[0] = .282095; out[1] = .488603 * y; out[2] = .488603 * z; out[3] = .488603 * x;
  out[4] = 1.092548 * x * y; out[5] = 1.092548 * y * z; out[6] = .315392 * (3 * zz - 1); out[7] = 1.092548 * x * z; out[8] = .546274 * (xx - yy);
  out[9] = .590044 * y * (3 * xx - yy); out[10] = 2.890611 * x * y * z; out[11] = .457046 * y * (5 * zz - 1); out[12] = .373176 * z * (5 * zz - 3); out[13] = .457046 * x * (5 * zz - 1); out[14] = 1.445306 * z * (xx - yy); out[15] = .590044 * x * (xx - 3 * yy);
  return out;
}
export const band = [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3];
const order = [0, -1, 0, 1, -2, -1, 0, 1, 2, -3, -2, -1, 0, 1, 2, 3], partner = [0, 3, 2, 1, 8, 7, 6, 5, 4, 15, 14, 13, 12, 11, 10, 9];

/** Weights of the bands for a round window of this half angle, which gives a surface facing it exactly 1. */
export function windowBands(angle) {
  const n = 400, bright = 1 / (Math.PI * Math.sin(angle) ** 2), a = [0, 0, 0, 0], c0 = Math.cos(angle);
  for (let i = 0; i < n; i++) { const x = c0 + (1 - c0) * (i + .5) / n, w = 2 * Math.PI * bright * (1 - c0) / n; a[0] += w; a[1] += w * x; a[2] += w * (1.5 * x * x - .5); a[3] += w * (2.5 * x ** 3 - 1.5 * x); }
  return a;
}
/** The same sixteen numbers after a turn around z. */
export function turnZ(from, at, angle, out, to) {
  for (let i = 0; i < 16; i++) { const m = order[i]; if (m === 0) { out[to + i] = from[at + i]; continue; } const c = Math.cos(Math.abs(m) * angle), s = Math.sin(Math.abs(m) * angle), a = from[at + i], b = from[at + partner[i]]; out[to + i] = m > 0 ? a * c - b * s : a * c + b * s; }
}
/** A ring looks the same all the way round, so one slice is baked and turned. Its vertices come side by side, each side in rows across: [first vertex, columns, rows]. */
export function slices(position, around) {
  const out = []; for (let v = 0; v < position.count;) { let columns = 0; while (v + columns < position.count && Math.abs(position.getY(v + columns)) < 1e-5 && position.getX(v + columns) > 0) columns++; out.push([v, columns, around + 1]); v += columns * (around + 1); }
  return out;
}
