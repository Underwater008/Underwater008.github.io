// The bricks and how they move. Every brick rests on the highest thing below it, that is all the
// physics there is: the rest is falling, springing and a short squash when plastic meets plastic.

import { BRICK } from './shapes.js';

const GRAVITY = 95;
const REST = 0, FALL = 1, HELD = 2, ARC = 3, WAIT = 4;

export function createBricks({ grid, boxes, studs, onClick }) {
  let all = [], busy = true;
  let boxData = new Float32Array(320 * 20), studData = new Float32Array(1600 * 16);

  const home = (b) => [b.x + b.w / 2, b.y * BRICK, b.z + b.d / 2];

  function add(spec) {
    const [px, py, pz] = home(spec);
    const b = {
      letter: -1, row: 0, glyph: -1, seed: Math.random(), ...spec, mode: REST, wait: 0,
      px, py, pz, vx: 0, vy: 0, vz: 0, yaw: 0, spin: 0, tiltX: 0, tiltZ: 0, leanX: 0, leanZ: 0, squash: 0, press: 0, shown: false, arc: null, gone: false,
    };
    all.push(b);
    grid.put(b);
    return b;
  }
  function show(b) { if (!b.shown) { b.shown = true; grid.show(b); } }
  function hide(b) { if (b.shown) { b.shown = false; grid.hide(b); } }

  /** Falls onto its place from `height` above it, after `wait` seconds. */
  function rain(b, height, wait, speed = 0) {
    hide(b);
    [b.px, b.py, b.pz] = home(b);
    b.py += height; b.vy = -speed;
    b.tiltX = b.leanX = (b.seed - 0.5) * 1.1; b.tiltZ = b.leanZ = (b.seed * 7 % 1 - 0.5) * 1.1;
    b.mode = WAIT; b.wait = wait; b.then = FALL;
    busy = true;
  }

  /** Jumps along an arc to its place (or to `to`), turning on the way. */
  function leap(b, { high, time, wait = 0, flips = 0, turn = 0, to = null, leave = false }) {
    hide(b);
    b.mode = WAIT; b.wait = wait; b.then = ARC;
    b.arc = { high, time, t: 0, flips, turn, to: to ?? home(b), from: null, leave };
    busy = true;
  }

  function land(b, force) {
    [b.px, b.py, b.pz] = home(b);
    b.vx = b.vy = b.vz = 0;
    b.mode = REST;
    b.press = Math.min(force * 0.16, 7);
    show(b);
    onClick(Math.min(force / 45, 1), b);
  }

  /** Whatever has nothing below it any more drops, lower ones first. */
  function settle() {
    let wait = 0.02;
    for (const b of [...all].sort((a, c) => a.y - c.y)) {
      if (b.mode === HELD || b.gone) continue;
      const y = grid.rest(b.x, b.z, b.w, b.d, b.y);
      if (y >= b.y) continue;
      grid.take(b); hide(b);
      b.y = y;
      grid.put(b);
      if (b.mode === REST) { b.mode = WAIT; b.then = FALL; b.wait = wait += 0.018; b.vy = 0; }
      busy = true;
    }
  }

  function step(b, dt) {
    if (b.mode === WAIT) {
      if ((b.wait -= dt) > 0) return true;
      b.mode = b.then;
    }
    if (b.mode === FALL) {
      const x = b.x + b.w / 2, y = b.y * BRICK, z = b.z + b.d / 2, near = 1 - Math.exp(-24 * dt), calm = Math.exp(-(b.py - y < 6 ? 16 : 1.5) * dt);
      b.vy -= GRAVITY * dt;
      b.py += b.vy * dt;
      b.px += (x - b.px) * near; b.pz += (z - b.pz) * near;
      b.tiltX *= calm; b.tiltZ *= calm;
      if (b.py <= y) { b.tiltX = b.tiltZ = 0; land(b, -b.vy); }
    } else if (b.mode === ARC) {
      const a = b.arc;
      a.from ??= [b.px, b.py, b.pz];
      a.t = Math.min(1, a.t + dt / a.time);
      const u = a.t;
      b.px = a.from[0] + (a.to[0] - a.from[0]) * u;
      b.pz = a.from[2] + (a.to[2] - a.from[2]) * u;
      b.py = a.from[1] + (a.to[1] - a.from[1]) * u + 4 * a.high * u * (1 - u);
      const s = u * u * (3 - 2 * u);
      b.tiltX = -a.flips * Math.PI * 2 * s; b.yaw = a.turn * (1 - s);
      if (u >= 1) {
        b.tiltX = b.yaw = 0;
        if (a.leave) b.gone = true; else land(b, 4 * a.high / a.time);
      }
    } else if (b.mode === HELD) {
      const k = 420, c = 29;
      b.vx += ((b.toX - b.px) * k - b.vx * c) * dt; b.vy += ((b.toY - b.py) * k - b.vy * c) * dt; b.vz += ((b.toZ - b.pz) * k - b.vz * c) * dt;
      b.px += b.vx * dt; b.py += b.vy * dt; b.pz += b.vz * dt;
      const lean = 1 - Math.exp(-14 * dt), limit = (v) => Math.max(-0.5, Math.min(0.5, v));
      b.tiltZ += (limit(-b.vx * 0.012) + 0.05 - b.tiltZ) * lean; b.tiltX += (limit(b.vz * 0.012) + 0.07 - b.tiltX) * lean;
    }
    if (b.mode !== ARC && b.yaw) { b.yaw *= Math.exp(-17 * dt); if (Math.abs(b.yaw) < 0.002) b.yaw = 0; }
    // plastic gives a little and comes straight back
    b.press += (-900 * b.squash - 34 * b.press) * dt;
    b.squash += b.press * dt;
    if (b.mode === REST && Math.abs(b.press) < 0.02 && Math.abs(b.squash) < 0.0006) b.press = b.squash = 0;
    return b.mode !== REST || b.squash !== 0 || b.press !== 0 || b.yaw !== 0;
  }

  const m = new Float64Array(9), at = new Float64Array(3);
  /** The rows of the matrix: turned, tilted, pressed flat around the underside. */
  function place(out, o, b, lx, ly, lz) {
    const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), cx = Math.cos(b.tiltX), sx = Math.sin(b.tiltX), cz = Math.cos(b.tiltZ), sz = Math.sin(b.tiltZ);
    const tall = 1 - b.squash, wide = 1 + b.squash * 0.35;
    m[0] = cy * cz + sy * sx * sz; m[1] = -cy * sz + sy * sx * cz; m[2] = sy * cx;
    m[3] = cx * sz; m[4] = cx * cz; m[5] = -sx;
    m[6] = -sy * cz + cy * sx * sz; m[7] = sy * sz + cy * sx * cz; m[8] = cy * cx;
    at[0] = b.px; at[1] = b.py + BRICK / 2 * tall; at[2] = b.pz;
    for (let r = 0; r < 3; r++) {
      const a = m[r * 3] * wide, c = m[r * 3 + 1] * tall, d = m[r * 3 + 2] * wide;
      out[o + r * 4] = a; out[o + r * 4 + 1] = c; out[o + r * 4 + 2] = d;
      out[o + r * 4 + 3] = at[r] + a * lx + c * ly + d * lz;
    }
  }

  function write() {
    let nb = 0, ns = 0;
    if (all.length * 20 > boxData.length) boxData = new Float32Array(all.length * 40);
    for (const b of all) {
      if (b.mode === WAIT && b.then === FALL && b.py > b.y * BRICK + 3) continue; // still above the picture
      const o = nb++ * 20;
      place(boxData, o, b, 0, 0, 0);
      boxData[o + 12] = b.w / 2 - 0.012; boxData[o + 13] = BRICK / 2 - 0.003; boxData[o + 14] = b.d / 2 - 0.012; boxData[o + 15] = b.seed;
      boxData[o + 16] = b.color[0]; boxData[o + 17] = b.color[1]; boxData[o + 18] = b.color[2]; boxData[o + 19] = b.glyph;
      for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
        const above = b.mode === REST && grid.get(b.x + i, b.y + 1, b.z + j);
        if (above && above.mode === REST) continue;
        if ((ns + 1) * 16 > studData.length) { const more = new Float32Array(studData.length * 2); more.set(studData); studData = more; }
        const s = ns++ * 16;
        place(studData, s, b, i + 0.5 - b.w / 2, BRICK / 2 - 0.003, j + 0.5 - b.d / 2);
        studData[s + 12] = b.color[0]; studData[s + 13] = b.color[1]; studData[s + 14] = b.color[2]; studData[s + 15] = 1;
      }
    }
    boxes.fill(boxData, nb);
    studs.fill(studData, ns);
  }

  return {
    get all() { return all; },
    add, rain, leap, settle,
    clear() { all = []; grid.clear(); busy = true; },
    /** Moves everything on by dt seconds. True if anything moved. */
    update(dt) {
      if (!busy) return false;
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      let left = false;
      busy = false;
      for (const b of all) {
        let moving = false;
        for (let i = 0; i < steps && !b.gone; i++) moving = step(b, dt / steps);
        busy ||= moving;
        left ||= b.gone;
      }
      if (left) {
        for (const b of all) if (b.gone) { grid.take(b); hide(b); }
        all = all.filter((b) => !b.gone);
      }
      write();
      return true;
    },
    remove(b) { b.gone = true; busy = true; },
    /** Simply stands where it belongs. */
    settleAt(b) { [b.px, b.py, b.pz] = home(b); b.mode = REST; b.tiltX = b.tiltZ = b.yaw = 0; show(b); busy = true; },
    /** Does anything stand on it? */
    covered(b) {
      for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) if (grid.get(b.x + i, b.y + 1, b.z + j)) return true;
      return false;
    },
    /** The pointer brushes past. */
    nudge(b) { if (b.mode === REST && !b.squash) { b.press = 2.6; busy = true; } },
    /** Makes room for b: whatever stands in its place hops to the front. */
    clearOut(b) {
      for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
        const other = grid.get(b.x + i, b.y, b.z + j);
        if (!other || other === b) continue;
        grid.take(other);
        other.z = 9 + Math.floor(other.seed * 4); other.x += Math.floor(other.seed * 7) - 3;
        other.y = grid.rest(other.x, other.z, other.w, other.d);
        grid.put(other);
        this.leap(other, { high: 4, time: 0.6 });
      }
    },
    lift(b) { grid.take(b); hide(b); b.mode = HELD; b.vx = b.vz = 0; b.vy = 14; [b.toX, b.toY, b.toZ] = [b.px, b.py + 1, b.pz]; busy = true; settle(); },
    /** Lets go: it belongs to (x, y, z) from now on and falls there. */
    drop(b, x, y, z) { Object.assign(b, { x, y, z, mode: FALL, vy: Math.min(b.vy, 0) }); grid.put(b); busy = true; },
    /** A quarter turn, in the hand or on the ground; `level`: only if it stays as high as it is. */
    turn(b, level = false) {
      if (b.mode === HELD) { [b.w, b.d] = [b.d, b.w]; b.yaw += Math.PI / 2; busy = true; return; }
      if (b.mode !== REST) return;
      const shift = Math.trunc((b.w - b.d) / 2), x = b.x + shift, z = b.z - shift;
      grid.take(b);
      const y = grid.rest(x, z, b.d, b.w);
      if (level && y !== b.y) { grid.put(b); return; }
      hide(b);
      Object.assign(b, { x, y, z, w: b.d, d: b.w });
      grid.put(b);
      leap(b, { high: 2.6, time: 0.46, turn: Math.PI / 2 });
      settle();
    },
    /** Letters stretch and click together again: the higher a brick, the higher it hops. */
    speak(who, strength, rows) {
      for (const b of all) {
        if (b.letter < 0 || !who(b) || b.mode !== REST || !b.shown) continue;
        b.vy = Math.sqrt(2 * GRAVITY * strength * (0.03 + ((b.y + 1) / rows) ** 1.7));
        b.py += 0.001;
        b.mode = FALL;
      }
      busy = true;
    },
  };
}
