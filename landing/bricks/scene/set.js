// What stands on the ground when the page opens: four letters and a few things somebody began.

import { batch } from './look.js';

/** Rows from the ground up, each a list of [first stud, length]. */
const LETTERS = {
  X: [[[0, 3], [8, 3]], [[1, 3], [7, 3]], [[2, 3], [6, 3]], [[3, 5]], [[4, 3]], [[3, 5]], [[2, 3], [6, 3]], [[1, 3], [7, 3]], [[0, 3], [8, 3]]],
  I: Array.from({ length: 9 }, () => [[0, 3]]),
  A: [[[0, 3], [6, 3]], [[0, 3], [6, 3]], [[0, 3], [6, 3]], [[0, 9]], [[0, 9]], [[0, 3], [6, 3]], [[0, 3], [6, 3]], [[1, 7]], [[2, 5]]],
  O: [[[1, 7]], [[0, 9]], [[0, 3], [6, 3]], [[0, 3], [6, 3]], [[0, 3], [6, 3]], [[0, 3], [6, 3]], [[0, 3], [6, 3]], [[0, 9]], [[1, 7]]],
};
/** The colour of each letter, and the one that was used when it ran out. */
const PAINT = { X: ['blush', 'milk'], I: ['poppy', 'blush'], A: ['milk', 'blush'], O: ['ocean', 'milk'] };

export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Splits a run into bricks the way a builder would: no seam above a seam, nothing left hanging. */
function split([start, length], below, seams, rnd) {
  let best = null, bestScore = 1e9;
  for (let attempt = 0; attempt < 40; attempt++) {
    const parts = [];
    for (let left = length; left > 0;) {
      const fits = [1, 2, 3, 4, 6].filter((n) => n <= left), n = fits[Math.floor(rnd() * fits.length)];
      parts.push(n);
      left -= n;
    }
    let x = start, score = rnd() + parts.length * 0.9;
    for (const n of parts) {
      if (x > start && seams.has(x)) score += 6;
      if (n === 1) score += 3;
      if (below && !below.some(([s, l]) => x < s + l && x + n > s)) score += 100;
      x += n;
    }
    if (score < bestScore) { best = parts; bestScore = score; }
  }
  return best;
}

/** All bricks of one letter with its lower left corner at (x, y, z); four studs deep. */
function letter(name, index, x, y, z, rnd) {
  const bricks = [];
  let below = null, seams = new Set();
  LETTERS[name].forEach((row, r) => {
    const next = new Set();
    for (const run of row) for (const half of [0, 2]) {
      let at = run[0];
      for (const n of split(run, below, seams, rnd)) {
        if (at > run[0] && half === 2) next.add(at);
        bricks.push({ x: x + at, y: y + r, z: z + half, w: n, d: 2, letter: index, row: r, color: batch(PAINT[name][rnd() < 0.86 ? 0 : 1], rnd) });
        at += n;
      }
    }
    below = row;
    seams = next;
  });
  return bricks;
}

/** The whole arrangement, for a wide or a tall window, and how to look at it. */
export function arrange(tall) {
  const rnd = random(11), bricks = [];
  const loose = (x, y, z, w, d, color) => bricks.push({ x, y, z, w, d, letter: -1, row: y, color: batch(color, rnd) });
  if (tall) {
    bricks.push(...letter('X', 0, -10, 10, -2, rnd), ...letter('I', 1, 5, 10, -2, rnd), ...letter('A', 2, -10, 0, -2, rnd), ...letter('O', 3, 1, 0, -2, rnd));
    for (const z of [-2, 0]) for (const [x, w] of z ? [[-10, 6], [-4, 4], [0, 6], [6, 4]] : [[-10, 4], [-6, 6], [0, 4], [4, 6]]) bricks.push({ x, y: 9, z, w, d: 2, letter: 4, row: 9, color: batch('milk', rnd) });
    loose(4, 0, 8, 4, 2, 'poppy');
    loose(-9, 0, 5, 2, 2, 'ocean');
  } else {
    let x = -19;
    ['X', 'I', 'A', 'O'].forEach((name, i) => { bricks.push(...letter(name, i, x, 0, -2, rnd)); x += [13, 5, 11, 0][i]; });
    loose(21, 0, 7, 2, 4, 'milk');
    loose(19, 0, 7, 2, 4, 'milk');
    loose(19, 1, 7, 2, 4, 'milk');
    loose(19, 2, 7, 2, 2, 'poppy');
    loose(5, 0, 17, 4, 2, 'poppy');
    loose(-25, 0, 4, 4, 2, 'milk');
    loose(-25, 1, 4, 2, 2, 'ocean');
  }
  for (const b of bricks) b.seed = rnd();
  return {
    bricks,
    view: tall
      ? { yaw: -0.3, pitch: 0.27, distance: 108, target: [0, 8.5, 0], wide: 25.5, high: 42 }
      : { yaw: -0.34, pitch: 0.3, distance: 108, target: [0, 3, 0], wide: 54, high: 34 },
    // where the typed letters fall: first stud, first row, studs in a row, width of one
    line: tall ? { x: -11, z: 8, length: 22, w: 2, rows: 4, gap: 5, over: 27, floor: -4 } : { x: -17, z: 6, length: 34, w: 1, rows: 3, gap: 4, over: 14, floor: -4 },
    // bricks fade in between these heights while they rain, so that they never cover the name in the corner
    ceiling: tall ? [25, 31] : [12, 16.5],
    play: tall ? [-13, -8, 13, 15] : [-29, -12, 29, 22],
  };
}
