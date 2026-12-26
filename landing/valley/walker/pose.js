// From the feet up: legs, pelvis, trunk under its load, head, arms, staff. Every part follows the one below it a little late.
import { Euler, Quaternion, Vector3 } from 'three';
import { B } from './body.js';
import { clamp, DEG, Dip, ease, mix, share, Spring, wander, wrap } from './math.js';
import { ARC } from './feet.js';
import { frame, Limb } from './limb.js';
import { Soft } from './boom.js';

const e = new Euler(0, 0, 0, 'YXZ'), q = new Quaternion(), p = new Vector3(), pole = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), up = new Vector3(0, 1, 0);
const turned = (out, pitch, yaw, roll) => out.setFromEuler(e.set(pitch, yaw, roll, 'YXZ')); // pitch > 0 leans back, yaw > 0 turns left, roll > 0 leans left
const BIG = 1.13, PIVOT = new Vector3(0, 1.45, .08).multiplyScalar(BIG); // where the load hangs on the shoulders
const TIPTOE = { up: .074, ahead: .083 }; // where the ankle comes when a foot rolls over its ball

export class Pose {
  constructor(body, land, feet) {
    Object.assign(this, { body, land, feet }); const b = this.b = body.bones, k = B;
    this.legs = [k.left, k.right].map((s, i) => ({ side: i ? 1 : -1, foot: feet.both[i], thigh: b[s.thigh], shin: b[s.shin], bootBone: b[s.foot], toe: b[s.toe], limb: new Limb(b[s.thigh], b[s.shin], b[s.foot].rest) }));
    this.arms = [k.left, k.right].map((s, i) => { const [x, y] = [0, 3].map((o) => new Vector3().fromArray(body.palms, i * 9 + o)); return { side: i ? 1 : -1, clav: b[s.clav], arm: b[s.arm], fore: b[s.fore], hand: b[s.hand], fingers: b[s.fingers], tips: b[s.tips], thumb: b[s.thumb], limb: new Limb(b[s.arm], b[s.fore], b[s.hand].rest), palm0: frame(new Quaternion(), x, y).invert(), curl: 1, goal: new Vector3(), x: new Vector3(), y: new Vector3(), wrist: new Vector3(), elbow: new Vector3(i ? .42 : -.42, -.25, .1) }; });
    const S = (...a) => new Spring(...a); Object.assign(this, {
      thud: S(3.1, .42), lean: S(1.7, .62, 3 * DEG), roll: S(1.7, .6), twist: S(2, .7), sway: new Soft(0, 18, 18), drop: new Soft(0, 18, 18), gait: 0, base: NaN, low: 0, sink: new Dip(), give: new Soft(0, 38, 9),
      loadPitch: S(1.75, .30), loadRoll: S(1.6, .26), loadYaw: S(1.9, .3), loadDrop: S(3.8, .3), headYaw: S(1.5, .9), headPitch: S(1.7, .85), rest: S(.42, .9, -1), pull: S(2.6, .4), clock: 0, reachOut: 0, balance: new Soft(0, 17, 7), lookDown: 0, restAt: 6, lookAt: 4, glance: 0,
      staff: { down: true, s: 0, lift: .1, still: 1, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, grip: 1.485, carry: 0, held: false, dir: new Vector3(0, 1, 0), from: new Vector3(0, 1, 0), top: new Vector3(), hand: new Vector3() },
      loadAt: new Vector3(), loadTurn: new Quaternion(), was: { lean: 0, roll: 0, twist: 0 },
    });
    this.Qp = b[B.pelvis].turn; this.Qc = b[B.chest].turn; this.Qh = b[B.head].turn; this.strap = new Vector3(-.134, 1.258, -.176).multiplyScalar(BIG);
  }
  /** A foot caught: the weight falls forward, the free hand goes out, the eyes go down. */
  stumble(side) { this.lean.v += 2.7; this.thud.v -= .42; this.roll.v += side * .55; this.twist.v += side * .8; this.loadPitch.v -= 1.3; this.loadRoll.v += side * 1.1; this.loadDrop.v -= .5; this.reachOut = .42; this.lookDown = 1.0; }

