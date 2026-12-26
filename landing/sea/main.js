// The page: what is written on it, where the horizon stands so that there is room for it, and what the sea makes of
// every key, word and touch. All that moves goes through tick().
import { createClock } from './clock.js';
import { createInk } from './ink.js';
import { createSea } from './sea.js';
import { createLetters } from './letters.js';
import { answer as reply, greeting, works, work } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';

const HOURS = { dawn: 5.8, morning: 8.3, noon: 12.6, evening: 18.5, dusk: 20.3, night: 0.4 };
const WEATHERS = { storm: 'The sea grows rough.', calm: 'The sea lies still.', fog: 'Fog comes in.', clear: 'The sky clears.' };
const HINT = 'ask OAIX, or type help', MORE = 'name one to hear more';
const HELP = `${Object.keys(HOURS).join(', ')}, ${Object.keys(WEATHERS).join(', ')}, works. Or ask anything.`;
const FACE = '"Chivo Mono"', DEBUG = new URLSearchParams(location.search).has('debug');
const $ = (id) => document.getElementById(id), root = document.documentElement;
const canvas = $('sea'), answer = $('answer'), said = $('said'), list = $('works'), field = $('field'), news = $('news'), all = $('all');
const line = $('line'), before = $('before'), cursor = $('cursor'), hint = $('hint'), after = $('after');
const main = document.querySelector('main'), header = document.querySelector('header'), form = document.querySelector('form');
const quiet = matchMedia('(prefers-reduced-motion: reduce)'), hovers = matchMedia('(hover: hover)');

const clock = createClock(), { day } = clock, ink = createInk(day, root, [...header.children, all, said, list, form], document.querySelector('meta[name="theme-color"]'));

const faces = Promise.all([300, 450, 900].map((weight) => document.fonts.load(`${weight} 100px ${FACE}`))).catch(() => {});
await Promise.race([faces, new Promise((late) => setTimeout(late, 3000))]); // a font that does not come must not keep the sea away

let sea = null, letters = null;
function fill() {
  sea = createSea(canvas, FACE);
  letters = sea && createLetters(sea);
  root.classList.toggle('dry', !sea); // no WebGL: the page, the colours of the hour and the chat, without water
}
fill();

// ---- where things stand, in CSS pixels

/** Something heavy on its way to a place. */
const weight = () => ({ at: 0, to: 0, speed: 0 });
function slide(it, pull, dt) {
  if (it.at === it.to) return false;
  it.speed += ((it.to - it.at) * pull * pull - it.speed * 2 * pull) * dt;
  it.at += it.speed * dt;
  if (Math.abs(it.to - it.at) + Math.abs(it.speed) < 0.1 || quiet.matches) { it.at = it.to; it.speed = 0; }
  return true;
}

const horizon = weight(), prompt = weight(), page = weight(); // page: how far it is scrolled, when a small window cannot hold all of it
const edge = weight(), aside = weight(); // the right edge of the words, and how far the light has stepped out of their way
let size = 32, ascent = 0.95, beside = true, rest = 300; // rest: the horizon when little is written
const ratio = () => Math.min(devicePixelRatio || 1, 2);
const pace = createPace({ lowest: Math.max(0.75, 1 / ratio()), onChange: (detail) => sea?.sharpen(ratio() * detail) });

function place() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  size = parseFloat(getComputedStyle(root).getPropertyValue('font-size'));
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = `450 100px ${FACE}`;
  ascent = pen.measureText('x').fontBoundingBoxAscent / 100;
  beside = w > h && w > 900; // the light stands beside the words, or below them on a narrow page
  root.style.setProperty('--column', `${(beside ? 0.6 * w : w - header.offsetLeft) - header.offsetLeft}px`);
  rest = (beside ? 0.38 : 0.42) * h;
  letters?.settle();
  sea?.resize(w, h, rest);
  sea?.sharpen(ratio() * pace.detail);
  aim();
  makeWay();
  for (const it of [horizon, prompt, page, edge, aside]) Object.assign(it, { at: it.to, speed: 0 });
  shift();
  redraw();
}

