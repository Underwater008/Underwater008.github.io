// Laying wood at a hearth: a step closer, down on the left knee, a glance back, a few branches out of the load, their tips into
// the ring of stones, the open hand to the warmth, and up again. The branches stay where they were laid.
import { Quaternion, Vector3 } from 'three';
import { B } from './body.js';
import { clamp, DEG, ease, mix, share, wrap } from './math.js';

const STAND = 1.5, KNEEL = 1.13, FRONT = .93, RING = .44, STONES = .165, TAKE = 4, HEEL_UP = -78 * DEG, KNEE = .078; // metres from the middle of the hearth; height of its stones; how many branches
const T = { step: [0, .50], down: [.20, .98], reach: [.72, 1.14], slide: [1.14, 1.50], swing: [1.36, 1.96], lay: [1.80, 2.26], open: [2.20, 2.42], done: 2.46, warm: [2.40, 3.0] }; // seconds
const FAN = [30, 47, 66, 86]; // where the branches point, degrees to the left of the person
const UP = new Vector3(0, 1, 0), v = new Vector3(), w = new Vector3(), X = new Vector3(), Y = new Vector3(), q = new Quaternion(), r = new Quaternion();
const between = ([a, b], t) => ease(a, b, t);

export class Fireside {
  constructor(land, feet, m) { Object.assign(this, { land, feet, m, at: null, t: -1, up: -1, taken: [], hand: new Vector3(), grab: new Vector3(), lay: new Vector3(), mean: new Vector3(), far: STAND }); }
  get busy() { return !!this.at; }

  start(point, { stay = 4.2, onTake, onLaid }) { Object.assign(this, { at: { x: point.x, z: point.z }, t: -1, up: -1, stay, onTake, onLaid, waited: 0, taken: [], laid: false, counted: false }); }

