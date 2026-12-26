// OAIX: eleven toy blocks that lie about loosely, become letters and small pictures, and answer the hand.
//   poses.js where they stand   dance.js how they get there   bodies.js their weight   light.js, floor.js how light lies on them
import { Group, Matrix4, Mesh, Plane, Quaternion, Scene, Vector2, Vector3, Vector4 } from 'three';
import * as kit from '../kit.js';
import { shared } from '../look.js';
import { createBodies } from './bodies.js';
import { HEIGHT, LANDS, cast, fine, index, letters, shapes } from './cast.js';
import { mix } from './dance.js';
import { createFloor } from './floor.js';
import { createPaint, kinds } from './light.js';
import { addOwnLight } from './own.js';
import { FLOAT, arrange, aside, form, moons, newMood, newPlaces, setForm, wait, word } from './poses.js';
import { drawPicture, pictureFor, pictures } from './pictures.js';
import { createSkin } from './skin.js';
import { frames, pictureRoom, twoLines } from './views.js';
import { createWays } from './ways.js';

const N = cast.length, NAMES = ['O', 'A', 'i', 'X'], KEY = new Vector3(-.46, .68, .56).normalize(), WORDS = { letters: 0, xiao: 1 };
const NEAR = .1; // one by the distance of the window
const DONE = .92; // the share of the way at which the last block has landed: a hand that scrolls slows down before the end
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), fade = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