/** Makes room for what is written: the horizon gives way, then the lines draw together, and at last the page scrolls. */
function aim() {
  const h = canvas.clientHeight, lowest = 0.84 * h, needed = () => form.offsetTop + form.offsetHeight + 0.9 * size;
  list.classList.remove('pair');
  line.style.minHeight = list.firstChild && hovers.matches ? `${longest}px` : ''; // room for the one line about a work
  if (needed() > lowest && list.childNodes.length > 4 && 64 * 0.6 * size + 2 * header.offsetLeft < canvas.clientWidth) list.classList.add('pair');
  if (needed() > lowest) line.style.minHeight = '';
  const words = needed(), light = beside || !sea ? 0 : 0.17 * sea.view.f;
  prompt.to = form.offsetTop;
  page.to = words > lowest ? firstLine(words - lowest) : 0;
  horizon.to = Math.min(Math.max(rest, words + light), lowest);
  if (sea) {
    const wide = line.style.minHeight ? Infinity : Math.max(field.value.length, whispered.length) + 4; // characters; a line about a work may need all there is
    const typed = form.offsetLeft + Math.min(form.offsetWidth, wide * 0.6 * size);
    edge.to = Math.max(typed, ...[header, said, ...list.querySelectorAll('a')].map((part) => part.getBoundingClientRect().right));
    Object.assign(sea.view, { strip: header.offsetTop + 2 * size, beside: beside ? 1 : 0 });
  }
  root.style.setProperty('--water', `${horizon.to}px`);
  root.style.setProperty('--words', `${Math.min(words, horizon.to)}px`);
  root.classList.toggle('scrolled', page.to > 4);
  shift();
  stir();
}

/** The light keeps clear of the words beside it: where they reach it, it goes to the middle of what they leave free. */
function makeWay() {
  if (!sea) return;
  const { w, f } = sea.view, lamp = day.x * w, clear = edge.to + 3.6 * day.radius * f;
  aside.to = beside && lamp < clear ? Math.max(clear, (edge.to + w) / 2) - lamp : 0;
}

/** How far to scroll, at least this far, so that no line is cut at the upper edge. */
function firstLine(least) {
  const high = 1.36 * size, air = 0.06 * size;
  const tops = [...header.children, said, ...list.children, form].flatMap((part) => Array.from({ length: Math.round(part.offsetHeight / high) }, (_, i) => part.offsetTop + i * high - air));
  return Math.min(...tops.filter((top) => top >= least), form.offsetTop + form.offsetHeight - high - air);
}

let shifted = 0, scrolled = 0;
/** Prompt and page follow their springs. */
function shift() {
  const by = prompt.at - prompt.to;
  if (by !== shifted) form.style.transform = by ? `translateY(${by}px)` : '';
  if (page.at !== scrolled) main.style.transform = page.at ? `translateY(${-page.at}px)` : '';
  shifted = by; scrolled = page.at;
}

/** How much sea is in sight: less when a keyboard covers the lower half. */
const open = () => Math.max(80, Math.min(visualViewport?.height ?? innerHeight, canvas.clientHeight) - horizon.at);

// ---- the film

const hand = { x: 0, y: 0, on: false, mouse: true };

/** Lets time pass. Tells whether anything is still under way. */
function tick(dt) {
  const still = quiet.matches, changing = clock.move(dt);
  if (changing) ink.mix();
  let busy = ink.move(dt) || changing;
  busy = talkOn(dt) || busy;
  busy = whisperOn(dt) || busy;
  busy = slide(horizon, 4, dt) || busy;
  busy = slide(prompt, 9, dt) || busy;
  busy = slide(page, 6, dt) || busy;
  shift();
  if (!sea) return busy;

  const { view } = sea;
  view.horizon = horizon.at;
  view.bottom = prompt.at + form.offsetHeight - page.at;
  view.darkest = ink.darkest; view.lightest = ink.lightest; view.ink = ink.colour;
  const gap = beside ? 1 : (horizon.at - view.bottom) / view.f; // on a narrow page the light has only the room below the words
  view.lift = Math.min(1, Math.max(0.2, (gap - 2.5 * day.radius) / Math.max(0.01, day.up)));
  view.seen = Math.min(1, Math.max(0, 1 + (gap - day.up * view.lift) / day.radius - 1.2));

  makeWay();
  busy = slide(edge, 7, dt) || busy;
  busy = slide(aside, 3, dt) || busy;
  view.right = edge.at; view.aside = aside.at;

  busy = sea.move(dt, day, still) || busy;
  letters.move(dt);
  return !still || busy || letters.count > 0;
}
const draw = () => sea?.draw(day, letters.data, letters.count);

