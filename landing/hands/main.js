import { createWall } from './wall.js?v=1798238876';
import { crowd, handBones } from './hands.js?v=1798238876';
import { ask } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('canvas'), words = $('main'), heading = $('h1'), form = $('form'), field = $('input'), answer = $('.answer'), line = $('.answer p');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wall = createWall(canvas);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const toward = (from, to, seconds, dt) => to + (from - to) * Math.exp(-dt / seconds);

// a critically damped spring, exact for any step
function swing(s, key, to, stiffness, dt) {
  const v = 'v' + key, away = s[key] - to, push = (s[v] + stiffness * away) * dt, fade = Math.exp(-stiffness * dt);
  s[key] = to + (away + push) * fade;
  s[v] = (s[v] - stiffness * push) * fade;
}

// smooth noise over time, about -1 to 1
const dice = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const drift = (t) => { const i = Math.floor(t), f = t - i; return dice(i) + (dice(i + 1) - dice(i)) * f * f * (3 - 2 * f); };

// ---------------------------------------------------------------- the wall, made to measure

const view = { width: 0, height: 0, aspect: 1, scale: 1 };
const text = { name: 0, right: 0, top: 0.4, strip: 0.1 }, shade = { right: 0, top: 0.4, strip: 0.1 };
let people, guests = [];

function measure() {
  const range = document.createRange();
  range.selectNodeContents(heading);
  const name = range.getBoundingClientRect(), under = form.getBoundingClientRect(), h = view.height;
  text.name = (name.right - view.width / 2) / h;
  text.right = Math.max(text.name, line.textContent ? (line.getBoundingClientRect().right - view.width / 2) / h : -9);
  text.top = 1 - heading.getBoundingClientRect().top / h;
  text.strip = 1 - under.top / h;
}

const pace = createPace({ lowest: 0.6, onChange: size });
function size() {
  settled = 0;
  canvas.width = Math.round(view.width * view.scale * pace.detail);
  canvas.height = Math.round(view.height * view.scale * pace.detail);
}

function build() {
  if (!innerWidth || !innerHeight) return; // a frame that is not shown yet
  view.width = innerWidth;
  view.height = innerHeight;
  view.aspect = view.width / view.height;
  view.scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.1e6 / (view.width * view.height)));
  canvas.style.width = `${view.width}px`;
  canvas.style.height = `${view.height}px`;
  size();
  measure();
  Object.assign(shade, text);
  const resting = { ...text, top: text.top - answer.offsetHeight / view.height };
  people = crowd({ aspect: view.aspect, text: resting });
  for (const hand of people.hands) hand.bones = handBones(hand);
  people.guests = guests.map(settle);
  wall.bake({ aspect: view.aspect, pixels: view.height * view.scale, people });
  gather();
  stride = 0;
}

let later;
addEventListener('resize', () => {
  clearTimeout(later);
  later = setTimeout(() => {
    const keyboard = innerWidth === view.width && innerHeight < view.height - 120 && document.activeElement === field && matchMedia('(pointer: coarse)').matches;
    if (!keyboard && (innerWidth !== view.width || innerHeight !== view.height)) build();
  }, 160);
});
canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
canvas.addEventListener('webglcontextrestored', () => { wall.build(); build(); });

// the keyboard of a phone covers the page: lift the words above it
visualViewport?.addEventListener('resize', lift);
visualViewport?.addEventListener('scroll', lift);
function lift() {
  const hidden = Math.max(0, innerHeight - visualViewport.offsetTop - visualViewport.height);
  words.style.translate = visualViewport.scale > 1.01 || hidden < 40 ? '' : `0 ${-hidden}px`;
  measure();
}

// ---------------------------------------------------------------- the torch

const torch = { x: 0, y: 0, vx: 0, vy: 0 }, tail = { x: 0, y: 0 }, eye = { x: 0, y: 0 };
const pointer = { x: 0, y: 0, reach: 0, last: -1e9, down: false };
let own = 1; // 1: the torch wanders by itself, 0: it is in the visitor's hand
let hush = 0, breath = 0, flare = 0;

function place(event) {
  if (!people) return;
  pointer.x = (event.clientX - view.width / 2) / view.height;
  pointer.y = 1 - event.clientY / view.height;
  pointer.reach = event.pointerType === 'mouse' ? 0 : 0.05; // a finger hides what is under it
  pointer.last = performance.now();
  canvas.classList.toggle('shy', above(pointer.x, pointer.y, 0) > pointer.y); // the light stays out here, so show a cursor
}

