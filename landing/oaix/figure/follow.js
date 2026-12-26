// The camera behind the figure, and the sky it sees. It lives in the planet's space (a child of planet.group), so the planet may be
// turned for another view at the same time.
//
// It keeps a heading: a tangent that is carried along with the figure, so there is no pole and no special place. The figure always sits
// at the same height of the picture; what changes is where the camera stands. It knows what stands on the planet (solid.js), tries a
// few places (higher, closer) for now and for half a second later, takes the cheapest one that sees the figure, and turns away from
// walls before they come between.
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, PerspectiveCamera, ShaderMaterial, Vector3 } from 'three';
import { look, shared } from '../look.js';
import { RUN } from './figure.js';
import { Spring, clamp, mix, smooth } from './motion.js';
import { createSolid } from './solid.js';

const { sin, cos, tan, atan, atan2, abs, max, min, exp, ceil, hypot, sign } = Math, rad = Math.PI / 180, SKY = 3; // SKY: the layer only this camera sees

/** How each window is filled: opening angle, distance behind the figure, height above the ground, where the middle of the figure sits (-1 bottom, 1 top). */
const WINDOW = { fov: 45, back: 2.5, high: 1.75, at: -.30 }, PAGE = { fov: 46, back: 3.95, high: 3.25, at: -.30 }, UPRIGHT = { fov: 56, back: 3.75, high: 3.7, at: -.05 };

