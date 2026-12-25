// Puts the page together: scroll drives the story, the story drives the world, and
// Woulder does the talking. Without WebGL the page is a picture book you can still talk to.

import { archive, lines, works } from './content.js';
import { CHAT_URL } from './config.js';
import { BEAT, createLayout, createStage, fitMemory, resolve, smooth } from './story.js';
import { createDialogue } from './ui/dialogue.js';
import { note, recall } from './ui/memo.js';
import { createPace } from './ui/pace.js';
import { createScroll } from './ui/scroll.js';
import { createSound } from './ui/sound.js';
import { describe } from './ui/brain.js';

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
const beatOf = (id) => BEAT.works + works.findIndex((w) => w.id === id);
const goTo = (id) => (film ? film.travel(beatOf(id)) : document.getElementById(id).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));

if (root.classList.contains('live')) play().catch((why) => { console.warn('No film today:', why); film = null; picturebook(); });
else {
  picturebook();
  if (document.createElement('canvas').getContext('webgl2')) {
    // There is WebGL, only without a graphics chip behind it.
    const offer = document.createElement('p');
    offer.className = 'offer';
    offer.innerHTML = 'This is the picture-book version, because this browser has no graphics acceleration. <a href="?film">Play the film anyway</a>';
    document.body.prepend(offer);
  }
}

