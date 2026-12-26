// What the program has said so far, as a living thing. Every petal is a row of ribs; springs lead them to
// where the program wants them, a hand presses them down, and the pen and the film come after.
import { chance } from './pen.js';
import { STEPS } from './darkroom.js';

export const PETALS = 100, STAMENS = 144, RIBS = STEPS + 1;
export const DISTANCE = 2.7; // of the camera, in flowers
const YOUNG = .3;            // so far reach the stamens alone
const TAU = Math.PI * 2, DEG = Math.PI / 180;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// No petal is like the next, but the k-th is always itself.
const quirk = new Float32Array(PETALS * 6), lots = new Float32Array(STAMENS * 4);
{
  const say = chance('no two alike');
  for (let i = 0; i < quirk.length; i++) quirk[i] = (say() + say() + say()) / 1.5 - 1;
  for (let i = 0; i < lots.length; i++) lots[i] = say();
}

/** What the film sees and the program does not say: how the tissue is made, and how the flower holds its head. */
function clothOf(text, depth) {
  const say = chance(`${text}, its cloth`, depth);
  return {
    ruffle: .1 + .2 * say(), pleat: .04 + .06 * say(), cup: .7 + 1.5 * say(), veins: say() > .4 ? .6 + .4 * say() : .3 * say(),
    thread: .19 + .13 * say(), tilt: 30 + 10 * say(), toward: 1.75 + .9 * say(), roll: TAU * say(),
  };
}

const petalData = () => new Float32Array(PETALS), ribData = () => new Float32Array(PETALS * RIBS);

export class Plant {
  constructor(text, depth) {
    this.count = 0; this.threads = 0; this.whole = false; // petals and stamens told so far; all of them told
    this.shown = 0;                                       // petals that can be seen
    this.turn = petalData(); this.turnV = petalData(); this.turnTo = petalData();
    this.long = petalData(); this.longV = petalData(); this.longTo = petalData();
    this.here = petalData(); this.hereTo = petalData();
    this.bend = ribData(); this.bendV = ribData(); this.bendTo = ribData();
    this.half = ribData(); this.halfV = ribData(); this.halfTo = ribData();
    this.told = petalData(); this.pen = petalData(); this.wait = petalData(); this.age = petalData().fill(-1);
    this.slow = petalData(); // 1: the pen took its time, so that one can count along
    // what a hand does: pressed down, the tip following the claw; pushed aside
    this.press = petalData(); this.pressV = petalData(); this.tip = petalData(); this.tipV = petalData(); this.push = petalData(); this.pushV = petalData();
    this.tips = new Float32Array(PETALS * 3); // where the petals end, in the space of the flower
    this.thread = new Float32Array(STAMENS * 3); this.threadTo = new Float32Array(STAMENS * 2); // turn, lean, seconds since it was told
    this.heads = new Float32Array(STAMENS * 3);
    this.nib = new Float32Array(4);           // where the pen is: away from the axis, along it, aside; how far the midrib is bent there
    this.broad = petalData(); this.rows = petalData(); // the row on the film
    this.restless = 0;
    this.thin = 1; this.light = 1;            // thickness of the tissue; 0: not there yet
    this.box = new Float32Array(4);           // how far it reaches on the picture: right, up, left, down
    this.turning = new Float32Array(4); this.matrix = new Float32Array(9);
    this.name(text, depth);
    this.cloth = { ...this.clothTo };
  }

  name(text, depth) { this.text = text; this.depth = depth; this.clothTo = clothOf(text, depth); }

  /** The program begins again, for the same petals. */
  again() { this.count = 0; this.threads = 0; this.whole = false; this.restless = 4; }

