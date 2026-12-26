// The first picture: the painted valley, and the eye that looks at it until the real land is there.
import { BufferAttribute, BufferGeometry, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoColorSpace, OrthographicCamera, RawShaderMaterial, Scene, SRGBColorSpace, Texture, Vector2, Vector3, Vector4 } from 'three';
import { shared } from '../look.js';
import { fragment, vertex } from './painting.glsl.js';
import { spring } from './spring.js';

const DEG = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const files = [new URL('../back.webp', import.meta.url), new URL('../front.webp', import.meta.url), new URL('../back-far.webp', import.meta.url), new URL('../front-far.webp', import.meta.url)];

/** The four pictures, decoded. */
export const pictures = files.map(async (url) => {
  const file = await fetch(url); if (!file.ok) throw new Error(`${url.pathname}: ${file.status}`);
  return createImageBitmap(await file.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
});

/** The lens: the picture always keeps its height; upright screens see more ground, very wide ones less height. nameRight: where the name ends (0..1 of the width), if it stands high. */
export function lensFor(w, h, nameRight) {
  const aspect = w / h, land = ease(.5, 1.5, aspect);
  const y = Math.min(Math.tan(mix(44, 35.3, land) / 2 * DEG), Math.tan(38 * DEG) / aspect), x = y * aspect;
  const swing = Math.min(43.4 - Math.atan(x) / DEG, mix(3.2, 4.8, land));
  // the name stands on the black cliff, which ends at -14.3 degrees: never turn it off there
  const cliff = nameRight === null ? swing : -14.3 - Math.atan((nameRight * 2 - 1) * x) / DEG;
  return { x, y, tall: 2 * Math.atan(y) / DEG, tilt: mix(-5.4, -3.2, land), turn: mix(.9, 0, land) + Math.min(0, cliff), left: swing, right: clamp(cliff, 0, swing), lean: mix(1.1, 1.5, land) };
}

export function createPainting(calm) {
  const uniforms = {
    uSize: { value: new Vector2(1, 1) }, uView: { value: new Vector4() }, uEye: { value: new Vector2() }, uScan: { value: new Vector2(-1, -1) }, uQuiet: { value: [new Vector4(-1e4, -1e4, -1e4, -1e4), new Vector4(-1e4, -1e4, -1e4, -1e4)] },
    uHand: { value: new Vector3() }, uTime: shared.uTime, uDrift: shared.uDrift, uGust: { value: 0 }, uFire: { value: .6 }, uCalm: { value: 0 }, uDark: { value: 0 }, uWords: { value: 0 }, uNamed: { value: 1 }, uGone: { value: -1 },
    uBack: { value: null }, uFront: { value: null }, uBackFar: { value: null }, uFrontFar: { value: null }, uNoise: shared.uNoise,
  };
  const triangle = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new RawShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, glslVersion: GLSL3, transparent: true, depthTest: false, depthWrite: false });
  const scene = new Scene(), sheet = new Mesh(triangle, material), flat = new OrthographicCamera(); sheet.frustumCulled = false; scene.add(sheet);
  const turn = spring(2.3, .78), tilt = spring(2.3, .85), side = spring(3, .74), rise = spring(3, .8), gust = spring(1.7, .6), handX = spring(9, .8, .5), handY = spring(9, .8, .5), touch = spring(4, 1), dim = spring(3, 1);
  let lens = lensFor(1, 1, null), born = 0, clock = 0, gone = -1, joined = 0;

  function texture(image, filtered) {
    const t = new Texture(image); t.flipY = false; t.colorSpace = filtered ? SRGBColorSpace : NoColorSpace; t.generateMipmaps = filtered;
    t.minFilter = filtered ? LinearMipmapLinearFilter : NearestFilter; t.magFilter = filtered ? LinearFilter : NearestFilter; t.needsUpdate = true; return t;
  }

  const painting = {
    ready: false, alive: true, dim, get lens() { return lens; },
    loaded: Promise.all(pictures).then((all) => {
      ['uBack', 'uFront', 'uBackFar', 'uFrontFar'].forEach((n, i) => { uniforms[n].value = texture(all[i], i < 2); }); painting.ready = true;
    }),
    /** Where the pointer is, -1..1 to the right and up; how far it came since the last time, in widths of the window. */
    point(x, y, dx = 0, far = 0) { handX.to = x / 2 + .5; handY.to = y / 2 + .5; touch.to = Math.min(1, touch.to + far * 4.5); if (!calm.matches) gust.to = clamp(gust.to + dx * 1.6, -1, 1); },
    look(x, y) { turn.to = side.to = clamp(x, -1, 1); tilt.to = rise.to = clamp(y, -1, 1); },
    fire(power) { uniforms.uFire.value = clamp(power, .2, 2); },
    quiet(i, l, b, r, t) { uniforms.uQuiet.value[i].set(l, b, r, t); },
    /** From now on the ring of the running scan takes the painting away. */
    leave() { if (gone < 0) gone = 0; },
    get leaving() { return gone >= 0; },
    resize(w, h, nameRight) { lens = lensFor(w, h, nameRight); },
    update(dt) {
      if (!painting.ready) return;
      born += dt; clock += calm.matches ? dt * .25 : dt; if (gone >= 0) gone += dt;
      for (const m of [turn, tilt, side, rise, gust, handX, handY, touch, dim]) m.step(dt);
      if (painting.alive) shared.uDrift.value += dt * (calm.matches ? 2 : 11 + 46 * gust.x); // mist and clouds: the land goes on with the same number
      gust.to *= Math.exp(-dt * 2.2); touch.to *= Math.exp(-dt * 1.5); if (gone >= 0) uniforms.uNamed.value *= Math.exp(-dt * 6);
    },
    /** With a camera (the one that sees the land) the painting is seen through it; without one through the painter's own eye. */
    draw(renderer, camera, dt = 1 / 60) {
      if (!painting.ready || !painting.alive) return;
      renderer.getDrawingBufferSize(uniforms.uSize.value);
      const W = uniforms.uSize.value.x, H = uniforms.uSize.value.y, quiet = calm.matches, breath = quiet ? 0 : 1, way = clamp(turn.x, -1.06, 1.06);
      const view = uniforms.uView.value.set((lens.turn + way * mix(lens.left, lens.right, ease(-1, 1, way))) * DEG, (lens.tilt + tilt.x * lens.lean + breath * .05 * Math.sin(clock * .43)) * DEG, lens.x, lens.y);
      const eye = uniforms.uEye.value.set(side.x * .55 + breath * .035 * Math.sin(clock * .31), rise.x * .22 + breath * .03 * Math.sin(clock * .52 + 1));
      joined = camera ? Math.min(1, joined + dt / 1.2) : 0;
      if (camera) { // the two eyes are nearly the same; the painter's moves over into the other
        const k = gone >= 0 ? 1 : ease(0, 1, joined), e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
        view.set(mix(view.x, Math.atan2(-e[8], e[10]), k), mix(view.y, Math.asin(clamp(-e[9], -1, 1)), k), mix(view.z, 1 / p[0], k), mix(view.w, 1 / p[5], k));
        eye.set(mix(eye.x, e[12], k), mix(eye.y, e[13] - 134.5, k));
      }
      uniforms.uHand.value.set(handX.x * W, handY.x * H, clamp(touch.x, 0, 1) * .8); uniforms.uGust.value = clamp(gust.x, -1, 1); uniforms.uCalm.value = quiet ? 1 : 0; uniforms.uDark.value = ease(0, 1.8, born); uniforms.uWords.value = clamp(dim.x, 0, 1); uniforms.uGone.value = gone;
      const [a, b] = shared.uScan.value; const calmed = (s) => (s < 0 ? 0 : ease(0, 1.4, s) * (1 - ease(2.4, 5, s)));
      if (quiet) uniforms.uScan.value.set(Math.max(calmed(a.z), calmed(b.z)), 0); else uniforms.uScan.value.set(a.z, b.z);
      const before = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, flat); renderer.autoClear = before;
      if (gone > 2.8) painting.dispose();
    },
    dispose() {
      if (!painting.alive) return; painting.alive = false;
      for (const n of ['uBack', 'uFront', 'uBackFar', 'uFrontFar']) { const t = uniforms[n].value; if (t) { t.image?.close?.(); t.dispose(); uniforms[n].value = null; } }
      material.dispose(); triangle.dispose();
    },
  };
  return painting;
}

/** Without WebGL: the two layers on top of each other, as a still. */
export async function still(canvas, lens) {
  const [back, front] = await Promise.all(pictures), c = canvas.getContext('2d'); if (!c) return;
  const w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight, k = h / (lens.tall * back.width / 88), x = w / 2 - (44 + lens.turn) * k * back.width / 88;
  const y = (top) => h / 2 - (top - lens.tilt) * k * back.width / 88;
  c.fillStyle = '#dde3e7'; c.fillRect(0, 0, w, h); c.drawImage(back, x, y(21), back.width * k, back.height * k);
  c.filter = 'brightness(.72)'; c.drawImage(front, x, y(5), front.width * k, front.height * k); c.filter = 'none';
  const fx = x + (44 + 5.07) * k * back.width / 88, fy = y(-5.55), glow = c.createRadialGradient(fx, fy, 0, fx, fy, h / 40); // and the fire
  glow.addColorStop(0, '#fff1c9'); glow.addColorStop(.16, '#ff9a3d'); glow.addColorStop(.3, 'rgb(255 122 40 / .3)'); glow.addColorStop(1, 'rgb(255 122 40 / 0)');
  c.fillStyle = glow; c.fillRect(fx - h / 40, fy - h / 40, h / 20, h / 20);
}
