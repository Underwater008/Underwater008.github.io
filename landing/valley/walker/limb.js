// Two bones and the joint between them: a leg or an arm that reaches for a point.
import { Matrix4, Quaternion, Vector3 } from 'three';

const m = new Matrix4(), dir = new Vector3(), out = new Vector3(), hinge = new Vector3(), third = new Vector3(), knee = new Vector3(), q = new Quaternion();
/** The turn that takes one pair of directions to another: x stays x, y as good as it can. */
export function frame(to, x, y) { third.crossVectors(x, y).normalize(); hinge.crossVectors(third, x); return to.setFromRotationMatrix(m.makeBasis(x, hinge, third)); }

export class Limb {
  constructor(upper, lower, end) { // two bones of the body, and where the second one ends, in the rest pose
    Object.assign(this, { upper, lower }); const a = upper.rest, b = lower.rest;
    this.one = a.distanceTo(b); this.two = b.distanceTo(end); this.reach = this.one + this.two; this.end = new Vector3();
    dir.subVectors(end, a).normalize(); out.subVectors(b, a); out.addScaledVector(dir, -out.dot(dir)).normalize(); const side = new Vector3().crossVectors(out, dir);
    this.upper0 = frame(new Quaternion(), dir.subVectors(b, a).normalize(), side).invert(); this.lower0 = frame(new Quaternion(), dir.subVectors(end, b).normalize(), side).invert();
  }
  /** upper.at is set; reaches for a point, the joint in between bent towards pole. */
  solve(target, pole) {
    const { upper, lower, one, two } = this; dir.subVectors(target, upper.at); const d = Math.max(Math.min(dir.length(), this.reach * .9995), Math.abs(one - two) + .01); dir.normalize();
    const along = (one * one - two * two + d * d) / (2 * d), off = Math.sqrt(Math.max(one * one - along * along, 0));
    out.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (out.lengthSq() < 1e-6) out.set(0, 0, -1).addScaledVector(dir, dir.z); out.normalize();
    this.end.copy(upper.at).addScaledVector(dir, d); knee.copy(upper.at).addScaledVector(dir, along).addScaledVector(out, off);
    const side = out.cross(dir); // now the hinge
    upper.turn.copy(frame(q, dir.subVectors(knee, upper.at).normalize(), side)).multiply(this.upper0);
    lower.at.copy(knee); lower.turn.copy(frame(q, dir.subVectors(this.end, knee).normalize(), side)).multiply(this.lower0);
  }
}
