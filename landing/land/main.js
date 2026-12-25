import { ask } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';
import { vertex, fragment } from './shader.js?v=225142';

const canvas = document.getElementById('land');
const field = document.getElementById('question'), form = document.getElementById('ask');
const answer = document.getElementById('answer'), spoken = document.getElementById('spoken'), name = document.querySelector('header');
const calmly = matchMedia('(prefers-reduced-motion: reduce)');
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const REACH = 1.72; // seconds until the scan is at the fire

/** A value on a spring: it answers at once, arrives softly and runs a little too far. */
const spring = (speed, damping, x = 0) => ({ x, v: 0, to: x, step(dt) { this.v += (speed * speed * (this.to - this.x) - 2 * damping * speed * this.v) * dt; this.x += this.v * dt; } });
const turn = spring(2.3, .78), tilt = spring(2.3, .85), side = spring(3.0, .74), rise = spring(3.0, .8), gust = spring(1.7, .6), flame = spring(6, .7, .6);
const handX = spring(9, .8, .5), handY = spring(9, .8, .5), touch = spring(4, 1), dim = spring(3, 1);

// ---------------------------------------------------------------- picture

const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
const u = {};
// drawn in software there is no speed to win: better a sharp picture
const info = gl?.getExtension('WEBGL_debug_renderer_info'), software = /swiftshader|llvmpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
const quiet = new Float32Array(8);
let ready = false, detail = 1, lens = { tilt: 0, x: 1, y: 1, turn: 0, left: 0, right: 0, lean: 0 };

function program() {
  const p = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(p); gl.useProgram(p);
  for (const n of ['Size', 'View', 'Eye', 'Time', 'Drift', 'Gust', 'Fire', 'Scan', 'Calm', 'Dark', 'Quiet', 'Hand', 'Words', 'Back', 'Front', 'BackFar', 'FrontFar', 'Noise']) u[n] = gl.getUniformLocation(p, `u${n}`);
}

function texture(unit, name, image, filtered) {
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(u[name], unit);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (filtered) gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  if (filtered) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtered ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtered ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

/** Four seamless tiles of soft noise for mist, clouds, smoke and waves, in 16 bits so that no steps show. */
function noise(unit) {
  const N = 256, data = new Float32Array(N * N * 4), hash = new Float32Array(512);
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const perm = new Uint8Array(512); for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = (random() * (i + 1)) | 0, t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) { perm[i + 256] = perm[i]; hash[i] = Math.cos(i * 2.399963); hash[i + 256] = Math.sin(i * 2.399963); }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  [[4, 5, 11], [6, 5, 57], [5, 4, 101], [22, 2, 163]].forEach(([base, octaves, salt], c) => {
    let scale = 0; for (let o = 0; o < octaves; o++) scale += .5 ** o;
    for (let o = 0; o < octaves; o++) {
      const cells = base << o, amp = .5 ** o / scale * .72;
      for (let y = 0; y < N; y++) {
        const v = y / N * cells, j = v | 0, fv = v - j, wv = fade(fv), j0 = perm[(j % cells + salt + o * 13) & 255], j1 = perm[((j + 1) % cells + salt + o * 13) & 255];
        for (let x = 0; x < N; x++) {
          const h = x / N * cells, i = h | 0, fh = h - i, wh = fade(fh), i1 = (i + 1) % cells;
          const a = perm[j0 + i % 256], b = perm[j0 + i1], d = perm[j1 + i % 256], e = perm[j1 + i1];
          const n0 = mix(hash[a] * fh + hash[a + 256] * fv, hash[b] * (fh - 1) + hash[b + 256] * fv, wh), n1 = mix(hash[d] * fh + hash[d + 256] * (fv - 1), hash[e] * (fh - 1) + hash[e + 256] * (fv - 1), wh);
          data[(y * N + x) * 4 + c] += amp * mix(n0, n1, wv);
        }
      }
    }
  });
  for (let i = 0; i < data.length; i++) data[i] = clamp(data[i] + .5, 0, 1);
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(u.Noise, unit);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}

