// Screenshot the workbench. One browser, several views, one contact sheet.
//
//   node home/lab/shot.mjs out.jpg [WxH] "m=woulder&orbit=20,12,5,0,.8,0" "m=woulder&orbit=90,12,5,0,.8,0" …
//
// Needs `npx vite --port 5199` running (or LAB=http://host:port).

import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, ...rest] = process.argv.slice(2);
const size = /^\d+x\d+$/.test(rest[0]) ? rest.shift().split('x').map(Number) : [720, 450];
const base = process.env.LAB || 'http://localhost:5199';
const dir = mkdtempSync(join(tmpdir(), 'lab-'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
const files = [];
try {
  for (const [i, view] of rest.entries()) {
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
    page.on('console', (m) => m.type() === 'error' && console.log(`[${i}] ${m.text().slice(0, 600)}`));
    page.on('pageerror', (e) => console.log(`[${i}] ${String(e).slice(0, 600)}`));
    // No live reload: someone saving a file must not restart a picture that is being taken.
    await page.addInitScript(() => { window.WebSocket = class extends EventTarget { send() {} close() {} }; });
    await page.goto(`${base}/home/lab/?${view}`, { waitUntil: 'commit' });
    try {
      await page.waitForFunction(() => window.__ready, null, { timeout: 45000 });
    } catch { console.log(`[${i}] timed out: ${await page.evaluate(() => document.getElementById('err')?.textContent)}`); }
    const file = join(dir, `${String(i).padStart(2, '0')}.png`);
    await page.screenshot({ path: file });
    console.log(`[${i}] ${JSON.stringify(await page.evaluate(() => window.__info || {}))}`);
    files.push(file);
    await page.close();
  }
} finally { await browser.close(); }
const cols = Math.min(files.length, Number(process.env.COLS || (files.length > 4 ? 3 : 2)));
if (files.length === 1) execFileSync('convert', [files[0], '-quality', '90', out]);
else execFileSync('montage', [...files, '-tile', `${cols}x`, '-geometry', '+4+4', '-background', '#222', '-quality', '88', out]);
rmSync(dir, { recursive: true });
console.log(out);