  /** Ground under the person: near the hearth first, then down and up. go: they want to leave. */
  update(dt, go) {
    const { m, feet, at, land } = this, [L, R] = feet.both; let dx = m.x - at.x, dz = m.z - at.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const to = wrap(Math.atan2(dx, dz) - m.heading);
    m.speed *= 1 - share(8, dt); m.gain *= 1 - share(8, dt); m.run *= 1 - share(8, dt);
    if (this.t < 0) { // to the right place, turned to the hearth, both feet on the ground
      this.waited += dt; m.turning += (clamp(to * 4.2, -2.4, 2.4) - m.turning) * share(9, dt); m.heading = wrap(m.heading + m.turning * dt); const off = clamp(STAND - d, -.9 * dt, .9 * dt); m.x += dx * off; m.z += dz * off;
      if ((Math.abs(to) < .05 && Math.abs(STAND - d) < .03 && !feet.going && m.speed < .05) || this.waited > 3) { this.t = 0; this.prepare(); } return;
    }
    m.turning *= 1 - share(10, dt); this.t += dt; const t = this.t;
    if (this.laid && this.up < 0 && (go || t > T.done + this.stay)) { this.up = 0; this.hurry = go ? 1.35 : 1; }
    if (this.up >= 0) this.up += dt * this.hurry; const rise = ease(0, .92, this.up), down = between(T.down, t) * (1 - rise);
    this.far = mix(this.far, go && this.up >= 0 ? this.far : mix(mix(STAND, KNEEL, ease(.12, .92, t)), STAND, ease(.25, 1.1, this.up)), 1); m.x = at.x + this.ux * this.far; m.z = at.z + this.uz * this.far;
    m.kneel = down; m.held = true;
    // feet: the right one steps to the stones, the left one lifts its heel
    const s = between(T.step, t), k = clamp(t / T.step[1], 0, 1); if (k < 1) { R.ankle.lerpVectors(this.A.ankle, this.Z.ankle, s); R.ankle.y += .085 * Math.sin(Math.PI * k ** .85); R.turn.slerpQuaternions(this.A.turn, this.Z.turn, s).multiply(q.setFromAxisAngle(X.set(1, 0, 0), -.38 * Math.sin(Math.PI * Math.min(1, k * 1.5)) * (1 - k))); R.toe.copy(R.turn); } else if (!this.set) { this.set = true; const { x, y, z, yaw, pitch, tilt } = this.Z; Object.assign(R, { x, y, z, yaw, pitch, tilt, roll: 0 }); feet.stand(R); }
    L.roll = HEEL_UP * down; feet.stand(L);
    // the pelvis comes down until the left knee is on the ground
    const yk = land.height(L.x - this.ux * .42, L.z - this.uz * .42) + KNEE, shin = .4545, thigh = .461, ax = (L.ankle.x - at.x) * this.ux + (L.ankle.z - at.z) * this.uz, kx = ax - Math.sqrt(Math.max(shin * shin - (L.ankle.y - yk) ** 2, .01)), hip = yk + Math.sqrt(Math.max(thigh * thigh - (this.far - kx) ** 2, .02)); m.kneeling = hip + .0565;
    // the trunk
    const back = between(T.reach, t) * (1 - between(T.swing, t)), low = ease(1.62, 2.05, t) * (1 - ease(2.34, 2.8, t)), rest = ease(2.4, 2.9, t);
    m.bow = ((.22 * between(T.down, t) + .10 * back + .80 * low + .16 * rest) * (1 - ease(.25, .9, this.up)) + .34 * Math.sin(Math.PI * clamp(this.up / .8, 0, 1)));
    m.pelvisPitch = -(.16 * down + .40 * low) * (1 - rise); m.reach = (.50 * back - .16 * low) * (1 - rise);
    v.set(at.x, land.height(at.x, at.z) + mix(.16, .34, rest), at.z); if (back > .25) v.copy(this.grab); m.see = v.clone ? (this.see ??= new Vector3()).copy(v) : v;
    if (this.up > .98) this.end();
  }
  prepare() {
    const { m, feet, at, land } = this, d = Math.hypot(m.x - at.x, m.z - at.z); this.ux = (m.x - at.x) / d; this.uz = (m.z - at.z) / d; this.far = d; this.heading = m.heading; this.set = false;
    const [L, R] = feet.both; L.held = R.held = true; this.A = { ankle: R.ankle.clone(), turn: R.turn.clone() }; const rx = this.uz, rz = -this.ux; // right of the person
    this.Z = { ankle: new Vector3(), turn: new Quaternion(), toe: new Quaternion(), roll: 0 }; feet.lie(this.Z, at.x + this.ux * FRONT + rx * .185, at.z + this.uz * FRONT + rz * .185, m.heading - 9 * DEG); feet.stand(this.Z);
    this.taken = this.onTake(TAKE); this.right = { x: rx, z: rz };
    // where each branch will lie: its tip over the middle, over a stone of the ring, its end on the ground
    this.taken.forEach((b, i) => {
      const a = FAN[i % FAN.length] * DEG, c = Math.cos(a), s = Math.sin(a), tx = this.ux * c - rx * s, tz = this.uz * c - rz * s, tip = .05 + .02 * (i % 3), end = tip + b.length - .03, floor = (x) => land.height(at.x + tx * x, at.z + tz * x);
      const h1 = floor(RING) + STONES + b.r0 + .012 * i, h2 = floor(end) + b.r1, slope = (h2 - h1) / (end - RING); b.way = new Vector3(tx, slope, tz).normalize(); b.lie = new Vector3(at.x + tx * tip, h1 - slope * (RING - tip), at.z + tz * tip); // the tip
      b.bunch = { a: i * 1.9, r: .016 + .008 * (i % 2) }; b.off = new Vector3(); b.turn0 = null; b.fall = null;
    });
    const a = 52 * DEG, c = Math.cos(a), s = Math.sin(a); this.mean.set(this.ux * c - rx * s, 0, this.uz * c - rz * s); this.lay.set(at.x, 0, at.z).addScaledVector(this.mean, .54); this.lay.y = land.height(this.lay.x, this.lay.z) + .27;
  }

