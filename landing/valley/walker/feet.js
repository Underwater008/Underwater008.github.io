// Where the feet go. A foot on the ground stays exactly where it was set; it rolls over its heel, then over its ball, and
// leaves for a place that is chosen ahead of the body. One clock (phase) runs through both: at 0 the left heel strikes, at .5 the right.
import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, DEG, ease, mix, share, wrap } from './math.js';

const ANKLE = .1107, HEEL = .0955, BALL = .1435, BEND = .0339, TOE = .19, LEVEL = HEEL / (HEEL + BALL); // metres in the boot; the sole bends a little above the ground
export const ARC = [0, .62, .93, 1, .93, .72, 0]; // how much of its lift a foot has on its way, in sixths
const e = new Euler(0, 0, 0, 'YXZ'), q = new Quaternion(), v = new Vector3();
/** Height and depth of the ankle over the point below it, when the boot rolls over its heel (roll > 0) or bends at the ball. */
const local = (roll) => { const h = roll > 0 ? 0 : BEND, p = roll > 0 ? HEEL : -BALL, c = Math.cos(roll), s = Math.sin(roll); return [h + (ANKLE - h) * c + p * s, p + (ANKLE - h) * s - p * c]; };

/** Length of a step at a speed; uphill and downhill they get shorter. */
export const stride = (speed, slope) => .72 * Math.sqrt(Math.max(speed, .06)) / (1 + (slope > 0 ? .60 * slope : -.50 * slope + 1.2 * slope * slope));

class Foot {
  constructor(side) {
    Object.assign(this, { side, down: true, s: 0, left: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, tilt: 0, roll: 0, weight: .5, lift: 0, strike: 0, fresh: false, held: false, nudgeX: 0, nudgeZ: 0, chosen: false, need: 0 });
    this.ankle = new Vector3(); this.goal = new Vector3(); this.turn = new Quaternion(); this.toe = new Quaternion(); // what the leg needs
    this.from = { ankle: new Vector3(), yaw: 0, pitch: 0, tilt: 0 }; this.to = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, tilt: 0 };
  }
}

export class Feet {
  constructor(land) { this.land = land; this.phase = 0; this.duty = .62; this.rate = this.pace = 0; this.going = false; this.both = [new Foot(-1), new Foot(1)]; this.strikes = []; this.trip = -1; this.haste = 1; this.floor = NaN; this.home = [{ x: -.115, z: 0, yaw: 6 * DEG }, { x: .235, z: -.055, yaw: -15 * DEG }]; }

  /** How a foot lies on the ground at a place: height of the point below the ankle, slope along and across it. The sole is stiff:
   *  it rests on what stands out under it, and is let in only a little. */
  lie(o, x, z, yaw) {
    const { land } = this, fx = -Math.sin(yaw), fz = -Math.cos(yaw), at = (a, b) => land.height(x + fx * a + fz * b, z + fz * a - fx * b), heel = at(-HEEL, 0), ball = at(BALL, 0), left = at(.10, .05), right = at(.10, -.05), middle = at(0, 0); // a: ahead, b: to the left
    o.x = x; o.z = z; o.yaw = yaw; o.pitch = clamp(Math.atan2(ball - heel, HEEL + BALL), -.62, .62); o.tilt = clamp(-Math.atan2(left - right, .1), -.32, .32); const y = Math.max(mix(heel, ball, LEVEL), middle - .012), p = Math.tan(o.pitch), t = Math.tan(o.tilt);
    const high = Math.max(left - .10 * p + .05 * t, right - .10 * p - .05 * t, middle, heel + HEEL * p, ball - BALL * p, at(-.07, .035) + .07 * p + .035 * t, at(-.07, -.035) + .07 * p - .035 * t, at(TOE, 0) - TOE * p);
    o.deep = high - y; o.y = y + clamp(o.deep - .015, 0, .06); return o;
  }

  /** Both feet at once at their places beside each other, for the first picture and after a jump. */
  put(x, z, heading) { const c = Math.cos(heading), s = Math.sin(heading); this.both.forEach((f, i) => { const h = this.home[i]; this.lie(f, x + c * h.x + s * h.z, z - s * h.x + c * h.z, heading + h.yaw); Object.assign(f, { down: true, roll: 0, s: 0, fresh: false, stretched: false }); this.stand(f); }); this.going = false; this.trip = -1; this.haste = 1; }