const pictures = [new URL('./back.webp', import.meta.url), new URL('./front.webp', import.meta.url), new URL('./back-far.webp', import.meta.url), new URL('./front-far.webp', import.meta.url)].map(async (url) => {
  const file = await fetch(url); if (!file.ok) throw new Error(`${url}: ${file.status}`);
  return createImageBitmap(await file.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
});

async function paint() {
  program(); noise(4);
  const [back, front, backFar, frontFar] = await Promise.all(pictures);
  texture(0, 'Back', back, true); texture(1, 'Front', front, true); texture(2, 'BackFar', backFar, false); texture(3, 'FrontFar', frontFar, false);
  resize(); ready = true; born = 0; wake();
}

/** Without WebGL: the two layers on top of each other, as a still. */
async function plain() {
  const [back, front] = await Promise.all(pictures), c = canvas.getContext('2d'); if (!c) return;
  const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight, k = h / (lens.tall * back.width / 88), x = w / 2 - (44 + lens.turn) * k * back.width / 88;
  const y = (top) => h / 2 - (top - lens.tilt) * k * back.width / 88;
  c.fillStyle = '#dde3e7'; c.fillRect(0, 0, w, h); c.drawImage(back, x, y(21), back.width * k, back.height * k);
  c.filter = 'brightness(.72)'; c.drawImage(front, x, y(5), front.width * k, front.height * k); c.filter = 'none';
  const fx = x + (44 + 5.07) * k * back.width / 88, fy = y(-5.55), glow = c.createRadialGradient(fx, fy, 0, fx, fy, h / 40); // and the fire
  glow.addColorStop(0, '#fff1c9'); glow.addColorStop(.16, '#ff9a3d'); glow.addColorStop(.3, 'rgb(255 122 40 / .3)'); glow.addColorStop(1, 'rgb(255 122 40 / 0)');
  c.fillStyle = glow; c.fillRect(fx - h / 40, fy - h / 40, h / 20, h / 20);
}

/** The lens: the picture always keeps its height; upright screens see more ground, very wide ones less height. */
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
  const k = Math.min(devicePixelRatio || 1, 1.5) * detail, W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  const changed = gl && (canvas.width !== W || canvas.height !== H); if (changed) { canvas.width = W; canvas.height = H; }
  const aspect = w / h, land = ease(.5, 1.5, aspect);
  let y = Math.tan(mix(44, 35.3, land) / 2 * DEG); y = Math.min(y, Math.tan(38 * DEG) / aspect);
  const x = y * aspect, room = 43.4 - Math.atan(x) / DEG;
  const swing = Math.min(room, mix(3.2, 4.8, land));
  // the name stands on the black cliff, which ends at -14.3 degrees: never turn it off there
  const cliff = name.offsetTop < h * .5 ? -14.3 - Math.atan(((name.offsetLeft + name.offsetWidth) / w * 2 - 1) * x) / DEG : swing;
  lens = { x, y, tall: 2 * Math.atan(y) / DEG, tilt: mix(-5.4, -3.2, land), turn: mix(.9, 0, land) + Math.min(0, cliff), left: swing, right: clamp(cliff, 0, swing), lean: mix(1.1, 1.5, land) };
  makeRoom();
  if (!gl) plain(); else if (ready && changed) draw(); // a canvas is empty after a change of size
}

/** Where words stand, the scan leaves the ground alone. */
function measure() {
  const f = canvas.width / canvas.clientWidth, h = canvas.clientHeight;
  [name, answer].forEach((e, i) => { const b = e.getBoundingClientRect(); quiet.set(b.height ? [b.left * f, (h - b.bottom) * f, b.right * f, (h - b.top) * f] : [-1e4, -1e4, -1e4, -1e4], i * 4); });
}

// ---------------------------------------------------------------- time

let last = 0, clock = 0, drift = 0, born = 0, frame = 0, listening = 0;
const scans = [-1, -1], arrivals = []; let nextScan = 0;
const pace = createPace({ lowest: Math.max(.5, .8 / Math.min(devicePixelRatio || 1, 1.5)), onChange: (d) => { detail = d; resize(); } });
const still = () => document.hidden;

