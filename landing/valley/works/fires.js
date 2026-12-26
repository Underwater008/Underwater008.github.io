// The seven hearths and the fire far away: what is laid, what burns, how strong, and the light it throws (shared.uFires).
import { Group, Vector2 } from 'three';
import { shared } from '../look.js';
import { createFlames } from './flame.js';
import { createHearth } from './hearth.js';
import { createSmoke } from './smoke.js';
import { createSparks } from './sparks.js';

const DEG = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const FAR = .0094, NEAR = .0052; // no fire looks smaller than this (tangent of the angle): the far one as in the painting, the others about half

/** ids: from near to far, the last one is the fire of the painting. */
export function createFires(land, ids, { renderer }) {
  const group = new Group(), N = ids.length, flames = createFlames(N), smoke = createSmoke(N), sparks = createSparks(), slots = [createHearth(land), createHearth(land)], size = new Vector2();
  const all = ids.map((id, i) => { const s = land.sites[id], last = i === N - 1; return { id, i, last, x: s.x, y: s.y, z: s.z, turn: (s.turn ?? 0) * DEG, laid: last, lit: last, since: last ? 1e3 : 0, wood: last ? 1e3 : 0, power: last ? .62 : 0, far: 1e9, flick: 1 }; }), by = Object.fromEntries(all.map((f) => [f.id, f]));
  group.add(...slots.map((s) => s.group), smoke.mesh, ...flames.meshes, sparks.mesh);
  let ground = 0;

  const fires = {
    group,
    burns: (id) => !!by[id]?.lit,
    /** The branches fall into their places one after the other; at once: they have been there for long; unseen: the person has laid others over the ring, these come up in the middle of the flames. */
    lay(id, atOnce, unseen = false) { const f = by[id]; if (!f.laid) { f.laid = true; f.unseen = unseen; f.wood = atOnce ? 1e3 : 0; } },
    /** It catches. */
    light(id, atOnce) { const f = by[id]; if (f.lit) return; f.lit = true; f.since = atOnce ? 1e3 : 0; if (!atOnce) smoke.start(f.i); },
    update(dt, camera, walker, listening = .62) {
      const eye = camera.position, t = shared.uTime.value, wind = shared.uWind.value; ground -= dt;
      for (const f of all) {
        f.far = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z); if (f.laid) f.wood += dt; if (f.lit) f.since += dt;
        // first a little flame low between the branches, then it takes hold
        const to = !f.lit ? 0 : f.last ? listening * 1.5 : .22 * ease(.1, .9, f.since) + .84 * ease(1.1, 4.4, f.since) + .10 * Math.sin(t * .23 + f.i * 2); f.power += (to - f.power) * (1 - Math.exp(-dt * 6));
        const k = f.i * 1.7, puff = Math.sin(t * 13.7 + k + 2.1 * Math.sin(t * 3.3 + k)) * .045 + Math.sin(t * 8.3 + 1.9 * k) * .05 + Math.sin(t * 2.9 + k) * .06; f.flick += (1 + puff + .10 * Math.max(0, Math.sin(t * 1.1 + k * 3)) ** 6 - f.flick) * Math.min(1, dt * 24);
        const grown = Math.hypot(1, f.far * (f.last ? FAR : NEAR) / .95), one = f.last ? Math.max(1, Math.min(grown, 12.6)) : Math.min(grown, 4.5), lx = wind.x * wind.z, lz = wind.y * wind.z;
        flames.set(f.i, f.x, f.y + .06 * one, f.z, one, f.power, f.i * .137 + .1, 1 - ease(14, 45, f.far / one), f.flick, lx * .42, lz * .42);
        if (f.lit) { const catching = f.last ? 0 : 1 - ease(2, 6, f.since); const high = f.last ? 1 + .85 * ease(150, 900, f.far) : 1; smoke.step(f.i, f.x, f.y + (.55 + .3 * Math.min(1, f.power)) * one, f.z, one * high, clamp(f.since * .8, 0, 1) * (f.last ? 1 + .25 * ease(150, 900, f.far) : .55 + .5 * ease(20, 120, f.far)), dt, catching, high ** -1.05); }
        shared.uFires.value[f.i].set(f.x, f.y + .34 * one, f.z, Math.max(0, f.power * f.flick) * (f.last ? 1 : 1));
      }
      flames.done(); smoke.done();
      // two hearths are enough: the nearest ones, seen from the eye
      if (ground <= 0) {
        ground = .3; const near = all.filter((f) => f.far < 130).sort((a, b) => a.far - b.far).slice(0, 2);
        for (const s of slots) if (s.id && !near.some((f) => f.id === s.id)) { s.id = null; s.group.visible = false; }
        for (const f of near) if (!slots.some((s) => s.id === f.id)) { const s = slots.find((it) => !it.id); if (s) s.place(f.id, f, f.turn); }
      }
      for (const s of slots) if (s.id) { const f = by[s.id], u = s.uniforms; u.uShow.value = ease(125, 105, f.far); u.uPower.value = f.power * f.flick; u.uBurnt.value = ease(1, 40, f.since) * .62 + ease(40, 400, f.since) * .38; u.uHeat.value = f.lit ? ease(.8, 7, f.since) : 0;
        u.uFrom.value = f.unseen ? -.16 : .34; for (let i = 0; i < 6; i++) { const q = f.unseen ? ease(2.2 + i * .35, 5.5 + i * .35, f.since) : clamp((f.wood - i * .11) / .26, 0, 1); s.laid[i] = f.laid ? (q < 1 && !f.unseen ? q * q : q) : 0; } }
      const n = all.reduce((a, f) => (f.lit && f.far < (a?.far ?? 40) ? f : a), null); renderer.getSize(size); sparks.step(dt, n?.x ?? 0, n?.y ?? 0, n?.z ?? 0, n ? n.power : 0, size); sparks.mesh.visible = !!n;
    },
    sparks, all,
    dispose() { flames.dispose(); smoke.dispose(); sparks.dispose(); slots.forEach((s) => s.dispose()); },
  };
  return fires;
}