  stand(f) {
    q.setFromEuler(e.set(f.pitch, f.yaw, f.tilt, 'YXZ')); const [up, back] = local(f.roll); f.ankle.set(0, up, back).applyQuaternion(q); f.ankle.x += f.x; f.ankle.y += f.y; f.ankle.z += f.z;
    f.face = f.yaw; f.toe.copy(q); f.turn.setFromEuler(e.set(f.roll, 0, 0, 'YXZ')).premultiply(q);
    if (f.roll > 0) f.toe.copy(f.turn);
  }

  /** How far a standing foot is from where it would like to be: 1 is too far. */
  away(f, i, m) { const h = this.home[i], c = Math.cos(m.heading), s = Math.sin(m.heading), dx = m.x + c * h.x + s * h.z - f.x, dz = m.z - s * h.x + c * h.z - f.z; return Math.max(Math.hypot(dx, dz) / .17, Math.abs(wrap(m.heading + h.yaw - f.yaw)) / .55); }

  /** m: { x, z, heading, turning, went, aside, slope, run, rough, wade, held }; went and aside: how fast the body really gets on. */
  update(dt, m) {
    const { both } = this, [L, R] = both, moving = m.went > .16; this.strikes.length = 0;
    if (!this.going && !m.held) {
      const a = this.away(L, 0, m), b = this.away(R, 1, m);
      if (moving || Math.max(a, b) > 1) { // which foot first: the one that stays farther behind, or the one on the side one turns to
        const c = -Math.sin(m.heading), d = -Math.cos(m.heading), behind = (R.x - L.x) * c + (R.z - L.z) * d, first = moving && Math.abs(behind) > .07 ? (behind > 0 ? 0 : 1) : Math.abs(m.turning) > .3 ? (m.turning > 0 ? 0 : 1) : a > b ? 0 : 1;
        this.phase = (this.duty + (first ? .5 : 0)) % 1; this.going = true; L.fresh = R.fresh = false;
      }
    }
    const step = Math.max(stride(m.went, m.slope) * (1 - .22 * m.wade) * (1 - .13 * m.run), .05);
    this.duty = mix(mix(.68, .585, ease(.2, 2, m.went)), .43, m.run);
    const wanted = this.going ? Math.min(2.1, Math.max(m.went / (2 * step), moving ? .52 : .74, Math.abs(m.turning) * .5, this.late(m, dt))) : 0;
    this.pace = this.going && this.pace ? this.pace + (wanted - this.pace) * share(22, dt) : wanted; this.rate = this.pace;
    // a foot that caught on something: it hangs, then it hurries to where the weight is falling
    this.haste += ((this.trip < 0 || this.trip > .52 ? 1 : this.trip < .13 ? .12 : 1.5) - this.haste) * share(24, dt); this.rate *= this.haste; if (this.trip >= 0) { this.trip += dt; if (this.trip > 1.4) this.trip = -1; }
    this.phase = (this.phase + this.rate * dt) % 1;
    for (let i = 0; i < 2; i++) {
      const f = both[i], p = (this.phase + (i ? .5 : 0)) % 1; if (f.held) { f.weight = .5; continue; }
      if (f.fresh && p < .5) f.fresh = false;
      if (f.down && this.going && !m.held && !f.fresh && p >= this.duty - (f.stretched ? .10 : 0) && p < .97) this.leave(f, p);
      if (f.down) {
        const u = !this.going ? .3 : f.fresh ? 0 : Math.min(p / this.duty, 1), off = mix(.62, .50, ease(.6, 2, m.went)), late = Math.max(0, (u - off) / (1 - off)), double = (this.duty - .5) / this.duty;
        const rise = this.going && moving ? mix(24, 46, ease(.5, 2, m.went)) * DEG * late * Math.sqrt(late) : 0, strike = this.going ? f.strike * (1 - ease(0, .16, u)) : 0;
        f.roll += (strike - rise - f.roll) * share(this.going ? 34 : 12, dt); this.stand(f);
        f.weight = !this.going || !moving ? .5 : double > .02 ? ease(0, double, u) * (1 - ease(1 - double, 1, u)) : ease(0, .15, u) * (1 - ease(.85, 1, u));
      } else this.swing(f, i, dt, m);
    }
    // the foot that comes down next, and when; while it still stands its place is only expected
    const pL = this.phase, pR = (this.phase + .5) % 1, n = pL > pR ? 0 : 1, next = both[n]; this.next = this.going ? next : null; this.until = this.going ? (1 - Math.max(pL, pR)) / this.pace : 9;
    if (this.next && next.down) { this.plan(next, n, m, this.until); this.landing(next.goal, next, this.lie(next.aim ??= {}, next.planX, next.planZ, next.planYaw)); }
    // everything in place: rest
    if (this.going && !moving && L.down && R.down && this.away(L, 0, m) < 1 && this.away(R, 1, m) < 1) { this.going = false; for (const f of both) { f.strike = 0; f.fresh = false; } }
  }

