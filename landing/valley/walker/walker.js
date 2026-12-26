// The person: goes where one steers or sends them, at the pace the ground allows. feet.js sets the feet, pose.js builds the body on
// them, cloth.js and load.js hang on it. All of it runs on small steps of time and allocates nothing while walking.
import { Group, Vector3 } from 'three';
import { shared } from '../look.js';
import { B, BRANCHES, createBody } from './body.js';
import { Bundle } from './load.js';
import { Feet } from './feet.js';
import { Fireside } from './fireside.js';
import { Pose } from './pose.js';
import { Skirt } from './cloth.js';
import { createShadow } from './shadow.js';
import { clamp, ease, mix, share, wander, wrap } from './math.js';

const FANNED = [0, .22, -.22, .45, -.45, .75, -.75, 1.1, -1.1, 1.5, -1.5]; // radians to either side
const WALK = 2.25, RUN = 3.9, START = [-2.75, -45], KEEP_OFF = 1.5; // metres a second; where the painting has them; how far before a hearth they stop

export function createWalker(land) {
  const group = new Group(), feet = new Feet(land), hears = new Set(), taps = new Set();
  const m = { kneel: 0, bow: 0, pelvisPitch: 0, reach: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0, turning: 0, slope: 0, gain: 0, run: 0, load: 1, wind: { x: 0, z: 0, strength: 0 }, look: null, exert: 0, rough: 0, ledge: 0, wade: 0, went: 0, aside: 0, held: false, hurry: 0 };
  let body = null, pose = null, skirt = null, bundle = null, shadow = null, time = 0, steady = 0;
  const fire = m.fire = new Fireside(land, feet, m); let wishX = 0, wishZ = 0, wishRun = false, path = null, left = BRANCHES;

  const walker = {
    group, position: group.position, heading: 0, speed: 0, mode: 'stand',
    /** Branches on the back. Setting it takes them away unseen, for hearths that were lit before. */
    get load() { return left; }, set load(n) { left = clamp(n, 0, BRANCHES); bundle?.leave(left); },
    /** A direction in the world, length 0..1. It ends a way that was given with go(). */
    steer(x, z, run = false) { const d = Math.hypot(x, z); if (d > .05) path = null; const k = d > 1 ? 1 / d : 1; wishX = d > .05 ? x * k : 0; wishZ = d > .05 ? z * k : 0; wishRun = run; },
    /** Along points [[x, z], …]; run: in a trot. Before a hearth they stop so that there is room to kneel. */
    go(points, onArrive, { run = false } = {}) { const way = points.map(([x, z]) => [x, z]); if (!way.length) return; way.unshift([m.x, m.z]); shorten(way); path = { way, i: 0, onArrive, run, rest: Infinity }; wishX = wishZ = 0; },
    stop() { path = null; wishX = wishZ = 0; },
    /** Looks at a point (anything with x y z), or ahead again with null. */
    look(target) { m.look = target ?? null; },
    onStep(fn) { hears.add(fn); return () => hears.delete(fn); },
    /** Like onStep, for the staff. */
    onStaff(fn) { taps.add(fn); return () => taps.delete(fn); },
    /** Goes down on one knee before a hearth and lays branches with their ends over the middle; resolves when they lie there.
     *  They stay by the fire (stay, seconds) unless somebody steers them away. */
    layWood(point, { stay } = {}) {
      path = null; return new Promise((resolve) => { fire.start(point, { stay, onLaid() { resolve(fire.taken.length); }, onTake(n) { if (!bundle) return []; const taken = bundle.take(Math.min(n, left)); return taken; } }); });
    },
    /** At once at a place, as if they had stood there for a while. */
    place(x, z, heading = 0) { Object.assign(m, { x, z, y: land.height(x, z), heading, speed: 0, went: 0, aside: 0, turning: 0, gain: 0, run: 0 }); path = null; wishX = wishZ = 0; if (fire.busy) fire.end(); feet.put(x, z, heading); if (pose) settle(); tell(); },
    /** Whether they follow a way that was given with go(). */
    get guided() { return !!path; },
    /** Metres still to go on that way. */
    get left() { return path ? path.rest : 0; },
    /** Where they will be so many metres from here. */
    ahead(metres, out) {
      if (path) { let x = m.x, z = m.z; for (let i = path.i + 1; i < path.way.length; i++) { const [bx, bz] = path.way[i], l = Math.hypot(bx - x, bz - z); if (l >= metres) { const t = metres / l; return out.set(x + (bx - x) * t, 0, z + (bz - z) * t).setY(land.height(x + (bx - x) * t, z + (bz - z) * t)); } metres -= l; x = bx; z = bz; } return out.set(x, land.height(x, z), z); }
      const k = metres * Math.min(1, m.speed / 1.5), x = m.x - Math.sin(m.heading) * k, z = m.z - Math.cos(m.heading) * k; return out.set(x, land.height(x, z), z);
    },
    /** A foot catches on something, they catch themselves. */
    stumble() { const f = feet.both.find((o) => !o.down) ?? feet.both[0]; stumble(f.side); },
    update, m, feet, get pose() { return pose; }, get body() { return body; },
  };

  walker.ready = createBody().then((b) => {
    body = b; pose = new Pose(body, land, feet); skirt = new Skirt(body); bundle = new Bundle(body); shadow = createShadow(land, body.bones); body.mesh.renderOrder = 2; group.add(body.mesh, shadow.mesh); if (left < BRANCHES) bundle.leave(left); settle(); return walker;
  });

  /** A way that ends in a hearth ends before it. */
  function shorten(way) {
    const [ex, ez] = way[way.length - 1], hearth = Object.values(land.sites ?? {}).find((s) => Math.hypot(s.x - ex, s.z - ez) < .7); if (!hearth) return;
    while (way.length > 2 && Math.hypot(way[way.length - 2][0] - hearth.x, way[way.length - 2][1] - hearth.z) < KEEP_OFF + .3) way.splice(way.length - 2, 1);
    const [ax, az] = way[way.length - 2], d = Math.hypot(ax - hearth.x, az - hearth.z); if (d > KEEP_OFF) way[way.length - 1] = [hearth.x + (ax - hearth.x) / d * KEEP_OFF, hearth.z + (az - hearth.z) / d * KEEP_OFF]; else way.length = 1;
  }

  /** The wish that keeps them on their way: towards a point a little ahead on it, slower before the end. */
  const wish = { x: 0, z: 0, run: false };
  function follow() {
    if (!path) { wish.x = wishX; wish.z = wishZ; wish.run = wishRun; return; }
    const { way } = path; let best = Infinity, at = path.i, share_ = 0;
    for (let i = path.i; i < Math.min(way.length - 1, path.i + 4); i++) { const [ax, az] = way[i], [bx, bz] = way[i + 1], ex = bx - ax, ez = bz - az, t = clamp(((m.x - ax) * ex + (m.z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = Math.hypot(ax + ex * t - m.x, az + ez * t - m.z); if (d < best - .02) { best = d; at = i; share_ = t; } }
    path.i = at; let ahead = mix(.9, 2.4, m.speed / 3), x = way[way.length - 1][0], z = way[way.length - 1][1], rest = 0, found = false;
    for (let i = at; i < way.length - 1; i++) { const [ax, az] = way[i], [bx, bz] = way[i + 1], l = Math.hypot(bx - ax, bz - az), from = i === at ? share_ : 0, left = l * (1 - from); rest += left; if (!found) { if (left >= ahead) { const t = from + ahead / l; x = ax + (bx - ax) * t; z = az + (bz - az) * t; found = true; } else ahead -= left; } }
    path.rest = rest; const [ex, ez] = way[way.length - 1], near = Math.hypot(ex - m.x, ez - m.z);
    if (way.length === 1 || near < .18 || (near < .55 && rest < .5 && m.speed < .5)) { const done = path.onArrive; path = null; wish.x = wish.z = 0; done?.(); return; }
    const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz) || 1, pace = clamp(Math.sqrt(2 * 1.15 * Math.max(near - .05, 0)) / WALK, .22, 1); wish.x = dx / d * pace; wish.z = dz / d * pace; wish.run = path.run && rest > 3.5;
  }

  /** Around what stands in the way: of all directions near the wish the one where the land would push them back least. */
  const test = new Vector3(), pushed = (a, far) => { const x = m.x - Math.sin(a) * far, z = m.z - Math.cos(a) * far; test.set(x, 0, z); land.keep(test); let by = Math.hypot(test.x - x, test.z - z); for (const id in land.sites) { const o = land.sites[id], d = Math.hypot(x - o.x, z - o.z); if (d < 1.1) by += 1.1 - d; } return by; };
  function around(dt) {
    const want = Math.hypot(wish.x, wish.z); if (want < .05 || !land.keep) { aside.turn = aside.to = 0; return; }
    if ((aside.wait -= dt) <= 0) {
      aside.wait = .08; const to = Math.atan2(-wish.x, -wish.z), last = path && path.rest < 2.2 ? path.rest * .8 : 1.8; let turn = 0;
      if (Math.max(pushed(to, Math.min(.45, last)), pushed(to, Math.min(1.1, last)), pushed(to, last)) > .012 || Math.abs(aside.turn) > .1) {
      let best = Infinity; for (const a of FANNED) { const b = to + a, cost = Math.abs(a) * .11 - (a * aside.turn > 0 ? .035 : 0) + 1.4 * pushed(b, .45) + pushed(b, 1.1) + .5 * pushed(b, 1.8); if (cost < best) { best = cost; turn = a; } }
      }
      aside.to = turn;
    }
    aside.turn += (aside.to - aside.turn) * share(9, dt); const c = Math.cos(aside.turn), s = Math.sin(aside.turn), x = wish.x; wish.x = x * c + wish.z * s; wish.z = wish.z * c - x * s;
    // whoever is sent somewhere gets there: after a while without getting on they squeeze through
    if (path) { if (path.rest < (path.near ?? Infinity) - .05) { aside.held = 0; path.near = path.rest; } else aside.held += dt; aside.free = aside.held > 2; if (aside.held > 5) { aside.held = 0; path.near = Infinity; } } else { aside.held = 0; aside.free = false; }
  }
  const aside = { turn: 0, to: 0, wait: 0, held: 0, free: false };

  function move(dt) {
    follow(); around(dt); const want = Math.min(1, Math.hypot(wish.x, wish.z)), c = Math.cos(m.heading), s = Math.sin(m.heading), h = land.height, was = m.speed;
    m.slope += ((h(m.x - s * .7, m.z - c * .7) - h(m.x + s * .5, m.z + c * .5)) / 1.2 - m.slope) * share(5, dt); m.wade += (clamp((m.y < .2 ? land.depth?.(m.x, m.z) ?? 0 : 0) / .5, 0, 1.4) - m.wade) * share(4, dt); // there is water under the rock, too
    let ledge = 0; for (let k = 1, y = h(m.x, m.z); k < 5; k++) { const d = k * .36, n = h(m.x - s * d, m.z - c * d); ledge = Math.max(ledge, Math.abs(n - y)); y = n; } m.ledge += (ledge - m.ledge) * share(ledge > m.ledge ? 9 : 3, dt); // steps in the ground ahead
    const kind = under(m.x, m.y, m.z); m.rough += ((kind === 'rock' ? 1 : kind === 'gravel' ? .6 : .2) - m.rough) * share(2, dt);
    // turning: the head and shoulders first, the feet follow
    let off = 0; if (want > .02) off = wrap(Math.atan2(-wish.x, -wish.z) - m.heading);
    const swift = mix(3.5, 1.9, clamp(m.speed / RUN, 0, 1)); m.turning += (clamp(off * 4.6, -swift, swift) - m.turning) * share(want > .02 ? 9 : 12, dt); m.heading = wrap(m.heading + m.turning * dt);
    // pace: shorter breath uphill, careful where it is steep, slow in the water, slower while turning
    steady = clamp(steady + dt * (want > .9 && Math.abs(off) < .3 && m.speed > 1.2 ? .14 : -.5), 0, 1); // after a while they find their stride
    const hill = m.slope > 0 ? 1 / (1 + 2.5 * m.slope) : Math.max(.45, 1 + .28 * m.slope - 1.4 * Math.max(-m.slope - .30, 0)), steps = 1 / (1 + 1.4 * Math.max(0, m.ledge - .22) + 6 * Math.max(0, m.ledge - .38));
    const top = (wish.run && m.wade < .3 ? RUN : WALK * (1 + .18 * steady)) * Math.min(hill, steps) / (1 + 1.5 * m.wade) * mix(1, .12, ease(.5, 1.7, Math.abs(off)));
    const pull = clamp((want * Math.max(top, .88) - m.speed) * 4.2, -3.6, wish.run ? 3 : 2.3); m.speed = Math.max(0, m.speed + pull * dt); if (want < .02 && m.speed < .05) m.speed = 0;
    const x = m.x, z = m.z; place.set(m.x - Math.sin(m.heading) * m.speed * dt, 0, m.z - Math.cos(m.heading) * m.speed * dt); const px = place.x, pz = place.z; if (!aside.free) land.keep?.(place);
    if (path) { const dx = place.x - px, dz = place.z - pz, l = Math.hypot(dx, dz), most = .6 * m.speed * dt + .001; if (l > most) { place.x = px + dx / l * most; place.z = pz + dz / l * most; } } // on a way they are pushed aside, never held
    for (const id in land.sites) { const o = land.sites[id], dx = place.x - o.x, dz = place.z - o.z, d = Math.hypot(dx, dz); if (d < .85 && d > 1e-3) { place.x = o.x + dx / d * .85; place.z = o.z + dz / d * .85; } } // around a hearth, never through it
    m.x = place.x; m.z = place.z; m.y = h(m.x, m.z); const ds = Math.sin(m.heading), dc = Math.cos(m.heading), got = ((x - m.x) * ds + (z - m.z) * dc) / dt; m.went += (Math.max(0, got) - m.went) * share(18, dt); m.aside += (((m.x - x) * dc - (m.z - z) * ds) / dt - m.aside) * share(18, dt); if (!path && got < m.speed - .02) m.speed = Math.max(0, mix(m.speed, Math.max(got, 0), share(12, dt))); // held up by a rock
    m.gain += ((m.speed - was) / dt - m.gain) * share(10, dt); m.run += ((m.speed > 2.75 ? ease(2.5, 3.3, m.speed) : 0) - m.run) * share(6, dt);
    // now and then a stone is not where they thought
    if (m.rough > .5 && m.speed > 1.2 && m.run < .2) { luck -= dt; if (luck < 0 && feet.trip < 0) for (const f of feet.both) if (!f.down && f.s > .22 && f.s < .42) { stumble(f.side); break; } }
    if (feet.trip >= 0 && feet.trip < .3) m.speed = Math.max(.7, m.speed - 5 * dt);
    m.exert = clamp(m.exert + dt * (m.speed > 3 ? .09 : m.slope > .12 && m.speed > .8 ? .05 : -.045), 0, 1); m.load = walker.load / BRANCHES;
  }
  const place = new Vector3(); let luck = 16;
  function stumble(side) { luck = 26 + 14 * wander(time, 21); feet.trip = 0; pose?.stumble(side); }
  /** What they tread on. */
  function under(x, y, z) { const kind = land.kind(x, z); return kind === 'water' && y > .5 ? land.near?.kind?.(x, z) ?? 'rock' : kind; }

  function update(dt) {
    time += dt; const w = shared.uWind.value; m.wind.x = w.x; m.wind.z = w.y; m.wind.strength = w.z;
    if (fire.busy) { follow(); fire.update(dt, Math.hypot(wish.x, wish.z) > .05); m.went = m.speed; m.aside = 0; m.y = land.height(m.x, m.z); if (!body && !fire.laid) { fire.laid = true; fire.onLaid?.(); } } else move(dt);
    feet.update(dt, m); tell(); if (!body) return;
    pose.update(dt, m); wood(); hang(dt); shadow.update(m.x, m.y, m.z);
    for (const f of feet.strikes) for (const fn of hears) fn({ x: f.x, y: f.y, z: f.z, side: f.side, strength: clamp(.3 + m.speed / 3.2 + Math.max(0, -m.slope) * .8, .2, 1.4), kind: under(f.x, f.y, f.z) });
    if (pose.staff.set) { pose.staff.set = false; for (const fn of taps) fn({ x: pose.staff.x, y: pose.staff.y, z: pose.staff.z, strength: clamp(.3 + m.speed * .3, .3, 1), kind: under(pose.staff.x, pose.staff.y, pose.staff.z) }); }
  }
  /** Branches that leave the load are carried by the hand, then by the ground. */
  function wood() {
    if (!fire.busy || !fire.taken.length) return; const had = bundle.left; fire.wood(pose, bundle); if (bundle.held[fire.taken[0].i] && !fire.counted) { fire.counted = true; for (const b of fire.taken) body.laid(b.i); bundle.tighten(); left = bundle.left; } if (had !== bundle.left) pose.loadDrop.v += .5;
  }
  function hang(dt) {
    body.origin.copy(group.position); body.load = walker.load / BRANCHES; skirt.step(dt, m.wind, pose.legs, m.kneel > .05 ? land.height : null, m.kneel); skirt.write(); bundle.step(dt, m.wind, pose.loadDrop.v, body.bones[B.pelvis]); body.flush();
  }
  function tell() { group.position.set(m.x, m.y, m.z); walker.heading = m.heading; walker.speed = m.speed; walker.mode = m.kneel > .2 ? 'kneel' : m.run > .5 ? 'run' : m.speed > .15 ? 'walk' : 'stand'; }
  /** Lets cloth, load and springs come to rest without anybody seeing it. */
  function settle() { pose.base = NaN; skirt.fresh = bundle.fresh = true; const w = shared.uWind.value; m.wind.x = w.x; m.wind.z = w.y; m.wind.strength = w.z; for (let i = 0; i < 90; i++) { feet.update(1 / 60, m); pose.update(1 / 60, m); hang(1 / 60); } shadow.update(m.x, m.y, m.z); }

  walker.place(...START, 0);
  return walker;
}
