import { createFilm } from './darkroom.js';
import { createDive, DISTANCE } from './dive.js';
import { ask } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#film'), field = $('#field'), talk = $('#talk'), question = $('#question'), answer = $('#answer'), said = $('#said');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const within = (x, a, b) => Math.min(b, Math.max(a, x));

const image = new Image();
image.src = new URL('./veins.webp', import.meta.url).href;
await image.decode().catch(() => {});
const film = image.naturalWidth ? createFilm(canvas, image) : null;
// without WebGL a photograph stands there instead, and the chat still answers
const dive = film ? createDive(film) : { depth: 0, level: 0, flowerAt: () => ({}), write() {}, forget() {}, release() {} };
if (!film) document.body.classList.add('photograph');

// --- the frame ----------------------------------------------------------------

const view = { fx: 1, fy: 1, cx: 0, cy: 0, leanX: 0, leanY: 0, distance: DISTANCE };
const place = { x: 0, y: 0, unit: 1, dot: 1, width: 1, height: 1, roomX: 0, roomY: 0, room: 0, covered: 0, lift: 0 }; // room: made for an answer; lift: above a keyboard
const dark = new Float32Array(12);
let detail = 1;

function frame() {
  if (!film) return;
  const w = place.width = innerWidth, h = place.height = Math.max(200, innerHeight), wide = w > h * .95;
  place.unit = wide ? Math.min(h * .565, w * .40) : Math.min(w * .74, h * .37); // pixels for a flower of size 1
  place.x = w * (wide ? .62 : .53);
  place.y = h * (wide ? .5 : .47);
  place.roomX = wide ? w * .035 : 0;
  place.roomY = wide ? 0 : h * -.05;
  view.fx = place.unit * DISTANCE * 2 / w;
  view.fy = place.unit * DISTANCE * 2 / h;
  place.dot = Math.min(devicePixelRatio || 1, 2);
  const ink = Math.min(devicePixelRatio || 1, 1.5) * detail;
  const fine = ink < 1.3 || w * h * ink * ink < 1.2e6; // several samples where pixels are large or few
  film.resize(Math.round(w * place.dot), Math.round(h * place.dot), Math.round(w * ink), Math.round(h * ink), fine);
  hush();
}

/** The picture is held back where type stands, so that it can always be read. */
const words = document.createRange();
function hush() {
  if (!film) return;
  [$('header'), field.form, talk].forEach((element, i) => {
    words.selectNodeContents(element);
    const r = (element === field.form ? field : words).getBoundingClientRect(), d = place.dot, o = i * 4;
    // of the field only the words need it, not the line
    const width = element === field.form ? Math.min(r.width, Math.max(field.value.length, 14) * 8.4) : r.width;
    film.hush[i] = r.height < 2 ? 0 : 1;
    if (!film.hush[i]) return;
    dark[o] = (r.x + width / 2) * d; dark[o + 1] = (r.y + r.height / 2) * d;
    dark[o + 2] = width / 2 * d; dark[o + 3] = r.height / 2 * d;
  });
}

const pace = createPace({ lowest: .7, onChange: (to) => { detail = to; frame(); } });

// --- falling ------------------------------------------------------------------

let speed = 0;      // depths per second
let hold = null;    // the depth of the flower somebody is talking to
let rest = 0;       // seconds it is still held after the last word
let waking = 0;     // 0..1: how much of its own movement the fall has back

const scroll = (pixels) => { hold = null; rest = 0; speed = within(speed + pixels * .0014, -1.6, 1.6); };

function fall(dt) {
  if (hold !== null) {
    speed += ((hold - dive.depth) * 3.2 - speed * 3.4) * dt;
    waking = 0;
    if (rest > 0 && (rest -= dt) <= 0) hold = null;
  } else {
    speed *= Math.exp(-2.3 * dt);
    waking = Math.min(1, waking + dt / 5);
    // slow in front of a flower, faster between two of them
    if (!calm.matches) dive.depth += waking * waking * (.35 + 1.3 * Math.sin(dive.depth * Math.PI) ** 2) / 75 * dt;
  }
  dive.depth += speed * dt;
  if (plate !== null && Math.abs(dive.depth - plate) > .75) fade();
}