function tick(now) {
  frame = 0; if (!ready || still()) { last = 0; return; }
  const real = last ? (now - last) / 1000 : 1 / 60; last = now; if (!software) pace.frame(real);
  let dt = Math.min(real, .1); const calm = calmly.matches;
  clock += calm ? dt * .25 : dt; born += Math.min(real, .5);
  for (let i = 0; i < 2; i++) if (scans[i] >= 0) {
    const before = scans[i]; scans[i] += dt;
    if (before < REACH && scans[i] >= REACH) { flame.v += 9; listening = Math.min(2.2, listening + 1.1); arrivals.splice(0).forEach((done) => done()); }
    if (scans[i] > 8) scans[i] = -1;
  }
  listening = Math.max(0, listening - dt * .5);
  flame.to = .62 + listening * .5;
  for (; dt > 0; dt -= 1 / 90) { const s = Math.min(dt, 1 / 90); for (const m of [turn, tilt, side, rise, gust, flame, handX, handY, touch, dim]) m.step(s); }
  drift += Math.min(real, .1) * (calm ? 2 : 11 + 46 * gust.x);
  gust.to *= Math.exp(-Math.min(real, .1) * 2.2); touch.to *= Math.exp(-Math.min(real, .1) * 1.5);
  draw(); wake();
}
function wake() { if (!frame && ready && !still()) frame = requestAnimationFrame(tick); }

