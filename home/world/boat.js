// The paper boat.
//
// Folded the way everyone learned as a child: two ends that rise, sides that lean out, and the
// peak of the hat it used to be, standing in the middle. Paper bends but never stretches, so every
// panel is a flat triangle or a piece of a cone. The handwriting is Xiao's own, lifted from a
// photograph of the real boat: the equation of a heart-shaped curve, over and over.
//
// Boat space is described in story.js (BOAT): keel at the origin, bow at -x, +y up.

import { BufferAttribute, BufferGeometry, Color, Group, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { BLOCKS, BOAT, KEPT, mix } from '../story.js';
import { NOISE_GLSL } from './look.js';

/** How brightly the lantern burns: alone at sea, and pulled up beside a fire. */
export const GLOW = { sea: 2.2, shore: 1 };

// ---------------------------------------------------------------------------------
// Folding

const WALL = 0.02; // the hull is several sheets deep
const KEEL = 1.1; // half the length of the keel
const OPEN = 0.2; // half the width of the opening under the peak
const BELLY = 0.046; // how far the cargo has pushed the sides out
const PAGE = 1.95; // width of one page of writing (a 2:1 texture)

/** The rim on the +z side, from the bow (-1) over the middle (0) to the stern (1). */
function rim(u) {
  const a = Math.abs(u);
  const lift = (u < 0 ? 0.4 : 0.36) * a ** 1.7;
  return new Vector3((u * BOAT.length) / 2, 0.43 + lift, (BOAT.beam / 2) * (1 - a ** 2.2));
}

const lerp = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
/** Distance from a point to the line through a and b, on the flat sheet. */
const toLine = ([x, y], [ax, ay], [bx, by]) => Math.abs((by - ay) * (x - ax) - (bx - ax) * (y - ay)) / Math.hypot(bx - ax, by - ay);

function foldBoat() {
  const out = { position: [], normal: [], uv: [], aFold: [], aSheet: [], aTone: [] };
  const index = [];

  /** Bend one panel. `at(i, j)` gives the point `p`, its place on the flat sheet and its distance to the folds. */
  function panel(cols, rows, facing, at) {
    const grid = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) grid.push({ ...at(i / cols, j / rows), n: new Vector3() });
    const faces = [];
    const e1 = new Vector3(), e2 = new Vector3(), whole = new Vector3();
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        for (const f of [[a, b, d], [a, d, c]]) {
          const [p, q, r] = f.map((k) => grid[k].p);
          e1.subVectors(q, p).cross(e2.subVectors(r, p));
          if (e1.length() < 1e-7) continue;
          for (const k of f) grid[k].n.add(e1);
          whole.add(e1);
          faces.push(f);
        }
      }
    }
    // Where a panel ends in a point, that point has one normal, or its inner sheet would fan out.
    const last = grid.slice(-(cols + 1));
    if (last[0].p.distanceTo(last[cols].p) < 1e-6) {
      const n = last.reduce((sum, g) => sum.add(g.n), new Vector3());
      for (const g of last) g.n.copy(n);
    }
    const sign = Math.sign(whole.dot(facing));
    for (const g of grid) g.n.normalize().multiplyScalar(sign);
    return { grid, faces: sign > 0 ? faces : faces.map(([a, b, c]) => [a, c, b]), cols, rows };
  }

  function vertex(p, n, uv, fold, sheet, tone = 1) {
    out.position.push(p.x, p.y, p.z);
    out.normal.push(n.x, n.y, n.z);
    out.uv.push(uv[0] / PAGE, uv[1] / (PAGE / 2));
    out.aFold.push(...fold);
    out.aSheet.push(sheet);
    out.aTone.push(tone);
    return out.aSheet.length - 1;
  }

  /** Lay a panel down. `depth` moves it along its normal, `back` shows its other side. */
  function lay({ grid, faces }, { sheet, tone, depth = 0, back = false, write = (flat) => flat }) {
    const first = out.aSheet.length;
    for (const g of grid) vertex(g.p.clone().addScaledVector(g.n, depth), back ? g.n.clone().negate() : g.n, write(g.flat), g.fold, sheet, tone);
    for (const [a, b, c] of faces) index.push(first + a, first + (back ? c : b), first + (back ? b : c));
  }

  /** A folded edge: a half-round strip between two rows of points. */
  function hem(from, to, away, steps = 3) {
    const first = out.aSheet.length;
    from.forEach((a, i) => {
      const b = to[i];
      const middle = a.p.clone().add(b.p).multiplyScalar(0.5);
      const across = a.p.clone().sub(b.p).multiplyScalar(0.5);
      const top = away(i).clone().setLength(across.length());
      for (let k = 0; k <= steps; k++) {
        const t = (k / steps) * Math.PI;
        const n = across.clone().multiplyScalar(Math.cos(t)).addScaledVector(top, Math.sin(t));
        vertex(middle.clone().add(n), n.normalize(), a.flat, [1, 1, 1, 1], 2);
      }
    });
    const w = steps + 1;
    const e1 = new Vector3(), e2 = new Vector3(), n = new Vector3();
    const P = (k) => new Vector3().fromArray(out.position, k * 3);
    for (let i = 0; i < from.length - 1; i++) {
      for (let k = 0; k < steps; k++) {
        const a = first + i * w + k, b = a + 1, c = a + w, d = c + 1;
        const face = e1.subVectors(P(b), P(a)).cross(e2.subVectors(P(d), P(a))).dot(n.fromArray(out.normal, a * 3)) >= 0;
        if (face) index.push(a, b, d, a, d, c); else index.push(a, d, b, a, c, d);
      }
    }
  }

  // The hull's side as it lies flat: the rim is the line y = 0 and the keel hangs below it.
  const along = [0];
  const STEPS = 56;
  for (let i = 1; i <= STEPS; i++) along.push(along[i - 1] + rim(i / STEPS).distanceTo(rim((i - 1) / STEPS)));
  const length = (u) => Math.sign(u) * along[Math.round(Math.abs(u) * STEPS)];
  const middle = rim(0), end = new Vector3(KEEL, 0, 0), foot = new Vector3(0, 0, OPEN);
  const S = along[STEPS], toMiddle = end.distanceToSquared(middle), toTip = end.distanceToSquared(rim(1));
  const s = (toMiddle - toTip + S * S) / (2 * S);
  const flatEnd = [s, -Math.sqrt(toMiddle - s * s)], flatFoot = [0, -middle.distanceTo(foot)];

  // Inside, the writing turns with the folds: upside down on one half, sideways on the other.
  const inside = (e) => (e < 0 ? ([x, y]) => [-x + 0.3, -y] : ([x, y]) => [y + 1.1, -x]);

  const bulge = (p, much) => { p.z += much * BELLY; p.y -= much * BELLY * 0.5; };

  for (const side of [1, -1]) {
    const facing = new Vector3(0, -0.4, side);
    const mirror = (p) => p.setZ(p.z * side);
    for (const e of [-1, 1]) {
      const C = [e * flatEnd[0], flatEnd[1]];
      const M = [0, 0], F = flatFoot, L = [e * S, 0];
      const keel = new Vector3(e * KEEL, 0, 0);

      // From the end of the keel up to the rim: a cone, because the rim is a curve.
      const wing = panel(14, 5, facing.clone().setX(e * 0.8), (i, j) => {
        const u = e * (1 - i);
        const flat = lerp(C, [length(u), 0], j);
        const p = keel.clone().lerp(rim(u), j);
        p.z += 0.007 * (1 - j * (1 - Math.abs(u))); // the two sides are folded around each other at the stem
        bulge(p, Math.sin(j * Math.PI) * (1 - Math.abs(u)) ** 0.7);
        return { p: mirror(p), flat, fold: [toLine(flat, C, M), 9, toLine(flat, C, L), -flat[1]] };
      });
      // From the keel up to the middle of the rim: a triangle.
      const flank = panel(7, 6, facing, (i, j) => {
        const base = keel.clone().lerp(foot, i);
        const flat = lerp(lerp(C, F, i), M, j);
        const p = base.lerp(middle, j);
        p.z += 0.007 * (1 - i) * (1 - j);
        bulge(p, Math.sin(j * Math.PI));
        return { p: mirror(p), flat, fold: [toLine(flat, C, M), toLine(flat, M, F), toLine(flat, C, F), -flat[1]] };
      });
      for (const [part, tone] of [[wing, e < 0 ? 0.86 : 0.7], [flank, e < 0 ? 1.1 : 0.96]]) {
        lay(part, { sheet: 0, tone });
        lay(part, { sheet: 1, tone: 1.9 - tone, depth: -WALL, back: true, write: inside(e) });
      }

      // The rim is folded over, the stem is folded around.
      const row = wing.grid.slice(-(wing.cols + 1));
      const inner = row.map((g) => ({ ...g, p: g.p.clone().addScaledVector(g.n, -WALL) }));
      hem(row, inner, (i) => row[i].p.clone().sub(mirror(keel.clone())));
      if (side > 0) {
        const stem = [];
        for (let j = 0; j <= wing.rows; j++) stem.push(wing.grid[j * (wing.cols + 1)]);
        const other = stem.map((g) => ({ ...g, p: g.p.clone().setZ(-g.p.z) }));
        hem(stem, other, () => new Vector3(e * 0.8, -0.6, 0), 2);
      }

      // The peak: what is left of the paper hat.
      const T = new Vector3(0.012, BOAT.height, 0.004);
      const corner = new Vector3(e * (KEEL - 0.06), 0.02, 0), belly = new Vector3(0, 0.02, OPEN - 0.02);
      const slope = [0, -corner.distanceTo(T)], ridge = [e * 0.62, -Math.sqrt(belly.distanceToSquared(T) - 0.62 * 0.62 * 0.3)];
      const sail = panel(5, 6, new Vector3(e * 0.2, 0.2, side), (i, j) => {
        const p = corner.clone().lerp(belly, i).lerp(T, j);
        const give = Math.sin(i * Math.PI) * Math.sin(j * Math.PI) * 0.014;
        p.z += give + 0.006;
        const flat = lerp(lerp(slope, ridge, i), [0, 0], j);
        return { p: mirror(p), flat, fold: [9, toLine(flat, [0, 0], ridge), toLine(flat, [0, 0], slope), 9] };
      });
      lay(sail, { sheet: 1, tone: e < 0 ? 1.06 : 0.82, write: e < 0 ? ([x, y]) => [x + 0.2 * side, y + 0.35] : ([x, y]) => [y + 0.7, -x + 0.4 * side] });
      if (side > 0) {
        const edge = [];
        for (let j = 0; j <= sail.rows; j++) edge.push(sail.grid[j * (sail.cols + 1)]);
        hem(edge, edge.map((g) => ({ ...g, p: g.p.clone().setZ(-g.p.z) })), () => new Vector3(e, 0.8, 0), 2);
      }

      // The underside, closed so that no light falls out.
      const bottom = panel(4, 1, new Vector3(0, -1, 0), (i, j) => {
        const p = keel.clone().lerp(foot, i);
        p.z = (p.z + 0.007) * j;
        return { p: mirror(p), flat: [p.x, p.z], fold: [9, p.z, 9, 9] };
      });
      lay(bottom, { sheet: 0, tone: 0.9 });
    }
  }

  const geometry = new BufferGeometry();
  const size = { position: 3, normal: 3, uv: 2, aFold: 4, aSheet: 1, aTone: 1 };
  for (const name in out) geometry.setAttribute(name, new BufferAttribute(new Float32Array(out[name]), size[name]));
  geometry.setIndex(index);
  return geometry;
}

