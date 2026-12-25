// The archive: where every window is, how it is turned, and where the viewer stands.
// No drawing here, only places and motion. Depth runs away from the viewer; one unit across is
// the same on every screen, because lengths are measured against the area of the screen.

import { wide, tall, ON_THE_WALL } from './places.js';

const LENS = 0.41;   // half of what a square screen sees, at depth 1
const FOCUS = 7;     // sharp here
const FAR = 41;      // beyond this there is only white
const NEAR = 0.8;
const LENGTH = 40;   // from one picture to the next
const { min, max, abs, sin, cos, exp, sqrt, atan2, hypot, tanh, PI } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const ramp = (a, b, x) => { const k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); }; // a may be the larger one

/** Something with weight that wants to be elsewhere. Exact for any time step. */
const weight = (x = 0) => ({ x, v: 0 });
function pull(s, to, speed, dt) {
  const away = s.x - to, b = s.v + speed * away, e = exp(-speed * dt);
  s.x = to + (away + b * dt) * e;
  s.v = (s.v - speed * b * dt) * e;
}
function settle(s, to) { s.x = to; s.v = 0; }

/** `worlds`: name and `wakes` of each. `still`: for people who want no motion. */
export function createArchive(worlds, { still = false } = {}) {
  const view = { w: 1, h: 1, unit: 1, tx: 1, ty: 1, tall: false };
  const heart = { u: 0, v: 0 };
  const zone = { u: 0, v: 0, w: 0, h: 0, now: null };       // the type: no window may cover it
  const pointer = { u: 0, v: 0, on: false, x: weight(), y: weight() };
  const travel = weight();                                  // how far one has drifted
  const drift = { reach: 0, home: 0, rest: 1 };              // where to, the last picture one stood in, seconds since a push
  const listen = weight(), gather = weight(), flight = weight();
  const camera = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, ox: 0, oy: 0, focus: FOCUS };
  let hovered = null, chosen = null, gathered = false, flying = false, time = 0, layout = null, cells = [];

  const windows = worlds.flatMap(({ name }, world) => [0, 1, 2, 3].map((copy) => ({
    name, copy, first: world, world, seed: 0.5, clock: 30 + world * 7.3 + copy * 19.1,
    a: 0, b: 0, from: 20, z: 20, w: 1, h: 1, yaw: 0, home: 0.5, leaves: 1, // where it hangs
    hover: weight(), wake: weight(), turn: weight(), nod: weight(), wall: weight(), stir: 0,
    cell: { on: false, x: 0, y: 0, w: 1, h: 1, wait: 0 },
    // worked out anew for every picture
    pose: { x: 0, y: 0, z: 0, w: 1, h: 1, yaw: 0, pitch: 0 },
    right: new Float32Array(4), up: new Float32Array(4), centre: new Float32Array(4),
    eye: new Float32Array(3), shift: new Float32Array(2), size: new Float32Array(2),
    spread: 0, halo: 0, shine: 0, soft: 0, fog: 0, depth: 0, seen: false, corners: new Float32Array(8),
  })));
  const order = windows.slice();

  // ---- home

  function hang() {
    const used = {};
    layout = view.tall ? tall : wide;
    [heart.u, heart.v] = layout.heart;
    for (const w of windows) w.hangs = false;
    for (const [name, u, v, z, size, ratio, turn, seed] of layout.list) {
      const w = windows.find((o) => o.name === name && o.copy === (used[name] ?? 0));
      used[name] = (used[name] ?? 0) + 1;
      const s = size * z * LENS * 2;
      w.hangs = true;
      w.row = turn === ON_THE_WALL;
      w.a = (u - heart.u) * z; w.b = (v - heart.v) * z; w.from = z;
      w.w = s * sqrt(ratio); w.h = s / sqrt(ratio);
      w.yaw = turn * PI / 180; w.home = seed;
    }
    // the others only join in for the wall
    let i = 0;
    for (const w of windows) if (!w.hangs) { w.a = (i++ % 5 - 2) * 9; w.b = 70; w.from = 34; w.w = w.h = 2; w.yaw = 0; w.home = 0.3; }
    for (const w of windows) { // how near it comes before it leaves the screen
      const side = w.w / 2 / view.tx, over = w.h / 2 / view.ty;
      w.leaves = max(NEAR, (w.a - side) / (1.2 - heart.u), (-w.a - side) / (1.2 + heart.u), (w.b - over) / (1.2 - heart.v), (-w.b - over) / (1.2 + heart.v));
    }
  }

  /** The archive has no end: what has left the picture hangs further on in the next one, and shows another world. */
  function advance(w) {
    const round = Math.ceil((travel.x + w.leaves - w.from) / LENGTH), n = worlds.length;
    w.z = w.from + round * LENGTH - travel.x;
    w.world = (((w.first + round * 5) % n) + n) % n;
    w.seed = (w.home + round * 0.37 + 100) % 1;
  }

  /** After a push one always comes to rest in a composed picture, never between two. */
  function land() {
    const far = (drift.reach - drift.home) / LENGTH, steps = abs(far) < 0.05 ? 0 : Math.sign(far) * max(1, Math.round(abs(far)));
    drift.home += steps * LENGTH;
    drift.reach = drift.home;
  }

  // ---- the wall

  /** An even grid over the whole screen, as wide as the type allows: `gap` stays free. All in pixels. */
  function buildWall({ margin, gap, space }) {
    const { w: W, h: H } = view;
    let best = null;
    for (let rows = 2; rows <= 12; rows++) {
      const size = (H - 2 * margin + space) / rows - space;
      for (let cols = 2; cols <= 16; cols++) {
        const wide_ = (W - 2 * margin + space) / cols - space, ratio = wide_ / size;
        if (ratio < 0.72 || ratio > 1.3) continue;
        const cells = [];
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
          const x = margin + c * (wide_ + space), y = margin + r * (size + space);
          if (x < gap.right && x + wide_ > gap.left && y < gap.bottom && y + size > gap.top) continue;
          cells.push([x, y, wide_, size, c, r]);
        }
        const score = cells.length > windows.length ? -1 : cells.length - abs(Math.log(ratio)) * 14;
        if (!best || score > best.score) best = { score, cells };
      }
    }
    cells = best?.score > 0 ? best.cells : [];
    if (gathered) assign();
  }

  /** From night to snow, column by column: hung again, the archive is in order. */
  function assign() {
    const sorted = windows.slice().sort((a, b) => a.world - b.world || a.seed - b.seed);
    const skip = sorted.length / max(1, cells.length), k = 2 * LENS * FOCUS / view.unit;
    for (const w of windows) w.cell.on = false;
    cells.forEach(([x, y, cw, ch, c, r], i) => {
      const { cell } = sorted[min(sorted.length - 1, Math.floor(i * skip))];
      cell.on = true;
      cell.x = ((x + cw / 2) / view.w * 2 - 1) * view.tx * FOCUS; cell.y = (1 - (y + ch / 2) / view.h * 2) * view.ty * FOCUS;
      cell.w = cw * k; cell.h = ch * k; cell.wait = 0.05 + c * 0.035 + r * 0.05;
    });
    let rest = 0;
    for (const w of windows) if (!w.cell.on) w.cell.wait = 0.02 * rest++;
  }

  // ---- every picture

  function poseOf(w) {
    const p = w.pose;
    // home, moved aside where the type stands
    let u = heart.u + w.a / w.z, v = heart.v + w.b / w.z + (w.row ? max(0, zone.v + zone.h + 0.03) : 0);
    {
      const ru = zone.w + w.w * abs(cos(w.yaw)) / 2 / (w.z * view.tx), rv = zone.h + w.h / 2 / (w.z * view.ty);
      const m = max(abs(u - zone.u) / ru, abs(v - zone.v) / rv, 0.12);
      if (m < 1) { u = zone.u + (u - zone.u) / m; v = zone.v + (v - zone.v) / m; }
    }
    p.x = u * w.z * view.tx; p.y = v * w.z * view.ty; p.z = w.z; p.w = w.w; p.h = w.h; p.yaw = w.yaw; p.pitch = 0;

    // listening: it faces the line that is being written
    if (listen.x > 0.001) {
      const close = listen.x * (1 - ramp(9, 24, w.z)) * 0.7;
      const tx = zone.u * 2.4 * view.tx - p.x, ty = zone.v * 2.4 * view.ty - p.y, tz = max(1.2, p.z - 2.4);
      p.yaw = mix(p.yaw, max(-0.85, min(0.85, atan2(tx, tz))), close);
      p.pitch = mix(p.pitch, max(-0.4, min(0.4, atan2(ty, tz))), close * 0.3);
    }
    // the wall
    const g = w.wall.x;
    if (g > 0.0005) {
      const c = w.cell;
      if (c.on) {
        p.x = mix(p.x, c.x, g); p.y = mix(p.y, c.y, g); p.z = mix(p.z, FOCUS, g);
        p.w = mix(p.w, c.w, g); p.h = mix(p.h, c.h, g);
        p.yaw *= 1 - g; p.pitch *= 1 - g;
      } else { p.z += g * 9; p.x *= 1 + g * 0.5; p.y *= 1 + g * 0.5; }
    }
    // under the pointer: nearer, and turned towards it
    const k = 1 - 0.09 * w.hover.x;
    p.x *= k; p.y *= k; p.z *= k;
    p.yaw += w.turn.x; p.pitch += w.nod.x;
  }

  function fogAt(z) { return z < 7 ? 0 : max(1 - exp(-(((z - 7) / 24) ** 1.5)), ramp(FAR - 9, FAR - 1, z)); }

  function fly() {
    camera.x = camera.y = camera.z = camera.yaw = camera.pitch = 0;
    camera.focus = FOCUS;
    const f = flight.x;
    if (!chosen || f < 0.0005) return;
    const p = chosen.pose;
    // the opening takes the shape of the screen
    const ratio = view.tx / view.ty, h = max(p.h, p.w / ratio), k = ramp(0.1, 0.95, f);
    p.h = mix(p.h, h, k); p.w = mix(p.w, h * ratio, k);
    const from = hypot(p.x, p.y, p.z), to = p.h / 2 / view.ty * 0.86, far = from * (to / from) ** f;
    const nx = sin(p.yaw) * cos(p.pitch), ny = sin(p.pitch), nz = -cos(p.yaw) * cos(p.pitch);
    let dx = mix(-p.x / from, nx, f), dy = mix(-p.y / from, ny, f), dz = mix(-p.z / from, nz, f);
    const l = hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    camera.x = p.x + dx * far; camera.y = p.y + dy * far; camera.z = p.z + dz * far;
    const sx = p.x / p.z * (1 - f) , sy = p.y / p.z * (1 - f);
    camera.yaw = atan2(-dx, -dz) - atan2(sx, 1);
    camera.pitch = atan2(-dy, hypot(dx, dz)) - atan2(sy, hypot(sx, 1));
    camera.focus = mix(FOCUS, far, f);
  }

  // The viewer and one window at a time, taken apart into directions. Shared, so that nothing is made anew per picture.
  let cy, sy, cp, sp;                              // the viewer's turn
  let rx, rz, ux, uy, uz, nx, ny, nz, unit;        // the window's right, up, and out of the wall

  function face() { cy = cos(camera.yaw); sy = sin(camera.yaw); cp = cos(camera.pitch); sp = sin(camera.pitch); }

  /** A direction or, with `at` 1, a place: into what the viewer sees. */
  function seen(out, x, y, z, at) {
    const X = x * cy - z * sy, D = x * sy + z * cy, Y = y * cp - D * sp, Z = y * sp + D * cp;
    out[0] = (X - at * camera.ox + camera.ox * Z / camera.focus) / view.tx;
    out[1] = (Y - at * camera.oy + camera.oy * Z / camera.focus) / view.ty;
    out[2] = 0; out[3] = Z;
  }

  /** Where the viewer is, as seen from the window. */
  function look(eye, x, y, z) {
    eye[0] = (x * rx + z * rz) / unit;
    eye[1] = (x * ux + y * uy + z * uz) / unit;
    eye[2] = max(0.02, (x * nx + y * ny + z * nz) / unit);
  }

  function project(w) {
    const p = w.pose, c = camera, eye = w.eye;
    const wy = cos(p.yaw), ws = sin(p.yaw), wp = cos(p.pitch), wq = sin(p.pitch);
    unit = sqrt(p.w * p.h);
    rx = wy; rz = ws; ux = -wq * ws; uy = wp; uz = wq * wy; nx = wp * ws; ny = wq; nz = -wp * wy;
    seen(w.right, rx * unit, 0, rz * unit, 0);
    seen(w.up, ux * unit, uy * unit, uz * unit, 0);
    seen(w.centre, p.x - c.x, p.y - c.y, p.z - c.z, 1);
    w.depth = w.centre[3];
    w.size[0] = p.w / unit / 2; w.size[1] = p.h / unit / 2;

    const mine = w === chosen ? flight.x : 0, hung = w.cell.on ? w.wall.x : 0;
    look(eye, -p.x, -p.y, -p.z);
    const hx = eye[0] / eye[2] * (1 - mine), hy = eye[1] / eye[2] * (1 - mine);
    look(eye, c.x + cy * c.ox - sy * sp * c.oy - p.x, c.y + cp * c.oy - p.y, c.z - sy * c.ox - cy * sp * c.oy - p.z);
    const higher = view.tall ? 0.05 : min(0.05, max(0.01, ((zone.v + zone.h) * w.size[1] * 1.55 + 0.055) / 1.9));
    // The composition stays centred for somebody who stands still; from there the view slides for real.
    w.shift[0] = 0.34 * tanh(-4.4 * (eye[0] / eye[2] - hx + 0.10 * tanh(hx / 0.3))) - (view.tall ? 0 : 0.08) * mine; // inside, the subject stands beside the type
    w.shift[1] = 0.34 * tanh(-4.4 * (eye[1] / eye[2] - hy + 0.05 * tanh(hy / 0.3))) - higher * mine; // and its horizon no lower than the name
    w.spread = min(0.35, 0.35 / eye[2]);

    // light falls out into the white, a hand's breadth around every window; large ones shine more
    w.halo = min(0.9, 1.05 / unit);
    w.shine = (0.21 * ramp(0.4, 2.8, unit) * ramp(17, 8, w.depth) + 0.03) * (1 - flight.x);

    const z = max(0.3, w.depth);
    w.soft = z < 5.4 ? 0.05 * (1 / z - 1 / 5.4) * 2 * LENS * z / unit * (1 - flight.x) * (1 - hung) : 0;
    w.fog = fogAt(z) * (1 - mine);
    if (!w.cell.on) w.fog = max(w.fog, ramp(0.1, 0.8, w.wall.x));

    // corners on the screen, for the pointer and to leave out what cannot be seen
    let l = 9, r = -9, b = 9, t = -9, ahead = w.centre[3] > 0.05;
    const reach = w === chosen ? 0 : w.halo * 0.8, mx = w.size[0] + w.soft * 1.2, my = w.size[1] + w.soft * 1.2;
    for (let i = 0; i < 4; i++) {
      const sx = i === 0 || i === 3 ? -mx : mx, sy_ = i < 2 ? -my : my;
      const q = w.centre[3] + w.right[3] * sx + w.up[3] * sy_;
      if (q < 0.03) { ahead = ahead && w === chosen; continue; }
      const x = (w.centre[0] + w.right[0] * sx + w.up[0] * sy_) / q, y = (w.centre[1] + w.right[1] * sx + w.up[1] * sy_) / q;
      w.corners[i * 2] = x; w.corners[i * 2 + 1] = y;
      l = min(l, x); r = max(r, x); b = min(b, y); t = max(t, y);
    }
    const px = reach * unit / (z * view.tx), py = reach * unit / (z * view.ty);
    w.seen = ahead && r + px > -1 && l - px < 1 && t + py > -1 && b - py < 1 && w.fog < 0.995;
  }

  function hit(w, u, v) {
    const c = w.corners;
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, s = (c[j * 2] - c[i * 2]) * (v - c[i * 2 + 1]) - (c[j * 2 + 1] - c[i * 2 + 1]) * (u - c[i * 2]);
      if (sign && s * sign < 0) return false;
      sign = s || sign;
    }
    return true;
  }

  function step(dt) {
    time += dt;
    const calm = still ? 0 : 1;
    // the viewer sways a little by themselves and leans towards the pointer
    pull(pointer.x, (pointer.on ? pointer.u : 0) * calm + 0.16 * calm * sin(time * 0.13), 3.4, dt);
    pull(pointer.y, (pointer.on ? pointer.v : 0) * calm + 0.14 * calm * sin(time * 0.097 + 1), 3.4, dt);
    pull(listen, listen.to ?? 0, 4, dt);
    pull(flight, flying ? 1 : 0, flying ? 3.0 : 3.6, dt);
    if (!flying && flight.x < 0.002) chosen = null;

    drift.rest += dt;
    if (drift.rest > 0.16 && drift.reach !== drift.home) land();
    pull(travel, drift.reach, drift.rest > 0.16 ? 2.1 : 5, dt);
    for (const w of windows) advance(w);

    for (const w of windows) {
      const on = w === hovered && !flying ? 1 : 0;
      pull(w.hover, on, on ? 7 : 4.5, dt);
      w.stir *= exp(-1.1 * dt);
      pull(w.wake, max(on, w === chosen && flying ? 0.45 : 0, min(1, w.stir)), 3, dt);
      let tu = 0, tv = 0;
      if (on) {
        const cu = w.centre[0] / w.centre[3], cv = w.centre[1] / w.centre[3];
        tu = max(-1, min(1, (pointer.u - cu) * view.tx * w.depth / w.pose.w * 2));
        tv = max(-1, min(1, (pointer.v - cv) * view.ty * w.depth / w.pose.h * 2));
      }
      pull(w.turn, tu * 0.30, 6, dt);
      pull(w.nod, tv * -0.20, 6, dt);
      if (w.cell.wait > 0 && w.cell.next !== gathered) w.cell.next = gathered, w.cell.left = w.cell.wait * (gathered ? 1 : 0.7);
      if (w.cell.left > 0) w.cell.left -= dt; else pull(w.wall, gathered ? 1 : 0, gathered ? 4.6 : 2.6, dt);
      w.clock += dt * (still ? 0.25 : 1) * (1 + w.wake.x * worlds[w.world].wakes);
    }
  }

  /** Everything for the next picture. Returns the windows, farthest first; `seen` says which to draw. */
  function picture() {
    const amount = 0.062;
    for (const w of windows) poseOf(w);
    fly();
    camera.ox = pointer.x.x * amount * camera.focus; camera.oy = pointer.y.x * amount * 0.7 * camera.focus;
    face();
    for (const w of windows) project(w);
    if (chosen && flight.x > 0.985) for (const w of windows) w.seen = w === chosen;
    for (let i = 1; i < order.length; i++) { // nearly sorted already
      const w = order[i];
      let j = i - 1;
      while (j >= 0 && order[j].depth < w.depth) { order[j + 1] = order[j]; j--; }
      order[j + 1] = w;
    }
    return order;
  }

  return {
    windows, view, zone, step, picture, buildWall,
    get flight() { return flight.x; },
    get chosen() { return chosen; },
    get gathered() { return gathered; },
    get busy() { return flying || flight.x > 0.02; },
    /** Has the viewer decided to be in a world? */
    get inside() { return flying; },

    resize(w, h) {
      const ratio = w / h;
      Object.assign(view, { w, h, unit: sqrt(w * h), tx: LENS * sqrt(ratio), ty: LENS / sqrt(ratio), tall: ratio < 0.9 });
      hang();
    },
    /** The rectangle of the type, in pixels. */
    keepFree(left, top, right, bottom) {
      zone.u = (left + right) / view.w - 1; zone.v = 1 - (top + bottom) / view.h;
      zone.w = (right - left) / view.w; zone.h = (bottom - top) / view.h;
    },
    point(u, v) { pointer.u = u; pointer.v = v; pointer.on = true; },
    leave() { pointer.on = false; hovered = null; },
    /** The window at a place on the screen, the nearest first. */
    at(u, v) {
      if (flying) return null;
      for (let i = order.length - 1; i >= 0; i--) if (order[i].seen && order[i].fog < 0.8 && hit(order[i], u, v)) return order[i];
      return null;
    },
    hover(w) { hovered = w; },
    /** Drift on, in units of depth, or back. */
    push(amount) {
      drift.reach = max(travel.x - LENGTH * 0.8, min(travel.x + LENGTH * 0.8, drift.reach + amount));
      drift.rest = 0;
    },
    /** To the next picture, or the one before. */
    turn(steps) { drift.home += steps * LENGTH; drift.reach = drift.home; drift.rest = 1; },
    listen(on) { listen.to = on && !still ? 1 : 0; },
    stir() { // a key was pressed: the worlds nearby feel it
      for (const w of windows) w.stir = min(1, w.stir + 0.45 * exp(-3 * hypot(w.centre[0] / w.centre[3] - zone.u, w.centre[1] / w.centre[3] - zone.v)));
    },
    enter(w) { if (flying) return; chosen = w; flying = true; hovered = null; },
    comeBack() { flying = false; },
    gather(on) { if (on && !gathered) assign(); gathered = on; },
    /** Without motion: be there at once. */
    jump() {
      settle(flight, flying ? 1 : 0); settle(listen, listen.to ?? 0); settle(travel, drift.reach);
      for (const w of windows) advance(w);
      for (const w of windows) settle(w.wall, gathered ? 1 : 0);
      if (!flying) chosen = null;
    },
  };
}
