// Draws public/home/foam.webp, the foam on the sea in the Uncredited block: bubbles of all sizes
// pressed into a sheet, some of them burst, with a web of thin films left over dark water.
// The tile is seamless, and every grey in it is equally common, so whoever cuts it at some height
// (../world/blocks/uncredited.js) also knows how much foam is left: a sheet, a lace, or threads.
//
//   node home/lab/make-foam.mjs

import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { mix, smooth } from '../story.js';
import { seeded } from '../world/look.js';

const SIZE = 256;
const FINE = 2; // drawn at twice the size, for soft edges
const BURST = 60; // how many of the large bubbles are open
const rand = seeded(11); // the same foam every time

// Lengths are shares of the tile. What leaves it on one side comes in again on the other.
const wrap = (d) => d - Math.round(d);

/** Soft noise around zero with `cells` bumps across the tile. Each octave adds bumps of half the size. */
function noise(cells, octaves) {
  const grid = Float32Array.from({ length: cells * cells }, rand);
  const finer = octaves > 1 ? noise(cells * 2, octaves - 1) : () => 0;
  const at = (i, j) => grid[(j % cells) * cells + (i % cells)] - 0.5;
  return (x, y) => {
    const i = Math.floor(x * cells), j = Math.floor(y * cells), u = smooth(0, 1, x * cells - i), v = smooth(0, 1, y * cells - j);
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v) + finer(x, y) / 2;
  };
}

/** Bubbles as [x, y, radius], large ones first. With `room` below 1 they press into each other; `rare` keeps the large ones few. */
function blow(count, large, small, room, rare = 1, bubbles = []) {
  const goal = bubbles.length + count;
  for (let tries = 0; bubbles.length < goal && tries < 1e5; tries++) { // no more than there is room for
    const x = rand(), y = rand(), r = small * (large / small) ** (((goal - bubbles.length) / count) ** rare);
    if (bubbles.every(([a, b, q]) => Math.sqrt(wrap(x - a) ** 2 + wrap(y - b) ** 2) > room * (r + q))) bubbles.push([x, y, r]);
  }
  return bubbles;
}

/** Tells for any point which bubble it is in, how far off the edge is (negative inside) and how hard the others press. */
function froth(bubbles) {
  const far = new Float32Array(bubbles.length);
  return (x, y) => {
    let index = 0;
    for (let k = 0; k < far.length; k++) {
      const bubble = bubbles[k], dx = wrap(x - bubble[0]), dy = wrap(y - bubble[1]);
      far[k] = Math.sqrt(dx * dx + dy * dy) - bubble[2];
      if (far[k] < far[index]) index = k;
    }
    const edge = far[index];
    /** 0 in the middle, 1 at the wall to the next bubble, 2 and more where walls meet: threads get thicker there. */
    const press = (soft) => {
      let sum = -1;
      for (const other of far) if (other < edge + 7 * soft) sum += Math.exp((edge - other) / soft);
      return sum;
    };
    return { index, edge, press, chance: (index * 0.618) % 1 };
  };
}
const wall = (press) => 1 - Math.exp(-1.5 * press);

const large = froth(blow(20, 0.08, 0.016, 0.72, 1, blow(BURST, 0.1, 0.02, 0.95)));
const films = froth(blow(360, 0.04, 0.012, 0.78));
const small = froth(blow(1300, 0.028, 0.0028, 0.9, 2.5));
const bend = [noise(3, 2), noise(3, 2)], fray = [noise(12, 3), noise(12, 3)];
const thick = noise(6, 2), body = noise(9, 4), patchy = noise(12, 2);

const foam = new Float32Array(SIZE * SIZE);
for (let j = 0; j < SIZE * FINE; j++) {
  for (let i = 0; i < SIZE * FINE; i++) {
    const x = (i + 0.5) / FINE / SIZE, y = (j + 0.5) / FINE / SIZE;
    const [dx, dy] = [0, 1].map((k) => 0.09 * bend[k](x, y) + 0.05 * fray[k](x, y));
    const bubble = large(x + dx, y + dy), hole = small(x + 0.6 * dx, y + 0.6 * dy), uneven = patchy(x, y);

    // the sheet is thickest along the walls and round the small holes
    let h = 0.5 + 0.45 * body(x, y) + (1 + 1.6 * thick(x, y)) * (0.42 * wall(bubble.press(0.012)) + 0.35 * Math.exp(-Math.max(hole.edge, 0) / 0.004));
    if (hole.edge < 0.0015) h = mix(h, 0.08 + 0.3 * wall(hole.press(0.0025)), smooth(0.0015, -0.002, hole.edge) * mix(0.7, 1, hole.chance));
    if (bubble.index < BURST) {
      const film = films(x + dx, y + dy);
      const web = (0.3 * wall(film.press(0.0032)) + 0.16 * wall(0.6 * film.press(0.01))) * (0.8 + uneven) + 0.1 * film.chance;
      h = mix(h, web, smooth(0.54, 0.36, bubble.press(0.022) + 0.3 * uneven));
    }
    foam[Math.floor(j / FINE) * SIZE + Math.floor(i / FINE)] += h;
  }
}

const grey = new Array(foam.length);
[...foam.keys()].sort((a, b) => foam[a] - foam[b]).forEach((at, rank) => { grey[at] = Math.floor((256 * rank) / foam.length); });

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const tab = await browser.newPage();
  const webp = await tab.evaluate(([values, size]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const image = new ImageData(size, size);
    values.forEach((v, i) => image.data.set([v, v, v, 255], i * 4));
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.8).split(',')[1];
  }, [grey, SIZE]);
  const file = Buffer.from(webp, 'base64');
  writeFileSync(new URL('../../public/home/foam.webp', import.meta.url), file);
  console.log(`public/home/foam.webp  ${SIZE}x${SIZE}  ${(file.length / 1024).toFixed(0)} KB`);
} finally {
  await browser.close();
}
