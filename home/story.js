// The whole site is one shot. This file turns "how far down the page are you" into
// where everything is: camera, boat, blocks, light. It holds no state, so any
// scroll position can be jumped to, scrubbed backwards or tested on its own.
//
// Position `p` is measured in beats. One beat = one screen of scrolling.
//
//   0      the name, in stars
//   1      the crossing
//   2      Woulder says hello
//   3–9    the seven blocks
//   10     the gate, sunrise, your turn
//   11+    credits
//
// Units are roughly metres. The fire is the origin, +y is up, the sea is towards -z.

import { Vector3, Quaternion, Euler, CatmullRomCurve3 } from 'three';

export const BEAT = { title: 0, crossing: 1, hello: 2, works: 3, gate: 10, credits: 11 };
export const BLOCKS = 7;
export const BLOCK = 0.8; // edge of a cube block
export const LINTEL = [2.9, 1.0, 0.9]; // the long block that goes on top

// The paper boat, and the same boat once it is cast inside the long block. Boat space:
// origin under the middle of the keel, x along the length, bow at -x, +y up.
export const BOAT = { length: 3.4, height: 1.31, beam: 1.16 };
export const KEPT = { scale: 2.2 / 3.4, y: -0.43 }; // size of the kept boat, and its keel below the block's centre
export const CAST = 8.42; // the moment the boat turns into the seventh block

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;

const DEG = Math.PI / 180;
const v = (x, y, z) => new Vector3(x, y, z);

/** A camera shot from a position, a heading (0 = out to sea, + = right) and a tilt (+ = up). */
const shot = (pos, heading, tilt, fov) => ({ pos: v(...pos), heading: heading * DEG, tilt: tilt * DEG, fov });

// ---------------------------------------------------------------------------------
// Two stagings of the same scene. `wide` is laid out left to right, `tall` stacks it.

function wideLayout(aspect, back) {
  // Below 16:9, widen the lens so the left-to-right staging still fits.
  const fit = (fov, by = 1) => 2 * Math.atan(Math.tan((fov * DEG) / 2) * Math.max(1, 1.6 / aspect) * by) / DEG;
  return {
    name: 'wide',
    titleSpan: 19, // half-width of the star name, in degrees
    titleRise: 3.6, // its feet above the horizon, in degrees
    woulder: v(2.95, 0, 0.55),
    woulderYaw: -0.24,
    gate: v(-3.9, 0, -2.1),
    boatRest: v(1.85, -0.46, -5.2), // the keel; sea level is -0.35
    boatYaw: 0.6,
    memory: { pos: v(0, 2.78, -0.5), width: 4, foot: 1.54, widest: 4 },
    aside: -0.2, // where the tripod stands while the blocks are unpacked, so that nothing hides anything
    shots: [
      shot([-5, 6, 30], 0, 1, fit(32)), // everything at once: stars, boat, someone waiting by a fire
      shot([0, 5.2, 19.5], 0, -3.5, fit(32)),
      shot([1, 1.35, 6.7], 6.6, -5.4, fit(32, back)), // from here the boat fits between the fire and the hand
      shot([0, 2.35, 10.2], 0, -5.5, fit(32, back)),
      shot([-0.2, 1.45, 10.4], -1, -0.4, fit(32, back)),
      shot([-0.4, 2.6, 11.4], -2, 24, fit(32)), // credits, over open sky
      shot([0.1, 2, 12.6], 0, -2.4, fit(32)), // and back down to the beach to say goodbye
    ],
  };
}

function tallLayout(aspect) {
  const fit = (fov) => (aspect >= 0.5 ? fov : 2 * Math.atan(Math.tan((fov * DEG) / 2) * (0.5 / aspect)) / DEG);
  return {
    name: 'tall',
    titleSpan: 9.2,
    titleRise: 11,
    woulder: v(1.42, 0, 0.35),
    woulderYaw: -0.3,
    gate: v(-0.45, 0, -2.1),
    boatRest: v(-1.4, -0.46, -5.2),
    boatYaw: 0.3,
    memory: { pos: v(0, 4.4, -0.5), width: 4.1, foot: 3.25, widest: 4.1 },
    aside: 0.25,
    shots: [
      shot([0, 7, 24], 0, 5, fit(46)),
      shot([0, 5.2, 20], 0, -4, fit(46)),
      shot([0.42, 1.65, 9.6], -0.5, -5, fit(46)),
      shot([0, 2.6, 11.8], 0, -3.2, fit(46)),
      shot([0, 1.55, 10.6], 0, 1.4, fit(46)),
      shot([0, 2.4, 11.4], 0, 27, fit(46)),
      shot([0, 2, 12.4], 0, 2, fit(46)),
    ],
  };
}

