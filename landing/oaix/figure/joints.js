// From a handful of angles to the bones of the figure. All angles in radians, all in the figure's own space (x right, y up, -z ahead).
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { CHEST, EYES, HANDS, HEAD, SHOES, TRUNK, rest } from './body.js';

/** A figure standing at ease. Turning: yaw + to the left, pitch + forward (bow), roll + to the right. */
export const atEase = () => ({
  x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0,     // the hips
  twist: 0, bow: 0, tilt: 0, squash: 0,            // the chest against the hips; squash + flat, - long
  look: 0, nod: 0, lean: 0, blink: 0,              // the head, against the ground
  arms: [0, 1].map(() => ({ swing: .02, spread: .50, bend: .34, reach: 1, hand: 0, turn: 0 })), // swing + ahead, spread + outward
  feet: [-1, 1].map((s) => ({ at: new Vector3(s * .058, 0, 0), yaw: -s * .10, pitch: 0 })),      // pitch + toe down
});

const m = new Matrix4(), n = new Matrix4(), q = new Quaternion(), e = new Euler(), v = new Vector3(), s = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), ONE = new Vector3(1, 1, 1);
/** out = parent · (turn and stretch around a joint) */
function joint(out, parent, at, yaw, pitch, roll, moved = null, scale = ONE) {
  q.setFromEuler(e.set(-pitch, yaw, -roll, 'YXZ')); m.compose(moved ? v.copy(at).add(moved) : at, q, scale); m.multiply(n.makeTranslation(-at.x, -at.y, -at.z));
  return parent ? out.multiplyMatrices(parent, m) : out.copy(m);
}
const HIPS = new Vector3(0, rest.hip.y, 0), EYE = new Vector3(0, rest.neck.y + rest.headUp - rest.head * .10, 0), neck = new Vector3(), shift = new Vector3(), turn = new Matrix4();

export function setJoints(body, p) {
  const { bones, limbs } = body;
  joint(bones[TRUNK], null, HIPS, p.yaw, p.pitch, p.roll, shift.set(p.x, p.y, p.z), s.set(1 + p.squash * .35, 1 - p.squash * .5, 1 + p.squash * .35));
  joint(bones[CHEST], bones[TRUNK], rest.waist, p.twist, p.bow, p.tilt, null, s.set(1 + p.squash * .3, 1 - p.squash * .6, 1 + p.squash * .3));
  neck.copy(rest.neck).applyMatrix4(bones[CHEST]).sub(rest.neck); joint(bones[HEAD], null, rest.neck, p.look, p.nod, p.lean, neck);
  joint(bones[EYES], bones[HEAD], EYE, 0, 0, 0, null, s.set(1, 1 - p.blink * .9, 1));

  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, arm = p.arms[i], leg = p.feet[i];
    // Arm: two halves that share one soft bend. The turn of the hand is the turn of the lower half.
    a.set(side * rest.shoulder.x, rest.shoulder.y, rest.shoulder.z).applyMatrix4(bones[CHEST]);
    turn.extractRotation(bones[CHEST]); const half = rest.arm * arm.reach / 2;
    q.setFromEuler(e.set(arm.swing - arm.bend * .45, 0, side * (arm.spread + arm.bend * .16), 'ZXY')); b.set(0, -half, 0).applyQuaternion(q).applyMatrix4(turn).add(a);
    q.setFromEuler(e.set(arm.swing + arm.bend * .55, side * arm.turn, side * (arm.spread - arm.bend * .30), 'ZXY')); c.set(0, -half, 0).applyQuaternion(q).applyMatrix4(turn).add(b);
    const k = i * 4; limbs[k].set(a.x, a.y, a.z, 1 / Math.sqrt(Math.max(arm.reach, .5))); limbs[k + 1].set(b.x, b.y, b.z, 0); limbs[k + 2].set(c.x, c.y, c.z, 0); v.set(1, 0, 0).applyQuaternion(q).applyMatrix4(turn); limbs[k + 3].set(v.x, v.y, v.z, 0);
    q.setFromEuler(e.set(arm.swing + arm.bend * .55 + arm.hand, side * arm.turn, side * (arm.spread - arm.bend * .30), 'ZXY')); m.compose(c, q, ONE); bones[HANDS + i].copy(turn).setPosition(0, 0, 0).multiply(n.makeRotationFromQuaternion(q)).setPosition(c);

    // Leg: from the hip to the ankle, the knee ahead of it as far as there is leg to spare.
    m.compose(leg.at, q.setFromEuler(e.set(-leg.pitch, leg.yaw, 0, 'YXZ')), ONE); bones[SHOES + i].copy(m);
    a.set(side * rest.hip.x, rest.hip.y, 0).applyMatrix4(bones[TRUNK]); c.copy(rest.ankle).applyMatrix4(m);
    const d = a.distanceTo(c), spare = Math.sqrt(Math.max(rest.leg ** 2 - d * d, 0)) / 2;
    turn.extractRotation(m); b.set(side * .10, 0, -1).applyMatrix4(turn); v.subVectors(c, a).normalize(); b.addScaledVector(v, -b.dot(v)).normalize().multiplyScalar(spare * 1.5).addScaledVector(a, .5).addScaledVector(c, .5);
    const l = 8 + i * 4; limbs[l].set(a.x, a.y, a.z, Math.min(1.12, Math.sqrt(rest.leg / Math.max(d, .1)))); limbs[l + 1].set(b.x, b.y, b.z, 0); limbs[l + 2].set(c.x, c.y, c.z, 0); v.set(1, 0, 0).applyMatrix4(turn); limbs[l + 3].set(v.x, v.y, v.z, 0);
  }
  body.settle();
}