// ---------------------------------------------------------------------------------
// Paper

const VERTEX_HEAD = /* glsl */ `#include <common>
attribute vec4 aFold;
attribute float aSheet, aTone;
varying vec4 vFold;
varying float vSheet, vTone;
varying vec2 vPage;
varying vec3 vBoat, vFacing;
uniform vec3 uSunLightDir;`;

const VERTEX_BODY = /* glsl */ `#include <begin_vertex>
vFold = aFold; vSheet = aSheet; vTone = aTone; vPage = uv; vBoat = position; vFacing = normal;`;

// Light comes through paper, so ask for the shadow on whichever side the sun is.
const VERTEX_SHADOW = /* glsl */ `
transformedNormal *= dot(inverseTransformDirection(transformedNormal, viewMatrix), uSunLightDir) < 0.0 ? -1.0 : 1.0;
#include <shadowmap_vertex>`;

const FRAGMENT_HEAD = /* glsl */ `#include <common>
varying vec4 vFold;       // distance to: a fold, a fold, the border, the rim
varying float vSheet;     // 0 outside of the hull, 1 what faces the lamp, 2 a folded edge
varying float vTone;      // every panel turns to the light a little differently
varying vec2 vPage;
varying vec3 vBoat, vFacing;
uniform sampler2D uWriting;
uniform vec3 uInk;
uniform float uLamp, uLantern;
const vec2 PAGE = vec2(${PAGE.toFixed(2)}, ${(PAGE / 2).toFixed(3)});
${NOISE_GLSL}
/** A thin line at distance d. Never thinner than a pixel: far away it fades instead. */
float line(float d, float width) {
  float w = max(width, fwidth(d));
  return width / w * exp(-d * d / (w * w));
}`;

