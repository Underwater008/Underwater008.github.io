// What stands where on the planet, for the camera: for each direction 32 slices of height, one bit each, so that one can look through
// under a crown or a tree. Read once from the planet's own meshes (or from `planet.obstacles`, where a planet has none of the known
// kind), on an octahedral grid.
import { Vector3 } from 'three';

const { abs, floor, max, min, ceil, clz32 } = Math, FLOOR = .45, SLICE = .16; // FLOOR: what is lower one steps on or looks over

/** `without`: something in the planet's group that does not count (the figure itself). */
export function createSolid(planet, without = null, N = 256) {
  const R = planet.radius, full = new Uint32Array(N * N), roofs = new Uint32Array(N * N), below = new Uint32Array(N * N); // what is filled, what looks up, what looks down
  function cell(x, y, z) {
    const s = abs(x) + abs(y) + abs(z); let u = x / s, v = z / s; if (y < 0) { const a = (1 - abs(v)) * (u < 0 ? -1 : 1); v = (1 - abs(u)) * (v < 0 ? -1 : 1); u = a; }
    return min(N - 1, floor((v * .5 + .5) * N)) * N + min(N - 1, floor((u * .5 + .5) * N));
  }
  /** One point of a surface; into: where it is noted besides, roofs or below or nowhere. */
  function touch(x, y, z, into) { const h = Math.sqrt(x * x + y * y + z * z) - R; if (h < FLOOR) return; const k = cell(x, y, z), bit = 1 << min(31, floor(h / SLICE)); full[k] |= bit; if (into) into[k] |= bit; }
  let found = 0; const size = 2.6 * R / N; // about one cell; `wider` closes what falls between
  function triangle(ax, ay, az, bx, by, bz, cx, cy, cz) {
    const least = (R + FLOOR) * (R + FLOOR); if (ax * ax + ay * ay + az * az < least && bx * bx + by * by + bz * bz < least && cx * cx + cy * cy + cz * cz < least) return;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, f = nx * ax + ny * ay + nz * az; // + looks up
    const roof = f * f < .12 * (nx * nx + ny * ny + nz * nz) * (ax * ax + ay * ay + az * az) ? null : f > 0 ? roofs : below, wx = ux - vx, wy = uy - vy, wz = uz - vz, n = ceil(Math.sqrt(max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz)) / size) || 1; found++;
    if (n === 1) { touch(ax, ay, az, roof); touch((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3, roof); return; } // small ones share their corners with others
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) touch(ax + (ux * i + vx * j) / n, ay + (uy * i + vy * j) / n, az + (uz * i + vz * j) / n, roof);
  }
  planet.group.updateMatrixWorld(true); const v = new Vector3(), back = planet.group.matrixWorld.clone().invert(), known = new Map(); // meshes that share their vertices: worked out once
  (function read(it) {
    if (it === without || it.name === 'tiny') return; for (const child of it.children) read(child);
    const g = it.geometry, spot = g?.attributes.position ?? g?.attributes.aSpot; if (!it.isMesh || !spot) return;
    const scale = g.attributes.position ? 1 : it.material.uniforms?.uSpan?.value ?? 1, index = g.index, n = index ? index.count : spot.count, m = it.matrixWorld.clone().premultiply(back), many = it.isInstancedMesh ? it.count : 1, one = m.clone();
    const at = known.get(spot) ?? new Float32Array(spot.count * 3), links = index?.array, first = g.drawRange.start, last = min(n, first + g.drawRange.count);
    for (let q = 0; q < many; q++) {
      if (it.isInstancedMesh) { it.getMatrixAt(q, one); one.premultiply(m); }
      const e = one.elements, raw = !spot.normalized && !spot.isInterleavedBufferAttribute, from = spot.array, step = spot.itemSize;
      if (!known.has(spot)) for (let i = 0; i < spot.count; i++) { const x = (raw ? from[i * step] : spot.getX(i)) * scale, y = (raw ? from[i * step + 1] : spot.getY(i)) * scale, z = (raw ? from[i * step + 2] : spot.getZ(i)) * scale; at[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; at[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; at[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      if (many === 1) known.set(spot, at); for (let k = first; k < last; k += 3) { const a = (links ? links[k] : k) * 3, b = (links ? links[k + 1] : k + 1) * 3, c = (links ? links[k + 2] : k + 2) * 3; triangle(at[a], at[a + 1], at[a + 2], at[b], at[b + 1], at[b + 2], at[c], at[c + 1], at[c + 2]); }
    }
  })(planet.group);
  if (!found) for (let k = 0; k < N * N; k++) { // nothing known: the cylinders
    let x = ((k % N) + .5) / N * 2 - 1, z = (floor(k / N) + .5) / N * 2 - 1; const y = 1 - abs(x) - abs(z); if (y < 0) { const a = (1 - abs(z)) * (x < 0 ? -1 : 1); z = (1 - abs(x)) * (z < 0 ? -1 : 1); x = a; } v.set(x, y, z).normalize();
    for (const o of planet.obstacles ?? []) if (v.angleTo(o.dir) * R < o.radius) { full[k] |= roofs[k] |= 1 << min(31, floor((o.height + (o.base ?? 0)) / SLICE)); }
  }
  // between a roof and what looks down below it, or the ground, it is solid
  for (let k = 0; k < N * N; k++) if (roofs[k]) { let inside = false, m = full[k]; for (let b = 31 - clz32(m); b >= 0; b--) { const bit = 1 << b; if (roofs[k] & bit) inside = true; if (below[k] & bit) { m |= bit; inside = false; } else if (inside) m |= bit; } full[k] = m; }

  /** Everything a cell wider on all sides. */
  function wider(from) {
    const to = from.slice(), at = (i, j) => { if (i < 0 || i >= N) { i = i < 0 ? 0 : N - 1; j = N - 1 - j; } if (j < 0 || j >= N) { j = j < 0 ? 0 : N - 1; i = N - 1 - i; } return min(N - 1, max(0, j)) * N + min(N - 1, max(0, i)); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const m = from[j * N + i]; if (m) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) to[i > 0 && i < N - 1 && j > 0 && j < N - 1 ? (j + b) * N + i + a : at(i + a, j + b)] |= m; }
    return to;
  }
  /** The slices from h - m to h + m. */
  const slices = (h, m) => { const a = floor((h - m) / SLICE), b = floor((h + m) / SLICE); return b < 0 || a > 31 ? 0 : (b >= 31 ? -1 : (1 << b + 1) - 1) & (a <= 0 ? -1 : -1 << a); };
  const thin = wider(full), thick = wider(thin), n = new Vector3();
  const solid = {
    /** Is this point (planet space) in something, or closer than about .15 (near: .35) to it? */
    hits(p, near = false) { return ((near ? thick : thin)[cell(p.x, p.y, p.z)] & slices(p.length() - R, near ? .28 : .1)) !== 0; },
    /** How far one can see from a (somebody, who may stand close to a wall) to b (a camera, which may not): 1 is all the way. */
    sees(a, b, step = .13) {
      const far = a.distanceTo(b); if (!(far < 60)) return 0; const count = ceil(far / step), close = .6 / far;
      for (let i = 1; i < count; i++) { const t = i / count; n.lerpVectors(a, b, t); if (t > close) { if (solid.hits(n)) return t; } else if (full[cell(n.x, n.y, n.z)] & slices(n.length() - R, 0)) return t; }
      return solid.hits(b, true) ? 1 - .5 / count : 1;
    },
    top: (d) => (32 - clz32(full[cell(d.x, d.y, d.z)])) * SLICE, found,
  };
  return solid;
}
