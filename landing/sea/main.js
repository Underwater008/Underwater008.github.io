// The page: what is written on it, where the horizon stands so that there is room for it,
// and what the sea makes of every key, word and touch.
import { createSea } from './water.js';
import { createLetters } from './letters.js';
import { ask } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';

const HINT = 'ask me, or type help', HELP = 'storm, calm, clear. Or ask anything.';
const WEATHERS = { storm: 'The sea grows rough.', calm: 'The sea lies still.', clear: '' };
const FACE = '"Chivo Mono"';
const $ = (id) => document.getElementById(id);
const canvas = $('sea'), answer = $('answer'), field = $('field'), news = $('news');
const before = $('before'), cursor = $('cursor'), hint = $('hint'), after = $('after');
const header = document.querySelector('header'), form = document.querySelector('form');
const quiet = matchMedia('(prefers-reduced-motion: reduce)');

await Promise.all([300, 450, 900].map((weight) => document.fonts.load(`${weight} 100px ${FACE}`))).catch(() => {});

let sea, letters;
function fill() {
  sea = createSea(canvas, FACE);
  letters = sea && createLetters(sea);
  document.documentElement.classList.toggle('dry', !sea); // no WebGL: the page, the disc and the chat, without water
}
fill();

// ---- where things stand

let size = 32, ascent = 0.95, beside = true, rest = 300, disc = 100; // CSS pixels; disc: how much of it stands above the water
const horizon = { at: 0, to: 0, speed: 0 };
const ratio = () => Math.min(devicePixelRatio || 1, 2);
const pace = createPace({ lowest: Math.max(0.75, 1 / ratio()), onChange: (detail) => sea?.sharpen(ratio() * detail) });

function place() {
  const w = canvas.clientWidth, h = canvas.clientHeight, edge = header.getBoundingClientRect(), free = w - edge.right - edge.left;
  if (!w || !h) return;
  size = parseFloat(getComputedStyle(document.body).fontSize);
  const pen = document.createElement('canvas').getContext('2d');
  pen.font = `450 100px ${FACE}`;
  ascent = pen.measureText('x').fontBoundingBoxAscent / 100;

  beside = w > h && free > Math.max(9 * size, 0.24 * w); // the disc stands beside the text, or below it on a narrow page
  const r = beside ? Math.min(0.19 * h, 0.4 * free) : Math.min(0.28 * w, 0.17 * h);
  const x = beside ? Math.max(0.735 * w, edge.right + 1.6 * size + r) : 0.66 * w;
  document.documentElement.style.setProperty('--column', `${(beside ? x - r - 1.6 * size : w - edge.left) - edge.left}px`);
  disc = 1.42 * r;
  rest = (beside ? 0.38 : 0.42) * h;
  aim();
  Object.assign(horizon, { at: horizon.to, speed: 0 });
  document.documentElement.style.setProperty('--disc', `${r}px at ${x}px ${horizon.at - 0.42 * r}px`);
  document.documentElement.style.setProperty('--water', `${horizon.at}px`);
  if (!sea) return;
  sea.resize(w, h, rest, { x, up: 0.42 * r, r });
  sea.sharpen(ratio() * pace.detail);
  stir();
}

/** The horizon makes way for what is written. */
function aim() {
  const ahead = answer.hasAttribute('aria-busy') ? 2.2 : 0.9; // while the answer grows, one line ahead of it
  const bottom = form.getBoundingClientRect().bottom + ahead * size + (beside ? 0 : disc);
  horizon.to = Math.min(Math.max(rest, bottom), 0.84 * canvas.clientHeight);
  stir();
}

/** How much sea is in sight, in pixels: less when a keyboard covers the lower half. */
const open = () => Math.max(80, Math.min(visualViewport?.height ?? innerHeight, canvas.clientHeight) - horizon.at);

// ---- the film

const hand = { x: 0, y: 0, way: 0, force: 0, on: false, mouse: true };
let last = 0, request = 0;

function stir() { // draw again, if nobody is drawing
  if (!request && sea && !document.hidden) { last = performance.now(); request = requestAnimationFrame(frame); }
}

