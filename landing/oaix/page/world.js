// The picture: blocks, planet and figure in one space, the cameras of the four stops, and the windows in the one canvas.
// Between the stops everything is a function of the position p, so that a slow scroll can move it by hand in both directions.
import { AlwaysDepth, BufferAttribute, BufferGeometry, Matrix4, Mesh, PerspectiveCamera, Quaternion, Ray, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { HEIGHT, LANDS } from '../blocks/cast.js';
import { linear } from '../kit.js';
import { look, shared } from '../look.js';
import * as parts from '../parts.js';
import { BLOCKS, LETTERS, PLANET, WALK } from './layout.js';
import { clamp, ease, mix, out, over, part } from './motion.js';

const KEY = new Vector3(-.46, .68, .56).normalize(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), TURN = Math.PI * 2;
const DAY = { key: shared.uKeyTone.value.clone(), room: shared.uRoomTone.value.clone() }, LATE = { key: new Vector3(1.06, .97, .85), room: new Vector3(.72, .72, .755) }; // the tones of window and room: neutral at the blocks, a low sun and a deeper, cooler shade on the planet
const LETTER = ['O', 'A', 'i', 'X'], LAND = LANDS.X, DROP = .64; // when, between letters and planet, the last letter touches the ground, and when the figure lets itself fall
const FAR = 1.5; // how much bigger the figure is drawn beside a whole planet
const pose = () => ({ position: new Vector3(), target: new Vector3(), fov: 30, quaternion: new Quaternion() });

/** calm: no falling, no swinging. */
export function createWorld(renderer, calm = false) {
  renderer.autoClear = false;
  const scene = new Scene(), eye = new PerspectiveCamera(30, 1, .1, 300), chart = new PerspectiveCamera(30, 1, 1, 300), blocks = parts.createBlocks(renderer);
  const at = [pose(), pose(), pose()], chartPose = pose(), base = new Vector3(), targets = {}, a = new Vector3(), b = new Vector3(), q = new Quaternion(), ray = new Ray(), front = [];
  let planet = null, figure = null, follow = null, marker = null, W = 1, H = 1, p = 0, shown = 'loose', led = false, grown = -1, stands = 0, dip = 0, dipV = 0, sx = 0, sy = 0, less = 1, walkX = 0, walkY = 0, lit = null, near = null, corner = null, errand = null, wait = 0;
  /** How the planet lies: turned around its pole, tipped a little. wish: where a place wants it, hold: where the hand wants it. */
  const lie = { yaw: 0, pitch: 0, v: 0, pv: 0, wish: null, hold: null };

  // ---- Windows. The front one is drawn first, then sealed by depth, so that what lies behind stays out of it.
  const CORNER = 14, rim = new Float32Array((4 * CORNER + 1) * 3), index = []; for (let i = 1; i <= 4 * CORNER; i++) index.push(0, i === 4 * CORNER ? 1 : i + 1, i);
  const plain = new PerspectiveCamera(), flat = (positions, depth, colour, options) => { const mesh = new Mesh(new BufferGeometry(), new ShaderMaterial({ vertexShader: `void main() { gl_Position = vec4(position.xy, ${depth}, 1.); }`, ...colour, ...options })); mesh.geometry.setAttribute('position', new BufferAttribute(positions, 3)); mesh.frustumCulled = false; return mesh; };
  const seal = flat(rim, '-1.', { fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }, { colorWrite: false, depthFunc: AlwaysDepth, side: 2 }); seal.geometry.setIndex(index);
  /** Paper behind everything, for the pixels nobody has drawn. */
  const sheet = flat(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), '1.', { fragmentShader: 'uniform vec3 uSheet; void main() { gl_FragColor = vec4(uSheet, 1.); }' }, { uniforms: { uSheet: { value: renderer.getClearColor(shared.uPaper.value.clone()) } }, depthWrite: false });
  function close({ rect: [x, y, w, h], round }) {
    const r = Math.min(round, w / 2, h / 2); let i = 0; const set = (px, py) => { rim[i++] = px / W * 2 - 1; rim[i++] = 1 - py / H * 2; i++; }; set(x + w / 2, y + h / 2);
    for (let corner = 0; corner < 4; corner++) { const cx = corner === 0 || corner === 3 ? x + w - r : x + r, cy = corner < 2 ? y + h - r : y + r; for (let k = 0; k < CORNER; k++) { const angle = (corner + k / (CORNER - 1)) * Math.PI / 2; set(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r); } }
    seal.geometry.attributes.position.needsUpdate = true; renderer.render(seal, plain);
  }
  const into = (x, y, w, h) => { renderer.setViewport(x, H - y - h, w, h); renderer.setScissor(x, H - y - h, w, h); renderer.setScissorTest(true); }, whole = () => { renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); };
  /** The light belongs to the one who looks; on the planet (much: 1) it comes further from the side. */
  function lightFor(camera, much = 1) { camera.updateWorldMatrix(true, false); camera.getWorldQuaternion(q); shared.uKey.value.copy(KEY); if (much) shared.uKey.value.lerp(planet.window, much).normalize(); shared.uKey.value.applyQuaternion(q); shared.uKeyTone.value.lerpVectors(DAY.key, LATE.key, much); shared.uRoomTone.value.lerpVectors(DAY.room, LATE.room, much); }
  /** One picture into one window; last: nothing comes behind it. */
  function shot(camera, view, last, tiny) {
    lightFor(camera); planet.prepare(camera, tiny); into(...view.rect); renderer.render(scene, camera); if (last && !front.length) return; renderer.render(sheet, plain); front.push(view); if (last) return;
    renderer.clearDepth(); whole(); for (const it of front) close(it);
  }

  // ---- Cameras
  const lookFrom = (it) => { eye.position.copy(it.position); eye.up.copy(Y); eye.lookAt(it.target); it.quaternion.copy(eye.quaternion); };
  const lens = (camera, fov, aspect) => { if (camera.fov === fov && camera.aspect === aspect) return; camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix(); };
  function between(from, to, t) {
    eye.position.lerpVectors(from.position, to.position, t); eye.quaternion.slerpQuaternions(from.quaternion, to.quaternion, t); lens(eye, mix(from.fov, to.fov, t), W / H);
    if (sx || sy || less > 1) { const middle = (at[LETTERS].crown + at[LETTERS].foot) / 2; eye.setViewOffset(W, H, W / 2 - less * (W / 2 + sx), middle - less * (middle + sy), W * less, H * less); } else if (eye.view?.enabled) eye.clearViewOffset();
  }
  function resize(w, h) {
    W = w; H = h; blocks.view('loose', w, h, at[BLOCKS]); blocks.view('letters', w, h, at[LETTERS]); lookFrom(at[BLOCKS]); lookFrom(at[LETTERS]); if (!planet) return;
    const view = at[PLANET]; planet.view(w < h * 1.05 ? Math.min(w, h * .484) : w, h, view); lookFrom(view); // an upright window is never filled wider than a phone would be
    base.copy(at[LETTERS].position).sub(view.position); view.position.copy(at[LETTERS].position); // from letters to planet the camera only tilts down: the planet comes to it
  }

  // ---- The planet under a hand
  /** The two angles in which a place stands in front; on a wide window a little to the left, between the words and the small window. */
  function facing(id) {
    planet.facing(id, q); a.copy(Y).applyQuaternion(q); const pitch = Math.atan2(a.z, a.y); q.premultiply(new Quaternion().setFromAxisAngle(X, -pitch)); const yaw = 2 * Math.atan2(q.y, q.w) - (planet.places[id] && !planet.places[id].letter && W > H * 1.05 ? .105 : 0);
    return { yaw: yaw + Math.round((lie.yaw - yaw) / TURN) * TURN, pitch };
  }
  function turning(dt) {
    const { hold, wish } = lie;
    if (hold) { lie.v += ((hold.yaw - lie.yaw) * 900 - lie.v * 52) * dt; lie.pv += ((hold.pitch - lie.pitch) * 900 - lie.pv * 52) * dt; } // a little behind the finger: it is heavy
    else if (wish) { lie.v += ((wish.yaw - lie.yaw) * 23 - lie.v * 7.8) * dt; lie.v = clamp(lie.v, -2.8, 2.8); lie.pv += ((wish.pitch - lie.pitch) * 23 - lie.pv * 8) * dt; }
    else { lie.v *= Math.exp(-dt * (Math.abs(lie.v) < .1 ? 4 : .9)); lie.pv += (-lie.pitch * 16 - lie.pv * 7) * dt; }
    lie.yaw += lie.v * dt; lie.pitch += lie.pv * dt;
  }

  /** Whether somebody at this place is seen in the first window: not behind the horizon, not under the small one. */
  function inSight({ stand }) {
    a.copy(stand).applyQuaternion(planet.group.quaternion); if (a.dot(b.subVectors(eye.position, planet.group.position)) < planet.radius * 1.06) return false;
    a.multiplyScalar(planet.radius).add(planet.group.position).project(eye); const x = (a.x + 1) / 2 * W, y = (1 - a.y) / 2 * H, [l, t] = corner ?? [W, H]; return x > W * .04 && x < W * .96 && y < H * .93 && !(x > l - 20 && y > t - 10);
  }

  const world = {
    scene, eye, blocks, resize, lie, get planet() { return planet; }, get figure() { return figure; }, get follow() { return follow; }, get shown() { return shown; }, /** From where to where the letters reach, in pixels. */ get reach() { return at[LETTERS]; },
    /** The shaders of the blocks, made beside the page where a machine can do that, so that the words stay awake. */
    ready: () => Promise.race([renderer.compileAsync(blocks.scene, eye), new Promise((done) => setTimeout(done, 3000))]),
    /** The planet comes later; the first picture does not wait for it. */
    async load() {
      const made = await parts.createPlanet(renderer); figure = parts.createFigure(made); made.group.add(figure.group); follow = parts.createFollow(made, figure); if (!follow.camera.parent) made.group.add(follow.camera); follow.calm = calm;
      marker = new Mesh(new SphereGeometry(1, 24, 16), new ShaderMaterial({ uniforms: { ...shared, uColour: { value: linear('orange') } }, vertexShader: 'varying vec3 vN; void main() { vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${look} varying vec3 vN; uniform vec3 uColour; void main() { gl_FragColor = vec4(finish(lit(uColour, normalize(vN), 1., 1., vec3(.05))), 1.); }` }));
      marker.visible = false; made.group.add(marker); planet = made; scene.add(planet.group); planet.grow(0); planet.letters(false); figure.group.visible = false; figure.likes = (place) => (inSight(place) ? 1 : 5); planet.mapView(100, 100, chartPose); resize(W, H);
      const first = facing(null); lie.yaw = first.yaw; lie.pitch = first.pitch; world.settle(0); await Promise.race([renderer.compileAsync(scene, eye), new Promise((done) => setTimeout(done, 3000))]);
    },
    show(name) { shown = name; blocks.show(name); },

    /** Where the planet is at t (0 letters .. 1 planet): it rolls up from below, towards the one who looks. */
    settle(t) {
      const { group } = planet, roll = (1 - out(part(t, .1, LAND + .12))) * -1.3; group.position.copy(base); group.position.y += dip - (1 - over(ease(part(t, .1, LAND + .06)), .8)) * 17;
      group.quaternion.setFromAxisAngle(X, lie.pitch + roll).multiply(q.setFromAxisAngle(Y, lie.yaw)); group.updateMatrixWorld();
      for (const id of LETTER) { const own = planet.places[id].matrix, to = targets[id] ??= new Matrix4(); to.multiplyMatrices(group.matrixWorld, own); if (a.setFromMatrixScale(own).x < 2) to.scale(a.setScalar(HEIGHT)); } // the blocks want the space of a letter that is 1 high
    },
    tick(dt, scroll) {
      const last = p, t = clamp(scroll.p - LETTERS); p = scroll.p;
      if (p > BLOCKS && p < LETTERS) { led = true; shown = 'between'; blocks.between('loose', 'letters', p); } else if (led || last < LETTERS !== p < LETTERS) { led = false; world.show(p >= LETTERS ? 'letters' : 'loose'); }
      if (planet && p > LETTERS) {
        turning(dt); if (!calm) { for (const id of LETTER) if (last - LETTERS < LANDS[id] && t >= LANDS[id]) dipV -= 1.6; dipV += (-dip * 230 - dipV * 15) * dt; dip += dipV * dt; } world.settle(t); // every letter that lands gives it a push
        const g = part(t, LAND - .04, .97), here = t > DROP; if (g !== grown) { grown = g; planet.grow(g); }
        if (here !== figure.group.visible) { figure.group.visible = here; figure.stroll(false); if (here) { figure.place(planet.places.home.stand, a.set(0, 0, -1)); if (!calm) figure.drop(3.4); follow.snap(); wait = 1.4; figure.stroll(!errand, 3.2); } } // it always lands on its blue stage
        if (here && errand && (wait -= dt) < 0) { const to = planet.places[errand]; errand = null; figure.stroll(false); figure.go(planet.visit(figure.dir, to), () => world.behold(to)); }
        const down = LETTER.filter((id) => t >= LANDS[id]).length; if (down !== stands) planet.letters(stands = down); if (stands < 4) blocks.leaving(targets, t); // where a letter lands, the planet's own takes over
        figure.update(dt); follow.update(dt); planet.update(dt);
      } else if (planet && last > LETTERS) { blocks.leaving(targets, 0); world.show('letters'); }
      if (p <= LETTERS || stands < 4) blocks.update(dt);
    },

    /** With reduced motion nothing falls, swings or travels: */
    still(on) { calm = on; if (follow) follow.calm = on; },
    /** everything is there at once. */
    leap(stop) { if (stop > LETTERS) return; blocks.between('loose', 'letters', stop); for (let i = 0; i < 90; i++) blocks.update(1 / 60); world.show(stop === LETTERS ? 'letters' : 'loose'); },

    /** Where a pixel leads: a ray in the world, for the camera that drew it. */
    ray(x, y, to = new Ray()) { const camera = p > WALK - .5 && follow ? follow.camera : eye; camera.updateWorldMatrix(true, false); to.origin.setFromMatrixPosition(camera.matrixWorld); to.direction.set(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(camera).sub(to.origin).normalize(); return to; },
    /** The dot of the i on the page at (x, y), `up` pixels above it, `size` pixels high: the floor of the blocks lies under every word. */
    dot({ x, y, up, size }) { world.ray(x, y, ray); const far = -ray.origin.y / Math.min(-.02, ray.direction.y), pixel = far * 2 * Math.tan(eye.fov * Math.PI / 360) / H * less; ray.at(far, a); a.y = up * pixel; blocks.dot(a, size * pixel); },

    turnTo(id) { if (planet?.places[id]) { lie.wish = facing(id); lie.hold = null; } },
    free() { lie.wish = null; },
    grab() { lie.wish = null; lie.hold = { yaw: lie.yaw, pitch: lie.pitch, from: lie.yaw, tip: lie.pitch }; },
    /** dx, dy: how far the hand has moved since it took hold, in pixels. */
    drag(dx, dy) {
      const { hold } = lie; if (!hold) return; const pixel = 2 * Math.tan(at[PLANET].fov * Math.PI / 360) * 15 / H, tip = hold.tip + dy * pixel / 11; hold.yaw = hold.from + dx * pixel / 9.5;
      hold.pitch = tip > .42 ? .42 + (1 - Math.exp(-(tip - .42) * 3)) * .1 : tip < -.26 ? -.26 - (1 - Math.exp((tip + .26) * 3)) * .1 : tip;
    },
    release() { const { hold } = lie; lie.hold = null; if (!hold) return; const left = (hold.yaw - lie.yaw) * 5; if (Math.abs(left) > Math.abs(lie.v)) lie.v = clamp(left, -2.8, 2.8); }, // it rolls on as fast as the finger was, also when the whole flick fell between two pictures
    /** Two fingers on a trackpad. */
    push(px) { lie.wish = lie.hold = null; lie.v = clamp(lie.v + px * .0035, -2.8, 2.8); },
    /** A place that is meant wakes up; soft: the pointer is only over it. */
    shine(id, soft = false) {
      if (!planet) return; if (soft) { if (near && near !== lit) planet.light(near, 0); near = id; if (id && id !== lit) planet.light(id, .6); return; }
      if (lit && lit !== id) planet.light(lit, lit === near ? .6 : 0); lit = id; if (id) planet.light(id, 1);
    },
    /** To a place: the planet turns to it, it wakes up, and the figure goes there, so that the small window shows it from the ground. */
    lead(id) { world.turnTo(id); world.shine(id); errand = id; wait = .2; },
    /** The figure has arrived and looks at the place; with less motion the camera does not swing round behind it, the picture changes at once. */
    behold(to) { figure.look(to.dir); if (calm) follow.snap(); },
    /** Nothing is meant any more: the figure strolls about. */
    idle() { errand = null; world.shine(null); figure?.stroll(true, 1.2); },
    /** While the walk fills the page, the planet turns so that the figure stays in front. */
    under() { const { x, z } = figure.dir; lie.wish ??= { yaw: lie.yaw, pitch: 0 }; lie.wish.pitch = 0; if (Math.hypot(x, z) > .06) { const yaw = -Math.atan2(x, z); lie.wish.yaw = yaw + Math.round((lie.wish.yaw - yaw) / TURN) * TURN; } },

    /** Moves the picture over by (x, y) pixels, that of the walk by walk. smaller: how many times smaller than they could be the letters are, around their middle. */
    shift({ x, y, smaller, walk }) { sx = Math.abs(x) < .2 ? 0 : x; sy = Math.abs(y) < .2 ? 0 : y; less = smaller < 1.002 ? 1 : smaller; [walkX, walkY] = walk; },
    /** walk: the window of the figure, map: the round one, each { rect: [x, y, w, h], round } or null. */
    draw(walk, map) {
      whole(); renderer.clear(); front.length = 0; corner = walk && walk.rect[2] < W ? walk.rect : null;
      if (map && planet) {
        chart.position.copy(chartPose.position); chart.up.copy(Y); chart.lookAt(chartPose.target); chart.position.add(planet.group.position); lens(chart, chartPose.fov, 1);
        marker.visible = true; marker.position.copy(figure.group.position).addScaledVector(figure.dir, 1.5); marker.scale.setScalar(1.15); shot(chart, map, false, true); marker.visible = false;
      }
      if (walk && planet) { const [, , w, h] = walk.rect, part = w / W; follow.resize(w, h); follow.camera.setViewOffset(w, h, -walkX * part, -walkY * part, w, h); const all = walk.round < .5 && walk.rect[2] >= W; shot(follow.camera, walk, all); if (all) return whole(); }
      if (p <= LETTERS) between(at[BLOCKS], at[LETTERS], ease(clamp(p))); else between(at[LETTERS], at[PLANET], ease(part(p - LETTERS, .06, LAND + .08)));
      const there = planet && p > LETTERS; lightFor(eye, there ? ease(part(p - LETTERS, .1, LAND)) : 0); if (there) planet.prepare(eye);
      into(0, 0, W, H); if (there) { figure.size(FAR); renderer.render(scene, eye); figure.size(1); } if (stands < 4 || p <= LETTERS) blocks.draw(eye); if (front.length) renderer.render(sheet, plain); whole();
    },
  };
  return world;
}