  /** How fast the steps have to follow each other so that no foot is left behind: when they speed up, turn, or step up on something. */
  late(m, dt) {
    let rate = 0; const s = Math.sin(m.heading), c = Math.cos(m.heading), end = this.duty - .10; this.floor += (m.y - this.floor) * share(10, dt); if (!(Math.abs(this.floor - m.y) < 1)) this.floor = m.y;
    for (let i = 0; i < 2; i++) { const f = this.both[i], p = (this.phase + (i ? .5 : 0)) % 1; if (!f.down || f.fresh || p > end) continue; const behind = (f.x - m.x) * s + (f.z - m.z) * c, far = Math.max(.20, .74 - Math.max(0, this.floor - f.y - .10)); rate = Math.max(rate, (end - p) * m.went / Math.max(far - behind, .05)); }
    return rate;
  }

  leave(f, p) { f.down = f.stretched = false; f.left = p; f.s = 0; f.chosen = false; f.weight = 0; f.nudgeX = f.nudgeZ = f.wishX = f.wishZ = 0; f.from.ankle.copy(f.ankle); f.from.yaw = f.yaw; f.from.pitch = f.pitch + f.roll; f.from.tilt = f.tilt; }

  /** Where a foot would come down so many seconds from now, left in f.planX, planZ, planYaw: beside where the body will be then. */
  plan(f, i, m, rest) {
    const T = 1 / this.pace, standing = m.went < .16, h = this.home[i];
    // where the body will be when this foot comes down
    const way = m.heading + m.turning * rest * .5, x = m.x - (Math.sin(way) * m.went - Math.cos(way) * m.aside) * rest, z = m.z - (Math.cos(way) * m.went + Math.sin(way) * m.aside) * rest, heading = m.heading + m.turning * rest * (standing ? .7 : 1);
    // how much of a step it lands before the body: less downhill, where it comes down almost under them
    const ahead = standing ? -h.z : mix(clamp(.40 + (m.slope > 0 ? .30 : .75) * m.slope, .08, .50), .29, m.run) * T * m.went / 2, wide = standing ? h.x : f.side * (mix(.125, .088, ease(.4, 2, m.went)) + .03 * m.rough + .03 * m.wade);
    const yaw = standing ? heading + h.yaw : heading + m.turning * T * .18 - f.side * .10, c = Math.cos(heading), s = Math.sin(heading);
    f.planX = x + c * wide - s * ahead; f.planZ = z - s * wide - c * ahead; f.planYaw = yaw;
    f.strike = clamp(ease(.4, 1.7, m.went) * 19 * DEG * (1 - 2.6 * Math.max(m.slope, 0) - .5 * Math.max(-m.slope, 0)) * (1 - .75 * m.run) * (1 - .8 * m.wade), 0, .4);
  }

  /** The ankle when the heel strikes there. */
  landing(o, f, at) { q.setFromEuler(e.set(at.pitch, at.yaw, at.tilt, 'YXZ')); const [up, back] = local(f.strike); o.set(0, up, back).applyQuaternion(q); o.x += at.x; o.y += at.y; o.z += at.z; return o; }

