// Pointer, finger, wheel and keys, and what they mean at each stop.
import { works, work } from '../../shared/works.js';
import { BLOCKS, LETTERS, PLANET, WALK } from './layout.js';
import { mix } from './motion.js';

const THUMB = 56; // how far the stick goes
const STEER = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const STEPS = { PageDown: 1, ArrowDown: 1, PageUp: -1, ArrowUp: -1 };

export function createHands(story, canvas) {
  const { scroll, voice, list } = story, input = document.querySelector('.field input'), knob = document.querySelector('.stick'), cap = knob.firstElementChild;
  const keys = new Set(), stick = { on: false, x: 0, y: 0 }; let hand = null, swallow = false, hovered = null, steered = false;
  const at = (stop) => Math.abs(scroll.p - stop) < .02;

  // ---- One pointer at a time. kind: 'block', 'planet', 'look' and 'stick' (in the walk), 'scroll', or nothing.
  function kindOf(e, x, y) {
    const { world } = story, touch = e.pointerType !== 'mouse', { p } = scroll;
    if (e.target !== canvas || !world) return touch && p < WALK - .02 ? 'scroll' : null;
    if (p < LETTERS + .02) return world.blocks.grab(world.ray(x, y)) ? 'block' : touch ? 'scroll' : null;
    if (p > WALK - .02) return touch ? 'stick' : 'look';
    if (at(PLANET) && world.planet.pick(world.ray(x, y))) { world.grab(); return 'planet'; }
    return touch ? 'scroll' : null;
  }
  addEventListener('pointerdown', (e) => {
    swallow = false; if (hand || e.button || list.shown) return; const { clientX: x, clientY: y } = e, touch = e.pointerType !== 'mouse'; story.touch = touch;
    if (e.target === canvas) { if (document.activeElement === input) input.blur(); try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer made by a test */ } }
    hand = { id: e.pointerId, x, y, sx: x, sy: y, touch, moved: false, kind: kindOf(e, x, y), since: e.timeStamp, last: e.timeStamp, speed: 0 }; if (hand.kind === 'scroll') scroll.touch = true;
  });
  addEventListener('pointermove', (e) => {
    const { clientX: x, clientY: y } = e, { world } = story; if (!hand) { if (e.pointerType === 'mouse') hover(x, y, e.target); return; } if (hand.id !== e.pointerId) return;
    let dx = x - hand.sx, dy = y - hand.sy; const far = Math.hypot(dx, dy), slack = hand.touch ? 9 : 4; // so far it may still be a tap
    if (!hand.moved && far > slack) {
      hand.moved = true; hand.sx += dx * slack / far; hand.sy += dy * slack / far; if (hand.kind === 'planet' && hand.touch && Math.abs(dy) > 1.4 * Math.abs(dx)) { world.release(); hand.kind = 'scroll'; scroll.touch = true; } // along the planet turns it, up and down is the page
      dx = x - hand.sx; dy = y - hand.sy; // only the slack is lost, not the whole first move
    }
    hand.speed = mix(hand.speed, (hand.y - y) / Math.max(1, e.timeStamp - hand.last), .5); hand.last = e.timeStamp;
    if (hand.kind === 'block') world.blocks.drag(world.ray(x, y)); else if (hand.moved) move(x, y, dx, dy); hand.x = x; hand.y = y;
  });
  function move(x, y, dx, dy) {
    const { world, at: { W, H } } = story;
    if (hand.kind === 'scroll') scroll.pull(-dy / (H * .62));
    else if (hand.kind === 'planet') { world.drag(dx, dy); story.windows.learned('turn'); if (story.says === 'place' && Math.abs(dx) > 60) story.greet(); }
    else if (hand.kind === 'look') world.follow.turn((x - hand.x) / W, (y - hand.y) / H);
    else if (hand.kind === 'stick') {
      const far = Math.hypot(dx, dy); if (far > THUMB) { hand.sx += dx * (1 - THUMB / far); hand.sy += dy * (1 - THUMB / far); } // the dish follows the thumb
      stick.on = true; stick.x = (x - hand.sx) / THUMB; stick.y = (y - hand.sy) / THUMB; knob.classList.add('on'); knob.style.transform = `translate(${hand.sx}px, ${hand.sy}px)`; cap.style.transform = `translate(${stick.x * 34}px, ${stick.y * 34}px)`;
    }
  }
  function letGo(e) {
    if (!hand || hand.id !== e.pointerId) return; const it = hand, { world } = story, up = Math.sign(it.speed), quick = Math.abs(it.speed) > .35 && e.type === 'pointerup'; hand = null; scroll.touch = false; if (it.moved && it.kind === 'scroll' && e.target !== canvas) swallow = true;
    if (it.kind === 'scroll' && it.moved) return scroll.release(quick ? up : 0); if (!world) return;
    if (it.kind === 'block') { world.blocks.release(); if (it.touch && quick && e.timeStamp - it.since < 320 && Math.abs(it.y - it.sy) > 1.4 * Math.abs(it.x - it.sx)) scroll.by(up); } // a flick is a flick, also on a block
    else if (it.kind === 'planet') world.release(); else if (it.kind === 'stick') { stick.on = false; stick.x = stick.y = 0; knob.classList.remove('on'); cap.style.transform = ''; }
    if (!it.moved && e.type === 'pointerup') press(it);
  }
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
  addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);

  /** A click or a tap on the picture. */
  function press({ kind, x, y }) {
    const { world } = story, hit = kind === 'planet' || kind === 'stick' || kind === 'look' ? world.planet.pick(world.ray(x, y)) : null; if (!hit) return; const id = hit.id !== 'home' ? hit.id : null;
    if (kind !== 'planet') { story.windows.learned('walk'); if (id) story.walkTo(id); else world.figure.go(world.planet.route(world.figure.dir, hit.dir)); return; }
    if (id && work(id)) return story.visit(id); if (story.says === 'place') story.greet(); if (id) return world.lead(id);
    world.idle(); world.figure.stroll(false); world.figure.go(world.planet.route(world.figure.dir, hit.dir), () => { if (scroll.goal !== WALK) world.figure.stroll(true); });
  }
  function hover(x, y, target) {
    const { world } = story, on = target === canvas; if (!world) return; let cursor = '';
    if (scroll.p < LETTERS + .02) { const ray = world.ray(x, y); world.blocks.hover(ray); if (on && world.blocks.over?.(ray)) cursor = 'grab'; }
    else if (at(PLANET)) { const hit = on ? world.planet.pick(world.ray(x, y)) : null, id = hit?.id && hit.id !== 'home' ? hit.id : null; if (id !== hovered) { world.shine(id, true); hovered = id; } cursor = id ? 'pointer' : hit ? 'grab' : ''; }
    canvas.style.cursor = cursor;
  }
  document.addEventListener('pointerleave', () => story.world?.blocks.hover(null));

  addEventListener('wheel', (e) => {
    if (list.shown && !story.flat || e.ctrlKey || e.target.closest?.('.works')) return; e.preventDefault(); const unit = e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? story.at.H : 1;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { if (at(PLANET)) { story.world.push(-e.deltaX * unit); story.windows.learned('turn'); } return; } scroll.wheel(e.deltaY * unit);
  }, { passive: false });
  addEventListener('touchmove', (e) => { if (!e.target.closest?.('.works') && e.touches.length < 2) e.preventDefault(); }, { passive: false });

  // ---- Keys
  const azimuth = ({ id }) => { const { dir } = story.world.planet.places[id]; return Math.atan2(dir.x, dir.z); };
  /** From place to place, around the planet. */
  function next(d) { const round = [...works].sort((a, b) => azimuth(a) - azimuth(b)), k = story.place ? round.findIndex((it) => it.id === story.place.id) : d > 0 ? -1 : 0; story.windows.learned('turn'); story.visit(round[(k + d + round.length) % round.length].id); }
  function escape(typing) {
    if (list.shown && !story.flat) { list.close(); return document.querySelector('.to-works').focus(); } if (typing && input.value) { input.value = ''; return story.typed(); } if (voice.state !== 'quiet') return voice.stop(); if (typing) return input.blur();
    if (story.says !== 'greeting') { story.greet(); return story.world?.free(); } if (scroll.goal === WALK) scroll.go(PLANET);
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const { key, code } = e, typing = document.activeElement === input, walks = scroll.goal === WALK, pressed = document.activeElement?.closest?.('button, a');
    if (key === 'Escape') return escape(typing); if (typing || list.shown && !story.flat) return;
    if (walks && STEER[code]) { keys.add(code); story.windows.learned('walk'); return e.preventDefault(); }
    if ((key === 'Enter' || key === ' ') && pressed) return; const step = key === ' ' && !walks ? (e.shiftKey ? -1 : 1) : STEPS[key];
    if (key === 'Enter') { input.focus(); e.preventDefault(); } else if (key === ' ' && walks) story.world.figure.wave();
    else if (scroll.goal === PLANET && (key === 'ArrowLeft' || key === 'ArrowRight')) { next(key === 'ArrowRight' ? 1 : -1); e.preventDefault(); }
    else if (step) { scroll.by(step); e.preventDefault(); } else if (key === 'Home') scroll.go(BLOCKS); else if (key === 'End') scroll.go(WALK);
    else if (!walks && key.length === 1 && /\S/.test(key)) input.focus(); // whoever starts to type is talking to OAIX
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); if (hand) letGo({ pointerId: hand.id, type: 'pointercancel', target: canvas, timeStamp: 0 }); });

  return {
    get steering() { return steered; },
    /** While walking: keys and stick become a direction on the ground. */
    steer() {
      const { figure, follow } = story.world; let x = 0, y = 0; for (const code of keys) { x += STEER[code][0]; y += STEER[code][1]; } if (stick.on) { x += stick.x; y -= stick.y; if (Math.hypot(stick.x, stick.y) > .3) story.windows.learned('walk'); }
      const on = Math.hypot(x, y) > .05; if (on || steered) figure.steer(follow.steerFrom(on ? x : 0, on ? y : 0)); steered = on;
    },
    rest() { keys.clear(); stick.on = false; stick.x = stick.y = 0; },
  };
}
