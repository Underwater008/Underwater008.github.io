// Stand-in shapes for checking staging and choreography before (or without) the real
// models: grey boat, coloured cubes, a peg for Woulder, a card for the memory.

import { BoxGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { works } from '../content.js';
import { BLOCK, BOAT, KEPT, LINTEL } from '../story.js';

const COLOURS = ['#3fb7c4', '#e9e4d8', '#c9a23f', '#6a5bd0', '#d8372a', '#8fa9bd', '#efe9dc'];

export function create({ look }) {
  const object = new Group();
  const paper = look.matte({ color: '#efe9dc', emissive: '#8a8f92' });
  const boat = () => {
    const g = new Group();
    const hull = new Mesh(new BoxGeometry(BOAT.length, 0.5, BOAT.beam * 0.7), paper);
    hull.position.y = 0.28;
    const peak = new Mesh(new ConeGeometry(0.62, BOAT.height - 0.3, 4), paper);
    peak.position.y = 0.3 + (BOAT.height - 0.3) / 2;
    g.add(hull, peak);
    return g;
  };
  const free = boat();
  const blocks = COLOURS.map((color, i) => {
    const size = i === 6 ? LINTEL : [BLOCK, BLOCK, BLOCK];
    const m = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ color, roughness: 0.6, transparent: i === 6, opacity: 1 }));
    if (i === 6) { const kept = boat(); kept.scale.setScalar(KEPT.scale); kept.position.y = KEPT.y; m.add(kept); }
    m.castShadow = true;
    return m;
  });
  const golem = new Group();
  const body = new Mesh(new BoxGeometry(0.8, 1.35, 0.66), look.matte({ color: '#a9a797', wash: '#6f9a3c', washAmount: 0.4 }));
  body.position.y = 0.78;
  for (const x of [-0.17, 0.17]) { const e = new Mesh(new SphereGeometry(0.07, 12, 8), new MeshBasicMaterial({ color: '#111' })); e.position.set(x, 1.0, 0.33); golem.add(e); }
  const hand = new Mesh(new BoxGeometry(0.26, 0.4, 0.26), body.material);
  golem.add(body, hand);
  const memory = new Mesh(new PlaneGeometry(1, 9 / 16), new MeshBasicMaterial({ color: '#46606b', transparent: true }));
  object.add(free, golem, memory, ...blocks);
  const standins = { boat: free, woulder: golem, memory, ...Object.fromEntries(works.map((w, i) => [`blocks/${w.id}`, blocks[i]])) };

  return {
    object,
    /** Take away the stand-ins for modules that exist for real in this view. */
    replace(names) { for (const n of names) standins[n]?.removeFromParent(); },
    update(stage) {
      const L = stage.layout;
      free.visible = !stage.boat.cast;
      free.position.copy(stage.boat.pos); free.quaternion.copy(stage.boat.quat);
      stage.blocks.forEach((b, i) => {
        blocks[i].visible = b.visible; blocks[i].position.copy(b.pos); blocks[i].quaternion.copy(b.quat); blocks[i].scale.setScalar(b.scale);
        if (i === 6) blocks[i].material.opacity = 0.35 * b.show;
      });
      golem.position.copy(L.woulder); golem.rotation.y = L.woulderYaw;
      hand.position.set(-0.62, 0.6 + stage.woulder.raise * 1.45, 0.15);
      memory.position.copy(L.memory.pos); memory.scale.setScalar(L.memory.width);
      memory.visible = stage.memory.on > 0.01; memory.material.opacity = stage.memory.on;
    },
  };
}
