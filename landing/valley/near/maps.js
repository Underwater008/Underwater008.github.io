// Colour, shape and height of the ground, drawn by the graphics card into nine square maps: fine ones for what is close to the
// camera, coarse ones for the rest (12 m … 768 m wide, seven levels). Where the camera goes, only the strips that come into view are drawn; the maps
// wrap round. So the ground can be as rich as the painting, and one picture costs hardly more than a few looks into a texture.
import { ClampToEdgeWrapping, DataTexture, FloatType, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RedFormat, RepeatWrapping, RGBAFormat, Scene, UnsignedByteType, Vector2, Vector4, WebGLArrayRenderTarget, WebGLRenderTarget } from 'three';
import { D, NV, NX, V0, X0 } from './ground.js';
import { noise, skin } from './skin.js';

export const LEVELS = 7, SLOTS = 9, WIDE = 768;
const APRON = 24; // points around a strip that its shade needs to know
const STONES = 32;
const SPUR = [[-45, 42], [88, 58], [-45, 214], [62, 220], [-52, 386], [-45, 556]]; // six pieces of 192 m that cover the way from the ledge to the shore

const head = `precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uBase, uMask; uniform vec2 uFrom; uniform float uTexel;
${noise}
/** Height of the ground without its skin, and how it leans (d/dx, d/dv): cubic B-spline. */
vec3 ground(vec2 p) {
  vec2 q = clamp((p - vec2(${X0}., ${V0}.)) / ${D.toFixed(1)}, vec2(1.), vec2(${NX - 3}.999, ${NV - 3}.999) - 1.); ivec2 k = ivec2(q); vec2 f = q - vec2(k), r = 1. - f, f2 = f * f, f3 = f2 * f;
  vec4 wx = vec4(r.x * r.x * r.x, 3. * f3.x - 6. * f2.x + 4., -3. * f3.x + 3. * f2.x + 3. * f.x + 1., f3.x) / 6., wy = vec4(r.y * r.y * r.y, 3. * f3.y - 6. * f2.y + 4., -3. * f3.y + 3. * f2.y + 3. * f.y + 1., f3.y) / 6.;
  vec4 ex = vec4(-r.x * r.x, 3. * f2.x - 4. * f.x, -3. * f2.x + 2. * f.x + 1., f2.x) * .5, ey = vec4(-r.y * r.y, 3. * f2.y - 4. * f.y, -3. * f2.y + 2. * f.y + 1., f2.y) * .5; vec3 o = vec3(0.);
  for (int j = 0; j < 4; j++) { vec4 h = vec4(texelFetch(uBase, k + ivec2(-1, j - 1), 0).r, texelFetch(uBase, k + ivec2(0, j - 1), 0).r, texelFetch(uBase, k + ivec2(1, j - 1), 0).r, texelFetch(uBase, k + ivec2(2, j - 1), 0).r); float a = dot(h, wx); o += vec3(a * wy[j], dot(h, ex) * wy[j], a * ey[j]); }
  return vec3(o.x, o.yz / ${D.toFixed(1)});
}
vec4 masks(vec2 p) { vec4 m = texture(uMask, (p - vec2(${X0}., ${V0}.) + .5) / vec2(461., 761.)); return vec4(m.x * 2. - 1.003922, m.yzw); }
vec3 packed(float h) { float q = clamp((h + 8.) / 256., 0., .99999994) * 16777216., a = floor(q / 65536.), b = floor((q - a * 65536.) / 256.); return vec3(a, b, floor(q - a * 65536. - b * 256.)) / 255.; }
float unpacked(vec3 c) { vec3 b = floor(c * 255. + .5); return (b.x * 65536. + b.y * 256. + b.z) / 65536. - 8.; }`;

const first = `#version 300 es
${head}
${skin}
layout(location = 0) out vec4 oHeight; layout(location = 1) out vec4 oSkin;
void main() {
  vec2 p = (uFrom + gl_FragCoord.xy) * uTexel; vec3 g = ground(p); vec4 m = masks(p); Skin s = skinAt(p.x, p.y, g.x, m, uTexel, length(g.yz));
  oHeight = vec4(packed(s.y), 1.); oSkin = vec4(s.moss, s.gap, max(s.pool, 0.), s.fill > 0. ? .1 + .9 * s.fill * (.55 + .45 * s.tone) : 0.);
}`;

