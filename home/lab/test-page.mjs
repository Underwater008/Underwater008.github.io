// npm run home:test: clicks through the real page. Starts its own server unless given one:
//   node home/lab/test-page.mjs [http://localhost:5173/] [name of one test]
// The chat endpoint is answered here, so nothing leaves this machine.
import { chromium } from 'playwright';

const [given, only] = process.argv.slice(2);
const server = given ? null : await (await import('vite')).createServer({ server: { hmr: false, port: 5210 }, logLevel: 'warn' });
await server?.listen();
const base = given || server.resolvedUrls.local[0];
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
let failed = 0, passed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra !== '' ? `  (${extra})` : ''}`); if (ok) passed++; else failed++; };

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

async function open({ chat, url = 'https://chat.test/functions/v1/woulder', before, query = '?scale=0.1', wait = true, missing, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 900, height: 560 }, ...options });
  const page = await context.newPage();
  if (before) await page.addInitScript(before);
  const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/status of (404|429|503)|was preloaded/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.route(/home\/config\.js/, (route) => route.fulfill({ contentType: 'text/javascript', body: `export const CHAT_URL = '${url}';` })); // the tests have a chat, whether the page has one or not
  await page.route(/functions\/v1\/woulder/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    requests.push(route.request().postDataJSON());
    await route.fulfill({ headers, ...(chat ?? { status: 404, body: '{}' }) });
  });
  if (missing) await page.route(missing, (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto(base + query);
  if (wait) await page.waitForFunction(() => !document.documentElement.classList.contains('loading'), null, { timeout: 60000 });
  return { page, errors, requests, done: () => context.close() };
}
const beat = (page) => page.evaluate(() => scrollY / document.querySelector('[data-beat]').offsetHeight);
const go = (page, b) => page.evaluate((n) => scrollTo(0, n * document.querySelector('[data-beat]').offsetHeight), b);
const until = (page, fn, arg, timeout = 45000) => // patient: without a graphics card everything happens in slow motion
  page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false);
const says = (page) => page.locator('.spoken').textContent();
const at = (page, b) => until(page, (n) => Math.abs(scrollY / document.querySelector('[data-beat]').offsetHeight - n) < 0.02, b);
const chatting = (page) => page.evaluate(() => document.querySelector('.talk').classList.contains('chat'));
const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };

const tests = {
  async story() {
    const { page, errors, done } = await open();
    check('starts at the title', (await beat(page)) === 0 && await page.locator('h1').isVisible());
    check('the box is hidden until Woulder is met', await page.locator('.talk').evaluate((e) => e.classList.contains('hidden') && e.inert));
    await go(page, 2);
    check('Woulder says hello', await until(page, () => !document.querySelector('.talk').classList.contains('hidden') && /Woulder/.test(document.querySelector('.talk-line').textContent)));
    await page.locator('.talk-next').click(); // finishes the line
    check('first tap on ▼ completes the line', await until(page, () => document.querySelector('.talk').classList.contains('done'), null, 1500));
    await page.locator('.talk-next').click();
    check('second tap goes to the first block', await until(page, () => Math.abs(scrollY / document.querySelector('[data-beat]').offsetHeight - 3) < 0.02));
    check('its caption is readable', await until(page, () => Number(getComputedStyle(document.querySelector('#uncredited .caption')).opacity) > 0.95));
    await go(page, 5.35);
    check('a half-finished scroll finishes itself', await until(page, () => { const b = scrollY / document.querySelector('[data-beat]').offsetHeight; return Math.abs(b - 6) < 0.02; }), (await beat(page)).toFixed(2));
    await page.locator('.corner a').click();
    check('All works goes to the credits', await until(page, () => scrollY / document.querySelector('[data-beat]').offsetHeight > 11.05));
    await page.waitForTimeout(700);
    const name = page.locator('.credits dt button', { hasText: 'Roomba OUT!' });
    await name.click();
    check('a name in the credits asks Woulder', await until(page, () => /Three rights/.test(document.querySelector('.spoken').textContent)), (await says(page)).slice(0, 60));
    await page.locator('.credits dt button', { hasText: 'Stellarune' }).click();
    check('a block in the credits goes back to it', await until(page, () => Math.abs(scrollY / document.querySelector('[data-beat]').offsetHeight - 6) < 0.02));
    const sound = page.locator('.corner button');
    await sound.click();
    check('sound turns on', (await sound.getAttribute('aria-pressed')) === 'true');
    await sound.click();
    check('and off', (await sound.getAttribute('aria-pressed')) === 'false');
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async localChat() {
    const { page, errors, requests, done } = await open();
    await go(page, 3);
    await until(page, () => !document.querySelector('.talk').classList.contains('hidden'));
    await page.locator('#ask').click();
    check('typing opens the chat', await until(page, () => document.querySelector('.talk').classList.contains('chat')));
    check('it suggests three questions', (await page.locator('.chip').count()) === 3);
    await page.locator('#ask').fill('tell me about the resin wishes');
    await page.keyboard.press('Enter');
    check('answers without a server', await until(page, () => /福|bless|wish/i.test(document.querySelector('.spoken').textContent)), (await says(page)).slice(0, 70));
    check('asked the server once', requests.length === 1);
    check('offers to show the block', await until(page, () => !!document.querySelector('.talk-log .show')));
    await page.locator('.talk-log .show').click();
    check('and shows it', await until(page, () => Math.abs(scrollY / document.querySelector('[data-beat]').offsetHeight - 7) < 0.02 && !document.querySelector('.talk').classList.contains('chat')));
    await page.locator('#ask').click();
    await page.keyboard.press('Escape');
    check('esc closes the chat', await until(page, () => !document.querySelector('.talk').classList.contains('chat')));
    await page.locator('#ask').click();
    await page.locator('.chip').first().click();
    await until(page, () => !!document.querySelector('.talk-log .a')?.textContent);
    check('remembers the server is off', requests.length === 1, requests.length);
    await until(page, () => document.querySelector('.chip'));
    await page.locator('#ask').fill('怎么联系 Xiao？');
    await page.keyboard.press('Enter');
    check('an address can be clicked', await until(page, () => document.querySelector('.talk-log .a a[href^="mailto:"]')));
    check('Chinese is marked as Chinese', await page.evaluate(() => [...document.querySelectorAll('.talk-log > *')].slice(-2).every((e) => e.lang === 'zh')));
    await page.mouse.move(450, 100);
    await page.mouse.wheel(0, 500);
    check('scrolling on closes the chat', await until(page, () => !document.querySelector('.talk').classList.contains('chat')));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async liveChat() {
    const parts = ['The sea is ', 'thousands of waves. ', '<b>bold</b> ', '[[show:', 'uncredited]]'];
    const body = parts.map((delta) => `data: ${JSON.stringify({ delta })}\n\n`).join('') + 'data: {"done":true,"remaining":19}\n\n';
    const { page, errors, requests, done } = await open({ chat: { status: 200, contentType: 'text/event-stream', body } });
    await go(page, 4);
    await until(page, () => !document.querySelector('.talk').classList.contains('hidden'));
    await page.locator('#ask').click();
    await page.locator('#ask').fill('how does the sea work?');
    await page.keyboard.press('Enter');
    check('streams an answer', await until(page, () => /thousands of waves/.test(document.querySelector('.talk-log .a')?.textContent ?? '')));
    const answer = await page.locator('.talk-log .a').textContent();
    check('the show tag is not printed', !/\[\[|\]\]/.test(answer), answer);
    check('markup stays text', /<b>bold<\/b>/.test(answer) && (await page.locator('.talk-log .a b').count()) === 0);
    check('sends the question and where the visitor is', requests[0]?.messages?.at(-1)?.content === 'how does the sea work?' && requests[0]?.context === 'junk', JSON.stringify(requests[0]).slice(0, 120));
    check('says answers can be wrong', await page.locator('.talk-note').isVisible());
    await until(page, () => document.querySelector('.chip'));
    await page.locator('#ask').fill('i want to die');
    await page.keyboard.press('Enter');
    check('distress gets an address to click at once, and is not sent anywhere', await until(page, () => document.querySelector('.talk-log a[href="https://findahelpline.com/"]')) && requests.length === 1, requests.length);
    await page.route(/functions\/v1\/woulder/, (route) => (/are you slow/.test(route.request().postData() ?? '') ? null : route.fallback())); // no answer ever comes
    await page.locator('#ask').fill('are you slow');
    await page.keyboard.press('Enter');
    await until(page, () => document.querySelector('.talk').classList.contains('thinking'));
    check('while Woulder is thinking there is nothing to click', (await page.locator('.chip').count()) === 0);
    await page.locator('#ask').fill('i want to die');
    await page.keyboard.press('Enter');
    check('a new question does not wait for the old one', await until(page, () => /findahelpline/.test(document.querySelector('.talk-log > :last-child').textContent) && !document.querySelector('.talk').classList.contains('thinking'), null, 5000));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async noChat() {
    const { page, errors, requests, done } = await open({ url: '' });
    await go(page, 3);
    await until(page, () => !document.querySelector('.talk').classList.contains('hidden'));
    await page.locator('#ask').click();
    check('without a live chat nothing is said about OpenAI', await until(page, () => document.querySelector('.talk').classList.contains('chat')) && await page.locator('.talk-note').isHidden());
    await page.locator('#ask').fill('Who is Xiao?');
    await page.keyboard.press('Enter');
    check('and Woulder answers from the notes', await until(page, () => /Zhixuan Xiao/.test(document.querySelector('.talk-log .a')?.textContent ?? '')) && requests.length === 0);
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async rateLimited() {
    const { page, done } = await open({ chat: { status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'rate_limited', message: 'That is a lot of questions. Come back tomorrow?', retryAfter: 3600 }) } });
    await go(page, 3);
    await until(page, () => !document.querySelector('.talk').classList.contains('hidden'));
    await page.locator('#ask').click();
    await page.locator('#ask').fill('Who is Xiao?');
    await page.keyboard.press('Enter');
    check('rate limited, but it still answers what it has notes on', await until(page, () => /Zhixuan Xiao/.test(document.querySelector('.talk-log .a')?.textContent ?? '')));
    await until(page, () => document.querySelector('.chip'));
    await page.locator('#ask').fill('How heavy is driftwood?');
    await page.keyboard.press('Enter');
    check('a rate limit is explained', await until(page, () => /tomorrow/i.test([...document.querySelectorAll('.talk-log .a')].at(-1)?.textContent ?? '')), await page.locator('.talk-log .a').last().textContent());
    await done();
  },
  // All captions lie on top of each other: what you see must be what you touch.
  async links() {
    for (const [name, options] of [['wide', {}], ['phone', phone]]) {
      const { page, done } = await open(options);
      const wrong = [];
      for (let b = 3; b <= 9; b++) {
        await go(page, b);
        await until(page, (n) => Number(getComputedStyle(document.querySelector(`[data-beat="${n}"] .caption`)).opacity) > 0.95, b);
        wrong.push(...await page.evaluate((n) => [...document.querySelectorAll(`[data-beat="${n}"] .links a`)].filter((a) => {
          const r = a.getBoundingClientRect();
          return !a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).map((a) => a.textContent), b));
      }
      check(`every link on screen can be hit (${name})`, wrong.length === 0, wrong.join(', '));
      if (name === 'wide') {
        await go(page, 6);
        await until(page, () => Number(getComputedStyle(document.querySelector('#stellarune .caption')).opacity) > 0.95);
        await Promise.all([page.waitForURL((url) => url.pathname !== '/', { waitUntil: 'commit' }), page.locator('#stellarune .links a').click()]);
        check('and opens its own page', new URL(page.url()).pathname === '/stellarune.html', page.url());
      }
      await done();
    }
  },
  async sizes() {
    const { page, errors, done } = await open(phone);
    await go(page, 5);
    await until(page, () => document.querySelector('.talk').classList.contains('done'));
    await page.setViewportSize({ width: 664, height: 390 });
    check('turning the phone stays with the block', await at(page, 5), (await beat(page)).toFixed(2));
    await page.setViewportSize(phone.viewport);
    check('and turning it back', await at(page, 5), (await beat(page)).toFixed(2));
    await page.locator('#ask').tap();
    await page.setViewportSize({ width: 390, height: 380 });
    await page.waitForTimeout(1500);
    check('a keyboard that shrinks the page leaves the chat open', await chatting(page) && await at(page, 5), (await beat(page)).toFixed(2));
    await page.setViewportSize(phone.viewport);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    await page.locator('#ask').tap();
    await page.evaluate(() => scrollBy(0, 300)); // what an iPhone does to show the field
    await page.waitForTimeout(1500);
    check('a keyboard that pushes the page up, too', await chatting(page) && await at(page, 5), (await beat(page)).toFixed(2));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
    const low = await open(), covered = []; // very low windows, also from zooming in
    for (const [width, height] of [[576, 316], [667, 280], [740, 268], [844, 340]]) {
      await low.page.setViewportSize({ width, height });
      for (const n of [4, 6]) {
        await go(low.page, n);
        await until(low.page, (n) => (n === 4 ? /planet/ : /dice/).test(document.querySelector('.talk-line').textContent), n);
        covered.push(...await low.page.evaluate((n) => [...document.querySelectorAll(`[data-beat="${n}"] .links a`)].filter((a) => a.getBoundingClientRect().bottom > document.querySelector('.talk').getBoundingClientRect().top + 3).map((a) => `${a.textContent} at ${innerWidth}x${innerHeight}`), n));
      }
    }
    check('in low windows no link is under the box', !covered.length, covered.join(', '));
    await low.done();
  },
  async fingers() {
    const { page, errors, done } = await open(phone);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await go(page, 3);
    await touch('touchStart', [195, 200]);
    await go(page, 3.4);
    await touch('touchStart', [195, 200], [215, 210]);
    await touch('touchEnd', [195, 200]);
    await page.waitForTimeout(1500);
    check('the page holds still under a finger', Math.abs((await beat(page)) - 3.4) < 0.02, (await beat(page)).toFixed(2));
    await touch('touchEnd');
    check('and comes to rest once the last one is lifted', await at(page, 4), (await beat(page)).toFixed(2));
    await until(page, () => /planet/.test(document.querySelector('.talk-line').textContent));
    await touch('touchStart', await page.evaluate(() => { const r = document.querySelector('.talk-line span').getBoundingClientRect(); return [r.left + 40, r.top + 10]; }));
    await go(page, 4.7); // Woulder begins another line, and the word under the finger is gone
    await until(page, () => /Foil/.test(document.querySelector('.talk-line').textContent));
    await touch('touchEnd');
    check('even when what was touched is no longer there', await at(page, 5), (await beat(page)).toFixed(2));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async paper() {
    const { page, errors, done } = await open();
    await go(page, 5);
    await until(page, () => /Foil/.test(document.querySelector('.talk-line').textContent));
    await page.evaluate(() => addEventListener('beforeprint', () => { window.printed = [...document.querySelectorAll('.work .said')].filter((e) => e.getBoundingClientRect().height > 0).length; }));
    await page.pdf();
    check('on paper every work is there', (await page.evaluate(() => window.printed)) === 7, await page.evaluate(() => window.printed));
    check('and then the film goes on where it was', await page.evaluate(() => document.documentElement.classList.contains('live')) && await at(page, 5), (await beat(page)).toFixed(2));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async inAHurry() {
    const { page, done } = await open();
    await go(page, 3);
    await until(page, () => !document.querySelector('.talk').classList.contains('hidden'));
    await page.evaluate(() => { const next = document.querySelector('.talk-next'); next.click(); next.click(); }); // off to the next block
    await page.waitForTimeout(400);
    await page.locator('#ask').click();
    await page.keyboard.type('what is this made of');
    await page.waitForTimeout(2500);
    check('a question typed while the page is moving is not lost', await chatting(page) && (await page.locator('#ask').inputValue()) === 'what is this made of');
    await page.keyboard.press('Escape');
    check('Esc hands the keyboard back to ▼', await page.evaluate(() => document.activeElement.className === 'talk-next'));
    await done();
  },
  async trouble() {
    const { page, done } = await open({ missing: /home\/main\.js|assets\/index-.*\.js/, wait: false });
    check('without its script the page can still be read', await until(page, () => !document.documentElement.className && document.querySelector('#stellarune .what').getBoundingClientRect().height > 0, null, 10000));
    await done();
    const foreign = await open();
    await foreign.page.evaluate(() => new Promise((r) => { const s = document.createElement('script'); s.onerror = r; s.src = 'http://localhost:9/x.js'; document.head.append(s); }));
    check('a script that is not ours may fail', await foreign.page.evaluate(() => document.documentElement.classList.contains('live')));
    await foreign.done();
    const book = await open({ query: '?book' });
    check('?book opens the picture book', await book.page.evaluate(() => !document.documentElement.classList.contains('live')) && await book.page.locator('.offer a').isVisible());
    await book.done();
    const zoomed = await open({ query: '', viewport: { width: 640, height: 500 } });
    if (await zoomed.page.evaluate(() => document.documentElement.classList.contains('live'))) {
      await go(zoomed.page, 5);
      await until(zoomed.page, () => /Foil/.test(document.querySelector('.talk-line').textContent));
      await zoomed.page.setViewportSize({ width: 320, height: 256 }); // 400 %
      check('zoomed far in, the film becomes a page to read, at the same place', await until(zoomed.page, () => !document.documentElement.classList.contains('live') && Math.abs(document.querySelector('#masterworks').getBoundingClientRect().top) < 40));
    }
    await zoomed.done();
  },
  async keyboard() {
    const { page, done } = await open();
    await page.keyboard.press('Tab');
    const first = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 30));
    check('Tab reaches something visible first', !!first, first);
    await page.evaluate(() => document.querySelector('#stellarune .links a').focus());
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    check('a link brings its beat along', await until(page, () => Math.abs(scrollY / document.querySelector('[data-beat]').offsetHeight - 6) < 0.05), (await beat(page)).toFixed(2));
    check('hidden buttons cannot be focused', await page.evaluate(() => { const b = document.querySelector('.stack'); b.focus(); return document.activeElement !== b; }));
    const tab = async (n) => { for (let i = 0; i < n; i++) await page.keyboard.press('Tab'); return page.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.getAttribute('aria-label') || document.activeElement.id); };
    await until(page, () => !document.querySelector('.talk').classList.contains('hidden'));
    await page.locator('.talk-next').focus();
    check('from the box Tab goes on to the links on screen', (await tab(5)) === 'See the game' && await at(page, 6), await tab(0));
    await page.locator('.corner a').focus();
    await page.keyboard.press('Enter');
    await until(page, () => scrollY / document.querySelector('[data-beat]').offsetHeight > 11.05);
    check('after a jump Tab goes on from there', (await tab(1)) === 'Uncredited' && (await beat(page)) > 11, await tab(0));
    await done();
  },
  async gate() {
    const { page, errors, done } = await open();
    await go(page, 10);
    check('the gate can be knocked down without a mouse', await until(page, () => { const b = document.querySelector('.stack'); b.focus(); return document.activeElement === b && b.textContent === 'Knock it down'; }));
    await page.keyboard.press('Enter');
    check('it falls', await until(page, () => /crash/i.test(document.querySelector('.talk-line').textContent), null, 40000));
    check('and the button now stacks it', (await page.locator('.stack').textContent()) === 'Stack them again' && await page.locator('.stack').isVisible());
    await page.keyboard.press('Enter');
    check('up it goes again', await until(page, () => document.querySelector('.stack').textContent === 'Knock it down'));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async noStorage() {
    const { page, errors, done } = await open({ before: () => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }) });
    await go(page, 2);
    check('works with storage switched off', await until(page, () => /Woulder/.test(document.querySelector('.talk-line').textContent)));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async clips() {
    const { page, errors, done } = await open();
    const plays = (id, from) => until(page, ([name, t]) => { const v = document.querySelector('video'); return v?.src.includes(name) && v.currentTime > t; }, [id, from]);
    await go(page, 3);
    check('the clip in the smoke plays', await plays('uncredited', 3.2));
    check('in the page and in view, or Safari would hold it back and show black', await page.evaluate(() => {
      const v = document.querySelector('video'), style = getComputedStyle(v), r = v.getBoundingClientRect();
      return style.display !== 'none' && style.visibility === 'visible' && r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
    }));
    await go(page, 4);
    check('the next work has its own', await plays('junk', 1.2));
    await go(page, 0);
    check('none while no work is shown', await until(page, () => { const v = document.querySelector('video'); return v.paused && !v.getAttribute('src'); }));
    await page.evaluate(() => { history.replaceState({ lost: true }, ''); document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
    check('and none is left when the film ends', await until(page, () => !document.documentElement.classList.contains('live') && !document.querySelector('video')));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async lostGraphics() {
    const { page, done } = await open();
    const lose = () => page.evaluate(() => { const c = document.querySelector('#world'); c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
    await Promise.all([page.waitForEvent('load'), lose()]); // from here on the next loss may come while it is still building
    check('a graphics crash starts the film over', await until(page, () => document.documentElement.classList.contains('live') && !document.documentElement.classList.contains('loading'), null, 40000));
    await lose();
    await until(page, () => !document.documentElement.classList.contains('live'));
    await go(page, 1);
    check('a second one opens the picture book', await until(page, () => !document.documentElement.classList.contains('live') && /picture-book/.test(document.querySelector('.talk-line').textContent)));
    await done();
  },
  async reducedMotion() {
    const { page, errors, done } = await open({ reducedMotion: 'reduce' });
    await go(page, 3);
    check('reduced motion: the line is there at once', await until(page, () => /ocean/.test(document.querySelector('.talk-line').textContent) && !document.querySelector('.talk-line .rest')?.textContent, null, 3000));
    await page.locator('.talk-next').click();
    check('reduced motion: next jumps', await until(page, () => Math.abs(scrollY / document.querySelector('[data-beat]').offsetHeight - 4) < 0.02, null, 2000));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await done();
  },
  async picturebook() {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); }; });
    await page.goto(base);
    await page.waitForTimeout(800);
    check('without WebGL the page is a picture book', await page.evaluate(() => !document.documentElement.classList.contains('live')));
    check('with every work and its links', (await page.locator('.work h2:visible').count()) === 7 && (await page.locator('.work .links a:visible').count()) >= 7);
    check('and pictures', await page.locator('#uncredited .poster').evaluate((i) => (i.scrollIntoView(), i.decode().then(() => i.naturalWidth > 300))));
    check('no sideways scrolling', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.route(/functions\/v1\/woulder/, (route) => route.fulfill({ status: 404, headers, body: '{}' }));
    await page.locator('#ask').fill('What is Stellarune?');
    await page.keyboard.press('Enter');
    check('the chat still works', await until(page, () => /roll dice/i.test(document.querySelector('.talk-log .a')?.textContent ?? '')));
    await page.keyboard.press('Escape');
    await page.locator('.credits dt button', { hasText: 'Roomba OUT!' }).click();
    check('and so do the names in the credits', await until(page, () => /Three rights/.test(document.querySelector('.talk-line').textContent)));
    check('no errors', errors.length === 0, errors[0] ?? '');
    await context.close();
    const slow = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const p3 = await slow.newPage();
    await p3.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { return o?.failIfMajorPerformanceCaveat ? null : real.call(this, kind, o); }; });
    await p3.goto(base);
    check('no graphics chip: the book, with a way to the film', await p3.locator('.offer a').isVisible());
    await p3.locator('.offer a').click();
    check('the film can be played anyway', await p3.waitForFunction(() => document.documentElement.classList.contains('live')).then(() => true, () => false));
    await slow.close();
    const plain = await browser.newContext({ javaScriptEnabled: false });
    const p2 = await plain.newPage();
    await p2.goto(base);
    check('works without scripts', (await p2.locator('.work h2:visible').count()) === 7);
    await plain.close();
  },
};

// Three at a time: they are independent, and software rendering is slow.
const queue = Object.entries(tests).filter(([name]) => !only || name === only);
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let next; (next = queue.shift());) {
    try { await next[1](); } catch (e) { check(`${next[0]} ran to the end`, false, String(e).slice(0, 400)); }
  }
}));
await browser.close();
await server?.close();
console.log(failed ? `\n${failed} failed` : passed ? '\nall good' : '\nnothing was checked');
process.exit(failed || !passed ? 1 : 0);
