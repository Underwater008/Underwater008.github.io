// You, small: the figure on the planet. Where it is, where it wants to go, and what it does by itself.
import { Group, Matrix4, Vector3 } from 'three';
import { createBody } from './body.js';
import { cast, castOn } from './cast.js';
import { chance, clamp, createMotion, mix, smooth, wrap } from './motion.js';

export const WALK = 1.25, RUN = 2.5; // units a second; one unit is the height of the figure
const STEP = .17; // what the legs can take without a hop
const { atan2, cos, sin, sqrt, min, max, abs, exp } = Math;

export function createFigure(planet) {
  const group = new Group(), R = planet.radius, home = planet.places.home;
  const dir = (home?.stand ?? home?.dir ?? new Vector3(0, 1, 0)).clone().normalize(), ahead = new Vector3(0, 0, -1), side = new Vector3(), origin = new Vector3();
  const frame = { up: dir, ahead, side, origin }, ground = (d) => planet.ground(d);
  const wish = new Vector3(), was = new Vector3(), v = new Vector3(), w = new Vector3(), basis = new Matrix4(), random = chance(21);
  /** The ground around, for the shadow: its height at (x, z) in the figure's space. */
  const height = (x, z) => { const h = origin.length(), y = sqrt(h * h - x * x - z * z); w.copy(dir).multiplyScalar(y).addScaledVector(side, x).addScaledVector(ahead, -z).normalize(); const g = ground(w); return sqrt(max(g * g - x * x - z * z, 0)) - h; };
  const body = createBody(height, planet.shade); castOn(planet, group); group.add(body.mesh, body.shadow);
  { const other = Object.values(planet.places).find((p) => p.stand && p !== home); if (other && home?.stand) planet.route?.(home.stand, other.stand); } // the first search prepares the planet's map of ways: now, not in the middle of a walk

  let level = ground(dir), fall = 0, speed = 0, turn = 0, push = 0, time = 0, steered = 0;
  let way = [], arrive = null, pace = WALK, target = null, wander = null;
  const now = { speed: 0, wanted: 0, turn: 0, push: 0, fall: 0, time: 0 }, gaze = { look: 0, nod: 0 };

  function stand() { // ahead stays a unit tangent, side to its right
    ahead.addScaledVector(dir, -dir.dot(ahead)); if (ahead.lengthSq() < 1e-8) ahead.set(dir.y, dir.z, dir.x).addScaledVector(dir, -(dir.y * dir.x + dir.z * dir.y + dir.x * dir.z)); ahead.normalize();
    side.crossVectors(ahead, dir); origin.copy(dir).multiplyScalar(level);
    basis.makeBasis(side, dir, v.copy(ahead).negate()).setPosition(origin); group.position.copy(origin); group.quaternion.setFromRotationMatrix(basis);
  }
  stand(); const motion = createMotion(body, frame, ground); motion.place();

  const clear = () => { way = []; arrive = null; };
  const figure = {
    group, dir, ahead, speed: 0, turn: 0, level, mode: 'stand', body, motion, triangles: body.triangles,
    /** A wanted direction, a tangent in the planet's space; its length 0..1 is how much: half a stick walks, all of it runs. */
    steer(tangent) { steered = min(tangent.length(), 1); if (steered > .045) { clear(); wander = null; v.copy(tangent).addScaledVector(dir, -dir.dot(tangent)).normalize(); wish.copy(v).multiplyScalar(steered < .6 ? mix(.35, WALK, steered / .6) : mix(WALK, RUN, (steered - .6) / .4)); } else if (!way.length) wish.set(0, 0, 0); },
    /** Walks along directions on the planet; near ones calmly, far ones at a trot. */
    go(points, onArrive, { walk = false } = {}) { clear(); wish.set(0, 0, 0); way = points.map((p) => p.clone().normalize()); arrive = onArrive ?? null; let far = 0; closest = 99; stuck = 0; way.reduce((a, b) => (far += a.angleTo(b) * R, b), dir); pace = walk || far < 3 ? WALK : 1.95; motion.rouse(); },
    stop() { clear(); wish.set(0, 0, 0); wander = null; },
    /** Goes for walks from place to place by itself, after so many seconds. */
    stroll(on = true, wait = .6) { if (!on) { if (wander) { clear(); wish.set(0, 0, 0); } wander = null; } else wander ??= { wait, seen: [], at: null }; },
    /** Which places it likes to visit: likes(place) → 1, or more where it would rather not go. */
    likes: () => 1,
    /** From far away it may be drawn bigger than it is. */
    size(k) { group.scale.setScalar(k); throwShadow(k); },
    wave() { motion.wave(); }, sit() { motion.sit(); },
    /** Turns the head, and if need be the body, to a direction on the planet (null: nothing special). high: how far above the ground. */
    look(d, high) { if (!d) { target = figure.gazing = null; return; } const near = high ?? nearest(d); target = { dir: d.clone().normalize(), high: near }; figure.gazing = target.dir; },
    onStep: (fn) => motion.onStep(fn),
    /** Puts it somewhere at once. */
    place(d, heading) { clear(); wish.set(0, 0, 0); dir.copy(d).normalize(); if (heading) ahead.copy(heading); level = ground(dir); fall = speed = turn = push = 0; stand(); motion.place(); },
    /** Drops in from above and lands on both feet. */
    drop(from = 3) { level = ground(dir) + from; fall = 0; dropping = true; stand(); },
    update, dispose() { body.dispose(); group.removeFromParent(); },
  };
  let dropping = false, jump = null;
  const nearest = (d) => { for (const id in planet.places) { const p = planet.places[id]; if (p.height && p.dir.angleTo(d) * R < max(p.size, .8)) return p.height * .6; } return .6; };

  /** Where the solids are now, for materials that take the figure's shadow themselves (cast.js). Then the cloth is not needed. */
  function throwShadow(k = 1) {
    body.shadow.visible = !planet.takesFigure; const on = group.visible ? 1 : 0; cast.uniforms.uFigureAt.value.set(origin.x + dir.x * .45 * k, origin.y + dir.y * .45 * k, origin.z + dir.z * .45 * k, on); if (!on || !planet.takesFigure) return;
    body.solid.forEach((from, i) => { v.set(from.x, from.y, from.z).multiplyScalar(k).applyMatrix4(basis); cast.uniforms.uFigure.value[i].set(v.x, v.y, v.z, from.w * k); });
  }
  let closest = 99, stuck = 0;
  function follow(dt) { // the way: always aim a little past the next point, so corners become curves
    const gap = way[0].angleTo(dir) * R; if (gap < closest - .02) { closest = gap; stuck = 0; } else if ((stuck += dt) > 1.1) { way.shift(); closest = 99; stuck = 0; } // something is in the way: give this point up
    const before = way.length;
    while (way.length && dir.angleTo(way[0]) * R < (way.length > 1 ? .42 : .10 + speed * speed * .045)) way.shift(); if (way.length !== before) { closest = 99; stuck = 0; }
    if (!way.length) { wish.set(0, 0, 0); const done = arrive; arrive = null; done?.(); return; }
    let left = 0, a = dir; for (const p of way) { left += a.angleTo(p) * R; a = p; if (left > 3) break; }
    v.copy(way[0]); if (way.length > 1) { const near = clamp(1 - (dir.angleTo(way[0]) * R - .42) / .9); v.lerp(way[1], near * .35); }
    wish.copy(v).addScaledVector(dir, -dir.dot(v)); if (wish.lengthSq() > 1e-10) wish.normalize().multiplyScalar(min(pace, .55 + left * 1.6));
  }
  const closed = new Set();
  function wanderOn(dt) {
    const w0 = wander; if (way.length) return;
    if ((w0.wait -= dt) > 0) return;
    if (w0.at) { w0.seen.push(w0.at); if (w0.seen.length > 5) w0.seen.shift(); w0.at = null; figure.look(null); }
    const open = Object.keys(planet.places).filter((id) => id !== 'home' && !closed.has(id) && !w0.seen.includes(id) && planet.places[id].stand); if (!open.length) { w0.seen.length = 0; return; }
    const near = open.map((id) => [id, planet.places[id].stand.angleTo(dir) * R * random(.8, 1.35) * figure.likes(planet.places[id])]).sort((a, b) => a[1] - b[1]); const id = near[0][0], place = planet.places[id];
    const path = (planet.visit ?? planet.route)(dir, planet.visit ? place : place.stand); if (!path.length || path.at(-1).angleTo(place.stand) * R > 1.4) { closed.add(id); w0.wait = .5; return; } // no way leads there: never again
    figure.go(path, () => { w0.at = id; w0.wait = random(2.0, 3.8); figure.look(place.dir, place.height * .75); }, { walk: true });
  }

  /** Could one stand this far ahead? */
  function lands(d) { v.copy(dir).multiplyScalar(R).addScaledVector(ahead, d).normalize(); w.copy(v); planet.keep(w, .2); return w.distanceTo(v) * R < .12; }

  /** Slow frames are cut into short steps: the springs would swing up otherwise. */
  function update(dt) { for (let left = Math.min(dt, .25), n = Math.max(1, Math.ceil(left * 45)), k = 0; k < n; k++) step(left / n); }
  function step(dt) {
    time += dt; if (wander) wanderOn(dt); if (way.length) follow(dt);
    let wanted = wish.length(), aim = 0;
    if (wanted > .01) { v.copy(wish).addScaledVector(dir, -dir.dot(wish)); aim = atan2(-v.dot(side), v.dot(ahead)); } // + to the left
    else if (target && !motion.sitting) { v.copy(target.dir).addScaledVector(dir, -dir.dot(target.dir)); const a = atan2(-v.dot(side), v.dot(ahead)); if (abs(a) > .75) aim = a - Math.sign(a) * .45; }
    // turning: quick on the spot, wider at a run; walking only once it faces roughly where it wants to go
    const quick = mix(9.5, 5.2, smooth(.3, 2.2, speed)), goal = clamp(aim * (wanted > .01 ? 9 : 5), -quick, quick); turn += (goal - turn) * (1 - exp(-dt * 20));
    const facing = clamp((cos(aim) + .25) / 1.1), full = motion.leaping && speed < .3 && !wanted ? 0 : wanted * facing;
    const before = speed, slow = full < speed, rate = slow ? (wanted < .01 ? 9.5 : 12) : speed < WALK ? 9 : 2.4;
    if (wanted < .01 && speed > 1.05 && !motion.leaping && motion.walking) motion.leap(0, clamp(speed / 9.5 + .06, .18, .32), .030 + speed * .012); // the small skip to a standstill
    speed += clamp(full - speed, -rate * dt, rate * dt); push += ((speed - before) / dt - push) * (1 - exp(-dt * 16));

    was.copy(dir); const a = speed * dt / R; dir.multiplyScalar(cos(a)).addScaledVector(ahead, sin(a)).normalize(); planet.keep(dir, .2);
    const shift = v.copy(dir).sub(was).length() * R, most = speed * dt * 1.4 + .02; if (shift > most) dir.lerpVectors(was, dir, most / shift).normalize(); // pushed, never thrown
    const moved = v.copy(dir).sub(was).dot(ahead) * R / dt; if (moved < speed * .55) speed += (max(moved, 0) + .25 - speed) * (1 - exp(-dt * 10)) * (speed > .3 ? 1 : 0);
    ahead.addScaledVector(side, -turn * dt); stand();

    // up and down: small steps are taken by the legs, higher ones with a hop that lands behind the edge
    const here = ground(dir);
    if (speed > .35 && !motion.leaping && !dropping) for (let d = .12, far = .20 + speed * .17, last = here; d < far; d += .06) {
      const next = ground(v.copy(dir).multiplyScalar(R).addScaledVector(ahead, d).normalize()), edge = abs(next - last); last = next; if (edge < STEP) continue; // stairs are many small steps, an edge is one high one
      if (edge < 1.2 && lands(d + .16)) { motion.leap(next - level, clamp((d + .16) / speed, .20, .42), .045); jump = { from: level, to: next, fall: 0 }; } break;
    }
    const old = level;
    if (motion.leaping >= 1 && jump && jump.to > jump.from && level - here > STEP) { jump = null; dropping = true; fall = 0; } // there was nothing to land on
    if (dropping) { fall -= 13 * dt; level += fall * dt; if (level <= here) { level = here; dropping = false; motion.land(clamp(-fall / 7, .25, 1.4)); fall = 0; } }
    else if (motion.leaping && jump) {
      if (jump.to > jump.from) level = mix(jump.from, jump.to, smooth(0, .72, motion.leaping));
      else { jump.fall -= 13 * dt; level += jump.fall * dt; if (level <= here) { level = here; jump.fall = 0; } } // from the edge on it falls
    }
    else if (jump && level - here > STEP) { jump = null; dropping = true; } // jumped, and there was nothing to land on
    else { jump = null; level += (clamp(motion.footing(), here - .3, here + .3) - level) * (1 - exp(-dt * 13)); }
    if (!dropping) level = min(level, old + 3.4 * dt); // no step lifts it faster than legs can
    if (!dropping) fall += ((level - old) / dt - fall) * (1 - exp(-dt * 20));
    stand();

    let see = null;
    if (target) { v.copy(target.dir).multiplyScalar(ground(target.dir) + target.high).sub(origin).addScaledVector(dir, -.75); const x = v.dot(side), y = v.dot(dir), z = v.dot(ahead); gaze.look = clamp(atan2(-x, z), -1.2, 1.2); gaze.nod = -atan2(y, Math.hypot(x, z)); see = gaze; }
    else if (wanted > .01) { gaze.look = clamp(aim * .55, -.8, .8); gaze.nod = 0; see = gaze; }
    now.speed = speed; now.wanted = wanted * (facing > .12 ? 1 : 0); now.turn = turn; now.push = push; now.fall = fall; now.flying = dropping; now.level = level; now.time = time;
    motion.update(dt, now, see); throwShadow(); if (motion.still() > 13 && !motion.sitting && !target) motion.sit();
    figure.speed = speed; figure.turn = turn; figure.level = level; figure.mode = motion.sitting ? 'sit' : motion.leaping || dropping ? 'hop' : speed > 1.7 ? 'run' : speed > .15 ? 'walk' : 'stand';
  }
  return figure;
}
export { wrap };
