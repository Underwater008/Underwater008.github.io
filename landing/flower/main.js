import { createFilm } from './darkroom.js';
import { createDive } from './dive.js';
import { createListing } from './listing.js';
import { DISTANCE } from './plant.js';
import { at, begin } from './program.js';
import { answer as reply, ask, prompts, work, works } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#film'), field = $('#field'), copy = $('#copy'), talk = $('#talk'), said = $('#said'), about = $('#about');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), tall = matchMedia('(max-aspect-ratio: 19/20), (max-width: 760px) and (min-height: 500px)');
const within = (x, a, b) => Math.min(b, Math.max(a, x));
const greeting = $('#answer').textContent, first = field.placeholder;

const image = new Image();
image.src = new URL('./veins.webp', import.meta.url).href;
await image.decode().catch(() => {});
const film = image.naturalWidth ? createFilm(canvas, image) : null;

// --- the program ----------------------------------------------------------------

let turned = false, angle = false; // a hand has turned a number since the last picture; it was the golden angle
const listing = createListing($('#program'), {
  onTurn: (golden) => { turned = true; angle = golden; },
  onHold: (on, seconds) => dive.hold(on, seconds),
  fixed: !film,
});
const dive = film ? createDive(film, { onLine: listing.ran }) : null;

/** The program is called with other words: for the same petals, or from the first petal on. */
const change = (text) => dive?.change(text);
function grow(text) { if (dive) { listing.clear(); dive.grow(text); } }

// --- the frame ----------------------------------------------------------------

const view = { fx: 1, fy: 1, cx: 0, cy: 0, leanX: 0, leanY: 0, distance: DISTANCE };
const goal = { x: 0, y: 0, unit: 1 }; // where the flower should stand; unit: pixels for a flower of size 1
const place = { x: 0, y: 0, unit: 1, dot: 1, width: 1, height: 1, covered: 0, lift: 0, column: 0 }; // where it does; lift: above a keyboard; column: how far the words reach
const unit = () => place.unit * dive.zoom;
const dark = new Float32Array(16);
let detail = 1, listed = false;

/** The flower makes room for the words. */
function arrange() {
  const w = innerWidth, h = Math.max(200, innerHeight), column = $('main').getBoundingClientRect();
  let above = 0, below = h;
  if (!tall.matches) {
    goal.unit = Math.min(h * .57, (w - column.right) * (listed ? .5 : .56), w * .4); // the works fill their column, the program does not
    goal.x = Math.max(w * .62, (w + column.right) / 2);
    goal.y = h * .5;
  } else if (listed) { // it looks in from the corner
    goal.unit = Math.min(w * .36, 260);
    goal.x = w - goal.unit * .4;
    goal.y = goal.unit * .75;
  } else {
    const { bottom } = $('header').getBoundingClientRect(), wide = w > 600;
    [above, below] = [wide ? bottom * .3 : bottom, column.top];
    goal.unit = Math.min(w * .52, (below - above) * .62);
    goal.x = w * (wide ? .6 : .53);
    goal.y = above + (below - above) * .53;
  }
  place.column = tall.matches ? 0 : column.right;
  if (tall.matches && listed) dive?.room.fill(1);
  else dive?.room.set([w - goal.x - 44, goal.y - above - 40, goal.x - place.column - 24, below - goal.y - 40].map((pixels) => pixels / goal.unit)); // the rest is for the numbers around it
  listing.measure();
  hush();
}

function frame() {
  if (!film) return;
  const w = place.width = innerWidth, h = place.height = Math.max(200, innerHeight);
  arrange();
  Object.assign(place, goal);
  film.quiet.set(dark);
  film.reach = 95 * within(Math.min(w, h) / 900, .5, 1) ** 1.5; // in a small window the light comes closer to the words
  place.dot = Math.min(devicePixelRatio || 1, 2);
  const ink = Math.min(devicePixelRatio || 1, 1.5) * detail;
  const fine = ink < 1.3 || w * h * ink * ink < 1.2e6; // several samples where pixels are large or few
  film.resize(Math.round(w * place.dot), Math.round(h * place.dot), Math.round(w * ink), Math.round(h * ink), fine);
}

