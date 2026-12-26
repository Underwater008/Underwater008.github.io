// Small helpers for things that move.
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** The share of the way to go in one step, so that it does not depend on the length of the step. */
export const share = (rate, dt) => 1 - Math.exp(-rate * dt);
export const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
export const DEG = Math.PI / 180;

/** Weight on a spring: hz its own rhythm, damping below 1 swings on. */
export class Spring {
  constructor(hz, damping, x = 0) { this.k = hz * 2 * Math.PI; this.damping = damping; this.x = this.to = x; this.v = 0; }
  step(dt) { this.v += (this.k * this.k * (this.to - this.x) - 2 * this.damping * this.k * this.v) * dt; return this.x += this.v * dt; }
}

/** Something that has to be down at a certain time and otherwise wants to be up at 0: it starts as late as it can without haste. */
export class Dip {
  constructor(ease = 9) { this.x = this.v = 0; this.ease = ease; } // ease: the acceleration that feels calm, m/s2
  step(to, t, dt) {
    const d = to - this.x; let a;
    if (d < 0 && t < 2 * Math.sqrt(-d / this.ease) + .05) { const T = Math.max(t, .05); a = clamp(6 * d / (T * T) - 4 * this.v / T, -5 * this.ease, 5 * this.ease); }
    else { const k = Math.min(12, Math.sqrt(1.4 * this.ease / Math.max(-this.x, .01))); a = -k * k * this.x - 2 * k * this.v; }
    this.v += a * dt; this.x = Math.min(0, this.x + this.v * dt); if (this.x === 0) this.v = Math.min(this.v, 0); return this.x;
  }
}

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
/** A slow wandering value, -1..1. */
export function wander(t, seed) { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return mix(hash(i + seed * 57), hash(i + 1 + seed * 57), u); }
