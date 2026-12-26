// The way down: the ledge of the painting and the long spur of lava that leads from it to the shore.
//   ground.js  heights from the file      skin.js  slabs, moss, gravel on them, for shader and feet      maps.js  all of it drawn into maps around the camera
//   stones.js  boulders, cairns       mesh.js    triangles         surface.js  how it looks, with tiles.js for what is close       way.js   trail, routes, fence
import { ClampToEdgeWrapping, DataTexture, Group, LinearFilter, Mesh, Object3D, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3 } from 'three';
import { shared } from '../look.js';
import { clear, D, flood, loadHeights, loadPlanes, MH, MW, NV, NX, readPlanes, spline, V0, V1, X0, X1 } from './ground.js';
import { BOX, brook, channel, found, inTarn, skinAt, ss, TARN } from './skin.js';
import { createMaps } from './maps.js';
import { fragment, vertex } from './surface.js';
import { createTiles } from './tiles.js';
import { createMesh } from './mesh.js';
import { createStones } from './stones.js';
import { createWay } from './way.js';

// The whole way in one picture. At the beginning the eye comes to the person's side: they stand dark before the river, beyond them the way down with
// all its places and the far fire. From farther along it is seen from above. Each time for a lying window and for an upright one.
const BESIDE = { lying: { at: [-6.5, 129.8, -35.4], turn: -4, tilt: -7, fov: 52 }, upright: { at: [-5, 130.5, -35], turn: 0, tilt: -9, fov: 72 }, play: .35 };
const ABOVE = { lying: { at: [80, 215, 40], turn: 22, tilt: -19.5, fov: 50 }, upright: { at: [0, 215, 20], turn: 7, tilt: -27, fov: 70 }, play: 1 };
/** aspect: width / height; who: where the person stands. play: how much the eye may move there. */
export function overlook(aspect, who = null) {
  const beside = !who || Math.hypot(who.x + 2.75, who.z + 45) < 22, { lying, upright, play } = beside ? BESIDE : ABOVE, t = ss(.6, 1.5, aspect), b = beside ? 0 : 4 * t * (1 - t), m = (a, c) => a + (c - a) * t; // b: from above a square window needs a step back
  return { position: new Vector3(...upright.at.map((a, i) => m(a, lying.at[i]) + (i === 2 ? 25 * b : 0))), turn: m(upright.turn, lying.turn), tilt: m(upright.tilt, lying.tilt) - 3 * b, fov: m(upright.fov, lying.fov) + 8 * b, play, beside };
}

