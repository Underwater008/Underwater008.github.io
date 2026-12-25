// node home/lab/make-stills.mjs: photographs the film. Writes public/home/og.jpg, the picture
// people see when the link is shared, and the stills in the picture-book version of the page.
// Takes a minute or two without a graphics chip. Run it after changing how things look.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const server = process.argv[2] ? null : await (await import('vite')).createServer({ server: { hmr: false, port: 5211 }, logLevel: 'warn' });
await server?.listen();
const base = process.argv[2] || server.resolvedUrls.local[0];
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

const SHOTS = [
  { file: 'og.jpg', width: 1200, height: 630, beat: 0, hide: '.corner, .hint, .talk', style: '.title .caption { zoom: 1.5 }' }, // keeps the name, large enough for a small preview
  { file: 'still-title.webp', width: 1600, height: 900, beat: 0 },
  { file: 'still-title-tall.webp', width: 390, height: 750, dpr: 2, beat: 0 },
  { file: 'still-gate.webp', width: 1280, height: 720, beat: 10 },
];
const only = process.argv[3];

for (const { file, width, height, dpr = 1, beat, hide = '.caption, .corner, .hint, .talk, .stack', style = '' } of SHOTS) {
  if (only && !file.includes(only)) continue;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  await page.route(/functions\/v1\//, (route) => route.abort());
  await page.goto(`${base}?scale=1`);
  await page.waitForFunction(() => window.__skipIntro && !document.documentElement.classList.contains('loading'), null, { timeout: 90000 });
  await page.addStyleTag({ content: `${hide} { display: none !important } ${style}` });
  await page.evaluate((b) => {
    window.__skipIntro();
    scrollTo(0, b * document.querySelector('[data-beat]').offsetHeight);
    window.__scroll.rest();
  }, beat);
  const start = await page.evaluate(() => window.__stage.t);
  await page.waitForFunction((t) => window.__stage.t > t + 1.2, start, { timeout: 120000 }); // let everything settle
  if (file.endsWith('.jpg')) await page.screenshot({ path: `public/home/${file}`, type: 'jpeg', quality: 86 });
  else {
    const png = (await page.screenshot()).toString('base64');
    const webp = await page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.8).split(',')[1];
    }, png);
    await writeFile(`public/home/${file}`, Buffer.from(webp, 'base64'));
  }
  console.log(file);
  await page.close();
}
await browser.close();
await server?.close();