let last = 0, request = 0;
function stir() { // go on, if nobody does
  if (!DEBUG && !request && !document.hidden) { last = performance.now(); request = requestAnimationFrame(frame); }
}
function frame(time) {
  request = 0;
  const real = (time - last) / 1000;
  last = time;
  if (sea) pace.frame(real);
  const more = tick(Math.min(Math.max(real, 0), 1 / 15));
  draw();
  if (more && !document.hidden) request ||= requestAnimationFrame(frame);
}
function redraw() { if (DEBUG) { tick(0); draw(); } else stir(); }

document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(request); request = 0; } else stir(); });
quiet.addEventListener('change', stir);
setInterval(stir, 60000); // the sea may stand still, the hour does not
addEventListener('resize', place);
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  letters?.settle();
  sea = letters = null;
  root.classList.add('dry');
  aim();
});
canvas.addEventListener('webglcontextrestored', () => { fill(); place(); });

// ---- the hand in the water

const HAND = 0.042; // how wide it is, as the sheet of the wake counts: a share of the focal length
addEventListener('pointermove', (e) => {
  if (!sea || light.held !== null) return;
  const dx = e.clientX - hand.x, dy = e.clientY - hand.y, far = Math.hypot(dx, dy) / sea.view.f;
  const on = !!sea.toWater(e.clientX, e.clientY), steps = Math.min(24, Math.ceil(far / HAND * 2));
  if (on && hand.on && far < 0.8) for (let i = 1; i <= steps; i++) { // it draws a furrow
    const at = sea.toWater(hand.x + dx * i / steps, hand.y + dy * i / steps);
    if (at) sea.push(at.x, at.z, HAND, 0.42 * far / HAND / steps, Math.min(1, 0.7 + 9 * far));
  }
  Object.assign(hand, { x: e.clientX, y: e.clientY, on });
  warm(e);
  stir();
}, { passive: true });

canvas.addEventListener('pointerdown', (e) => {
  hand.mouse = e.pointerType === 'mouse';
  if (warm(e)) return take(e);
  Object.assign(hand, { x: e.clientX, y: e.clientY, on: true });
  const at = sea?.toWater(e.clientX, e.clientY);
  if (at) {
    sea.push(at.x, at.z, 0.05, 0.9, 1);
    if (!quiet.matches) letters.splash(at.x, at.z, 0.26 + 0.022 * at.z, sea.cell('*'), 9);
    stir();
  }
  if (!hand.mouse) Object.assign(finger, { id: e.pointerId, y: e.clientY, speed: 0, time: e.timeStamp });
});
canvas.addEventListener('mousedown', (e) => { if (hand.mouse) { e.preventDefault(); listen(); } }); // as in any terminal window
addEventListener('pointerout', (e) => { if (!e.relatedTarget) { hand.on = false; if (sea) sea.view.warm = 0; } });

// ---- the sun and the moon can be taken and moved

const light = { held: null, y: 0, down: 1 };
/** The light feels a hand near it. */
function warm({ clientX: x, clientY: y, target, pointerType }) {
  if (!sea) return false;
  const { view } = sea, reach = day.radius * view.f + (pointerType === 'mouse' ? 14 : 26);
  const near = target === canvas && view.seen * day.disc > 0.4 && Math.hypot(x - view.w / 2 - view.lamp * view.f, y - view.horizon + day.up * view.lift * view.f) < reach;
  view.warm = near ? 1 : 0;
  canvas.style.cursor = near ? 'grab' : '';
  return near;
}
function take(e) {
  canvas.setPointerCapture?.(e.pointerId);
  canvas.style.cursor = 'grabbing';
  Object.assign(light, { held: e.pointerId, y: e.clientY, down: Math.sign(clock.steep()) }); // on its way up or down: that stays so while it is held
}
addEventListener('pointermove', (e) => {
  if (e.pointerId !== light.held || !sea) return;
  const higher = (light.y - e.clientY) / (sea.view.f * sea.view.lift);
  light.y = e.clientY;
  clock.pass(Math.max(-1, Math.min(1, higher * light.down * Math.abs(clock.steep()))), 7);
  stir();
}, { passive: true });

