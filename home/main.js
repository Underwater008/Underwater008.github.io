// Puts the page together: scroll drives the story, the story drives the world, and
// Woulder does the talking. Without WebGL the page is a picture book you can still talk to.

import { archive, lines, works } from './content.js';
import { CHAT_URL } from './config.js';
import { BEAT, clamp, createLayout, createStage, fitMemory, resolve, smooth } from './story.js';
import { createDialogue } from './ui/dialogue.js';
import { createPace } from './ui/pace.js';
import { createScroll } from './ui/scroll.js';
import { createSound } from './ui/sound.js';
import { comment } from './ui/brain.js';

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (selector) => document.querySelector(selector);

let film = null; // what the dialogue box can steer, while there is a film
const dialogue = createDialogue({
  url: CHAT_URL,
  reduced,
  onNext: () => film?.next(),
  onShow: (id) => goTo(id),
  onChat: (open) => film?.chat(open),
  onLetter: (letter) => film?.letter(letter),
});
function goTo(id) {
  dialogue.closeChat();
  const section = document.getElementById(id);
  if (film) film.travel(Number(section.dataset.beat));
  else section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  land(section);
}
/** The keyboard goes where the page goes, so that the next Tab starts from there. */
function land(section) {
  const heading = section.querySelector('h1, h2');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

if (root.classList.contains('live')) play().catch((why) => { console.warn('No film today:', why); picturebook(); });
else {
  picturebook();
  offerFilm();
}
function offerFilm() {
  const draws = (o) => document.createElement('canvas').getContext('webgl2', o);
  if (!draws()) return;
  const slow = !draws({ failIfMajorPerformanceCaveat: true }); // no graphics chip behind it
  const offer = document.createElement('p');
  offer.className = 'offer';
  offer.innerHTML = `This is the picture-book version${slow ? ', because this browser has no graphics acceleration' : ''}. <a href="?film">Play the film${slow ? ' anyway' : ''}</a>`;
  document.body.prepend(offer);
}

function picturebook() {
  dialogue.closeChat();
  film = null;
  root.className = '';
  for (const element of document.querySelectorAll('.corner, .hint, .stack, video')) element.remove();
  dialogue.element.classList.add('aside');
  const meet = () => { // not on the first picture: Woulder is in it
    if (scrollY < innerHeight * 0.4) return;
    removeEventListener('scroll', meet);
    dialogue.show(true);
    dialogue.say('book', lines.book, { more: false });
  };
  dialogue.show(false);
  addEventListener('scroll', meet, { passive: true });
  meet();
  let last = performance.now();
  requestAnimationFrame(function tick(now) { requestAnimationFrame(tick); dialogue.update(Math.min(0.05, (now - last) / 1000)); last = now; });
}

// Names in the credits ask Woulder, the same one as often as you like.
let taps = 0;
const notes = new Map(archive.flatMap((g) => g.items.map((item) => [item.title, item])));
for (const dt of document.querySelectorAll('[data-ask]')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(...dt.childNodes);
  button.addEventListener('click', () => {
    const about = notes.get(dt.dataset.ask);
    if (!about) return goTo(dt.dataset.ask);
    dialogue.closeChat();
    film?.hush(14);
    dialogue.say(`credits ${++taps}`, comment(about), { more: false });
  });
  dt.replaceChildren(button);
}

async function play() {
  const canvas = $('#world');
  const stage = createStage();
  const scroll = createScroll({ reduced, credits: BEAT.credits });
  const sound = createSound();
  let layout, world, blocks; // `blocks`: the physics, once the gate is near
  let age = 0; // seconds since the film began

  // A graphics driver can give up, most likely while everything is being built. Start over once;
  // if it happens again, open the picture book. (A storage would do, too, but can be switched off.)
  // The book opens where the film was, in the credits at the same name, and the keyboard stays where it is.
  let over = false;
  function end() {
    over = true;
    sound.toggle(false);
    const beat = Math.min(BEAT.credits, Math.round(scroll.p)), hands = document.activeElement;
    const here = beat < BEAT.credits ? $(`[data-beat="${beat}"]`) : [...document.querySelectorAll('#about :is(h2, dt)')].find((x) => x.getBoundingClientRect().top >= 0);
    picturebook();
    here?.scrollIntoView();
    if (dialogue.element.contains(hands)) (hands.offsetParent ? hands : dialogue.element).focus({ preventScroll: true });
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (history.state?.lost) return end();
    history.replaceState({ lost: true }, '');
    location.reload();
  }, { once: true });

  // ------------------------------------------------------------------ what Woulder says
  const beatLines = {
    [BEAT.hello]: lines.hello,
    [BEAT.gate]: lines.gate,
    [BEAT.credits]: lines.credits,
  };
  works.forEach((w, i) => (beatLines[BEAT.works + i] = w.line));

  const byTouch = matchMedia('(pointer: coarse)').matches;
  let chatting = false, chatSince = 0, chatAt = 0, handsThen = 0;
  let hushed = 0; // seconds a one-off remark stays before the beat's own line returns
  let spokeAt = null; // the beat of the last line
  film = {
    next() {
      if (scroll.asked) return;
      const beat = Math.floor(scroll.p + 0.4) + 1;
      scroll.travel(beat);
      if (beat === BEAT.credits) land($('#about')); // there is no ▼ from here on
    },
    travel: (beat) => scroll.travel(beat),
    chat(open) {
      chatting = open;
      if (scroll.p < BEAT.credits - 0.5) sound.sweep(open);
      if (!open) return;
      if (!scroll.asked) scroll.rest(); // on the way to the next block: keep going
      chatSince = age;
      chatAt = scroll.at;
      handsThen = scroll.gestures;
    },
    letter: (letter) => sound.letter(letter),
    hush: (seconds) => { hushed = seconds; },
  };

  /** Scrolling on closes the chat. */
  function mindChat() {
    if (!chatting) return;
    if (scroll.travelling) chatAt = scroll.at; // the page is only settling
    if (Math.abs(scroll.at - chatAt) < 0.3) return;
    // Some phones push the page up to make room for the keyboard. That is not the visitor leaving.
    if (byTouch && scroll.gestures === handsThen && age - chatSince < 2) scroll.put(chatAt);
    else dialogue.closeChat();
  }

  function speakFor(p) {
    const farewell = p > layout.end - 0.7;
    const beat = farewell ? 'end' : Math.min(BEAT.credits, Math.round(p));
    const text = farewell ? lines.end : beatLines[beat];
    if (beat !== spokeAt) { spokeAt = beat; hushed = 0; } // remarks stay where they were made
    // Between the gate and the credits the box steps aside, out of the way of the reading.
    const aside = p > BEAT.credits - 0.5, there = p > 1.62 && Math.abs(p - BEAT.credits + 0.5) > 0.06;
    dialogue.show(there);
    dialogue.element.classList.toggle('aside', aside);
    dialogue.element.classList.toggle('farewell', farewell);
    if (!there || !text || hushed > 0 || (beat < BEAT.credits && Math.abs(p - beat) > 0.4)) return;
    dialogue.say(beat, text, { id: works[beat - BEAT.works]?.id ?? null, more: beat < BEAT.credits });
  }
  const remark = (text, seconds = 6) => { hushed = seconds; dialogue.say(`remark ${Math.random()}`, text, { more: false }); };

  // ------------------------------------------------------------------- corner and hints
  const corner = document.createElement('nav');
  corner.className = 'corner';
  corner.setAttribute('aria-label', 'Shortcuts');
  corner.innerHTML = `<a href="#about">All works</a>
    <button type="button" aria-pressed="false" aria-label="Sound"><svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="wave" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/><path class="mute" d="m16 9.5 5 5m0-5-5 5"/></svg></button>`;
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.innerHTML = 'Scroll<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>';
  const stack = document.createElement('button'); // for keyboards it also knocks the gate down
  stack.type = 'button';
  stack.className = 'stack hidden';
  $('#story').before(corner, stack);
  document.body.append(hint);
  const soundButton = corner.querySelector('button');
  soundButton.addEventListener('click', () => { sound.toggle(); soundButton.setAttribute('aria-pressed', sound.on); });
  stack.addEventListener('click', () => {
    if (blocks.loose) return blocks.goHome(stage);
    const { x, y } = stage.blocks[2].pos.clone().project(world.camera);
    blocks.flick(stage, x, y);
  });
  let labelled = ''; // not read from the page: a browser may have translated it
  function offerStack(p) {
    const label = blocks?.loose ? 'Stack them again' : 'Knock it down';
    if (labelled !== label) stack.textContent = labelled = label;
    stack.classList.toggle('hidden', !blocks || p < 9.7 || p > 10.7);
    stack.classList.toggle('quiet', !blocks?.loose || chatting);
  }

  // Links within the page travel through the story instead of jumping.
  addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href^="#"]');
    const target = link && $(link.getAttribute('href'));
    if (!film || !target?.dataset.beat) return;
    e.preventDefault();
    dialogue.closeChat();
    scroll.travel(Number(target.dataset.beat) + (target.id === 'about' ? 0.12 : 0));
    land(target);
  });
  // Tabbing to a link brings its beat with it.
  const beatOf = (element) => Number(element.closest('.beat').dataset.beat);
  $('#story').addEventListener('focusin', (e) => {
    if (!film || !e.target.matches(':is(a, button):focus-visible')) return;
    const beat = beatOf(e.target);
    if (beat < BEAT.credits && Math.abs(scroll.at - beat) > 0.3) scroll.travel(beat);
  });
  // The corner is the last stop before the story. From there Tab goes to what is on screen, not back to the first block.
  addEventListener('keydown', (e) => {
    if (!film || e.key !== 'Tab' || e.shiftKey || document.activeElement !== (stack.matches('.hidden') ? soundButton : stack)) return;
    const here = Math.min(BEAT.credits, Math.round(scroll.at));
    const near = [...$('#story').querySelectorAll('a, button')].find((x) => beatOf(x) >= here && (beatOf(x) < BEAT.credits || x.getBoundingClientRect().top > 0));
    if (!near) return;
    e.preventDefault();
    near.focus();
  });

  // --------------------------------------------------------------------------- captions
  const captions = [...document.querySelectorAll('.beat')].map((section) => ({ beat: Number(section.dataset.beat), element: section.querySelector('.caption, .roll'), on: -1 }));
  const shown = (beat, p) => {
    if (beat === BEAT.title) return (1 - smooth(0.12, 0.5, p)) * (1 - smooth(0.05, 0.6, stage.intro));
    if (beat === BEAT.crossing) return smooth(0.62, 0.86, p) * (1 - smooth(1.16, 1.4, p));
    if (beat === BEAT.hello) return 0;
    if (beat === BEAT.gate) return smooth(9.78, 9.98, p) * (1 - smooth(10.2, 10.5, p));
    if (beat === BEAT.credits) return smooth(10.52, 10.8, p); // not before the gate has left the picture
    return stage.active === beat - BEAT.works ? stage.presence : 0;
  };
  /** `written`: the world has turned into writing, so nothing else is. */
  function caption(p, written) {
    for (const c of captions) {
      const on = written ? 0 : Math.round(shown(c.beat, p) * 100) / 100;
      if (on === c.on) continue;
      c.on = on;
      c.element.style.setProperty('--on', on);
      c.element.classList.toggle('off', on < 0.5);
    }
    const day = p > BEAT.credits - 0.5; // dark lettering from here on
    if (day !== root.classList.contains('day')) {
      root.classList.toggle('day', day);
      $('meta[name=theme-color]').content = day ? '#b4c9d4' : '#04080e';
    }
    hint.classList.toggle('on', p < 0.12 && stage.intro < 0.05);
    corner.classList.toggle('quiet', written);
    corner.style.opacity = written ? 0 : 1 - smooth(0.05, 0.6, stage.intro);
    corner.classList.toggle('rolling', p > BEAT.credits - 0.4);
  }

  // ------------------------------------------------------------------------------ world
  const [{ createWorld }, { modules }] = await Promise.all([import('./world/world.js'), import('./world/index.js')]);
  world = createWorld({ canvas, modules });
  const woulder = world.parts.woulder?.hit;
  const toWoulder = (ray) => (woulder && ray.intersectObject(woulder, true)[0]?.distance) ?? Infinity;

  const asked = new URLSearchParams(location.search);
  const pinned = Number(asked.get('scale')) || 0; // ?scale=1 for screenshots
  const pace = createPace({ onChange: () => resize() });
  let width = 0, height = 0;
  let stale = true; // a canvas is empty after a change of size, so the next picture must not be skipped
  let boxHeight = 0, lifted = 0, reading = -1, head = 0; // see liftPicture
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (over || !w || !h) return;
    if (!byTouch && !pinned && !asked.has('film') && innerWidth < 560 && innerHeight < 400) { // zoomed in to read: the same rule as in index.html
      scroll.measure();
      end();
      return offerFilm();
    }
    if (w !== width || h !== height) {
      width = w;
      height = h;
      const back = clamp((390 / window.innerHeight) * Math.max(1, 760 / window.innerWidth), 1, 1.5); // a small phone on its side
      layout = stage.layout = createLayout(w / h, back);
      world.env.setSunHeading(layout.sunHeading);
      blocks?.goHome(stage);
      reading = -1;
    }
    world.resize(width, height, pinned || pace.detail);
    stale = true;
    measure();
  }
  function measure() {
    if (over) return;
    scroll.measure();
    layout.end = scroll.end;
  }
  resize();
  addEventListener('resize', resize);
  new ResizeObserver(measure).observe($('#story')); // the typeface arrives late and changes the length of the credits

  // On paper the film is the picture book.
  let paper = null;
  addEventListener('beforeprint', () => {
    if (over || paper) return;
    paper = { at: scroll.at, dress: root.className };
    root.className = '';
  });
  addEventListener('afterprint', () => {
    if (!paper) return;
    root.className = paper.dress;
    measure();
    scroll.put(paper.at);
    paper = null;
  });

  // The shots leave room for the dialogue box on a normal window. On a short one the box takes a
  // bigger share, and on a phone the browser's own bar covers the foot of the picture. So slide
  // the whole picture up by the difference, and on a wide one a little more for a fourth line.
  let foot = 18; // what stays free below the box
  new ResizeObserver(() => {
    if (chatting) return;
    boxHeight = dialogue.element.offsetHeight;
    foot = Math.max(18, parseFloat(getComputedStyle(dialogue.element).bottom));
  }).observe(dialogue.element);
  const covered = () => clamp(height - window.innerHeight, 0, height / 5); // by the browser's bar
  const nearer = (from, to, dt, speed) => (reduced ? to : to + (from - to) * Math.exp(-dt * speed));

  // Without the box, the first and the last picture show everything at once. Above a browser's bar
  // a wider lens and half a lift fit all of it into what is left.
  let bar = covered();
  function seeOverBar(p, dt) {
    const ends = Math.max(1 - smooth(1, 1.6, p), smooth(layout.end - 1.2, layout.end - 0.1, p));
    bar = nearer(bar, ends * covered(), dt, 4);
    stage.cam.fov = Math.atan(Math.tan((stage.cam.fov * Math.PI) / 360) * (height / (height - bar))) * (360 / Math.PI);
  }

  function liftPicture(p, dt) {
    const tall = layout.name === 'tall';
    const taken = (boxHeight + foot + covered()) / height;
    const fourth = tall ? 0 : Math.max(0, boxHeight - 170) * 0.9;
    const forBox = p > 1.3 && p < BEAT.credits - 0.5 ? clamp(taken - (tall ? 0.27 : 0.235), 0, 0.26) * height * 0.85 + fourth : 0;
    const wanted = Math.max(forBox, bar / 2);
    const next = Math.abs(wanted - lifted) < 0.5 ? wanted : nearer(lifted, wanted, dt, 2.5);
    if (next !== lifted || world.camera.view?.fullHeight !== height) {
      lifted = next;
      world.camera.setViewOffset(width, height, 0, lifted, width, height);
    }
    // The picture in the smoke stays in view, and on a phone below the text.
    if (reading !== stage.memory.index) {
      reading = stage.memory.index;
      const text = captions.find((c) => c.beat === BEAT.works + reading).element;
      head = tall ? text.getBoundingClientRect().bottom / height + 0.012 : 0.025;
    }
    fitMemory(layout, lifted / height, head);
  }

  // ---------------------------------------------------------------------------- pointer
  const pointer = { x: 0, y: 0, sway: { x: 0, y: 0 }, down: null };
  const spot = (e) => ({ x: (e.clientX / width) * 2 - 1, y: 1 - (e.clientY / height) * 2 });
  const mine = () => blocks && !chatting && scroll.p > 9.7 && scroll.p < 10.7;
  addEventListener('pointermove', (e) => {
    if (pointer.down?.held && e.pointerId !== pointer.down.id) return; // one hand is enough
    Object.assign(pointer, spot(e));
    if (pointer.down?.held) blocks.drag(pointer.x, pointer.y);
    else if (e.pointerType === 'mouse' && e.target === canvas) canvas.style.cursor = mine() && blocks.under(stage, pointer.x, pointer.y) ? 'grab' : '';
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    if (pointer.down?.held || e.button) return;
    Object.assign(pointer, spot(e));
    pointer.down = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), held: mine() && blocks.grab(stage, pointer.x, pointer.y) };
    if (pointer.down.held) { canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }
  });
  // A finger on a block moves the block, not the page. Two fingers zoom.
  canvas.addEventListener('touchstart', (e) => {
    const { x, y } = spot(e.changedTouches[0]);
    if (e.touches.length === 1 && mine() && blocks.under(stage, x, y)) e.preventDefault();
  }, { passive: false });
  const letGo = (e) => {
    const { down } = pointer;
    if (e.pointerId !== down?.id) return;
    pointer.down = null;
    const tap = e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.at < 350;
    if (down.held) {
      blocks.release();
      canvas.style.cursor = 'grab';
      if (tap) blocks.flick(stage, pointer.x, pointer.y);
    } else if (tap) touch(pointer.x, pointer.y);
  };
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);

  let pokes = 0, hands = 0, hats = 0;
  function poke() {
    stage.poke = 1;
    sound.thump(0.35);
    if (scroll.p > 1.6) remark(lines.poke[pokes++ % lines.poke.length], 3.5);
  }
  /** Tap the beach: Woulder giggles, sand keeps a handprint. */
  function touch(x, y) {
    if (chatting) return dialogue.closeChat();
    const ray = world.sight(x, y);
    if (toWoulder(ray) < Infinity) return poke();
    const { origin, direction } = ray.ray;
    if (direction.y > -0.02) return;
    const far = -origin.y / direction.y;
    const px = origin.x + direction.x * far, pz = origin.z + direction.z * far;
    if (pz < -3.4 || far > 60 || Math.hypot(px, pz) < 1) return;
    world.parts.flowers?.addHand?.(px, pz, performance.now() | 0);
    sound.thump(0.2);
    if (hands++ === 0 && scroll.p > 1.8 && scroll.p < 9.5) remark(lines.hands, 6);
  }

  // ------------------------------------------------------------------------------- loop
  const sways = !reduced && matchMedia('(hover: hover)').matches; // the camera leans with the mouse
  const seen = { tick: 0, p: 0, text: 0, x: 0, y: 0 }; // when, where and from where the last picture was taken
  let intro = 0, last = 0, began = 0, loading = null;

  function frame(now) {
    if (over) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    if (now - last < 9.5 && !stale) return; // sixty pictures a second are plenty, whatever the screen can do
    const real = (now - last) / 1000, dt = Math.min(0.05, real);
    last = now;
    age += dt;

    if (pointer.down?.held) scroll.rest();
    const p = scroll.update(dt);
    if (blocks?.loose && (p < 9.6 || p > 11.4)) blocks.goHome(stage); // while they still are where the visitor left them
    resolve(stage, layout, p, reduced ? 8 : age); // with less motion, wind and water hold their breath
    stage.dt = dt;
    seeOverBar(p, dt);

    // Opening: the camera slides in from the side until the stars line up. It takes as long on a slow machine.
    intro = Math.max(0, intro - Math.min(2, real) / 6.5);
    stage.intro = intro * intro * (3 - 2 * intro) * (1 - smooth(0, 0.4, p));
    stage.cam.pos.x -= 15 * stage.intro;
    stage.cam.pos.y += 5 * stage.intro;

    // The blocks are the visitor's while they stay at the gate.
    if (!blocks && !loading && p > 8.2) loading = import('./world/play.js').then(({ createPlay }) => {
      blocks = createPlay({
        camera: world.camera,
        toWoulder,
        onKnock: (force) => sound.thump(force),
        onCrash: () => { remark(lines.toppled, 5); stage.cheer = 1; },
        onBump: () => { stage.poke = 1; },
        onHat: () => { stage.poke = 1; remark(lines.hat[hats++ % lines.hat.length], 5); },
      });
    }).catch(() => setTimeout(() => { loading = null; }, 4000)); // a bad line: ask again in a while
    stage.play = 0;
    if (blocks?.active) blocks.update(stage, dt);
    offerStack(p);

    // Live inputs
    dialogue.update(dt, scroll.travelling);
    hushed -= dt;
    speakFor(p);
    mindChat();
    const ease = 1 - Math.exp(-dt * 5);
    const written = chatting && p < BEAT.credits - 0.5; // the credits stay what they are
    stage.text = reduced ? Number(written) : clamp(written, stage.text - dt / 1.5, stage.text + dt / 1.5);
    stage.talk += (dialogue.mouth - stage.talk) * (1 - Math.exp(-dt * 22));
    stage.think += ((dialogue.thinking ? 1 : 0) - stage.think) * ease;
    stage.poke = Math.max(0, stage.poke - dt * 0.9);
    stage.pointer.x += (pointer.x - stage.pointer.x) * ease;
    stage.pointer.y += (pointer.y - stage.pointer.y) * ease;
    world.env.stoke += (Math.max(stage.presence, chatting ? 0.5 : 0) - world.env.stoke) * ease;
    if (sways) { pointer.sway.x = stage.pointer.x * (stage.pointer.x < 0 ? 0.2 : 0.34); pointer.sway.y = stage.pointer.y * 0.14; } // less to the left, where the links are

    caption(p, written);
    liftPicture(p, dt);
    sound.update(stage);

    // Behind the credits only the clouds move, and with less motion only Woulder does. A few pictures
    // a second will do, and the machine can rest.
    const { sway } = pointer, { text } = stage, tick = Math.floor(age * 12);
    const calm = reduced && p === seen.p && text === seen.text && !blocks?.loose;
    const still = calm || (p > BEAT.credits + 0.2 && p < layout.end - 1.25 && text === 0 && Math.hypot(sway.x - seen.x, sway.y - seen.y) < 0.001);
    if (still && tick === seen.tick && !stale) return;
    if (!still && !pinned && now - began > 2000) pace.frame(real); // before the picture, because it may empty the canvas
    world.render(stage, sway);
    Object.assign(seen, { tick, p, text, x: sway.x, y: sway.y });
    stale = false;
  }

  // Build everything and show it once behind the curtain, so that scrolling never stutters: the
  // sunrise, the same in writing, and pictures burning in the smoke.
  await world.compile().catch(() => {});
  await Promise.race([world.pictures(), new Promise((r) => setTimeout(r, 1500))]);
  if (over) return;
  stage.warming = true;
  for (const [beat, text] of [[BEAT.gate, 0], [BEAT.gate, 1], [BEAT.works - 0.2, 0], [BEAT.works + 2.8, 0]]) {
    resolve(stage, layout, beat, 0);
    stage.text = text;
    world.render(stage, pointer.sway);
  }
  stage.text = 0;
  stage.warming = false;
  scroll.arrive(); // by a direct link, or scrolled while waiting
  if (!reduced && scroll.p < 0.3) intro = 1;
  requestAnimationFrame((now) => {
    began = now;
    last = now - 16;
    frame(now);
    root.classList.remove('loading');
  });
  setTimeout(() => { if (history.state?.lost) history.replaceState(null, ''); }, 60000); // all is well: a later crash gets its own second chance
  if (import.meta.env.DEV) Object.assign(window, { __stage: stage, __world: world, __scroll: scroll, __dialogue: dialogue, __skipIntro: () => { intro = 0; }, __intro: (v) => { intro = v; } });
}