/** Neither light nor hands go behind the words, they stay above them. */
const above = (x, y, gap) => Math.max(y, x < text.right + 0.05 ? text.top + gap : text.strip + 0.06);

const goal = { x: 0, y: 0 };
function wander(t) {
  const { x, y } = people.focus, wide = view.aspect > 0.8;
  const ax = wide ? Math.min(0.34, view.aspect * 0.2) : 0.10, ay = wide ? 0.10 : 0.16;
  goal.x = x - (wide ? 0.19 : 0.04) + ax * (Math.sin(t * 0.21) * 0.8 + Math.sin(t * 0.13) * 0.35);
  goal.y = y + 0.05 + ay * (Math.sin(t * 0.17 + 0.2) - 0.2);
}

// ---------------------------------------------------------------- the visitor's own hands

const STORE = 'hands-on-the-wall';
try { guests = JSON.parse(localStorage.getItem(STORE)) || []; } catch { /* no memory, no matter */ }
guests = Array.isArray(guests) ? guests.filter((g) => [g?.u, g?.v, g?.angle, g?.seed, g?.side].every(Number.isFinite) && ['black', 'dark', 'red', 'yellow'].includes(g.pigment)) : [];

function settle(guest) {
  const top = people.resting;
  const hand = { grow: 1, ...guest, x: guest.u * view.aspect / 2, y: top + guest.v * (1 - top), size: people.size * 0.98, spread: 1.1 };
  hand.bones = handBones(hand);
  return hand;
}

const blowing = [];
function blow(x = pointer.x, y = pointer.y, keep = true) {
  if (!wall?.ready || !people) return;
  y = above(x, y, 0.09);
  const top = people.resting, n = guests.length + blowing.length;
  const pale = wall.brightness(x, y, people.size * 0.45) > 0.6;
  const guest = {
    u: x / (view.aspect / 2), v: (y - top) / (1 - top), seed: 1000 + Math.floor(Math.random() * 9000),
    angle: (Math.random() - 0.5) * 0.7 - x * 0.25, side: n % 2 ? 1 : -1,
    pigment: pale ? ['black', 'dark', 'red'][n % 3] : ['black', 'yellow'][n % 2],
  };
  blowing.push({ guest, hand: settle(guest), age: 0, keep });
  breath = keep ? 1 : 0.5;
}

// Somebody shows how it is done, once, to a visitor who has not left a hand yet.
let shown = guests.length > 0, visit = 0, until = 0;
function show(dt) {
  if (!shown && own > 0.98 && !talk && clock > 4.5) { shown = true; until = clock + 4.2; }
  const spot = people.spot, near = until && clock < until;
  if (near && clock > until - 2.8 && !spot.used) { spot.used = true; blow(spot.x, spot.y, false); }
  visit = toward(visit, near ? 1 : 0, 0.7, dt);
}

let press;
canvas.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button) return;
  const typing = document.activeElement === field;
  field.blur();
  if (typing && event.pointerType !== 'mouse') return; // that only closes the keyboard
  place(event);
  pointer.down = true;
  clearTimeout(press?.timer);
  press = { x: event.clientX, y: event.clientY };
  if (event.pointerType === 'mouse') { blow(); press = null; } else press.timer = setTimeout(() => { blow(); press = null; }, 170);
});
addEventListener('pointermove', (event) => {
  if (!event.isPrimary) return;
  place(event);
  if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) { clearTimeout(press.timer); press = null; } // a finger that carries the light
}, { passive: true });
addEventListener('pointerup', (event) => {
  if (!event.isPrimary) return;
  pointer.down = false;
  if (press) { clearTimeout(press.timer); press = null; blow(); }
});
addEventListener('pointercancel', () => { pointer.down = false; clearTimeout(press?.timer); press = null; });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