const second = `#version 300 es
${head}
uniform sampler2D uHeight, uSkin; uniform ivec2 uShift; uniform vec4 uStones[${STONES}]; uniform int uCount;
layout(location = 0) out vec4 oColour; layout(location = 1) out vec4 oShape; layout(location = 2) out vec4 oHeight;
float at(ivec2 q) { return unpacked(texelFetch(uHeight, q, 0).rgb); }
vec3 mossColour(float t, float v) {
  vec3 a = vec3(.235, .245, .040), b = vec3(.120, .128, .030), c = vec3(.105, .082, .038); return (t < .5 ? mix(a, b, t * 2.) : mix(b, c, t * 2. - 1.)) * (1. + .4 * v);
}
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy) + uShift; vec2 p = (uFrom + vec2(q) + .5) * uTexel; float x = p.x, z = p.y, foot = uTexel;
  int hand = clamp(int(round(.22 / uTexel)), 2, 12); vec4 packedHere = texelFetch(uHeight, q, 0), s = texelFetch(uSkin, q, 0), m = masks(p); vec3 base = ground(p);
  float h = unpacked(packedHere.rgb), moss = s.x, gap = s.y * mix(1., .55, ss(.15, .6, uTexel)), pool = s.z, fill = s.w > .05 ? 1. : 0., tone = clamp((s.w - .1) / .9, 0., 1.); fill = clamp(s.w * 2.2, 0., 1.);
  vec2 lean2 = vec2(at(q + ivec2(1, 0)) - at(q - ivec2(1, 0)), at(q + ivec2(0, 1)) - at(q - ivec2(0, 1))) / (2. * uTexel);
  vec3 n = normalize(vec3(-lean2.x, 1., -lean2.y));
  vec2 lean3 = vec2(at(q + ivec2(hand, 0)) - at(q - ivec2(hand, 0)), at(q + ivec2(0, hand)) - at(q - ivec2(0, hand))) / (2. * float(hand) * uTexel); float level = normalize(mix(normalize(vec3(-lean3.x, 1., -lean3.y)), n, .25)).y;
  // shade between slabs and cushions: how high the surroundings stand in eight directions
  float seen = 0.; vec2 flat2 = mix(base.yz, lean2, .15);
  for (int d = 0; d < 8; d++) {
    float a = (float(d) + .5) * .7853982, t = 0.; vec2 e = vec2(cos(a), sin(a));
    for (int k = 0; k < 4; k++) { float r = k == 0 ? 2. : k == 1 ? 5. : k == 2 ? 11. : 22.; ivec2 o = ivec2(round(e * r)); float l = length(vec2(o)) * uTexel; t = max(t, (at(q + o) - h - dot(flat2, vec2(o)) * uTexel) / l - .06); }
    seen += .125 / (1. + t * t);
  }
  float v = gn(x / (foot * 3. + .4), z / (foot * 3. + .4), 303u), g1 = gn(x / .31, z / .31, 312u) * fit(.31, foot), g2 = gn(x / 3.3, z / 3.3, 315u) * fit(3.3, foot), g3 = gn(x / 1.2 + .6 * g1, z / .8, 316u) * fit(.8, foot);
  // rock
  vec3 rk = vec3(.0195, .0200, .0210) * max(.25, 1. + .45 * g1 + .40 * g2 + .35 * g3 + .35 * v);
  float side = ss(.80, .45, n.y), q1 = x * .8 + z * .6; vec3 fine = n;
  if (side > 0.) { // broken faces show the layers they are made of
    float lay = gn(h / .055 + .9 * gn(q1 / .7, h / .4, 341u), q1 / 1.9, 342u) * ss(.12, .04, foot), blk = gn(q1 / .24, h / .16, 343u) * ss(.4, .1, foot), big = gn(q1 / .9, h / .6, 344u), wide = gn((h + 3. * gn(x / 60., z / 60., 301u)) / 5.5, .2, 302u);
    rk *= max(.2, 1. + side * (.55 * lay + .60 * blk + .45 * big + .25 * wide)); fine = normalize(n + vec3(.8, 0., .6) * (side * .50 * gn(q1 / .13 + 7., h / .10, 345u) * ss(.2, .05, foot)) + vec3(0., side * .38 * lay, 0.));
  }
  float lichen = ss(.30, .46, gn(x / .42, z / .42, 313u) * .7 + .35 * gn(x / .1, z / .1, 314u) * ss(.2, .06, foot) + .15 * g2) * ss(.75, .92, n.y); rk += vec3(.030, .032, .027) * (lichen * .6); if (foot < .06) rk *= 1. + .45 * gn(x / .075, z / .06, 318u);
  float film = .55 * g2 + .35 * g3 + .35 * gn(x / 6.1, z / 6.1, 317u) + .18 * g1 - .30 * gap, wet = ss(.30, .40, film + .06 * v) * (.50 + .50 * ss(.32, .62, film)) * ss(.93, .975, level) + .16 * ss(-.1, .3, film);
  // moss
  float t = clamp(.34 + .62 * gn(x / 5.2, z / 5.2, 310u) + .35 * fit(.9, foot) * gn(x / .9, z / .9, 311u) + .5 * (1. - moss), 0., 1.), mo = moss * ss(.40, .62, n.y + .10 * v) * (1. - .8 * gap);
  vec3 c = mix(rk, mossColour(t, .9 * v) * .74, mo); float gloss = mix(.07 + .60 * wet, .03, mo) * (.8 + .35 * g1), open = 1. - .75 * gap;
  if (fill > 0.) { // gravel: every stone has its own grey; sand is black and finer
    vec3 gravel = mix(vec3(.030, .031, .032), vec3(.088, .087, .083), tone * tone) * (1. + .3 * v) * (1. + .20 * ss(.70, .92, m.z) * (1. - m.w)), sand = vec3(.024, .0245, .026) * (1. + .22 * v + .25 * g2); vec3 f = mix(gravel, sand, m.w);
    float damp = max(ss(.1, .5, film + .35 * m.w), ss(.55, .10, h + .10 * v) * m.w); c = mix(c, f * (1. - .35 * damp), fill * (1. - mo)); gloss = mix(gloss, .05 + .22 * damp + .30 * ss(.60, .06, h + .08 * g2) * m.w, fill);
  }
  if (pool > 0.) { c = mix(c, vec3(.010, .011, .011), pool); fine = normalize(mix(fine, vec3(0., 1., 0.), pool)); gloss = mix(gloss, 1.9, pool); open = mix(open, 1., pool); seen = mix(seen, 1., pool); }
  // under and beside the stones that lie here
  for (int i = 0; i < uCount; i++) { vec4 o = uStones[i]; float d = length(p - o.xy) / max(o.z, .01); if (d < 2.4) { float a = 1. - .82 * exp(-pow(max(d - .72, 0.) * 2.6, 1.4)) * min(1., o.w); open *= a; } }
  oColour = vec4(sqrt(clamp(c, 0., 1.)), clamp(gloss * .5, 0., 1.)); oShape = vec4(fine.x * .5 + .5, fine.z * .5 + .5, clamp(seen * open, 0., 1.), fill); oHeight = vec4(packedHere.rgb, mo);
}`;