/** Narrower than this the scene is stacked. The style sheet draws the same line, and a browser's bar may not part the two. */
const UPRIGHT = 1.1;

/**
 * Build a staging for a viewport. Call again on resize.
 * `back`: how much wider the lens is where the dialogue box takes its share of a low window.
 */
export function createLayout(aspect, back = 1) {
  const L = aspect < UPRIGHT ? tallLayout(aspect) : wideLayout(aspect, back);
  L.end = 15; // last beat of the page; main.js knows the real length of the credits

  // The sun has to rise exactly through the gate, seen from the "your turn" shot.
  const cam = L.shots[4].pos;
  const through = v(L.gate.x, 0, L.gate.z).sub(v(cam.x, 0, cam.z));
  L.sunHeading = Math.atan2(through.x, -through.z);

  // Where each block ends up. Built from the ground, alternating sides, lintel last.
  const slot = (side, row) => v(L.gate.x + side * 1.0, BLOCK * (row + 0.5), L.gate.z);
  L.slots = [slot(1, 0), slot(-1, 0), slot(1, 1), slot(-1, 1), slot(1, 2), slot(-1, 2), v(L.gate.x, BLOCK * 3 + LINTEL[1] / 2, L.gate.z)];

  // The boat sails in from the horizon and noses onto the sand.
  const r = L.boatRest;
  L.boatPath = new CatmullRomCurve3([v(-2, -0.47, -46), v(-3 + r.x * 0.2, -0.47, -34), v(r.x * 0.9 - 2, -0.47, -20), v(r.x + 0.4, -0.47, -10), r.clone()]);
  return L;
}

/**
 * The picture in the smoke stands on the fire, and shrinks towards it when room is tight.
 * `lift`: how far the frame has moved up, `head`: what the top must keep free, as shares of its height.
 */
export function fitMemory(L, lift, head) {
  const m = L.memory, cam = L.shots[3];
  const top = Math.atan((1 - 2 * (lift + head)) * Math.tan((cam.fov * DEG) / 2)) + cam.tilt;
  const room = cam.pos.y + (cam.pos.z - m.pos.z) * Math.tan(top) - m.foot;
  const foot = m.foot - (L.name === 'tall' ? clamp(2.2 - room, 0, 1.7) : 0); // little room on a small phone: hang it lower
  const height = clamp(room + m.foot - foot, 1, (m.widest * 9) / 16);
  m.width = (height * 16) / 9;
  m.pos.y = foot + height / 2;
}

// ---------------------------------------------------------------------------------
// Camera

// Which shot belongs to which beat. Beats 3–9 share the tripod shot, with a slow drift.
const SHOT_AT = [0, 1, 2, 3, 3, 3, 3, 3, 3, 3, 4, 5];

function cameraAt(L, p, t, out) {
  const q = clamp(p, 0, SHOT_AT.length - 1);
  const i = Math.min(Math.floor(q), SHOT_AT.length - 2);
  const a = L.shots[SHOT_AT[i]];
  const b = L.shots[SHOT_AT[i + 1]];
  // The descent is one continuous crane move; later shots hold, then move.
  const k = i < 2 ? smooth(0, 1, q - i) : smooth(0.24, 0.8, q - i);
  out.pos.lerpVectors(a.pos, b.pos, k);
  out.heading = mix(a.heading, b.heading, k);
  out.tilt = mix(a.tilt, b.tilt, k);
  out.fov = mix(a.fov, b.fov, k);
  const bye = smooth(L.end - 1.2, L.end - 0.1, p), last = L.shots[6];
  out.pos.lerp(last.pos, bye);
  out.heading = mix(out.heading, last.heading, bye);
  out.tilt = mix(out.tilt, last.tilt, bye);
  out.fov = mix(out.fov, last.fov, bye);
  // Breathing: a tripod on sand is never perfectly still.
  const working = smooth(2.5, 3, p) * (1 - smooth(9.4, 10, p));
  out.pos.x += (L.aside - 0.08 * Math.sin(p * 1.9)) * working + Math.sin(t * 0.21) * 0.03;
  out.pos.y += Math.sin(t * 0.17 + 1.3) * 0.02;
  return out;
}

// ---------------------------------------------------------------------------------
// Boat and blocks

/** Resting places of the six cubes in the boat, in boat space, scaled down to fit. */
const CARGO = [
  [0.8, 0.98, 0.1, 0.5], [-0.8, 0.96, 0.1, -0.35], // top row, out first; the sail stands between them
  [0.36, 0.56, 0.24, 0.12], [-0.36, 0.56, 0.24, -0.2],
  [0.88, 0.58, 0.02, -0.5], [-0.88, 0.58, 0.02, 0.42],
];
const CARGO_SCALE = 0.55;