  /** One yield of the program. `delay`: how long the pen waits before it starts on a new petal. */
  take(it, delay = 0, slow = 0) {
    if (it.t === undefined) {
      const s = this.threads++;
      if (s >= STAMENS) return;
      this.threadTo[s * 2] = it.turn * DEG; this.threadTo[s * 2 + 1] = it.lean * DEG;
      if (this.thread[s * 3 + 2] > 0) return;
      this.thread[s * 3] = it.turn * DEG; this.thread[s * 3 + 1] = it.lean * DEG; this.thread[s * 3 + 2] = 1e-4 - delay;
      return;
    }
    if (it.t === 0) this.count++;
    const k = this.count - 1, j = Math.round(it.t * STEPS), i = k * RIBS + j;
    if (k >= PETALS || j < 0 || j > STEPS) return;
    if (j === 0) {
      this.turnTo[k] = it.turn * DEG;
      this.longTo[k] = it.long;
      if (this.hereTo[k] === 0) { // a new one
        this.turn[k] = this.turnTo[k]; this.turnV[k] = 0;
        this.long[k] = it.long; this.longV[k] = 0;
        this.here[k] = 1; this.hereTo[k] = 1;
        this.pen[k] = 0; this.age[k] = -1; this.wait[k] = delay; this.slow[k] = slow; this.told[k] = 0;
        this.shown = Math.max(this.shown, k + 1);
      } else this.turn[k] += TAU * Math.round((this.turnTo[k] - this.turn[k]) / TAU); // the short way round
    }
    this.bendTo[i] = it.bend * DEG; this.halfTo[i] = it.half;
    this.broad[k] = j ? Math.max(this.broad[k], it.half) : 0;
    if (this.told[k] < j || j === 0 && this.pen[k] === 0) { this.bend[i] = this.bendTo[i]; this.half[i] = it.half; this.bendV[i] = this.halfV[i] = 0; }
    this.told[k] = Math.max(this.told[k], j);
  }

  /** The program has said everything about this flower. */
  done() {
    this.whole = true;
    for (let k = this.count; k < this.shown; k++) this.hereTo[k] = 0;
  }

  /** As if it had been drawn long ago. */
  settle(age = 60) {
    for (let k = 0; k < this.shown; k++) { this.pen[k] = this.told[k]; this.wait[k] = 0; if (this.told[k] === STEPS) this.age[k] = age; }
    for (let s = 0; s < Math.min(STAMENS, this.threads); s++) this.thread[s * 3 + 2] = age;
    this.thin = this.wanted();
  }

  /** Many broad petals are thinner petals, or a full flower would burn a white hole into the film. */
  wanted() {
    let all = 0;
    for (let k = 0; k < this.shown; k++) if (this.age[k] >= 0) all += this.hereTo[k] * Math.min(1, this.age[k]) * this.broad[k] / .3;
    const thin = 32 / clamp(all, 12, 110);
    return thin < 1 ? thin : Math.pow(thin, .7);
  }

  step(dt) {
    const { turn, turnV, turnTo, long, longV, longTo, here, hereTo, press, pressV, tip, tipV, push, pushV } = this;
    if (this.restless > 0) {
      this.restless -= dt;
      const { bend, bendV, bendTo, half, halfV, halfTo } = this;
      for (let k = 0; k < this.shown; k++) {
        const stiff = mix(58, 24, k / this.shown), damp = Math.sqrt(stiff) * 1.45; // the large ones take longer
        turnV[k] += ((turnTo[k] - turn[k]) * stiff - turnV[k] * damp) * dt; turn[k] += turnV[k] * dt;
        longV[k] += ((longTo[k] - long[k]) * stiff - longV[k] * damp) * dt; long[k] += longV[k] * dt;
        for (let i = k * RIBS, end = i + RIBS; i < end; i++) {
          bendV[i] += ((bendTo[i] - bend[i]) * stiff - bendV[i] * damp) * dt; bend[i] += bendV[i] * dt;
          halfV[i] += ((halfTo[i] - half[i]) * stiff - halfV[i] * damp) * dt; half[i] += halfV[i] * dt;
        }
      }
      const soon = 1 - Math.exp(-dt * 5), { cloth, clothTo } = this;
      for (const key in cloth) cloth[key] += (clothTo[key] - cloth[key]) * soon;
      for (let s = 0; s < STAMENS; s++) for (let i = 0; i < 2; i++) this.thread[s * 3 + i] += (this.threadTo[s * 2 + i] - this.thread[s * 3 + i]) * soon;
    }
    for (let k = 0; k < this.shown; k++) {
      here[k] += (hereTo[k] - here[k]) * (1 - Math.exp(-dt * 6));
      if (hereTo[k] === 0 && here[k] < .02) { this.age[k] = -1; this.pen[k] = 0; this.told[k] = 0; if (k === this.shown - 1) this.shown = k; }
      if (this.wait[k] > 0) this.wait[k] -= dt;
      else if (this.age[k] >= 0) this.age[k] += dt;
      else {
        this.pen[k] = Math.min(this.told[k], this.pen[k] + dt * (10 + (this.told[k] - this.pen[k]) * 16));
        if (this.pen[k] === STEPS) { this.age[k] = 0; pressV[k] += .5; } // it comes loose from the paper
      }
      pressV[k] += (-press[k] * 30 - pressV[k] * 4.2) * dt; press[k] += pressV[k] * dt;
      tipV[k] += ((press[k] - tip[k]) * 22 - tipV[k] * 3) * dt; tip[k] += tipV[k] * dt;
      pushV[k] += (-push[k] * 26 - pushV[k] * 3.6) * dt; push[k] += pushV[k] * dt;
    }
    for (let s = 0; s < Math.min(STAMENS, this.threads); s++) this.thread[s * 3 + 2] += dt;
    this.thin += (this.wanted() - this.thin) * (1 - Math.exp(-dt * 1.6));
  }