export async function createNear(renderer, far) {
  const [h, masks, light, way] = await Promise.all([loadHeights(new URL('./heights.bin', import.meta.url)), loadPlanes(new URL('./masks.bin', import.meta.url)), loadPlanes(new URL('./light.bin', import.meta.url)), fetch(new URL('./way.json', import.meta.url)).then((r) => r.json())]);
  meet(h, far); clear(h, masks, { x: 145.5, v: 157.5, r: 8 }); // a lone lump in the river, from the spur it looked like a floating stone
  const m = [0, 0, 0, 0], covers = (x, z) => x >= X0 && x <= X1 && -z >= V0 && -z <= V1;
  const height = (x, z) => { readPlanes(masks, x, -z, m); if (m[3] > .985) { found.moss = found.fill = found.pool = 0; return far.height(x, z); } return skinAt(x, -z, spline(h, x, -z), m[0] * 2 - 1.003922, m[1], m[2], m[3], x > BOX[0] && x < BOX[1] && -z > BOX[2] && -z < BOX[3] ? steep(x, -z) : 0); };
  const steep = (x, v) => 2 * Math.hypot(spline(h, x + .25, v) - spline(h, x - .25, v), spline(h, x, v + .25) - spline(h, x, v - .25)); // only the brook asks for it
  const normal = (x, z, out = new Vector3()) => out.set(height(x - .12, z) - height(x + .12, z), .24, height(x, z - .12) - height(x, z + .12)).normalize();
  const smooth = (x, z) => spline(h, x, -z), n = new Vector3(), { trail, near, sites } = way; for (const s of Object.values(sites)) s.y = covers(s.x, s.z) ? height(s.x, s.z) : far.height(s.x, s.z);
  const small = Math.min(innerWidth, innerHeight) < 600, size = small ? 768 : 1024;
  const bright = new DataTexture(light, MW, MH, RGBAFormat, UnsignedByteType); bright.minFilter = bright.magFilter = LinearFilter; bright.wrapS = bright.wrapT = ClampToEdgeWrapping; bright.needsUpdate = true;
  const tiles = createTiles(renderer, 2), stones = createStones({ smooth, height, trail, near, sites, wet: channel, drowned: (x, z, size) => brook(x, -z) < size * .7 + .35 || (inTarn(x, -z) && smooth(x, z) < TARN.level + .15), uniforms: { uTiles: { value: tiles.texture }, uLight: { value: bright } } });
  flood(h, TARN);
  const maps = createMaps(renderer, h, masks, { size, stones: (...where) => stones.near(...where) }), mesh = createMesh(h, (x, v) => { readPlanes(masks, x, v, m); return Math.max(m[1], m[2] * .12); }, (x, v, size) => { const i1 = Math.min(MW - 1, Math.ceil(x + size - X0)), j1 = Math.min(MH - 1, Math.ceil(v + size - V0)); for (let j = Math.max(0, Math.floor(v - V0)); j <= j1; j++) for (let i = Math.max(0, Math.floor(x - X0)); i <= i1; i++) if (masks[(j * MW + i) * 4 + 3] < 255) return false; return true; },
    (x, v, size) => { if (x < -163 || v < -14 || v + size > 653 || (x + size > BOX[0] - 2 && x < BOX[1] + 2 && v + size > BOX[2] - 2 && v < BOX[3] + 2)) return true; const i1 = Math.min(MW - 1, Math.ceil(x + size - X0) + 4), j1 = Math.min(MH - 1, Math.ceil(v + size - V0) + 4); for (let j = Math.max(0, Math.floor(v - V0) - 4); j <= j1; j++) for (let i = Math.max(0, Math.floor(x - X0) - 4); i <= i1; i++) if (masks[(j * MW + i) * 4 + 3] > 235) return true; return false; });
  const paths = createWay({ height: (x, z) => (covers(x, z) ? smooth(x, z) : far.height(x, z)), depth: (x, z) => (covers(x, z) ? (far.water(x, z) > 0 ? Math.max(0, -smooth(x, z)) : 0) : far.depth(x, z)), grid: h, trail, near, covers, stones: stones.list });
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), material = new ShaderMaterial({ uniforms: { ...shared, ...far.uniforms, uTiles: { value: tiles.texture }, uMask: { value: maps.mask }, uBase: { value: maps.base }, uWindow: maps.uWindow, uSolid: maps.uSolid, uLayer: maps.uLayer, uHeights: { value: maps.heights }, uColour: { value: maps.colour }, uShape: { value: maps.shape }, uLight: { value: bright }, uPoints: { value: size }, uPoints2: { value: size }, uRings: { value: 1 } }, vertexShader: vertex, fragmentShader: fragment(far) }), plainRock = new ShaderMaterial({ uniforms: material.uniforms, defines: { BARE: 1 }, vertexShader: material.vertexShader, fragmentShader: material.fragmentShader });
  const [ground, beside] = mesh.geometries.map((g, i) => { const it = new Mesh(g, i ? material : plainRock); it.frustumCulled = false; return it; }), group = new Group(), chooser = new Object3D(); group.add(chooser); chooser.add(ground, beside, stones.group);
  chooser.isLOD = chooser.autoUpdate = true; chooser.update = (camera) => { // three calls this for every picture, before it uploads geometry
    eye.setFromMatrixPosition(camera.matrixWorld); jump = jump || since > .35 || last.distanceToSquared(eye) > 64; last.copy(eye); // after a cut everything is drawn at once, else a little per picture
    const { x, y } = renderer.getDrawingBufferSize(wide), px = y / (2 * Math.tan(camera.fov * Math.PI / 360)); mesh.choose(camera, px, Math.min(patches, 110 + x * y * 4.7e-5), jump); stones.choose(camera, px, mesh.seen);
  };

  await Promise.all([tiles.ready, maps.ready]);
  const eye = new Vector3(), ahead = new Vector3(), wide = new Vector2(); const last = new Vector3(0, 1e6, 0); let jump = true, since = 0; const patches = small ? 160 : 240;
  /** The nearest ground in the picture: how far away it is, over the ground, and how far below the eye. The eye may float over an edge, so looking straight down says little. */
  const LOOKS = [0, -1, -.7, -1, .7, -1, 0, -.5, -.7, -.5, .7, -.5], ray = new Vector3(), closest = { flat: 300, up: 60 };
  function nearest(camera, blend) {
    let best = 300, flat = 300, up = 60;
    for (let k = 0; k < LOOKS.length; k += 2) {
      ray.set(LOOKS[k], LOOKS[k + 1], .5).unproject(camera).sub(eye).normalize();
      for (let t = .8; t < best; t += .25 + t * .05) { const x = eye.x + ray.x * t, z = eye.z + ray.z * t; if (eye.y + ray.y * t < (covers(x, z) ? smooth(x, z) : 0)) { best = t; flat = t * Math.hypot(ray.x, ray.z); up = Math.abs(ray.y) * t; break; } }
    }
    closest.flat += (flat - closest.flat) * blend; closest.up += (up - closest.up) * blend; return closest;
  }
  let drawnFor = -1; ground.onBeforeRender = beside.onBeforeRender = (r, scene, camera) => { // the maps that this picture needs, before the first of the two is drawn
    if (r.info.render.frame === drawnFor) return; drawnFor = r.info.render.frame;
    camera.getWorldDirection(ahead); const l = Math.hypot(ahead.x, ahead.z) || 1, high = r.getDrawingBufferSize(wide).y, half = camera.fov * Math.PI / 360, { flat, up } = nearest(camera, jump ? 1 : 1 - Math.exp(-since * 5));
    maps.follow(eye.x, -eye.z, ahead.x / l, -ahead.z / l, up, flat, 2 * Math.tan(half) * camera.aspect, 2 * Math.tan(half) / high, since, jump ? 1e9 : 4.2e5); jump = false; since = 0; drawnFor = r.info.render.frame; // (drawing the maps counts as pictures, too)
  };
  const back = () => { tiles.draw(); maps.forget(); jump = true; }; renderer.domElement.addEventListener('webglcontextrestored', back); // the graphics card forgot everything that was drawn
  return {
    group, stones: stones.list, cairns: stones.cairns, get triangles() { return mesh.triangles() + stones.triangles; }, covers, /** Nothing of ours is drawn at this place: Far's plain shows there. */ bare: (x, z) => { readPlanes(masks, x, -z, m); return m[3] > .985; }, height, normal, trail, sites, route: paths.route, keep: paths.keep, maps, mesh, material,
    kind: (x, z) => { const y = height(x, z), plain = m[3] > .985; return far.water(x, z) > 0 && y < 0 ? 'water' : plain ? 'sand' : found.pool > .5 ? 'water' : found.moss > .5 ? 'moss' : found.fill > .4 ? (y < 2.2 ? 'sand' : 'gravel') : 'rock'; },
    views: { get overlook() { return overlook(innerWidth / innerHeight); } }, overlook, // as the window is now; overlook(width / height) for any other
    update(dt) { since += dt; material.uniforms.uRings.value = calm.matches ? 0 : 1; }, /** The next picture draws all maps at once, however long it takes. */ hurry() { jump = true; }, dispose() { renderer.domElement.removeEventListener('webglcontextrestored', back); mesh.dispose(); stones.dispose(); maps.dispose(); tiles.dispose(); material.dispose(); plainRock.dispose(); bright.dispose(); },
  };
}

/** At the border the land is exactly as high as Far draws it: what is missing there runs out over the first metres inside. */
function meet(h, far) {
  const M = 24, add = (i, j, di, dj) => { const c = j * NX + i, d = far.height(X0 + i * D, -(V0 + j * D)) - h[c]; for (let k = 0; k < M; k++) { const t = 1 - k / M; h[c + k * (dj * NX + di)] += d * t * t * (3 - 2 * t); } };
  for (let i = 0; i < NX; i++) { add(i, 0, 0, 1); add(i, NV - 1, 0, -1); }
  for (let j = 0; j < NV; j++) { add(0, j, 1, 0); add(NX - 1, j, -1, 0); }
}