/** The picture is held back where type stands, so that it can always be read. In pixels of the page. */
const words = document.createRange();
function hush() {
  if (!film) return;
  [$('header'), $('#stage'), talk, field.form].forEach((element, i) => {
    words.selectNodeContents(element);
    const stage = element.id === 'stage', box = element.getBoundingClientRect(), r = stage ? box : words.getBoundingClientRect(), o = i * 4;
    const top = Math.max(r.top, box.top) + (stage ? 20 : 0), bottom = Math.min(r.bottom, box.bottom) - (stage ? 20 : 0), width = stage && !listed ? Math.min(r.width, tall.matches ? 330 : 390) : r.width;
    film.hush[i] = bottom - top < 2 ? 0 : 1;
    if (!film.hush[i]) return;
    dark[o] = r.x + width / 2; dark[o + 1] = (top + bottom) / 2; dark[o + 2] = width / 2; dark[o + 3] = (bottom - top) / 2;
  });
}
function hushAt(x, y) {
  let hush = 0;
  for (let i = 0, { quiet, reach } = film; i < 4; i++) {
    const o = i * 4, dx = Math.max(Math.abs(x - quiet[o]) - quiet[o + 2], 0) / reach, dy = Math.max(Math.abs(y - quiet[o + 1]) - quiet[o + 3], 0) / reach;
    hush += (1 - hush) * film.hush[i] * Math.exp(-dx * dx - dy * dy);
  }
  return hush;
}

const pace = createPace({ lowest: .7, onChange: (to) => { detail = to; frame(); } });

// --- what is written on the flower ------------------------------------------------

const notes = $('#notes'), written = [];
const notation = { golden: (v) => `${v.toFixed(v % 1 && +v.toFixed(1) === v ? 1 : 3).replace('.000', '.0')}°`, bend: (line) => listing.beside(line), k: (v) => `<i>k</i> = ${v}`, count: (v) => `${v}` };

/** Whether another number already stands where the i-th wants to. */
function taken(i) {
  const it = written[i];
  for (let j = 0; j < i; j++) {
    const other = written[j];
    if (other.light && Math.abs(other.top - it.top) < 18 && it.left < other.left + other.wide + 6 && other.left < it.left + it.wide + 6) return true;
  }
  return false;
}

function drawNotes() {
  const large = listed && tall.matches ? 0 : within((unit() - 110) / 60, 0, 1), d = view.distance; // on a tiny flower numbers would cover it
  for (let i = 0; i < Math.max(dive.noted, written.length); i++) {
    const it = written[i] ??= { element: notes.appendChild(document.createElement('span')), key: '', light: 0, wide: 0, left: 0, top: 0, free: 1 };
    const note = i < dive.noted ? dive.notes[i] : null;
    let x = 0, y = 0, light = 0;
    if (note) { // through the lens
      const near = unit() * d / (d - note.z);
      x = (note.x + view.leanX * note.z) * near;
      y = -(note.y + view.leanY * note.z) * near;
      light = note.light * large * Math.max(0, 1 - 1.4 * hushAt(x + place.x, y + place.y - place.lift));
    }
    if (light < .02) { if (it.light) it.element.style.opacity = it.light = 0; it.free = 1; continue; }

    const text = notation[note.kind](note.value);
    if (text !== it.key) { it.element.innerHTML = it.key = text; it.wide = text.replace(/<.*?>/g, '').length * 8.2; }
    // beside its place, on the side that looks away from the line; at the edge of the window it slips along the edge
    const from = (Math.hypot(x, y) || 1) * note.side, dx = x / from, dy = y / from, clear = note.side > 0 ? 1.2 : .8, right = place.width - it.wide - 10, low = place.height - 25;
    const left = x + place.x + (within(dx * clear, -.64, .64) - .5) * it.wide, top = y + place.y - place.lift + (within(dy * clear, -.7, .7) - .5) * 15;
    const overX = Math.abs(left - within(left, 10, right)), overY = Math.abs(top - within(top, 10, low));
    it.left = within(left + Math.min(1, overY / 12) * (it.wide * .5 + 10) * (dx < 0 ? -1 : 1), 10, right);
    it.top = within(top + Math.min(20, overX) * (dy < 0 ? -1 : 1), 10, low);
    it.element.style.transform = `translate(${it.left.toFixed(1)}px, ${it.top.toFixed(1)}px)`;

    const words = listed ? place.column : listing.edge(it.top - 5, it.top + 20); // never on top of the program or the works, nor of another number
    it.free += ((it.left > words + 8 && !taken(i) ? 1 : 0) - it.free) * .25;
    light = Math.round(light * it.free * 50) / 50;
    if (light !== it.light) it.element.style.opacity = it.light = light;
  }
}

// --- a hand passes over ---------------------------------------------------------

const hand = { x: 9, y: 9, vx: 0, vy: 0, near: 0 };                          // follows the pointer with some weight
const pointer = { x: 9, y: 9, on: false, still: 0, down: null, tap: false }; // in flower sizes from the middle
const scroll = (pixels) => dive.push(pixels * .0014);