const FRAGMENT_COLOR = /* glsl */ `#include <color_fragment>
bool outside = vSheet < 0.5, edge = vSheet > 1.5;
float ink = edge ? 0.0 : smoothstep(0.08, 0.95, texture2D(uWriting, vPage).r);
float fibre = fbm(vPage * vec2(30.0, 15.0));
float fold = edge ? 0.0 : max(line(vFold.x, 0.01), line(vFold.y, 0.01));
float worn = edge ? 0.0 : max(line(vFold.x, 0.05), line(vFold.y, 0.05));
float border = edge ? 0.0 : line(vFold.z, 0.012);
diffuseColor.rgb *= (0.94 + 0.1 * fibre) * (0.4 + 0.6 * vTone) * (1.0 - 0.3 * fold);
diffuseColor.rgb *= 1.0 - 0.6 * min(uLantern, 1.0); // exposed for the lamp, not for the fire
diffuseColor.rgb = mix(diffuseColor.rgb, uInk, ink * (outside ? 0.86 : 0.96));`;

// Folds are grooves, and the paper between them is never quite flat.
const FRAGMENT_RELIEF = /* glsl */ `#include <normal_fragment_maps>
{
  float height = 0.012 * fbm(vPage * vec2(7.0, 3.5) + 3.0) - 0.005 * fold - 0.004 * worn;
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
  float det = dot(dx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dFdx(height) * r1 + dFdy(height) * r2));
}`;

