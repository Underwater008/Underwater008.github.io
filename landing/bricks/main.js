import { createRenderer } from './scene/render.js';
import { createGrid } from './scene/grid.js';
import { createBricks } from './scene/bricks.js';
import { createHand } from './hands/hand.js';
import { createLine } from './hands/line.js';
import { createChat } from './hands/chat.js';
import { createClick } from './hands/sound.js';
import { arrange, random } from './scene/set.js';
import { look, plastic } from './scene/look.js';
import { createPace } from '../shared/pace.js';

const canvas = document.querySelector('#world');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tall = () => innerWidth / innerHeight < 0.85;

const grid = createGrid({ x: -36, z: -36, w: 72, h: 22, d: 72 });
const renderer = createRenderer(canvas, { grid, look, small: matchMedia('(pointer: coarse)').matches });
if (renderer) start(); else document.body.classList.add('plain');

function start() {
  const { values, camera } = renderer, sound = createClick(), rnd = random(5);
  let scene = null, line = null, upright = null, detail = 1;

  const bricks = createBricks({
    grid, boxes: renderer.boxes, studs: renderer.studs,
    onClick: (force, b) => sound.click(force, b.w * b.d),
  });
  const bounds = [0, 0, 0, 0];
  const hand = createHand({
    canvas, camera, values, look, grid, bricks, bounds,
    onTake(b) { sound.wake(); b.typed = false; quiet = 0; },
  });

  // ---- the arrangement, and the bricks that rain into it

  function build(rain) {
    upright = tall();
    scene = arrange(upright);
    bricks.clear();
    const all = scene.bricks.map((b) => Object.assign(bricks.add(b), { homeX: b.x, homeY: b.y, homeZ: b.z, homeW: b.w }));
    for (const b of all) {
      if (!rain || calm || b.letter < 0) bricks.settleAt(b);
      else bricks.rain(b, 26, 0.25 + (upright ? b.y * 0.085 + (b.x + 10) * 0.012 : b.letter * 0.27 + b.row * 0.125 + (b.x + 19) * 0.006) + rnd() * 0.07);
    }
    bounds.splice(0, 4, ...scene.play);
    renderer.setSunWindow([scene.play[0] - 1, 0, scene.play[1] - 1, scene.play[2] + 1, upright ? 27 : 18, 27]);
    line = createLine({ bricks, grid, glyph: renderer.glyph, place: scene.line, calm, colors: [plastic.milk] });
  }

  /** Bricks that were taken out of the name find their way home. */
  function rebuild() {
    const away = bricks.all.filter((b) => b.letter >= 0 && b.mode !== 2 && (b.x !== b.homeX || b.y !== b.homeY || b.z !== b.homeZ || b.w !== b.homeW));
    if (!away.length) return;
    for (const b of away) grid.take(b);
    for (const b of away) {
      if (b.w !== b.homeW) [b.w, b.d] = [b.d, b.w];
      Object.assign(b, { x: b.homeX, y: b.homeY, z: b.homeZ });
      bricks.clearOut(b);
      grid.put(b);
      if (calm) bricks.settleAt(b); else bricks.leap(b, { high: 3.6, time: 0.62, wait: 0.5 + b.homeY * 0.06 });
    }
    bricks.settle();
  }

  // ---- the window

  const pose = { yaw: 0, pitch: 0, distance: 0, target: null, span: 1 };
  let swayX = 0, swayY = 0, toX = 0, toY = 0, arrival = calm ? 0 : 1;

  function aim() {
    const v = scene.view, ease = arrival * arrival * (3 - 2 * arrival);
    pose.yaw = v.yaw + swayX * 0.075 - ease * 0.1;
    pose.pitch = v.pitch + swayY * 0.035 + ease * 0.05;
    pose.distance = v.distance; pose.target = v.target;
    pose.span = Math.max(v.high, v.wide / (innerWidth / innerHeight));
    renderer.setCamera(pose);
  }
  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.5) * detail;
    renderer.setSize(Math.max(1, Math.round(innerWidth * ratio)), Math.max(1, Math.round(innerHeight * ratio)));
    if (upright !== tall()) build(false);
    const kept = [swayX, swayY, arrival];
    swayX = swayY = arrival = 0;
    aim();
    renderer.survey();
    values.uFocus[0] = scene.view.distance;
    [swayX, swayY, arrival] = kept;
    aim();
    stale = true;
  }
  const pace = createPace({ lowest: 0.6, onChange(to) { detail = to; resize(); } });

  if (!calm) addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    toX = e.clientX / innerWidth * 2 - 1; toY = e.clientY / innerHeight * 2 - 1;
  });

  // ---- the chat

  createChat({
    calm,
    onType(text) { sound.wake(); line.write(text); quiet = 0; },
    onSend() { line.send(); rebuild(); quiet = 0; },
    onWord(i, word) { quiet = 0; 
      if (calm) return;
      const strength = 0.35 + Math.min(word.trim().length, 9) * 0.09;
      if (upright) bricks.speak(() => true, strength, 19); else bricks.speak((b) => b.letter === i % 4, strength, 9);
    },
  });
  addEventListener('keydown', (e) => {
    if (hand.held && e.key.toLowerCase() === 'r') { e.preventDefault(); e.stopImmediatePropagation(); hand.turn(); }
  }, { capture: true });

  // ---- every frame

  const open = [1e3, 2e3];
  let last = 0, usual = 0.016, stale = true, quiet = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = 0; return; }
    const real = last ? (now - last) / 1000 : 0.016;
    last = now;
    usual += (Math.min(real, 2) - usual) * 0.3;
    if (real < 0.25) pace.frame(real);
    // a hiccup must not make things jump; where every frame is slow, time has to be let through
    const dt = Math.min(real, usual > 0.2 ? 1 : 0.1);

    arrival = Math.max(0, arrival - dt / 2.8);
    values.uCeiling.set(arrival > 0 ? scene.ceiling : open);
    const follow = 1 - Math.exp(-3.2 * dt);
    swayX += (toX - swayX) * follow; swayY += (toY - swayY) * follow;

    hand.update(dt);
    const moved = bricks.update(dt);
    if (grid.changed) { renderer.sendGrid(); grid.changed = false; }
    if (moved) renderer.drawShadows();
    if (calm && !moved && !stale && !values.uGhostAt[1]) return;
    stale = false;

    if (!calm) {
      values.uTime += dt;
      quiet += dt;
      if (quiet > 7) { quiet = -rnd() * 6; idle(); }
    }
    const b = hand.held;
    const depth = b ? camera.distance - (b.px * camera.back[0] + (b.py - scene.view.target[1]) * camera.back[1] + b.pz * camera.back[2]) : camera.distance;
    values.uFocus[0] += (depth - values.uFocus[0]) * (1 - Math.exp(-5 * dt));
    aim();
    renderer.draw();
  }

  /** When nobody plays, a loose brick turns over in its sleep. */
  function idle() {
    const free = bricks.all.filter((b) => b.letter < 0 && !b.typed && b.mode === 0 && b.w !== b.d && !bricks.covered(b));
    if (free.length && !hand.held) bricks.turn(free[Math.floor(rnd() * free.length)], true);
  }

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  document.fonts?.load(`700 100px ${look.family}`).catch(() => {});
  addEventListener('resize', resize);
  build(true);
  resize();
  requestAnimationFrame(frame);
}
