// The eye that follows. Every view says where it would like to be (position, turn, tilt, lens); a change of view is one move that
// starts softly from wherever the eye is and ends softly in the new view, even while that one moves on. During a move the person
// travels over the picture from their old place in it to their new one, as if an operator kept hold of them.
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, DEG, ease, mix, settle, share, Spring, wander, wrap } from './math.js';
import { Boom, Soft } from './boom.js';
import { scout } from './scout.js';

const FOLLOW = { far: 5.0, side: 1.0, high: 2.3, fov: 40 }, CHEST = 1.35, TO_FLAME = [.12, .5, .95], TO_PERSON = [.35, 1, 1.7];
const spring = (speed, damping) => new Spring(speed / (2 * Math.PI), damping); // as in the painting

/** One picture: where the eye is, where it looks (radians, turn > 0 to the left, tilt > 0 up) and the tangent of half its height. */
class Shot { constructor() { this.p = new Vector3(); this.turn = 0; this.tilt = 0; this.lens = .36; } }

export function createRig(land, walker) {
  const camera = new PerspectiveCamera(35.3, 1, .15, 16000); camera.rotation.order = 'YXZ';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const shot = new Shot(), out = new Shot(), from = new Shot(), speed = new Vector3(), walk = new Vector3(), NONE = new Vector3(), push = new Vector3(), bow = new Vector3(), then = new Vector3(), last = new Vector3(), chest = new Vector3(), v = new Vector3(), away = new Vector3(), at = new Vector3();
  let view = 'picture', options = {}, w = 1, h = 1, aspect = 1, name = null, clock = 0, t = 1, D = 0, arc = 0, aside = 0, round = false, pinch = 0, fresh = true, lift = new Soft(0, 9, 2.5), rested = 9, upright = 0;
  const hand = { turn: spring(2.3, .78), tilt: spring(2.3, .85), side: spring(3, .74), rise: spring(3, .8) }, look = { turn: 0, tilt: 0, toTurn: 0, toTilt: 0 };
  const lens = { y: .32, tilt: 0, turn: 0, left: 0, right: 0, lean: 0 };

  // ---------------------------------------------------------------- the views
  const views = {
    /** The eye of the painting, exactly; a hand's breadth of play. */
    picture: {
      place(o) {
        const b = calm.matches ? 0 : 1, way = clamp(hand.turn.x, -1.06, 1.06); o.p.set(hand.side.x * .55 + b * .035 * Math.sin(clock * .31), 134.5 + hand.rise.x * .22 + b * .03 * Math.sin(clock * .52 + 1), 0);
        o.turn = -(lens.turn + way * mix(lens.left, lens.right, ease(-1, 1, way))) * DEG; o.tilt = (lens.tilt + hand.tilt.x * lens.lean + b * .05 * Math.sin(clock * .43)) * DEG; o.lens = lens.y;
      },
    },
    /** From above: the whole way down with all its places. */
    overlook: {
      begin() { // as the land proposes it for this window; a step back if one of the places would be outside
        const it = this.it = land.near?.overlook?.(aspect, walker.position) ?? land.views.overlook, a = it.turn * DEG; this.lens = Math.tan(it.fov / 2 * DEG); this.turn = a; this.tilt = it.tilt * DEG;
        let need = 0; if (!it.beside) for (const id in land.sites) { if (id === 'xiao') continue; const s = land.sites[id], dx = s.x - it.position.x, dz = s.z - it.position.z, far = -dx * Math.sin(a) - dz * Math.cos(a), side = dx * Math.cos(a) - dz * Math.sin(a); if (far > 1) need = Math.max(need, Math.abs(side) + 6 - far * this.lens * aspect); }
        this.back = clamp(need / (this.lens * aspect), 0, 60);
      },
      place(o) {
        const { it } = this, k = it.play ?? 1, b = calm.matches ? 0 : k, c = Math.cos(this.turn), s = Math.sin(this.turn), x = hand.side.x * 1.6 * k + b * 1.3 * Math.sin(clock * .11), y = hand.rise.x * .7 * k + b * .5 * Math.sin(clock * .147 + 1), z = this.back + b * .8 * Math.sin(clock * .083 + 2);
        o.p.set(it.position.x + c * x + s * z, it.position.y + y + this.back * .35, it.position.z - s * x + c * z); o.turn = this.turn - hand.turn.x * 2.2 * DEG + look.turn - b * .35 * DEG * Math.sin(clock * .13 + .4); o.tilt = this.tilt + hand.tilt.x * 1.1 * DEG + look.tilt; o.lens = this.lens;
      },
      play: [28 * DEG, 14 * DEG, -16 * DEG],
    },
    /** Over the shoulder. */
    follow: {
      pivot: new Vector3(), far: false, yaw: 0, grade: 0, run: 0, turnSpeed: 0, bump: new Spring(1.6, .5), sway: new Spring(.8, .6), boom: new Boom(land),
      begin() { // from afar the eye comes straight towards them and goes round behind them afterwards, never past them
        const { position: p, heading: a, speed: v } = walker, dx = p.x - out.p.x, dz = p.z - out.p.z; this.pivot.set(p.x + Math.sin(a) * v / 7, p.y - fall() / 3.2, p.z + Math.cos(a) * v / 7); this.far = !fresh && !calm.matches && Math.hypot(dx, dz) > 14; this.yaw = this.far ? Math.atan2(-dx, -dz) : a; this.turnSpeed = this.bump.x = this.bump.v = this.sway.x = this.sway.v = 0; this.grade = this.slope(this.yaw); this.boom.reset();
      },
      slope(a) { const p = walker.position, s = Math.sin(a), c = Math.cos(a); return clamp((land.height(p.x - s * 3, p.z - c * 3) - land.height(p.x + s * 4.5, p.z + c * 4.5)) / 7.5, -.7, .7); },
      place(o, dt) {
        const p = walker.position, still = walker.speed < .3, b = calm.matches ? 0 : 1, { pivot, boom } = this; pivot.x += (p.x - pivot.x) * share(7, dt); pivot.z += (p.z - pivot.z) * share(7, dt); pivot.y += (p.y - pivot.y) * share(3.2, dt);
        // behind the person again, late, and never in a hurry; when the person is steered the turn has to be slower than theirs
        const off = wrap(walker.heading - this.yaw), rate = still ? .55 * off : walker.guided ? clamp(1.25 * off, -1.2, 1.2) : 1.55 * off / (1 + .9 * off * off); this.turnSpeed += ((this.far && t < D - 1.2 ? 0 : rate) - this.turnSpeed) * share(5, dt); if (rested > .7) this.yaw = wrap(this.yaw + this.turnSpeed * dt);
        this.grade += (this.slope(this.yaw) - this.grade) * share(1.6, dt); this.run += ((walker.mode === 'run' ? 1 : 0) - this.run) * share(1.4, dt); this.bump.step(dt); this.sway.step(dt);
        const { grade } = this, far = mix(FOLLOW.far, 6.9, upright) + .4 * this.run, high = FOLLOW.high + .3 * upright - (grade < 0 ? .22 : .50) * grade * far, up = clamp(Math.atan2(high - CHEST, far) - look.tilt * .85, -.10, 1.25), back = 1 - .28 * ease(0, .5, look.tilt);
        at.set(pivot.x, pivot.y + CHEST + b * this.bump.x, pivot.z); const c = Math.cos(this.yaw), s = Math.sin(this.yaw); at.x += c * b * this.sway.x; at.z -= s * b * this.sway.x;
        boom.hold(o.p, at, this.yaw + look.turn, up, far * back, mix(FOLLOW.side, .25, upright), dt);
        o.turn = this.yaw + look.turn + boom.round + b * .35 * DEG * wander(clock * .37, 3); o.lens = mix(Math.tan(FOLLOW.fov / 2 * DEG), Math.tan(25 * DEG), upright);
        // the chest a little below the middle; lower when the land falls away before them, so that one sees where it leads
        const d = Math.hypot(o.p.x - at.x, o.p.z - at.z); o.tilt = Math.atan2(at.y - o.p.y, d) + mix(.4, 5, upright) * DEG + .11 * Math.abs(Math.atan(grade)) + .55 * Math.max(0, look.tilt) + b * .25 * DEG * wander(clock * .43, 4) + b * this.bump.x * .10;
      },
      play: [Math.PI, 32 * DEG, -38 * DEG],
    },
    /** Far off: a small person in a large land, dark before something bright. The eye holds still for a while and they walk through, then it is behind them again.
     *  Where there is no such picture it stays behind them, and looks again later. */
    wide: {
      at: new Vector3(), turn: 0, tilt: 0, lens: .3, since: 0, pan: 0, delay: 0, ok: false,
      begin() { this.ok = false; this.since = 3; },
      pick() { const it = this.found = scout(land, high, walker, out.p, speed, aspect, upright); this.ok = !!it && it.seen > .75 && it.hidden < 2; this.since = this.pan = 0; if (!this.ok) return; this.at.copy(it.p); this.turn = it.turn; for (let k = 0; k < 5; k++) this.at.y = Math.max(this.at.y, land.height(it.p.x + k * .8 * Math.cos(it.turn), it.p.z - k * .8 * Math.sin(it.turn)) + 1.3); this.tilt = it.tilt; this.lens = it.lens; this.delay = it.time; },
      place(o, dt) {
        this.since += dt; if (!this.ok) { views.follow.place(o, dt); if (this.since > 3 && t > D + .5 && walker.speed > .5 && walker.left > 34) { this.pick(); if (this.ok) change(this.delay); } return; }
        const b = calm.matches ? 0 : 1, drift = 3 * b * (1 - Math.exp(-this.since / 22)); lookAt(this.at, away); const x = wrap(away.x - this.turn - this.pan), edge = Math.atan(this.lens * aspect) * .60, over = Math.max(0, Math.abs(x) - edge) * Math.sign(x); if (this.since > this.delay * .5) this.pan += over * share(1.4, dt);
        o.p.set(this.at.x + drift * Math.cos(this.turn), this.at.y + b * .10 * Math.sin(clock * .21), this.at.z - drift * Math.sin(this.turn)); o.turn = this.turn + this.pan; o.lens = this.lens; const half = Math.atan(this.lens); o.tilt = clamp(this.tilt, away.y - half * .6, away.y + half * .72);
        if (t >= D && this.since > this.delay + 9) { this.ok = false; this.since = -6; views.follow.begin(); change(); }
      },
    },
    /** Low beside the fire: the words on the left, fire and person on the right, the valley behind them. */
    site: {
      fire: new Vector3(), eye: new Vector3(), turn: 0, lens: .33, right: 1, far: 5, up: 1.75, hidden: 0,
      begin() { // all around: the person right of the fire, the valley behind them, and nothing before them, that above all
        const s = options.site ?? walker.position, y = land.height(s.x, s.z), px = walker.position.x - s.x, pz = walker.position.z - s.z, there = Math.hypot(px, pz) < 4, a0 = there ? Math.atan2(px, pz) : (s.turn ?? 0) * DEG, reach = there ? Math.max(1, Math.hypot(px, pz)) : 1.5; this.fire.set(s.x, y, s.z);
        this.lens = mix(Math.tan(18.5 * DEG), Math.tan(26 * DEG), upright); const wish = mix(clamp(3.24 / (this.lens * aspect), 4.3, 6.4), 8.2, upright), { eye } = this; let best = -1e9, turn = 0, right = 1, far = wish, up = 2, hidden = 0;
        for (const rise of [0, .35, .8, 1.3]) for (const near of [1, .84, .70]) for (let k = -16; k <= 16; k++) {
          this.turn = k * 5.5 * DEG; this.far = wish * near; const sx = Math.sin(this.turn), cz = Math.cos(this.turn), hides = Math.sin(a0) * sx + Math.cos(a0) * cz; this.right = Math.sin(a0) * cz - Math.cos(a0) * sx; this.up = mix(1.75, 2.1, upright) + rise; this.stand(eye, this.turn);
          let worth = 1.3 * this.right - 2.7 * Math.max(0, hides - .72) - .8 * Math.max(0, eye.y - y - this.up) - .35 * Math.abs(this.turn + 40 * DEG) ** 1.2 - (1 - near) * 1.1 - rise * mix(.5, 1.2, upright) + this.goal(); if (worth + 1.5 < best) continue;
          for (const d of [8, 20, 45, 90]) worth += 1.5 * clamp((y + 1.2 - land.height(s.x - sx * d, s.z - cz * d)) / d, -.4, .25);
          if (worth > best) worth -= .9 * Math.min(this.crowded(), 1.4);
          let block = 0; for (const e of TO_FLAME) if (worth > best && this.blocked(s.x, y + e, s.z)) { block++; worth -= 3; } for (const e of TO_PERSON) if (worth > best && this.blocked(s.x + Math.sin(a0) * reach, y + e, s.z + Math.cos(a0) * reach)) { block++; worth -= 3; }
          if (worth > best) { best = worth; hidden = block; ({ turn, right, far, up } = this); }
        }
        Object.assign(this, { turn, right, far, up, hidden });
      },
      /** Where the eye stands when it looks this way: fire and person right of the words. */
      stand(o, a) { const s = Math.sin(a), c = Math.cos(a), slide = .60 * this.right - mix(.33, 0, upright) * this.lens * aspect * this.far; o.set(this.fire.x + s * this.far + c * slide, 0, this.fire.z + c * this.far - s * slide); o.y = Math.max(this.fire.y + this.up, wall(o.x, o.z) + .55); return o; },
      /** The last fire, far away in the same picture: best between the words and the near fire, never behind the words. */
      goal() {
        const it = land.sites?.xiao; if (!it || options.id === 'xiao' || upright > .5) return 0;
        const dx = it.x - this.eye.x, dz = it.z - this.eye.z, s = Math.sin(this.turn), c = Math.cos(this.turn), x = (dx * c - dz * s) / Math.max(-dx * s - dz * c, 1) / (this.lens * aspect); return x > -1 && x < -.40 ? -.9 : x >= -.40 && x < .05 ? .6 : 0;
      },
      /** Its tilt: the fire a little below the middle, on upright windows above it. */
      sight(p) { return Math.atan2(this.fire.y + .62 - p.y, this.far) + mix(.12, -.34, upright) * Math.atan(this.lens); },
      /** How much of the lower part of the picture would be filled by something right before the lens. */
      crowded() {
        const { eye, turn, lens } = this, t = this.sight(eye), s = Math.sin(turn), c = Math.cos(turn), st = Math.sin(t), ct = Math.cos(t); let sum = 0;
        for (const v of [-.94, -.55, -.15]) for (const h of [-.94, -.5, 0, .5, .94]) {
          const r = h * lens * aspect, u = v * lens, f = ct - u * st, dx = c * r - s * f, dy = st + u * ct, dz = -s * r - c * f, l = Math.hypot(dx, dy, dz);
          for (let k = .3; k < 3.2; k += .32) { const y = high(eye.x + dx / l * k, eye.z + dz / l * k); if (y > eye.y + dy / l * k) { if (k < 1 || y > this.fire.y + .35) sum += 1.2 - k / 3.2; break; } }
        }
        return sum;
      },
      blocked(x, y, z) { const { eye } = this, n = Math.ceil(eye.distanceTo(at.set(x, y, z)) / .3); for (let k = 0; k < n; k++) { const u = k / n; if (high(mix(eye.x, x, u), mix(eye.z, z, u)) + .10 * (1 - u) > mix(eye.y, y, u)) return true; } return false; },
      place(o) {
        const a = this.turn + look.turn, b = calm.matches ? 0 : 1; this.stand(o.p, a); o.p.y += Math.sin(-look.tilt) * 3 + b * .02 * Math.sin(clock * .5); o.p.x += b * .05 * Math.sin(clock * .23); o.p.z += b * .05 * Math.sin(clock * .19 + 1);
        o.turn = a; o.lens = this.lens; o.tilt = this.sight(o.p) + look.tilt * .3;
      },
      play: [34 * DEG, 14 * DEG, -10 * DEG],
    },
  };

  /** Turn and tilt from a point to the person's chest; also left in o as x and y. */
  function lookAt(p, o) { const dx = chest.x - p.x, dy = chest.y - p.y, dz = chest.z - p.z; o.y = Math.atan2(dy, Math.hypot(dx, dz)); return o.x = Math.atan2(-dx, -dz); }

  /** A wide picture stands still, the place behind the person moves along with them. */
  const fixed = () => view === 'wide' && views.wide.ok, along = () => view === 'follow' || view === 'wide' && !views.wide.ok;

  /** From now on the eye moves over to the view it has just been given, in so many seconds: near the person in a curve around them, over
   *  long ways in a line that keeps clear of the hills. */
  function change(seconds) {
    if (fresh || calm.matches) { D = 0; t = 1; return; }
    lookAt(out.p, away); from.turn = wrap(out.turn - away.x); from.tilt = out.tilt - away.y; from.lens = Math.log(out.lens); place(1 / 60); from.p.subVectors(out.p, shot.p); from.lens -= Math.log(shot.lens);
    D = Math.max(seconds ?? 0, clamp(1.35 + .75 * Math.log2(1 + from.p.length() / 5), 1.7, 6.2)); t = arc = 0; lift.set(0);
    // aside: how far beside the middle the person would be from the new place. A wide picture waits for them; until they are there they may pass behind it, and the angle must not jump
    lookAt(shot.p, away); aside = from.turn + wrap(shot.turn - away.x - from.turn); if (fixed()) { soon(D); const there = wrap(shot.turn - Math.atan2(shot.p.x - then.x, shot.p.z - then.z)); aside = there + wrap(shot.turn - away.x - there); }
    const r0 = Math.hypot(out.p.x - chest.x, out.p.z - chest.z), r1 = Math.hypot(shot.p.x - chest.x, shot.p.z - chest.z); round = !fixed() && r0 < 14 && r1 < 14;
    if (round) {
      const a1 = Math.atan2(shot.p.x - chest.x, shot.p.z - chest.z); let a = wrap(Math.atan2(out.p.x - chest.x, out.p.z - chest.z) - a1), least = Infinity;
      for (const b of [a, a - Math.sign(a) * 2 * Math.PI]) for (const close of [0, .25, .45]) { // on the side where there is room, or over what is in the way, or closer by the person
        let need = 0; for (let k = 1; k < 12; k++) { const u = k / 12, high = 4 * u * (1 - u), r = mix(r1, r0, u) * (1 - close * high); need = Math.max(need, (wall(chest.x + Math.sin(a1 + b * u) * r, chest.z + Math.cos(a1 + b * u) * r) + .3 + .3 * high - mix(shot.p.y, out.p.y, u)) / high); }
        const cost = Math.abs(b) * 1.3 + need + close * 2.4; if (cost < least) { least = cost; a = b; arc = Math.min(need, 5); pinch = close; }
      }
      D = Math.max(D, 1 + Math.abs(a) * (r0 + r1) / 2 / 3.4);
      from.p.set(a, out.p.y - shot.p.y, r0 - r1); swing(push, out.p, speed); swing(v, shot.p, along() ? walk : NONE); push.sub(v); return;
    }
    push.copy(speed); if (along()) push.sub(walk); bow.set(0, 0, 0); if (view === 'picture') return; // how the eye moved until now, as the new place sees it
    const N = 24, on = along() ? 1 : 0, long = Math.hypot(from.p.x, from.p.z) || 1; let miss = 0, side = 1, x0 = 0, z0 = 0;
    /** Where the eye (v) and the person (then) are at a time of the move; returns how far bow and arc count there. */
    const sample = (k) => { const time = D * k / N, u = settle(1, 0, time, D), mid = 4 * u * (1 - u); soon(time); v.subVectors(then, chest).multiplyScalar(on).add(shot.p); v.x += settle(from.p.x, push.x, time, D) + bow.x * mid; v.y += settle(from.p.y, push.y, time, D); v.z += settle(from.p.z, push.z, time, D) + bow.z * mid; return mid; };
    for (let k = 1; k < N; k++) { // never right past the person, and the faster the farther from them
      const mid = sample(k), x1 = v.x - then.x, z1 = v.z - then.z, dx = x1 - x0, dz = z1 - z0;
      if (k > 1 && mid > .25) { const f = clamp(-(x0 * dx + z0 * dz) / (dx * dx + dz * dz || 1), 0, 1), x = x0 + dx * f, z = z0 + dz * f, want = f > 0 && f < 1 ? clamp(Math.hypot(dx, dz) * N / D * .8, 5, 45) : 5, more = (want - Math.hypot(x, z)) / mid; if (more > miss) { miss = more; side = Math.sign(x * from.p.z - z * from.p.x) || 1; } } x0 = x1; z0 = z1;
    }
    bow.set(from.p.z / long, 0, -from.p.x / long).multiplyScalar(side * Math.min(50, miss));
    for (let k = 1; k < N; k++) { // clear of the hills, and with a free sight on the person
      const mid = sample(k); if (mid < .25) continue; let need = wall(v.x, v.z) + .4 + 2 * mid - v.y;
      for (let i = 2; i < 9; i++) { const f = i / 9; need = Math.max(need, Math.min(12, (land.height(mix(then.x, v.x, f), mix(then.z, v.z, f)) + .3 - mix(then.y, v.y, f)) / f)); } arc = Math.max(arc, need / mid);
    }
    arc = Math.min(arc, 45);
  }
  /** Where their chest will be in so many seconds. */
  function soon(time) { if (walker.guided) { walker.ahead(walker.speed * time, then); then.y += CHEST; } else then.copy(chest).addScaledVector(walk, time); }
  /** The eye on its way at a time of the move, as things stand now: around the person, or in a line that is lifted by arc and bent by bow. */
  function path(o, time) {
    const p = shot.p, left = settle(1, 0, time, D), mid = 4 * left * (1 - left), dx = settle(from.p.x, push.x, time, D), dy = settle(from.p.y, push.y, time, D) + arc * mid, dz = settle(from.p.z, push.z, time, D);
    if (!round) return o.set(p.x + dx + bow.x * mid, p.y + dy, p.z + dz + bow.z * mid);
    const a = Math.atan2(p.x - chest.x, p.z - chest.z) + dx, r = (Math.hypot(p.x - chest.x, p.z - chest.z) + dz) * (1 - pinch * mid); return o.set(chest.x + Math.sin(a) * r, p.y + dy, chest.z + Math.cos(a) * r);
  }
  /** How fast a point that moves with u goes around the person (x), up (y) and away from them (z). */
  function swing(o, p, u) { const x = p.x - chest.x, z = p.z - chest.z, r = Math.hypot(x, z) || 1, a = u.x - walk.x, b = u.z - walk.z; return o.set((a * z - b * x) / (r * r), u.y, (a * x + b * z) / r); }
  /** Ground, and the stones near the person. */
  function high(x, z) { return views.follow.boom.high(x, z); }
  const wall = (x, z) => Math.max(high(x, z), high(x + .35, z), high(x - .35, z), high(x, z + .35), high(x, z - .35));
  /** Metres a second the person is going up. */
  const fall = () => walker.speed * (walker.m?.slope ?? 0);
  function place(dt) { views[view].place(shot, dt); }

  const rig = {
    camera, get view() { return view; }, get turn() { return out.turn / DEG; }, get tilt() { return out.tilt / DEG; }, get moving() { return t < D; },
    /** picture | overlook | follow | wide | site ({ site }); cut: at once */
    to(next, more = {}) {
      if (next === view && next !== 'site' && next !== 'wide' && !more.cut) return; if (!views[next]) return; const was = view; view = next; options = more; look.toTurn = look.toTilt = 0; if (next !== 'follow' || was === 'picture') look.turn = look.tilt = 0; if (more.cut) fresh = true; views[view].begin?.();
      if (next !== 'wide') change(was === 'picture' ? 3.6 : next === 'site' ? 2.6 : undefined); // the wide view begins behind the person
    },
    /** Degrees, dx > 0 looks to the left, dy > 0 up. */
    drag(dx, dy) { const p = views[view].play; if (!p) return; rested = 0; look.toTurn = clamp(look.toTurn + dx * DEG, -p[0], p[0]); look.toTilt = clamp(look.toTilt + dy * DEG, p[2], p[1]); },
    /** The pointer, -1..1 to the right and up; the painting and the view from above answer to it. */
    point(x, y) { hand.turn.to = hand.side.to = clamp(x, -1, 1); hand.tilt.to = hand.rise.to = clamp(y, -1, 1); },
    /** nameRight: where the name ends (0..1 of the width) while it stands on the cliff of the painting, else nothing. */
    resize(width, height, nameRight = null) {
      w = width; h = height; aspect = w / h; name = nameRight; upright = 1 - ease(.62, 1.15, aspect); camera.aspect = aspect;
      const wide = ease(.5, 1.5, aspect), y = lens.y = Math.min(Math.tan(mix(44, 35.3, wide) / 2 * DEG), Math.tan(38 * DEG) / aspect), x = y * aspect, swing = Math.min(43.4 - Math.atan(x) / DEG, mix(3.2, 4.8, wide)), cliff = name === null ? swing : -14.3 - Math.atan((name * 2 - 1) * x) / DEG;
      Object.assign(lens, { tilt: mix(-5.4, -3.2, wide), turn: mix(.9, 0, wide) + Math.min(0, cliff), left: swing, right: clamp(cliff, 0, swing), lean: mix(1.1, 1.5, wide) }); if (view === 'wide') views.wide.lens = Math.tan(mix(16.5, 24, upright) * DEG); else if (view !== 'follow') views[view].begin?.(); if (fresh) update(1 / 60);
    },
    update, views,
  };

  /** Follows the person's chest, without the small shakes. */
  function anchor(dt) {
    v.copy(walker.position); v.y += CHEST; if (fresh) { chest.copy(v); walk.set(0, 0, 0); return; } walk.copy(chest);
    chest.x += (v.x - chest.x) * share(12, dt); chest.z += (v.z - chest.z) * share(12, dt); chest.y += (v.y - chest.y) * share(5, dt); walk.subVectors(chest, walk).divideScalar(dt);
  }

  function update(dt) {
    clock += dt; rested += dt; for (const k in hand) hand[k].step(dt); anchor(dt);
    // the hand looks around; when it rests the eye comes back, sooner while they walk
    look.turn += (look.toTurn - look.turn) * share(11, dt); look.tilt += (look.toTilt - look.tilt) * share(11, dt); const back = view === 'follow' ? (walker.speed > .4 ? 1.1 : 6) : 2.6; if (rested > back) { const k = share(1.5 * ease(back, back + 1.2, rested), dt); look.toTurn -= look.toTurn * k; look.toTilt -= look.toTilt * k; }
    if (view === 'follow' && Math.abs(look.toTurn) > 2.4 && walker.speed < .3) { views.follow.yaw = wrap(views.follow.yaw + look.turn); look.toTurn -= look.turn; look.turn = 0; } // all the way around
    t += dt; place(dt); last.copy(out.p);
    if (t < D && !fresh) {
      const left = settle(1, 0, t, D), limit = Math.atan(shot.lens * aspect), half = Math.atan(shot.lens); path(out.p, t);
      if (view !== 'picture') { // softly over what the line would touch in the next second, as planned and as it moves now
        let need = -9; const far = out.p.distanceTo(shot.p) / (speed.length() + .01);
        for (let k = 0; k < 6; k++) {
          const u = k * .2, s = Math.min(u, far); path(v, t + u); if (along()) v.addScaledVector(walk, u); need = Math.max(need, wall(v.x, v.z) + .6 - v.y);
          if (k && k < 5) need = Math.max(need, wall(out.p.x + speed.x * s, out.p.z + speed.z * s) + .6 - out.p.y - Math.max(0, speed.y) * s);
        }
        lift.step(Math.max(0, need) * ease(D, D - .8, t), dt); out.p.y += lift.x; const g = high(out.p.x, out.p.z) + .22; if (out.p.y < g) { lift.x += g - out.p.y; out.p.y = g; }
      }
      // where the person is in the picture: from their old place to their new one, never out of it unless they were or will be
      lookAt(shot.p, away); aside = fixed() ? aside + wrap(shot.turn - away.x - aside) : from.turn + wrap(shot.turn - away.x - from.turn); const b = shot.tilt - away.y, end = view === 'overlook' ? 1 : (1 - left) ** (fixed() ? 12 : 4), start = left ** 4;
      const wide = Math.max(limit * .8, Math.abs(aside) * end, Math.abs(from.turn) * start), tall = Math.max(half * .85, Math.abs(b) * end, Math.abs(from.tilt) * start); lookAt(out.p, away);
      out.turn = wrap(away.x + clamp(mix(aside, from.turn, left), -wide, wide)); out.tilt = away.y + clamp(mix(b, from.tilt, left), -tall, tall); out.lens = Math.exp(Math.log(shot.lens) + from.lens * left);
    } else { out.p.copy(shot.p); out.turn = shot.turn; out.tilt = shot.tilt; out.lens = shot.lens; lift.step(0, dt); if (lift.x > 1e-4) { lookAt(out.p, away); out.tilt -= away.y; out.p.y += lift.x; lookAt(out.p, away); out.tilt += away.y; } }
    if (fresh) speed.set(0, 0, 0); else if (dt > 0) speed.lerp(v.subVectors(out.p, last).divideScalar(dt), share(10, dt));
    fresh = false; camera.position.copy(out.p); camera.rotation.set(clamp(out.tilt, -1.4, 1.2), out.turn, 0); camera.fov = 2 * Math.atan(out.lens) / DEG; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  walker.onStep?.((step) => { if (view !== 'follow') return; const f = views.follow; f.bump.v -= .055 * step.strength; f.sway.v += .018 * step.side * step.strength; });
  return rig;
}