function frame(time) {
  request = 0;
  const real = (time - last) / 1000, dt = Math.min(Math.max(real, 0), 1 / 15), still = quiet.matches;
  last = time;
  pace.frame(real);

  if (still) horizon.at = horizon.to;
  else {
    horizon.speed += ((horizon.to - horizon.at) * 16 - horizon.speed * 8) * dt;
    horizon.at += horizon.speed * dt;
  }
  sea.view.horizon = horizon.at;

  hand.force *= Math.exp(-dt * 2.4);
  const at = hand.on && sea.toWater(hand.x, hand.y), lag = 1 - Math.exp(-dt * 10); // the hump follows with some weight
  if (at) {
    if (sea.touch[2] < 0.01) { sea.touch[0] = at.x; sea.touch[1] = at.z; }
    sea.touch[0] += (at.x - sea.touch[0]) * lag; sea.touch[1] += (at.z - sea.touch[1]) * lag;
    sea.touch[3] = 0.4 + 0.055 * sea.touch[1];
  }
  sea.touch[2] += (hand.force - sea.touch[2]) * lag;

  const busy = sea.move(dt, still);
  letters.move(dt);
  sea.draw(letters.data, letters.count);
  if (!still || busy || letters.count || hand.force > 0.01) request = document.hidden ? 0 : requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(request); request = 0; } else stir(); });
quiet.addEventListener('change', stir);
addEventListener('resize', place);
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  cancelAnimationFrame(request);
  request = 0;
  sea = letters = null;
  for (const part of answer.children) part.classList.remove('flying');
  document.documentElement.classList.add('dry');
});
canvas.addEventListener('webglcontextrestored', () => { fill(); place(); });

// ---- the hand in the water

addEventListener('pointermove', (e) => {
  if (!sea) return;
  const dx = e.clientX - hand.x, dy = e.clientY - hand.y, far = Math.hypot(dx, dy), step = 30 * sea.view.unit;
  const on = !!sea.toWater(e.clientX, e.clientY);
  if (on && hand.on && far < 600) {
    hand.force = Math.min(1, hand.force + far / 170);
    hand.way += far;
    for (let n = Math.min(3, Math.floor(hand.way / step)), i = 1; i <= n; i++) {
      const at = sea.toWater(hand.x + dx * i / n, hand.y + dy * i / n);
      if (!at) continue;
      const length = 0.4 + 0.075 * at.z;
      sea.ring(at.x, at.z, length * 0.06 * (0.35 + 0.65 * hand.force), length, -1, 1.5);
    }
    if (hand.way >= step) hand.way %= step;
  }
  Object.assign(hand, { x: e.clientX, y: e.clientY, on });
  if (on) stir();
}, { passive: true });

canvas.addEventListener('pointerdown', (e) => {
  Object.assign(hand, { x: e.clientX, y: e.clientY, way: 0, on: true, force: 0.8, mouse: e.pointerType === 'mouse' });
  const at = sea?.toWater(e.clientX, e.clientY);
  if (at) {
    const length = 0.8 + 0.07 * at.z;
    sea.ring(at.x, at.z, length * 0.14, length, -1, 0.8);
    if (!quiet.matches) letters.splash(at.x, at.z, 0.26 + 0.022 * at.z, sea.cell('*'), 9);
    stir();
  }
});
canvas.addEventListener('mousedown', (e) => { if (hand.mouse) { e.preventDefault(); listen(); } }); // as in any terminal window
addEventListener('pointerout', (e) => { if (!e.relatedTarget) hand.on = false; });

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

/** The visible text of the field is its own; the block, and what stands in an empty line, are drawn beside it. */
function show() {
  const { value, selectionStart: at, selectionEnd: end } = field;
  before.textContent = value.slice(0, at);
  const hinting = !value && !talk; // once the talk has begun, nobody needs to be told how
  cursor.textContent = hinting ? HINT[0] : value.slice(at, at + 1) || ' ';
  after.textContent = value.slice(at + 1);
  hint.textContent = hinting ? HINT.slice(1) : '';
  form.classList.toggle('choosing', at !== end);
  for (const blink of cursor.getAnimations()) blink.currentTime = 0; // solid while something happens
}

let written = '', talk = null;
field.addEventListener('input', () => {
  if (/[\n\r]/.test(field.value)) field.value = field.value.replace(/\s*[\n\r]+\s*/g, ' ');
  const { value } = field;
  let from = 0, tail = 0;
  while (from < written.length && written[from] === value[from]) from++;
  while (tail < Math.min(written.length, value.length) - from && written.at(-1 - tail) === value.at(-1 - tail)) tail++;
  written = value;
  show();
  aim();
  drop(spots(before.firstChild, from, Math.min(value.length - tail, before.firstChild?.length ?? 0)).slice(0, 12), { rings: 6 });
});
document.addEventListener('selectionchange', show);
field.addEventListener('selectionchange', show);

