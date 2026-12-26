// The little planet: createPlanet(renderer) → see ../README.md, and README.md for what comes on top.
import { BufferAttribute, BufferGeometry, Group, IcosahedronGeometry, Matrix3, Matrix4, Mesh, Quaternion, Ray, Sphere, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { beyond, createLight } from './light.js';
import { loadGroundLight, loadPlanet } from './load.js';
import { createMotion } from './motion.js';
import { front, mapView, view } from './views.js';
import { createWalk } from './walk.js';

const shape = (attributes, index) => { const g = new BufferGeometry(); for (const name in attributes) g.setAttribute(name, attributes[name]); return g.setIndex(index); };
/** The town in quarters, each a stretch of one index over the same vertices, so that only what a camera can see is drawn. */
function quarters({ head, spot }, attributes, index) {
  const span = head.span / 32767, { bones } = head;
  const RINGS = [[17, 1], [36, 6], [58, 9], [90, 7], [181, 3]]; // degrees from the pole, and into how many parts the ring is cut
  const of = bones.map((bone) => { const [x, y, z] = (bone.of === undefined ? bone : bones[bone.of]).up, far = Math.acos(y) * 180 / Math.PI, ring = RINGS.findIndex(([until]) => far < until); return ring * 10 + Math.floor((Math.atan2(x, z) / Math.PI / 2 + 1) % 1 * RINGS[ring][1]); });
  const lists = new Map(); for (let k = 0; k < index.length; k += 3) { const q = of[spot[index[k] * 4 + 3]]; let list = lists.get(q); if (!list) lists.set(q, list = []); list.push(k); }
  const sorted = new index.constructor(index.length), links = new BufferAttribute(sorted, 1), out = []; let to = 0;
  for (const list of lists.values()) {
    const start = to, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9]; for (const k of list) for (let c = 0; c < 3; c++) { const v = sorted[to++] = index[k + c]; for (let i = 0; i < 3; i++) { const x = spot[v * 4 + i] * span; if (x < low[i]) low[i] = x; if (x > high[i]) high[i] = x; } }
    const middle = new Vector3((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2); let r = 0; for (let j = start; j < to; j++) { const v = sorted[j] * 4; r = Math.max(r, Math.hypot(spot[v] * span - middle.x, spot[v + 1] * span - middle.y, spot[v + 2] * span - middle.z)); }
    const g = shape(attributes, links); g.setDrawRange(start, to - start); g.boundingSphere = new Sphere(middle, r + .5) /* they hop */; out.push(g);
  }
  return out;
}

export async function createPlanet(renderer) {
  const [data, map] = await Promise.all([loadPlanet(), loadGroundLight()]), { head } = data, R = head.R, group = new Group(), vector = (a) => new Vector3(...a);
  const light = createLight(renderer, data, map), attributes = { aSpot: new BufferAttribute(data.spot, 4), aLean: new BufferAttribute(data.lean, 4, true), aLight: new BufferAttribute(data.light, 4, true) }, blocks = quarters(data, attributes, data.index), casts = quarters(data, attributes, data.shade);
  const ball = mergeVertices(new IcosahedronGeometry(R * 1.0004, 17).deleteAttribute('uv').deleteAttribute('normal')) /* its corners a little outside, so that its faces lie on the ball */, solids = blocks.map((it) => new Mesh(it, light.blocks)), ground = new Mesh(ball, light.ground), tiny = new Mesh(shape(attributes, new BufferAttribute(data.tiny, 1)), light.blocks); // the town once more, coarse, for the map
  for (const it of solids) it.name = 'blocks'; ground.frustumCulled = false; ground.renderOrder = 500; ground.name = 'ground'; tiny.name = 'tiny'; tiny.frustumCulled = tiny.visible = false; group.add(...solids, tiny, ground); light.casts(casts); // first the blocks: they hide much of the ground

  const places = {}; for (const [id, p] of Object.entries(head.places)) {
    const it = places[id] = { ...p, dir: vector(p.dir), stand: vector(p.stand).normalize(), right: vector(p.right), front: vector(p.front) };
    if (p.letter) it.matrix = new Matrix4().makeBasis(it.right, it.dir, it.front).scale(new Vector3().setScalar(p.letter.scale)).setPosition(it.dir.clone().multiplyScalar(R + p.letter.y).addScaledVector(it.front, p.letter.z ?? 0));
  }
  const motion = createMotion(head, light.bones, light.boneMap), stones = head.bones.filter((b) => b.id === 'stone').map((b) => vector(b.up)), walk = createWalk(data, R, stones), ids = Object.keys(places).filter((id) => places[id].size > 0);

  // Boxes around the pieces that belong to a place, in the piece's own axes, for whoever points at something. The curl of steam gets a stack of them.
  const span = head.span / 32767, boxes = [], boxesOf = head.bones.map((bone, k) => { const id = (bone.of === undefined ? bone : head.bones[bone.of]).place; if (!id) return null; const list = Array.from({ length: bone.name === 'curl' ? 6 : 1 }, () => ({ id, k, axes: [vector(bone.right), vector(bone.up), vector(bone.front)], low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] })); boxes.push(...list); return list; });
  for (let k = 0; k < data.spot.length; k += 4) {
    const list = boxesOf[data.spot[k + 3]]; if (!list) continue; const at = list[0].axes.map((e) => (e.x * data.spot[k] + e.y * data.spot[k + 1] + e.z * data.spot[k + 2]) * span);
    const o = list[Math.min(list.length - 1, Math.max(0, Math.floor((at[1] - R - .7) / .5)))]; at.forEach((v, i) => { o.low[i] = Math.min(o.low[i], v); o.high[i] = Math.max(o.high[i], v); });
  }
  const ray = new Ray(), back = new Matrix4(), turn = new Matrix3(), hit = new Vector3(), from = new Vector3(), to = new Vector3();
  /** How far away the ray enters the box where the piece is now; Infinity: it does not, or it starts inside. */
  function enters(o, room) {
    const m = light.bones, k = o.k * 16; back.set(m[k], m[k + 1], m[k + 2], m[k + 3], m[k + 4], m[k + 5], m[k + 6], m[k + 7], m[k + 8], m[k + 9], m[k + 10], m[k + 11], 0, 0, 0, 1); if (Math.abs(back.determinant()) < 1e-3 || m[k + 13] <= .001) return Infinity; // not there yet
    from.copy(ray.origin).applyMatrix4(back.invert()); to.copy(ray.direction).applyMatrix3(turn.setFromMatrix4(back)); let near = 0, end = Infinity;
    for (let i = 0; i < 3; i++) { const e = o.axes[i], at = from.dot(e), way = to.dot(e); if (Math.abs(way) < 1e-9) { if (at < o.low[i] - room || at > o.high[i] + room) return Infinity; continue; } const s = (o.low[i] - room - at) / way, t = (o.high[i] + room - at) / way; near = Math.max(near, Math.min(s, t)); end = Math.min(end, Math.max(s, t)); }
    return near > 0 && near < end ? near : Infinity;
  }
  function pick(worldRay) {
    ray.copy(worldRay).applyMatrix4(back.copy(group.matrixWorld).invert()); ray.direction.normalize();
    const along = -ray.origin.dot(ray.direction), miss = ray.origin.lengthSq() - along * along, far = miss < R * R && along > 0 ? along - Math.sqrt(Math.max(0, R * R - miss)) : Infinity; let id = null, best = far;
    for (const o of boxes) { const t = enters(o, .06); if (t < best) { best = t; id = o.id; } }
    if (id === null && far === Infinity) return null; if (far < Infinity) hit.copy(ray.origin).addScaledVector(ray.direction, far).normalize(); else hit.copy(places[id].dir);
    if (id === null) { let close = Infinity; for (const k of ids) { const p = places[k], d = p.letter ? Infinity : Math.acos(Math.min(1, hit.dot(p.dir))) * R; if (d < p.size * .82 && d < close) { close = d; id = k; } } } // the ground that belongs to a place
    return { id, dir: hit.clone() };
  }
  const planet = {
    group, radius: R, places, window: light.window, view, mapView, pick, ground: walk.ground, keep: walk.keep, route: walk.route, visit: walk.visit, room: walk.room, shade: light.shade,
    obstacles: head.obstacles.map((o) => ({ ...o, dir: vector(o.dir) })),
    grow: motion.grow, light: motion.light, letters: motion.letters, update: motion.update,
    /** The turn of the group that brings a place to the front (null: the first view): around the pole, and a little up or down. */
    facing(id, out = new Quaternion()) { return front(id === 'xiao' ? id : (id && places[id]) || null, out); },
    /** Before every picture. plain: coarse and without the shadow picture, for a view in which everything is tiny. */
    prepare(camera, plain) {
      group.updateWorldMatrix(true, false); light.prepare(camera, group, plain); tiny.visible = !!plain; if (plain) { for (const it of solids) it.visible = false; return; }
      from.setFromMatrixPosition(group.matrixWorld); to.setFromMatrixPosition(camera.matrixWorld).sub(from); const edge = Math.acos(Math.min(1, R / to.length())); to.normalize();
      for (const it of solids) { const { boundingSphere: round } = it.geometry; it.visible = !beyond(round, group.matrixWorld, from, to, edge); it.renderOrder = hit.copy(round.center).applyMatrix4(group.matrixWorld).distanceTo(camera.getWorldPosition(from)) - round.radius; from.setFromMatrixPosition(group.matrixWorld); } // nothing behind the horizon (three.js leaves out what is beside the picture), and the near things first: they hide the others
    },
    dispose() { for (const it of [...blocks, ...casts, tiny.geometry]) it.dispose(); ball.dispose(); light.dispose(); },
  };
  planet.update(0); return planet;
}
