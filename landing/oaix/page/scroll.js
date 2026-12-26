// One position, 0 to 3. One gesture (a flick, a few notches, a swipe, a key) is one stop; a slow scroll moves it by hand.
import { clamp, soon } from './motion.js';

const SECONDS = [1.9, 2.6, 1.05]; // from stop to stop
const QUIET = .15; // a wheel that is silent for so long has ended its gesture

export class Scroll {
  /** may(stop): is it ready; onGo(stop, allowed): the goal has changed, or could not. calm: somebody else turns the page. */
  constructor({ last = 3, may = () => true, onGo = () => {} }) {
    Object.assign(this, { last, may, onGo, p: 0, v: 0, goal: 0, calm: false, wait: 0, hand: false, touch: false, base: 0, offset: 0, idle: 9, spent: false, tail: 0, since: 0, sum: 0, way: 0 });
  }
  go(stop) {
    stop = clamp(stop, 0, this.last); this.hand = false; this.offset = 0; if (stop > this.goal && !this.may(stop)) return this.onGo(stop, false);
    if (stop !== this.goal) { this.goal = stop; this.onGo(stop, true); }
  }
  /** On or back by one. While a move is still young, more of the same is ignored. */
  by(d) { if (Math.abs(this.goal - this.p) > .3 && Math.sign(this.goal - this.p) === d) return; this.go(Math.round(this.goal) + d); }
  set(stop) { this.p = this.goal = stop; this.v = 0; this.hand = false; this.wait = 0; }

  wheel(px) {
    const size = Math.abs(px), way = Math.sign(px); if (!size) return;
    const fresh = this.idle > QUIET || (this.spent && way !== this.way && size > 3) || (this.spent && this.since > .4 && size > this.tail * 1.8 + 10);
    this.idle = 0; this.tail += (size - this.tail) * .25;
    if (fresh) { this.spent = false; this.sum = 0; this.base = this.goal; this.tail = size; } else if (this.spent) return;
    this.way = way; this.sum += px;
    if (size > 45 || this.tail > 32) { this.spent = true; this.since = 0; return this.hand ? this.release(way) : this.by(way); }
    this.pull(this.sum / 900); if (Math.abs(this.offset) > .4) { this.spent = true; this.since = 0; this.release(way); }
  }
  /** By hand: x stops away from where the gesture began. */
  pull(x) {
    if (!this.hand) { if (Math.abs(this.goal - this.p) > .05) return; this.hand = true; this.base = this.goal; }
    const to = clamp(this.base + clamp(x, -1, 1), 0, this.last); this.offset = this.may(Math.ceil(to - .001)) ? to - this.base : Math.min(0, to - this.base);
  }
  /** flick: -1 or 1 when the hand was still quick. */
  release(flick = 0) {
    if (!this.hand) return; const { base, offset: far } = this, on = flick ? (Math.sign(far) === flick || !far ? flick : 0) : Math.abs(far) > .15 ? Math.sign(far) : 0;
    this.goal = this.p; this.go(base + on); this.goal = clamp(base + on, 0, this.last);
  }

  tick(dt) {
    this.idle += dt; this.since += dt; const before = this.p;
    if (this.hand) {
      if (this.idle > QUIET && !this.touch) this.release();
      else { if (!this.calm) this.p += (this.base + this.offset - this.p) * soon(dt, 16); this.v = (this.p - before) / dt; return; }
    }
    if (this.wait > 0) { this.wait -= dt; return; }
    if (this.calm) return;
    const left = this.goal - this.p, part = clamp(Math.floor(left > 0 ? this.p : this.p - 1e-6), 0, this.last - 1), top = (Math.abs(left) > 1.01 ? 1.5 : 1) / SECONDS[part];
    this.v += (clamp(left * 7, -top, top) - this.v) * soon(dt, 10); this.p += this.v * dt;
    if ((this.goal - this.p) * left <= 0 || Math.abs(this.goal - this.p) < .0006) { this.p = this.goal; this.v = 0; } // a stop is never overrun: what lies behind it belongs to the next one
  }
}
