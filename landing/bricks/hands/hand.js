// Taking a brick, carrying it, putting it down.

import { BRICK } from '../scene/shapes.js';

export function createHand({ canvas, camera, values, look, grid, bricks, bounds, onTake }) {
  let held = null, finger = null, touch = false, grab = [0, 0], spot = null, over = null, glow = 0;
  let mouse = null, brushed = false;

  const solid = (x, y, z) => (y < 0 ? 'ground' : grid.get(Math.floor(x), Math.floor(y / BRICK), Math.floor(z)));
  /** With a brick in the hand every stack reaches one brick higher, so that its top is easy to hit. */
  const roomy = (x, y, z) => solid(x, y, z) || (y >= BRICK && solid(x, y - BRICK, z) ? 'above' : null);

  /** Follows a line of sight into the world. The world is bent for the eye only, so the line is bent back. */
  function sight(px, py, full = solid) {
    const box = canvas.getBoundingClientRect();
    const sx = ((px - box.left) / box.width * 2 - 1) * camera.tan * camera.aspect, sy = (1 - (py - box.top) / box.height * 2) * camera.tan;
    const d = [0, 1, 2].map((i) => camera.right[i] * sx + camera.up[i] * sy - camera.back[i]);
    const at = (t) => {
      const x = camera.eye[0] + d[0] * t, z = camera.eye[2] + d[2] * t;
      return [x, camera.eye[1] + d[1] * t + (x * x + z * z) * look.bend, z];
    };
    let before = camera.distance * 0.5;
    for (let t = before; t < camera.distance * 1.7; t += 0.24) {
      if (!full(...at(t))) { before = t; continue; }
      let a = before, b = t;
      for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (full(...at(m))) b = m; else a = m; }
      const [x, y, z] = at(b), out = at(a), brick = full(x, y, z);
      const side = Math.floor(out[0]) !== Math.floor(x) ? 'x' : Math.floor(out[2]) !== Math.floor(z) ? 'z' : 'y';
      return { x, y: Math.max(y, 0), z, brick: brick === 'ground' || brick === 'above' ? null : brick, above: brick === 'above', side, sign: side === 'x' ? Math.sign(out[0] - x) : Math.sign(out[2] - z) };
    }
    return null;
  }

  function find(px, py, wide) {
    for (const [dx, dy] of wide ? [[0, 0], [0, -9], [9, 0], [-9, 0], [0, 9], [14, -8], [-14, -8], [0, -18], [18, 0], [-18, 0]] : [[0, 0]]) {
      const hit = sight(px + dx, py + dy);
      if (hit?.brick) return hit;
    }
    return null;
  }

  /** The nearest free place on the level the hand points at. */
  function seek(x, z, level) {
    const w = held.w, d = held.d;
    const cx = Math.max(bounds[0], Math.min(bounds[2] - w, Math.round(x - w / 2))), cz = Math.max(bounds[1], Math.min(bounds[3] - d, Math.round(z - d / 2)));
    let best = null, near = 1e9;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const gx = cx + i, gz = cz + j;
      if (gx < bounds[0] || gz < bounds[1] || gx > bounds[2] - w || gz > bounds[3] - d) continue;
      const y = grid.rest(gx, gz, w, d);
      if (y > grid.h - 2) continue;
      const far = Math.hypot(gx + w / 2 - x, gz + d / 2 - z) + (y === level ? 0 : 1.6 + Math.abs(y - level) * 0.4);
      if (far < near) { near = far; best = { x: gx, y, z: gz }; }
    }
    return best;
  }

  function carry(px, py) {
    const hit = sight(px, touch ? py - 38 : py, roomy);
    if (!hit) return;
    let x = hit.x - grab[0], z = hit.z - grab[1], level = hit.above ? Math.floor(hit.y / BRICK) : Math.round(hit.y / BRICK);
    if (hit.above) { // over a stack: a little further in than the edge that was hit
      if (hit.side === 'x') x -= hit.sign * 0.8; else z -= hit.sign * 0.8;
      hit.y = level * BRICK;
      hit.side = 'y';
    }
    if (hit.side !== 'y') {
      if (hit.side === 'x') x = hit.x + hit.sign * (held.w / 2 + 0.05); else z = hit.z + hit.sign * (held.d / 2 + 0.05);
      level = 0;
    }
    spot = seek(x, z, level) ?? spot;
    held.toX = Math.max(bounds[0] - 1, Math.min(bounds[2] + 1, x));
    held.toZ = Math.max(bounds[1] - 1, Math.min(bounds[3] + 1, z));
    held.toY = Math.max(hit.side === 'y' ? hit.y : hit.y - 0.6, (spot?.y ?? 0) * BRICK) + 1.15;
  }

  function release() {
    if (!held) return;
    const b = held;
    held = null;
    canvas.style.cursor = '';
    bricks.drop(b, spot.x, grid.rest(spot.x, spot.z, b.w, b.d), spot.z);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (held) { if (e.pointerId !== finger) turn(); return; }
    if (e.button !== 0) return;
    touch = e.pointerType !== 'mouse';
    const hit = find(e.clientX, e.clientY, touch);
    if (!hit || hit.brick.mode !== 0) return;
    e.preventDefault();
    held = hit.brick;
    finger = e.pointerId;
    over = null;
    grab = [hit.x - held.px, hit.z - held.pz];
    spot = { x: held.x, y: held.y, z: held.z };
    onTake(held);
    bricks.lift(held);
    spot.y = grid.rest(held.x, held.z, held.w, held.d, held.y);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { mouse = [e.clientX, e.clientY]; brushed = true; }
    if (held && e.pointerId === finger) carry(e.clientX, e.clientY);
  });
  for (const kind of ['pointerup', 'pointercancel']) canvas.addEventListener(kind, (e) => { if (e.pointerId === finger && (kind !== 'pointerup' || e.button === 0 || touch)) { finger = null; release(); } });
  canvas.addEventListener('pointerleave', () => { mouse = over = null; });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 2) return;
    if (held) turn(); else { const hit = find(e.clientX, e.clientY, false); if (hit) bricks.turn(hit.brick); }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // dragging a brick must never scroll the page, also not in browsers that ignore touch-action
  canvas.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

  function turn() {
    grab = [grab[1], -grab[0]];
    bricks.turn(held);
    if (spot) spot = seek(held.toX, held.toZ, spot.y) ?? spot;
  }

  return {
    get held() { return held; },
    turn,
    /** Once per frame: the brick under the pointer notices it; the outline follows the hand. */
    update(dt) {
      if (mouse && brushed && !held) {
        brushed = false;
        const hit = find(mouse[0], mouse[1], false), brick = hit?.brick ?? null;
        if (brick !== over) { over = brick; canvas.style.cursor = brick ? 'grab' : ''; if (brick) bricks.nudge(brick); }
      }
      glow += ((held ? 1 : 0) - glow) * (1 - Math.exp(-(held ? 16 : 9) * dt));
      values.uGhostAt[1] = glow < 0.01 ? 0 : glow;
      if (held && spot) {
        values.uGhost.set([spot.x, spot.z, spot.x + held.w, spot.z + held.d]);
        values.uGhostAt[0] = spot.y * BRICK;
        values.uHeld.set([held.px, held.pz, held.w / 2, held.d / 2]);
        values.uHeldAt.set([Math.cos(held.yaw), Math.sin(held.yaw), held.py]);
      }
      values.uHeldAt[3] = held ? 0.55 : 0;
    },
  };
}