const FRAGMENT_GLOW = /* glsl */ `#include <emissivemap_fragment>
{
  // a soft row of light lying low in the hull
  vec3 to = vec3(clamp(vBoat.x, -0.8, 0.8), 0.2, 0.0) - vBoat;
  float d2 = dot(to, to);
  float facing = abs(dot(normalize(vFacing), to)) / sqrt(d2 + 0.006);
  float lit = (0.25 + 0.75 * facing) / (1.0 + 7.0 * d2) + 0.04; // and what bounces around in it
  if (outside) {
    // Seen through the paper. The rim is folded over on the inside, so that band is two sheets
    // deep, and the writing on the inside shows as a shadow.
    float sheets = 1.0 + 0.9 * (1.0 - smoothstep(0.236, 0.25, vFold.w));
    vec2 flat_ = vPage * PAGE;
    vec2 behind = vBoat.x < 0.0 ? vec2(0.3 - flat_.x, -flat_.y) : vec2(flat_.y + 1.1, -flat_.x);
    lit *= pow(0.6, sheets) * 1.6;
    lit *= 0.72 + 0.56 * fibre;
    lit *= 1.0 - 0.5 * fold - 0.16 * worn - 0.3 * border - 0.42 * texture2D(uWriting, behind / PAGE, 1.5).r;
  } else if (edge) {
    lit = 0.1 + 0.55 * lit;
  } else {
    lit *= (1.0 - 0.45 * fold - 0.12 * worn) * (0.9 + 0.2 * fibre);
  }
  lit *= vTone;
  // the further the light had to wander through the paper, the warmer it gets
  vec3 light = mix(vec3(1.0, 0.68, 0.38), vec3(1.0, 0.88, 0.70), smoothstep(0.0, 0.55, lit)) * lit;
  light *= 1.0 - ink * vec3(0.95, 0.92, 0.88);
  totalEmissiveRadiance += light * uLamp * uLantern;
}`;