const full = `#version 300 es
in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }`;

/** h: heights every half metre (Float32Array), masks: four bytes every metre. stones(x0, v0, x1, v1, wide): the big ones in a rectangle as [x, v, radius, height, …]. */
export function createMaps(renderer, h, masks, { size = 1024, stones = () => [] } = {}) {
  const base = new DataTexture(h, NX, NV, RedFormat, FloatType); base.minFilter = base.magFilter = NearestFilter; base.needsUpdate = true;
  const mask = new DataTexture(masks, 461, 761, RGBAFormat, UnsignedByteType); mask.minFilter = mask.magFilter = LinearFilter; mask.wrapS = mask.wrapT = ClampToEdgeWrapping; mask.needsUpdate = true;

  const maps = new WebGLArrayRenderTarget(size, size, SLOTS, { count: 3, depthBuffer: false, format: RGBAFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: Math.min(size < 1024 ? 2 : 4, renderer.capabilities.getMaxAnisotropy()) });
  for (const t of maps.textures) t.wrapR = ClampToEdgeWrapping; const heights = maps.textures[2]; heights.minFilter = heights.magFilter = NearestFilter; heights.anisotropy = 1;
  const wide = size + 2 * APRON, sketch = new WebGLRenderTarget(wide, wide, { count: 2, depthBuffer: false, format: RGBAFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter });

  const uFrom = { value: new Vector2() }, uTexel = { value: 1 }, common = { uBase: { value: base }, uMask: { value: mask }, uFrom, uTexel };
  const one = new RawShaderMaterial({ glslVersion: GLSL3, uniforms: common, vertexShader: full.slice(16), fragmentShader: first.slice(16), depthTest: false, depthWrite: false });
  const two = new RawShaderMaterial({ glslVersion: GLSL3, uniforms: { ...common, uHeight: { value: sketch.textures[0] }, uSkin: { value: sketch.textures[1] }, uShift: { value: new Vector2() }, uStones: { value: Array.from({ length: STONES }, () => new Vector4()) }, uCount: { value: 0 } }, vertexShader: full.slice(16), fragmentShader: second.slice(16), depthTest: false, depthWrite: false });
  two.uniforms.uShift.value = [0, 0];
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new Mesh(new PlaneGeometry(2, 2), one); quad.frustumCulled = false; scene.add(quad);
  const both = new Scene(); both.add(new Mesh(quad.geometry, one), new Mesh(quad.geometry, two)); const ready = renderer.compileAsync(both, camera); // long programs: the page goes on while they are translated

  // Slots: which piece of the ground each of the nine maps holds. The last one holds everything, coarsely, and stays.
  const texel = (l) => WIDE / size / 2 ** (LEVELS - 1 - l), slots = Array.from({ length: SLOTS }, () => ({ l: -1, i: 0, j: 0, row: -1, new_: 0, solid: 0, used: false })); // l: level, -1: empty; row: how far it is drawn, -1: whole
  const uWindow = { value: Array.from({ length: SLOTS }, () => new Vector4(0, 0, -1, 1)) }; // from fine to coarse: middle (x, v), half size inside which the map is right (below 0: not in use), full size
  const uSolid = { value: new Float32Array(SLOTS) }, uLayer = { value: new Int32Array(SLOTS) }, mod = (a, n) => ((a % n) + n) % n;
  let drawn = 0, base_ = 0;

  /** Draws the points i0 <= i < i1, j0 <= j < j1 of a level into a slot. */
  function paint(k_, l, i0, j0, i1, j1) {
    const s = texel(l), w = i1 - i0, d = j1 - j0; if (w <= 0 || d <= 0) return; drawn += w * d;
    uFrom.value.set(i0 - APRON, j0 - APRON); uTexel.value = s;
    quad.material = one; sketch.viewport.set(0, 0, w + 2 * APRON, d + 2 * APRON); sketch.scissor.copy(sketch.viewport); sketch.scissorTest = true; renderer.setRenderTarget(sketch); renderer.render(scene, camera);
    const near = stones(i0 * s, j0 * s, i1 * s, j1 * s, s), u = two.uniforms; u.uCount.value = Math.min(STONES, near.length / 4); for (let k = 0; k < u.uCount.value; k++) u.uStones.value[k].fromArray(near, k * 4);
    quad.material = two; maps.scissorTest = true;
    for (let a = i0; a < i1;) { const x = mod(a, size), n = Math.min(i1 - a, size - x);
      for (let b = j0; b < j1;) { const y = mod(b, size), m = Math.min(j1 - b, size - y); u.uShift.value = [a - i0 + APRON - x, b - j0 + APRON - y]; maps.viewport.set(x, y, n, m); maps.scissor.copy(maps.viewport); renderer.setRenderTarget(maps, k_); renderer.render(scene, camera); b += m; } a += n; }
  }

  /** Which pieces are wanted, from fine to coarse: the finest ones side by side, together as wide as the picture is at the nearest
      ground, the coarser ones around them. x, v: where the camera is, dx, dv: its direction; up: its height over the ground, flat: how
      far away the nearest ground is; across, fine: how wide the picture and a pixel are, per metre of distance. */
  const plan = Array.from({ length: SLOTS }, () => [0, 0, 0]), from = { x: 0, v: 0, dx: 0, dv: 1, up: 0, flat: 0, across: 1, fine: 0 }; let pieces = 0, upright = false; // plan: level, middle x, middle v
  const enough = (b, k) => { const s = texel(b) * size; return s * (b ? 1.76 : .92) >= from.across * Math.hypot(from.up, from.flat + .4 * s) * .8 * k && texel(b) * 2.2 >= from.fine * Math.hypot(from.up, from.flat) * k; };
  const at = (l, mx, mv) => { const p = plan[pieces++]; p[0] = l; p[1] = mx; p[2] = mv; };
  /** The pieces are squares along x and v, but the view may go anywhere between: the nearest ground in the picture, with both its
      corners, stays just inside, and from there they reach as far ahead as they can. Two of a size stand side by side along x, or along v (upright). */
  function put(l, half = 0, ahead = 0) {
    const s = texel(l) * size, ax = Math.abs(from.dx), av = Math.abs(from.dv), corner = Math.min(from.across * .5 * Math.hypot(from.up, from.flat), s * .2), wx = .43 * s + (upright ? 0 : half * s), wv = .43 * s + (upright ? half * s : 0);
    const a = Math.min(from.flat, s * 2) * .92 + s * ahead + Math.min((wx - av * corner) / Math.max(ax, 1e-3), (wv - ax * corner) / Math.max(av, 1e-3)), mx = from.x + from.dx * a, mv = from.v + from.dv * a, ox = upright ? 0 : half * s, ov = upright ? half * s : 0;
    if (half) at(l, mx - ox, mv - ov); at(l, mx + ox, mv + ov);
  }
  function arrange() {
    if (!enough(base_, .92) && base_ < 4 || base_ > 0 && enough(base_ - 1, 1.08)) { base_ = 0; while (base_ < 4 && !enough(base_, 1)) base_++; }
    const ax = Math.abs(from.dx), av = Math.abs(from.dv); if (upright ? av > ax * 1.25 : ax > av * 1.25) upright = !upright; pieces = 0;
    if (base_ === 0) { put(0); put(1, .42); put(2, .42); put(3); put(4); put(5); }
    else if (base_ === 1) { put(1, .42); put(2, .42); put(3, .42); put(4); put(5); }
    else if (base_ === 2) { put(2, .42); put(3, .42); put(3, 0, .82); put(4, .42); put(5); }
    else if (base_ === 3) { put(3, .42); put(3, 0, .82); put(4, .42); put(4, 0, .82); at(5, -30, 130); at(5, -30, 510); }
    else { for (const [mx, mv] of SPUR) at(4, mx, mv); at(5, -30, 130); at(5, -30, 510); } // from high above: the whole way at once
    at(LEVELS - 1, -30, 320);
  }
  /** Every piece looks for the slot that holds it already, or most of it; the others take what is left. */
  function assign() {
    for (const s of slots) s.used = false; const n = pieces - 1; for (let k = 0; k < n; k++) uLayer.value[k] = -1; uLayer.value[n] = SLOTS - 1; slots[SLOTS - 1].used = true;
    for (let k = 0; k < n; k++) { const [l, mx, mv] = plan[k], s = texel(l); let best = -1, near = 1e9; for (let q = 0; q < SLOTS - 1; q++) { const o = slots[q]; if (o.used || o.l !== l) continue; const d = Math.abs((o.i + size / 2) * s - mx) + Math.abs((o.j + size / 2) * s - mv); if (d < near) { near = d; best = q; } } if (best >= 0) { uLayer.value[k] = best; slots[best].used = true; } }
    for (let k = 0; k < n; k++) if (uLayer.value[k] < 0) { let q = 0; while (slots[q].used) q++; for (let e = q; e < SLOTS - 1; e++) if (!slots[e].used && slots[e].l < 0) { q = e; break; } uLayer.value[k] = q; slots[q].used = true; }
  }

  /** Moves the maps to where the camera looks (see arrange). dt: seconds since the last call, budget: how many points may be drawn now. */
  function follow(x, v, dx, dv, up, flat, across, fine, dt, budget) {
    from.x = x; from.v = v; from.dx = dx; from.dv = dv; from.up = up; from.flat = flat; from.across = across; from.fine = fine; arrange(); assign(); drawn = 0; let changed = false, late = 0; const target = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = false;
    for (let k = SLOTS - 1; k >= pieces; k--) uWindow.value[k].z = -1;
    for (let k = pieces - 1; k >= 0; k--) {
      const q = uLayer.value[k], slot = slots[q], [l, mx, mv] = plan[k], o = uWindow.value[k];
      const s = texel(l), snap = l === LEVELS - 1 ? 1 : 16; let i = Math.round((mx / s - size / 2) / snap) * snap, j = Math.round((mv / s - size / 2) / snap) * snap;
      if (slot.l !== l || slot.row < 0 && (Math.abs(i - slot.i) >= size || Math.abs(j - slot.j) >= size)) { slot.l = l; slot.i = i; slot.j = j; slot.row = 0; slot.solid = 0; }
      if (slot.row >= 0) { // a new piece: a few rows at a time
        while (slot.row < size && drawn < budget) { const n = Math.min(size - slot.row, budget > 1e8 ? size : 128); paint(q, l, slot.i, slot.j + slot.row, slot.i + size, slot.j + slot.row + n); slot.row += n; }
        if (slot.row < size) { o.z = -1; continue; } slot.row = -1; slot.new_ = 99; if (budget > 1e8) slot.solid = 1;
      }
      if ((i !== slot.i || j !== slot.j) && drawn < budget * .5) { // the strips that come into view
        const most = budget > 1e8 ? size : 128, ni = slot.i + Math.max(-most, Math.min(most, i - slot.i)), nj = slot.j + Math.max(-most, Math.min(most, j - slot.j));
        if (ni > slot.i) paint(q, l, slot.i + size, nj, ni + size, nj + size); else if (ni < slot.i) paint(q, l, ni, nj, slot.i, nj + size);
        const a = Math.max(ni, slot.i), b = Math.min(ni, slot.i) + size; if (nj > slot.j) paint(q, l, a, slot.j + size, b, nj + size); else if (nj < slot.j) paint(q, l, a, nj, b, slot.j);
        slot.new_ += Math.max(Math.abs(ni - slot.i), Math.abs(nj - slot.j)); slot.i = ni; slot.j = nj;
      }
      if (slot.new_ > 0) { changed = true; late = Math.max(late, slot.new_); }
      o.set((slot.i + size / 2) * s, (slot.j + size / 2) * s, (size / 2 - 40) * s, size * s); slot.solid = Math.min(1, slot.solid + dt / .35); uSolid.value[k] = slot.solid;
    }
    if (changed && late > 23) { // new points stand at the rim, where nobody looks yet: their smaller pictures can wait a little
      const gl = renderer.getContext(), { properties, state } = renderer; renderer.setRenderTarget(null); for (const s of slots) s.new_ = 0;
      for (const t of maps.textures.slice(0, 2)) { state.bindTexture(gl.TEXTURE_2D_ARRAY, properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } state.unbindTexture();
    }
    if (drawn || changed) renderer.setRenderTarget(target); renderer.autoClear = clear;
    return drawn;
  }
  return { ready, follow, uWindow, uSolid, uLayer, slots, plan, one, two, colour: maps.textures[0], shape: maps.textures[1], heights, base, mask, sketch, maps, texel, forget() { for (const s of slots) s.l = -1; }, dispose() { maps.dispose(); sketch.dispose(); base.dispose(); mask.dispose(); one.dispose(); two.dispose(); quad.geometry.dispose(); } };
}
