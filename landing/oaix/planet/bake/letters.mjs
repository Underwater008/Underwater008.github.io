// Outlines of the letters on the signs, from the page's typeface (Gabarito, weight 600, OFL):  node letters.mjs <folder with font files> ../signs.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, to] = process.argv.slice(2), { parse } = createRequire(import.meta.url)(`${dir}/x-opentype.js-1.3.4.tgz/package/dist/opentype.js`), file = readFileSync(`${dir}/old/package/files/gabarito-latin-600-normal.woff`);
const font = parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)), lines = ['Uncredited', 'Stellarune', 'JUNK', 'Consortium', 'Masterworks', 'of Horror', 'Fu', 'Eternal Love', 'Unattainable', 'Dream'], out = {}, r = (v) => Math.round(v * 1e4) / 1e4;
for (const text of lines) {
  const path = font.getPath(text, 0, 0, 1, { kerning: true }), contours = []; let now = null, x = 0, y = 0;
  for (const c of path.commands) {
    if (c.type === 'M') { now = [[c.x, -c.y]]; contours.push(now); } else if (c.type === 'L') now.push([c.x, -c.y]);
    else if (c.type === 'Q' || c.type === 'C') { const n = 3; for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; now.push(c.type === 'Q' ? [u * u * x + 2 * u * t * c.x1 + t * t * c.x, -(u * u * y + 2 * u * t * c.y1 + t * t * c.y)] : [u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, -(u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y)]); } }
    if (c.type !== 'Z') { x = c.x; y = c.y; }
  }
  // drop points that lie on a line, and the doubled last one
  const tidy = contours.map((c) => { c = c.filter((p, k) => { const q = c[(k + 1) % c.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; }); return c.filter((p, k) => { const a = c[(k + c.length - 1) % c.length], b = c[(k + 1) % c.length]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 2e-5 * Math.hypot(b[0] - a[0], b[1] - a[1]) * 10; }); });
  out[text] = { width: r(font.getAdvanceWidth(text, 1, { kerning: true })), contours: tidy.map((c) => c.map((p) => p.map(r))) };
}
out.cap = r(font.tables.os2.sCapHeight / font.unitsPerEm); out.x = r(font.tables.os2.sxHeight / font.unitsPerEm); writeFileSync(to, JSON.stringify(out)); console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.width ?? v} ${v.contours?.reduce((a, c) => a + c.length, 0) ?? ''}`).join('\n'));
