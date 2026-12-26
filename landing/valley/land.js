// The land: what is far (mountains, plain, water, sky, weather) and the way down that one can walk, joined into one.
import { Group } from 'three';
import { arrival, scan, shared } from './look.js';
import { createFar } from './far/far.js';
import { createNear } from './near/near.js';

export async function createLand(renderer) {
  const far = await createFar(renderer), near = await createNear(renderer, far), group = new Group(); far.meet(near);
  group.add(near.group, far.group);
  // the river runs on under the rock of the near land: there is water only where the ground lies below it
  const wet = (x, z) => !near.covers(x, z) || near.height(x, z) < 0;
  return {
    group, far, near, arrival, scan,
    height: (x, z) => (near.covers(x, z) ? near.height(x, z) : far.height(x, z)),
    normal(x, z, out) {
      if (near.covers(x, z)) return near.normal(x, z, out);
      return out.set(far.height(x - .5, z) - far.height(x + .5, z), 1, far.height(x, z - .5) - far.height(x, z + .5)).normalize();
    },
    water: (x, z) => (wet(x, z) ? far.water(x, z) : -1),
    depth: (x, z) => (!near.covers(x, z) ? far.depth(x, z) : far.water(x, z) > 0 ? Math.max(0, -near.height(x, z)) : 0),
    kind: (x, z) => (near.covers(x, z) ? near.kind(x, z) : far.water(x, z) > 0 ? 'water' : 'sand'),
    trail: near.trail, sites: near.sites, route: near.route, keep: near.keep,
    update(dt, camera, walker) {
      far.update(dt, camera, walker); near.update(dt, camera);
      const a = Math.min(1, Math.max(0, (Math.hypot(camera.position.x, camera.position.y - 134.5, camera.position.z) - 3) / 70)); shared.uAway.value = a * a * (3 - 2 * a); let lit = 0; for (const f of shared.uFires.value) lit = Math.max(lit, f.w / (1 + camera.position.distanceToSquared(f) / 90)); shared.uBright.value = 1 + (.28 - .24 * Math.min(1, lit)) * shared.uAway.value; // beside a fire the lens closes a little
    },
    resize(w, h) { far.resize(w, h); },
    /** The ground at our feet comes first, into the nearer half of the depth: what it hides of the mountains and the plain is then never drawn. */
    draw({ renderer: r, scene }, camera) {
      const gl = r.getContext(); r.autoClear = false; r.clear();
      far.draw(r, camera, () => { gl.depthRange(0, .5); r.render(near.group, camera); gl.depthRange(.5, 1); });
      near.group.visible = false; gl.depthRange(0, .5); r.render(scene, camera); near.group.visible = true; gl.depthRange(0, 1);
    },
    dispose() { far.dispose(); near.dispose(); },
  };
}