  /** How far the hips have to go down for the foot that comes next, so that it reaches the ground while the other one still stands on it. */
  before(pelvis, m) {
    const { next, until: t } = this.feet; if (!next || t > .62) return 0; const s = Math.sin(m.heading) * t, c = Math.cos(m.heading) * t, vx = c * m.aside - s * m.went, vz = -s * m.aside - c * m.went; let high = Infinity;
    for (const g of this.legs) { const f = g.foot, tip = f === next ? null : TIPTOE; if (tip && !f.down) continue; p.copy(tip ? f.ankle : f.goal); if (tip) { p.y += tip.up; p.x -= Math.sin(f.yaw) * tip.ahead; p.z -= Math.cos(f.yaw) * tip.ahead; }
      this.hang(g.thigh, pelvis); const long = g.limb.reach * .992, d = Math.hypot(g.thigh.at.x + vx - p.x, g.thigh.at.z + vz - p.z); high = Math.min(high, p.y + Math.sqrt(Math.max(long * long - d * d, .06)) - g.thigh.at.y); }
    return clamp(high, -.40, 0);
  }

  hang(child, parent) { child.at.subVectors(child.rest, parent.rest).applyQuaternion(parent.turn).add(parent.at); return child; }

  /** m: x y z heading speed turning slope gain run load wind{x,z,strength} look exert kneel … ; everything in the world */
  update(dt, m) {
    const { b, feet, legs, arms, Qp, Qc, Qh } = this, { left: BL, right: BR } = B, [L, R] = feet.both, c = Math.cos(m.heading), s = Math.sin(m.heading), t = this.clock += dt;
    const across = (o) => (o.x - m.x) * c - (o.z - m.z) * s, along = (o) => -(o.x - m.x) * s - (o.z - m.z) * c, going = ease(.1, 1.2, m.speed), kneel = m.kneel ?? 0, up1 = 1 - kneel;

    // ---- weight: on one leg, then on the other
    this.gait += ((feet.going ? 1 : 0) - this.gait) * share(9, dt); // 0 standing, 1 walking
    const wL = .5 + .5 * this.gait * Math.cos(2 * Math.PI * (feet.phase + feet.rate * .04 - feet.duty / 2)), wR = 1 - wL, aL = across(L.ankle), aR = across(R.ankle), fL = along(L.ankle), fR = along(R.ankle);
    if (t > this.restAt) { this.restAt = t + 5 + 5 * Math.abs(wander(t, 3)); this.rest.to = this.rest.to < 0 ? .75 : -1; } this.rest.step(dt);
    const still = 1 - Math.max(going, feet.going ? .6 : 0), middle = (aL + aR) / 2 + this.rest.x * (aR - aL) * .20;
    this.sway.step(mix(middle, (wL * aL + wR * aR) * mix(.55, .36, going), this.gait), dt); this.drop.step(mix(this.rest.x * .055 * still, (wR - wL) * mix(.035, .068, going) * (1 - .4 * m.run), this.gait), dt);
    for (const f of feet.strikes) { const hard = clamp(.35 + .4 * m.speed + Math.max(-m.slope, 0) * 1.6 + m.run * .5, 0, 2); this.thud.v -= .20 * hard; this.loadDrop.v -= .42 * hard * m.load; this.lean.v += .16 * hard; this.pull.v += .8 * hard * m.load; this.loadRoll.v -= f.side * .30 * hard * m.load; this.loadYaw.v += f.side * .22 * hard * m.load; }
    this.thud.step(dt); this.pull.step(dt);

    // ---- pelvis: as high as the legs allow
    const pelvis = b[B.pelvis], land = this.land, lead = m.went / 11, gx = m.x - s * lead, gz = m.z - c * lead;
    const ground = (land.height(gx, gz) * 2 + land.height(gx - s * .28, gz - c * .28) + land.height(gx + s * .28, gz + c * .28) + land.height(gx + c * .2, gz - s * .2) + land.height(gx - c * .2, gz + s * .2)) / 6;
    if (this.base !== this.base) this.base = ground; this.base += (ground - this.base) * share(11, dt);
    this.low += ((feet.going ? mix(.010, .014, going) + .008 * m.load + .05 * Math.abs(m.slope) * going + .045 * m.run : .004 + .008 * Math.abs(this.rest.x)) + .035 * m.wade - this.low) * share(7, dt);
    const lean = this.lean.x, yawP = -clamp(fL - fR, -1.2, 1.2) * .115 * (1 - .4 * m.run) * (1 - kneel), pitchP = -.32 * lean - 1.5 * DEG * going + (m.pelvisPitch ?? 0);
    turned(Qp, pitchP, m.heading + yawP, this.drop.x + .25 * this.roll.x);
    const ox = this.sway.x * (1 - .6 * kneel), oz = .17 * lean * (1 - kneel); // the hips go back when the shoulders go forward
    pelvis.at.x = m.x + c * ox + s * oz; pelvis.at.z = m.z - s * ox + c * oz; pelvis.at.y = this.base + pelvis.rest.y - this.low; this.sink.step(kneel ? 0 : this.before(pelvis, m), feet.until, dt); pelvis.at.y += this.sink.x + this.thud.x; if (kneel) pelvis.at.y = mix(pelvis.at.y, m.kneeling + .4 * this.thud.x, kneel);
    // what a standing leg cannot reach in spite of that: its heel comes up, then it pulls them down, softly
    let pull = 0; const high = pelvis.at.y; pelvis.at.y -= this.give.x;
    for (const g of legs) {
      const f = g.foot; if (!f.down) continue; this.hang(g.thigh, pelvis); const long = g.limb.reach * .994;
      if (!f.held && along(f.ankle) < along(g.thigh.at) + .05) for (let k = 0, d = g.thigh.at.distanceTo(f.ankle); k < 7 && d > long; k++) { if (f.roll < -.92) { f.stretched = true; break; } const was = d; f.roll -= .06; feet.stand(f); d = g.thigh.at.distanceTo(f.ankle); if (d < long) { f.roll += .06 * (long - d) / (was - d); feet.stand(f); } }
      const d = Math.hypot(g.thigh.at.x - f.ankle.x, g.thigh.at.z - f.ankle.z); pull = Math.max(pull, g.thigh.at.y + this.give.x - f.ankle.y - Math.sqrt(Math.max(long * long - d * d, .06)));
    }
    this.give.step(pull, dt); if (pull - this.give.x > .035) this.give.x = pull - .035; pelvis.at.y = high - this.give.x;
    for (const g of legs) {
      const f = g.foot, a = m.heading + .5 * (yawP + wrap(f.face - m.heading)); this.hang(g.thigh, pelvis); const out = mix(.10, g.side < 0 ? .02 : .26, kneel); pole.set(-Math.sin(a) + c * g.side * out, .05 * (1 - kneel), -Math.cos(a) - s * g.side * out);
      g.limb.solve(f.ankle, pole); g.bootBone.at.copy(f.down ? f.ankle : g.limb.end); g.bootBone.turn.copy(f.turn); this.hang(g.toe, g.bootBone); g.toe.turn.copy(f.toe);
    }

    // ---- trunk: into the hill, into the wind, under the load
    const wind = m.wind, headwind = -(wind.x * -s + wind.z * -c) * wind.strength, sidewind = (wind.x * c - wind.z * s) * wind.strength, breath = Math.sin(t * mix(1.5, 3.4, m.exert)) * mix(.5, 1.5, m.exert) * DEG;
    this.lean.to = (mix(2.0, 7, going) + mix(1.4, 8.5, going) * m.load + 5 * m.run) * DEG + (m.slope > 0 ? .80 : .64) * Math.atan(m.slope) * mix(.4, 1, going) + clamp(m.gain * .040, -.10, .13) + clamp(headwind, -.6, 1) * 4 * DEG + (m.bow ?? 0);
    this.roll.to = (wL - wR) * mix(.020, .045, going) - this.rest.x * .030 * still + clamp(m.turning * m.speed * .055, -.16, .16) + sidewind * 2.5 * DEG;
    this.twist.to = -.55 * yawP + clamp(m.turning * .13, -.3, .3) + (m.reach ?? 0); this.lean.step(dt); this.roll.step(dt); this.twist.step(dt);
    turned(Qc, -this.lean.x + breath * .5, m.heading + this.twist.x, this.roll.x); const spine = b[B.spine], chest = b[B.chest]; spine.turn.slerpQuaternions(Qp, Qc, .5); this.hang(spine, pelvis); this.hang(chest, spine);

    // ---- the load hangs on the shoulders and comes late
    this.loadPitch.to = -this.lean.x * .92; this.loadRoll.to = this.roll.x * 1.25 + this.drop.x * .55; this.loadYaw.to = this.twist.x; this.loadDrop.to = 0;
    this.loadPitch.step(dt); this.loadRoll.step(dt); this.loadYaw.step(dt); this.loadDrop.step(dt);
    turned(this.loadTurn, this.loadPitch.x + this.loadDrop.x * .5, m.heading + this.loadYaw.x, this.loadRoll.x); const load = b[B.load]; load.turn.copy(this.loadTurn);
    p.subVectors(PIVOT, chest.rest).applyQuaternion(Qc).add(chest.at); load.at.subVectors(load.rest, PIVOT).applyQuaternion(load.turn).add(p); load.at.y += clamp(this.loadDrop.x, -.05, .05);

    // ---- head: looks where the way goes, or at what is pointed out
    let toYaw = clamp(m.turning * .32, -.7, .7), toPitch = mix(-3, -9, going) * DEG + .55 * Math.atan(m.slope) - .04 * m.rough * going;
    const look = m.see ?? m.look; if (look) { const dx = look.x - m.x, dy = look.y - this.b[B.head].at.y, dz = look.z - m.z; toYaw = wrap(Math.atan2(-dx, -dz) - m.heading); toPitch = Math.atan2(dy, Math.hypot(dx, dz)); if (Math.abs(toYaw) > 2) toYaw = Math.sign(toYaw) * .9; }
    else if (t > this.lookAt) { this.lookAt = t + mix(3.5, 5.5, still) + 2 * wander(t, 8); this.glance = Math.abs(this.glance) > .1 ? 0 : wander(t * 3.1, 9) * mix(.35, .6, still); } if (!look) toYaw += this.glance;
    if ((this.lookDown -= dt) > 0) { toPitch = -.62; toYaw *= .3; }
    this.headYaw.to = clamp(toYaw, -1.15, 1.15); this.headPitch.to = clamp(toPitch, -.75, .4); this.headYaw.step(dt); this.headPitch.step(dt);
    turned(Qh, this.headPitch.x - .12 * this.lean.x + .3 * this.thud.x, m.heading + this.headYaw.x + .3 * this.twist.x, .35 * this.roll.x - .10 * this.headYaw.x); const neck = b[B.neck], head = b[B.head]; neck.turn.slerpQuaternions(Qc, Qh, .45); this.hang(neck, chest); this.hang(head, neck);

    // ---- arms
    const sag = clamp(this.pull.x * .02, -.05, .05) - .03 * (this.loadDrop.x < 0 ? this.loadDrop.x * 10 : 0);
    for (const a of arms) { this.hang(a.clav, chest); turned(q, 0, 0, a.side * (sag + breath * .25) * 1); a.clav.turn.multiplyQuaternions(Qc, q); this.hang(a.arm, a.clav); }
    this.staffOn(dt, m, arms[1]); this.strapOn(dt, m, arms[0]); m.fire?.hands(arms, this);
    for (const a of arms) this.arm(a);
  }

