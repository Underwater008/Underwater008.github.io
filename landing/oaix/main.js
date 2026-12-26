// The story: what OAIX says, where one is, and how the parts of the page hear of each other.
//   page/README.md says what is where.
import { works, work } from '../shared/works.js';
import { createBoard } from './page/board.js';
import { createDot } from './page/dot.js';
import { createHands } from './page/hands.js';
import { BLOCKS, LETTERS, PLANET, WALK, room } from './page/layout.js';
import { createList } from './page/list.js';
import { Spring, clamp, ease, part } from './page/motion.js';
import { Scroll } from './page/scroll.js';
import { Voice } from './page/voice.js';
import { createWindows } from './page/windows.js';
import { Words, readType } from './page/words.js';

const $ = (query) => document.querySelector(query), root = document.documentElement, debug = new URLSearchParams(location.search).has('debug'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = $('#picture'), form = $('.field'), input = $('.field input'), send = $('.field button'), said = $('.said'), open = $('.open'), beads = [...document.querySelectorAll('.stops button')];
const GREETING = ['Hi,', 'I’m', 'OAIX.'], LINE = ['Ask', 'me', 'about', 'Xiao.'], HASH = ['', '', '#planet', '#walk'];

let stage = null, later = null, wanted = null, journey = null, about = null, bound = null, near = null, walking = false, rest = 0, views = [null, null];

const words = { hello: new Words($('.voice'), { className: 'hello', leading: 1.12, spread: .1 }), line: new Words($('.voice'), { className: 'line', leading: 1.22, spread: .1 }), small: new Words($('.voice'), { className: 'small', flies: false }), note: new Words($('.voice'), { className: 'note', leading: 1.42, flies: false }) };
const story = {
  at: room(innerWidth, innerHeight), words,
  /** What the words are: 'greeting', 'thinking', 'answer' or 'place'; and the work they are about. */
  says: 'greeting', place: null,
  /** The picture (page/world.js), null without WebGL. flat: there will be none. */
  world: null, flat: false, calm: calm.matches, touch: matchMedia('(hover: none)').matches,
  greet, tell, visit, walkTo, typed: () => root.classList.toggle('full', !!input.value.trim()),
  /** Behind the list the picture can sleep. */
  rest(on) { if (stage) stage.running = !on; hands.rest(); },
};

// ---- What the words say
function say(says, place = null) {
  story.says = says; story.place = place; board.changed(); root.classList.toggle('speaking', voice.state !== 'quiet'); send.setAttribute('aria-label', voice.state === 'quiet' ? 'Send' : 'Stop');
  if (place) { open.href = place.href; open.setAttribute('aria-label', `Open ${place.title} in a new tab`); }
}
function greet() {
  voice.state = 'quiet'; journey = null; if (story.says === 'greeting') return; words.line.say(LINE); words.small.say([]); words.note.say([]); say('greeting');
  const { world } = story; if (walking) world.shine(null); else world?.idle(); world?.blocks.think(false); if (world && scroll.goal === LETTERS && world.shown !== 'letters') world.show('letters');
}
/** The words of a place, where the greeting was. */
function tell(it) { voice.state = 'quiet'; words.line.say(it.title.split(' ')); words.small.say(`${it.year}, ${it.kind}`.split(' ')); words.note.say(it.line.split(' ')); said.textContent = `${it.title}. ${it.line}`; say('place', it); story.world?.shine(it.id); }

/** A long question is only shown by its beginning. */
function shorter(text) { const all = text.split(/\s+/).map((it) => (it.length > 22 ? `${it.slice(0, 20)}…` : it)); let n = 0, room = 72; while (n < all.length && (room -= all[n].length + 1) > 0) n++; return n < all.length ? [...all.slice(0, n - 1), `${all[n - 1].replace(/[.,;:?!…]+$/, '')}…`] : all; }

const voice = story.voice = new Voice({
  line: words.line, link: (it) => ({ href: it.href, outside: true, onChoose: story.world ? () => visit(it.id) : null }),
  onThink(question, reply) {
    words.small.say(shorter(question)); words.note.say([]); say('thinking'); const { world } = story; world?.shine(null); world?.blocks.think(true);
    if (world && scroll.goal === BLOCKS) scroll.go(LETTERS); journey = reply.go && reply.works.length === 1 ? reply.works[0] : null;
  },
  onSay(reply) {
    const { world } = story, only = about = reply.works.length === 1 ? work(reply.works[0]) : null; said.textContent = reply.text; rest = 0; say('answer', scroll.goal >= PLANET || journey || story.flat ? only : null); if (!world) return; world.blocks.think(false);
    if (scroll.goal === LETTERS && !journey) { const picture = world.blocks.pictureFor(voice.question, reply.works) ?? (/\b(who|about)\b.*\bxiao\b/i.test(voice.question) ? 'xiao' : null); if (picture) world.show(picture); }
    if (journey && !world.planet) { wanted = journey; scroll.go(PLANET); } else if (journey || only && scroll.goal >= PLANET) { const id = journey ?? only.id; if (scroll.goal === WALK) walkTo(id); else { scroll.go(PLANET); world.lead(id); } } journey = null;
  },
  onWord(word) { story.world?.blocks.speak(word.el.textContent); },
  onDone() { rest = 0; say(story.says, story.place); },
});

// ---- Where one is
const scroll = story.scroll = new Scroll({
  may: (stop) => !!story.world && (stop < PLANET || !!story.world.planet),
  onGo(stop, allowed) {
    const { world } = story; if (!world) return;
    if (!allowed) { world.blocks.think(true); if (scroll.goal < LETTERS) scroll.go(LETTERS); later = stop; bring(); return; }
    later = null; if (scroll.p === LETTERS && world.shown !== 'letters') { world.show('letters'); scroll.wait = 1.1; } // first the blocks become letters again
    if ((stop === WALK) !== walking) { // what one has chosen on the planet is where the walk leads, and the other way round
      const { place } = story; walking = stop === WALK; world.idle(); if (walking) { world.figure.stroll(false); if (place) walkTo(place.id); else world.figure.stop(); } else { world.free(); hands.rest(); near = bound = null; if (place) world.lead(place.id); }
    }
    if (stop === BLOCKS || stop !== PLANET && story.says === 'place') greet(); if (stop === PLANET && story.says === 'answer' && about) { say('answer', about); world.lead(about.id); } // what one has asked about stands in front
    if (!debug) try { history.replaceState(null, '', HASH[stop] || location.pathname + location.search); } catch { /* some frames forbid it */ }
  },
});
/** To the place of a work, from wherever one is. */
function visit(id) {
  const { world } = story; list.close(); if (!world) return; if (story.says !== 'answer' || voice.state === 'quiet') tell(work(id)); if (scroll.goal === WALK) return walkTo(id);
  if (world.planet) world.lead(id); else wanted = id; scroll.go(PLANET);
}
function walkTo(id) { const { figure, planet } = story.world, to = planet.places[id]; bound = id; figure.go(planet.visit(figure.dir, to), () => { bound = null; story.world.behold(to); }); }
/** At a place its words appear, a few steps away they leave. */
function arrive() {
  const { figure, planet } = story.world; if (hands.steering) bound = null; if (bound) return; let best = null, least = 1.7;
  for (const it of works) { const place = planet.places[it.id], far = Math.min(place.stand.angleTo(figure.dir), Math.max(0, place.dir.angleTo(figure.dir) - place.size / planet.radius)) * planet.radius; if (far < least) { least = far; best = it; } }
  if (best === near) return; near = best; if (!best) { if (story.says === 'place') greet(); } else if (voice.state === 'quiet' && story.place !== best) tell(best);
}

const list = story.list = createList(story), windows = story.windows = createWindows(story), board = createBoard(story), hands = createHands(story, canvas), dot = createDot(story);
form.addEventListener('submit', (e) => {
  e.preventDefault(); if (voice.state !== 'quiet') return voice.stop(); const question = input.value.trim(); if (!question) return input.focus();
  input.value = ''; story.typed(); if (story.touch) document.activeElement.blur(); voice.ask(question.slice(0, 240)); // without its keyboard a phone has room for the answer
});
input.addEventListener('input', () => { story.typed(); story.world?.blocks.type(); });
$('.talk').addEventListener('click', () => input.focus()); for (const el of [$('.walk'), $('.small.view')]) el.addEventListener('click', () => scroll.go(WALK)); for (const el of [$('.map'), $('.return')]) el.addEventListener('click', () => scroll.go(PLANET));
beads.forEach((it, i) => it.addEventListener('click', () => scroll.go(i)));
let bead = -1; function count() { const i = Math.round(scroll.hand ? scroll.p : scroll.goal); if (i === bead) return; beads[bead]?.removeAttribute('aria-current'); beads[i].setAttribute('aria-current', 'step'); bead = i; }

// ---- The clock
const veil = $('.veil'); let page = 0;
/** With reduced motion nothing flies: the page is turned behind paper. */
function turnPage(dt) { const turning = scroll.p !== scroll.goal && !scroll.hand; if (!turning && !page) return; page = clamp(page + (turning ? dt : -dt) * 4); if (page === 1) { scroll.set(scroll.goal); story.world?.leap(scroll.p); board.resized(); } veil.style.opacity = ease(page).toFixed(3); }
const aside = new Spring(0, 1.1, .85), down = new Spring(0, 1.1, .85), lifted = new Spring(0, 1.4, .9), smaller = new Spring(1, 1.4, .9);
/** Longer words need more room: the picture moves out of their way. */
function makeRoom(dt) {
  const { world, at, says } = story, { p } = scroll, long = says !== 'greeting', planet = ease(part(p, LETTERS, PLANET)), letters = (1 - planet) * ease(clamp(p));
  // the letters fill what is free between the name and the words below them: they go up, then they get smaller
  const { crown, foot } = world.reach, high = at.head + (at.row && !at.tall ? 26 : 50), low = board.top - 12, much = (foot - crown) / (low - high);
  smaller.to = Math.max(1, much); lifted.to = much > 1 ? (high + low - crown - foot) / 2 : Math.min(0, low - foot); for (const it of [lifted, smaller]) if (p > .5) it.step(dt); else it.set(it.to);
  // the planet goes aside, on an upright window down; the walk makes room for the paper
  aside.to = long ? 1 : 0; down.to = !long ? 0 : !at.tall ? .03 : says === 'place' && at.phone && at.H > 700 ? .012 : .06; for (const it of [aside, down]) if (p > PLANET - .5) it.step(dt); else it.set(it.to);
  world.shift({
    x: at.tall ? 0 : planet * ((.072 + aside.at * .07) * at.W + at.aside), y: planet * (down.at * at.H - at.up) + letters * lifted.at, smaller: 1 + letters * (smaller.at - 1),
    walk: at.tall ? [0, board.covered * at.H * (at.phone ? .07 : .12)] : [board.covered * at.walk.width * .4, 0],
  });
}
function tick(dt) {
  const { world, says } = story, { p } = scroll; scroll.tick(dt); if (story.calm) turnPage(dt); voice.tick(dt);
  if (world) {
    world.tick(dt, scroll); if (walking && p > WALK - .02) { hands.steer(); arrive(); world.under(); }
    makeRoom(dt);
    if (says === 'answer' && voice.state === 'quiet' && (rest += dt) > 2.6 && scroll.goal === LETTERS && world.shown !== 'letters') world.show('letters');
  }
  board.lay(dt); dot(dt); views = windows.tick(dt); count();
}

// ---- The window
const probe = $('.safe'), eyes = window.visualViewport;
function resize() {
  const safe = getComputedStyle(probe), hidden = eyes && document.activeElement === input ? Math.max(0, innerHeight - eyes.height - eyes.offsetTop) : 0, W = innerWidth, H = innerHeight;
  const at = story.at = room(W, H, { top: parseFloat(safe.paddingTop), bottom: hidden > 80 ? hidden : parseFloat(safe.paddingBottom), side: Math.max(parseFloat(safe.paddingLeft), parseFloat(safe.paddingRight)) });
  root.style.setProperty('--margin', `${at.M}px`); root.style.setProperty('--head', `${at.head}px`); root.style.setProperty('--voice', `${at.voice}px`); if (hidden > 80) { scrollTo(0, 0); board.changed(); } else board.resized();
}
eyes?.addEventListener('resize', resize); calm.addEventListener('change', () => { story.calm = scroll.calm = voice.calm = calm.matches; story.world?.still(calm.matches); });

async function start() {
  scroll.calm = voice.calm = calm.matches; const font = document.fonts.load('400 40px Gabarito').catch(() => null), inTime = await Promise.race([font, new Promise((done) => setTimeout(done, 1500))]);
  const set = () => { readType(); for (const it of Object.values(words)) it.measure(); board.changed(); board.lay(0); };
  words.hello.say(GREETING); words.line.say(LINE); resize(); set(); if (!inTime) font.then(set); count(); if (location.hash === '#works') list.open(); // the words stand before anything else is loaded
  try {
    const [{ createStage }, { createWorld }, { drawIcons }, { createPace }] = await Promise.all([import('./stage.js'), import('./page/world.js'), import('./page/icons.js'), import('../shared/pace.js')]);
    let last = 0; const pace = createPace({ onChange(detail) { stage.detail = detail; stage.fit(); } });
    stage = createStage(canvas, {
      update: tick, resize(w, h) { resize(); story.world?.resize(w, h); board.lay(0); views = windows.tick(0); },
      draw() { if (!story.world) return; const now = performance.now(); if (last && !debug) pace.frame((now - last) / 1000); last = now; story.world.draw(...views); },
    });
    story.world = createWorld(stage.renderer, story.calm); story.world.resize(innerWidth, innerHeight); story.world.show('loose'); await story.world.ready(); stage.fit(); drawIcons(stage.renderer, { talk: $('.talk canvas'), walk: $('.walk canvas') }, story.at.planet.ways - 12); stage.start(); stage.running = !list.shown; if (debug) handles();
  } catch (error) { console.error(error); return flat(); }
  let lost = 0; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stage.running = false; lost = setTimeout(flat, 4000); }); canvas.addEventListener('webglcontextrestored', () => { clearTimeout(lost); location.reload(); });
  bring();
}
/** The planet comes while one plays with the blocks. When it does not arrive, whoever asks for it sees the list of works, and the next one who asks starts another attempt. */
let coming = false;
async function bring() {
  if (coming || !story.world || story.world.planet) return; coming = true;
  try { await story.world.load(); } catch (error) { console.error(error); story.world?.blocks.think(false); if (later !== null || wanted) list.open(); later = wanted = null; coming = false; return; }
  story.world.blocks.think(false); if (debug) window.debug.ready = true; if (wanted) story.world.lead(wanted); wanted = null; const to = later ?? HASH.indexOf(location.hash || '-'); later = null; if (to > 0) scroll.go(to);
}
addEventListener('hashchange', () => { const to = HASH.indexOf(location.hash || '-'); if (location.hash === '#works') list.open(); else if (to > 0) scroll.go(to); });
/** No WebGL: the words, the chat and the list, on plain paper. */
function flat() {
  list.close(); if (stage) stage.running = false; story.world = null; story.flat = true; root.classList.add('flat'); scroll.set(BLOCKS); greet(); resize(); list.open(); addEventListener('resize', resize); if (debug) return handles();
  let last = 0; const loop = (now) => { requestAnimationFrame(loop); if (!document.hidden) tick(Math.min(.05, (now - last) / 1000 || 0)); last = now; }; requestAnimationFrame(loop);
}
function handles() {
  window.debug = Object.assign(window.debug ?? { ready: true, step: async (seconds) => { for (let n = Math.max(1, Math.round(seconds * 60)); n > 0; n--) tick(1 / 60); } }, { story, scroll, voice, visit, tell, greet, go: (stop) => scroll.go(stop), ask: (question) => voice.ask(question), at(p) { scroll.set(p); } });
}
start();