function point(event) {
  pointer.x = (event.clientX - place.x) / unit();
  pointer.y = -(event.clientY - place.y + place.lift) / unit();
  pointer.on = true;
  pointer.still = 0;
}

if (film) {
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
  const lift = (event) => {
    const { down } = pointer;
    if (event.pointerType !== 'mouse') pointer.on = false;
    if (!down || down.id !== event.pointerId) return;
    pointer.down = null;
    pointer.tap = event.type === 'pointerup' && !down.moved && event.timeStamp - down.at < 600;
  };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  document.documentElement.addEventListener('pointerleave', () => { pointer.on = false; });
  addEventListener('wheel', (event) => {
    const list = event.target.closest?.('#works, #talk');
    if (event.ctrlKey || list && list.scrollHeight > list.clientHeight + 1) return; // the browser's own zoom; a long list scrolls
    event.preventDefault();
    scroll(event.deltaY * (event.deltaMode === 1 ? 30 : event.deltaMode === 2 ? 600 : 1));
  }, { passive: false });
}

function reach(dt) {
  const soon = 1 - Math.exp(-dt * 11), late = 1 - Math.exp(-dt * 1.8);
  const { x, y } = hand;
  if (hand.near < .02) { hand.x = pointer.x; hand.y = pointer.y; hand.vx = hand.vy = 0; }
  else {
    hand.x += (pointer.x - x) * soon;
    hand.y += (pointer.y - y) * soon;
    hand.vx += ((hand.x - x) / dt - hand.vx) * soon;
    hand.vy += ((hand.y - y) / dt - hand.vy) * soon;
  }
  pointer.still += dt;
  hand.near += ((pointer.on ? pointer.still > 1.5 ? .5 : 1 : 0) - hand.near) * (1 - Math.exp(-dt * 6));
  if (pointer.tap) hand.near += 2.2;
  pointer.tap = false;
  const lean = pointer.on && !calm.matches ? -.035 : 0;
  view.leanX += (within(pointer.x, -1.6, 1.6) * lean - view.leanX) * late;
  view.leanY += (within(pointer.y, -1.6, 1.6) * lean - view.leanY) * late;
}

// --- talking --------------------------------------------------------------------

let speaking = null;

/** The field is as long as its words: it stands in the line of the call. */
function fit() { copy.textContent = field.value || field.placeholder; hush(); }

/** The words the program is called with, as they stand on the page. A photograph keeps its name. */
function name(text) { if (film) field.placeholder = text; fit(); }

function speak(text, ids = []) {
  $('#answer').textContent = text;
  about.replaceChildren(...ids.flatMap((id, i) => [i ? ', ' : '', link(work(id))]));
  talk.classList.toggle('long', talk.scrollHeight > talk.clientHeight + 1);
  talk.scrollTop = talk.scrollHeight; // the last words are in sight
  arrange();
}

function link({ title, href }) {
  const it = Object.assign(document.createElement('a'), { textContent: title, href, target: '_blank', rel: 'noopener' });
  for (const type of ['pointerenter', 'pointerdown', 'focus']) it.addEventListener(type, () => peek(title));
  return it;
}

/** Every title is a text too, and has a flower. */
function peek(title) {
  if (!film || field.placeholder === title && !field.value) return;
  field.value = '';
  name(title);
  change(title);
  dive?.hold(false, 6);
}

field.addEventListener('input', () => {
  fit();
  change(field.value.trim() || field.placeholder);
  dive?.hold(Boolean(field.value.trim()), 4);
});
field.addEventListener('blur', () => dive?.hold(false, 4));

field.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const sentence = field.value.trim() || (field.placeholder === first ? prompts[1] : field.placeholder); // nothing asked yet: then a good first question
  speaking?.abort();
  const own = speaking = new AbortController(), { works: ids } = reply(sentence);
  field.value = '';
  name(ids.length === 1 ? work(ids[0]).title : sentence); // an answer about one work grows the flower of that work
  grow(field.placeholder);
  if (matchMedia('(hover: none)').matches) field.blur();
  talk.classList.add('gone');
  let whole = '';
  for await (const word of ask(sentence, { signal: own.signal })) {
    if (!whole) talk.classList.remove('gone');
    whole += word;
    speak(whole);
  }
  if (own.signal.aborted) return;
  speak(whole, ids);
  said.textContent = whole;
});

addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const { key } = event, busy = document.activeElement;
  if (key === 'Escape') {
    if (field.value) { field.value = ''; fit(); change(field.placeholder); dive?.hold(false, 3); }
    else if (listed) show(false);
    else if (field.placeholder !== first) {
      speaking?.abort();
      talk.classList.remove('gone');
      speak(greeting);
      name(first);
      grow(first);
    }
  } else if (dive && !field.value && /^(Arrow|Page)(Down|Up)$/.test(key)) {
    event.preventDefault();
    scroll((key.startsWith('Page') ? 700 : 220) * (key.endsWith('Down') ? 1 : -1));
  } else if (key.length === 1 && busy !== field && !(key === ' ' && busy !== document.body)) field.focus();
});

// --- the works ---------------------------------------------------------------------

const list = document.createElement('ul');
for (const it of works) {
  const row = document.createElement('li'), year = document.createElement('span'), line = document.createElement('p');
  year.textContent = it.year;
  line.textContent = it.line;
  row.append(link(it), year, line);
  list.append(row);
}
$('#works').append(list);

function show(on) {
  listed = on;
  document.body.classList.toggle('listed', on);
  $('#works').inert = !on;
  $('#program').inert = on;
  $('#turn').textContent = on ? 'Program' : 'Works';
  if (on) $('#works').scrollTop = 0;
  arrange();
}
$('#turn').addEventListener('click', (event) => { event.preventDefault(); show(!listed); });

// --- the film runs ---------------------------------------------------------------

let last = 0, time = 0, lost = false;

function tick(dt) {
  time += dt;
  if (turned) { turned = false; dive.change(undefined, angle); }
  film.light += (1 - film.light) * (1 - Math.exp(-dt * 5));
  reach(dt);
  dive.step(dt, hand);
  listing.tick(dt, dive.calls, calm.matches);
  const soon = calm.matches ? 1 : 1 - Math.exp(-dt * 5);
  for (const key in goal) place[key] += (goal[key] - place[key]) * soon;
  place.lift += (place.covered * .4 - place.lift) * soon;
  for (let i = 0; i < dark.length; i++) film.quiet[i] += (dark[i] - film.quiet[i]) * soon;
}

function draw() {
  view.fx = unit() * DISTANCE * 2 / place.width;
  view.fy = unit() * DISTANCE * 2 / place.height;
  view.cx = place.x / place.width * 2 - 1;
  view.cy = 1 - (place.y - place.lift) / place.height * 2;
  dive.draw(time);
  film.expose(view, place.dot, calm.matches ? 0 : Math.floor(time * 12) % 64 * 1.7);
  if (calm.matches) listing.rest();
  listing.draw(dive.calls);
  drawNotes();
}

function run(now) {
  if (lost) return;
  requestAnimationFrame(run);
  const passed = last ? Math.max(.001, (now - last) / 1000) : 1 / 60;
  last = now;
  pace.frame(passed);
  for (let left = Math.min(passed, .25); left > 1e-4; left -= 1 / 60) tick(Math.min(left, 1 / 60));
  draw();
}

addEventListener('resize', frame);
for (const type of ['resize', 'scroll']) visualViewport?.addEventListener(type, () => { // a phone's keyboard covers the page
  place.covered = visualViewport.scale > 1.01 ? 0 : Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
  document.documentElement.style.setProperty('--lift', `${place.covered}px`);
  document.body.classList.toggle('typing', place.covered > 80);
  arrange();
});

document.fonts?.ready.then(() => { fit(); frame(); });
fit();

if (film) {
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost = true; name(first); document.body.classList.add('photograph'); }); // until the page can start again
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  dive.calm = calm.matches;
  calm.addEventListener?.('change', () => { dive.calm = calm.matches; });
  frame();
  film.light = 0;
  dive.open(first, .8, .5);
  listing.rest();
  if (new URLSearchParams(location.search).has('debug')) {
    const step = (seconds) => { const n = Math.max(1, Math.round(seconds * 60)); for (let i = 0; i < n; i++) tick(seconds / n); draw(); };
    const open = (text, share = .8, t = .6) => { name(text); listing.clear(); dive.open(text, share, t); listing.rest(); step(.02); };
    window.debug = { step, open, dive, film, view, place, jump: (depth) => { dive.jump(depth); step(.02); } };
    film.light = 1;
    step(.02);
  } else requestAnimationFrame(run);
} else { // without WebGL a photograph of the first flower stands there. The program still runs, and leaves its values
  document.body.classList.add('photograph');
  for (const [line, value] of begin(first, 0)) {
    listing.ran(line, value, 0);
    if (line === at.heart) break;
  }
  listing.rest();
  new ResizeObserver(() => { listing.tick(0, 0, true); listing.draw(0); }).observe($('#program'));
}