function draw() {
  const calm = calmly.matches, breath = calm ? 0 : 1;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(u.Size, canvas.width, canvas.height);
  const way = clamp(turn.x, -1.06, 1.06);
  gl.uniform4f(u.View, (lens.turn + way * mix(lens.left, lens.right, ease(-1, 1, way))) * DEG, (lens.tilt + tilt.x * lens.lean + breath * .05 * Math.sin(clock * .43)) * DEG, lens.x, lens.y);
  gl.uniform2f(u.Eye, side.x * .55 + breath * .035 * Math.sin(clock * .31), rise.x * .22 + breath * .03 * Math.sin(clock * .52 + 1));
  gl.uniform4fv(u.Quiet, quiet); gl.uniform3f(u.Hand, handX.x * canvas.width, (1 - handY.x) * canvas.height, clamp(touch.x, 0, 1) * .8);
  gl.uniform1f(u.Time, clock); gl.uniform1f(u.Drift, drift); gl.uniform1f(u.Gust, clamp(gust.x, -1, 1));
  gl.uniform1f(u.Fire, clamp(flame.x, .2, 2)); gl.uniform1f(u.Calm, calm ? 1 : 0); gl.uniform1f(u.Dark, ease(0, 1.8, born)); gl.uniform1f(u.Words, clamp(dim.x, 0, 1));
  if (calm) gl.uniform2f(u.Scan, Math.max(...scans.map((s) => s < 0 ? 0 : ease(0, 1.4, s) * (1 - ease(2.4, 5, s)))), 0);
  else gl.uniform2f(u.Scan, scans[0], scans[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function scan() {
  if (scans.some((s) => s >= 0 && s < .5)) return;
  scans[nextScan] = 0; nextScan = 1 - nextScan;
  wake();
}

// ---------------------------------------------------------------- hand

let held = null, swept = 0, lastX = 0, lastY = 0;
const look = (x, y) => { turn.to = side.to = clamp(x, -1, 1); tilt.to = rise.to = clamp(y, -1, 1); };
addEventListener('pointermove', (e) => {
  handX.to = e.clientX / innerWidth; handY.to = e.clientY / innerHeight;
  const dx = lastX ? e.clientX - lastX : 0, dy = lastX ? e.clientY - lastY : 0; lastX = e.clientX; lastY = e.clientY;
  if (e.pointerType === 'mouse' || held) touch.to = Math.min(1, touch.to + Math.hypot(dx, dy) / 260);
  if (calmly.matches) return;
  gust.to = clamp(gust.to + dx / innerWidth * 1.6, -1, 1);
  if (e.pointerType === 'mouse') look(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  else if (held) look(held.x - (e.clientX - held.px) / innerWidth * 2.6, held.y + (e.clientY - held.py) / innerHeight * 2.6);
  if (held) swept = Math.max(swept, Math.hypot(e.clientX - held.px, e.clientY - held.py));
});
canvas.addEventListener('pointerdown', (e) => { held = { px: e.clientX, py: e.clientY, x: turn.to, y: tilt.to, at: e.timeStamp }; swept = 0;
  if (e.pointerType !== 'mouse') { lastX = e.clientX; lastY = e.clientY; handX.x = handX.to = e.clientX / innerWidth; handY.x = handY.to = e.clientY / innerHeight; }
});
const release = (e) => {
  if (held && e.type === 'pointerup' && swept < 9 && e.timeStamp - held.at < 700) { scan(); field.blur(); }
  if (e.pointerType !== 'mouse' && held) look(0, 0); // the head turns back to the fire
  held = null;
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);
document.documentElement.addEventListener('pointerleave', () => look(0, 0));

// ---------------------------------------------------------------- words

let talk = null;
const wait = (seconds, signal) => new Promise((done) => { const t = setTimeout(done, seconds * 1000); signal.addEventListener('abort', () => { clearTimeout(t); done(); }, { once: true }); });

const PROMPT = field.placeholder;
function hush() { talk?.abort(); talk = null; dim.to = 0; answer.classList.add('gone'); field.placeholder = PROMPT; makeRoom(); }

/** A long answer needs the dark ground above it: the name moves up, or steps back; at last the oldest sentence goes. */
function makeRoom() {
  const h = canvas.clientHeight, beside = answer.offsetLeft > name.offsetLeft + name.offsetWidth;
  const top = beside ? h * .74 : name.offsetTop > h / 2 ? h * .635 : name.offsetTop - 14; // below the one who stands there, or in the place of the name
  while (answer.childElementCount > 1 && answer.offsetTop < top) answer.firstElementChild.remove();
  const talking = answer.childElementCount && !answer.classList.contains('gone') && !beside;
  const lift = talking ? Math.max(0, name.offsetTop + name.offsetHeight + 24 - answer.offsetTop) : 0, fits = lift <= Math.max(0, name.offsetTop - top);
  name.style.translate = lift && fits ? `0 ${-lift}px` : ''; name.style.opacity = fits ? '' : 0;
  measure();
}
name.addEventListener('transitionend', measure);

/** One sentence at a time, whole, like a subtitle; the ones before it make room. */
function say(sentence) {
  const line = document.createElement('span'), before = answer.offsetHeight;
  line.textContent = sentence.trim(); answer.append(line); makeRoom();
  if (before && !calmly.matches) answer.animate([{ translate: `0 ${answer.offsetHeight - before}px` }, { translate: '0 0' }], { duration: 800, easing: 'cubic-bezier(.2, .7, .2, 1)' });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault(); const question = field.value.trim(); if (!question) return scan();
  hush(); const { signal } = talk = new AbortController();
  field.value = ''; field.placeholder = question; // it stays readable while the light is on its way
  scan(); await Promise.race([wait(ready ? REACH + 4 : 1, signal), new Promise((done) => arrivals.push(done))]); if (signal.aborted) return;
  answer.replaceChildren(); answer.classList.remove('gone'); dim.to = 1; let all = '', sentence = '';
  for await (const word of ask(question, { signal, pause: 200 })) {
    if (signal.aborted) return;
    all += word; sentence += word; listening = Math.min(1.6, listening + .11); // the fire speaks
    if (/[.!?]\s*$/.test(word)) { say(sentence); sentence = ''; }
  }
  if (signal.aborted) return;
  if (sentence) say(sentence);
  spoken.textContent = all; field.placeholder = PROMPT;
});
field.addEventListener('input', () => { listening = Math.min(1, listening + .16); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { field.value = ''; hush(); }
  else if (e.key === 'Enter' && document.activeElement === document.body) scan();
  else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== field) field.focus();
});

// ---------------------------------------------------------------- the window

new ResizeObserver(resize).observe(canvas);
document.fonts?.ready.then(resize);
document.addEventListener('visibilitychange', wake);
calmly.addEventListener('change', () => look(0, 0));
// an on-screen keyboard: the picture takes what is left of the screen, and the words stay on dark ground
const seen = () => { const v = visualViewport, keys = v.scale < 1.02 && innerHeight - v.height > 120; Object.assign(document.body.style, keys ? { top: `${v.offsetTop}px`, bottom: 'auto', height: `${v.height}px` } : { top: '', bottom: '', height: '' }); };
visualViewport?.addEventListener('resize', seen); visualViewport?.addEventListener('scroll', seen);
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; });
canvas.addEventListener('webglcontextrestored', paint);
if (gl) paint();
