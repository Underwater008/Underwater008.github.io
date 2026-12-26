// The ground as triangles: square patches of 16 x 16 cells, small ones near the eye, big ones far away, and small ones wherever a
// big one would miss the shape by more than a pixel or two. A patch takes on the shape of the next bigger one before it is
// exchanged for it, so nothing jumps; a skirt closes the seams between patches of different size. What hides behind a crest is left out,
// so that all triangles go where one can see them.
import { Box3, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Matrix4, Vector3, DynamicDrawUsage } from 'three';
import { D, NV, NX, V0, V1, X0, X1 } from './ground.js';

const CELLS = 16, MOST = 512;

/** Which way a cell is cut in two: such that four cells drawn together into one are cut like the bigger one. */
const cut = (i, j) => (i & j & 1 ? cut(i >> 1, j >> 1) : (i + j) & 1);
function patch() { // corners 0..1, the skirt at y = -1
  const n = CELLS + 1, p = [], index = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) p.push(i / CELLS, 0, j / CELLS);
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (cut(i, j)) index.push(a, b, c, b, d, c); else index.push(a, b, d, a, d, c); } // v runs away from us, so this is upwards in x, y, -v
  const rim = []; for (let i = 0; i < CELLS; i++) rim.push(i); for (let j = 0; j < CELLS; j++) rim.push(j * n + CELLS); for (let i = CELLS; i > 0; i--) rim.push(CELLS * n + i); for (let j = CELLS; j > 0; j--) rim.push(j * n);
  const first = p.length / 3; for (const k of rim) p.push(p[k * 3], -1, p[k * 3 + 2]);
  for (let k = 0; k < rim.length; k++) { const q = (k + 1) % rim.length; index.push(rim[k], first + k, rim[q], rim[q], first + k, first + q); }
  return { p: new Float32Array(p), index: new Uint16Array(index) };
}

/** By how much triangles of this size miss steps between slabs and cushions of moss. */
const skinned = (skin, cell) => (.004 + .11 * skin) * (cell < .5 ? cell * 2 : (cell * 2) ** .585); // always half as much again for the next size, or there would be no room to change over

/** h: heights every half metre; rough(x, v): 0..1, how much skin lies on them; empty(x, v, size): nothing of ours is there, only the plain;
    special(x, v, size): brook, shore or hills are there, which need the long material. */