function spray(dt) {
  if (!blowing.length) return;
  for (const b of blowing) { b.age += dt; b.hand.grow = calm.matches ? ease(b.age / 0.5) : 1 - (1 - clamp(b.age / 1.15)) ** 2.2; }
  wall.blow(blowing.map((b) => b.hand));
  for (let i = blowing.length - 1; i >= 0; i--) {
    if (blowing[i].hand.grow < 1) continue;
    const [{ guest, hand, keep }] = blowing.splice(i, 1);
    if (keep) guests.push(guest);
    people.guests.push(hand);
    greet(hand);
    gather();
  }
  if (blowing.length || !guests.length) return;
  shown = true;
  guests = guests.slice(-24);
  try { localStorage.setItem(STORE, JSON.stringify(guests)); } catch { /* only for this visit then */ }
}

// ---------------------------------------------------------------- the chat: every word wakes a hand

let path = [], stride = 0;
const awake = [];

function gather() {
  path = [...people.hands, ...people.guests].filter((h) => !h.print && Math.abs(h.x) < view.aspect / 2 && h.y < 0.97 && h.y > people.resting);
}

function wake() {
  if (!people) return;
  const wide = view.aspect > 0.8, t = stride++ * (wide ? 0.075 : 0.10);
  const there = t % 2 < 1 ? t % 1 : 1 - (t % 1); // to and fro
  const swell = Math.sin(stride * 0.9) * 0.5 + 0.5, bottom = (wide ? people.resting : Math.max(people.resting, text.top)) + 0.10;
  const x = wide ? (there - 0.5) * view.aspect * 0.94 : (swell - 0.5) * view.aspect * 0.9;
  const y = wide ? bottom + (0.92 - bottom) * (0.2 + 0.65 * swell) : bottom + (0.92 - bottom) * there;
  let best, near = Infinity;
  for (const hand of path) {
    if (hand.x < text.right + 0.1 && hand.y - hand.size * 0.5 < text.top) continue; // behind the words
    const d = Math.hypot(hand.x - x, hand.y - y) + (hand.hero ? 0 : 0.04) + (awake.some((a) => a.hand === hand) ? 1 : 0);
    if (d < near) { near = d; best = hand; }
  }
  if (best) awake.push({ hand: best, age: 0, glow: 0, strength: 1 });
}

/** The hands around a new one light up for a moment, the nearest first. */
function greet(guest) {
  for (const hand of path) {
    const d = Math.hypot(hand.x - guest.x, hand.y - guest.y) / people.size;
    if (d > 0.1 && d < 2.6) awake.push({ hand, age: -0.16 * d, glow: 0, strength: 0.62 * (1 - d / 2.8) });
  }
}

function glow(dt) {
  for (let i = awake.length - 1; i >= 0; i--) {
    const a = awake[i];
    a.age += dt;
    a.glow = a.age < 0 ? 0 : a.strength * (1 - Math.exp(-a.age / 0.09)) * Math.exp(-Math.max(0, a.age - 0.22) / 0.75);
    if (a.age > 0.3 && a.glow < 0.008) awake.splice(i, 1);
  }
  wall.wake(awake);
}

let talk;
function quiet() {
  talk?.abort();
  talk = null;
  line.textContent = '';
  answer.style.height = '0px';
  words.classList.remove('answered');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = field.value.trim();
  if (!question) return;
  talk?.abort();
  const mine = (talk = new AbortController());
  field.value = '';
  line.textContent = '';
  line.ariaBusy = 'true';
  words.classList.add('answered');
  try {
    for await (const word of ask(question, { signal: mine.signal })) {
      if (mine.signal.aborted) return;
      const span = document.createElement('span');
      span.textContent = word;
      line.append(span);
      answer.style.height = `${line.offsetHeight}px`;
      wake();
    }
  } catch {
    if (!mine.signal.aborted) line.textContent = 'The wall is silent just now. Please try again.';
  }
  if (talk === mine) { talk = null; line.ariaBusy = 'false'; answer.style.height = `${line.offsetHeight}px`; }
});

field.addEventListener('keydown', (event) => { if (event.key === 'Enter' && (event.isComposing || event.keyCode === 229)) event.preventDefault(); });
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { field.value = ''; quiet(); return; }
  if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && document.activeElement !== field && !(event.key === ' ' && document.activeElement?.matches('a'))) field.focus();
});

// ---------------------------------------------------------------- every frame

let before = 0, clock = 0, lit = 0, settled = 0;
const look = { uTorch: new Float32Array(4), uFlame: new Float32Array(3), uFire: new Float32Array(2), uEye: new Float32Array(2), uText: new Float32Array(3), uTime: 0 };
const put = (to, a, b, c = 0, d = 0) => { to[0] = a; to[1] = b; if (to.length > 2) to[2] = c; if (to.length > 3) to[3] = d; };

