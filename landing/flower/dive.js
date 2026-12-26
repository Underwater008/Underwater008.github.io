// The endless fall. The program runs at the pace of a pen; the camera follows it into the heart of every
// flower, where the next one, a twelfth of its size, is already growing. A hand can hurry both.
import { Plant, DISTANCE, STAMENS, lots, clamp, mix, smooth } from './plant.js';
import { STEPS } from './darkroom.js';
import { at, begin, kind, numbers, valueOf } from './program.js';

const SCALE = 12;             // one flower is so many times larger than the next
const CLOSEST = 1.9;          // a young flower is small: the camera comes so many times closer
const DEG = Math.PI / 180, golden = numbers.findIndex((it) => it.line === at.golden);

export function createDive(film, { onLine }) {
  const plants = new Map();           // level -> plant
  const ghosts = [];                  // what was there before, on its way out: { plant, level, light, rate }
  let words = '', base = 0;           // the program was called with these words when the camera was at level `base`
  let run = null, level = 0;          // the program, and the flower it is busy with
  let due = 0, total = 34;            // seconds the program may still use; petals of this flower
  let depth = 0, speed = 0;           // the camera: 0 in front of the first flower, 1 in front of the one in its heart
  let led = 0, waking = 1;            // which way a hand has pushed, or 0; how much of its own movement the fall has back
  let called = 0;                     // 1: the program has just been called anew, and the camera hurries to its flower
  let close = 0, closeV = 0;          // how close the camera stands, as a logarithm: 0 where a whole flower fits
  let hold = 0, held = false;         // seconds until the fall goes on; a hand is on the words or the numbers
  let calm = false, pushed = 0;       // nothing moves by itself; how far a hand has pushed all the same
  const arc = { on: 0, told: 0, k: 0 }; // from the k-th petal to the next: how white, how much of it is drawn
  const notes = [];                   // what is written on the flower: { kind, value, x, y, z, light, side }
  let noted = 0;
  const spot = new Float32Array(3);
  let crown = 1;                      // how far the stamens reach on the picture

  const plant = () => plants.get(level);
  const sizeOf = (l) => Math.pow(SCALE, depth - l);

  // --- the program runs -------------------------------------------------------

  /** How long the pen takes for the k-th petal: slowly at first, then they pour out, and the large ones take their time. */
  const seconds = (k) => .15 + 1.1 * Math.exp(-k * .8) * (level === base ? 1 : 0) + 1.9 * Math.pow(k / Math.max(1, total - 1), total / 4);

  function cost(line) {
    const k = Math.max(0, plant().count - 1);
    if (level === base && line > at.k && line <= at.rib && plant().count < 2) // the first steps are for reading along
      return line < at.t ? .12 / (1 + plant().count) : .007 + .08 * Math.exp(-plant().told[k] * .4);
    if (line === at.stamen) return 1.1 / STAMENS;
    if (line === at.s) return 0;
    if (line === at.rib) return seconds(k) * .58 / STEPS * .4;
    if (line === at.t || line === at.bend || line === at.half) return seconds(k) * .58 / STEPS * .2;
    if (line === at.turn) return seconds(k + 1) * .27;
    if (line > at.k && line < at.t || line === at.k) return seconds(k + 1) * .05;
    return kind[line] === 'const' || kind[line] === 'call' ? (level > base ? .07 : .16) : 0;
  }

  /** One line of the program happens. */
  function happen([line, value], delay = 0) {
    onLine(line, value, line === at.flower ? value : level - base, delay > 0);
    if (line === at.flower) {
      level = value + base;
      vanish(level, 1.6);
      for (const l of plants.keys()) if (l < level - 1) plants.delete(l);
      plants.set(level, new Plant(words, value));
    } else if (line === at.petals) total = value;
    else if (typeof value === 'object') plant().take(value, delay, delay ? 0 : smooth(.2, .45, seconds(plant().count)));
    else if (line === at.turn && !delay) sweep();
    else if (line === at.heart) plant().done();
  }

  /** Without waiting for the pen: to the end of this flower. */
  function hurry() {
    const fresh = plant().shown;
    for (let ahead = .1; !plant().whole;) {
      const next = run.next().value;
      happen(next, ahead);
      if (next[0] === at.k && next[1] >= fresh) ahead += .035;
    }
    due = 0;
  }

  /** The finished flower of a level, as if it had been drawn long ago; the program stands at its last line. */
  function recall(l) {
    run = begin(words, l - base);
    level = l;
    happen(run.next().value);
    while (!plant().whole) happen(run.next().value);
    plant().settle();
    arc.on = 0; due = 0;
  }

  /** Without motion: the finished flower takes the place of the one before it, as one slide follows another. */
  function appear(l) {
    const light = plants.get(Math.round(depth))?.light ?? 1;
    if (light < 1) plants.clear();                    // still coming: only what comes is another one
    for (const other of [...plants.keys()]) vanish(other, 2.4);
    for (const ghost of ghosts) ghost.level += l - depth;
    depth = l; speed = pushed = 0; led = 0;
    recall(l);
    const it = plant();
    it.light = light < 1 ? light : 0;
    for (let k = 0; k < it.shown; k++) it.age[k] = 2 + (it.shown - k) * .4; // the numbers of the last petals stay
    arc.k = it.shown - 2; arc.told = 1; arc.on = it.shown > 1 ? 1 : 0;
  }

  // --- the camera -------------------------------------------------------------

  function vanish(l, rate) {
    const it = plants.get(l);
    if (!it) return;
    plants.delete(l);
    ghosts.push({ plant: it, level: l, light: it.light, rate });
  }

  function travel(dt) {
    const next = Math.round(depth + speed * .45 + led * .3), goal = led ? next : level;
    waking = Math.min(1, waking + dt / 2);
    speed += ((goal - depth) * (led ? 1.25 : mix(.62, 2.6, called)) * waking * waking - speed * (led ? 2.1 : mix(1.5, 3, called))) * dt;
    depth += speed * dt;
    if (Math.abs(goal - depth) < .02) called = 0;

    if (!led) return;
    // the program keeps up with the hand: what lies behind us is finished, and there is always a flower to climb out to
    while (depth > level + .06) { hurry(); happen(run.next().value); }
    const outer = Math.ceil(depth - .97);
    if (!plants.has(outer) && outer < level) {
      const [was, before] = [run, level];
      recall(outer);
      [run, level] = [was, before];
    }
    if (Math.abs(speed) > .04 || Math.abs(depth - next) > .03) return;
    led = 0;
    if (next < level) {
      for (const l of [...plants.keys()]) if (l > next) vanish(l, 2);
      recall(next);
    }
    hold = 2.5;
  }

  /** How close the camera may come to the flower of a level, for all of it to be seen. */
  function closeness(l) {
    const it = plants.get(l);
    if (!it) return 0;
    const { box } = it, wide = Math.max(box[0], box[1], box[2], box[3]) * .8; // the next petal will want as much on another side
    let all = CLOSEST;
    for (let i = 0; i < 4; i++) all = Math.min(all, room[i] / Math.max(wide, box[i]));
    return Math.log(Math.max(.8, all));
  }

  /** At the pollen first, and back as the petals come: sooner than they need the room. */
  function frame(dt) {
    const l = Math.floor(depth), goal = calm ? 0 : mix(closeness(l), closeness(l + 1), smooth(0, 1, depth - l)), back = goal < close;
    closeV += ((goal - close) * (back ? 4.4 : 1.7) - closeV * (back ? 4.2 : 2.6)) * dt;
    close += closeV * dt;
  }

  const room = new Float32Array(4).fill(1); // for the flower: right, up, left, down of its heart

  const api = {
    room,
    get zoom() { return Math.exp(close); },
    get depth() { return depth; },
    get level() { return level; },
    get calls() { return depth - base; }, // how deep the program is that belongs to what we see
    notes,
    get noted() { return noted; },
    set calm(to) { calm = to; if (run && to) appear(Math.round(depth)); },

    /** Start with a flower that is far grown. */
    open(text, share, t) {
      words = text;
      plants.clear(); ghosts.length = 0;
      level = base = 0; depth = speed = 0; led = 0; hold = 0;
      if (calm) { appear(0); plant().light = 1; return; }
      run = begin(words, 0);
      happen(run.next().value);
      while (plant().count < Math.floor(total * share)) happen(run.next().value);
      plant().settle();
      const it = plant();
      for (let k = 0; k < it.shown - 1; k++) it.age[k] = .25 + (it.shown - 2 - k) * .95;
      it.thin = it.wanted();
      while (it.told[it.shown - 1] < t * STEPS) happen(run.next().value);
      it.pen[it.shown - 1] = it.told[it.shown - 1];
      arc.k = it.shown - 2; arc.told = 1; arc.on = 1;
      due = 0;
      close = closeV = 0;
    },

    /** The words change while somebody writes, or a number under a hand: the same petals, led to new places. */
    change(text = words, angle = false) {
      const l = Math.round(depth), it = plants.get(l);
      if (text !== words) base = l;
      words = text;
      if (calm) return appear(l);
      for (const other of [...plants.keys()]) if (other !== l) vanish(other, 3);
      level = l; led = 0;
      if (!it) return recall(l);
      run = begin(words, l - base);
      it.name(words, l - base);
      it.again();
      onLine(at.flower, run.next().value[1], l - base);
      hurry();
      arc.on = angle ? 1 : 0; arc.k = it.count - 2; arc.told = 1; // the angle under the hand stands on the flower
    },

    /** Called anew: we fall into the heart of what is there, and the pen begins with the first petal. */
    grow(text) {
      const l = Math.round(depth);
      words = text;
      if (calm) { base = l; return appear(l); }
      for (const other of [...plants.keys()]) if (other !== l) vanish(other, 3);
      base = level = l + 1;
      run = begin(words, 0);
      due = hold = arc.on = led = 0; held = false;
      called = 1; waking = .45;
      happen(run.next().value);
    },

    /** Everything stays as it is while a hand is busy; afterwards the fall goes on. */
    hold(on, seconds = 3) { held = on; hold = seconds; },

    push(amount) {
      if (calm) { if (Math.abs(pushed += amount) > .35) appear(Math.round(depth) + Math.sign(pushed)); return; }
      speed = clamp(speed + amount, -1.7, 1.7); led = Math.sign(amount) || led; waking = 0; hold = Math.min(hold, .6); held = false;
    },

    jump(to) { led = Math.sign(to - depth); depth = to; speed = 0; travel(1e-4); },

    step(dt, hand) {
      for (let i = ghosts.length - 1; i >= 0; i--) if ((ghosts[i].light -= dt * ghosts[i].rate) <= 0) ghosts.splice(i, 1);
      if (calm) { plant().light = Math.min(1, plant().light + dt * 2); return; }
      travel(dt);
      frame(dt);
      if (hold > 0 && !held) hold -= dt;
      const wait = plant().whole && (held || hold > 0 || Math.abs(depth - level) > .3);
      if (!wait) due = Math.min(due + dt, .5);
      for (let guard = 6000; due > 0 && guard > 0; guard--) {
        const next = run.next().value;
        happen(next);
        if (next[0] === at.heart) { hold = 2.2; waking = 0; due = 0; break; }
        due -= cost(next[0]);
      }
      if (arc.on > 0) {
        const it = plant(), k = it.shown - 1;
        arc.told = Math.min(1, arc.told + dt / Math.max(.05, seconds(k + 1) * .3));
        arc.on = Math.max(0, arc.on - dt * (!held && (it.age[k] > .5 || it.whole) ? 1.4 : 0));
      }
      for (const [l, it] of plants) {
        if (hand && hand.near > .001 && l === Math.round(depth)) touch(it, sizeOf(l), hand, dt);
        it.step(dt);
      }
    },

    /** Fill the batches for one picture. */
    draw(time) {
      film.clear();
      noted = 0;
      const breath = calm ? 0 : 1;
      for (const { plant: it, level: l, light } of ghosts) draw(it, l, light * light * .8, 0, time * breath, breath);
      for (const [l, it] of plants) draw(it, l, it.light * it.light * (3 - 2 * it.light), 1, time * breath, breath);
      if (sizeOf(level) > .3) annotate(plant(), sizeOf(level));
    },
  };
  return api;

  // --- one flower on the picture --------------------------------------------------

  function draw(it, l, light, white, time, breath) {
    const s = sizeOf(l), log = Math.log(s), { cloth } = it;
    if (s < .03 || s > 15) return;
    const front = 1 - smooth(.1, 1.6, log) * .6;
    it.face(cloth.tilt * front * DEG, cloth.toward, cloth.roll + (depth - l) * .5 + time * .004);
    const near = smooth(Math.log(.03), Math.log(.09), log);
    const tissue = light * near * (1 - smooth(.12, 1.5, log)) ** 1.6, clearing = Math.pow(smooth(.1, 1.9, log), 1.4) * 1.05;
    const blur = smooth(Math.log(1.7), Math.log(7), log) * 2.6, gone = Math.min(.95, clearing * 2.4);
    it.stamens(film, 0, 0, s, light * mix(.3, .55, smooth(0, 12, it.shown)) * near * (1 - smooth(.3, .85, gone)), .0017 * Math.min(s, Math.pow(s, .4)), gone, time);
    const passing = smooth(.15, .9, log) * (1 - smooth(1.5, 2.4, log)) * Math.min(1, 20 / it.shown); // its veins stream past us, of many petals fewer each
    it.petals(film, 0, 0, s, tissue * .2, blur, clearing, calm ? 0 : white * smooth(Math.log(.06), Math.log(.4), log) * (1 - smooth(.25, 1, log)), light * passing * .2, time, breath);
    pollen(it, s, log, light * near);
  }

  function grain(x, y, z, r, angle, slim, ink, warm) {
    const o = film.grains.next(), d = film.grains.data;
    if (o < 0) return;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = angle; d[o + 5] = slim; d[o + 6] = ink; d[o + 7] = warm;
  }

  /** The heads of the stamens; in the fall they let go and stay behind as points of light in the dark. */
  function pollen(it, s, log, light) {
    const loose = smooth(.3, 1.5, log), away = 1 - smooth(1.9, 2.6, log), small = Math.min(s, Math.pow(s, .35)), all = Math.min(STAMENS, it.threads);
    for (let i = 0; i < all; i++) {
      const h = i * 3, l = i * 4, here = light * smooth(.06, .3, it.thread[h + 2]);
      if (here < .01) continue;
      const x = s * it.heads[h], y = s * it.heads[h + 1], z = s * it.heads[h + 2], angle = i * 2.4 + lots[l + 3], r = .007 * (.65 + .75 * lots[l]) * small;
      if (loose < 1) for (let k = 0; k < 2; k++) {
        const d = (k - .5) * r * .8;
        grain(x - Math.sin(angle) * d, y + Math.cos(angle) * d, z, r, angle, mix(.6, .8, loose), (.5 + .75 * lots[l + 2]) * here * (1 - loose), 1);
      }
      if (loose > 0) grain(x, y, z, mix(r, .0016 + .0036 * lots[l] ** 3, loose), 0, 1, (.9 + 1.3 * lots[l + 2]) * here * loose * away, .7);
    }
  }

  // --- white ink --------------------------------------------------------------------

  /** Between the last petal and the next: the arc of the golden angle. */
  function sweep() {
    const k = plant().count - 1;
    if (k < 0) { arc.on = 0; return; }
    arc.k = k; arc.told = 0; arc.on = smooth(.22, .5, seconds(k + 1));
  }

  /** From the space of a flower (away from the axis, angle around it, along it) to the picture. */
  function place(it, s, r, turn, z, out = spot, o = 0) {
    const m = it.matrix, x = Math.cos(turn) * r, y = Math.sin(turn) * r;
    out[o] = s * (m[0] * x + m[1] * y + m[2] * z); out[o + 1] = s * (m[3] * x + m[4] * y + m[5] * z); out[o + 2] = s * (m[6] * x + m[7] * y + m[8] * z);
  }

  /** A curve from the first point to the third, on its way to the second. */
  function stroke(it, s, r0, a0, z0, r1, a1, z1, r2, a2, z2, light, wide = 1.2) {
    const o = film.strokes.next(), d = film.strokes.data;
    if (o < 0) return;
    place(it, s, r0, a0, z0, d, o); d[o + 3] = wide;
    place(it, s, r1, a1, z1, d, o + 4); d[o + 7] = light;
    place(it, s, r2, a2, z2, d, o + 8); d[o + 11] = light;
  }

  /** side: 1 where the words stand outside of the place, -1 towards the heart. Among the stamens nobody could read them. */
  function note(kind, value, light, side = 1) {
    light *= smooth(.8, 1.1, Math.hypot(spot[0], spot[1]) / crown);
    if (light < .02) return;
    const it = notes[noted] ??= { x: 0, y: 0, z: 0 };
    noted++;
    it.kind = kind; it.value = value; it.light = light; it.side = side; it.x = spot[0]; it.y = spot[1]; it.z = spot[2];
  }

  function annotate(it, s) {
    const seen = smooth(.3, .8, s) * (1 - smooth(1.15, 1.8, s)) * it.light, last = it.shown - 1, { tips, nib } = it;
    if (seen < .02 || last < 0) return;
    crown = s * it.cloth.thread;

    const swept = valueOf(golden) * smooth(0, 1, arc.told), one = 1 / Math.exp(close); // ink keeps its size on the picture, however close the camera is
    if (arc.on > .01 && arc.k >= 0) { // from petal to petal
      const a0 = tips[arc.k * 3 + 2], tick = .03 * one, r = tips[arc.k * 3] + tick, z = tips[arc.k * 3 + 1], light = arc.on * seen * .8;
      const soon = smooth(.1, .25, it.age[arc.k]); // where the arc begins a number stands: it steps aside first
      const parts = 14, part = swept * DEG / parts;
      for (let i = 0; i < parts; i++) stroke(it, s, r, a0 + part * i, z, r / Math.cos(part / 2), a0 + part * (i + .5), z, r, a0 + part * (i + 1), z, light * mix(soon, 1, Math.min(1, i / 3)));
      for (let i = 0; i < 2; i++) { const a = a0 + swept * DEG * i; stroke(it, s, r - tick, a, z, r, a, z, r + tick, a, z, light * (i ? 1 : soon)); }
      const side = r > .45 * one ? -1 : 1; // a small arc has no room for it inside
      place(it, s, r + tick * side, a0 + swept * DEG / 2, z);
      note('golden', swept, light / .8 * Math.max(smooth(18, 40, swept), smooth(.6, 1, arc.told)), side); // once the arc is long enough to carry it
    }

    for (let k = last; k >= Math.max(0, last - 2); k--) { // counted
      const age = it.age[k], o = k * 3;
      if (age < 0 && k < last) continue;
      const own = k ? smooth(0, .2, age) : 1, before = Math.max(0, o - 3); // where the arc ended the pen is expected
      const gap = (k < arc.k ? .02 : mix(.02, .07, arc.on)) * one; // when the arc has gone, the number moves up to its petal
      place(it, s, mix(tips[before] + .085 * one, tips[o] + gap, own), tips[o + 2], mix(tips[before + 1], tips[o + 1], own));
      const behind = ((tips[o + 2] - tips[arc.k * 3 + 2]) / DEG % 360 + 360) % 360;
      const gone = k < arc.k ? arc.on * smooth(-8, 1, swept - behind) * smooth(.08, .04, Math.abs(tips[arc.k * 3] - tips[o] - .04)) : 0; // the arc passes over it
      note(k === last ? 'k' : 'count', k, seen * (1 - gone) * it.slow[k] * (age < 0 ? smooth(0, 4, it.pen[k]) : calm ? 1 : 1 - smooth(1.4, 3, age)));
    }

    const pen = it.pen[last];
    if (it.age[last] >= 0 || pen <= 0 || it.wait[last] > 0) return;
    const turn = tips[last * 3 + 2], a = turn + Math.atan2(nib[2], nib[0]), r = nib[0], z = nib[1], bend = nib[3];
    const light = seen * it.slow[last] * smooth(9, 13, pen) * (1 - smooth(21, 26, pen)) * .75;
    if (light > .02) { // how far the midrib is bent away from the axis
      const reach = .1 * one, half = .08 * one, whole = .16 * one, parts = 5, part = bend / parts;
      stroke(it, s, r, a, z, r, a, z + half, r, a, z + whole, light, 1);
      stroke(it, s, r, a, z, r + Math.sin(bend) * half, a, z + Math.cos(bend) * half, r + Math.sin(bend) * whole, a, z + Math.cos(bend) * whole, light, 1);
      for (let i = 0; i < parts; i++) {
        const b0 = part * i, b1 = b0 + part / 2, b2 = b0 + part, mid = reach / Math.cos(part / 2);
        stroke(it, s, r + Math.sin(b0) * reach, a, z + Math.cos(b0) * reach, r + Math.sin(b1) * mid, a, z + Math.cos(b1) * mid, r + Math.sin(b2) * reach, a, z + Math.cos(b2) * reach, light, 1);
      }
      place(it, s, r + Math.sin(bend * .5) * reach * 1.3, a, z + Math.cos(bend * .5) * reach * 1.3);
      let far = 0; // on other petals it could not be read
      for (let k = 0; k < last; k++) if (Math.cos(turn - tips[k * 3 + 2]) > .8) far = Math.max(far, tips[k * 3]);
      note('bend', at.bend, light / .75 * smooth(-.04, .08, r - far));
    }
    const o = film.points.next(), d = film.points.data;
    place(it, s, Math.hypot(nib[0], nib[2]), a, z, d, o);
    d[o + 3] = 2.6; d[o + 4] = seen; d[o + 5] = seen * .5;
  }

  /** A hand passes over: petals near it are pressed down and carried along, and swing back. */
  function touch(it, s, hand, dt) {
    const m = it.matrix, fast = Math.min(6, Math.hypot(hand.vx, hand.vy));
    for (let k = 0; k < it.shown; k++) {
      const a = it.turn[k], ca = Math.cos(a), sa = Math.sin(a), r = it.tips[k * 3] * .62, z = it.tips[k * 3 + 1] * .7;
      const x = s * (m[0] * ca * r + m[1] * sa * r + m[2] * z), y = s * (m[3] * ca * r + m[4] * sa * r + m[5] * z);
      const dx = hand.x - x, dy = hand.y - y, near = Math.exp(-(dx * dx + dy * dy) / (.09 * s * s + .015)) * hand.near;
      if (near < .004) continue;
      const tx = -(m[0] * sa - m[1] * ca), ty = -(m[3] * sa - m[4] * ca); // the way around the axis
      it.pressV[k] += near * (7 + fast * 12) * dt;
      it.pushV[k] += near * (hand.vx * tx + hand.vy * ty) * 9 * dt;
    }
  }
}