// --- a hand passes over ---------------------------------------------------------

const hand = { x: 9, y: 9, vx: 0, vy: 0, near: 0 };                    // follows the pointer with some weight
const pointer = { x: 9, y: 9, on: false, still: 0, down: null, tap: false }; // in flower sizes from the middle

function point(event) {
  pointer.x = (event.clientX - place.x - place.roomX * place.room) / place.unit;
  pointer.y = -(event.clientY - place.y - place.roomY * place.room + place.lift) / place.unit;
  pointer.on = true;
  pointer.still = 0;
}

addEventListener('pointermove', (event) => {
  point(event);
  const { down } = pointer;
  if (!down || down.id !== event.pointerId) return;
  if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 9) down.moved = true;
  if (event.pointerType !== 'mouse' && down.moved) scroll((down.last - event.clientY) * 3.2);
  down.last = event.clientY;
});

canvas.addEventListener('pointerdown', (event) => {
  if (pointer.down || event.button) return;
  point(event);
  pointer.down = { id: event.pointerId, x: event.clientX, y: event.clientY, last: event.clientY, moved: false, at: event.timeStamp };
  if (event.pointerType === 'mouse') return;
  hand.x = pointer.x;
  hand.y = pointer.y;
  field.blur();
});

function lift(event) {
  const { down } = pointer;
  if (event.pointerType !== 'mouse') pointer.on = false;
  if (!down || down.id !== event.pointerId) return;
  pointer.down = null;
  if (event.type !== 'pointerup' || down.moved || event.timeStamp - down.at > 600) return;
  // in the dark a star opens; the flower gives way under the finger
  if (Math.hypot(pointer.x, pointer.y) > .92 * Math.min(1.1, dive.sizeOf(dive.level))) dive.open(pointer.x, pointer.y);
  else pointer.tap = true;
}

if (film) {
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  document.documentElement.addEventListener('pointerleave', () => { pointer.on = false; });
  addEventListener('wheel', (event) => {
    if (event.ctrlKey) return; // the browser's own zoom
    event.preventDefault();
    scroll(event.deltaY * (event.deltaMode === 1 ? 30 : event.deltaMode === 2 ? 600 : 1));
  }, { passive: false });
}

function reach(dt) {
  const soon = 1 - Math.exp(-dt * 11), late = 1 - Math.exp(-dt * 1.8), gently = calm.matches ? .3 : 1;
  const { x, y } = hand;
  if (hand.near < .02) { hand.x = pointer.x; hand.y = pointer.y; hand.vx = hand.vy = 0; }
  else {
    hand.x += (pointer.x - x) * soon;
    hand.y += (pointer.y - y) * soon;
    hand.vx += ((hand.x - x) / dt - hand.vx) * soon;
    hand.vy += ((hand.y - y) / dt - hand.vy) * soon;
  }
  pointer.still += dt;
  hand.near += ((pointer.on ? gently * (pointer.still > 1.5 ? .5 : 1) : 0) - hand.near) * (1 - Math.exp(-dt * 6));
  if (pointer.tap) hand.near += 2.2 * gently;
  pointer.tap = false;
  const lean = pointer.on ? -.035 * gently : 0;
  view.leanX += (within(pointer.x, -1.6, 1.6) * lean - view.leanX) * late;
  view.leanY += (within(pointer.y, -1.6, 1.6) * lean - view.leanY) * late;
}

// --- talking --------------------------------------------------------------------

let speaking = null;
let plate = null; // the depth of the flower whose words stand on the page

/** Stop in front of the nearest flower. */
function stay() {
  hold ??= Math.floor(dive.depth + .62);
  rest = 0;
  return hold;
}

function clear() {
  speaking?.abort();
  speaking = plate = null;
  question.textContent = answer.textContent = '';
  talk.classList.remove('gone');
  hush();
}

function fade() {
  if (plate === null || talk.classList.contains('gone')) return;
  speaking?.abort();
  talk.classList.add('gone');
  setTimeout(() => talk.classList.contains('gone') && clear(), 500);
}

