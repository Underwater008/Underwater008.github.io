// Everything beyond the near land: mountains, plain, water, sky, air and rain. Same light, same air as in the painting (../look.js).
import { BackSide, BufferAttribute, BufferGeometry, DataTexture, DoubleSide, Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, PlaneGeometry, RedFormat, SRGBColorSpace, Scene, ShaderMaterial, Texture, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { look, shared } from '../look.js';
import { river, sand } from './river.js';
import { createMountains, hillCode, readNet } from './mountains.js';
import { createPlain, drawRiver, flat, NEAR, plainCode, screen } from './plain.js';
import { gravelTile, roughTile } from './tiles.js';
import { createRain } from './rain.js';
import { createStones } from './stones.js';

// the top edge of the painting's ledge in degrees, every two degrees from -44 to 44: nothing below it was painted
const EDGE = [5, 5, 5, 4.7, 4.2, 3.5, 2.6, 1.4, -.5, -1.1, -2.1, -2.6, -3.8, -4.8, -5.8, -7, -8.1, -9.1, -10, -10.6, -10.6, -11.4, -12.7, -13.9, -14.3, -14.5, -15, -15.3, -15.4, -15.3, -15.4, -15.3, -15.3, -15.3, -14, -12.4, -11.5, -10.9, -9.4, -9.3, -8.7, -8, -7.5, -7, -6.4];
const FILES = { net: new URL('./land.bin', import.meta.url), land: new URL('./land.webp', import.meta.url), paint: new URL('../back.webp', import.meta.url), paintFar: new URL('../back-far.webp', import.meta.url) };
const load = async (url) => { const f = await fetch(url); if (!f.ok) throw new Error(`${url}: ${f.status}`); return f; };

async function picture(url, { colour = false, sharp = false, anisotropy = 1 } = {}) {
  const t = new Texture(await createImageBitmap(await (await load(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false; if (colour) t.colorSpace = SRGBColorSpace; t.generateMipmaps = !sharp; t.minFilter = sharp ? NearestFilter : LinearMipmapLinearFilter; t.magFilter = sharp ? NearestFilter : LinearFilter; t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}

/** Heights for the processor: the net itself, found through a grid of squares. */
function heights({ x, y, z, corners }) {
  const S = 24, X0 = -1500, Z0 = -500, W = 110, H = 110, cells = Array.from({ length: W * H }, () => []);
  for (let i = 0; i < corners.length; i += 3) {
    const a = corners[i], b = corners[i + 1], c = corners[i + 2], i0 = Math.max(0, Math.floor((Math.min(x[a], x[b], x[c]) - X0) / S)), i1 = Math.min(W - 1, Math.floor((Math.max(x[a], x[b], x[c]) - X0) / S)), j0 = Math.max(0, Math.floor((Math.min(z[a], z[b], z[c]) - Z0) / S)), j1 = Math.min(H - 1, Math.floor((Math.max(z[a], z[b], z[c]) - Z0) / S));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) cells[j * W + k].push(i);
  }
  return (px, pz) => {
    const i = Math.floor((px - X0) / S), j = Math.floor((pz - Z0) / S); if (i < 0 || j < 0 || i >= W || j >= H) return -1.2;
    for (const t of cells[j * W + i]) {
      const a = corners[t], b = corners[t + 1], c = corners[t + 2], area = (x[b] - x[a]) * (z[c] - z[a]) - (z[b] - z[a]) * (x[c] - x[a]);
      const u = ((x[b] - px) * (z[c] - pz) - (z[b] - pz) * (x[c] - px)) / area, v = ((x[c] - px) * (z[a] - pz) - (z[c] - pz) * (x[a] - px)) / area;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) return u * y[a] + v * y[b] + (1 - u - v) * y[c];
    }
    return -1.2;
  };
}

export async function createFar(renderer) {
  const sharpen = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const [net, land, paint, paintFar] = await Promise.all([load(FILES.net).then((f) => f.arrayBuffer()).then(readNet), picture(FILES.land, { anisotropy: sharpen }), picture(FILES.paint, { colour: true, anisotropy: sharpen }), picture(FILES.paintFar, { sharp: true })]);
  const hill = heights(net);
  const riverMap = await drawRiver(renderer), mirror = new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }), smear = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  const gravel = gravelTile(renderer), rough = roughTile(renderer);
  const uniforms = { uLand: { value: land }, uPaint: { value: paint }, uPaintFar: { value: paintFar }, uEdge: { value: EDGE }, uRiver: { value: riverMap.target.texture }, uMirror: { value: smear.texture }, uMirrorSize: { value: new Vector2(1, 1) }, uGravel: { value: gravel.target.texture }, uRough: { value: rough.target.texture }, uPitch: { value: 1.5 }, uBody: { value: new Vector4(0, 0, 0, 0) } }; // uBody: where the person stands (x, z), how much of them the water mirrors, how much they stir it

  const mountains = createMountains(net, uniforms), plain = createPlain(uniforms), scene = new Scene(); scene.add(mountains.mesh, plain.mesh);
  let way = null, floor = null; // way: where people walk no stone is higher than a sole; floor: the rough net under the near land
  const stones = createStones(plain.uniforms, (x, z, size) => !(x > NEAR.left - 1 && x < NEAR.right + 1 && z > NEAR.far - 1) && hill(x, -z) < -.3 && !(size > .11 && way?.some(([a, b]) => Math.abs(a - x) < 1.6 && Math.abs(b - z) < 1.6)) && Math.hypot(x - 118, z + 1330) > 2.2);
  scene.add(stones.mesh, stones.shade);
  // the sky fills what is left
  const inverse = { value: null }, turn = { value: null };
  const direction = 'varying vec2 vUv2; uniform mat4 uInverse, uTurn; vec3 towards() { vec4 v = uInverse * vec4(vUv2 * 2. - 1., 1., 1.); return normalize(mat3(uTurn) * (v.xyz / v.w)); }';
  const skyMaterial = new ShaderMaterial({ depthWrite: false, uniforms: { ...shared, uInverse: inverse, uTurn: turn }, vertexShader: flat, fragmentShader: `${look} ${direction} void main() { gl_FragColor = vec4(finish(skySeen(towards())), 1.); }` });
  const sky = new Mesh(new PlaneGeometry(2, 2), skyMaterial); sky.frustumCulled = false; sky.renderOrder = 9; scene.add(sky);

  // the mirrored picture: land and light as the water sees them, small, then smeared upwards as waves do it
  const mirrorScene = new Scene(), smearScene = new Scene();
  const mirrorLand = new Mesh(mountains.geometry, new ShaderMaterial({ side: BackSide, uniforms: { ...shared, ...uniforms },
    vertexShader: 'varying vec3 vWorld; varying vec2 vUv2; void main() { vWorld = position; vUv2 = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position * vec3(1., -1., 1.), 1.); }',
    fragmentShader: `${look} uniform sampler2D uLand; varying vec3 vWorld; varying vec2 vUv2;
      void main() { if (vWorld.y < 0.) discard; vec3 c = texture(uLand, vUv2).rgb, d = normalize(vWorld - cameraPosition * vec3(1., -1., 1.)); float r = distance(vWorld, cameraPosition * vec3(1., -1., 1.)) * vWorld.y / (abs(cameraPosition.y) + vWorld.y); // from the water to the mountain
        gl_FragColor = vec4(mix(vec3(.60, .655, .70) * (.96 + .25 * pow(max(dot(d, KEY), 0.), 3.)), c * c / 1.1, exp(-pow(r / 6000., 1.75))), 0.); }` })); mirrorLand.frustumCulled = false;
  const mirrorSky = new Mesh(sky.geometry, new ShaderMaterial({ depthWrite: false, uniforms: { ...shared, uInverse: inverse, uTurn: turn }, vertexShader: flat, fragmentShader: `${look} ${direction}
      void main() { vec3 d = towards(); d.y = abs(d.y); gl_FragColor = vec4(mix(vec3(.60, .655, .70) * (.96 + .25 * pow(max(dot(d, KEY), 0.), 3.)) * 1.12, skyFrom(d) * .98, .45), 1.); }` })); mirrorSky.frustumCulled = false; mirrorSky.renderOrder = 9;
  mirrorScene.add(mirrorLand, mirrorSky);
  const smearMaterial = new ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uPicture: { value: mirror.texture }, uSpread: { value: 1 } }, vertexShader: flat, fragmentShader: `uniform sampler2D uPicture; uniform float uSpread; varying vec2 vUv2;
      void main() { vec4 sum = vec4(0.); for (int i = 0; i < 14; i++) { float u = (float(i) + .5) / 14.; sum += textureLod(uPicture, vUv2 - vec2(0., (.075 * u * u - .012) * uSpread), 1.4); } gl_FragColor = sum / 14.; }` });
  const smearQuad = new Mesh(sky.geometry, smearMaterial); smearQuad.frustumCulled = false; smearScene.add(smearQuad);

  const height = (x, z) => { const h = hill(x, -z); return h > 1.3 ? h : Math.max(h, sand(x, -z, river(x, -z))); };
  const water = (x, z) => { const h = hill(x, -z); return h > .4 ? -Math.max(1, h) : river(x, -z); };
  const depth = (x, z) => { const d = water(x, z); return d > 0 ? Math.max(0, -sand(x, -z, d)) : 0; };
  const size = new Vector2(), group = new Group(), calm = matchMedia('(prefers-reduced-motion: reduce)'); const rain = createRain(Math.min(innerWidth, innerHeight) < 600 ? 700 : 1100); group.add(plain.cut, plain.water, rain.mesh, stones.cut); rain.mesh.visible = !calm.matches;
  let drifted = shared.uDrift.value; const person = new Vector3(0, -1e4, 0);
  // the squares of the plain inside the near land's rectangle: all of them for the depth, those under its rock for the picture
  const inside = (x, z, size) => x >= NEAR.left - 8 && z >= NEAR.far - 4 && x + size <= NEAR.right + 8 && z + size <= NEAR.close + 8, HX = -264, HZ = -704, HW = 58, HH = 96; let high = null;
  const hidden = (x, z, size) => {
    if (!high || x < HX || z < HZ || x + size > HX + HW * 8 || z + size > HZ + HH * 8) return false;
    for (let j = (z - HZ) / 8, e = j + size / 8; j < e; j++) for (let i = (x - HX) / 8, f = i + size / 8; i < f; i++) if (!high[j * HW + i]) return false;
    return true;
  };
  const again = () => { gravel.redraw(); rough.redraw(); riverMap.redraw(); }; renderer.domElement.addEventListener('webglcontextrestored', again); // what was drawn once is lost with the context
  { const none = new DataTexture(new Uint8Array(1), 1, 1, RedFormat); none.needsUpdate = true; plain.shore.value = none; }
  const far = {
    height, water, depth, group, uniforms, pictures: { mirror, smear, gravel: gravel.target, rough: rough.target, scene, mirrorScene }, glsl: plainCode + hillCode,
    get triangles() { return (mountains.geometry.index.count + plain.far.geometry.instanceCount * plain.far.geometry.index.count) / 3 + stones.triangles + (floor ? floor.geometry.index.count / 3 : 0); },
    /** first(): draws what stands before all this, with the camera as it came */
    draw(r, camera, first) {
      const near = camera.near, auto = r.autoClear, range = (n) => { camera.near = n; camera.updateProjectionMatrix(); }; r.autoClear = false;
      const mine = Math.min(20, Math.max(.4, camera.position.y * .25)); range(mine); camera.updateMatrixWorld(); inverse.value = camera.projectionMatrixInverse; turn.value = camera.matrixWorld;
      plain.uniforms.uEye.value.copy(camera.position); uniforms.uPitch.value = smearMaterial.uniforms.uSpread.value = camera.projectionMatrix.elements[5] / 2; plain.far.choose(camera, hidden); stones.follow(camera.position);
      const was = r.getRenderTarget();
      r.setRenderTarget(mirror); r.clear(); r.render(mirrorScene, camera); r.setRenderTarget(smear); r.render(smearScene, screen); r.setRenderTarget(was);
      r.getDrawingBufferSize(size); uniforms.uMirrorSize.value.copy(size); if (first) { range(near); first(); range(mine); } r.render(scene, camera);
      range(near); r.autoClear = auto;
      plain.cut.visible = person.y > -99 && plain.close.choose(camera, inside, person, 14) > 0;
    },
    /** The water mirrors the near land too: a rough copy of it, without its sand (below 1.2 m), so that it does not stand in its own puddles. */
    meet(near) {
      way = near.trail; stones.follow({ x: 0, y: 0, z: 0 }, true);
      const S = 9, W = Math.ceil((NEAR.right - NEAR.left) / S) + 1, H = Math.ceil((NEAR.close - NEAR.far) / S) + 1, place = new Float32Array(W * H * 3), tone = new Float32Array(W * H * 3), index = [], n = new Vector3();
      for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i += 3) {
        const x = Math.min(NEAR.right - .5, NEAR.left + .5 + k * S), z = Math.min(NEAR.close - .5, NEAR.far + .5 + j * S), kind = near.kind(x, z), c = kind === 'moss' ? [.115, .125, .034] : kind === 'rock' ? [.050, .050, .053] : [.045, .046, .046]; near.normal(x, z, n);
        place.set([x, near.height(x, z), z], i); const light = .30 + .62 * Math.max(0, n.y) + .12 * n.x; tone.set([c[0] * light, c[1] * light, c[2] * light * 1.06], i);
        if (j && k) { const a = i / 3, b = a - 1, u = a - W, v = u - 1; index.push(a, u, v, a, v, b); }
      }
      // its heights every two metres (every four where nothing happens): where it rises out of the water, and where it hides the plain for good
      const w = (NEAR.right - NEAR.left) / 2 + 1, h = (NEAR.close - NEAR.far) / 2 + 1, y = new Float32Array(w * h), up = (k, j) => near.height(Math.min(NEAR.right - .01, NEAR.left + .01 + k * 2), Math.min(NEAR.close - .01, NEAR.far + .01 + j * 2));
      for (let j = 0; j < h; j += 2) for (let k = 0; k < w; k += 2) y[j * w + k] = up(k, j);
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) { if (!(j & 1) && !(k & 1)) continue; const a = y[(j - (j & 1)) * w + k - (k & 1)], b = y[(j + (j & 1)) * w + k + (k & 1)], c = y[(j - (j & 1)) * w + k + (k & 1)], d = y[(j + (j & 1)) * w + k - (k & 1)]; y[j * w + k] = Math.min(a, b, c, d) > 2.5 || Math.max(a, b, c, d) < -1 ? (a + b + c + d) / 4 : up(k, j); }
      const bytes = Uint8Array.from(y, (v) => Math.max(0, Math.min(255, (v + 2) * 63.75))), rock = Uint8Array.from(y, (v) => (v > 1.6 ? 1 : 0));
      // underneath, well below its surface: nothing far has to be coloured behind its rock, and a crack in it shows rock, not sky
      const under = place.slice(), solid = []; for (let j = 0, i = 1; j < H; j++) for (let k = 0; k < W; k++, i += 3) { const a = Math.round(k * S / 2), b = Math.round(j * S / 2); let low = 999; for (let l = Math.max(0, b - 5); l <= Math.min(h - 1, b + 5); l++) for (let m = Math.max(0, a - 5); m <= Math.min(w - 1, a + 5); m++) low = Math.min(low, y[l * w + m]); under[i] = low - .8; }
      for (let i = 0; i < index.length; i += 3) if (Math.max(under[index[i] * 3 + 1], under[index[i + 1] * 3 + 1], under[index[i + 2] * 3 + 1]) > .8) solid.push(index[i], index[i + 1], index[i + 2]);
      const net2 = new BufferGeometry(); net2.setAttribute('position', new BufferAttribute(under, 3)); net2.setAttribute('tone', new BufferAttribute(tone, 3)); net2.setIndex(solid);
      floor = new Mesh(net2, new ShaderMaterial({ side: DoubleSide, uniforms: shared, vertexShader: 'attribute vec3 tone; varying vec3 vTone, vWorld; void main() { vTone = tone; vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `${look} varying vec3 vTone, vWorld; void main() { gl_FragColor = vec4(finish(throughAir(vTone, cameraPosition, vWorld)), 1.); }` })); floor.frustumCulled = false; floor.renderOrder = -1; scene.add(floor);
      const shore = new DataTexture(bytes, w, h, RedFormat); shore.minFilter = shore.magFilter = LinearFilter; shore.needsUpdate = true; plain.shore.value?.dispose(); plain.shore.value = shore;
      high = new Uint8Array(HW * HH); for (let j = 0; j < HH; j++) for (let i = 0; i < HW; i++) { let all = 1; for (let b = 0; b < 5 && all; b++) for (let a = 0; a < 5 && all; a++) { const k = (HX - NEAR.left) / 2 + i * 4 + a, l = (HZ - NEAR.far) / 2 + j * 4 + b; all = k >= 0 && l >= 0 && k < w && l < h ? rock[l * w + k] : 0; } high[j * HW + i] = all; }
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(place, 3)); g.setAttribute('tone', new BufferAttribute(tone, 3)); g.setIndex(index);
      const copy = new Mesh(g, new ShaderMaterial({ side: DoubleSide, vertexShader: 'attribute vec3 tone; varying vec3 vTone, vAt; void main() { vTone = tone; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position.x, 1.2 - position.y, position.z, 1.); }', fragmentShader: 'varying vec3 vTone, vAt; void main() { if (vAt.y < 1.2) discard; gl_FragColor = vec4(vTone, 0.); }' })); copy.frustumCulled = false; mirrorScene.add(copy);
    },
    update(dt, camera, walker) {
      if (shared.uDrift.value === drifted) shared.uDrift.value += dt * (calm.matches ? 2 : 6 + 24 * shared.uWind.value.z); drifted = shared.uDrift.value;
      if (!calm.matches) rain.update(dt); else rain.mesh.visible = false;
      if (!walker) return; const at = walker.position, d = water(at.x, at.z), body = uniforms.uBody.value; person.copy(at);
      const wades = at.y < .25 && d > -1 ? Math.min(1, (walker.speed ?? 0) / 1.2 + .15) : 0; body.set(at.x, at.z, at.y < 1.5 ? 1 : 0, body.w + (wades - body.w) * (1 - Math.exp(-dt * 4)));
    },
    resize(w, h) { const k = Math.min(1, 420 / Math.min(w, h)); mirror.setSize(Math.round(w * k), Math.round(h * k)); smear.setSize(Math.round(w * k), Math.round(h * k)); },
    dispose() { for (const s of [scene, mirrorScene, smearScene]) s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); plain.dispose(); rain.dispose(); stones.dispose(); for (const t of [plain.shore.value, land, paint, paintFar, riverMap.target, mirror, smear, gravel.target, rough.target]) t.dispose(); renderer.domElement.removeEventListener('webglcontextrestored', again); },
  };
  return far;
}
