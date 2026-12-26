// The wood on the back: thirty single branches, two ropes drawn tight around what is left of them, and the loose end of one rope.
import { Quaternion, Vector3 } from 'three';
import { B, BRANCHES, LINKS, RING } from './body.js';
import { clamp, wander } from './math.js';

const v = new Vector3(), w = new Vector3(), q = new Quaternion(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), AXIS = new Vector3(1, 0, 0);

/** Points around everything that crosses the plane x, evenly by angle: [z, y] each. wood: rows of from, bend, to, two radii. */
function around(wood, which, x) {
  const points = [];
  for (const i of which) for (let part = 0; part < 2; part++) {
    const o = i * 11 + part * 3, ax = wood[o], bx = wood[o + 3]; if ((ax - x) * (bx - x) > 0) continue; const t = (x - ax) / (bx - ax), y = wood[o + 1] + (wood[o + 4] - wood[o + 1]) * t, z = wood[o + 2] + (wood[o + 5] - wood[o + 2]) * t, r = wood[i * 11 + 9] * (part ? .88 - .2 * t : 1 - .12 * t);
    for (let k = 0; k < 10; k++) points.push([z + r * Math.cos(k * .62832), y + r * Math.sin(k * .62832)]);
  }
  if (!points.length) return null; points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const h = [...half(points), ...half(points.reverse())], cx = h.reduce((s, p) => s + p[0], 0) / h.length, cy = h.reduce((s, p) => s + p[1], 0) / h.length;
  return Array.from({ length: RING }, (_, i) => { const a = i / RING * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a); let best = 0; h.forEach((p, j) => { const n = h[(j + 1) % h.length], ex = n[0] - p[0], ey = n[1] - p[1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) return; const t = ((p[0] - cx) * ey - (p[1] - cy) * ex) / d, u = ((p[0] - cx) * dy - (p[1] - cy) * dx) / d; if (u >= -1e-4 && u <= 1.0001 && t > best) best = t; }); return [cx + dx * best, cy + dy * best]; });
}

export class Bundle {
  constructor(body) {
    this.body = body; this.bone = body.bones[B.load]; const { wood, joints } = body; this.at = [joints[B.loops * 3], joints[(B.loops + RING) * 3]];
    // from the outside inwards: what is taken last lies close to the back
    this.order = Array.from({ length: BRANCHES }, (_, i) => i).sort((a, b) => this.outer(b) - this.outer(a)); this.held = Array.from({ length: BRANCHES }, () => null);
    this.rings = this.at.map((_, s) => Array.from({ length: RING }, (_, i) => [joints[(B.loops + s * RING + i) * 3 + 2], joints[(B.loops + s * RING + i) * 3 + 1]])); this.rest = this.rings.map((r) => r.map((p) => [...p])); this.goal = this.rings.map((r) => r.map((p) => [...p]));
    this.p = new Float64Array(LINKS * 3); this.v = new Float64Array(LINKS * 3); this.o = new Float64Array(LINKS * 3); this.link = .052 * 1.13; this.fresh = true; this.time = 0; this.left = BRANCHES;
  }
  outer(i) { const w = this.body.wood, y = w[i * 11 + 4] - 1.47, z = w[i * 11 + 5] - .29; return Math.hypot(Math.max(y, y * .6), z) + z * .5 + y * .35; }

  /** The ropes close around the branches that are left. */
  tighten() { const which = this.order.filter((i) => !this.held[i]); this.left = which.length; this.at.forEach((x, s) => { const ring = which.length ? around(this.body.wood, which, x) ?? around(this.body.wood, which, 0) : null; if (ring) this.goal[s] = ring; }); }
  /** As if somebody had taken wood out before. */
  leave(n) { for (const i of this.order) { if (this.left <= n) break; if (!this.held[i]) { this.held[i] = { gone: true }; this.left--; } } this.tighten(); this.rings.forEach((r, s) => r.forEach((p, i) => { p[0] = this.goal[s][i][0]; p[1] = this.goal[s][i][1]; })); }
  /** n branches that the left hand can pull out together: from the outside, long enough on the left, close to each other. */
  take(n) {
    const { wood, joints } = this.body, at = (i, k) => new Vector3().fromArray(wood, i * 11 + k * 3), all = [];
    for (const i of this.order) if (!this.held[i]) {
      const a = at(i, 0), b = at(i, 2), axis = b.clone().sub(a), length = axis.length(); axis.divideScalar(length); const hold = clamp((-.47 - a.x) / axis.x, .10, .56);
      all.push({ i, axis, length, hold, grip: a.addScaledVector(axis, hold), joint: new Vector3().fromArray(joints, (B.branch + i) * 3), r0: wood[i * 11 + 9], r1: wood[i * 11 + 10] });
    }
    const worth = (it) => this.outer(it.i) * 1.2 - Math.abs(it.grip.x + .47) * 2 - Math.max(0, .85 - it.length), taken = [];
    while (taken.length < n && all.length) { const first = taken[0]; all.sort((a, b) => worth(b) - worth(a) - (first ? 1.6 * (b.grip.distanceTo(first.grip) - a.grip.distanceTo(first.grip)) : 0)); taken.push(all.shift()); }
    return taken;
  }

