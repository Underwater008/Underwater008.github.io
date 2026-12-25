// Workbench: look at any module on its own, or the whole scene at any point in the
// story, without scrolling. Dev only; it is not part of the production build.
//
//   npx vite --port 5199   then open  http://localhost:5199/home/lab/?m=blocks/junk
//
// m       comma-separated modules from ../world (without p, blocks/<id> stand beside the fire)
//         blockout adds grey stand-ins for whatever is not in the view yet
// with    backdrop modules, default sky,sea,shore ("none" for an empty scene)
// p       story position in beats; uses the real camera and choreography
// orbit   azimuth,elevation,distance,targetX,targetY,targetZ — free camera instead
//         (target is measured from the block when a block is shown on its own)
// dawn    0..1 override      t   clock seconds      fire  0 turns the fire light off
// turn    degrees, spins a lone block      focus  0..1 passed to a lone block (default 1)
// set     JSON merged into the stage, e.g. {"woulder":{"raise":1}}
// post    use ../world/<name>.js for the final image instead of post.js
// tall    1 forces the portrait staging              live  1 keeps animating

import { createLayout, createStage, resolve } from '../story.js';
import { createWorld } from '../world/world.js';

const q = new URLSearchParams(location.search);
const files = { ...import.meta.glob(['../world/**/*.js', '!../world/{env,look,world}.js']), '../world/blockout.js': () => import('./blockout.js') };
const err = document.getElementById('err');
addEventListener('error', (e) => (err.textContent += `${e.message}\n`));
addEventListener('unhandledrejection', (e) => (err.textContent += `${e.reason?.stack || e.reason}\n`));

const names = [...(q.get('with') ?? 'sky,sea,shore').split(','), ...(q.get('m') ?? '').split(',')].filter((n) => n && n !== 'none');
const modules = {};
for (const name of new Set(names)) {
  const file = files[`../world/${name}.js`];
  if (!file) { err.textContent += `no module "${name}"\n`; continue; }
  modules[name] = (await file()).create;
}

const canvas = document.getElementById('c');
const quality = { tier: 2, dpr: 2, msaa: 4, shadows: true, ...JSON.parse(q.get('quality') || '{}') };
const createPost = q.has('post') ? (await files[`../world/${q.get('post')}.js`]()).create : undefined;
const world = createWorld({ canvas, modules, quality, createPost });
world.parts.blockout?.replace(names);
const layout = createLayout(q.get('tall') ? Math.min(0.99, innerWidth / innerHeight) : Math.max(1.1, innerWidth / innerHeight));
world.env.setSunHeading(layout.sunHeading);
world.layout = layout;
const stage = createStage();
stage.layout = layout;

const merge = (a, b) => { for (const k in b) (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge((a[k] ??= {}), b[k]) : (a[k] = b[k])); return a; };
const orbit = q.get('orbit')?.split(',').map(Number);
const set = JSON.parse(q.get('set') || '{}');
const p = Number(q.get('p') ?? 3);
const alone = names.some((n) => n.startsWith('blocks/')) && !q.has('p');
world.carry = !alone;
const STAND = alone ? [2.4, 0, 0.6] : [0, 0, 0]; // lit from the left by the fire, as in Woulder's hand

function frame(t, dt) {
  resolve(stage, layout, p, t);
  stage.dt = dt;
  if (q.has('dawn')) stage.dawn = Number(q.get('dawn'));
  merge(stage, set);
  if (alone) stage.focus = Number(q.get('focus') ?? 1);
  for (const [name, part] of Object.entries(alone ? world.parts : {})) {
    if (!name.startsWith('blocks/')) continue;
    part.object.position.set(STAND[0], (part.size?.[1] ?? 0.8) / 2 + 0.002, STAND[2]);
    part.object.rotation.y = Number(q.get('turn') ?? 0) * Math.PI / 180;
  }
  world.env.stoke = stage.presence;
  world.render(stage);
}

const free = orbit && (() => {
  const [az, el, dist, x = 0, y = 0.6, z = 0] = orbit;
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  const aimed = world.render;
  world.render = (s, sway) => {
    const X = x + STAND[0], Z = z + STAND[2];
    s.cam.pos.set(X + Math.sin(a) * Math.cos(e) * dist, y + Math.sin(e) * dist, Z + Math.cos(a) * Math.cos(e) * dist);
    s.cam.heading = -a; s.cam.tilt = -e; s.cam.fov = Number(q.get('fov') || 32);
    aimed.call(world, s, sway);
  };
});
free?.();

function size() { world.resize(innerWidth, innerHeight); }
size();
addEventListener('resize', size);
if (q.get('fire') === '0') { world.env.lights.fire.visible = false; world.env.uniforms.uFire = { value: 0 }; }

// Warm up a few frames so textures and simulated modules settle, then hold still.
const t0 = Number(q.get('t') ?? 4);
let n = 0;
const warm = Number(q.get('warm') ?? 3);
function tick(now) {
  const live = q.get('live');
  frame(live ? now / 1000 : t0 + n * 0.016, 0.016);
  n++;
  if (live || n < warm) requestAnimationFrame(tick);
  else if (document.querySelector('img:not([complete])')) requestAnimationFrame(tick);
  else setTimeout(() => { frame(t0 + n * 0.016, 0.016); window.__ready = true; window.__info = { ...world.renderer.info.render, textures: world.renderer.info.memory.textures, geometries: world.renderer.info.memory.geometries }; }, Number(q.get('settle') ?? 250));
}
requestAnimationFrame(tick);
window.__world = world;
window.__frame = frame;