field.addEventListener('input', () => {
  const level = stay(), flower = dive.flowerAt(level);
  fade(); // the flower belongs to the new sentence now
  hush();
  if (field.value.trim()) {
    dive.write(level, field.value);
    flower.extra = -.17; // it listens
  } else {
    dive.forget(level);
    flower.extra = 0;
    rest = 2;
  }
});

field.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const sentence = field.value.trim();
  if (!sentence) return;
  clear();
  const own = speaking = new AbortController(), level = stay(), flower = dive.flowerAt(level);
  dive.write(level, sentence);
  field.value = '';
  question.textContent = sentence;
  plate = level;
  hush();
  flower.extra = .13;
  flower.bloomV += .5;
  setTimeout(() => own.signal.aborted || calm.matches || dive.release(level), 420);

  let whole = '';
  for await (const word of ask(sentence, { signal: own.signal })) {
    whole += word;
    answer.textContent = whole;
    flower.bloomV += .07; // it speaks
    hush();
  }
  if (own.signal.aborted) return;
  said.textContent = whole;
  dive.write(level + 1, whole); // an answer is a sentence too: its flower lies in the heart of this one
  flower.extra = .06;
  rest = 9 + whole.length * .06;
});

addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const { key } = event, busy = document.activeElement;
  if (key === 'Escape') {
    if (field.value || plate !== null) { dive.forget(hold ?? dive.level); dive.flowerAt(hold ?? dive.level).extra = 0; }
    field.value = '';
    hold = null;
    clear();
  } else if (!field.value && /^(Arrow|Page)(Down|Up)$/.test(key)) {
    event.preventDefault();
    scroll((key.startsWith('Page') ? 700 : 220) * (key.endsWith('Down') ? 1 : -1));
  } else if (key.length === 1 && busy !== field && !(key === ' ' && busy !== document.body)) field.focus();
});

// --- the film runs ---------------------------------------------------------------

let last = 0, time = 0;
let opening = 3; // seconds in which the first flower opens, on slow machines too

function run(now) {
  requestAnimationFrame(run);
  const passed = last ? Math.max(.001, (now - last) / 1000) : 1 / 60, dt = Math.min(passed, 1 / 20);
  last = now;
  pace.frame(passed);
  if (opening > 0) {
    opening -= passed;
    for (let missed = Math.min(passed, 1.5) - dt; missed > 0; missed -= .05) dive.step(.05, null);
  }
  time += dt;
  reach(dt);
  fall(dt);
  dive.step(dt, hand);
  draw(dt);
}

function draw(dt) {
  const talking = plate !== null && !talk.classList.contains('gone');
  place.room += ((talking ? 1 : 0) - place.room) * (1 - Math.exp(-dt * 2.2));
  view.cx = (place.x + place.roomX * place.room) / place.width * 2 - 1;
  place.lift += (place.covered * .4 - place.lift) * (1 - Math.exp(-dt * 6));
  view.cy = 1 - (place.y + place.roomY * place.room - place.lift) / place.height * 2;
  const soon = 1 - Math.exp(-dt * 7);
  for (let i = 0; i < dark.length; i++) film.quiet[i] += (dark[i] - film.quiet[i]) * soon;
  // while a flower stands free the dark may hug the letters; inside of it the light falls off more widely
  const part = dive.depth - Math.floor(dive.depth);
  film.reach = Math.min(place.width * .15, 52 + 95 * Math.sin(Math.min(1, part * 1.15) * Math.PI));
  dive.draw(time, place.unit, calm.matches ? 0 : 1);
  film.expose(view, place.dot, calm.matches ? 0 : Math.floor(time * 12) % 64 * 1.7);
}

addEventListener('resize', frame);
for (const type of ['resize', 'scroll']) visualViewport?.addEventListener(type, () => { // a phone's keyboard covers the page
  place.covered = visualViewport.scale > 1.01 ? 0 : Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
  document.documentElement.style.setProperty('--lift', `${place.covered}px`);
  hush();
});
document.fonts?.ready.then(hush);

if (film) {
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  frame();
  film.quiet.set(dark);
  dive.flowerAt(0).bloom = calm.matches ? .92 : .5;
  requestAnimationFrame(run);
}
