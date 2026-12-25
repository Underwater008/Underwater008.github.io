// node home/lab/test-play.mjs: does the gate stand, fall and come back?
import { PerspectiveCamera, Vector3 } from 'three';
import { createPlay } from '../world/play.js';
import { aim, createLayout, createStage, resolve } from '../story.js';

let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };

for (const aspect of [1.6, 0.46]) {
  const L = createLayout(aspect), stage = createStage(), camera = new PerspectiveCamera(32, aspect, 0.1, 100);
  stage.layout = L;
  let crashes = 0, knocks = 0, hats = 0;
  const play = createPlay({ camera, toWoulder: () => Infinity, onKnock: () => knocks++, onCrash: () => crashes++, onBump: () => {}, onHat: () => hats++ });
  const step = (seconds, each) => { for (let t = 0; t < seconds; t += 1 / 60) { resolve(stage, L, 10, 5); aim(camera, stage.cam); camera.updateMatrixWorld(); each?.(t); play.update(stage, 1 / 60); } };
  const place = () => stage.blocks.map((b) => b.pos.clone());
  const screen = (i, dy = 0) => { const v = stage.blocks[i].pos.clone().add(new Vector3(0, dy, 0)).project(camera); return [v.x, v.y]; };
  step(0.1);
  const home = place();
  console.log(`\n${L.name}`);

  // Pick up the lintel gently, hold it, put it back: the pillars must survive.
  check('finds the lintel under the pointer', play.under(stage, ...screen(6))?.index === 6);
  check('grabs it', play.grab(stage, ...screen(6)));
  step(1);
  check('holding still keeps the gate up', place().every((p, i) => p.distanceTo(home[i]) < 0.09), `max ${Math.max(...place().map((p, i) => p.distanceTo(home[i]))).toFixed(3)}`);
  const from = screen(6);
  step(1.2, (t) => play.drag(from[0], from[1] + 0.25 * Math.min(1, t)));
  check('lifts with the pointer', stage.blocks[6].pos.y > home[6].y + 0.3, stage.blocks[6].pos.y.toFixed(2));
  check('hangs level', Math.abs(new Vector3(0, 1, 0).applyQuaternion(stage.blocks[6].quat).y) > 0.97);
  check('pillars still stand', [0, 1, 2, 3, 4, 5].every((i) => stage.blocks[i].pos.distanceTo(home[i]) < 0.12));
  step(1.2, (t) => play.drag(from[0], from[1] + 0.25 * (1 - Math.min(1, t))));
  play.release();
  step(1.5);
  check('can be put back', stage.blocks[6].pos.y > 2.7, stage.blocks[6].pos.y.toFixed(2));
  check('no crash yet', crashes === 0);

  // Tap the bottom left block hard, several times.
  for (let n = 0; n < 5; n++) { play.flick(stage, ...screen(3)); step(0.6); }
  step(2.5);
  check('the gate falls when pushed', crashes === 1, `crashes ${crashes}, lintel at y=${stage.blocks[6].pos.y.toFixed(2)}, knocks ${knocks}`);
  const P = place();
  check('nothing escapes', P.every((p) => p.y > -2.2 && Math.abs(p.x) < 7.5 && p.z < 7 && p.z > -5.2), P.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`).join('  '));

  step(3);
  const Q = place();
  step(25);
  check('what lies still stays where it is', place().every((p, n) => p.distanceTo(Q[n]) < 0.02), `max ${Math.max(...place().map((p, n) => p.distanceTo(Q[n]))).toFixed(3)} m in 25 s`);

  // Throw one as hard as a wild mouse can.
  const i = P.map((p, n) => [p.distanceTo(camera.position), n]).sort((a, b) => a[0] - b[0])[0][1];
  play.grab(stage, ...screen(i));
  step(0.35, (t) => play.drag(Math.sin(t * 40) * 0.9, Math.cos(t * 31) * 0.9));
  play.release();
  step(3);
  check('nothing escapes a wild throw', place().every((p) => p.y > -2.4 && Math.abs(p.x) < 8 && p.z < 7.5 && p.z > -5.5 && Number.isFinite(p.x)));

  play.goHome(stage);
  step(2);
  check('blocks fly home', place().every((p, n) => p.distanceTo(home[n]) < 1e-6) && !play.active);
  // Carry the lintel to Woulder and let go.
  const [x0, y0] = screen(6), head = new Vector3(L.woulder.x, 1.4, L.woulder.z).project(camera);
  play.grab(stage, x0, y0);
  step(1.6, (t) => { const k = Math.min(1, t / 1.2); play.drag(x0 + (head.x - x0) * k, y0 + 0.14 * Math.sin(k * Math.PI) + (head.y - y0) * k); });
  play.release();
  step(2);
  check('a block on that head is a hat', hats === 1 && stage.blocks[6].pos.y > 1.9 && stage.blocks.every((b, i) => b.worn === Number(i === 6)), `at ${stage.blocks[6].pos.toArray().map((n) => n.toFixed(2)).join(', ')}`);
  play.goHome(stage);
  step(2);
  check('until it flies home', stage.blocks.every((b) => b.worn === 0));

  // How long does one frame of physics take?
  play.flick(stage, ...screen(2));
  const t0 = performance.now(); step(2); const ms = (performance.now() - t0) / 120;
  check('physics is cheap', ms < 4, `${ms.toFixed(2)} ms per frame`);
}
process.exit(failed ? 1 : 0);
