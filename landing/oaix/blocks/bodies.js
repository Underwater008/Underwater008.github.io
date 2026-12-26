// Weight. Every block is a body that hangs on springs from the place where it belongs; a few spheres stand for its shape when it knocks.
import { Quaternion, Vector3 } from 'three';
import { cast, shapes } from './cast.js';

const a = new Vector3(), b = new Vector3(), n = new Vector3(), ra = new Vector3(), rb = new Vector3(), va = new Vector3(), vb = new Vector3(), dq = new Quaternion(), hitA = new Vector3(), hitB = new Vector3();
const row = (length, r, count) => Array.from({ length: count }, (_, i) => [-(length / 2 - r) + (length - 2 * r) * i / (count - 1), 0, 0, r]);

/** Spheres that fill a shape: [x, y, z, radius]. */
function spheres({ kind, half: [hx, hy, hz], radius: m, spring, foot }, shape) {
  if (kind === 'ring') return Array.from({ length: 14 }, (_, i) => [Math.cos(i / 7 * Math.PI) * m, Math.sin(i / 7 * Math.PI) * m, 0, .38]);
  if (kind === 'arch') return [...[-1, 1].flatMap((s) => [foot + .37, foot + 1.0].map((y) => [s * m, y, 0, .37])), ...Array.from({ length: 7 }, (_, i) => [Math.cos(i / 6 * Math.PI) * m, spring + Math.sin(i / 6 * Math.PI) * m, 0, .37])];
  if (kind === 'arc') return Array.from({ length: 5 }, (_, i) => { const q = (i / 2 - 1) * .55 - Math.PI / 2; return [Math.cos(q) * m, m + Math.sin(q) * m, 0, .38]; });
  if (kind === 'ball') return [[0, 0, 0, hx]];
  if (kind === 'cone') return [[0, -.32, 0, .4], [0, .08, 0, .25], [0, .42, 0, .13]];
  if (kind === 'cylinder') return shape === 'dot' ? [[0, 0, 0, .4]] : row(2 * hy, hx, 4).map(([x, , , r]) => [0, x, 0, r]);
  return row(2 * hx, Math.min(hy, hz) * 1.04, Math.round(2 * hx / hy * .8));
}