export function createBlocks(renderer) {
  const scene = new Scene(), group = new Group(), fill = (make) => Array.from({ length: N }, make), calm = matchMedia('(prefers-reduced-motion: reduce)');
  scene.add(group);

  // ---- what is seen
  const world = { ...shared, uKey: { value: KEY.clone() }, uBlockInv: { value: fill(() => new Matrix4()) }, uBlockMatrix: { value: fill(() => new Matrix4()) }, uBlockHalf: { value: fill(() => new Vector4()) }, uBlockBend: { value: fill(() => new Vector4()) }, uBlockAt: { value: fill(() => new Vector4()) }, uBlockTint: { value: [] }, uSkin: { value: createSkin() }, uFloorOn: { value: 1 }, uMany: { value: new Vector3(N, 6, 7) }, uNear: { value: NEAR } };
  const made = {}, plain = {}, low = [];
  for (const [name, s] of Object.entries(shapes)) { const g = s.make(fine); g.computeBoundingSphere(); made[name] = { g, own: addOwnLight(name, g, fine.around) }; }
  cast.forEach((c, i) => {
    const s = shapes[c.shape]; plain[c.shape] ??= s.make({ round: 0, around: s.kind === 'cylinder' ? 18 : 30 }); low.push(plain[c.shape]);
    world.uBlockTint.value.push(kit.linear(c.paint)); world.uBlockHalf.value[i].set(...s.half, made[c.shape].g.boundingSphere.radius); world.uBlockBend.value[i].set(kinds[s.kind], s.radius ?? 0, s.spring ?? 0, s.foot ?? 0);
  });
  const floor = createFloor(renderer, low, world); world.uFloor = { value: floor.texture }; world.uFloorMap = floor.map;
  const corners = Object.fromEntries(Object.entries(plain).map(([name, g]) => { const seen = new Map(), at = g.attributes.position; for (let i = 0; i < at.count; i++) { const v = [at.getX(i), at.getY(i), at.getZ(i)]; seen.set(v.map((x) => x.toFixed(2)).join(), v); } return [name, new Float32Array([...seen.values()].flat())]; }));
  const { bodies, pull, move, knock, land, low: lowest, touches, meet } = createBodies(cast.map((c) => corners[c.shape]));
  const meshes = cast.map((c, i) => {
    const { g, own } = made[c.shape], paint = createPaint({ index: i, count: N, colour: world.uBlockTint.value[i], own, world, skinAt: new Vector4(i * .37 % 1, i * .61 % 1, Math.cos(.45 + i * 1.3), Math.sin(.45 + i * 1.3)) }), mesh = new Mesh(g, paint.material);
    mesh.frustumCulled = false; mesh.material.uniforms.uTouch.value = bodies[i].touch; mesh.userData.paint = paint; group.add(mesh); return mesh;
  });
  group.add(floor.page); const ways = createWays(group), size = new Vector2();

  // ---- where everything should be: from one picture to another
  const mood = newMood(), A = newPlaces(), B = newPlaces(), T = newPlaces(), frozen = newPlaces();
  const state = { from: 'loose', to: 'loose', t: 1, pace: 0, hand: false, time: 0, words: 0, loose: 1, entered: false, near: NEAR };
  const swaps = (a, b) => a in WORDS && b in WORDS;
  function places(name, out) { if (name === 'frozen') { for (let i = 0; i < N; i++) { const f = frozen[i], o = out[i]; o.p.copy(f.p); o.q.copy(f.q); o.s = f.s; o.squash.copy(f.squash); o.here = f.here; } return; } if (pictures.includes(name)) { aside(out, space.edge); drawPicture(name, out, state.time, gaze, space.big); } else { wait(out); arrange[name](out, mood); } }
  function target() {
    const { from, to, t } = state, k = t; state.calm = calm.matches && from !== to && k < 1;
    if (state.calm) { places(k < .5 ? from : to, T); const big = Math.max(.02, fade(Math.abs(2 * k - 1))); for (const o of T) o.s *= big; } // nobody flies: one picture shrinks away, the next one grows
    else if (swaps(from, to)) { word(T, mood, WORDS[from] + (WORDS[to] - WORDS[from]) * k); for (const o of T) o.moving = k > 0 && k < 1; }
    else {
      places(from, A); places(to, B);
      if (from in WORDS && (to === 'loose' || pictures.includes(to))) { if (to === 'loose') mix(B, A, (1 - k) / DONE, T, 'letters'); else mix(A, B, k, T, to); }
      else if (to in WORDS && pictures.includes(from)) mix(B, A, 1 - k, T, from); else if (from === 'loose' && to in WORDS) mix(A, B, k / DONE, T, 'letters'); else mix(A, B, k, T, null);
    }
    const share = (name) => (from === name ? 1 - k : 0) + (to === name ? k : 0); state.loose = share('loose'); state.words = share('letters') + share('xiao');
  }
  const LASTS = { 'loose>letters': 2.5, 'letters>loose': 2.1, 'letters>xiao': 1.7, 'xiao>letters': 1.7 };
  function show(name, { speed = 1 } = {}) {
    if (!(name in arrange) && !pictures.includes(name)) return; state.hand = false;
    if (state.to === name) { if (state.t < 1) state.pace ||= speed / (LASTS[`${state.from}>${name}`] ?? 1.35); return; }
    if (state.from === name) { [state.from, state.to, state.t] = [state.to, name, 1 - state.t]; } // on the way back
    else { if (state.t < 1) { for (let i = 0; i < N; i++) { const f = frozen[i], o = T[i]; f.p.copy(o.p); f.q.copy(o.q); f.s = o.s; f.squash.copy(o.squash); f.here = o.here; } state.from = 'frozen'; } else state.from = state.to; state.to = name; state.t = 0; }
    state.pace = speed / (calm.matches ? .7 : LASTS[`${state.from}>${name}`] ?? 1.35); state.entered = true; sound = { beam: false, dot: false };
  }
  function between(a, b, t) { state.from = a; state.to = b; state.t = clamp(t); state.pace = 0; state.hand = true; state.entered = true; }
  const gaze = { x: 0, y: 0, say: 0 }; let space = { big: 1, edge: 7.2, top: 9 }; // where a face looks, how it speaks; room for pictures
  let sound = { beam: true, dot: true }; // what has touched already on this way

  // ---- what OAIX feels
  const eyes = { on: 0, x: 0, y: 1.6, idle: 0 }, look = Object.fromEntries(NAMES.map((n) => [n, { x: 0, y: 0, vx: 0, vy: 0 }])), press = Object.fromEntries(NAMES.map((n) => [n, { x: 0, v: 0 }])), later = [], rest = newMood().turn;
  const SLOW = { O: 3.1, A: 4.2, i: 5.4, X: 3.6 }, FAR = { O: 1, A: .85, i: 1.25, X: .95 }, X0 = { O: -4, A: -.6, i: 1.9, X: 4.2 }; // X0: so that no two breathe alike
  let thinking = 0, thinks = false, hurry = 1, wobble = 0;
  /** Where a letter stands in the word of this moment. */
  const spot = (n) => form.stands[n][state.to === 'xiao' ? 1 : 0];
  function feel(dt) {
    const s = state.time; thinking += ((thinks ? 1 : 0) - thinking) * Math.min(1, dt * (thinks ? 4 : 2.2)); hurry += ((thinks ? 9 : 1) - hurry) * Math.min(1, dt * (thinks ? 3 : 1.4)); wobble += dt * 6.4 * (.4 + thinking * .6);
    if (state.words > .02) for (const id in moons) mood.way[id] += moons[id].speed * hurry * dt * (calm.matches ? .25 : 1);
    for (const n of NAMES) {
      const e = look[n], w = SLOW[n], seen = eyes.on, [x, y] = spot(n), dx = clamp((eyes.x - x) * 2.3, -15, 15) * FAR[n], dy = clamp((eyes.y - y - 1.7) * -2.2, -9, 7) * FAR[n], slowly = calm.matches ? 0 : 1 - seen;
      const wx = dx * seen + slowly * 2.2 * Math.sin(s * .23 + X0[n]) , wy = dy * seen + slowly * 1.2 * Math.sin(s * .31 + X0[n] * 2.1);
      e.vx += ((wx - e.x) * w * w - e.vx * 1.5 * w) * dt; e.x += e.vx * dt; e.vy += ((wy - e.y) * w * w - e.vy * 1.5 * w) * dt; e.y += e.vy * dt;
      const p = press[n]; p.v += (-p.x * 260 - p.v * 11) * dt; p.x = clamp(p.x + p.v * dt, -.14, .14);
      mood.turn[n][0] = rest[n][0] + e.x; mood.turn[n][1] = e.y; mood.turn[n][2] = 0; mood.press[n] = p.x; mood.lift[n] = calm.matches ? 0 : .028 * Math.sin(s * .55 + X0[n] * .9) + .014 * Math.sin(s * .83 + X0[n] * 2);
    }
    gaze.x = clamp((look.i.x + 2) / 9, -1, 1); gaze.y = clamp(-look.i.y / 7, -1, 1); gaze.say *= Math.exp(-dt * 7);
    if (thinking > .002) { mood.turn.O[0] += Math.cos(wobble) * 15 * thinking; mood.turn.O[1] += Math.sin(wobble) * 13 * thinking; mood.lift.O += .1 * thinking; } // rolling on its rim like a coin that comes to rest
    for (let i = later.length - 1; i >= 0; i--) if ((later[i].wait -= dt) <= 0) { later[i].act(); later.splice(i, 1); }
  }
  const pressAll = (much) => { const [x0, y0] = spot('i'); for (const n of NAMES) { const [x, y] = spot(n); later.push({ wait: Math.hypot(x - x0, y - y0) * .022, act: () => { press[n].v -= much; } }); } };
  const hop = (much) => { const dot = bodies[index.dot]; if (!lent.on && dot.here && dot.v.y < 4) dot.v.y += much; };

  // ---- the dot of the i, lent to the page while it speaks
  const lent = { on: false, p: new Vector3(), s: 1, t: 0, from: new Vector3(), was: 1 };
  function dot(point, height = 1) {
    const body = bodies[index.dot]; if (!point) { if (lent.on) { lent.on = false; body.v.set(0, 5.5, 0); body.free = .55; } return; }
    if (!lent.on) { lent.on = true; lent.t = 0; lent.from.copy(body.p); lent.was = body.s; } lent.p.copy(point); lent.s = height / .72;
  }

  // ---- the hand
  const hand = { ray: null, at: new Vector3(), had: false, body: null, grip: new Vector3(), goal: new Vector3(), plane: new Plane(), away: new Vector3(), seen: fill(() => new Vector3()), over: 0 }, a = new Vector3(), b = new Vector3(), c = new Vector3(), q = new Quaternion(), front = new Plane(new Vector3(0, 0, 1), -.8), still = new Quaternion(), round = new Set(['column', 'dot', 'ball', 'cone']);
  function hover(ray) { if (!ray) { hand.ray = null; hand.had = false; return; } hand.ray ??= ray.clone(); hand.ray.copy(ray); if (ray.intersectPlane(front, a)) { eyes.x = a.x; eyes.y = a.y; } eyes.idle = 0; }
  function grab(ray) {
    const hit = meet(ray); if (!hit) return false; const { body, at } = hit; if (lent.on && body.id === 'dot') return false;
    hand.body = body; body.held = true; body.free = 0; hand.grip.copy(at).sub(body.p).applyQuaternion(q.copy(body.q).invert()); hand.away.copy(ray.direction).negate(); hand.plane.setFromNormalAndCoplanarPoint(hand.away, a.copy(at).addScaledVector(hand.away, .9)); hand.goal.copy(a); drag(ray); return true;
  }
  function drag(ray) { hover(ray); if (hand.body && ray.intersectPlane(hand.plane, a)) { hand.goal.copy(a); hand.goal.y = Math.max(hand.goal.y, .3); } }
  function release() {
    const { body } = hand; if (!body) return; hand.body = null; body.held = false; body.free = 1; body.v.clampLength(0, 18); // thrown: it turns over the way it flies
    body.w.multiplyScalar(.6).add(a.copy(hand.away).cross(body.v).multiplyScalar(.42)).add(b.copy(hand.grip).applyQuaternion(body.q).cross(body.v).multiplyScalar(.22 / body.reach)).clampLength(0, 15);
  }
  /** The hand holds a block at the point where it took it. The block hangs from there, swings, and turns its face to the one who looks. */
  function hold(body, place, dt) {
    a.copy(hand.grip).applyQuaternion(body.q); b.copy(a).add(body.p); c.copy(hand.goal).sub(b).clampLength(0, 4);
    body.v.addScaledVector(c, 420 * dt).multiplyScalar(Math.exp(-dt * 27)); body.w.addScaledVector(a.cross(c), 40 * dt / Math.max(.6, body.reach));
    place.p.copy(body.p); if (!round.has(body.id)) place.q.premultiply(q.setFromUnitVectors(a.set(0, 0, 1).applyQuaternion(place.q), hand.away).slerp(still, .35)); pull(body, place, 30, .9, dt, 0);
  }
  /** A hand in water: a block near the pointer is taken along a little and turns. */
  function stir(body, i, dt) {
    const { ray } = hand; if (!ray || hand.body) return; const t = a.copy(body.p).sub(ray.origin).dot(ray.direction); b.copy(ray.direction).multiplyScalar(t).add(ray.origin); // the point of the ray that is closest
    const last = hand.seen[i]; if (!hand.had) { last.copy(b); return; } c.copy(b).sub(last).divideScalar(dt).clampLength(0, 22); last.copy(b); const near = fade(1 - (b.distanceTo(body.p) - body.reach * body.s * .35) / (body.reach * body.s * .75 + .5)); if (near <= 0) return;
    const much = near * (1.05 * state.loose + .25 * state.words) * dt; body.v.addScaledVector(c, much * 1.9); body.w.addScaledVector(b.sub(body.p).cross(c), much * .85); body.w.addScaledVector(a.crossVectors(ray.direction, c), -much * .35);
  }

  // ---- time
  /** When each block falls in, how far beside its place, and how it turns: the low ones first, the later ones meet those that hang there already. They come from the middle, clear of the words in the corner. */
  const drops = { green: [0, .3, 0, 2.2, 0, 2], brick: [.12, -1.5, .2, -1.4, .8, 2.6], beam: [.25, .7, 0, .6, 1.6, -2.2], column: [.38, -.7, .2, 3.2, 0, 1.2], ring: [.5, .5, .1, 1.8, 2.4, .6], arch: [.66, -1.6, 0, -2.4, 1.2, 1.6], bone: [.86, -1.2, .5, .8, -.6, -3] };
  function enter() {
    state.entered = true; target(); bodies.forEach((body, i) => {
      const t = T[i], drop = drops[body.id]; body.here = t.here; body.p.copy(t.p); body.q.copy(t.q); body.s = t.s; body.v.set(0, 0, 0); body.w.set(0, 0, 0); body.wasAt.copy(t.p); body.wasTurned.copy(t.q); if (!drop || !t.here || calm.matches) return;
      const [when, dx, dz, wx, wy, wz] = drop, falls = space.top + body.reach - t.p.y, long = (Math.sqrt(64 + 60 * falls) - 8) / 30; body.p.set(t.p.x + dx, space.top + body.reach, t.p.z + dz); body.v.set(-.75 * dx / long, -8, 0); body.w.set(wx, wy, wz); body.fall = when; body.here = false;
      const turn = body.w.length() * long; body.q.premultiply(q.setFromAxisAngle(a.copy(body.w).normalize(), -turn)); // so that it arrives nearly as it will hang
    });
  }
  let leaving_ = false;
  function update(dt) {
    dt = Math.min(dt, 1 / 30); state.time += dt; eyes.idle += dt; eyes.on += ((hand.ray && eyes.idle < 5 ? 1 : 0) - eyes.on) * Math.min(1, dt * 3);
    if (leaving_) { leaving_ = false; feel(dt); return; }
    if (!state.entered) enter();
    if (state.pace) { state.t = Math.min(1, state.t + state.pace * dt); if (state.t >= 1) state.pace = 0; }
    feel(dt); target(); const { loose, words, time, t } = state, lively = calm.matches ? 0 : 1;
    if (state.from === 'loose' && state.to in WORDS && state.pace) { if (!sound.beam && t > .9) { sound.beam = true; bodies[index.arch].v.add(a.set(-1.1, 0, -.5)); bodies[index.arch].w.y -= .5; press.A.v -= .5; } }
    const settled = loose > .98; // only the loose blocks knock against each other, and whatever a hand has touched
    bodies.forEach((body, i) => {
      const o = T[i], away = body.id === 'dot' && lent.on; body.here = o.here || away; if (!body.here) { body.p.copy(o.p); body.q.copy(o.q); body.s = o.s; body.v.set(0, 0, 0); body.w.set(0, 0, 0); body.wasAt.copy(o.p); body.wasTurned.copy(o.q); return; }
      if (loose > 0) { const l = loose * lively, s = time + i * 7.3, calmly = clamp((o.p.y - .55) / 2); o.p.x += l * .06 * Math.sin(s * .37); o.p.y += l * calmly * (.05 * Math.sin(s * .29 + 1) + .03 * Math.sin(s * .53)); o.p.z += l * .06 * Math.sin(s * .23 + 2); o.q.premultiply(q.setFromAxisAngle(a.set(Math.sin(i * 2.1), Math.cos(i * 1.3), Math.sin(i * 3.7)).normalize(), l * (.4 + .6 * calmly) * (.05 * Math.sin(s * .31) + .03 * Math.sin(s * .47)))); }
      if (away) { // it hops down to the words and stays with them
        lent.t = Math.min(1, lent.t + dt / .42); const k = fade(lent.t); a.lerpVectors(lent.from, lent.p, k); a.y += Math.sin(Math.PI * lent.t) * 1.1; body.v.copy(a).sub(body.p).divideScalar(dt).clampLength(0, 60); body.p.copy(a); body.s = lent.was + (lent.s - lent.was) * k; body.q.slerp(o.q, Math.min(1, dt * 12)); body.w.set(0, 0, 0); body.squash.copy(o.squash); body.wasAt.copy(o.p); body.wasTurned.copy(o.q); return;
      }
      if (state.calm) { body.p.copy(o.p); body.q.copy(o.q); body.s = o.s; body.squash.copy(o.squash); body.v.set(0, 0, 0); body.w.set(0, 0, 0); body.wasAt.copy(o.p); body.wasTurned.copy(o.q); return; }
      body.s += (o.s - body.s) * Math.min(1, dt * 14); body.squash.copy(o.squash);
      if (body.fall !== undefined) { // before it hangs on its spring it is a thing that falls
        if (body.fall > 0) { body.fall -= dt; body.here = body.fall <= 0; body.wasAt.copy(o.p); return; }
        body.v.y -= 30 * dt; move(body, dt); body.fall -= dt; if (body.p.y < o.p.y + .25 || body.fall < -1.4 || loose < .9 || land(body, .34)) { body.fall = undefined; if (body.v.y < 0) body.v.y *= .62; body.free = .35; body.wasAt.copy(o.p); } return;
      }
      stir(body, i, dt);
      if (body.held) hold(body, o, dt);
      else {
        body.free = Math.max(0, body.free - dt / 1.4); const bound = 1 - body.free, at = o.moving ? 1 : 0, k = (24 * loose + 105 * (1 - loose)) * (1 - at) + 190 * at, z = (.36 * loose + .44 * (1 - loose)) * (1 - at) + .85 * at, special = body.id === 'dot' && !o.moving ? .3 : 0;
        if (body.free > 0) body.v.multiplyScalar(Math.exp(-dt * .8 * body.free)); pull(body, o, Math.max(.01, k * bound * bound), special || z, dt, .85 * at + .5 * (1 - at) * (1 - loose));
      }
      if (loose > .5 && !body.held) { const over = body.p.y + .7 - (space.top - 1.4); if (over > 0) body.v.y -= over * 70 * dt; } // the top edge belongs to the words
      body.v.clampLength(0, 40); body.w.clampLength(0, 30); move(body, dt);
    });
    if (words > .4) { sit(bodies[index.dot], bodies[index.column]); seat(bodies[index.beam], bodies[index.arch], .25); seat(bodies[index.stroke], bodies[index.bone], .24); }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const P = bodies[i], Q = bodies[j]; if (!P.here || !Q.here) continue; if (settled || P.held || Q.held || P.free > .25 || Q.free > .25) { if (!settled && sameLetter(P.id, Q.id) || lent.on && (P.id === 'dot' || Q.id === 'dot')) continue; if (knock(P, Q, .42)) for (const it of [P, Q]) if (it.fall !== undefined) { it.fall = undefined; it.free = .5; } } }
    for (const body of bodies) if (body.here && (settled || body.free > .1 || body.fall !== undefined)) land(body, .38);
    hand.had = !!hand.ray; dress();
  }
  /** The dot can touch the i, but not sink into it: it hops off, and the i gives way a little. */
  function sit(dot, column) {
    if (!dot.here || !column.here || lent.on) return; a.set(0, 1, 0).applyQuaternion(column.q); b.copy(dot.p).sub(column.p); const high = b.dot(a), least = .97 * column.squash.y + .36 * dot.squash.y; if (high > least || high < 0 || b.lengthSq() - high * high > .2) return;
    dot.p.addScaledVector(a, least - high); const speed = c.copy(dot.v).sub(column.v).dot(a); if (speed < 0) { dot.v.addScaledVector(a, -speed * 1.42); press.i.v += speed * .16; }
  }
  /** Bars that are let into one another stop where the notch ends, and the one behind takes the blow. */
  function seat(front, back, gap) {
    if (!front.here || !back.here || front.held || back.held || front.free > 0 || back.free > 0 || b.copy(front.p).sub(back.p).lengthSq() > 1.4) return; a.set(0, 0, 1).applyQuaternion(T[back.index].q); const over = gap - .015 - b.dot(a); if (over <= 0) return;
    front.p.addScaledVector(a, over * .7); back.p.addScaledVector(a, -over * .3); const speed = c.copy(back.v).sub(front.v).dot(a); if (speed > 0) { front.v.addScaledVector(a, speed * .75); back.v.addScaledVector(a, -speed * .4); }
  }
  const mate = {}; for (const n in letters) for (const id in letters[n]) mate[id] = n; const sameLetter = (x, y) => mate[x] && mate[x] === mate[y];
  function dress() { bodies.forEach((body, i) => { const m = meshes[i]; m.visible = body.here; m.position.copy(body.p); m.quaternion.copy(body.q); m.scale.copy(body.squash).multiplyScalar(body.s); }); }

  // ---- towards the planet
  const L0 = new Matrix4(), L1 = new Matrix4(), part = new Matrix4(), third = new Matrix4().makeScale(1 / HEIGHT, 1 / HEIGHT, 1 / HEIGHT), p0 = new Vector3(), p1 = new Vector3(), q0 = new Quaternion(), q1 = new Quaternion(), s0 = new Vector3(), s1 = new Vector3(), one = new Vector3(1, 1, 1), Yaxis = new Vector3(0, 1, 0), Zaxis = new Vector3(0, 0, 1);
  const STARTS = { O: 0, A: .035, i: .07, X: .105 }; let far = 0;
  /** The jump by hand, t 0..1: each letter reaches its target at LANDS (cast.js) and is not drawn any more: there the planet has a letter of its own. */
  function leaving(targets, t) {
    t = clamp(t); far = t; leaving_ = true; state.from = state.to = 'letters'; state.t = 1; state.pace = 0; state.hand = false; state.loose = 0; state.words = 1 - fade(t / .2); state.entered = true; lent.on = false; word(T, mood, 0);
    for (const n of NAMES) {
      const goal = targets[n]?.matrix ?? targets[n], begin = STARTS[n], u = clamp((t - begin) / (LANDS[n] - begin)); if (!goal) continue;
      const [[x0, y0]] = form.stands[n]; p0.set(x0, y0 + FLOAT + mood.lift[n], 0); q0.setFromAxisAngle(Yaxis, mood.turn[n][0] * Math.PI / 180); L1.multiplyMatrices(goal, third).decompose(p1, q1, s1);
      const crouch = u < .16 ? Math.sin(u / .16 * Math.PI) : 0, v = clamp((u - .1) / .9), k = v * v * (3 - 2 * v), high = Math.sin(Math.PI * Math.pow(v, .8)) * (n === 'O' ? 1.75 : 2.3) /* the O starts below the words in the corner */, before = u > .9 && u < 1 ? Math.sin((u - .9) / .1 * Math.PI) : 0, tall = 1 - crouch * .1 + Math.sin(Math.PI * v) * .05 - before * .07;
      p0.lerp(p1, k); p0.y += high; q0.slerp(q1, k); q.setFromAxisAngle(Yaxis, Math.PI * 2 * k * (n === 'O' || n === 'X' ? 1 : -1) * (u > 0 && u < 1 ? 1 : 0)); q0.multiply(q); s0.setScalar(1).lerp(s1, k); s0.y *= tall; s0.x *= 2 - tall; if (u >= 1) s0.copy(s1); L0.compose(p0, q0, s0);
      for (const id in letters[n]) { const [x, y, z, roll] = letters[n][id], body = bodies[index[id]], mesh = meshes[index[id]]; part.compose(a.set(x, y, z), q.setFromAxisAngle(Zaxis, roll), one).premultiply(L0); part.decompose(body.p, body.q, s0); body.s = s0.x; body.squash.set(1, s0.y / s0.x, s0.z / s0.x); body.here = u < 1; }
    }
    for (const id in moons) { // the high ones fly up and away, clear of the words in the corners, the low ones roll off to the sides
      const body = bodies[index[id]], o = T[index[id]], k = fade(t / .4), side = o.p.x < 0 ? -1 : 1, high = o.p.y > form.middle; body.p.copy(o.p); body.p.x += side * k * (high ? -1.6 : space.edge + 3); body.p.y += k * (high ? 6 : .1); body.q.copy(o.q); if (!high) body.q.premultiply(q.setFromAxisAngle(Zaxis, -side * k * 9)); body.s = o.s; body.squash.set(1, 1, 1); body.here = k < 1;
    }
    for (const body of bodies) { body.v.set(0, 0, 0); body.w.set(0, 0, 0); body.free = 0; body.fall = undefined; body.held = false; const o = T[body.index]; body.wasAt.copy(o.p); body.wasTurned.copy(o.q); } hand.body = null; dress();
  }

  // ---- pictures
  const view = (name, w, h, out) => { const it = frames(name, w, h, out); if (name === 'letters') { Object.assign(space, pictureRoom(w, h)); setForm(twoLines(w, h), space.edge - .32); } else space.top = it.top; return it; };
  const order = [];
  function prepare(camera) {
    camera.updateMatrixWorld(); group.updateMatrixWorld(true); let jumped = false; const k = fade(far / .45); world.uKey.value.copy(KEY).lerp(shared.uKey.value, k).normalize(); world.uFloorOn.value = 1 - fade(far / .3); world.uNear.value = state.near * (1 - k); touches();
    meshes.forEach((mesh, i) => {
      if (!mesh.visible) { world.uBlockMatrix.value[i].multiplyScalar(0); world.uBlockAt.value[i].set(0, 1e4, 0, 0); return; }
      const m = mesh.matrixWorld, inverse = world.uBlockInv.value[i].copy(m).invert(), old = world.uBlockMatrix.value[i], e = m.elements, f = old.elements; if (Math.abs(e[12] - f[12]) + Math.abs(e[13] - f[13]) + Math.abs(e[14] - f[14]) > .4) jumped = true; old.copy(m); if (e[13] < -.3) old.multiplyScalar(0); world.uBlockAt.value[i].set(e[12], e[13], e[14], world.uBlockHalf.value[i].w * bodies[i].s); mesh.userData.paint.turn(inverse, world.uKey.value);
    });
    order.length = 0; for (const body of bodies) if (body.here) { let y = 1e9; for (const at of body.list) y = Math.min(y, a.set(at[0], at[1], at[2]).applyQuaternion(body.q).y * body.s - at[3] * body.s); body.low = body.p.y + y; if (body.low > -.5) order.push(body.index); } order.sort((i, j) => bodies[i].low - bodies[j].low);
    if (world.uFloorOn.value > .002) { floor.prepare(.2, -1.3, 11.5, order, jumped); floor.look(camera); } floor.page.visible = world.uFloorOn.value > .002 || far === 0; renderer.getSize(size); ways.set(mood, fade((state.words - .7) / .3) * (far > 0 ? 1 - fade(far / .15) : 1), size.x, size.y);
  }

  return {
    group, scene, pictures, pictureFor, view, show, between, hover, grab, drag, release, dot, leaving,
    type() { hop(5.4); press.i.v -= .7; eyes.idle = 9; },
    think(on) { thinks = !!on; },
    speak(said = '') { gaze.say = Math.min(1, .55 + said.length * .06); hop(2.6 + Math.min(6, said.length) * .22); pressAll(.42 + Math.min(8, said.length) * .035); },
    /** What the ray points at: the id of a block, or null. */
    over: (ray) => meet(ray)?.body.id ?? null,
    update(dt) { if (!leaving_) far = 0; update(dt); },
    prepare, draw(camera) { prepare(camera); renderer.render(scene, camera); },
    dispose() { floor.dispose(); ways.dispose(); world.uSkin.value.dispose(); for (const { g } of Object.values(made)) g.dispose(); for (const m of meshes) m.material.dispose(); },
    state, mood, bodies, /** How high the lowest corner of a block lies. */ heightOf: (id) => lowest(bodies[index[id]], new Vector3()),
  };
}
