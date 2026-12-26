// The arm that holds the eye behind the person. Where ground or a rock is in the way it swings aside, rises or gets shorter,
// whichever changes the picture least; it does so quickly and comes back slowly.
import { Vector3 } from 'three';
import { mix, share } from './math.js';

const RAISE = [0, .12, .25, .40, .58, .80], ROUND = [0, .22, -.22, .45, -.45, .75, -.75], SHORT = [1, .80, .62, .46], CLEAR = .55;

/** A value that follows another without a jolt: it swings in quickly, back slowly, and never past it. */
export class Soft {
  constructor(x, out = 5.2, back = 1.9) { this.x = this.rest = x; this.v = 0; this.out = out; this.back = back; }
  step(to, dt) { const away = Math.abs(to - this.rest) > Math.abs(this.x - this.rest), k = away ? this.out : this.back; this.v += (k * k * (to - this.x) - 2 * k * this.v) * dt; this.x += this.v * dt; }
  set(x) { this.x = x; this.v = 0; }
}

export class Boom {
  constructor(land) { Object.assign(this, { land, soft: { raise: new Soft(0), round: new Soft(0), length: new Soft(1), floor: new Soft(0) }, to: { raise: 0, round: 0, length: 1 }, wait: 0, stones: new Map(), at: new Vector3() });
    for (const { x, z, r } of land.near?.stones ?? []) { // by squares of 4 m
      const stone = { x, z, r, y: land.height(x, z) }, e = r + .3; for (let i = Math.floor((x - e) / 4); i <= Math.floor((x + e) / 4); i++) for (let j = Math.floor((z - e) / 4); j <= Math.floor((z + e) / 4); j++) { const k = i * 4096 + j; if (!this.stones.has(k)) this.stones.set(k, []); this.stones.get(k).push(stone); }
    }
  }
  get round() { return this.soft.round.x; }
  reset() { this.wait = 0; this.now = true; }

  /** Ground, and the stones that stand on it. */
  high(x, z) { let y = this.land.height(x, z); const near = this.stones.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)); if (near) for (const s of near) { const d2 = (x - s.x) ** 2 + (z - s.z) ** 2, r = s.r + .25; if (d2 < r * r) y = Math.max(y, s.y + s.r * 1.3 * Math.sqrt(1 - d2 / (r * r))); } return y; }

  /** Where the eye is with these three changes. c: the chest, turn: where the eye looks, up: how steeply it looks down, far, side. */
  place(o, c, turn, up, far, side, raise, round, length) { const a = turn + round, d = far * length * Math.cos(up + raise), s = Math.sin(a), k = Math.cos(a), w = side * length; return o.set(c.x + s * d + k * w, c.y + far * length * Math.sin(up + raise), c.z + k * d - s * w); }
  /** Does the ground hide their legs from here? */
  legless(c, p) { for (let i = 1; i < 8; i++) { const t = i / 8; if (this.high(mix(c.x, p.x, t), mix(c.z, p.z, t)) + .04 > mix(c.y - .95, p.y, t)) return true; } return false; }
  /** Is there room for the eye, and a free sight on the person? */
  free(c, p) {
    for (let i = 7; i > 0; i--) { const t = i / 7; if (this.high(mix(c.x, p.x, t), mix(c.z, p.z, t)) + mix(.12, CLEAR, t) > mix(c.y + .15, p.y, t)) return false; }
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2; if (this.high(p.x + .5 * Math.sin(q), p.z + .5 * Math.cos(q)) + CLEAR * .8 > p.y) return false; } return true;
  }

  hold(o, c, turn, up, far, side, dt) {
    const { to, at } = this;
    if ((this.wait -= dt) <= 0) {
      this.wait = .08; let best = Infinity;
      for (const length of SHORT) for (const raise of RAISE) for (const round of ROUND) {
        const cost = (1 - length) * 1.5 + raise * 1.25 + Math.abs(round) * 1.05 + (round * this.round < -.01 ? .10 : 0) + .16 * (Math.abs(raise - to.raise) + Math.abs(round - to.round) + Math.abs(length - to.length)); if (cost >= best || up + raise > 1.3) continue;
        if (this.free(c, this.place(at, c, turn, up, far, side, raise, round, length))) { const all = cost + (this.legless(c, at) ? .42 : 0); if (all >= best) continue; best = all; to.raise = raise; to.round = round; to.length = length; }
      }
      if (best === Infinity) { to.raise = .8; to.round = 0; to.length = .46; }
    }
    const { raise, round, length, floor } = this.soft; for (const it in to) if (this.now) this.soft[it].set(to[it]); else this.soft[it].step(to[it], dt);
    this.place(o, c, turn, up, far, side, raise.x, round.x, length.x);
    let need = 0; for (let i = 0; i < 5; i++) { const q = i * Math.PI / 2, r = i ? .4 : 0; need = Math.max(need, this.high(o.x + r * Math.sin(q), o.z + r * Math.cos(q)) + CLEAR * .8 - o.y); } // whatever happens: never in the ground
    if (this.now) floor.set(need); else { floor.step(need, dt); if (need > floor.x) floor.x += (need - floor.x) * share(9, dt); } o.y += Math.max(floor.x, need - .22); this.now = false; return o;
  }
}
