// How the figure moves: a gait whose feet stand on the planet until they are lifted, and springs for everything that follows late.
//
// The feet live in the planet's space. A foot is planted (nothing moves it, the body goes over it, the heel peels off around the toe) or
// it swings towards the place where the body will need it. So there is no sliding to correct. The rest is a toddler: a step is a small
// fall from one foot to the other, the trunk rolls over the foot it stands on, arms swing too far, the big head arrives last.
import { Vector3 } from 'three';
import { rest } from './body.js';
import { atEase, setJoints } from './joints.js';

const TAU = Math.PI * 2, { sin, cos, abs, sign, min, max, sqrt, atan2, exp, PI } = Math;
export const clamp = (x, a = 0, b = 1) => min(max(x, a), b), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export class Spring {
  constructor(hz, damping, x = 0) { this.x = x; this.v = 0; this.w = hz * TAU; this.d = damping; }
  to(goal, dt) { this.v += (this.w * this.w * (goal - this.x) - 2 * this.d * this.w * this.v) * dt; return this.x += this.v * dt; }
}
/** The same accidents every time. */
export function chance(seed) { let a = seed; return (from = 0, to = 1) => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return from + ((t ^ t >>> 14) >>> 0) / 4294967296 * (to - from); }; }

const STANCE = .058, TOE = .056, HEEL = .036, BEAT = (v) => 1.32 + .70 * v, DUTY = (v) => clamp(.64 - .118 * v, .34, .64); // cycles a second; how long a foot stands