// ---- scrolling lets the day pass

addEventListener('wheel', (e) => {
  e.preventDefault();
  if (e.ctrlKey) return;
  const pixels = e.deltaY * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1);
  clock.pass(Math.max(-1.2, Math.min(1.2, pixels / 260)), 3.2);
  stir();
}, { passive: false });

const finger = { id: null, y: 0, speed: 0, time: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerId !== finger.id) return;
  const hours = (finger.y - e.clientY) / 65, seconds = Math.max(0.004, (e.timeStamp - finger.time) / 1000);
  finger.speed += (hours / seconds - finger.speed) * 0.4;
  Object.assign(finger, { y: e.clientY, time: e.timeStamp });
  if (hours) clock.pass(hours, 5);
  stir();
}, { passive: true });
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => {
  if (e.pointerId === light.held) { light.held = null; if (e.pointerType !== 'mouse' && sea) sea.view.warm = 0; canvas.style.cursor = ''; }
  if (e.pointerId !== finger.id) return;
  finger.id = null;
  if (e.timeStamp - finger.time < 120 && Math.abs(finger.speed) > 1) clock.pass(Math.max(-4, Math.min(4, finger.speed * 0.2)), 2.2); // it runs on for a while
  stir();
});
addEventListener('keydown', (e) => {
  const step = { PageDown: 2, PageUp: -2 }[e.key];
  if (step) { e.preventDefault(); clock.pass(step, 2.2); stir(); }
});

// ---- the prompt

/** Where the characters of a piece of text stand: the middle of each, as the sea counts it. */
function spots(node, from = 0, to = node?.length ?? 0) {
  const range = document.createRange(), found = [];
  for (let i = from; i < to;) {
    const char = String.fromCodePoint(node.data.codePointAt(i));
    range.setStart(node, i); range.setEnd(node, i += char.length);
    const box = range.getBoundingClientRect();
    if (char.trim() && box.width) found.push({ char, x: box.left + box.width / 2, y: box.top + (ascent - 0.33) * size });
  }
  return found;
}

// What stands in the empty line. It writes itself, as fast as an old terminal.
let usual = HINT, whispered = HINT, shown = HINT.length;
/** The visible text of the field is its own; the block, and the hint, are drawn beside it. */
function show() {
  const { value, selectionStart: at, selectionEnd: end } = field, quietly = whispered.slice(0, Math.floor(shown));
  before.textContent = value.slice(0, at);
  cursor.textContent = (value ? value.slice(at, at + 1) : quietly[0]) || ' ';
  after.textContent = value.slice(at + 1);
  hint.textContent = value ? '' : quietly.slice(1);
  form.classList.toggle('choosing', at !== end);
  for (const blink of cursor.getAnimations()) blink.currentTime = 0; // solid while something happens
}
function whisper(text = usual) {
  if (whispered === text) return;
  whispered = text;
  shown = quiet.matches ? text.length : Math.min(1, text.length);
  show();
  stir();
}
function whisperOn(dt) {
  if (shown >= whispered.length) return false;
  shown += dt * 170;
  show();
  return true;
}

let written = '';
field.addEventListener('input', () => {
  if (/[\n\r]/.test(field.value)) field.value = field.value.replace(/\s*[\n\r]+\s*/g, ' ');
  const { value } = field;
  let from = 0, tail = 0;
  while (from < written.length && written[from] === value[from]) from++;
  while (tail < Math.min(written.length, value.length) - from && written.at(-1 - tail) === value.at(-1 - tail)) tail++;
  written = value;
  clock.keep();
  show();
  aim();
  drop(spots(before.firstChild, from, Math.min(value.length - tail, before.firstChild?.length ?? 0)).slice(0, 12), { rings: 4 });
});
document.addEventListener('selectionchange', show);
field.addEventListener('selectionchange', show);