export function createMesh(h, rough, empty, special) {
  const { p, index } = patch(), corners = new BufferAttribute(p, 3), triangles = new BufferAttribute(index, 1);
  // two lists of patches: bare rock and moss, which is most of what one sees, and everything special
  const geometries = [0, 1].map(() => { const g = new InstancedBufferGeometry(), place = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); place.setUsage(DynamicDrawUsage); g.setAttribute('position', corners); g.setIndex(triangles); g.setAttribute('place', place); g.instanceCount = 0; return g; });

  // the tree: squares of 256 m down to 1 m; for each its lowest and highest point, and by how much its triangles miss the ground
  const nodes = [];
  function grow(x, v, size) {
    if (x >= X1 || v >= V1) return -1;
    const cell = size / CELLS, step = Math.max(1, Math.round(cell / D)), i0 = Math.max(0, Math.round((x - X0) / D)), j0 = Math.max(0, Math.round((v - V0) / D)), i1 = Math.min(NX - 1, i0 + Math.max(1, Math.round(size / D))), j1 = Math.min(NV - 1, j0 + Math.max(1, Math.round(size / D)));
    let lo = 1e9, hi = -1e9, off = 0, skin = 0; const id = nodes.length, node = { x, v, size, lo: 0, hi: 0, off: 0, kids: null, empty: false, special: false }; nodes.push(node);
    if (size > 8) {
      const kids = [grow(x, v, size / 2), grow(x + size / 2, v, size / 2), grow(x, v + size / 2, size / 2), grow(x + size / 2, v + size / 2, size / 2)].filter((k) => k >= 0); node.kids = kids;
      for (const k of kids) { lo = Math.min(lo, nodes[k].lo); hi = Math.max(hi, nodes[k].hi); }
    } else for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const y = h[j * NX + i]; if (y < lo) lo = y; if (y > hi) hi = y; }
    if (step > 1) { let sum = 0, n = 0; const half = step >> 1; // the points in the middle between the corners
      for (let j = j0; j + step <= j1; j += step) for (let i = i0; i + step <= i1; i += step) { const a = h[j * NX + i], b = h[j * NX + i + step], c = h[(j + step) * NX + i], d = h[(j + step) * NX + i + step], e = Math.max(Math.abs(h[j * NX + i + half] - (a + b) / 2), Math.abs(h[(j + half) * NX + i] - (a + c) / 2), Math.abs(h[(j + half) * NX + i + half] - (b + c) / 2), Math.abs(h[(j + half) * NX + i + half] - (a + d) / 2)); off = Math.max(off, e); sum += e; n++; }
      off = off * .3 + (n ? sum / n : 0); }
    for (let k = 0; k < 9; k++) skin = Math.max(skin, rough(x + (k % 3) * size / 2, v + (k / 3 | 0) * size / 2));
    node.off = Math.max(off, skinned(skin, cell)); if (node.kids) for (const k of node.kids) node.off = Math.max(node.off, nodes[k].off * 1.5); // steps between slabs, cushions; and always clearly worse than the next smaller ones
    node.lo = lo - .6; node.hi = hi + .7; node.skin = skin; node.empty = node.kids ? node.kids.every((k) => nodes[k].empty) : empty(x, v, size); node.special = node.kids ? node.kids.some((k) => nodes[k].special) : special(x, v, size); return id;
  }
  const roots = []; for (let v = V0; v < V1; v += 256) for (let x = X0; x < X1; x += 256) { const k = grow(x, v, 256); if (k >= 0) roots.push(k); }

  let miss = 2.5;
  const frustum = new Frustum(), all = new Matrix4(), box = new Box3(), eye = new Vector3(), found = [];
  /** Chooses the patches for this camera; px: how many pixels one metre is at a distance of one metre; most: how many patches there should be. How many pixels the shape may be off follows from that. */
  function choose(camera, px, most, now = false) { // now: find it at once, else little by little, so that nothing jumps
    let n = pick(camera, px);
    if (now) for (let k = 0; k < 24; k++) { if (n > most * 1.08) miss *= Math.min(1.6, (n / most) ** .8); else if (n >= most * .85 || miss <= 1.2) break; else miss *= .8; n = pick(camera, px); }
    else if (n > most * 1.04) { miss *= Math.min(1.025, n / most); for (let k = 0; k < 8 && n > MOST * .92; k++) { miss *= 1.15; n = pick(camera, px); } }
    else if (n < most * .92 && miss > 1.2) miss *= .99;
  }
  /** Is the line from the eye to this point free? A sample of the ground above the line means no; margin: how far above it must be. */
  function seen(x, y, v, margin = .4) {
    const dx = x - eye.x, dy = y - eye.y, dv = v + eye.z, l = Math.hypot(dx, dv);
    for (let d = 1.5; d < l - 1; d += .7 + d * .04) { const t = d / l, i = (eye.x + dx * t - X0) / D | 0, j = (dv * t - eye.z - V0) / D | 0; if (i >= 0 && j >= 0 && i < NX && j < NV && h[j * NX + i] > eye.y + dy * t + margin) return false; }
    return true;
  }
  /** Is the whole square behind a crest? Lines to points of its top, every four metres or closer. */
  function hidden(x, v, size, top) { const n = Math.max(2, size / 8); for (let b = n; b >= 0; b--) for (let a = 0; a <= n; a++) if (seen(Math.min(X1, x + size * a / n), top, Math.min(V1, v + size * b / n))) return false; return true; }
  const bed = (x, v) => { const a = Math.min(NX - 1.01, Math.max(0, (x - X0) / D)), b = Math.min(NV - 1.01, Math.max(0, (v - V0) / D)), i = a | 0, j = b | 0, s = a - i, t = b - j, k = j * NX + i; return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + NX] * (1 - s) + h[k + NX + 1] * s) * t; };
  /** 1..2: how much the square stands against something far behind it. There one sees best how it is cut. */
  function crest(x, v, size) {
    const cx = x + size / 2, cv = v + size / 2, dx = cx - eye.x, dv = cv + eye.z, y = bed(cx, cv), l = Math.hypot(dx, dv) + 1e-3, t = 1 + 1.2 * size / l, q = Math.min(1, Math.max(0, ((eye.y + (y - eye.y) * t - bed(eye.x + dx * t, dv * t - eye.z)) / size - .2) / .7)); return 1 + q * q * (3 - 2 * q);
  }
  let above = true;
  function pick(camera, px) {
    all.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(all); eye.setFromMatrixPosition(camera.matrixWorld); found.length = 0; above = eye.x < X0 || eye.x > X1 || -eye.z < V0 || -eye.z > V1 || eye.y > h[Math.round((-eye.z - V0) / D) * NX + Math.round((eye.x - X0) / D)] + .2;
    const visit = (x, v, size, lo, hi, skin, node, over, odd = 0) => { // over: how badly the next bigger patch would do, in pixels; odd: which of the two lists
      if (node) odd = node.special ? 1 : 0;
      if (node?.empty) return;
      box.min.set(x, lo - size * .05, -(v + size)); box.max.set(x + size, hi, -v); if (!frustum.intersectsBox(box)) return; if (above && node && size <= 64 && hidden(x, v, size, hi)) return;
      const d = Math.max(.6, box.distanceToPoint(eye)), cell = size / CELLS, off = node ? node.off : skinned(skin, cell), bad = Math.min(off * px / d * (size <= 32 && above ? crest(x, v, size) : 1) * (1 + 1.2 * Math.min(1, Math.max(0, (11 - d) / 5))), over / 1.5); // finer where feet are seen; always better than the bigger one
      if (bad > miss && size > 1.5) {
        if (node?.kids) { for (const k of node.kids) { const n = nodes[k]; visit(n.x, n.v, n.size, n.lo, n.hi, n.skin, n, bad); } }
        else { const s = size / 2; visit(x, v, s, lo, hi, skin, null, bad, odd); visit(x + s, v, s, lo, hi, skin, null, bad, odd); visit(x, v + s, s, lo, hi, skin, null, bad, odd); visit(x + s, v + s, s, lo, hi, skin, null, bad, odd); }
      } else if (x < X1 && v < V1) { const t = Math.min(1, Math.max(0, (over / miss - 1) / .5)); found.push([d, x, v, size, 1 - t * t * (3 - 2 * t), odd]); }
    };
    for (const k of roots) { const n = nodes[k]; visit(n.x, n.v, n.size, n.lo, n.hi, n.skin, n, 1e9); }
    found.sort((a, b) => a[0] - b[0]); const n = Math.min(MOST, found.length); for (const g of geometries) g.instanceCount = 0;
    for (let k = 0; k < n; k++) { const f = found[k], g = geometries[f[5]]; g.attributes.place.setXYZW(g.instanceCount++, f[1], f[2], f[3], f[4]); }
    for (const g of geometries) { const { place } = g.attributes; place.clearUpdateRanges(); place.addUpdateRange(0, g.instanceCount * 4); place.needsUpdate = true; } return found.length;
  }
  const count = () => geometries[0].instanceCount + geometries[1].instanceCount; return { geometries, choose, seen, get miss() { return miss; }, get count() { return count(); }, triangles: () => count() * index.length / 3, dispose() { for (const g of geometries) g.dispose(); } };
}