/** Lambert light that also comes through from the other side, for thin things: paper, cloth. */
export const THROUGH_GLSL = /* glsl */ `#include <lights_lambert_pars_fragment>
#ifdef USE_SHADOWMAP
const vec3 THROUGH = vec3(0.42, 0.34, 0.26);
#else
const vec3 THROUGH = vec3(0.24, 0.19, 0.14); // stands in for the shade of the sheet behind
#endif
void litThrough(const in IncidentLight light, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) {
  RE_Direct_Lambert(light, p, n, v, c, m, r);
  r.directDiffuse += light.color * saturate(-dot(n, light.direction)) * THROUGH * BRDF_Lambert(m.diffuseColor);
}
#undef RE_Direct
#define RE_Direct litThrough`;

// A lamp carries further through haze than a lit surface does.
const FRAGMENT_FOG = /* glsl */ `
#ifdef USE_FOG
  float haze = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze * (1.0 - 0.6 * min(uLantern, 1.0)));
#endif`;

let folded = null;

/**
 * One paper boat in boat space.
 * @returns {{ object: Mesh, uniforms: object, glow(amount: number): void }} glow: 0 plain paper … 1 a lantern
 */
export function createPaperBoat({ env, look, load }) {
  folded ??= foldBoat();
  const writing = load.texture('/home/handwriting.webp', { srgb: false, repeat: true });
  writing.generateMipmaps = true;
  writing.minFilter = LinearMipmapLinearFilter;
  writing.anisotropy = 8;

  const uniforms = {
    uSunLightDir: env.uniforms.uSunLightDir,
    uWriting: { value: writing },
    uInk: { value: new Color('#0f1830') },
    uLamp: { value: 2.7 },
    uLantern: { value: 1 },
  };
  const material = new MeshLambertMaterial({ color: look.PAINT.petal });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_HEAD)
      .replace('#include <begin_vertex>', VERTEX_BODY)
      .replace('#include <shadowmap_vertex>', VERTEX_SHADOW);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', FRAGMENT_COLOR)
      .replace('#include <normal_fragment_maps>', FRAGMENT_RELIEF)
      .replace('#include <emissivemap_fragment>', FRAGMENT_GLOW)
      .replace('#include <lights_lambert_pars_fragment>', THROUGH_GLSL)
      .replace('#include <fog_fragment>', FRAGMENT_FOG);
  };
  material.customProgramCacheKey = () => 'paper';

  const object = new Mesh(folded, material);
  object.castShadow = object.receiveShadow = true;
  return { object, uniforms, glow(amount) { uniforms.uLantern.value = amount; } };
}

/** The boat that sails in, until resin sets around it and it becomes the seventh block. */
export function create(ctx) {
  const boat = createPaperBoat(ctx);
  const object = new Group();
  object.add(boat.object);
  return {
    object,
    update({ boat: { cast, sailing }, blocks, t }) {
      // The seventh block is around the boat from the start, and lifts off a moment before the
      // boat is swapped for it. Riding along with the block keeps the two in the same place.
      const { pos, quat, scale } = blocks[BLOCKS - 1];
      object.visible = !cast;
      object.position.set(0, KEPT.y * scale, 0).applyQuaternion(quat).add(pos);
      object.quaternion.copy(quat);
      object.scale.setScalar(KEPT.scale * scale);
      boat.glow(mix(GLOW.shore, GLOW.sea, sailing) * (1 + 0.04 * Math.sin(t * 0.9) + 0.02 * Math.sin(t * 2.3)));
    },
  };
}