function drop(from, how) {
  if (!sea || !from.length) return;
  if (!quiet.matches) letters.fall(from, size, open(), how);
  else for (const { char, x } of from.slice(0, 4)) { // no fall, no waves: the ring alone
    const at = sea.toWater(x, horizon.at + 0.4 * open());
    sea.ring(at.x, at.z, sea.cell(char));
  }
  stir();
}

const listen = () => field.focus({ preventScroll: true });

function type(text) { field.value = written = text; field.setSelectionRange(text.length, text.length); show(); aim(); }

// ---- the talk

const asked = [];
let turn = 0, talk = null; // talk: what is still on its way to the page, { parts, wait, then }
let longest = 0; // how high the longest line about one of the offered works would stand

/** Everything that is written, except the name, lets go and falls into the sea. Tells where the question went down. */
function sink() {
  talk = null;
  letters?.scatter();
  const texts = document.createTreeWalker(answer, NodeFilter.SHOW_TEXT), found = [];
  while (texts.nextNode()) if (!texts.currentNode.parentElement.closest('.waiting, .flying, .aside')) found.push(...spots(texts.currentNode));
  const typed = field.value ? [before, cursor, after].flatMap((part) => spots(part.firstChild)) : [];
  drop([...found, ...typed], { spread: 0.34, rings: 5, force: 1.25 });
  said.textContent = list.textContent = news.textContent = '';
  answer.removeAttribute('aria-busy');
  type('');
  return typed[typed.length >> 1]?.x;
}

function send(text = field.value, then) {
  const question = text.trim(), word = question.toLowerCase().replace(/[\s.!?]+$/, '');
  if (!question) return;
  if (asked.at(-1) !== question) asked.push(question);
  turn = asked.length;
  const x = sink();
  if (matchMedia('(pointer: coarse)').matches) field.blur(); // the keyboard goes, the sea can be seen
  if (word in HOURS || word in WEATHERS) {
    if (word in HOURS) clock.until(HOURS[word]); else clock.weather(word);
    news.textContent = WEATHERS[word] ?? `It is ${word}.`;
    return whisper(usual = HINT);
  }
  if (sea && !quiet.matches && x) { // where the question went down, a swell rises
    const at = sea.toWater(x, horizon.at + 0.42 * open());
    sea.swell(0.45);
    sea.push(at.x, at.z, 0.12, 0.6);
  }
  whisper(usual = '');
  if (word === 'help') return say(HELP);
  if (/^(the )?works?$/.test(word)) return say('', works, 0.1, then);
  const { text: words, works: about } = reply(question);
  sea?.glow();
  say(words, about.map(work), 0.75);
}

/** Says something. All of it is laid out at once, so that page and sea make room in one move; then word after word leaps to its place. */
function say(text, offered = [], wait = 0.1, then) {
  said.replaceChildren(...(text.match(/\S+\s*/g) ?? []).flatMap(speak));
  list.replaceChildren(...offered.map(offer));
  const parts = [...said.children, ...list.querySelectorAll('a')];
  for (const part of parts) part.classList.add('waiting');
  talk = { parts, wait, then, usual: offered.length > 1 ? MORE : HINT };
  answer.setAttribute('aria-busy', 'true');
  longest = 0;
  if (offered.length && hovers.matches) {
    const now = hint.textContent;
    hint.textContent = offered.reduce((long, { line: about }) => (about.length > long.length ? about : long), '').slice(1);
    longest = line.offsetHeight;
    hint.textContent = now;
  }
  aim();
}

function talkOn(dt) {
  if (!talk) return false;
  for (talk.wait -= dt; talk && talk.wait <= 0;) {
    const part = talk.parts.shift();
    if (part) { talk.wait += arrive(part) + (talk.parts.length ? 0 : 0.7); continue; } // the last one may land first
    const { then } = talk;
    whisper(usual = talk.usual);
    talk = null;
    answer.removeAttribute('aria-busy');
    then?.();
  }
  return true;
}

