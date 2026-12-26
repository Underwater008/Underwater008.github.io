// Mouse, keyboard, thumb and wheel, turned into a few wishes. What they mean right now is decided by the story (main.js).
const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

/**
 * wishes: point(x, y, dx, way) -1..1 · look(dx, dy) pixels while the button or a finger is held · rest() let go · tap(x, y) pixels
 *         steer(x, y, run) -1..1, right and forward · scan() · ask() to the field · away() out of the field · back() · on(1 | -1) the next place, the one before
 * walking(): letters steer instead of writing
 */
export function createHand(canvas, field, wishes, walking) {
  const down = new Set(), thumb = document.createElement('div'); thumb.id = 'thumb'; thumb.append(document.createElement('i')); document.querySelector('main').append(thumb);
  const knob = thumb.firstElementChild, fingers = new Map(); let run = false, stick = null, steering = false, lastX = 0, lastY = 0, rolled = 0, rolledAt = 0, rested = true;

  function keys() {
    let x = 0, y = 0; for (const code of down) { x += KEYS[code][0]; y += KEYS[code][1]; }
    x = Math.sign(x); y = Math.sign(y); const l = Math.hypot(x, y) || 1;
    if (x || y || steering) wishes.steer(x / l, y / l, run); steering = !!(x || y);
  }
  const free = () => document.activeElement !== field;

  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.isComposing) return;
    if (e.key === 'Escape') { if (free()) wishes.back(); else wishes.away(true); return; }
    if (e.key === 'Shift' && !run) { run = true; if (steering) keys(); }
    if (!free() || e.ctrlKey || e.metaKey || e.altKey) return;
    const onControl = document.activeElement?.closest?.('a, button');
    if (walking() ? KEYS[e.code] : /^Arrow(Up|Down)/.test(e.code)) { e.preventDefault(); if (!e.repeat) { down.add(e.code); keys(); } }
    else if (e.key === ' ' && !onControl) { e.preventDefault(); if (!e.repeat) wishes.scan(); }
    else if (e.key === 'Enter' && !onControl) { e.preventDefault(); wishes.ask(); }
    else if (e.key.length === 1 && e.key !== ' ' && !walking()) field.focus(); // the letter goes into the field by itself
  });
  addEventListener('keyup', (e) => { if (e.key === 'Shift') { run = false; if (steering) keys(); } if (down.delete(e.code)) keys(); });
  const letGo = () => { if (down.size) { down.clear(); keys(); } };
  addEventListener('blur', letGo); field.addEventListener('focus', letGo);

  // ---- mouse and fingers
  addEventListener('pointermove', (e) => {
    const x = e.clientX, y = e.clientY, f = fingers.get(e.pointerId);
    if (e.pointerType === 'mouse' || f) { const dx = lastX || lastY ? x - lastX : 0, dy = lastX || lastY ? y - lastY : 0; lastX = x; lastY = y; wishes.point(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, dx / innerWidth, Math.hypot(dx, dy) / innerWidth, e.pointerType, !!f); }
    if (!f) return;
    f.swept = Math.max(f.swept, Math.hypot(x - f.x0, y - f.y0));
    if (f === stick) {
      let dx = (x - f.x0) / 52, dy = (y - f.y0) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      if (f.swept > 7) { thumb.style.transform = `translate(${f.x0}px, ${f.y0}px)`; thumb.classList.add('on'); knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`; wishes.steer(dx, -dy, l > 1.9); }
    } else if (f.swept > 5 || f.looking) { if (f.looking) wishes.look(x - f.x, y - f.y); f.looking = true; }
    f.x = x; f.y = y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: e.timeStamp, swept: 0, looking: false }; fingers.set(e.pointerId, f); rested = false;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    if (e.pointerType !== 'mouse') { lastX = f.x; lastY = f.y; if (walking() && !stick && f.x < innerWidth * .5 && f.y > innerHeight * .3) stick = f; }
  });
  const release = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
    if (f === stick) { stick = null; thumb.classList.remove('on'); knob.style.transform = ''; if (f.swept > 7) wishes.steer(0, 0, false); }
    if (e.type === 'pointerup' && f.swept < 9 && e.timeStamp - f.at < 700) wishes.tap(e.clientX, e.clientY, e.pointerType);
    if (!fingers.size && !rested) { rested = true; wishes.rest(e.pointerType); }
  };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !fingers.size) wishes.rest('left'); });

  // ---- the wheel: whoever only scrolls comes along, too
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || document.querySelector('dialog[open]')) return;
    const now = e.timeStamp; if (now - rolledAt > 260) rolled = 0; rolledAt = now;
    if (rolled === null) return; // the rest of a push that already counted
    rolled += e.deltaMode ? e.deltaY * 30 : e.deltaY; if (Math.abs(rolled) > 50) { wishes.on(Math.sign(rolled)); rolled = null; }
  }, { passive: true });
  return { get stick() { return !!stick; } };
}