export function createFollow(planet, figure) {
  const R = planet.radius, camera = new PerspectiveCamera(PAGE.fov, 1.6, .12, 90), frame = { ...PAGE };
  const heading = new Vector3().copy(figure.ahead), focus = figure.dir.clone(), up = new Vector3(), right = new Vector3(), v = new Vector3(), w = new Vector3(), forth = new Vector3(), m = new Matrix4(), axis = new Vector3();
  const solid = createSolid(planet, figure.group), stands = () => figure.level ?? planet.ground(figure.dir);
  let level = stands(), swing = 0, hand = 0, handUp = 0, pitch = 0, free = 0, tilt = 0, lead = 0, blind = 0;
  const lift = new Spring(1, 1), near = new Spring(1, 1, 1), sole = new Spring(3, 1), shove = [0, 0, 0].map(() => new Spring(2.4, 1)), push = new Vector3(), wish = { rise: 0, near: 1, turn: 0 }; // how much higher, and at which part of its distance, it stands
  camera.layers.enable(SKY); planet.group.add(camera, sky());

  const upright = (d) => { heading.addScaledVector(d, -d.dot(heading)); if (heading.lengthSq() < 1e-9) heading.copy(figure.ahead); return heading.normalize(); };

  /** The camera's place for a point on the ground, a heading, a distance behind it and a height above it. */
  function place(out, foot, level, heading, back, high) { const a = -back / R; out.copy(foot).multiplyScalar(cos(a)).addScaledVector(heading, sin(a)); return out.multiplyScalar(max(level + high, planet.ground(out) + .35)); }
  const LOW = .5, TRIES = []; for (const turn of [0, .28, -.28, .6, -.6, 1, -1, 1.5, -1.5, 2.1, -2.1]) for (const rise of [0, .45, .9, 1.5, 2.2, 3, 3.9, -.28, -.52]) /* below 0: a share of the height, to look in under a crown or a tree */ for (const near of [1, .84, .70, .57, .45]) TRIES.push({ turn, rise, near, cost: abs(turn) * .75 + (rise < 0 ? LOW - rise * 2.5 : rise * .5) + (1 - near) * 2.4 }); TRIES.sort((a, b) => a.cost - b.cost);
  const soon = new Vector3(), later = new Vector3(), aside = new Vector3(), head = [new Vector3(), new Vector3()], chest = new Vector3(), there = new Vector3();
  const turned = (a) => { right.crossVectors(heading, focus); return later.copy(heading).multiplyScalar(cos(a)).addScaledVector(right, -sin(a)); }; // + to the left
  /** Turned by so much, does it see the figure, if need be from higher up? */
  function open(a, back, high) { turned(a); for (let rise = 0; rise < 1.6; rise += .5) if (solid.sees(head[0], place(there, focus, level, later, back, high + rise)) === 1) return true; return false; }
  /** Takes the cheapest place that sees the figure now and in half a second. straight: it has somewhere to go and does not turn away, it only gets out of the way upwards or closer. */
  function plan(back, high, straight) {
    soon.copy(focus).addScaledVector(figure.ahead, figure.speed * .5 / R).normalize(); head[0].copy(focus).multiplyScalar(level + .7); head[1].copy(soon).multiplyScalar(level + .7); chest.copy(focus).multiplyScalar(level + .34); let best = 1e9; const { rise, near, turn } = wish;
    for (const it of TRIES) {
      if (it.cost >= best) break; if (straight && it.turn) continue; const tall = high * mix(.35, 1, it.near), up = it.rise < 0 ? it.rise * tall : it.rise; let cost = it.cost + abs(up - rise) * .12 + abs(it.near - near) * .5 + abs(it.turn - turn) * .45; turned(it.turn); // what it has begun is cheaper than something new
      for (let k = 0; k < 2 && cost < best; k++) { if (k) later.addScaledVector(soon, -soon.dot(later)).normalize(); const seen = solid.sees(head[k], place(there, k ? soon : focus, level, later, back * it.near, tall + up)); if (seen < 1) cost += (2.5 + (1 - seen) * 3) * (k ? .45 : 1); }
      if (cost < best && solid.sees(chest, place(there, focus, level, turned(it.turn), back * it.near, tall + up)) < 1) cost += .7; // only the head looks out
      if (cost < best) { best = wish.cost = cost; wish.rise = up; wish.near = it.near; wish.turn = it.turn; }
    }
  }
  /** The shortest way out of what is too close. */
  function out(p, to) {
    to.set(0, 0, 0); if (!solid.hits(p, true)) return to; right.crossVectors(heading, focus); up.copy(p).normalize();
    for (let r = .07; r < 1.7; r *= 1.3) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; there.copy(p).addScaledVector(right, cos(a) * r); if (sin(a) >= 0) there.addScaledVector(up, sin(a) * r); else there.addScaledVector(heading, -sin(a) * r); if (!solid.hits(there, true)) return to.subVectors(there, p); }
    return to;
  }
  const ease = (from, to, rate, dt) => from + (to - from) * (1 - exp(-dt * rate));

  const follow = {
    camera, heading, frame, solid, wish,
    /** For people who want less motion: the camera turns by itself only where something comes between. */
    calm: false,
    /** Looks around: by how much of the window the finger or pointer moved (to the right, downwards). */
    turn(dx, dy) { hand -= dx * 2.6; pitch = clamp(pitch + dy * 1.6, -.55, 1.4); free = 1.6; swing = 0; },
    /** A stick or keys (x to the right, y ahead, together at most 1) as a direction on the ground, seen from this camera. */
    steerFrom(x, y, out = new Vector3()) {
      const l = hypot(x, y); if (l < 1e-4) return out.set(0, 0, 0); const d = figure.dir;
      v.copy(heading).addScaledVector(d, -d.dot(heading)).normalize(); w.crossVectors(v, d); return out.copy(v).multiplyScalar(y).addScaledVector(w, x).multiplyScalar(l > 1 ? 1 / l : 1);
    },
    resize(width, height) {
      const aspect = width / max(height, 1), page = smooth(300, 760, height), tall = 1 - smooth(.62, 1.25, aspect);
      for (const k of ['fov', 'back', 'high', 'at']) frame[k] = mix(mix(WINDOW[k], PAGE[k], page), mix(WINDOW[k], UPRIGHT[k], .35 + .65 * page), tall);
      camera.aspect = aspect; camera.fov = frame.fov; camera.updateProjectionMatrix();
    },
    /** Straight behind the figure, at once. */
    snap() { focus.copy(figure.dir); upright(focus); heading.copy(figure.ahead); level = stands(); hand = handUp = pitch = swing = free = lead = lift.x = lift.v = near.v = 0; near.x = 1; for (const it of shove) it.x = it.v = 0; for (let i = 0; i < 90; i++) update(1 / 60); },
    update, dispose() { camera.removeFromParent(); },
  };
  function spin(a) { if (abs(a) < 1e-7) return; right.crossVectors(heading, focus); heading.multiplyScalar(cos(a)).addScaledVector(right, -sin(a)).normalize(); } // + to the left

  /** Slow frames are cut into short steps: the springs would swing up otherwise. */
  function update(dt) { for (let left = min(dt, .25), n = max(1, ceil(left * 45)), k = 0; k < n; k++) step(left / n); }
  function step(dt) {
    // the point the camera keeps in view: a little ahead of the figure, a little late
    v.copy(figure.dir).addScaledVector(figure.ahead, figure.speed * .16 / R).normalize(); const gap = v.angleTo(focus) * R;
    if (gap > 4) { focus.copy(figure.dir); level = stands(); } else focus.lerp(v, 1 - exp(-dt * 7.5)).normalize();
    upright(focus); level = ease(level, stands(), 5, dt);

    // behind the figure again: quickest when it walks sideways, not at all when it comes towards the camera
    free = max(0, free - dt); right.crossVectors(heading, focus);
    const x = figure.ahead.dot(right), y = figure.ahead.dot(heading), off = atan2(-x, y), going = clamp(figure.speed / 1.1); let to = free > 0 ? 0 : (abs(off) > 2.6 ? sign(off) * (Math.PI - abs(off)) * 1.6 : clamp(off * 1.5, -1.5, 1.5)) * going * mix(.75, 1.25, clamp(figure.speed / RUN));
    const back = frame.back + handUp * .5, high = max(frame.high + handUp * 2.4, .45); let straight = false;
    if (figure.gazing && going < .3 && free === 0) { // what the figure looks at comes to the middle, also past something that stands in the way, when there is a good place at the end
      v.copy(figure.gazing).addScaledVector(focus, -focus.dot(figure.gazing)); const left = atan2(-v.dot(right), v.dot(heading));
      straight = !follow.calm && abs(left) > .06 && open(left, back, high); to = straight ? clamp(left * 1.5, -1.15, 1.15) : clamp(left * .8, -.5, .5);
    }
    plan(back, high, straight); blind = ease(blind, solid.sees(head[0], camera.position) < 1 ? 1 : 0, 8, dt);
    if (follow.calm) to = 0;
    if (free === 0 && wish.turn) to = clamp(wish.turn * (2.4 + 2 * blind), -2 - 1.8 * blind, 2 + 1.8 * blind); // something comes between: go around it
    else if (free === 0 && !straight && abs(to) > .05 && solid.sees(head[0], place(there, focus, level, turned(sign(to) * .2), back * wish.near, high * mix(.35, 1, wish.near) + wish.rise)) < 1) to = 0;
    swing = ease(swing, to, 4.5 + 5 * blind, dt); spin(swing * dt); wish.turn = abs(wish.turn) < abs(swing * dt) ? 0 : wish.turn - swing * dt; if (free === 0 && going > .2) pitch = ease(pitch, 0, .7, dt);
    const share = hand * (1 - exp(-dt * 16)); hand -= share; spin(share); handUp = ease(handUp, pitch, 14, dt); // the hand has a little weight too

    // stand: where the plan wants it, softly; never in something
    const haste = (1 + blind * .7) * 2 * Math.PI; lift.w = (abs(wish.rise) > abs(lift.x) ? 1.0 : .36) * haste; near.w = (wish.near < near.x ? 1.1 : .36) * haste; lift.to(wish.rise, dt); near.to(wish.near, dt);
    head[0].copy(focus).multiplyScalar(level + .72); { const a = -back * near.x / R, p = camera.position.copy(focus).multiplyScalar(cos(a)).addScaledVector(heading, sin(a)); p.multiplyScalar(max(level + high * mix(.35, 1, near.x) + lift.x, R + sole.to(planet.ground(p) + .4 - R, dt))); }
    out(camera.position, aside); push.set(shove[0].to(aside.x, dt), shove[1].to(aside.y, dt), shove[2].to(aside.z, dt)); camera.position.add(push);
    up.copy(camera.position).normalize(); forth.copy(heading).addScaledVector(up, -up.dot(heading)).normalize();
    // look: so that the middle of the figure sits where it belongs
    w.copy(focus).multiplyScalar(level + .5).sub(camera.position); const down = atan2(-w.dot(up), w.dot(forth)); tilt = down + atan(frame.at * tan(frame.fov * rad / 2));
    lead = ease(lead, follow.calm ? 0 : clamp(-swing * .055, -.10, .10), 3, dt); // looks a little into the turn
    v.copy(forth).multiplyScalar(cos(tilt)).addScaledVector(up, -sin(tilt)); w.crossVectors(v, up).normalize(); v.addScaledVector(w, lead).normalize(); w.crossVectors(v, up).normalize();
    axis.crossVectors(w, v); m.makeBasis(w, axis, v.negate()); camera.quaternion.setFromRotationMatrix(m);
  }
  follow.snap(); return follow;

  /** Paper, a little darker where the world ends, so that white things stand out; one big triangle behind everything. */
  function sky() {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { ...shared, uMiddle: { value: new Vector3() }, uRadius: { value: R }, uBack: { value: new Matrix4() } }, // it lies a breath before the end of the depth: behind everything, before what a page fills in for "nothing"
      vertexShader: 'uniform mat4 uBack; varying vec3 vRay; varying vec2 vAt; void main() { vec4 p = uBack * vec4(position.xy, 1., 1.); vRay = p.xyz / p.w; vAt = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }',
      fragmentShader: `${look} varying vec3 vRay; varying vec2 vAt; uniform vec3 uMiddle; uniform float uRadius;
void main() {
  vec3 ray = normalize(vRay - cameraPosition), down = uMiddle - cameraPosition; float far = max(length(down), 1e-3);
  float high = acos(clamp(dot(ray, down) / far, -1., 1.)) - asin(clamp(uRadius / far, 0., 1.)); // angle above the edge of the world
  float t = 1. - exp(-max(high, 0.) * 3.4), left = smoothstep(-1.2, 1.4, vAt.x);
  vec3 c = uPaper * mix(vec3(.735, .720, .715), vec3(1.), t) * mix(1., .955, left * (1. - .5 * t));
  gl_FragColor = vec4(finish(c), 1.);
}` }));
    mesh.frustumCulled = false; mesh.renderOrder = -1000; mesh.layers.set(SKY);
    mesh.onBeforeRender = (_, __, cam) => { const u = mesh.material.uniforms; u.uMiddle.value.setFromMatrixPosition(planet.group.matrixWorld); u.uBack.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uRadius.value = R * planet.group.matrixWorld.getMaxScaleOnAxis(); mesh.material.uniformsNeedUpdate = true; };
    return mesh;
  }
}
