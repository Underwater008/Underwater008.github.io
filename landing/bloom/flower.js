// What a flower is: whorls of petals described by a few numbers, and springs that lead from one
// flower to the next.

export const WHORLS = 7, SLOTS = 13, STAMENS = 170;
const TAU = Math.PI * 2, GOLD = 2.39996323, DEG = Math.PI / 180;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Numbers that look like chance and are always the same for the same seed. */
export function chance(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

// The numbers of one whorl. Angles in degrees; lengths in parts of the flower.
const PARTS = ['count', 'length', 'width', 'open', 'curl', 'tipCurl', 'tip', 'widest', 'notch', 'round', 'ruffle', 'pleat', 'cup', 'vein', 'ink'];
const P = Object.fromEntries(PARTS.map((name, i) => [name, i]));
const N = PARTS.length;

// Each kind: [outermost whorl, innermost whorl]
const kinds = {
  lotus: { count: [8, 5], length: [1, .46], width: [.36, .42], open: [84, 24], curl: [-24, -30], tipCurl: [.10, -.04], tip: [.10, .14], widest: [.54, .58], notch: [0, 0], round: [.10, .14], ruffle: [.026, .034], pleat: [.018, .024], cup: [1.2, 2.0], vein: [.75, .6], ink: [.13, .15], stamens: { count: 150, length: .23, lean: 62 } },
  cherry: { count: [5, 5], length: [1, .66], width: [.60, .56], open: [66, 36], curl: [26, 6], tipCurl: [.05, 0], tip: [.72, .7], widest: [.66, .66], notch: [.13, .10], round: [.36, .36], ruffle: [.030, .035], pleat: [.012, .014], cup: [.7, 1.2], vein: [0, 0], ink: [.14, .15], stamens: { count: 58, length: .44, lean: 58 } },
  peony: { count: [7, 8], length: [1, .5], width: [.52, .50], open: [80, 16], curl: [-20, -28], tipCurl: [.04, -.04], tip: [.8, .8], widest: [.68, .7], notch: [.03, .09], round: [.34, .30], ruffle: [.045, .085], pleat: [.016, .03], cup: [1.1, 2.0], vein: [0, 0], ink: [.115, .13], stamens: { count: 90, length: .17, lean: 40 } },
  poppy: { count: [4, 4], length: [1, .8], width: [.86, .76], open: [60, 38], curl: [30, 6], tipCurl: [.03, 0], tip: [.86, .84], widest: [.72, .7], notch: [0, .02], round: [.42, .42], ruffle: [.05, .055], pleat: [.026, .030], cup: [.8, 1.0], vein: [0, 0], ink: [.13, .13], stamens: { count: 170, length: .24, lean: 70 } },
  anemone: { count: [9, 8], length: [1, .7], width: [.30, .30], open: [74, 40], curl: [10, -8], tipCurl: [.06, 0], tip: [.42, .4], widest: [.62, .62], notch: [.02, .03], round: [.26, .22], ruffle: [.022, .02], pleat: [.022, .022], cup: [1.1, 1.4], vein: [.55, .55], ink: [.14, .15], stamens: { count: 150, length: .20, lean: 66 } },
  lily: { count: [6, 6], length: [1, .8], width: [.21, .23], open: [38, 26], curl: [74, 50], tipCurl: [.16, .1], tip: [.03, .03], widest: [.45, .48], notch: [0, 0], round: [0, 0], ruffle: [.03, .025], pleat: [.012, .01], cup: [1.4, 1.6], vein: [1, 1], ink: [.17, .17], stamens: { count: 24, length: .52, lean: 34 } },
};
const kindNames = Object.keys(kinds);

/** Whorl by whorl, from the outside inwards. `depth` 0..1: how far in the whorl stands. */
function whorl(kind, depth, more = {}) {
  const out = new Float32Array(N);
  for (const name of PARTS) out[P[name]] = more[name] ?? mix(kind[name][0], kind[name][1], depth);
  for (const name of ['open', 'curl']) out[P[name]] *= DEG;
  return out;
}

/** Many petals are thinner petals, or a full flower would burn a white hole into the film. */
function thin(whorls) {
  const all = whorls.reduce((sum, it) => sum + it[P.count], 0);
  for (const it of whorls) it[P.ink] *= Math.min(1, Math.pow(36 / all, .8));
  return whorls;
}

/** A flower made by hand: a kind and how many whorls, with changes for single whorls. */
export function arrange(name, count, seed = 1, changes = [], stamens = {}) {
  const kind = kinds[name];
  const whorls = Array.from({ length: count }, (_, i) => whorl(kind, count > 1 ? i / (count - 1) : 0, changes[i]));
  return { whorls: thin(whorls), stamens: { ...kind.stamens, ...stamens }, seed };
}

/**
 * The flower of a sentence. Every word is a whorl, the first one the outermost; its letters decide how
 * many petals it has and how they are cut. The first word gives the kind. So a flower grows while
 * somebody writes, and the same sentence always gives the same one.
 */
export function flowerOf(sentence) {
  const words = sentence.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]+/gu, '').split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const first = chance(hash(words[0]));
  const own = kindNames[Math.floor(first() * kindNames.length)], other = kindNames[Math.floor(first() * kindNames.length)];
  const share = first() * .45, kind = {};
  for (const name of PARTS) kind[name] = [0, 1].map((i) => mix(kinds[own][name][i], kinds[other][name][i], share));
  const whorls = [];
  words.forEach((word, i) => {
    const say = chance(hash(word) + i * 7919);
    if (i >= WHORLS) { // a long sentence makes the whorls fuller
      const at = whorls[i % WHORLS];
      at[P.count] = Math.min(SLOTS, at[P.count] + 1);
      at[P.width] *= .97;
      return;
    }
    const it = whorl(kind, i / (WHORLS - 1));
    const count = clamp(Math.round(it[P.count] + say() * 4 - 1.2), 3, SLOTS);
    it[P.width] *= Math.pow(it[P.count] / count, .55) * mix(.9, 1.15, say());
    it[P.count] = count;
    it[P.length] *= mix(.9, 1.06, say());
    it[P.open] += mix(-9, 9, say()) * DEG;
    it[P.curl] += mix(-14, 14, say()) * DEG;
    it[P.ruffle] *= mix(.5, 1.7, say());
    it[P.notch] += Math.max(0, say() - .6) * .2 * it[P.round];
    whorls.push(it);
  });
  const all = chance(hash(words.join(' ')));
  const { count, length, lean } = kinds[own].stamens;
  return { whorls: thin(whorls), seed: hash(words[0]), stamens: { count: Math.round(count * mix(.7, 1.15, all())), length: length * mix(.8, 1.2, all()), lean: lean * mix(.85, 1.1, all()) } };
}

