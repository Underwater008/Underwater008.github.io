// "Go on, knock it down and build something else." Once the gate stands, the blocks belong
// to the visitor: grab one, throw it, stack it. Loaded only when the gate comes into view.

import { Body, Box, ContactMaterial, Cylinder, Material, Plane, PointToPointConstraint, Vec3, World } from 'cannon-es';
import { Matrix4, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { BLOCK, BLOCKS, clamp, LINTEL, mix, smooth } from '../story.js';
import { PLACES } from './shore.js';
import { beachHeight } from './tide.js';

const HALF = (i) => (i === BLOCKS - 1 ? LINTEL : [BLOCK, BLOCK, BLOCK]).map((v) => v / 2);
const STEP = 1 / 120;
const HEAD = 1.52; // Woulder is about this tall

/**
 * @param {object} o
 * @param {import('three').Camera} o.camera
 * @param {(ray: Raycaster) => number} o.toWoulder  how far away Woulder is along a line of sight
 * @param {(force: number) => void} o.onKnock  something hit something
 * @param {() => void} o.onCrash               the gate came down
 * @param {() => void} o.onBump                a block hit Woulder
 * @param {() => void} o.onHat                 a block was put on Woulder's head
 */
export function createPlay({ camera, toWoulder, onKnock, onCrash, onBump, onHat }) {
  let mode = 'story'; // story → play → home → story
  let world, blocks, floor, hand, golem;
  let grip = null; // { block, joint, at, target… }
  let home = null; // { t, from: [{ pos, quat }] }
  let crashed = false;
  let worn = 0; // seconds a block has been lying on Woulder's head
  let accumulator = 0;

  const ray = new Raycaster();
  const ndc = new Vector2();
  const inverse = new Matrix4();
  const local = { origin: new Vector3(), dir: new Vector3(), hit: new Vector3() };
  const v = new Vector3(), w = new Vector3(), q = new Quaternion();

  function build(stage) {
    const L = stage.layout;
    world = new World({ gravity: new Vec3(0, -20, 0), allowSleep: true });
    world.solver.iterations = 16;
    // cannon treats its friction limit as an impulse per step instead of a force, which glues
    // blocks together. Gravity × step puts the units right. The coefficients are still low
    // because the limit applies once per contact point, about four to a face.
    world.frictionGravity = new Vec3(0, -20 * STEP, 0);
    const toy = new Material(), sand = new Material(), moss = new Material();
    world.addContactMaterial(new ContactMaterial(toy, toy, { friction: 0.16, restitution: 0.1, contactEquationStiffness: 5e7 }));
    world.addContactMaterial(new ContactMaterial(toy, sand, { friction: 0.2, restitution: 0.08, contactEquationStiffness: 5e7 }));
    world.addContactMaterial(new ContactMaterial(toy, moss, { friction: 0.5, restitution: 0, contactEquationStiffness: 5e7 }));
    const solid = (shape, x, y, z) => { const b = new Body({ mass: 0, material: sand, shape }); b.position.set(x, y, z); world.addBody(b); return b; };

    floor = solid(new Box(new Vec3(30, 1, 16)), 0, -1, 13.4); // sand, back edge at z = -2.6
    const slope = Math.atan(0.22);
    const ramp = solid(new Box(new Vec3(30, 1, 4)), 0, -Math.sin(slope) * 4 - Math.cos(slope), -2.6 - Math.cos(slope) * 4 + Math.sin(slope));
    ramp.quaternion.setFromEuler(-slope, 0, 0);
    // The sea, the camera and the ends of the beach are walls.
    const wall = (x, z, turn) => { const b = solid(new Plane(), x, 0, z); b.quaternion.setFromEuler(0, turn, 0); return b; };
    wall(0, -4.4, 0); wall(0, L.name === 'tall' ? 5 : 6, Math.PI);
    const side = L.name === 'tall' ? 3.2 : 6.4;
    wall(-side, 0, Math.PI / 2); wall(side, 0, -Math.PI / 2);
    solid(new Cylinder(0.72, 0.8, 0.5, 10), 0, 0.25, 0); // the fire
    golem = solid(new Box(new Vec3(0.44, HEAD / 2, 0.36)), L.woulder.x, HEAD / 2, L.woulder.z);
    golem.quaternion.setFromEuler(0, L.woulderYaw, 0);
    golem.material = moss;
    // Stones and driftwood, near enough.
    const { stones, wood } = PLACES[L.name];
    for (const [x, z, w, h, d, turn] of stones) if (Math.abs(x) < side) solid(new Box(new Vec3(w * 0.4, h * 0.4, d * 0.4)), x, beachHeight(x, z) + h * 0.25, z).quaternion.setFromEuler(0, turn, 0);
    solid(new Box(new Vec3(1.1, 0.1, 0.12)), wood[0], 0.05, wood[1]).quaternion.setFromEuler(0, wood[2], 0);
    hand = new Body({ mass: 0, type: Body.KINEMATIC, collisionFilterMask: 0 });
    world.addBody(hand);

    blocks = stage.blocks.map((b, i) => {
      const body = new Body({ mass: i === BLOCKS - 1 ? 1.7 : 1, material: toy, shape: new Box(new Vec3(...HALF(i))), linearDamping: 0.03, angularDamping: 0.08, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.6 }); // below that limit is only the solver's trembling, which would walk a tower apart
      body.position.copy(b.pos);
      body.quaternion.copy(b.quat);
      body.previousPosition.copy(b.pos);
      body.previousQuaternion.copy(b.quat);
      body.addEventListener('collide', (e) => {
        const force = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (force > 0.7) onKnock(smooth(0.5, 7, force));
        if (e.body === golem && force > 1) onBump();
      });
      world.addBody(body);
      return body;
    });
    crashed = false;
    worn = 0;
    accumulator = 0;
  }

  function begin(stage) {
    if (mode === 'play') return;
    build(stage);
    mode = 'play';
    home = null;
  }

  /** Fly every block back to its place in the gate. */
  function goHome(stage) {
    if (mode !== 'play') return;
    release();
    home = { t: 0, from: stage.blocks.map((b) => ({ pos: b.pos.clone(), quat: b.quat.clone() })) };
    mode = 'home';
  }

  /** Which block is under the pointer? x, y in -1..1. None if Woulder stands in front of it. */
  function under(stage, x, y) {
    ray.setFromCamera(ndc.set(x, y), camera);
    let best = null;
    stage.blocks.forEach((b, i) => {
      if (!b.visible) return;
      inverse.compose(b.pos, b.quat, v.setScalar(b.scale)).invert();
      local.origin.copy(ray.ray.origin).applyMatrix4(inverse);
      local.dir.copy(ray.ray.direction).transformDirection(inverse);
      // slab test
      const h = HALF(i);
      let near = 0, far = Infinity;
      for (let k = 0; k < 3; k++) {
        const o = local.origin.getComponent(k), d = local.dir.getComponent(k) || 1e-9;
        const t1 = (-h[k] - o) / d, t2 = (h[k] - o) / d;
        near = Math.max(near, Math.min(t1, t2));
        far = Math.min(far, Math.max(t1, t2));
      }
      if (near > far) return;
      const point = local.hit.copy(local.origin).addScaledVector(local.dir, near).clone();
      const at = point.clone().applyMatrix4(inverse.clone().invert());
      const distance = at.distanceTo(ray.ray.origin);
      if (!best || distance < best.distance) best = { index: i, point, at, distance };
    });
    return best && best.distance < toWoulder(ray) ? best : null;
  }

  function grab(stage, x, y) {
    const hit = under(stage, x, y);
    if (!hit) return false;
    begin(stage);
    const block = blocks[hit.index];
    block.wakeUp();
    blocks.forEach((b) => b.wakeUp());
    // Held by its middle, so it hangs level; moved by where it was touched, so it does not jump.
    hand.position.copy(block.position);
    const joint = new PointToPointConstraint(block, new Vec3(), hand, new Vec3(), 90);
    world.addConstraint(joint);
    block.angularDamping = 0.99;
    grip = {
      block, joint, index: hit.index, depth: block.position.z,
      at: new Vector2(x, y), offset: new Vector3().copy(block.position).sub(hit.at),
      target: new Vector3().copy(block.position),
    };
    return true;
  }

  function drag(x, y) { grip?.at.set(x, y); }

  /**
   * Where the hand is going: on the line of sight under the pointer, low down at the depth where the
   * block was picked up, higher up in the plane of the gate, so that restacking is easy. Over Woulder
   * it comes forward and stays above the middle of that head, or the block would fall behind it.
   */
  function reach({ layout: { name, gate, woulder } }) {
    const { offset, depth, target } = grip, half = HALF(grip.index)[1];
    const near = name === 'tall' ? 0.85 : 1.5; // upright, the gate stands close to Woulder
    const { origin, direction } = ray.ray;
    ray.setFromCamera(grip.at, camera);
    const at = (z) => target.copy(direction).multiplyScalar((z - offset.z - origin.z) / direction.z).add(origin).add(offset);
    const beside = Math.abs(at(woulder.z).x - woulder.x);
    const lifted = smooth(0.6, 1.3, at(gate.z).y);
    const over = 1 - smooth(0.55 * near, 0.8 * near, beside);
    at(mix(mix(depth, gate.z, lifted), woulder.z, over));
    target.x = mix(target.x, woulder.x, 0.75 * over);
    target.y = Math.max(half + 0.01, (HEAD + half + 0.04) * (1 - smooth(0.7 * near, near, beside)), target.y);
  }

  function release() {
    if (!grip) return;
    world.removeConstraint(grip.joint);
    grip.block.angularDamping = 0.08;
    const speed = grip.block.velocity.length();
    if (speed > 13) grip.block.velocity.scale(13 / speed, grip.block.velocity);
    grip = null;
  }

  /** A tap instead of a drag: push the block away from the camera. */
  function flick(stage, x, y) {
    const hit = under(stage, x, y);
    if (!hit) return false;
    begin(stage);
    blocks.forEach((b) => b.wakeUp());
    // Level and nearly through the middle: any lift or spin wedges it against its neighbours.
    const push = ray.ray.direction.clone().setY(0).normalize().multiplyScalar(hit.index === BLOCKS - 1 ? 11 : 9);
    const at = hit.at.sub(blocks[hit.index].position).multiplyScalar(0.12);
    blocks[hit.index].applyImpulse(new Vec3(push.x, 0, push.z), new Vec3(at.x, 0, at.z));
    return true;
  }

  // Turn a held block upright: nudge its nearest axis towards vertical.
  const axis = new Vec3(), up = new Vec3(0, 1, 0), turn = new Vec3();
  function settleInHand(body) {
    let best = null, most = -1;
    for (const a of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) for (const s of [1, -1]) {
      body.quaternion.vmult(axis.set(a[0] * s, a[1] * s, a[2] * s), axis);
      if (axis.y > most) { most = axis.y; best = axis.clone(); }
    }
    best.cross(up, turn);
    body.torque.x += turn.x * 26;
    body.torque.y += turn.y * 26;
    body.torque.z += turn.z * 26;
  }

  return {
    get active() { return mode !== 'story'; }, // ours or on the way back
    get loose() { return mode === 'play'; },
    get holding() { return !!grip; },
    under, grab, drag, release, flick, goHome,
    /** Write the blocks' positions into the stage, if they are the visitor's right now. */
    update(stage, dt) {
      if (mode === 'story') return;
      if (mode === 'play') {
        if (grip) {
          reach(stage);
          hand.position.lerp(grip.target, 1 - Math.exp(-dt * 16), hand.position);
          grip.block.wakeUp();
        }
        accumulator = Math.min(accumulator + dt, 0.05);
        while (accumulator >= STEP) {
          if (grip) settleInHand(grip.block);
          world.step(STEP);
          accumulator -= STEP;
        }
        // Pictures and steps do not keep the same time, so show where the blocks are in between.
        const k = accumulator / STEP;
        stage.blocks.forEach((b, i) => {
          const { position, previousPosition, quaternion, previousQuaternion } = blocks[i];
          b.pos.copy(previousPosition).lerp(v.copy(position), k);
          b.quat.copy(previousQuaternion).slerp(q.copy(quaternion), k);
        });
        // Down it comes. (Setting the top block down by hand is not a crash.)
        const top = BLOCKS - 1;
        if (!crashed && blocks[top].position.y < 1.7) { crashed = true; if (grip?.index !== top) onCrash(); }
      } else {
        // Home, one after another, in a small arc.
        home.t += dt;
        let done = true;
        stage.blocks.forEach((b, i) => {
          const k = smooth(i * 0.11, i * 0.11 + 0.75, home.t);
          if (k < 1) done = false;
          const from = home.from[i];
          v.copy(b.pos);
          b.pos.lerpVectors(from.pos, v, k);
          b.pos.y += Math.sin(k * Math.PI) * 0.7;
          q.copy(b.quat);
          b.quat.slerpQuaternions(from.quat, q, smooth(0, 0.8, k));
        });
        if (done) { mode = 'story'; home = null; }
      }
      // Whatever lies on Woulder's head goes along with it, see there.
      const { x, z } = stage.layout.woulder, before = worn;
      let hat = false;
      stage.blocks.forEach((b, i) => {
        const { position: at, velocity } = blocks[i];
        const lies = mode === 'play' && i !== grip?.index && at.y > HEAD + 0.2 && Math.abs(at.x - x) < 0.8 && Math.abs(at.z - z) < 0.7 && velocity.length() < 0.4;
        hat ||= lies;
        b.worn = mode === 'story' ? 0 : clamp(b.worn + (lies ? 4 : -6) * dt, 0, 1);
      });
      worn = hat ? worn + dt : 0;
      if (before < 0.4 && worn >= 0.4) onHat();
      stage.play = 1;
    },
  };
}
