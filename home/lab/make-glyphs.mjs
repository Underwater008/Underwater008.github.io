// Draws public/home/glyphs.webp, the type case behind the world made of writing: every
// character of Recursive Mono in five weights, white on black, four times the size it is
// shown at. GLYPHS and TYPE in ../world/post.js say what goes where.
//
//   node home/lab/make-glyphs.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { GLYPHS, TYPE } from '../world/post.js';

const [w, h] = TYPE.cell;
const columns = TYPE.columns;
const rows = Math.ceil(GLYPHS.length / columns) * TYPE.weights.length;
const lift = -4; // centres the letters between the tallest accent and the lowest tail
const font = readFileSync(new URL('../../public/home/recursive.woff2', import.meta.url), 'base64');
const escape = (c) => `&#${c.codePointAt(0)};`;

const page = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Recursive; src: url(data:font/woff2;base64,${font}); font-weight: 300 1000 }
  body { margin: 0; background: #000; color: #fff; font-family: Recursive; font-size: ${h * 0.92}px; font-variation-settings: 'MONO' 1, 'CASL' 0 }
  div { display: grid; grid-template-columns: repeat(${columns}, ${w}px); grid-auto-rows: ${h}px }
  i { font-style: normal; line-height: ${h}px; margin-top: ${lift}px; overflow: visible; white-space: pre }
</style>${TYPE.weights.map((weight) => `<div style="font-weight:${weight}">${[...GLYPHS].map((c) => `<i>${escape(c)}</i>`).join('')}</div>`).join('')}`;

const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ['--font-render-hinting=none'] });
try {
  const tab = await browser.newPage({ viewport: { width: columns * w, height: rows * h } });
  await tab.setContent(page);
  await tab.evaluate(() => document.fonts.ready);
  const png = (await tab.screenshot()).toString('base64');
  // quality 1 is lossless in Chromium
  const webp = await tab.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 1).split(',')[1];
  }, png);
  const file = Buffer.from(webp, 'base64');
  writeFileSync(new URL('../../public/home/glyphs.webp', import.meta.url), file);
  console.log(`public/home/glyphs.webp  ${columns * w}x${rows * h}  ${(file.length / 1024).toFixed(0)} KB`);
} finally {
  await browser.close();
}