const _e = new Euler();
const _q = new Quaternion();
const _a = new Vector3();
const _b = new Vector3();

function boatAt(L, p, t, out) {
  const k = smooth(0, 1.95, p);
  out.k = k;
  L.boatPath.getPoint(k, out.pos);
  L.boatPath.getTangent(Math.min(k, 0.999), _a);
  const sailing = 1 - smooth(0.86, 1, k);
  const yaw = Math.atan2(_a.x, _a.z) + Math.PI / 2 - 1.05; // not quite bow on: three points say paper boat from afar
  out.yaw = mix(L.boatYaw + 0.12, yaw, sailing);
  out.pos.y += Math.sin(t * 0.9) * 0.09 * sailing + Math.sin(t * 0.7) * 0.012;
  out.roll = Math.sin(t * 0.8 + 0.6) * 0.09 * mix(0.12, 1, sailing);
  out.pitch = Math.sin(t * 1.1) * 0.06 * mix(0.1, 1, sailing);
  out.sailing = sailing;
  // Once empty, the boat itself is the seventh block: resin sets around it, then it lifts off.
  out.cast = p >= CAST ? 1 : 0;
  _e.set(out.pitch, out.yaw, out.roll, 'YXZ');
  out.quat.setFromEuler(_e);
  return out;
}

/** Where Woulder holds a block up. */
export function handOf(L, out = new Vector3()) {
  return out.set(L.woulder.x - 0.05, L.name === 'tall' ? 2.12 : 2.2, L.woulder.z + 0.15);
}

function blockAt(L, i, p, t, boat, out) {
  const s = p - (BEAT.works + i); // 0 when this block is being shown
  const last = i === BLOCKS - 1;

  // boat → hand → gate. (The last block is still a boat until it is cast.)
  const lift = smooth(last ? CAST - BEAT.works - i : -0.6, -0.24, s);
  const carry = smooth(0.26, 0.66, s);
  const held = smooth(-0.3, -0.18, s) * (1 - smooth(0.22, 0.34, s));

  // Resting in the boat
  if (last) {
    // Exactly around the boat, so the swap from one to the other cannot be seen.
    _a.set(0, -KEPT.y / KEPT.scale, 0).applyQuaternion(boat.quat).add(boat.pos);
    // Woulder can only just hold it: a little smaller in the hand, full size on the gate.
    out.scale = mix(mix(1 / KEPT.scale, 0.75, smooth(0, 0.8, lift)), 1, smooth(0.3, 0.8, carry));
  } else {
    const c = CARGO[i];
    _a.set(c[0], c[1], c[2]).applyQuaternion(boat.quat).add(boat.pos);
    out.scale = mix(CARGO_SCALE, 1, smooth(0.15, 0.85, lift));
  }

  const hand = handOf(L, _b);
  hand.y += (last ? 0.42 : 0.44) + Math.sin(t * 1.3) * 0.03 * held;
  if (last) hand.x -= 0.3; // held off centre, or its end would leave the picture

  // Lift in an arc, high enough to clear Woulder and the pile.
  out.pos.lerpVectors(_a, hand, lift);
  out.pos.y += Math.sin(lift * Math.PI) * 1.25;

  if (carry > 0) {
    const to = L.slots[i];
    const fromX = out.pos.x, fromY = out.pos.y, fromZ = out.pos.z;
    // Swing across on the thread, then drop straight down into place.
    const across = smooth(0, 0.78, carry);
    const down = smooth(0.7, 1, carry);
    const top = Math.max(fromY, to.y) + 1.05;
    out.pos.x = mix(fromX, to.x, across);
    out.pos.z = mix(fromZ, to.z, across);
    const up = mix(fromY, top, smooth(0, 0.4, carry));
    out.pos.y = mix(up, to.y, down * down);
  }

  // Tumble slowly while it hangs, face forward in the hand, sit square in the gate.
  const yawBoat = last ? boat.yaw : boat.yaw + CARGO[i][3];
  const spin = (1 - held) * lift * (1 - smooth(0.55, 1, carry));
  const show = L.woulderYaw + (last ? -0.1 : 0.5) + Math.sin(t * 0.5 + i) * 0.16;
  let yaw = mix(yawBoat, show, lift);
  yaw = mix(yaw, 0, smooth(0.2, 0.92, carry));
  _e.set(Math.sin(t * 0.9 + i) * 0.14 * spin + 0.16 * held, yaw, Math.sin(t * 0.7 + i * 2) * 0.12 * spin, 'YXZ');
  out.quat.setFromEuler(_e);
  if (last && lift < 1) out.quat.copy(_q.copy(boat.quat).slerp(out.quat, smooth(0, 0.5, lift)));

  out.held = held;
  out.lifted = lift * (1 - carry);
  out.settle = carry; // 0..1, reaches 1 on contact
  out.thread = smooth(-0.62, -0.5, s) * (1 - smooth(0.66, 0.9, s)); // taut only while it carries
  out.visible = !last || boat.cast === 1; // before that, the seventh block is still a boat
  out.show = last ? smooth(-0.58, -0.36, s) : 1; // how far the resin has set around it
  return out;
}