function arrive(now) {
  lit = now;
  wander(0);
  torch.x = tail.x = eye.x = goal.x;
  torch.y = tail.y = goal.y;
  eye.y = goal.y - 0.5;
  people.guests.forEach((hand, i) => awake.push({ hand, age: -1.1 - 0.22 * i, glow: 0, strength: 0.75 })); // welcome back
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!wall?.ready || !people) { before = now; return; }
  const real = (now - before) / 1000, dt = Math.min(real, 0.12);
  before = now;
  if (real < 0.15) pace.frame(real); // slower than that there is no graphics chip at all: rather sharp than blurred and still slow
  if (!lit) arrive(now);
  clock += dt;

  const still = calm.matches, idle = !pointer.down && now - pointer.last > (still ? 1e9 : 5000);
  own = toward(own, idle || pointer.last < 0 ? 1 : 0, idle ? 1.6 : 0.12, dt);
  if (!still) show(dt);
  wander(still ? 0 : clock);
  goal.x += (people.spot.x + 0.07 - goal.x) * ease(visit);
  goal.y += (people.spot.y + 0.02 - goal.y) * ease(visit);
  const k = ease(own), py = above(pointer.x, pointer.y + pointer.reach, 0.15);
  const tx = pointer.x + (goal.x - pointer.x) * k, ty = py + (goal.y - py) * k;
  const grip = 19 - 15 * k; // firm in the visitor's hand, slow by itself
  swing(torch, 'x', tx, grip, dt);
  swing(torch, 'y', ty, grip, dt);
  tail.x = toward(tail.x, torch.x, 0.20, dt);
  tail.y = toward(tail.y, torch.y, 0.20, dt);
  eye.x = toward(eye.x, torch.x, 0.7, dt);
  eye.y = toward(eye.y, torch.y - 0.5, 0.7, dt);
  flare = toward(flare, clamp(Math.hypot(torch.vx, torch.vy) * 0.28 - 0.06), 0.12, dt);
  hush = toward(hush, talk ? 1 : 0, talk ? 0.25 : 1.1, dt);
  breath = toward(breath, blowing.length ? 0.75 : 0, 0.18, dt);
  for (const key in shade) shade[key] = toward(shade[key], text[key], 0.25, dt);

  const moving = !still || blowing.length || awake.length || talk || hush > 0.004
    || Math.abs(torch.x - tx) + Math.abs(torch.y - ty) + Math.abs(tail.x - tx) + Math.abs(eye.x - tx) + Math.abs(shade.top - text.top) > 0.002;
  settled = moving ? 0 : settled + 1;
  if (settled > 3) return;

  spray(dt);
  glow(dt);

  const f = still ? 0 : 1, lick = f * (0.075 * drift(clock * 1.9) + 0.05 * drift(clock * 4.3 + 40) + 0.025 * drift(clock * 9.1 + 80));
  const start = still ? 1 : 0.2 + 0.8 * ease((now - lit) / 900);
  const power = start * (1 + lick + 0.55 * flare) * (1 - 0.30 * breath) * (1 - 0.62 * hush);
  const jx = f * 0.005 * drift(clock * 2.7 + 11), jy = f * 0.006 * drift(clock * 3.1 + 23);
  put(look.uTorch, torch.x + jx, torch.y + jy, tail.x, tail.y);
  put(look.uFlame, 0.12 + 0.012 * lick / 0.15 + 0.02 * flare - 0.02 * breath, power, 1 - 0.55 * ease(Math.hypot(torch.x - tail.x, torch.y - tail.y) / 0.25));
  put(look.uFire, view.aspect * 0.18, (1 + f * 0.22 * drift(clock * 0.9 + 7) + f * 0.10 * drift(clock * 2.3 + 70)) * (1 + 0.5 * hush));
  put(look.uEye, eye.x * 0.09, eye.y * 0.09);
  put(look.uText, shade.right, shade.top, shade.strip);
  look.uTime = still ? 0 : clock;
  wall.draw(look);
}

if (wall) {
  await Promise.race([document.fonts.load('20px Marcellus'), new Promise((done) => setTimeout(done, 1200))]);
  build();
  new ResizeObserver(measure).observe(words);
  requestAnimationFrame(frame);
} else canvas.classList.add('still');