  swing(f, i, dt, m) {
    const { to, from } = f, rest = (1 - f.s) * (1 - f.left) / this.pace, standing = m.went < .16; this.plan(f, i, m, rest); let tx = f.planX, tz = f.planZ; const yaw = f.planYaw;
    if (!f.chosen && f.s > .12) { f.chosen = true; const other = this.both[1 - i]; this.choose(f, tx, tz, yaw, standing ? .04 : Math.abs(this.land.height(tx, tz) - other.y) > .2 ? .17 : .11, other.y); }
    f.nudgeX += (f.wishX - f.nudgeX) * share(14, dt); f.nudgeZ += (f.wishZ - f.nudgeZ) * share(14, dt); tx += f.nudgeX; tz += f.nudgeZ;
    const free = f.s === 0 ? 1 : 1 - ease(.55, .92, f.s); const aim = this.lie(f.aim ??= {}, mix(to.x, tx, free), mix(to.z, tz, free), to.yaw + wrap(yaw - to.yaw) * free); if (f.s < .2 || Math.abs(aim.y - to.y) < .05 || Math.hypot(tx - to.x, tz - to.z) > .24) Object.assign(to, aim); // not over an edge in the last moment
    f.s = Math.min(1, f.s + this.rate * dt / (1 - f.left)); const t = f.s;
    // the ankle: from where it left to where the heel will strike
    this.landing(v, f, to);
    const go = mix(t * t * (3 - 2 * t), t, .12), a = from.ankle; f.ankle.lerpVectors(a, v, go);
    f.goal.copy(v);
    if (f.s <= .7) { let need = 0; for (let k = 1; k < 6; k++) { const g = k / 6; need = Math.max(need, (this.land.height(mix(a.x, v.x, g), mix(a.z, v.z, g)) + ANKLE + .035 - mix(a.y, v.y, g)) / ARC[k]); } f.need = need; } // over what lies between
    const high = mix(.026 + .012 * m.went + .05 * m.wade + .02 * m.rough, .10, m.run) + (standing ? .03 : 0);
    f.lift += (Math.max(high, Math.min(f.need, .6)) - f.lift) * (f.s < .1 ? 1 : share(18, dt)); f.ankle.y += Math.sin(Math.PI * Math.pow(t, mix(.82, 1, ease(.08, .25, f.lift)))) * f.lift + m.run * .17 * Math.sin(Math.PI * Math.min(1, t * 1.55)) * (t < .645 ? 1 : 0);
    // the boot: toe down when it leaves, level in the middle, toe up before it lands
    const droop = -(.22 + .30 * m.run) * Math.exp(-((t - .22) ** 2) / .02) * (from.pitch - f.pitch > -.35 ? 1 : .4);
    const pitch = mix(from.pitch, to.pitch, ease(0, .55, t)) + droop + f.strike * ease(.52, .94, t);
    f.face = from.yaw + wrap(to.yaw - from.yaw) * go; f.turn.setFromEuler(e.set(pitch, f.face, mix(from.tilt, to.tilt, go), 'YXZ')); f.toe.copy(f.turn).multiply(q.setFromEuler(e.set(.5 * (1 - ease(0, .3, t)) * clamp(-(from.pitch - f.pitch), 0, 1), 0, 0, 'YXZ')));
    f.weight = 0;
    if (f.s >= 1) { Object.assign(f, { down: true, fresh: true, x: to.x, y: to.y, z: to.z, yaw: to.yaw, pitch: to.pitch, tilt: to.tilt, roll: f.strike }); this.stand(f); this.strikes.push(f); }
  }

  /** Looks for a level spot close to where the foot would land anyway. */
  choose(f, x, z, yaw, far, level) {
    let best = Infinity; const o = f.look ??= {}, fx = -Math.sin(yaw), fz = -Math.cos(yaw), ground = this.land.height(x, z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const dx = (fx * a - fz * b * .55) * far, dz = (fz * a + fx * b * .55) * far; this.lie(o, x + dx, z + dz, yaw);
      const cost = Math.abs(o.pitch) * .5 + Math.abs(o.tilt) * 1.1 + Math.max(0, o.deep) * 9 + Math.abs(o.y - ground) * 1.2 + Math.max(0, Math.abs(o.y - level) - .15) * 1.6 + Math.hypot(a, b) * .055; if (cost < best) { best = cost; f.wishX = dx; f.wishZ = dz; }
    }
  }
}