// ---------------------------------------------------------------------------------

export function createStage() {
  return {
    p: 0, t: 0, dt: 0, dawn: 0, title: 1, active: -1, presence: 0, flowers: 0,
    cam: { pos: new Vector3(), heading: 0, tilt: 0, fov: 32 },
    boat: { pos: new Vector3(), quat: new Quaternion(), k: 0, yaw: 0, roll: 0, pitch: 0, sailing: 1, cast: 0 },
    blocks: Array.from({ length: BLOCKS }, () => ({ pos: new Vector3(), quat: new Quaternion(), scale: 1, held: 0, lifted: 0, settle: 0, thread: 0, worn: 0, show: 1, visible: true })), // worn: lies on Woulder's head
    memory: { index: 0, on: 0 },
    woulder: { awake: 0, raise: 0, offer: 0, cheer: 0, look: new Vector3() },
    // Live inputs, set by main.js rather than by the timeline
    intro: 0, // 1 → 0 while the opening camera glides into place
    talk: 0, // 0..1 how open Woulder's mouth is right now
    think: 0, // 0..1 waiting for an answer from the chat
    text: 0, // 0..1 how far the world has turned into writing
    play: 0, // 1 while the visitor owns the blocks
    poke: 0, // 1 at the moment Woulder is poked, then decays
    pointer: { x: 0, y: 0 }, // -1..1 across the canvas
  };
}

/** Fill `stage` for story position `p` at clock time `t`. */
export function resolve(stage, L, p, t) {
  stage.p = p;
  stage.t = t;
  stage.title = 1 - smooth(0.2, 0.68, p);
  // Night holds through six blocks, thins during the seventh, breaks at the gate.
  stage.dawn = 0.3 * smooth(8.3, 9.2, p) + 0.52 * smooth(9.25, 10.05, p) + 0.18 * smooth(10.2, 11.2, p);
  stage.flowers = smooth(9.55, 10.6, p);

  cameraAt(L, p, t, stage.cam);
  boatAt(L, p, t, stage.boat);
  for (let i = 0; i < BLOCKS; i++) blockAt(L, i, p, t, stage.boat, stage.blocks[i]);

  const w = p - BEAT.works;
  const i = Math.round(w);
  stage.active = i >= 0 && i < BLOCKS && Math.abs(w - i) < 0.42 ? i : -1;
  stage.presence = stage.active < 0 ? 0 : smooth(-0.32, -0.16, w - i) * (1 - smooth(0.2, 0.34, w - i));
  stage.memory.index = clamp(i, 0, BLOCKS - 1);
  stage.memory.on = stage.presence;

  // Woulder watches whatever is moving.
  const wd = stage.woulder;
  wd.awake = smooth(1.45, 1.85, p);
  wd.raise = 0;
  for (const b of stage.blocks) wd.raise = Math.max(wd.raise, smooth(0.55, 1, b.lifted + b.held));
  wd.offer = smooth(9.7, 10.05, p);
  wd.cheer = smooth(9.6, 9.75, p) * (1 - smooth(9.9, 10.05, p));
  let moving = null;
  for (const b of stage.blocks) if (b.settle > 0 && b.settle < 1) moving = b;
  const next = stage.blocks.find((b) => b.lifted > 0.02 && b.held < 0.5 && b.settle === 0);
  if (moving) wd.look.copy(moving.pos);
  else if (next) wd.look.copy(next.pos);
  else if (p < 1.9) wd.look.copy(stage.boat.pos);
  else wd.look.copy(stage.cam.pos);
  return stage;
}

/** Aim a three.js camera at a stage camera. `sway` is a small pointer parallax in metres. */
export function aim(camera, cam, sway = { x: 0, y: 0 }) {
  camera.position.copy(cam.pos);
  camera.position.x += sway.x;
  camera.position.y += sway.y;
  camera.rotation.set(cam.tilt - sway.y * 0.03, -cam.heading + sway.x * 0.03, 0, 'YXZ');
  if (camera.fov !== cam.fov) {
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
  }
}