function drop(from, how) {
  if (!sea || !from.length) return;
  if (!quiet.matches) letters.fall(from, size, open(), how);
  else for (const { char, x } of from.slice(0, 4)) { // no fall, no waves: the ring alone
    const at = sea.toWater(x, horizon.at + 0.4 * open());
    sea.ring(at.x, at.z, 0.0165 * at.z, 0.14 * at.z, sea.cell(char), 0.8);
  }
  stir();
}

const listen = () => field.focus({ preventScroll: true });

function type(text) { field.value = written = text; field.setSelectionRange(text.length, text.length); show(); aim(); }

// ---- the talk

const asked = [];
let turn = 0;

/** Everything that is written, except the name, lets go and falls into the sea. */
function sink() {
  talk?.abort();
  talk = null;
  letters?.scatter();
  const said = [...answer.children].filter((part) => !part.classList.contains('flying')).flatMap((part) => spots(part.firstChild));
  const line = field.value ? [before, cursor, after].flatMap((part) => spots(part.firstChild)) : [];
  drop([...said, ...line], { spread: 0.34, rings: 9, force: 1.25 });
  answer.textContent = news.textContent = '';
  answer.removeAttribute('aria-busy');
  type('');
  if (letters && !quiet.matches) hint.animate({ opacity: [0, 0, 1] }, 1200); // not before the letters are out of its way
  return line[line.length >> 1]?.x;
}

async function send() {
  const question = field.value.trim(), word = question.toLowerCase().replace(/[\s.!?]+$/, '');
  if (!question) return;
  if (asked.at(-1) !== question) asked.push(question);
  turn = asked.length;
  const x = sink();
  if (matchMedia('(pointer: coarse)').matches) field.blur(); // the keyboard goes, the sea can be seen
  if (word in WEATHERS) {
    sea?.weather(word === 'clear' ? 'usual' : word);
    news.textContent = WEATHERS[word];
    return stir();
  }
  talk = new AbortController();
  show();
  if (sea && !quiet.matches) { // where the question went down, a swell rises
    const at = sea.toWater(x, horizon.at + 0.42 * open());
    sea.swell(0.45);
    sea.ring(at.x, at.z, 0.04 * at.z, 0.55 * at.z, -1, 0.35);
  }
  await say(word === 'help' ? HELP.split(/(?<=\s)/) : ask(question, { signal: talk.signal }), talk.signal);
}

async function say(words, signal) {
  answer.setAttribute('aria-busy', 'true');
  for await (const word of words) {
    if (signal.aborted) return;
    const mail = word.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0];
    const parts = (mail ? [Object.assign(document.createElement('a'), { href: `mailto:${mail}`, textContent: mail }), word.replace(mail, '')] : [word]);
    for (let part of parts) {
      if (typeof part === 'string') part = Object.assign(document.createElement('span'), { textContent: part });
      answer.append(part);
      aim();
      if (!sea || quiet.matches || !part.textContent.trim()) continue;
      part.className = 'flying';
      letters.rise(spots(part.firstChild), size, open(), () => part.classList.remove('flying'));
      sea.swell(0.035);
    }
  }
  answer.removeAttribute('aria-busy');
  aim();
}

form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
field.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') { e.preventDefault(); send(); }
  else if (e.key === 'Escape') sink();
  else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && asked.length && !e.shiftKey && field.value === (asked[turn] ?? '')) { // as in any terminal: what was asked before
    turn = Math.min(asked.length, Math.max(0, turn + (e.key === 'ArrowUp' ? -1 : 1)));
    e.preventDefault();
    type(asked[turn] ?? '');
  }
});
field.addEventListener('beforeinput', (e) => { // some phones know Enter only as a line break
  if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); send(); }
});
// With a real keyboard, typing anywhere goes to the prompt.
addEventListener('keydown', (e) => {
  if (e.target === field) return;
  const held = e.ctrlKey || e.metaKey, writes = e.key === 'Process' || (e.key.length === 1 && !(e.key === ' ' && e.target.closest?.('a')));
  if (held ? e.key.toLowerCase() === 'v' : writes) listen();
});

show();
place();
document.documentElement.dataset.ready = '1';