  /** Face a direction: tilted by `tilt` towards `toward`, rolled around its own axis by `roll`. */
  face(tilt, toward, roll) {
    const s = Math.sin(tilt / 2), c = Math.cos(tilt / 2), ax = -Math.sin(toward) * s, ay = Math.cos(toward) * s;
    const rs = Math.sin(roll / 2), rc = Math.cos(roll / 2), q = this.turning, m = this.matrix;
    const x = q[0] = ax * rc + ay * rs, y = q[1] = ay * rc - ax * rs, z = q[2] = c * rs, w = q[3] = c * rc;
    m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w);
    m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w);
    m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y);
  }

  /** So far it reaches: a place on a petal, and the tissue around it. */
  reach(r, z, turn, around, share) {
    const m = this.matrix, { box } = this, x = Math.cos(turn) * r, y = Math.sin(turn) * r;
    const near = share * DISTANCE / Math.max(.8, DISTANCE - m[6] * x - m[7] * y - m[8] * z), across = (m[0] * x + m[1] * y + m[2] * z) * near, up = (m[3] * x + m[4] * y + m[5] * z) * near;
    around *= near;
    box[0] = Math.max(box[0], across + around); box[1] = Math.max(box[1], up + around);
    box[2] = Math.max(box[2], around - across); box[3] = Math.max(box[3], around - up);
  }

  /** The petals, exposed on the film, and the lines of those the pen has just drawn. */
  petals(film, x, y, size, ink, blur, clearing, white, veil, time, breath) {
    const batch = size > .16 ? film.large : film.small, { ribs } = film;
    this.box.fill(YOUNG);
    for (let k = 0; k < this.shown; k++) {
      const here = this.here[k], u = k * 6;
      if (here < .02 || this.wait[k] > 0) continue;
      const row = film.row();
      if (row < 0) return;
      this.rows[k] = row;
      const long = this.long[k] * (1 + quirk[u + 4] * .05) * mix(.8, 1, here), step = long / STEPS, seed = .5 + quirk[u + 2] * .5;
      const breathing = breath * (.022 * Math.sin(time * .42 - k * .12) + .02 * Math.sin(time * .31 + quirk[u + 5] * 9));
      const base = quirk[u + 1] * .05 + this.press[k] * .45 + breathing, last = quirk[u + 2] * .12 + this.tip[k] * .9;
      const sway = long * quirk[u + 3] * .045;
      let r = .002, z = 0, before = 0, o = row * RIBS * 4;
      for (let j = 0, i = k * RIBS; j < RIBS; j++, i++, o += 4) {
        const t = j / STEPS, angle = this.bend[i] + base + last * t * t;
        if (j) { const between = (angle + before) / 2; r += step * Math.sin(between); z += step * Math.cos(between); }
        if (k === this.shown - 1 && j - 1 < this.pen[k]) { // between the last rib and this one
          const past = j ? clamp(this.pen[k] - j + 1) : 0, v = Math.min(this.pen[k], j) / STEPS;
          this.nib[0] = j ? mix(ribs[o - 4], r, past) : r; this.nib[1] = j ? mix(ribs[o - 3], z, past) : z; this.nib[2] = sway * v * v; this.nib[3] = j ? mix(before, angle, past) : angle;
        }
        const half = ribs[o + 3] = Math.max(0, this.half[i]) * long * (1 + quirk[u + 5] * .07);
        ribs[o] = r; ribs[o + 1] = z; ribs[o + 2] = angle;
        if (j && j % 8 === 0) this.reach(r, z, this.turn[k], half * .7, here * (this.age[k] < 0 ? this.pen[k] / STEPS : 1));
        before = angle;
      }
      this.tips[k * 3] = r; this.tips[k * 3 + 1] = z; this.tips[k * 3 + 2] = this.turn[k] + this.push[k];

      const age = this.age[k], amount = ink * this.thin * Math.min(1, here * here);
      const at = age >= 0 && amount > .001 ? batch.next() : -1;
      if (at >= 0) this.lay(batch.data, at, k, row, x, y, size, seed, long, amount, blur, clearing, clamp(age / 1.5) * 1.02);
      if (white > .01 && age < 6) this.trace(film, k, row, x, y, size, seed, long, white * here * this.bold(k));
      if (veil > .004) for (let i = -4; i <= 4; i++) this.line(film, k, row, x, y, size, seed, long, i * .18, .06 + clearing * .2, i / 4, .97, 0, 1, veil * here * (Math.abs(i) === 4 ? 1.5 : 1), 1);
    }
    // the width, rib by rib: last, because when many petals are drawn at once there may be no room for all
    if (white > .01) for (let k = this.shown - 1; k >= 0; k--) {
      const after = Math.max(0, this.age[k]), pen = this.pen[k], here = this.here[k];
      if (after > 2 || here < .02 || this.wait[k] > 0) continue;
      const long = this.long[k] * (1 + quirk[k * 6 + 4] * .05) * mix(.8, 1, here), seed = .5 + quirk[k * 6 + 2] * .5;
      for (let j = 1; j < pen; j++) {
        const v = j / STEPS;
        this.line(film, k, this.rows[k], x, y, size, seed, long, -1, v, 1, v, 0, 1, white * here * this.bold(k) * (.16 + .5 * Math.exp((j - pen) * .44)) * Math.exp(-after * 2.2), 1);
      }
    }
  }

  lay(d, o, k, row, x, y, size, seed, long, amount, blur, clearing, grown) {
    const { cloth, turning: q } = this, u = k * 6, life = smooth(0, 1.6, this.age[k]); // what the pen draws is smooth; the film shows that it is cloth
    d[o] = x; d[o + 1] = y; d[o + 2] = 0; d[o + 3] = size;
    d[o + 4] = q[0]; d[o + 5] = q[1]; d[o + 6] = q[2]; d[o + 7] = q[3];
    d[o + 8] = row; d[o + 9] = this.turn[k] + this.push[k]; d[o + 10] = cloth.cup / long; d[o + 11] = quirk[u] * .22 * life;
    d[o + 12] = cloth.ruffle * life; d[o + 13] = cloth.pleat * life; d[o + 14] = seed; d[o + 15] = long * quirk[u + 3] * .045;
    d[o + 16] = amount; d[o + 17] = clamp(cloth.veins); d[o + 18] = blur; d[o + 19] = clearing;
    d[o + 20] = grown; d[o + 21] = 0; d[o + 22] = 0; d[o + 23] = 0;
  }

  /** One line of ink on the k-th petal, from (s, v) to (s, v); `from`, `to`: how much of it. */
  line(film, k, row, x, y, size, seed, long, s0, v0, s1, v1, from, to, white, wide) {
    const o = white < .004 ? -1 : film.lines.next();
    if (o < 0) return;
    const d = film.lines.data;
    this.lay(d, o, k, row, x, y, size, seed, long, 0, 0, 0, 0);
    d[o + 24] = s0; d[o + 25] = v0; d[o + 26] = s1; d[o + 27] = v1;
    d[o + 28] = from; d[o + 29] = to; d[o + 30] = white; d[o + 31] = wide;
  }

  /** The one petal that is drawn slowly stands in white ink; when they pour out the pen only touches the film, and the less the more they are. */
  bold(k) { return mix(.36 * Math.min(1, 20 / this.shown), 1, this.slow[k]); }

  /** Midrib and margins as the pen goes; then the veins; then they give way to the photograph. */
  trace(film, k, row, x, y, size, seed, long, white) {
    const age = this.age[k], pen = this.pen[k] / STEPS, after = Math.max(0, age), bold = mix(1, 1.3, smooth(.2, .7, size)), stay = white * Math.exp(-Math.max(0, after - .7) * .9);
    for (let s = -1; s <= 1; s++) this.line(film, k, row, x, y, size, seed, long, s, 0, s, 1, 0, pen, stay, bold);
    if (age < 0) this.line(film, k, row, x, y, size, seed, long, -1, pen, 1, pen, 0, 1, white, bold);
    else for (let i = -5; i <= 5; i++) if (i) this.line(film, k, row, x, y, size, seed, long, 0, .02, i / 5.6, 1, 0, clamp((age - Math.abs(i) * .03) * 2.4), white * .55 * Math.exp(-Math.max(0, after - .5) * 1.1), 1);
  }

  /** Threads of the stamens, and where their heads are. `clearing`: how much is gone from below. */
  stamens(film, x, y, size, ink, thick, clearing, time) {
    const { heads, thread, matrix: m, cloth } = this, all = Math.min(STAMENS, this.threads);
    for (let i = 0; i < all; i++) {
      const l = i * 4, h = i * 3, age = thread[h + 2], t = Math.sqrt((i + .5) / STAMENS), grown = 1 - Math.exp(-Math.max(0, age) * 5);
      const turn = thread[h] + (lots[l] - .5) * .16, a = thread[h + 1] + (lots[l + 1] - .5) * .2 + Math.sin(time * .5 + lots[l + 1] * 20) * .02;
      const far = cloth.thread * mix(.8, 1.12, lots[l + 2]) * mix(.82, 1, t) * grown;
      const ca = Math.cos(turn), sa = Math.sin(turn), r0 = .008 + .035 * t;
      const r1 = r0 + Math.sin(a * .35) * far * .6, z1 = Math.cos(a * .35) * far * .6 + .02;
      const r2 = r0 + Math.sin(a) * far, z2 = Math.cos(a) * far * .95 + .02;
      heads[h] = m[0] * ca * r2 + m[1] * sa * r2 + m[2] * z2;
      heads[h + 1] = m[3] * ca * r2 + m[4] * sa * r2 + m[5] * z2;
      heads[h + 2] = m[6] * ca * r2 + m[7] * sa * r2 + m[8] * z2;
      if (grown <= .01 || ink <= .002) continue;
      const o = film.threads.next();
      if (o < 0) continue;
      // the part of the curve from `clearing` to its end
      const d = film.threads.data, k = clearing, n = 1 - k, ra = n * n * r0 + 2 * n * k * r1 + k * k * r2, za = 2 * n * k * z1 + k * k * z2, rb = n * r1 + k * r2, zb = n * z1 + k * z2;
      d[o] = x + size * (m[0] * ca * ra + m[1] * sa * ra + m[2] * za);
      d[o + 1] = y + size * (m[3] * ca * ra + m[4] * sa * ra + m[5] * za);
      d[o + 2] = size * (m[6] * ca * ra + m[7] * sa * ra + m[8] * za);
      d[o + 3] = thick;
      d[o + 4] = x + size * (m[0] * ca * rb + m[1] * sa * rb + m[2] * zb);
      d[o + 5] = y + size * (m[3] * ca * rb + m[4] * sa * rb + m[5] * zb);
      d[o + 6] = size * (m[6] * ca * rb + m[7] * sa * rb + m[8] * zb);
      d[o + 7] = ink;
      d[o + 8] = x + size * heads[h]; d[o + 9] = y + size * heads[h + 1]; d[o + 10] = size * heads[h + 2];
      d[o + 11] = .55;
    }
  }
}

export { lots };