/** frame: { origin, up, side, ahead } of the figure in the planet's space; ground(dir): distance from the middle. */
export function createMotion(body, frame, ground) {
  const pose = atEase(), random = chance(7), steps = new Set(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();
  const feet = [-1, 1].map((side) => ({ side, at: new Vector3(), heading: new Vector3(), yaw: 0, up: false, t: 0, time: .18, from: new Vector3(), fromHeading: new Vector3(), fromPitch: 0, pitch: 0, shift: 0, lift: .04, centre: new Vector3(), facing: new Vector3() }));
  const s = {
    drop: new Spring(4.2, .34), pitch: new Spring(2.6, .52), roll: new Spring(2.4, .55), twist: new Spring(3.4, .5), bow: new Spring(3, .5),
    look: new Spring(2.1, .62), nod: new Spring(2.7, .42), lean: new Spring(2.5, .40), x: new Spring(4, .7), z: new Spring(3, .7),
    swing: [new Spring(4.6, .48), new Spring(4.6, .48)], spread: [new Spring(3.2, .42, .5), new Spring(3.2, .42, .5)], bend: [new Spring(4, .6, .34), new Spring(4, .6, .34)], hand: [new Spring(5.5, .34), new Spring(5.5, .34)], sit: new Spring(1.35, .78), fly: new Spring(3, .7),
  };
  let strain = 0, phase = 0, walking = false, still = 0, leap = null, level = 0, blink = 3, act = null, next = 3, waving = 0, sat = 0, gazeYaw = 0, gazeNod = 0;

  const toFigure = (p, out) => { const x = v3.copy(p).sub(frame.origin); return out.set(x.dot(frame.side), x.dot(frame.up), -x.dot(frame.ahead)); };
  const yawOf = (h) => atan2(-h.dot(frame.side), h.dot(frame.ahead));
  /** A place (x, z) in the figure's space, on the ground, and a heading turned by yaw to the left. */
  function onGround(x, z, yaw, at, heading) {
    at.copy(frame.origin).addScaledVector(frame.side, x).addScaledVector(frame.ahead, -z).normalize(); const up = v3.copy(at); const g = ground(at); at.multiplyScalar(leap || !level ? g : clamp(g, level - .24, level + .24));
    heading.copy(frame.ahead).multiplyScalar(cos(yaw)).addScaledVector(frame.side, -sin(yaw)); heading.addScaledVector(up, -heading.dot(up)).normalize();
  }
  /** Where the middle of a sole is when the foot is tipped around its toe (pitch above 0) or its heel. */
  const tipped = (at, heading, pitch, out) => { const l = pitch > 0 ? TOE : -HEEL; return out.copy(at).addScaledVector(heading, l - l * cos(pitch)).addScaledVector(v3.copy(at).normalize(), abs(l) * sin(abs(pitch))); };
  function lift(foot, time, high) { foot.up = true; foot.early = false; foot.t = 0; foot.time = time; foot.lift = high; foot.from.copy(foot.centre); foot.fromHeading.copy(foot.facing); foot.fromPitch = foot.pitch; }
  function plant(foot, strength) { foot.up = foot.early = false; foot.t = 1; for (const fn of steps) fn({ foot: foot.side < 0 ? 'left' : 'right', dir: v1.copy(foot.at).normalize(), strength }); }
  /** How far along its heading a sole should move so that it lies flat: on the stone or beside it, not across its edge. */
  const TRY = [0, .03, -.03, .06, -.06, .09, -.09], SOLE = [TOE, 0, -HEEL];
  function flatter(at, heading) {
    for (const d of TRY) { let least = 1e9, most = 0; for (const z of SOLE) { const g = ground(v2.copy(at).addScaledVector(heading, d + z).normalize()); least = min(least, g); most = max(most, g); } if (most - least < .018) return d; }
    return 0;
  }
  /** Aims a swinging foot at the place where the body will need it: `late` seconds from now, on a way that bends by `turn` a second. */
  function aim(foot, speed, turn, late, narrow = 0) {
    const a = turn * late, d = speed * late, x = foot.side * (STANCE - narrow), ahead = d * cos(a / 2) + x * sin(a), side = x * cos(a) - d * sin(a / 2), yaw = a - foot.side * .10; onGround(side, -ahead, yaw, foot.at, foot.heading);
    if (leap || speed < .1) { foot.shift = 0; return; }
    const want = flatter(foot.at, foot.heading); foot.shift = foot.t < .1 ? want : foot.shift + clamp(want - foot.shift, -.010, .010); if (abs(foot.shift) > 1e-3) onGround(side - foot.shift * sin(yaw), -ahead - foot.shift * cos(yaw), yaw, foot.at, foot.heading);
  }

  const motion = {
    pose, feet, get walking() { return walking; }, get sitting() { return sat > 0; }, /** How far a leap has come (0..1), or 0. */
    get leaping() { return leap ? max(leap.t, .001) : 0; }, get waving() { return waving > 0; }, still: () => still,
    onStep(fn) { steps.add(fn); return () => steps.delete(fn); },
    /** Puts both feet under the body at once. */
    place() { for (const foot of feet) { aim(foot, 0, 0, 0); foot.up = false; foot.pitch = 0; foot.centre.copy(foot.at); foot.facing.copy(foot.heading); } },
    wave() { waving = 2.3; still = 0; sat = 0; },
    sit() { sat = 1; act = null; }, rouse() { still = sat = 0; act = null; next = random(1.5, 3); },
    /** A hop: up to a step, down from one, or to a standstill. rise: how much higher the ground is there. */
    leap(rise = 0, time = .30, high = .06) { leap = { t: 0, time, rise, high: high + max(rise, 0) * .22 }; walking = false; for (const foot of feet) { lift(foot, time, .035); } sat = 0; },
    /** A landing after a fall. */
    land(force = 1) { leap = null; walking = false; motion.place(); s.drop.v -= 1.5 * force; s.nod.v += 3 * force; for (const i of [0, 1]) s.spread[i].v += 7 * force; },
    /** The height the body should have: between the grounds its two feet stand on, or are about to. */
    footing() { let sum = 0; for (const foot of feet) sum += foot.at.length(); return sum / 2; },
    /** now: { speed, wanted, turn (rad/s, + left), push (acceleration ahead), fall (vertical speed) }, gaze: { yaw, nod } or null */
    update(dt, now, gaze) {
      level = now.level; const { speed, turn } = now, climb = min(abs(now.fall) / .5, 1), k = clamp(speed / 1.15), run = smooth(1.4, 2.4, speed), beat = BEAT(speed) * (1 + .30 * climb + min(strain * 5, 1.5)), duty = DUTY(speed), moving = !now.flying && (speed > .14 || now.wanted > .14), flying = s.fly.to(now.flying ? 1 : 0, dt);
      still = moving || leap || now.flying || waving > 0 ? 0 : still + dt; if (moving && sat) motion.rouse();
      let air = 0;

      // --- feet
      if (now.flying) { // falling: legs hang and paddle
        leap = null; walking = false; for (const foot of feet) { aim(foot, speed, turn, .1); foot.up = true; foot.t = .5; }
      } else if (leap) {
        leap.t += dt / leap.time; const t = min(leap.t, 1); air = 4 * t * (1 - t) * leap.high;
        for (const foot of feet) { foot.t = t; aim(foot, speed, turn, (1 - t) * leap.time * (moving ? 1 : .5), 0); }
        if (t >= 1 && (leap.t > 1.7 || feet.every((foot) => level - foot.at.length() < .2))) { for (const foot of feet) plant(foot, 1); s.drop.v -= .9 + leap.high * 5; s.nod.v += 2.4; for (const i of [0, 1]) s.spread[i].v += 5; leap = null; walking = false; }
      } else if (moving) {
        if (!walking) { walking = true; const first = abs(turn) > .8 ? (turn > 0 ? 0 : 1) : toFigure(feet[0].at, v1).z > toFigure(feet[1].at, v2).z ? 0 : 1; phase = duty - first * .5; }
        phase = (phase + beat * dt) % 1; if (phase < 0) phase += 1;
        for (let i = 0; i < 2; i++) {
          const foot = feet[i], f = (phase + i * .5) % 1;
          if (f < duty && !foot.up && foot.strain > .34) { lift(foot, 0, .02); foot.early = true; } // the body has left this foot behind
          if (f < duty && foot.early) { foot.t = .02; aim(foot, speed, turn, (duty - f + 1 - duty) / beat); } else if (f < duty) { if (foot.up) { plant(foot, .4 + .6 * run); s.drop.v -= mix(.10, .34, run) * k; s.nod.v += .25 * k; } foot.t = 1; foot.stand = f / duty; }
          else { foot.early = false; if (!foot.up) lift(foot, 0, mix(.032, .052, k) + .030 * run); foot.t = (f - duty) / (1 - duty); aim(foot, speed, turn, ((1 - foot.t) * (1 - duty) + duty * mix(.44, .40, run)) / beat, .010 * k + .014 * run); }
        }
      } else {
        // standing: a foot that is not where it belongs takes a small step, one after the other
        if (walking) { walking = false; for (const foot of feet) if (foot.up) foot.time = .13 / max(1 - foot.t, .3); }
        let worst = null, need = 1;
        for (const foot of feet) {
          if (foot.up) { foot.t += dt / foot.time; aim(foot, speed, turn, (1 - min(foot.t, 1)) * foot.time); if (foot.t >= 1) { plant(foot, .15); s.drop.v -= .06; } continue; }
          toFigure(foot.at, v1); const off = Math.hypot(v1.x - foot.side * STANCE, v1.z) / .034 + abs(wrap(yawOf(foot.heading) + foot.side * .10)) / .42; if (off > need) { need = off; worst = foot; }
          foot.stand = .4;
        }
        if (worst && (need > 4 || !feet.some((foot) => foot.up && foot.t < .62))) lift(worst, abs(turn) > 1 || need > 4 ? .13 : .19, .030);
      }
      for (const foot of feet) {
        const p = pose.feet[foot.side < 0 ? 0 : 1];
        if (now.flying) {
          const a = sin(now.time * 13 + foot.side * 1.5); foot.pitch = .5 - .3 * a; foot.facing.copy(foot.heading); foot.centre.copy(frame.origin).addScaledVector(frame.side, foot.side * .066).addScaledVector(frame.up, .012).addScaledVector(frame.ahead, -.02 + .055 * a);
        } else if (foot.up) {
          const t = clamp(foot.t), e = t * t * (3 - 2 * t), down = -.30 * k * (leap ? .3 : 1), kick = foot.fromPitch + (mix(.25, 1.05, run) * k) * sin(min(t * 1.7, 1) * PI);
          foot.pitch = mix(kick, down, smooth(.25, .95, t)); tipped(foot.at, foot.heading, down, v1); const a = foot.from.length(), b = v1.length(), up = leap && abs(b - a) > .05 ? (b > a ? 1 - (1 - t) ** 3 : t ** 2.4) : e; // up a wall first, over it later
          foot.centre.lerpVectors(foot.from, v1, e).setLength(mix(a, b, up)).addScaledVector(frame.up, foot.lift * sin(PI * t ** .85)); { const g = ground(v2.copy(foot.centre).normalize()) + (leap ? 0 : .010 * sin(PI * t)), l = foot.centre.length(); if (l < g) foot.centre.multiplyScalar(g / l); } // over stones and steps, not through them
          foot.facing.lerpVectors(foot.fromHeading, foot.heading, e).normalize();
        } else {
          const u = foot.stand ?? .4; foot.pitch = -.30 * k * (1 - smooth(0, .22, u)) + mix(.62, .85, run) * k * smooth(.52, 1, u); if (!walking) foot.pitch = settle(foot.pitch0 ?? 0, dt); foot.pitch0 = foot.pitch;
          foot.facing.copy(foot.heading); tipped(foot.at, foot.heading, foot.pitch, foot.centre);
        }
        toFigure(foot.centre, p.at); p.yaw = yawOf(foot.facing); p.pitch = foot.pitch;
      }

      // --- hips, trunk, head
      const lap = (phase - duty / 2) * TAU, over = walking ? cos(lap) * k : 0, stride = walking ? cos(phase * TAU) * k : 0, hop = walking ? cos((phase * 2 - mix(.34, .66, run)) * TAU) * k : 0; // over: 1 above the left foot
      const breath = sin(now.time * 1.9) * (1 - k), drop = s.drop.to(0, dt), idle = idles(dt, now, k);
      const seat = s.sit.to(sat ? 1 : 0, dt), low = smooth(0, .85, seat), legs = sat ? smooth(.45, 1, seat) : low; // first the knees, then the seat, then the legs flop out
      pose.x = s.x.to(-over * mix(.020, .010, run) + idle.x, dt); pose.z = s.z.to(clamp(-now.push * .0016, -.02, .02) + idle.z, dt) + low * .05;
      pose.y = air - hop * mix(.019, .029, run) - .012 * k + clamp(drop, -.075, .05) + idle.y - low * .195 + breath * .0012;
      pose.squash = clamp(-drop * 3.2, -.10, .26) - air * .9 + breath * .012 + low * .05;
      pose.yaw = -stride * mix(.17, .12, run) + idle.yaw; pose.roll = s.roll.to(clamp(-turn * (.02 + speed * .050), -.34, .34), dt) - over * mix(.140, .080, run) + idle.roll;
      pose.pitch = s.pitch.to(.035 * k + .085 * run + clamp(now.push * .022, -.20, .24) + idle.pitch, dt) - low * .10;
      s.twist.x -= turn * dt * .35; pose.twist = s.twist.to(stride * mix(.36, .30, run), dt); pose.bow = s.bow.to(.02 * k + clamp(now.push * .012, -.1, .12) + hop * .03 + idle.bow, dt) + low * .05; pose.tilt = over * mix(.05, .03, run) - pose.roll * .15;
      s.look.x -= turn * dt * .85; const want = gaze ?? idle; gazeYaw = clamp(want.look ?? 0, -1.25, 1.25); gazeNod = clamp(want.nod ?? 0, -.55, .5);
      pose.look = clamp(s.look.to(gazeYaw, dt), -1.35, 1.35); pose.nod = s.nod.to(gazeNod + .02 - .05 * run + hop * .045, dt) + clamp(pose.pitch * .25, -.1, .1); pose.lean = s.lean.to(pose.roll * .55 + over * .03 + idle.lean, dt);
      blink -= dt; if (blink < 0) blink = random() < .22 ? .26 : random(1.8, 5.2); pose.blink = blink < .11 ? sin(clamp(blink / .11) * PI) : 0;

      // --- arms: against the legs, too far, and late
      waving = max(0, waving - dt);
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1, arm = pose.arms[i], w = i ? wavingWeight() : 0;
        const goal = side * stride * mix(.80, 1.05, run) + .10 * run + idle.arms - air * 3 + low * -.35;
        arm.swing = mix(s.swing[i].to(goal, dt), .12, w); arm.spread = s.spread[i].to(mix(.50 + .10 * k + .26 * run - clamp(now.fall ?? 0, -2, 2) * .28 + air * 9 + idle.spread + low * .06 + abs(idle.arms) * .1 + flying * (1.55 + .22 * sin(now.time * 21 + i * 2)), 1.98 + .36 * sin(now.time * 17), w), dt); /* to the side, so that the hand shows beside the big head from behind too */
        arm.bend = s.bend[i].to(mix(.34 + .22 * k + .62 * run + low * -.2, .30, w), dt); arm.hand = clamp(s.hand[i].to(clamp(-(s.swing[i].v) * .030, -.5, .5), dt), -.7, .7); arm.reach = 1 + w * .24 + clamp(air * .8, 0, .06); arm.turn = w * .5;
      }
      if (waving > 0) { pose.roll -= .09 * wavingWeight(); pose.lean += (-.15 + .06 * sin(now.time * 17 + 1)) * wavingWeight(); }

      if (legs > .001) sitDown(legs, now.time);
      reach(); setJoints(body, pose); return pose;
    },
  };
  const wavingWeight = () => smooth(0, .3, waving) * (1 - smooth(2.05, 2.3, waving));
  const settle = (x, dt) => x * exp(-dt * 18);

  /** Legs that are too short: a foot in the air is pulled along; under a planted one first the heel comes up, then the hips come down, then the trousers stretch a little. */
  function reach() {
    let deepest = 0; strain = 0;
    for (let i = 0; i < 2; i++) {
      const p = pose.feet[i], foot = feet[i], hx = (i ? 1 : -1) * rest.hip.x + pose.x, hy = rest.hip.y + pose.y, hz = pose.z; foot.strain = 0;
      for (let n = 0; n < 6; n++) {
        const c = cos(p.pitch), d = sin(p.pitch), ay = p.at.y + rest.ankle.y * c + rest.ankle.z * d, back = rest.ankle.z * c - rest.ankle.y * d, far = Math.hypot(hx - p.at.x, hy - ay, hz - p.at.z - back), l = far - rest.leg * 1.07;
        if (!n && !foot.up && walking) { foot.strain = l / rest.leg; strain = max(strain, foot.strain - .30); }
        if (l <= 0) break;
        if (foot.up) { if (l > rest.leg * .13) { const pull = 1 - rest.leg * 1.2 / far; p.at.x += (hx - p.at.x) * pull; p.at.y += (hy - ay) * pull; p.at.z += (hz - p.at.z - back) * pull; foot.centre.copy(frame.origin).addScaledVector(frame.side, p.at.x).addScaledVector(frame.up, p.at.y).addScaledVector(frame.ahead, -p.at.z); } break; }
        if (!walking || p.pitch < 0 || p.pitch > 1.15 || n === 5) { deepest = max(deepest, l * .8); break; }
        p.pitch = min(p.pitch + l * 9, 1.2); foot.pitch = foot.pitch0 = p.pitch; toFigure(tipped(foot.at, foot.heading, p.pitch, foot.centre), p.at);
      }
    }
    pose.y -= min(deepest, .06);
  }

  // --- what one does while standing
  const calm = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0, bow: 0, look: 0, nod: 0, lean: 0, arms: 0, spread: 0 }, idle = { ...calm };
  const acts = {
    around: { time: 4.6, play(t) { const a = t < 1.5 ? .85 : t < 3 ? -.75 : .15; idle.look = a; idle.nod = t < 1.5 ? -.10 : t < 3 ? .05 : -.02; idle.yaw = a * .12; idle.lean = -a * .10; } },
    rock: { time: 3.4, play(t) { const a = sin(t * TAU / 1.13) * smooth(0, .5, t) * (1 - smooth(2.8, 3.4, t)); idle.z = a * .017; idle.pitch = -a * .075; idle.arms = a * .35; idle.nod = a * .10; idle.y = abs(a) * .006; idle.tip = -a * .30; idle.look = .1; } },
    sway: { time: 4.2, play(t) { const a = sin(t * TAU / 2.1) * smooth(0, .6, t) * (1 - smooth(3.4, 4.2, t)); idle.x = a * .020; idle.roll = a * .060; idle.lean = a * .11; idle.arms = 0; idle.spread = abs(a) * .06; } },
    up: { time: 2.8, play(t) { const a = smooth(0, .5, t) * (1 - smooth(2.2, 2.8, t)); idle.nod = -.42 * a; idle.look = .25 * a; idle.pitch = -.05 * a; idle.arms = -.1 * a; } },
  };
  const names = Object.keys(acts); let last = 'up';
  function idles(dt, now, k) {
    Object.assign(idle, calm); idle.tip = 0; if (k > .05 || leap || now.flying || waving > 0) { act = null; next = max(next, 1.2); return idle; }
    if (sat) { const t = now.time; idle.look = .55 * sin(t * .43) + .25 * sin(t * .91 + 1); idle.nod = -.12 + .08 * sin(t * .6); idle.lean = .07 * sin(t * .8); return idle; }
    if (act) { act.t += dt; act.play(act.t); if (act.t > act.time) { act = null; next = random(.8, 2.6); } } else if ((next -= dt) < 0) { const other = names.filter((n) => n !== last); last = other[Math.floor(random(0, other.length))]; act = { ...acts[last], t: 0 }; }
    if (idle.tip) for (const foot of feet) if (!foot.up) foot.pitch0 = idle.tip;
    return idle;
  }
  /** Sitting: legs ahead, soles to the front, toes that sway. */
  function sitDown(low, time) {
    for (let i = 0; i < 2; i++) { const p = pose.feet[i], side = i ? 1 : -1, tip = -1.22 + .10 * sin(time * 2.1 + i); v1.set(side * .078, .050 * sin(-tip) + .004, -.215); p.at.lerp(v1, low); p.at.y += .03 * sin(PI * low); p.pitch = mix(p.pitch, tip, low); p.yaw = mix(p.yaw, -side * (.22 + .10 * sin(time * 2.1 + i * 2)), low); }
  }
  return motion;
}
export const wrap = (a) => a - TAU * Math.round(a / TAU);
