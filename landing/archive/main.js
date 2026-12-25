import { createArchive } from './archive.js';
import { createStage } from './stage.js';
import { worlds } from './paintings.js';
import { ask } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';

const $ = (id) => document.getElementById(id);
const room = $('room'), type = $('type'), form = $('ask'), field = $('field'), answer = $('answer');
const name = type.querySelector('h1'), trade = type.querySelector('.trade');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const stage = createStage(room);
const archive = createArchive(worlds, { still });
const pace = createPace({ lowest: 0.5, onChange: fit });

// ---- measures

const place = { u: 0, v: 0, w: 0, h: 0 }; // the type on the canvas, 0 to 1

let lively = 0; // until when something moves that somebody caused
function fit() {
  const w = innerWidth, h = innerHeight;
  const detail = stage?.slow ? (performance.now() < lively ? 0.5 : 1) : pace.detail;
  const sharp = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (w * h))) * detail;
  room.width = Math.max(1, Math.round(w * sharp));
  room.height = Math.max(1, Math.round(h * sharp));
}

const width = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; };

function measure() {
  const w = innerWidth, h = innerHeight, box = type.getBoundingClientRect();
  archive.resize(w, h);
  const speaking = answer.childElementCount > 0;
  const right = Math.max(width(name), width(trade), speaking ? box.right : 0);
  archive.keepFree(box.left - 26, box.top - 26, right + 34, (speaking ? box : form.getBoundingClientRect()).bottom + 26);
  const space = Math.max(8, Math.min(16, w * 0.0105));
  archive.buildWall({ margin: box.left, space, gap: { left: box.left - 1, top: box.top - 10, right: Math.max(right, box.right) + 2, bottom: h } });
  place.u = (box.left + box.right) / 2 / w; place.v = 1 - (box.top + box.bottom) / 2 / h;
  place.w = box.width / 2 / w; place.h = box.height / 2 / h;
}

function resized() { fit(); measure(); }
addEventListener('resize', resized);
document.fonts?.ready.then(measure);
visualViewport?.addEventListener('resize', () => {
  const hidden = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
  document.documentElement.style.setProperty('--keyboard', `${hidden > 60 ? hidden : 0}px`);
  measure();
});

// ---- the chat

let question = null, resting = 0, answered = false;

function clear() {
  question?.abort();
  question = null;
  answered = false;
  answer.replaceChildren();
  answer.removeAttribute('aria-busy');
}

function disperse() {
  clearTimeout(resting);
  if (!archive.gathered) return;
  archive.gather(false);
  leap();
}

async function send() {
  const words = field.value.trim();
  if (!words) return;
  clear();
  clearTimeout(resting);
  const mine = question = new AbortController();
  if (matchMedia('(pointer: coarse)').matches) field.blur(); // the keyboard would cover the answer
  if (archive.inside) goBack();
  archive.listen(false);
  archive.gather(true);
  leap();
  answer.setAttribute('aria-busy', 'true');
  for await (const word of ask(words, { signal: mine.signal })) {
    if (mine.signal.aborted) return;
    const span = document.createElement('span');
    span.textContent = word;
    answer.append(span);
  }
  if (mine.signal.aborted) return;
  answer.removeAttribute('aria-busy');
  answered = true;
  measure();
  resting = setTimeout(disperse, 16000);
}

form.addEventListener('submit', (e) => { e.preventDefault(); send(); });

let quiet = 0;
field.addEventListener('input', () => {
  if (answered || question) { clear(); measure(); }
  disperse(); // for the next question the windows come off the wall again
  archive.listen(field.value !== '');
  archive.stir();
  clearTimeout(quiet);
  quiet = setTimeout(() => archive.listen(false), 6000);
});
field.addEventListener('focus', () => { if (answered) field.select(); });
field.addEventListener('blur', () => archive.listen(false));

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (archive.inside) return goBack();
    field.value = '';
    clear();
    measure();
    archive.listen(false);
    disperse();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (e.key === 'Enter' && e.target === field) { e.preventDefault(); return send(); } // a sandboxed frame may not submit forms
  if (document.activeElement !== field) {
    if (e.key === 'ArrowDown' || e.key === 'PageDown') return drift(() => archive.turn(1));
    if (e.key === 'ArrowUp' || e.key === 'PageUp') return drift(() => archive.turn(-1));
    if (e.key.length !== 1 || (e.key === ' ' && document.activeElement?.matches('a'))) return;
    field.focus();
  }
  if (e.key.length === 1 && answered) field.select(); // a new question takes the place of the old one
});

// ---- pointer, finger, wheel