  /** A hand on its goal: x along the thumb side of what it holds, y along the fingers. */
  arm(a) {
    const Qc = this.Qc; X.copy(a.x).normalize(); Y.copy(a.y).addScaledVector(X, -a.y.dot(X)).normalize(); Z.crossVectors(X, Y); const back = -a.side; // out of the back of the hand
    a.hand.turn.copy(frame(q, X, Y)).multiply(a.palm0); a.wrist.copy(a.goal).addScaledVector(Y, -.0836).addScaledVector(Z, back * .034 * (a.open ? 0 : 1));
    pole.set(a.side * .72, -.66, .30).applyQuaternion(Qc); a.limb.solve(a.wrist, pole); a.hand.at.copy(a.limb.end);
    X.copy(a.x).normalize(); Y.copy(a.y).addScaledVector(X, -a.y.dot(X)).normalize(); const curl = a.curl;
    a.fingers.turn.setFromAxisAngle(X, a.side * mix(-.15, 1.15, curl)).multiply(a.hand.turn); this.hang(a.fingers, a.hand); a.tips.turn.setFromAxisAngle(X, a.side * mix(-.35, 2.25, curl)).multiply(a.hand.turn); this.hang(a.tips, a.fingers);
    a.thumb.turn.setFromAxisAngle(Y, -a.side * mix(-.1, .95, curl)).multiply(a.hand.turn); this.hang(a.thumb, a.hand);
  }