  /** shake: how fast the load falls or rises just now; hull: { bone, w, d } the coat, which the loose end does not enter */
  step(dt, wind, shake, pelvis) {
    const { bone, body } = this, k = 1 - Math.exp(-dt * 7); this.time += dt;
    this.rings.forEach((ring, s) => ring.forEach((p, i) => { p[0] += (this.goal[s][i][0] - p[0]) * k; p[1] += (this.goal[s][i][1] - p[1]) * k; }));
    for (let i = 0; i < BRANCHES; i++) { // every branch has a little play
      const h = this.held[i], id = B.branch + i; if (h) { if (h.gone || !h.turn) body.set(id, body.origin.x, body.origin.y - 50, body.origin.z, 0, 0, 0, 0, 0, 0, 0, 0, 0); else body.turned(id, h.at, h.turn); continue; }
      const a = Math.sin(i * 7.1), b = Math.sin(i * 3.7 + 1), j = clamp(shake, -.6, .6); v.fromArray(body.joints, id * 3).sub(bone.rest); v.y += j * .010 * a; v.applyQuaternion(bone.turn).add(bone.at);
      q.set(0, j * .012 * a, j * .026 * b, 1).normalize().premultiply(bone.turn); body.turned(id, v, q);
    }
    for (let s = 0; s < 2; s++) for (let i = 0; i < RING; i++) {
      const r = this.rings[s], p = r[i], a = r[(i + 1) % RING], b = r[(i + RING - 1) % RING], r0 = this.rest[s], a0 = r0[(i + 1) % RING], b0 = r0[(i + RING - 1) % RING], turn = Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(a0[1] - b0[1], a0[0] - b0[0]);
      v.set(this.at[s], p[1], p[0]).sub(bone.rest).applyQuaternion(bone.turn).add(bone.at); body.turned(B.loops + s * RING + i, v, q.setFromAxisAngle(AXIS, -turn).premultiply(bone.turn));
      if (s === 1 && i === this.lowest()) w.copy(v);
    }
    this.tail(dt, wind, pelvis);
  }
  lowest() { let low = 0; const r = this.rings[1]; for (let i = 1; i < RING; i++) if (r[i][1] < r[low][1]) low = i; return low; }

  tail(dt, wind, pelvis) { // starts at w
    const { p, v: speed, o, link, body } = this, t = this.time; if (this.fresh) { for (let i = 0; i < LINKS; i++) { p[i * 3] = w.x; p[i * 3 + 1] = w.y - i * link; p[i * 3 + 2] = w.z; } this.fresh = false; }
    o.set(p); p[0] = w.x; p[1] = w.y; p[2] = w.z; q.copy(pelvis.turn).invert();
    for (let i = 1; i < LINKS; i++) { const k = i * 3, air = wind.strength * (1 + .5 * wander(t * 1.7, 5) + .6 * wander(t * 5 + i * .5, 6)) * 17; speed[k] += (wind.x * air - speed[k] * 1.5) * dt; speed[k + 1] += (-9.8 + 3 * wander(t * 4 + i * .4, 7) * wind.strength - speed[k + 1] * 1.5) * dt; speed[k + 2] += (wind.z * air - speed[k + 2] * 1.5) * dt; p[k] += speed[k] * dt; p[k + 1] += speed[k + 1] * dt; p[k + 2] += speed[k + 2] * dt; }
    for (let pass = 0; pass < 5; pass++) for (let i = 1; i < LINKS; i++) {
      const a = i * 3, b = a - 3, x = p[a] - p[b], y = p[a + 1] - p[b + 1], z = p[a + 2] - p[b + 2], d = Math.hypot(x, y, z) || 1e-6, m = (link - d) / d, part = i === 1 ? 1 : .6; p[a] += x * m * part; p[a + 1] += y * m * part; p[a + 2] += z * m * part; if (i > 1) { p[b] -= x * m * .4; p[b + 1] -= y * m * .4; p[b + 2] -= z * m * .4; }
      v.set(p[a], p[a + 1], p[a + 2]).sub(pelvis.at).applyQuaternion(q); const low = clamp(-v.y / .5, -.3, 1), rx = .275 + .07 * low, rz = .20 + .06 * low, e = Math.hypot(v.x / rx, v.z / rz); if (e < 1 && e > .05) { v.x /= e; v.z /= e; v.applyQuaternion(pelvis.turn).add(pelvis.at); p[a] = v.x; p[a + 2] = v.z; }
    }
    for (let i = 3; i < LINKS * 3; i++) speed[i] = clamp((p[i] - o[i]) / dt, -8, 8);
    for (let i = 0; i < LINKS; i++) {
      const a = Math.min(i + 1, LINKS - 1) * 3, b = Math.max(i - 1, 0) * 3; Y.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]).normalize(); X.set(1, 0, .5 * wander(t * 1.3 + i * .25, 11)).applyQuaternion(this.bone.turn); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y);
      body.set(B.tail + i, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], X.x, Y.x, Z.x, X.y, Y.y, Z.y, X.z, Y.z, Z.z);
    }
  }
}