/** One word or one work leaps out of the water to its place. Tells how long until the next. */
function arrive(part) {
  const pause = part.dataset.id ? 0.1 : 0.05 + part.textContent.length * 0.006;
  part.classList.remove('waiting');
  if (!sea || quiet.matches || !part.textContent.trim()) return pause;
  part.classList.add('flying');
  const texts = [...part.childNodes].flatMap((node) => (node.nodeType === 3 ? [node] : node.className === 'aside' ? [] : [...node.childNodes])), up = page.at - page.to;
  const places = texts.flatMap((node) => spots(node));
  for (const it of places) it.y += up;
  letters.rise(places, size, open(), () => part.classList.remove('flying'));
  sea.swell(0.035);
  return pause;
}

const make = (tag, props, ...inside) => { const it = Object.assign(document.createElement(tag), props); it.append(...inside); return it; };

/** One word; an address in it is a link. */
function speak(word) {
  const mail = word.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0];
  if (!mail) return [make('span', {}, word)];
  return word.split(mail).flatMap((rest, i) => [...(i ? [make('a', { href: `mailto:${mail}` }, mail)] : []), ...(rest ? [make('span', {}, rest)] : [])]);
}

/** One work: its year, its title, and the way to it. Point at it, and the empty line tells more, if there is room. */
function offer({ id, title, year, line: about, href }) {
  const link = make('a', { href, target: '_blank', rel: 'noopener' }, make('span', { className: 'year' }, year), make('span', { className: 'title' }, title), make('span', { className: 'aside' }, `. ${about}`));
  link.dataset.id = id;
  for (const near of ['pointerenter', 'focus']) link.addEventListener(near, () => { if (line.style.minHeight) whisper(about); });
  for (const gone of ['pointerleave', 'blur']) link.addEventListener(gone, () => whisper());
  return make('li', {}, link);
}

form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
all.addEventListener('click', (e) => {
  e.preventDefault();
  if (field.value) type('');
  send('works', e.detail ? undefined : () => list.querySelector('a')?.focus({ preventScroll: true })); // by keyboard: on to the first of them
});
field.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') { e.preventDefault(); send(); }
  else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && asked.length && !e.shiftKey && field.value === (asked[turn] ?? '')) { // as in any terminal: what was asked before
    turn = Math.min(asked.length, Math.max(0, turn + (e.key === 'ArrowUp' ? -1 : 1)));
    e.preventDefault();
    type(asked[turn] ?? '');
  }
});
field.addEventListener('beforeinput', (e) => { // some phones know Enter only as a line break
  if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); send(); }
});
// Escape clears the page. And with a real keyboard, typing anywhere goes to the prompt.
addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Escape') { sink(); whisper(usual = HINT); return listen(); }
  if (e.target === field) return;
  const held = e.ctrlKey || e.metaKey, writes = e.key === 'Process' || (e.key.length === 1 && !(e.key === ' ' && e.target.closest?.('a')));
  if (held ? e.key.toLowerCase() === 'v' : writes) listen();
});

show();
say(greeting, [], 0.3);
place();
if (!document.fonts.check(`450 100px ${FACE}`)) faces.then(() => { sea?.recast(); place(); }); // it comes late
if (!quiet.matches) { // the light of a while ago comes up to the present hour, if the words can keep their colour on the way
  const { dark } = ink, now = day.hour;
  let ago = 0;
  for (let back = 0.3; back < 1.9 && ink.dark === dark; ago = back - 0.3, back += 0.3) { clock.set(now - back); ink.mix(); }
  clock.set(now); ink.dark = dark; clock.arrive(ago); ink.mix(); ink.move(1);
}
root.dataset.ready = '1';
if (DEBUG) window.debug = {
  step(seconds) { for (let left = seconds; left > 1e-6; left -= 1 / 60) tick(Math.min(left, 1 / 60)); draw(); },
  hour(h, w) { clock.set(h, w); ink.mix(); ink.move(1); redraw(); },
  weather(w) { debug.hour(day.hour, w ?? ''); },
  day, clock, ink, get sea() { return sea; },
};