  strapOn(dt, m, a) { // the left hand holds the strap of the load
    const chest = this.b[B.chest]; a.goal.subVectors(this.strap, chest.rest).applyQuaternion(this.Qc).add(chest.at); a.goal.y -= clamp(-this.loadDrop.x * .35, -.01, .015); a.x.set(.12, 1, .22).applyQuaternion(this.Qc); a.y.set(1, .28, -.10).applyQuaternion(this.Qc); a.curl = 1; a.open = false;
    this.reachOut -= dt; this.balance.step(this.reachOut > 0 ? 1 : 0, dt); const out = this.balance.x; if (out < .01) return; // to the side, for balance
    p.set(-.60, -.10, -.26).applyQuaternion(this.Qc).add(chest.at); a.goal.lerp(p, out); p.set(.1, .15, -1).applyQuaternion(this.Qc); a.x.lerp(p, out); p.set(-1, -.35, -.25).applyQuaternion(this.Qc); a.y.lerp(p, out); a.curl = 1 - .8 * out; a.open = out > .5;
  }

  staffOn(dt, m, a) { // the right hand walks with the staff: it is set with every left heel and stays there until the body has passed
    const { staff, feet, land } = this, c = Math.cos(m.heading), s = Math.sin(m.heading), k = ease(.1, 2, m.speed), walking = feet.going && m.speed > .3, phase = feet.phase, HOLD = .60;
    const place = (o, side, ahead) => { o.x = m.x + c * side - s * ahead; o.z = m.z - s * side - c * ahead; return o; };
    // the hand, as seen from the body: ahead when the staff is set, beside the hip when it leaves
    const pass = walking ? (phase < HOLD ? phase / HOLD : 1 - ease(0, 1, (phase - HOLD) / (1 - HOLD))) : .42; staff.still += ((walking ? 0 : 1) - staff.still) * share(walking ? 30 : 7, dt); staff.pass = (staff.pass ?? .42) + (pass - (staff.pass ?? .42)) * share(walking ? 30 : 5, dt);
    place(staff.hand, mix(.575, .50, k), mix(.26 - .16 * (m.kneel ?? 0), mix(.50, .02, staff.pass), k)); staff.hand.y = this.b[B.chest].at.y + mix(-.055, .06, k);
    // in a trot it is carried, level, beside the hip
    const carry = m.run > .45 && walking ? 1 : 0; staff.carry += (carry - staff.carry) * share(carry ? 5.5 : 7, dt); if (carry) { staff.down = false; staff.s = 0; staff.held = true; }
    if (staff.held) {
      const pump = Math.sin(2 * Math.PI * (phase + .12)), b = staff.carry, yaw = m.heading + this.twist.x * .6, hc = Math.cos(yaw), hs = Math.sin(yaw);
      X.set(m.x + c * .43 - s * (.05 + .13 * pump), this.b[B.pelvis].at.y + .035 + .03 * Math.abs(pump) + this.thud.x, m.z - s * .43 - c * (.05 + .13 * pump)); staff.hand.lerp(X, ease(0, 1, b)); staff.grip += (mix(1.485, 1.05, b) - staff.grip) * share(12, dt);
      Y.set(hs * .96 + hc * .10, .20 + .05 * pump, hc * .96 - hs * .10); staff.dir.lerp(Y.normalize(), share(9, dt)).normalize(); p.copy(staff.hand).addScaledVector(staff.dir, -staff.grip); staff.x = p.x; staff.y = p.y; staff.z = p.z;
      if (!carry) { Object.assign(staff, { held: false, down: false, s: 0, fx: p.x, fy: p.y, fz: p.z, left: walking ? phase : 0, time: .42 }); }
    }
    const astray = Math.hypot(staff.x - m.x - (c * .67 - s * .31), staff.z - m.z - (-s * .67 - c * .31)), out = walking ? phase >= HOLD && phase < .9 : astray > .30 && !m.held;
    if (staff.down && out) { staff.down = false; staff.s = 0; staff.fx = staff.x; staff.fy = staff.y; staff.fz = staff.z; staff.left = walking ? phase : 0; staff.time = walking ? 0 : .5; }
    const wish = clamp(1.485 - .55 * m.slope, 1.2, 1.56); if (m.kneel) staff.grip += (mix(1.485, .98, m.kneel) - staff.grip) * share(9, dt); else if (staff.down && !walking) staff.grip += (1.485 - staff.grip) * share(5, dt);
    if (!staff.down && !staff.held) {
      const rate = staff.time ? 1 / staff.time : feet.rate / (1 - staff.left), rest = (1 - staff.s) / Math.max(staff.time ? rate : feet.pace / (1 - staff.left), .5), way = m.heading + m.turning * rest * .5, hc = Math.cos(way), hs = Math.sin(way), ahead = mix(.50 * k + .22, .31, staff.still), side = mix(.57, .67, staff.still);
      if (staff.s < .85) { const near = staff.s ? share(22, dt) : 1, x = mix(staff.tx, m.x - hs * m.speed * rest + hc * side - hs * ahead, near), z = mix(staff.tz, m.z - hc * m.speed * rest - hs * side - hc * ahead, near), y = land.height(x, z); if (staff.s < .4 || Math.abs(y - staff.ty) < .05) { staff.tx = x; staff.tz = z; staff.ty = y; } } // not over an edge in the last moment
      staff.s = Math.min(1, staff.s + rate * dt); staff.grip += (wish - staff.grip) * share(8, dt); const u = staff.s, go = u * u * (3 - 2 * u); // the tip swings in an arc
      let lift = mix(.10, .17, k); if (u < .75) { for (let i = 1; i < 6; i++) { const g = i / 6; lift = Math.max(lift, (land.height(mix(staff.fx, staff.tx, g), mix(staff.fz, staff.tz, g)) + .03 - mix(staff.fy, staff.ty, g)) / ARC[i]); } staff.lift += (Math.min(lift, .45) - staff.lift) * share(u < .1 ? 60 : 12, dt); } // over what lies between
      staff.x = mix(staff.fx, staff.tx, go); staff.z = mix(staff.fz, staff.tz, go); staff.y = mix(staff.fy, staff.ty, go) + Math.sin(Math.PI * Math.pow(u, .85)) * ease(-.03, .24, u) * staff.lift;
      if (staff.s >= 1) { staff.down = true; staff.y = staff.ty; staff.set = true; }
    }
    p.set(staff.x, staff.y, staff.z); if (!staff.held) staff.dir.subVectors(staff.hand, p).normalize(); staff.hand.copy(p).addScaledVector(staff.dir, staff.grip);
    // where the arm is too short the hand slides along the staff
    const chest = this.b[B.chest].at; X.subVectors(staff.hand, a.arm.at); const far = a.limb.reach * .97 + .06, along = X.dot(staff.dir), over = X.lengthSq() - far * far; if (over > 0) staff.hand.addScaledVector(staff.dir, clamp(-along - Math.sign(-along) * Math.sqrt(Math.max(along * along - over, 0)), -.5, .5));
    a.elbow.lerp(X.subVectors(a.fore.at, chest), share(10, dt));
    a.goal.copy(staff.hand); a.x.copy(staff.dir); a.y.subVectors(staff.hand, chest).sub(a.elbow).normalize(); a.y.x -= s * .25; a.y.z -= c * .25; a.curl = 1; a.open = false;
    const bone = this.b[B.staff]; bone.at.copy(p); bone.turn.setFromUnitVectors(STAFF, staff.dir);
  }
}
const STAFF = new Vector3(.475 - .60, 1.72 + .15, -.20 + .27).normalize();
