/** A value on a spring: it answers at once, arrives softly and, with little damping, runs a little too far. */
export const spring = (speed, damping, x = 0) => ({
  x, v: 0, to: x,
  step(dt) { for (; dt > 1e-6; dt -= 1 / 90) { const s = Math.min(dt, 1 / 90); this.v += (speed * speed * (this.to - this.x) - 2 * damping * speed * this.v) * s; this.x += this.v * s; } return this.x; },
  rest(at) { this.x = this.to = at; this.v = 0; },
});
