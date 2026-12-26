// The skirt of the coat: knots in rings around the legs, held at the belt, drawn back to their shape by springs that get weaker
// towards the hem, pushed by the legs, the wind and their own weight. The mesh hangs between the knots.
import { Quaternion, Vector3 } from 'three';
import { B, COLS, ROWS } from './body.js';
import { clamp, wander } from './math.js';

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const N = COLS * ROWS, HOLD = [0, 27, 20, 14.5, 11, 8.8], v = new Vector3(), w = new Vector3(), hang = new Quaternion(), yaw = new Quaternion(), UP = new Vector3(0, 1, 0); // how stiff each ring is, 1/s
const LEGS = [['thigh', 'shin', .128, .128], ['shin', 'bootBone', .128, .100]];

export class Skirt {
  constructor(body) {
    this.body = body; this.pelvis = body.bones[B.pelvis]; const j = body.joints, o = B.skirt * 3; this.rest = j.slice(o, o + N * 3);
    this.p = new Float64Array(N * 3); this.old = new Float64Array(N * 3); this.v = new Float64Array(N * 3); this.goal = new Float64Array(N * 3); this.was = new Float64Array(N * 3); this.back = new Float32Array(N * 9); this.f = new Float32Array(9);
    this.out = Array.from({ length: COLS }, (_, k) => { const a = k / COLS * 2 * Math.PI; return new Vector3(Math.cos(a), 0, Math.sin(a)); }); // where each column stands around the body
    this.lap = this.out.map((o) => smooth(-.55, .25, o.x) * smooth(.80, -.20, o.z)); // how much of it lies on the right thigh when one kneels
    this.down = new Float32Array(N); this.round = new Float32Array(N); this.time = 0; this.fresh = true;
    for (let k = 0; k < N; k++) { // the shape at rest: lengths, and the inverse of the frame in every knot
      const r = this.rest, up = k - COLS, next = this.next(k); if (up >= 0) this.down[k] = Math.hypot(r[k * 3] - r[up * 3], r[k * 3 + 1] - r[up * 3 + 1], r[k * 3 + 2] - r[up * 3 + 2]);
      this.round[k] = Math.hypot(r[k * 3] - r[next * 3], r[k * 3 + 1] - r[next * 3 + 1], r[k * 3 + 2] - r[next * 3 + 2]); this.frame(r, k); const [a, b, c, d, e, f, g, h, i] = this.f, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
      this.back.set([(e * i - f * h) / D, (c * h - b * i) / D, (b * f - c * e) / D, (f * g - d * i) / D, (a * i - c * g) / D, (c * d - a * f) / D, (d * h - e * g) / D, (b * g - a * h) / D, (a * e - b * d) / D], k * 9);
    }
  }
  next(k) { return k % COLS === COLS - 1 ? k - COLS + 1 : k + 1; }
  before(k) { return k % COLS === 0 ? k + COLS - 1 : k - 1; }
  /** Columns of this.f: along the ring, down the cloth, outwards. */
  frame(p, k) {
    const a = this.next(k) * 3, b = this.before(k) * 3, c = Math.min(k + COLS, N - COLS + k % COLS) * 3, d = Math.max(k - COLS, k % COLS) * 3, f = this.f;
    const ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2], q = c - d === 2 * COLS * 3 ? .5 : 1, wx = (p[c] - p[d]) * q, wy = (p[c + 1] - p[d + 1]) * q, wz = (p[c + 2] - p[d + 2]) * q;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    f[0] = ux; f[1] = wx; f[2] = nx; f[3] = uy; f[4] = wy; f[5] = ny; f[6] = uz; f[7] = wz; f[8] = nz;
  }

  /** wind: { x, z, strength }, legs of the pose, floor(x, z) if the hem may touch the ground */
  step(dt, wind, legs, floor, kneel = 0) {
    const { p, old, v: speed, goal, was, rest, pelvis } = this; this.time += dt;
    was.set(goal); hang.copy(pelvis.turn); { const a = Math.atan2(-(2 * (hang.x * hang.z + hang.w * hang.y)), -(1 - 2 * (hang.x * hang.x + hang.y * hang.y))); hang.slerp(yaw.setFromAxisAngle(UP, a + Math.PI), .72); } // cloth hangs down, however the hips are tilted
    for (let k = 0; k < N; k++) { const b = k % COLS; v.fromArray(rest, b * 3).sub(pelvis.rest).applyQuaternion(pelvis.turn).add(pelvis.at); if (k >= COLS) { w.fromArray(rest, k * 3); w.x -= rest[b * 3]; w.y -= rest[b * 3 + 1]; w.z -= rest[b * 3 + 2]; v.add(w.applyQuaternion(hang)); } goal[k * 3] = v.x; goal[k * 3 + 1] = v.y; goal[k * 3 + 2] = v.z; }
    if (this.fresh) { p.set(goal); was.set(goal); speed.fill(0); this.fresh = false; }
    const t = this.time, air = wind.strength * (1 + .45 * wander(t * .9, 1) + .20 * wander(t * 2.3, 2));
    for (let k = 0; k < N; k++) {
      const o = k * 3, row = (k / COLS) | 0; old[o] = p[o]; old[o + 1] = p[o + 1]; old[o + 2] = p[o + 2]; if (!row) { p[o] = goal[o]; p[o + 1] = goal[o + 1]; p[o + 2] = goal[o + 2]; continue; }
      const loose = this.lap[k % COLS] * kneel, w = HOLD[row] * (1 - .55 * loose), w2 = w * w, z = .62 * w + 3 * loose, low = row / (ROWS - 1), gx = (goal[o] - was[o]) / dt, gy = (goal[o + 1] - was[o + 1]) / dt, gz = (goal[o + 2] - was[o + 2]) / dt;
      this.frame(p, k); const nx = this.f[2], ny = this.f[5], nz = this.f[8], flap = 1 + .55 * Math.sin(t * 7.3 - k * .9 + 1.7 * Math.sin(t * 1.9)) * low, ax = wind.x * air - gx * .085, az = wind.z * air - gz * .085, on = (ax * nx + az * nz) * flap, push = 30 * low * (.35 + .65 * low);
      speed[o] += ((goal[o] - p[o]) * w2 - (speed[o] - gx) * z + push * (on * nx * .75 + ax * .25)) * dt;
      speed[o + 1] += ((goal[o + 1] - p[o + 1]) * w2 - (speed[o + 1] - gy) * z + push * (on * ny * .75 + Math.abs(on) * .16) - 3.2 - 2.5 * loose) * dt;
      speed[o + 2] += ((goal[o + 2] - p[o + 2]) * w2 - (speed[o + 2] - gz) * z + push * (on * nz * .75 + az * .25)) * dt;
      p[o] += speed[o] * dt; p[o + 1] += speed[o + 1] * dt; p[o + 2] += speed[o + 2] * dt;
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let k = COLS; k < N; k++) this.pull(k, k - COLS, this.down[k], .93, 1, k < 2 * COLS ? 1 : .7);
      for (let k = COLS; k < N; k++) this.pull(k, this.next(k), this.round[k], .60, 1.16, .5);
      if (pass % 2) for (const g of legs) for (const [a, b, r0, r1] of LEGS) this.around(g[a].at, g[b].at, r0, r1, g[a].turn, kneel);
    }
    if (floor) for (let k = N - 2 * COLS; k < N; k++) { const y = floor(p[k * 3], p[k * 3 + 2]) + .015; if (p[k * 3 + 1] < y) p[k * 3 + 1] = y; }
    for (let i = COLS * 3; i < N * 3; i++) speed[i] = clamp((p[i] - old[i]) / dt, -9, 9);
  }
  pull(a, b, length, least, most, part) { // two knots neither too close nor too far; part: how much of it the first one goes
    const { p } = this, i = a * 3, j = b * 3, x = p[i] - p[j], y = p[i + 1] - p[j + 1], z = p[i + 2] - p[j + 2], d = Math.hypot(x, y, z) || 1e-6, want = d > length * most ? length * most : d < length * least ? length * least : d; if (want === d) return;
    const m = (want - d) / d; p[i] += x * m * part; p[i + 1] += y * m * part; p[i + 2] += z * m * part; if (b >= COLS) { const n = m * (1 - part); p[j] -= x * n; p[j + 1] -= y * n; p[j + 2] -= z * n; }
  }
  /** Out of a leg. A knot stays on the side where it hangs when one stands: in front of a thigh that comes up it lies on top of it. */
  around(a, b, r0, r1, turn, kneel) {
    const { p } = this, ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, l2 = ex * ex + ey * ey + ez * ez, l = Math.sqrt(l2), rise = .3 + .7 * kneel;
    for (let c = 0; c < COLS; c++) {
      v.copy(this.out[c]).applyQuaternion(turn); if (kneel < .02) { const h = Math.hypot(v.x, v.z) || 1; v.x /= h; v.z /= h; v.y = 0; }
      const bx = (ey * v.z - ez * v.y) / l, by = (ez * v.x - ex * v.z) / l, bz = (ex * v.y - ey * v.x) / l; // across the leg
      for (let k = COLS + c; k < N; k += COLS) {
        const o = k * 3, x = p[o] - a.x, y = p[o + 1] - a.y, z = p[o + 2] - a.z, u = (x * ex + y * ey + z * ez) / l2, t = clamp(u, 0, 1), r = r0 + (r1 - r0) * t, dx = x - ex * t, dy = y - ey * t, dz = z - ez * t, side = dx * v.x + dy * v.y + dz * v.z, across = dx * bx + dy * by + dz * bz;
        if (side < 0 && u > 0 && u < 1 && side > -.34 && Math.abs(across) < r * .8) { const m = (Math.sqrt(r * r - across * across) - side) * .6; p[o] += v.x * m; p[o + 1] += v.y * m; p[o + 2] += v.z * m; continue; }
        const d = Math.hypot(dx, dy, dz); if (d < r) { const m = (r - d) / (d || 1); p[o] += dx * m; p[o + 1] += dy * m * rise; p[o + 2] += dz * m; }
      }
    }
  }

  write() {
    const { body, p, back, f, pelvis } = this;
    for (let k = 0; k < N; k++) {
      const o = k * 3; if (k < COLS) { v.set(p[o], p[o + 1], p[o + 2]); body.turned(B.skirt + k, v, pelvis.turn); continue; }
      this.frame(p, k); const m = k * 9, r = back, c = (a, b) => f[a * 3] * r[m + b] + f[a * 3 + 1] * r[m + 3 + b] + f[a * 3 + 2] * r[m + 6 + b];
      body.set(B.skirt + k, p[o], p[o + 1], p[o + 2], c(0, 0), c(0, 1), c(0, 2), c(1, 0), c(1, 1), c(1, 2), c(2, 0), c(2, 1), c(2, 2));
    }
  }
}