const BUD = { open: 34 * DEG, curl: -58 * DEG, cup: 2.6, width: .74 };

function spring(x, v, to, k, c, dt) {
  for (let i = 0; i < x.length; i++) { v[i] += ((to[i] - x[i]) * k - v[i] * c) * dt; x[i] += v[i] * dt; }
}

export class Flower {
  constructor() {
    this.part = new Float32Array(WHORLS * N);
    this.partV = new Float32Array(WHORLS * N);
    this.partTo = new Float32Array(WHORLS * N);
    const slots = WHORLS * SLOTS;
    this.turn = new Float32Array(slots); this.turnV = new Float32Array(slots); this.turnTo = new Float32Array(slots);
    this.here = new Float32Array(slots); this.hereV = new Float32Array(slots); this.hereTo = new Float32Array(slots);
    // what a hand does to a petal: pressed down, pushed aside; the tip follows the claw
    this.press = new Float32Array(slots); this.pressV = new Float32Array(slots);
    this.tip = new Float32Array(slots); this.tipV = new Float32Array(slots);
    this.push = new Float32Array(slots); this.pushV = new Float32Array(slots);
    this.quirk = new Float32Array(slots * 6); this.quirkTo = new Float32Array(slots * 6); // no petal is like the next
    this.stamens = new Float32Array(3); this.stamensTo = new Float32Array(3); // count, length, lean
    this.bloom = 0; this.bloomV = 0; this.bloomTo = 1;
    this.turning = new Float32Array(4); // quaternion
    this.matrix = new Float32Array(9);
    this.heads = new Float32Array(STAMENS * 3); // where the stamens end, in the space of the flower
    this.lots = new Float32Array(STAMENS * 4);
  }