/** corners: for every block the points that can touch the floor. */
export function createBodies(corners) {
  const bodies = cast.map((c, i) => {
    const list = spheres(shapes[c.shape], c.shape), reach = Math.max(...list.map(([x, y, z, r]) => Math.hypot(x, y, z) + r)), size = c.size ?? 1;
    return { id: c.id, index: i, p: new Vector3(), q: new Quaternion(), v: new Vector3(), w: new Vector3(), s: size, squash: new Vector3(1, 1, 1), list, corners: corners[i], reach, mass: list.length * list[0][3] ** 3 * 8, held: false, free: 0, here: false, touch: [-1, -1], near: new Float32Array(2), wasAt: new Vector3(), wasTurned: new Quaternion() };
  });
  const world = (body, [x, y, z], out) => out.set(x, y, z).multiplyScalar(body.s).applyQuaternion(body.q).add(body.p);

  /** Pulls a body towards its place: k: how strongly, z: how damped (1: no overshoot), carry: how much it knows about the movement of its place. */
  function pull(body, place, k, z, dt, carry = .7) {
    const w = Math.sqrt(k), c = 2 * z * w;
    a.copy(place.p).sub(body.wasAt).divideScalar(dt).clampLength(0, 40).multiplyScalar(carry); body.wasAt.copy(place.p);
    body.v.addScaledVector(b.copy(place.p).sub(body.p), k * dt).addScaledVector(a.sub(body.v), Math.min(1, c * dt));
    dq.copy(place.q).multiply(body.wasTurned.invert()); body.wasTurned.copy(place.q); turnOf(dq, a).divideScalar(dt).clampLength(0, 25).multiplyScalar(carry);
    dq.copy(place.q).multiply(ra4.copy(body.q).invert()); body.w.addScaledVector(turnOf(dq, b), k * .9 * dt).addScaledVector(a.sub(body.w), Math.min(1, c * dt));
  }
  const ra4 = new Quaternion();
  function turnOf(q, out) { if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const s = Math.hypot(q.x, q.y, q.z); return s < 1e-6 ? out.set(0, 0, 0) : out.set(q.x, q.y, q.z).multiplyScalar(2 * Math.atan2(s, q.w) / s); }
  function move(body, dt) {
    body.p.addScaledVector(body.v, dt); const w = body.w.length(); if (w > 1e-5) { dq.setFromAxisAngle(a.copy(body.w).divideScalar(w), w * dt); body.q.premultiply(dq).normalize(); }
  }
  /** A push at a point of the world. */
  function push(body, at, impulse) { body.v.addScaledVector(impulse, 1 / body.mass); a.copy(at).sub(body.p).cross(impulse); body.w.addScaledVector(a, 2.2 / (body.mass * (body.reach * body.s) ** 2)); }

  /** Knocks between two bodies: the deepest pair of spheres decides. */
  function knock(A, B, bounce) {
    if (a.copy(B.p).sub(A.p).length() > A.reach * A.s + B.reach * B.s) return 0;
    let deep = 0; for (const s of A.list) { world(A, s, a); const r = s[3] * A.s; for (const t of B.list) { world(B, t, b); const d = r + t[3] * B.s - n.copy(b).sub(a).length(); if (d > deep) { deep = d; hitA.copy(a); hitB.copy(b); } } }
    if (deep <= 0) return 0;
    n.copy(hitB).sub(hitA).normalize(); hitA.add(hitB).multiplyScalar(.5); const ma = A.held ? 1e-3 : 1 / A.mass, mb = B.held ? 1e-3 : 1 / B.mass, sum = ma + mb;
    A.p.addScaledVector(n, -deep * .6 * ma / sum); B.p.addScaledVector(n, deep * .6 * mb / sum);
    ra.copy(hitA).sub(A.p); rb.copy(hitA).sub(B.p); va.copy(A.w).cross(ra).add(A.v); vb.copy(B.w).cross(rb).add(B.v); const speed = va.sub(vb).dot(n); if (speed <= 0) return 0;
    const ia = 2.2 / (A.mass * (A.reach * A.s) ** 2), ib = 2.2 / (B.mass * (B.reach * B.s) ** 2), j = (1 + bounce) * speed / (sum + ia * va.copy(ra).cross(n).lengthSq() + ib * vb.copy(rb).cross(n).lengthSq());
    if (!A.held) { A.v.addScaledVector(n, -j * ma); A.w.addScaledVector(ra.cross(n), -j * ia); } if (!B.held) { B.v.addScaledVector(n, j * mb); B.w.addScaledVector(rb.cross(n), j * ib); }
    return speed;
  }
  /** The floor is hard too: how high the lowest corner lies. */
  function low(body, out) { let deep = 1e9; const { corners: c, s: size } = body; for (let i = 0; i < c.length; i += 3) { const y = a.set(c[i], c[i + 1], c[i + 2]).applyQuaternion(body.q).y; if (y < deep) { deep = y; out.copy(a); } } out.multiplyScalar(size); return body.p.y + deep * size; }
  function land(body, bounce) {
    if (body.p.y > body.reach * body.s) return 0; const y = low(body, ra) - .025; if (y >= 0) return 0;
    body.p.y -= y; va.copy(body.w).cross(ra).add(body.v); if (va.y >= 0) return 0; const speed = -va.y;
    const i = 2.2 / (body.mass * (body.reach * body.s) ** 2), j = (1 + bounce) * speed / (1 / body.mass + i * (ra.x * ra.x + ra.z * ra.z)); body.v.y += j / body.mass; body.w.addScaledVector(a.set(-ra.z * j, 0, ra.x * j), i); body.v.x *= .96; body.v.z *= .96; return speed;
  }
  /** How far two bodies are from each other, by their spheres; `stop`: further away does not matter. */
  function gap(A, B, stop) {
    let best = stop; if (a.copy(B.p).sub(A.p).length() - A.reach * A.s - B.reach * B.s > stop) return best;
    for (const s of A.list) { world(A, s, a); const r = s[3] * A.s; for (const t of B.list) best = Math.min(best, world(B, t, b).sub(a).length() - r - t[3] * B.s); } return best;
  }
  /** Finds for every body the two closest others, for the dark line where blocks touch. */
  const note = (M, other, d) => { if (d < M.near[0]) { M.near[1] = M.near[0]; M.touch[1] = M.touch[0]; M.near[0] = d; M.touch[0] = other; } else if (d < M.near[1]) { M.near[1] = d; M.touch[1] = other; } };
  function touches() {
    for (const A of bodies) { A.touch[0] = A.touch[1] = -1; A.near[0] = A.near[1] = .4; }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) { const A = bodies[i], B = bodies[j]; if (!A.here || !B.here) continue; const d = gap(A, B, .4); if (d < .4) { note(A, j, d); note(B, i, d); } }
  }
  /** The first body a ray meets, by its spheres: { body, at } or null. */
  function meet(ray) {
    let best = null, near = 1e9; for (const body of bodies) { if (!body.here) continue; for (const s of body.list) { world(body, s, a); const r = s[3] * body.s * 1.06 + .03, t = b.copy(a).sub(ray.origin).dot(ray.direction), d2 = b.lengthSq() - t * t; if (t > 0 && d2 < r * r && t - Math.sqrt(r * r - d2) < near) { near = t - Math.sqrt(r * r - d2); best = body; } } }
    return best && { body: best, at: ray.origin.clone().addScaledVector(ray.direction, near) };
  }
  return { bodies, pull, move, push, knock, land, low, touches, meet };
}