  /** The left hand; called by the pose when the trunk is where it will be. */
  hands([a], pose) {
    const t = this.t; if (t < 0) return; const { m, ux, uz, right: { x: rx, z: rz }, at } = this, load = pose.b[B.load], free = 1 - ease(.05, .55, this.up), p = this.hand;
    // where the branches are held: their left ends, on the back
    this.grab.set(0, 0, 0); for (const b of this.taken) this.grab.addScaledVector(b.grip, 1 / this.taken.length); this.grab.sub(load.rest).applyQuaternion(load.turn).add(load.at);
    const near = between(T.reach, t), slide = between(T.slide, t), swing = between(T.swing, t), lay = between(T.lay, t), warm = between(T.warm, t), g = m.y;
    const place = (o, back, side, up) => o.set(at.x + ux * back + rx * side, g + up, at.z + uz * back + rz * side); // metres from the hearth towards the person, to their right, up
    p.copy(a.goal).lerp(this.grab, near); // from the strap back to the load
    place(v, 1.24, -.66, 1.02); p.lerp(v, slide * .92); place(v, .86, -.52, .62); p.lerp(v, swing); p.lerp(this.lay, lay); place(v, .60, -.17, .64 + .02 * Math.sin(t * 1.7)); p.lerp(v, warm * free + 0); if (free < 1) p.lerp(a.goal, 1 - free);
    // how it holds: thumb towards the long end of the wood; then open, palm to the fire
    const b = this.taken[0], hold = near * (1 - between(T.open, t)); if (b) { X.copy(b.axis).applyQuaternion(b.world ?? load.turn); v.set(ux * .2, -.6, uz * .2).lerp(w.set(rx, -.45, rz), swing).normalize(); a.x.lerp(X, near * (1 - warm) * free); a.y.lerp(v, near * (1 - warm) * free); }
    X.set(rx, .25, rz); Y.set(-ux * .80, .62, -uz * .80); a.x.lerp(X, warm * free); a.y.lerp(Y, warm * free);
    a.goal.copy(p); a.curl = mix(1, mix(mix(1, .35, ease(.72, .95, t) * (1 - ease(1.08, 1.16, t))), .22, between(T.open, t)), free); a.open = warm * free > .5; this.held = hold;
  }

  /** The branches between the load and the ground. */
  wood(pose, bundle) {
    const { t } = this; if (t < T.slide[0] || !this.taken.length) return; const load = pose.b[B.load], swing = between([T.swing[0] - .06, T.swing[1]], t), arm = pose.arms[0], hand = arm.goal;
    this.taken.forEach((b, i) => {
      const h = bundle.held[b.i] ??= { at: new Vector3(), turn: new Quaternion() }; if (b.still) return;
      if (!b.turn1) { r.copy(load.turn); v.copy(b.axis).applyQuaternion(r); b.turn1 = new Quaternion().setFromUnitVectors(v, b.way).multiply(r); const spread = (i - 1.5) * .09, m = this.mean; b.turn2 = new Quaternion().setFromUnitVectors(v, w.set(m.x + this.right.x * spread, -.20, m.z + this.right.z * spread).normalize()).multiply(r); b.turn3 = new Quaternion().setFromUnitVectors(v, w.set(this.ux * .95 + this.right.x * .2, -.28, this.uz * .95 + this.right.z * .2).normalize()).multiply(r); b.off.copy(b.grip).sub(load.rest).applyQuaternion(load.turn).add(load.at).sub(hand); b.world = new Quaternion(); }
      const fall = clamp((t - T.lay[1] + .10 - i * .045) / .17, 0, 1);
      // out of the load it swings behind the back, never through it
      if (fall <= 0) { b.world.slerpQuaternions(load.turn, b.turn3, swing); q.slerpQuaternions(b.turn3, b.turn2, swing); b.world.slerp(q, swing); q.copy(b.world); X.copy(b.axis).applyQuaternion(q); v.set(Math.cos(b.bunch.a), Math.sin(b.bunch.a), 0).multiplyScalar(b.bunch.r); w.copy(b.off).lerp(v, ease(T.slide[0], T.slide[1], t)).add(hand); b.from ??= { p: new Vector3(), q: new Quaternion() }; b.from.p.copy(w); b.from.q.copy(q); } // w: where the hand holds it
      else { const u = fall * fall; b.world.slerpQuaternions(b.from.q, b.turn1, ease(0, 1, fall)); w.copy(b.lie).addScaledVector(b.way, b.hold); w.lerpVectors(b.from.p, w, u); if (fall >= 1) b.still = true; }
      h.turn.copy(b.world); h.at.subVectors(b.joint, b.grip).applyQuaternion(b.world).add(w);
    });
    if (t > T.done && !this.laid) { this.laid = true; this.onLaid?.(); }
  }

  end() { const { m, feet } = this; for (const f of feet.both) f.held = false; feet.both[0].roll = 0; Object.assign(m, { kneel: 0, held: false, bow: 0, pelvisPitch: 0, reach: 0, see: null }); this.at = null; this.t = -1; this.up = -1; }
}