  /** Aim at a flower; `now`: be it at once. */
  become(plan, now = false) {
    const say = chance(plan.seed * 31 + 5);
    for (let i = 0; i < this.quirkTo.length; i++) this.quirkTo[i] = (say() + say() + say()) / 1.5 - 1;
    if (now) {
      this.quirk.set(this.quirkTo);
      const throwing = chance(7);
      for (let i = 0; i < this.lots.length; i++) this.lots[i] = throwing();
      this.press.fill(0); this.pressV.fill(0); this.tip.fill(0); this.tipV.fill(0); this.push.fill(0); this.pushV.fill(0);
    }
    for (let w = 0; w < WHORLS; w++) {
      const it = plan.whorls[w];
      if (it) this.partTo.set(it, w * N);
      const count = it ? Math.round(it[P.count]) : 0, about = count || Math.max(1, this.partTo[w * N]);
      for (let j = 0; j < SLOTS; j++) {
        const i = w * SLOTS + j;
        this.hereTo[i] = j < count ? 1 : 0;
        this.turnTo[i] = TAU * (Math.min(j, about) + .5 * (w % 2) + w * .13) / about + this.quirkTo[i * 6] * .16;
      }
    }
    this.stamensTo[0] = Math.min(STAMENS, plan.stamens.count);
    this.stamensTo[1] = plan.stamens.length;
    this.stamensTo[2] = plan.stamens.lean * DEG;
    if (!now) return;
    this.part.set(this.partTo); this.partV.fill(0);
    this.turn.set(this.turnTo); this.turnV.fill(0);
    this.here.set(this.hereTo); this.hereV.fill(0);
    this.stamens.set(this.stamensTo);
  }

  /** Let time pass. */
  step(dt) {
    spring(this.part, this.partV, this.partTo, 34, 9, dt);
    spring(this.turn, this.turnV, this.turnTo, 26, 8, dt);
    spring(this.here, this.hereV, this.hereTo, 30, 9, dt);
    const soon = 1 - Math.exp(-dt * 5);
    for (let i = 0; i < this.quirk.length; i++) this.quirk[i] += (this.quirkTo[i] - this.quirk[i]) * soon;
    for (let i = 0; i < 3; i++) this.stamens[i] += (this.stamensTo[i] - this.stamens[i]) * (1 - Math.exp(-dt * 4));
    this.bloomV += ((this.bloomTo - this.bloom) * 7 - this.bloomV * 4.2) * dt;
    this.bloom += this.bloomV * dt;
    const { press, pressV, tip, tipV, push, pushV } = this;
    for (let i = 0; i < press.length; i++) {
      pressV[i] += (-press[i] * 30 - pressV[i] * 4.2) * dt; press[i] += pressV[i] * dt;
      tipV[i] += ((press[i] - tip[i]) * 22 - tipV[i] * 3) * dt; tip[i] += tipV[i] * dt;
      pushV[i] += (-push[i] * 26 - pushV[i] * 3.6) * dt; push[i] += pushV[i] * dt;
    }
  }

  /** Face a direction: tilted by `tilt` towards `toward`, rolled around its own axis by `roll`. */
  face(tilt, toward, roll) {
    const s = Math.sin(tilt / 2), c = Math.cos(tilt / 2), ax = -Math.sin(toward) * s, ay = Math.cos(toward) * s;
    const rs = Math.sin(roll / 2), rc = Math.cos(roll / 2), q = this.turning;
    q[0] = ax * rc + ay * rs; q[1] = ay * rc - ax * rs; q[2] = c * rs; q[3] = c * rc;
    rotation(q, this.matrix);
  }

  /** Put the petals into a batch. */
  petals(batch, x, y, z, size, ink, blur, clearing, time, breath = 1) {
    const { part, quirk, turning: q } = this, open = this.bloom;
    for (let w = 0; w < WHORLS; w++) {
      const b = w * N, depth = w / (WHORLS - 1);
      const breathing = breath * Math.sin(time * .42 - depth * 1.5) * .028;
      for (let j = 0; j < SLOTS; j++) {
        const i = w * SLOTS + j, here = this.here[i];
        if (here < .02) continue;
        const o = batch.next();
        if (o < 0) return;
        const d = batch.data, u = i * 6;
        const own = open + breathing + quirk[u + 1] * .035 * breath * Math.sin(time * .31 + quirk[u + 5] * 9);
        d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size;
        d[o + 4] = q[0]; d[o + 5] = q[1]; d[o + 6] = q[2]; d[o + 7] = q[3];
        d[o + 8] = this.turn[i] + this.push[i];
        d[o + 9] = mix(BUD.open, part[b + P.open] + quirk[u + 1] * .13, own) + this.press[i] * .55;
        d[o + 10] = mix(BUD.curl, part[b + P.curl] + quirk[u + 2] * .20, own) + this.tip[i] * .9;
        d[o + 11] = part[b + P.tipCurl] * own + quirk[u + 3] * .05;
        d[o + 12] = Math.max(.02, part[b + P.length] * (1 + quirk[u + 4] * .09) * Math.min(1.1, here) * mix(.72, 1, Math.min(1, open)));
        d[o + 13] = Math.max(.01, part[b + P.width] * (1 + quirk[u + 5] * .10) * mix(BUD.width, 1, Math.min(1, own)));
        d[o + 14] = Math.max(0, mix(BUD.cup, part[b + P.cup], own));
        d[o + 15] = .002;
        d[o + 16] = Math.max(.03, part[b + P.tip]); d[o + 17] = clamp(part[b + P.widest], .2, .9);
        d[o + 18] = Math.max(0, part[b + P.notch]); d[o + 19] = clamp(part[b + P.round], 0, .5);
        d[o + 20] = part[b + P.ruffle]; d[o + 21] = part[b + P.pleat]; d[o + 22] = .5 + quirk[u + 2] * .5; d[o + 23] = quirk[u] * .22;
        d[o + 24] = part[b + P.ink] * Math.min(1, here * here) * ink; d[o + 25] = clamp(part[b + P.vein]); d[o + 26] = blur; d[o + 27] = clearing;
      }
    }
  }

