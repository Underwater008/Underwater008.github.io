// Small helpers for things that move with weight.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
/** How far x has come between a and b, 0..1. */
export const part = (x, a, b) => clamp((x - a) / (b - a));
export const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export const out = (t) => 1 - (1 - t) ** 3;
/** Goes past its goal a little and comes back. */
export const over = (t, much = 1.4) => 1 + (much + 1) * (t - 1) ** 3 + much * (t - 1) ** 2;
export const soon = (dt, rate) => 1 - Math.exp(-dt * rate);

/** A value on a spring: f swings per second, z 1: no overshoot. */
export class Spring {
  constructor(at = 0, f = 2.4, z = .8) { Object.assign(this, { at, to: at, v: 0, f, z }); }
  step(dt) { const w = this.f * Math.PI * 2; this.v += ((this.to - this.at) * w * w - 2 * this.z * w * this.v) * dt; this.at += this.v * dt; return this.at; }
  set(at) { this.at = this.to = at; this.v = 0; }
}