function picturebook() {
  root.className = '';
  for (const element of document.querySelectorAll('.corner, .hint, .stack')) element.remove();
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

// Names in the credits ask Woulder.
const notes = new Map(archive.flatMap((g) => g.items.map((item) => [item.title, item])));
for (const dt of document.querySelectorAll('[data-ask]')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.append(...dt.childNodes);
  button.addEventListener('click', () => {
    const about = notes.get(dt.dataset.ask);
    if (!about) return goTo(dt.dataset.ask);
    film?.hush(14);
    dialogue.say(`credits ${about.title}`, describe(about), { more: false });
  });
  dt.replaceChildren(button);
}

async function play() {
  const canvas = $('#world');
  const stage = createStage();
  const scroll = createScroll({ reduced, lastBeat: BEAT.credits - 0.4 });
  const sound = createSound();
  let layout, world, blocks; // `blocks`: the physics, once the gate is near
  let hushed = 0; // seconds a one-off remark stays before the beat's own line returns

  // ------------------------------------------------------------------ what Woulder says
  const beatLines = {
    [BEAT.hello]: lines.hello,
    [BEAT.gate]: lines.gate,
    [BEAT.credits]: lines.credits,
  };
  works.forEach((w, i) => (beatLines[BEAT.works + i] = w.line));

  let chatting = false, chatFrom = 0;
  film = {
    next: () => scroll.travel(Math.floor(scroll.p + 0.4) + 1),
    travel: (beat) => scroll.travel(beat),
    chat: (open) => { chatting = open; chatFrom = scroll.p; sound.sweep(open); },
    letter: (letter) => sound.letter(letter),
    hush: (seconds) => { hushed = seconds; },
  };

  function speakFor(p) {
    const farewell = p > layout.end - 0.7;
    const beat = farewell ? 'end' : Math.min(BEAT.credits, Math.round(p));
    const text = farewell ? lines.end : beatLines[beat];
    // Between the gate and the credits the box steps aside, out of the way of the reading.
    const aside = p > BEAT.credits - 0.5;
    dialogue.show(p > 1.62 && Math.abs(p - BEAT.credits + 0.5) > 0.06);
    dialogue.element.classList.toggle('aside', aside);
    if ((hushed > 0 && !farewell) || !text || (beat < BEAT.credits && Math.abs(p - beat) > 0.4)) return;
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
  document.body.append(corner, hint, stack);
  const soundButton = corner.querySelector('button');
  soundButton.addEventListener('click', () => { sound.toggle(); soundButton.setAttribute('aria-pressed', sound.on); });
  stack.addEventListener('click', () => {
    if (blocks.loose) return blocks.goHome(stage);
    const { x, y } = stage.blocks[2].pos.clone().project(world.camera);
    blocks.flick(stage, x, y);
  });
  function offerStack(p) {
    const label = blocks?.loose ? 'Stack them again' : 'Knock it down';
    if (stack.textContent !== label) stack.textContent = label;
    stack.classList.toggle('hidden', !blocks || p < 9.7 || p > 10.7);
    stack.classList.toggle('quiet', !blocks?.loose);
  }

  // Links within the page travel through the story instead of jumping.
  addEventListener('click', (e) => {
    const target = e.target.closest?.('a[href^="#"]') && document.querySelector(e.target.closest('a').getAttribute('href'));
    if (!film || !target?.dataset.beat) return;
    e.preventDefault();
    dialogue.closeChat();
    scroll.travel(Number(target.dataset.beat) + (target.id === 'about' ? 0.12 : 0));
  });
  // Tabbing to a link brings its beat with it.
  $('#story').addEventListener('focusin', (e) => {
    const beat = Number(e.target.closest('.beat:not(.credits)')?.dataset.beat ?? NaN);
    if (film && e.target.matches(':focus-visible') && Math.abs(scroll.p - beat) > 0.3) scroll.travel(beat);
  });

  // --------------------------------------------------------------------------- captions
  const captions = [...document.querySelectorAll('.beat:not(.credits)')].map((section) => ({ beat: Number(section.dataset.beat), element: section.querySelector('.caption'), on: -1 }));
  const shown = (beat, p) => {
    if (beat === BEAT.title) return (1 - smooth(0.12, 0.5, p)) * (1 - smooth(0.05, 0.6, stage.intro));
    if (beat === BEAT.crossing) return smooth(0.62, 0.86, p) * (1 - smooth(1.16, 1.4, p));
    if (beat === BEAT.hello) return 0;
    if (beat === BEAT.gate) return smooth(9.78, 9.98, p) * (1 - smooth(10.2, 10.5, p));
    return stage.active === beat - BEAT.works ? stage.presence : 0;
  };
  function caption(p) {
    for (const c of captions) {
      const on = chatting ? 0 : Math.round(shown(c.beat, p) * 100) / 100;
      if (on === c.on) continue;
      c.on = on;
      c.element.style.setProperty('--on', on);
      c.element.classList.toggle('off', on < 0.5);
    }
    const day = p > BEAT.credits - 0.5 && !chatting; // dark lettering from here on
    if (day !== root.classList.contains('day')) {
      root.classList.toggle('day', day);
      $('meta[name=theme-color]').content = day ? '#b4c9d4' : '#04080e';
    }
    hint.classList.toggle('on', p < 0.12 && stage.intro < 0.05);
    corner.style.opacity = chatting ? 0 : 1 - smooth(0.05, 0.6, stage.intro);
    corner.classList.toggle('rolling', p > BEAT.credits - 0.4);
  }

  // ------------------------------------------------------------------------------ world
  const [{ createWorld }, { modules }] = await Promise.all([import('./world/world.js'), import('./world/index.js')]);
  world = createWorld({ canvas, modules });

  const pinned = Number(new URLSearchParams(location.search).get('scale')) || 0; // ?scale=1 for screenshots
  const pace = createPace({ onChange: () => resize() });
  let width = 0, height = 0;
  let boxHeight = 0, lifted = 0, reading = -1, head = 0; // see liftPicture
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      layout = stage.layout = createLayout(w / h);
      world.env.setSunHeading(layout.sunHeading);
      blocks?.goHome(stage);
      reading = -1;
    }
    world.resize(width, height, pinned || pace.detail);
    scroll.measure();
    layout.end = scroll.end;
  }
  resize();
  addEventListener('resize', resize);

  // The shots leave room for the dialogue box on a normal window. On a short one the box
  // takes a bigger share, so slide the whole picture up by the difference.
  new ResizeObserver(() => { if (!chatting) boxHeight = dialogue.element.offsetHeight; }).observe(dialogue.element);
  function liftPicture(p, dt) {
    const spare = layout.name === 'tall' ? 0.27 : 0.235;
    const wanted = p > 1.3 && p < BEAT.credits - 0.5 ? Math.max(0, Math.min(0.16, (boxHeight + 18) / height - spare)) * height * 0.85 : 0;
    const next = Math.abs(wanted - lifted) < 0.5 ? wanted : lifted + (wanted - lifted) * (1 - Math.exp(-dt * 2.5));
    if (next !== lifted || world.camera.view?.fullHeight !== height) {
      lifted = next;
      world.camera.setViewOffset(width, height, 0, lifted, width, height);
    }
    // The picture in the smoke stays in view, and on a phone below the text.
    if (reading !== stage.memory.index) {
      reading = stage.memory.index;
      const text = captions.find((c) => c.beat === BEAT.works + reading).element;
      head = layout.name === 'tall' ? text.getBoundingClientRect().bottom / height + 0.012 : 0.025;
    }
    fitMemory(layout, lifted / height, head);
  }

  // ---------------------------------------------------------------------------- pointer
  const pointer = { x: 0, y: 0, sway: { x: 0, y: 0 }, down: null };
  const aimAt = (e) => { pointer.x = (e.clientX / width) * 2 - 1; pointer.y = 1 - (e.clientY / height) * 2; };
  const mine = () => blocks && scroll.p > 9.7 && scroll.p < 10.7;
  addEventListener('pointermove', (e) => {
    aimAt(e);
    if (pointer.down?.held) blocks.drag(pointer.x, pointer.y);
    else if (e.pointerType === 'mouse' && e.target === canvas) canvas.style.cursor = mine() && blocks.under(stage, pointer.x, pointer.y) ? 'grab' : '';
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    aimAt(e);
    pointer.down = { x: e.clientX, y: e.clientY, at: performance.now(), held: mine() && blocks.grab(stage, pointer.x, pointer.y) };
    if (pointer.down.held) { scroll.rest(); canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }
  });
  // A finger on a block moves the block, not the page.
  canvas.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    if (mine() && blocks.under(stage, (t.clientX / width) * 2 - 1, 1 - (t.clientY / height) * 2)) e.preventDefault();
  }, { passive: false });
  const letGo = (e) => {
    const down = pointer.down;
    pointer.down = null;
    if (!down) return;
    const tap = e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.at < 350;
    if (down.held) {
      blocks.release();
      canvas.style.cursor = 'grab';
      if (tap) blocks.flick(stage, pointer.x, pointer.y);
    } else if (tap) touch(pointer.x, pointer.y);
  };
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);

  let pokes = 0, hands = 0;
  function poke() {
    stage.poke = 1;
    sound.thump(0.35);
    if (scroll.p > 1.6) remark(lines.poke[pokes++ % lines.poke.length], 3.5);
  }
  /** Tap the beach: Woulder giggles, sand keeps a handprint. */
  function touch(x, y) {
    if (chatting) return dialogue.closeChat();
    const ray = world.sight(x, y);
    const hit = world.parts.woulder?.hit;
    if (hit && ray.intersectObject(hit, true).length) return poke();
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
  const opening = !reduced && scroll.p < 0.3;
  let intro = opening ? 1 : 0;
  const sways = !reduced && matchMedia('(hover: hover)').matches; // the camera leans with the mouse
  let clock = 0, last = performance.now(), loading = null, over = false;

  function frame(now) {
    if (over) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const real = (now - last) / 1000, dt = Math.min(0.05, real);
    last = now;
    clock += dt;

    const p = scroll.update(dt);
    resolve(stage, layout, p, clock);
    stage.dt = dt;

    // Opening: the camera slides in from the side until the stars line up.
    intro = Math.max(0, intro - dt / 6.5);
    stage.intro = intro * intro * (3 - 2 * intro) * (1 - smooth(0, 0.4, p));
    stage.cam.pos.x -= 15 * stage.intro;
    stage.cam.pos.y += 5 * stage.intro;

    // The blocks are the visitor's while they stay at the gate.
    if (!blocks && !loading && p > 8.2) loading = import('./world/play.js').then(({ createPlay }) => {
      blocks = createPlay({
        camera: world.camera,
        onKnock: (force) => sound.thump(force),
        onCrash: () => { remark(lines.toppled, 5); stage.cheer = 1; },
        onBump: () => { stage.poke = 1; },
      });
    });
    stage.play = 0;
    if (blocks?.active) {
      if (p < 9.6 || p > 11.4) blocks.goHome(stage);
      blocks.update(stage, dt);
    }
    offerStack(p);

    // Live inputs
    dialogue.update(dt);
    hushed -= dt;
    speakFor(p);
    if (chatting && Math.abs(p - chatFrom) > 0.3) dialogue.closeChat();
    const ease = 1 - Math.exp(-dt * 5);
    stage.text = reduced ? (chatting ? 1 : 0) : stage.text + Math.sign((chatting ? 1 : 0) - stage.text) * Math.min(dt / 1.5, Math.abs((chatting ? 1 : 0) - stage.text));
    stage.talk += (dialogue.mouth - stage.talk) * (1 - Math.exp(-dt * 22));
    stage.think += ((dialogue.thinking ? 1 : 0) - stage.think) * ease;
    stage.poke = Math.max(0, stage.poke - dt * 0.9);
    stage.pointer.x += (pointer.x - stage.pointer.x) * ease;
    stage.pointer.y += (pointer.y - stage.pointer.y) * ease;
    world.env.stoke += (Math.max(stage.presence, chatting ? 0.5 : 0) - world.env.stoke) * ease;
    if (sways) { pointer.sway.x = stage.pointer.x * 0.34; pointer.sway.y = stage.pointer.y * 0.14; }

    caption(p);
    liftPicture(p, dt);
    sound.update(stage);
    world.render(stage, pointer.sway);

    if (!pinned && clock > 2) pace.frame(real);
  }

  // Build everything and go through the sunrise once behind the curtain, so that scrolling never stutters.
  await world.compile().catch(() => {});
  for (const beat of [BEAT.gate, scroll.p]) {
    resolve(stage, layout, beat, 0);
    world.render(stage, pointer.sway);
  }
  requestAnimationFrame((now) => {
    last = now;
    frame(now);
    root.classList.remove('loading');
  });
  // The graphics driver gave up. Start over once; the second time, open the picture book.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (!recall('lost')) { note('lost', 'once'); location.reload(); return; }
    over = true;
    film = null;
    picturebook();
  }, { once: true });
  if (import.meta.env.DEV) Object.assign(window, { __stage: stage, __world: world, __scroll: scroll, __dialogue: dialogue, __skipIntro: () => { intro = 0; }, __intro: (v) => { intro = v; } });
}