const hand = { u: 0, v: 0, over: false, down: false, x: 0, y: 0, moved: 0, last: 0 };
const track = (e) => { hand.u = e.clientX / innerWidth * 2 - 1; hand.v = 1 - e.clientY / innerHeight * 2; archive.point(hand.u, hand.v); };

let next = null; // the window that was clicked; on the way out of a world it has to wait a moment

function goIn(w) {
  next = null;
  archive.enter(w);
  document.body.classList.add('between');
  leap();
}
function goBack() {
  archive.comeBack();
  document.body.classList.add('between');
  leap();
}

addEventListener('pointermove', (e) => {
  track(e);
  hand.over = e.target === room;
  if (!hand.down) return;
  hand.moved = Math.max(hand.moved, Math.hypot(e.clientX - hand.x, e.clientY - hand.y));
  if (e.pointerType !== 'mouse' && hand.moved > 10) {
    drift(() => archive.push((hand.last - e.clientY) * 0.06));
  }
  hand.last = e.clientY;
});
room.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  track(e);
  Object.assign(hand, { over: true, down: true, x: e.clientX, y: e.clientY, last: e.clientY, moved: 0 });
  if (document.activeElement === field && e.pointerType !== 'mouse') field.blur();
});
addEventListener('pointerup', (e) => {
  if (hand.down && hand.moved < 10) {
    if (archive.inside) goBack();
    else {
      next = archive.at(hand.u, hand.v);
      if (!next && archive.gathered) disperse();
    }
  }
  hand.down = false;
  if (e.pointerType !== 'mouse') { hand.over = false; archive.leave(); }
});
addEventListener('pointercancel', () => { hand.down = hand.over = false; archive.leave(); });
document.documentElement.addEventListener('pointerleave', () => { hand.over = false; archive.leave(); });

addEventListener('wheel', (e) => {
  if (e.ctrlKey) return;
  const far = e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? innerHeight : 1);
  drift(() => archive.push(Math.max(-12, Math.min(12, far * 0.028))));
}, { passive: true });

/** Scrolling first of all leads out: of a world, of the wall. Then on through the archive. */
function drift(go) {
  if (archive.inside) { if (archive.flight > 0.9) goBack(); return; }
  if (archive.flight > 0.35) return;
  if (archive.gathered) return disperse();
  go();
  if (still) leap();
}

/** Who wants no motion gets a short fade instead of a flight. */
function leap() {
  if (!still) return;
  document.body.classList.add('leap');
  setTimeout(() => { archive.jump(); setTimeout(() => document.body.classList.remove('leap'), 60); }, 300);
}

// ---- time

let before = 0, usual = 1 / 60, pointing = null, running = 0, coarse = false;

/** Without a graphics card pictures come slowly: rough ones while something moves, sharp ones at rest. */
function sharpen(now) {
  if (coarse !== (now < lively)) { coarse = !coarse; fit(); }
}
for (const type of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown', 'submit']) {
  addEventListener(type, () => { lively = performance.now() + 3500; }, { passive: true, capture: true });
}

function frame(now) {
  running = requestAnimationFrame(frame);
  const real = (now - before) / 1000;
  before = now;
  if (real > 0 && real < 5) { usual += (real - usual) * 0.2; pace.frame(real); }
  // One slow picture must not make everything jump; a slow machine still arrives in time.
  let dt = Math.min(real, usual * 1.6, 0.4);
  for (; dt > 0.034; dt -= 0.034) archive.step(0.034);
  archive.step(Math.max(0, dt));

  if (next && !archive.busy) goIn(next);
  if (stage?.slow) sharpen(now);
  const pictures = archive.picture(), f = archive.flight, { chosen } = archive;
  const over = hand.over && !archive.busy ? archive.at(hand.u, hand.v) : null;
  archive.hover(over);
  const points = over || (archive.busy && hand.over) ? 'pointer' : '';
  if (points !== pointing) room.style.cursor = pointing = points;

  if (chosen) for (const w of pictures) w.hush = w === chosen ? f : 0;
  if (document.body.classList.contains('between') && (f > 0.93 || f < 0.12)) {
    const inside = f > 0.5;
    if (inside === archive.inside) {
      type.classList.toggle('within', inside);
      type.classList.toggle('light', inside && worlds[chosen.world].ink === 'white');
      document.body.classList.remove('between');
    }
  }
  stage?.draw(pictures, now, place);
}

function run() {
  cancelAnimationFrame(running);
  before = performance.now();
  if (!document.hidden) running = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', run);

resized();
archive.jump();
if (stage) run();