  /** Threads of the stamens, and where their heads are. `clearing`: how much is gone from below. */
  filaments(batch, x, y, z, size, ink, thick, clearing, time) {
    const [count, length, lean] = this.stamens, { heads, lots, matrix: m } = this, open = clamp(this.bloom, 0, 1.3);
    for (let i = 0; i < STAMENS; i++) {
      const here = clamp(count - i), l = i * 4, t = Math.sqrt((i + .5) / Math.max(12, count));
      const turn = i * GOLD + (lots[l] - .5) * .5, sway = Math.sin(time * .5 + lots[l + 1] * 20) * .02;
      const a = (lean * mix(.12, 1, t) * mix(.35, 1, open) + (lots[l + 1] - .5) * .32 + sway), far = length * mix(.78, 1.12, lots[l + 2]) * mix(.6, 1, Math.min(1, open)) * mix(.8, 1, t);
      const ca = Math.cos(turn), sa = Math.sin(turn), r0 = .012 + .05 * t;
      const r1 = r0 + Math.sin(a * .35) * far * .6, z1 = Math.cos(a * .35) * far * .6 + .02;
      const r2 = r0 + Math.sin(a) * far, z2 = Math.cos(a) * far * .95 + .02;
      const h = i * 3;
      heads[h] = m[0] * ca * r2 + m[1] * sa * r2 + m[2] * z2;
      heads[h + 1] = m[3] * ca * r2 + m[4] * sa * r2 + m[5] * z2;
      heads[h + 2] = m[6] * ca * r2 + m[7] * sa * r2 + m[8] * z2;
      if (here <= 0 || ink <= .002) continue;
      const o = batch.next();
      if (o < 0) continue;
      // the part of the curve from `clearing` to its end
      const d = batch.data, k = clearing, n = 1 - k, ra = n * n * r0 + 2 * n * k * r1 + k * k * r2, za = 2 * n * k * z1 + k * k * z2, rb = n * r1 + k * r2, zb = n * z1 + k * z2;
      d[o] = x + size * (m[0] * ca * ra + m[1] * sa * ra + m[2] * za);
      d[o + 1] = y + size * (m[3] * ca * ra + m[4] * sa * ra + m[5] * za);
      d[o + 2] = z + size * (m[6] * ca * ra + m[7] * sa * ra + m[8] * za);
      d[o + 3] = thick;
      d[o + 4] = x + size * (m[0] * ca * rb + m[1] * sa * rb + m[2] * zb);
      d[o + 5] = y + size * (m[3] * ca * rb + m[4] * sa * rb + m[5] * zb);
      d[o + 6] = z + size * (m[6] * ca * rb + m[7] * sa * rb + m[8] * zb);
      d[o + 7] = ink * here;
      d[o + 8] = x + size * heads[h]; d[o + 9] = y + size * heads[h + 1]; d[o + 10] = z + size * heads[h + 2];
      d[o + 11] = .55;
    }
  }
}

/** Quaternion to matrix, row by row. */
export function rotation(q, m, at = 0) {
  const x = q[at], y = q[at + 1], z = q[at + 2], w = q[at + 3];
  m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - z * w); m[2] = 2 * (x * z + y * w);
  m[3] = 2 * (x * y + z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - x * w);
  m[6] = 2 * (x * z - y * w); m[7] = 2 * (y * z + x * w); m[8] = 1 - 2 * (x * x + y * y);
}
