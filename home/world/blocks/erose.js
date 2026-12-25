// Block 6: Eternal Love. A rose folded from a sheet of handwritten Python, the program that
// draws a rose, cast in clear resin. Behind it a square of torn linen with Xiao's seal, as on the
// real one. The writing (public/home/rose-code.webp, white is ink) was drawn by a script.
//
// Every petal is a strip of flat panels whose rim turns over along a fold. The light that finds
// its way between the petals is worked out beforehand: rose-light.webp says for each point of the
// paper how open it is to three sides (red the front, green and blue the back). Its upper half is
// the written side of the paper, its lower half the blank one. Change a petal and it no longer fits.

import { BufferAttribute, BufferGeometry, DoubleSide, Group, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { BLOCK, mix } from '../../story.js';
import { NOISE_GLSL, seeded } from '../look.js';
import { CAST_GLSL, CAST_UNIFORMS, WALLS_FRAGMENT, WALLS_VERTEX, castOnce, createResin, seenThroughWalls } from '../resin.js';

const LINEN = { z: -0.31, y: -0.05, half: 0.19 };

// ---------------------------------------------------------------------------------
// Folding

/**
 * The petals from the bud outwards. `foot`, `belly`, `rim`: [radius, height]; `corner`: how far
 * the free corner sticks out and how much both corners hang. A petal has a wide panel in the
 * middle and a narrow one, `side` radians wide, at either end; the last one lies exactly over the
 * first of the next petal, so they never cross. `folds`: for each petal, how much of the rim is
 * turned over at its four creases, 0 to 1. The outermost petals are narrower (`wide`: their middle
 * panel) and do not touch, so each can fall `open` as far as it likes.
 */
const LAYERS = [
  { side: 0.75, turn: 0.75, foot: [0.02, -0.04], belly: [0.124, 0.105], rim: [0.094, 0.194], corner: [0.004, -0.03], folds: [[0, 0.08, 0.44, 0.2], [0, 0.34, 0.1, 0.3], [0, 0.16, 0.4, 0]] },
  { side: 0.5, turn: -0.35, foot: [0.02, -0.16], belly: [0.154, 0.03], rim: [0.17, 0.14], corner: [0.002, -0.02], folds: [[0, 0.34, 0.12, 0], [0, 0.06, 0.42, 0.4], [0, 0.2, 0.3, 0.1], [0, 0.4, 0.06, 0.3]] },
  { side: 0.32, turn: 0.02, foot: [0.025, -0.25], belly: [0.202, -0.06], rim: [0.222, 0.086], corner: [0.012, -0.026], folds: [[0, 0.04, 0.46, 0.24], [0, 0.4, 0.06, 0.5], [0, 0.12, 0.38, 0], [0, 0.44, 0.1, 0.4], [0, 0.05, 0.3, 0.6]] },
  { side: 0.34, wide: 0.5, turn: -0.62, foot: [0.05, -0.29], belly: [0.206, -0.2], rim: [0.24, -0.05], corner: [0.012, -0.02], open: [0.1, 0.8, 0.35, 1, 0.55], folds: [[0, 0.06, 0.58, 0.14], [0.5, 0.1, 0, 0.3], [0, 0.1, 0.42, 0.3], [0.2, 0.5, 0.1, 0], [0, 0.08, 0.4, 0.62]] },
];
const OPEN = { belly: [0.19, -0.262], rim: [0.262, -0.165] }; // a petal that has fallen open all the way

const CUT = 1, FOLD = 2; // what an edge is: cut paper or a crease
const TILES = [5, 4]; // the paper laid out flat in rose-light.webp, one tile per strip

const polar = (angle, r, y) => new Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);

function createPaper(random) {
  const data = { position: [], normal: [], uv: [], aInk: [], aCut: [], aFold: [] };
  let tile = 0;

  const u = new Vector3(), w = new Vector3();
  const cross = (a, b, c) => new Vector3().crossVectors(u.subVectors(b.at, a.at), w.subVectors(c.at, a.at));

  /**
   * A flat piece of paper. Corners are { at, paper: Vector2, normal? }; edges[i] runs from corner i
   * to the next. A corner with a normal of its own is bent softly rather than creased.
   */
  function facet(corners, edges, place) {
    const keep = corners.map((c, i) => c.at.distanceToSquared(corners[(i + 1) % corners.length].at) > 1e-8);
    corners = corners.filter((_, i) => keep[i]);
    edges = edges.filter((_, i) => keep[i]);
    const whole = new Vector3();
    for (let i = 1; i < corners.length - 1; i++) whole.add(cross(corners[0], corners[i], corners[i + 1]));
    whole.normalize();

    for (let i = 1; i < corners.length - 1; i++) {
      const tri = [corners[0], corners[i], corners[i + 1]];
      const area = cross(...tri), flat = area.clone().normalize().lerp(whole, 0.5).normalize();
      const opposite = [edges[i], i + 2 === corners.length ? edges[i + 1] : 0, i === 1 ? edges[0] : 0];
      const height = tri.map((_, k) => area.length() / tri[(k + 1) % 3].at.distanceTo(tri[(k + 2) % 3].at));
      tri.forEach((corner, k) => {
        data.position.push(...corner.at);
        data.normal.push(...(corner.normal ?? flat));
        const { uv, ink } = place(corner.paper);
        data.uv.push(uv.x, uv.y);
        data.aInk.push(...ink);
        // distance to each edge of the triangle that is cut or folded, for the thin light lines
        for (const [name, kind] of [['aCut', CUT], ['aFold', FOLD]]) data[name].push(...opposite.map((e, j) => (e !== kind ? 1 : j === k ? height[k] : 0)));
      });
    }
  }

  return {
    /**
     * A strip of paper. columns: [{ foot, belly, rim }] from left to right, seen from outside.
     * folds: the part of the rim that turns over in each column; bend: how far it turns, in radians.
     */
    strip(columns, folds, bend) {
      const last = columns.length - 1;
      // the paper before it was folded: along the strip and up
      const along = (key) => {
        const s = [0];
        for (let c = 1; c <= last; c++) s.push(s[c - 1] + columns[c][key].distanceTo(columns[c - 1][key]));
        return s.map((v) => v - s[last] / 2);
      };
      const [sFoot, sBelly, sRim] = [along('foot'), along('belly'), along('rim')];
      const low = columns.reduce((sum, c) => sum + c.foot.distanceTo(c.belly), 0) / columns.length;
      const high = low + columns.reduce((sum, c) => sum + c.belly.distanceTo(c.rim), 0) / columns.length;

      const crease = columns.map(({ belly, rim }, c) => rim.clone().lerp(belly, folds[c]));
      const rows = columns.map(({ foot, belly, rim }, c) => {
        const tip = crease[c].clone();
        if (folds[c] > 0) {
          const axis = crease[Math.min(c + 1, last)].clone().sub(crease[Math.max(c - 1, 0)]).normalize();
          tip.add(rim.clone().sub(crease[c]).applyAxisAngle(axis, bend * (0.96 + 0.08 * random())));
        }
        return [
          { at: foot, paper: new Vector2(sFoot[c], 0) },
          { at: belly, paper: new Vector2(sBelly[c], low) },
          { at: crease[c], paper: new Vector2(sRim[c], high).lerp(new Vector2(sBelly[c], low), folds[c]) },
          { at: tip, paper: new Vector2(sRim[c], high) },
        ];
      });

      const wide = Math.max(-sFoot[0], -sBelly[0], -sRim[0]) * 2;
      const column = tile % TILES[0], line = Math.floor(tile / TILES[0]);
      tile++;
      const angle = random() * Math.PI * 2, shift = new Vector2(random(), random());
      const place = (paper) => {
        const ink = paper.clone().rotateAround(new Vector2(), angle).multiplyScalar(1.15).add(shift);
        return {
          uv: new Vector2((column + 0.03 + 0.94 * (paper.x / wide + 0.5)) / TILES[0], 0.5 + (line + 0.03 + 0.94 * (paper.y / high)) / TILES[1] / 2),
          ink: [ink.x, ink.y],
        };
      };
      for (let c = 0; c < last; c++) {
        const left = c === 0 ? CUT : FOLD, right = c + 1 === last ? CUT : FOLD;
        const turned = folds[c] + folds[c + 1] > 0;
        const [[a, b, d], [e, f, g]] = [rows[c], rows[c + 1]];
        const bent = cross(a, e, f).normalize().add(cross(b, f, g).add(cross(b, g, d)).normalize()).normalize(); // across the belly
        for (let r = 0; r < (turned ? 3 : 2); r++) {
          const below = r === 0 ? CUT : r === 1 ? 0 : FOLD, above = r === 0 ? 0 : r === 1 && turned ? FOLD : CUT;
          const corners = [rows[c][r], rows[c + 1][r], rows[c + 1][r + 1], rows[c][r + 1]];
          facet(corners.map((p) => (p === b || p === f ? { ...p, normal: bent } : p)), [below, right, above, left], place);
        }
      }
    },
    build() {
      const g = new BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aInk', 2], ['aCut', 3], ['aFold', 3]]) g.setAttribute(name, new BufferAttribute(new Float32Array(data[name]), size));
      return g;
    },
  };
}

export function foldRose() {
  const random = seeded(26);
  const paper = createPaper(random);
  const off = (range) => (random() * 2 - 1) * range;

  // the heart: two strips wound into each other
  for (let arm = 0; arm < 2; arm++) {
    const columns = Array.from({ length: 11 }, (_, j) => {
      const a = arm * Math.PI + j * 1.12 + off(0.12), r = 0.008 + 0.0062 * j + off(0.0012), y = 0.128 + 0.0036 * j + off(0.006);
      return { foot: polar(a, r * 0.8, 0.03), belly: polar(a, r, y - 0.03), rim: polar(a, r + 0.004, y) };
    });
    paper.strip(columns, columns.map((_, j) => (j ? 0.3 + off(0.1) : 0)), 1.9);
  }

  for (const { turn, side, wide, foot, corner, open, folds, ...shut } of LAYERS) {
    const apart = (Math.PI * 2) / folds.length, half = (wide ?? apart - side) / 2;
    folds.forEach((fold, i) => {
      const middle = turn + i * apart + off(0.05), tall = off(0.012), lean = off(open ? 0.05 : 0.016);
      const [belly, rim] = ['belly', 'rim'].map((key) => (open ? shut[key].map((v, k) => mix(v, OPEN[key][k], open[i])) : shut[key]));
      // winds from inside the petal before it to outside the next
      const columns = [[-half - side, 0.9], [-half, 0.96], [half, 1.02], [half + side, 1.08]].map(([angle, out], c) => {
        const at = ([r, y], loose) => polar(middle + angle + off(0.03), r * out + off(0.002), y + (tall + lean * angle + off(0.006)) * loose);
        const end = [c === 3 || (open && c === 0) ? corner[0] : 0, c === 0 || c === 3 ? corner[1] : 0];
        return { foot: at(foot, 0), belly: at(belly, 0), rim: at([rim[0] + end[0], rim[1] + end[1]], 1) };
      });
      paper.strip(columns, fold, 2.72 + off(0.18));
    });
  }
  return paper.build();
}

// ---------------------------------------------------------------------------------
// Looking

const VERTEX = /* glsl */ `
attribute vec2 aInk;
attribute vec3 aCut, aFold;
uniform mat3 uTurn; // the rose's own turning inside the block
varying vec3 vLocal, vWorld, vNormalWorld, vCut, vFold;
varying vec2 vUv, vInk;
${WALLS_VERTEX}
void main() {
  vLocal = position;
  vUv = uv;
  vInk = aInk;
  vCut = aCut;
  vFold = aFold;
  vec3 p = uTurn * position;
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
  vNormalWorld = mat3(modelMatrix) * uTurn * normal;
  gl_Position = throughWall(p);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vLocal, vWorld, vNormalWorld, vCut, vFold;
varying vec2 vUv, vInk;
uniform mat3 uTurn;
uniform sampler2D uCode, uLight;
uniform float uTime, uFocus;
${CAST_UNIFORMS}
${NOISE_GLSL}
${CAST_GLSL}
${WALLS_FRAGMENT}

/** How much of the light from direction d (rose space) gets in between the petals. */
float reaches(vec3 open, vec3 d) {
  vec3 w = max(0.5 + vec3(d.z, dot(d.xz, vec2(-0.866, -0.5)), dot(d.xz, vec2(0.866, -0.5))), 0.0);
  w *= w;
  return dot(open, w) / (w.x + w.y + w.z);
}

/** lightInside from resin.js, one light at a time, each shaded by the other petals. */
vec3 lightBetween(vec3 p, vec3 n, vec3 axis, vec3 open, mat3 turn) {
  vec3 c = mix(uHemiGround, uHemiSky, n.y * 0.5 + 0.5) * (open.r + open.g + open.b) * 0.45;
  c += 1.3 * uMoonLight * max(dot(n, uMoonDir), 0.0) * reaches(open, uMoonDir * turn);
  c += uSunLight * max(dot(n, uSunLightDir), 0.0) * reaches(open, uSunLightDir * turn);
  vec3 f = normalize(uFireLightPos - p);
  float fire = fireAt(p, n).r * reaches(open, f * turn) + fireAt(p, reflect(n, axis)).r * 0.28 * reaches(open, reflect(f, axis) * turn);
  fire /= 1.0 + 0.5 * fire; // keeps some shape right next to the flames
  return c * 0.31831 + fire * vec3(0.95, 0.46, 0.22); // paler than on sand, or the paper would turn to leather
}

void main() {
  float shown = cutToWall();
  mat3 block = blockAxes(), turn = block * uTurn;
  float pixel = length(fwidth(vLocal)) * 0.7;
  bool written = facing();
  vec3 n = normalize(vNormalWorld);
  // paper that has been folded, unfolded and folded again is never quite flat
  vec3 q = vLocal * 24.0;
  n = normalize(n + turn * (vec3(vnoise(q), vnoise(q + 17.0), vnoise(q + 31.0)) - 0.5) * 0.22);
  if (!written) n = -n;

  vec3 upper = texture2D(uLight, vUv).rgb, lower = texture2D(uLight, vUv - vec2(0.0, 0.5)).rgb;
  upper = pow(upper, vec3(3.4)); // stored as square roots, and a little deeper than life
  lower = pow(lower, vec3(3.4));
  vec3 off = lightBetween(vWorld, n, block[2], written ? upper : lower, turn);
  vec3 through = lightBetween(vWorld, -n, block[2], written ? lower : upper, turn);

  // the resin has soaked the paper unevenly; where it is wet through, it is darker and lets more light pass
  float wet = smoothstep(0.38, 0.62, fbm(vLocal * 10.0));
  vec3 paper = mix(vec3(0.76, 0.79, 0.88), vec3(0.33, 0.42, 0.6), wet);
  paper *= 0.94 + 0.12 * vnoise(vInk * 260.0);
  float ink = texture2D(uCode, vInk).r * mix(0.45, 1.0, smoothstep(0.3, 0.6, vnoise(vLocal * 8.0 + 5.0))); // some of it washed out
  ink *= mix(1.0, 0.55, smoothstep(0.002, 0.0075, pixel)); // from afar writing is a tone, and must not look like dirt
  float seen = ink * (written ? 0.86 : 0.16);

  vec3 c = paper * (off + through * vec3(0.62, 0.52, 0.42) * (0.8 + 0.8 * wet) * (1.0 - 0.75 * ink));
  // with the sun behind it the rose glows where there are only a few petals in the way
  vec3 view = normalize(vWorld - cameraPosition), ray = view * turn;
  float miss = abs(vLocal.x * ray.z - vLocal.z * ray.x) / length(ray.xz);
  float petals = 4.0 * (1.0 - smoothstep(0.02, 0.25, miss)) * (1.0 - smoothstep(-0.12, 0.24, vLocal.y));
  c += paper * uSunLight * lowSun() * vec3(0.17, 0.135, 0.09) * pow(max(dot(view, uSunLightDir), 0.0), 6.0) * exp(-petals) * (1.0 - 0.75 * ink);
  c = mix(c, vec3(0.03, 0.036, 0.055) * (off + 0.1), seen);

  // creases are worn pale; a cut edge shows how thick the paper is
  float cut = min(vCut.x, min(vCut.y, vCut.z)), fold = min(vFold.x, min(vFold.y, vFold.z));
  float worn = (1.0 - smoothstep(0.0, max(0.0022, pixel * 1.5), fold)) * min(0.0022 / pixel, 1.0);
  float edge = (1.0 - smoothstep(0.0006, max(0.0018, pixel * 1.5), cut)) * min(0.0018 / pixel, 1.0);
  c *= 1.0 + 0.22 * worn * (0.4 + vnoise(vLocal * 60.0));
  c = mix(c, paper * (off + through) * 1.25, edge * 0.8);

  // the program runs: one line lights up after another
  float line = floor(vInk.y * 16.0), since = mod(uTime * 0.9 - (15.0 - mod(line, 16.0)), 16.0);
  float lit = smoothstep(0.0, 0.35, since) * exp(-since * 0.9) * uFocus;
  float halo = texture2D(uCode, vInk, 3.5).r;
  c += vec3(1.0, 0.36, 0.09) * lit * (ink * 0.8 + halo * 0.35) * (written ? 1.0 : 0.35);
  gl_FragColor = vec4(c, shown);
}`;

const LINEN_VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
${WALLS_VERTEX}
void main() {
  vUv = uv;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = throughWall(position);
}`;

const LINEN_FRAGMENT = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
uniform sampler2D uSeal;
${CAST_UNIFORMS}
${CAST_GLSL}
${WALLS_FRAGMENT}
void main() {
  float shown = cutToWall();
  vec4 linen = texture2D(uSeal, vUv);
  mat3 block = blockAxes();
  vec3 n = facing() ? -block[2] : block[2];
  if (!facing()) { // the side without the seal; a little red has come through
    float red = smoothstep(0.08, 0.3, linen.r - linen.g);
    linen.rgb = mix(linen.rgb, vec3(0.46, 0.27, 0.17), red * 0.85);
  }
  linen.rgb *= mix(vec3(1.0), vec3(1.55, 0.9, 0.8), smoothstep(0.15, 0.4, linen.r - linen.g)); // seal paste is a denser red
  vec3 light = lightInside(vWorld, n, block) + 0.35 * lightInside(vWorld, -n, block);
  light = mix(light, vec3(dot(light, vec3(0.45, 0.45, 0.1))), 0.3); // unbleached, not orange, by the fire
  light *= facing() ? 0.8 : 0.45; // the rose stands in front of the plain side
  light += uSunLight * max(dot(-n, uSunLightDir), 0.0) * 0.13; // thin enough to glow against the sun
  gl_FragColor = vec4(linen.rgb * light, shown * smoothstep(0.35, 0.65, linen.a));
}`;

export function create(ctx) {
  const { env, load, quality } = ctx;
  const size = [BLOCK, BLOCK, BLOCK];
  const map = (url, o) => Object.assign(load.texture(url, o), { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, anisotropy: 8 });
  const shared = { ...env.uniforms, uHalf: { value: new Vector3(...size).multiplyScalar(0.5) } };

  const uniforms = {
    ...shared,
    uCode: { value: map('/home/rose-code.webp', { srgb: false, repeat: true }) },
    uLight: { value: map('/home/rose-light.webp', { srgb: false }) },
    uFocus: { value: 0 },
    uTurn: { value: new Matrix3() },
  };
  const mirrors = quality.tier > 0, alphaToCoverage = quality.msaa > 0;
  const rose = castOnce(new Mesh(seenThroughWalls(foldRose(), { mirrors }), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, alphaToCoverage })));

  const cloth = new PlaneGeometry(LINEN.half * 2, LINEN.half * 2).rotateY(Math.PI).rotateZ(0.03).translate(0, LINEN.y, LINEN.z);
  const linen = new Mesh(seenThroughWalls(cloth, { mirrors }), new ShaderMaterial({
    uniforms: { ...shared, uSeal: { value: map('/home/linen-seal.webp') } }, vertexShader: LINEN_VERTEX, fragmentShader: LINEN_FRAGMENT, side: DoubleSide, alphaToCoverage,
  }));

  const object = new Group();
  object.add(rose, linen, createResin(ctx, { size, tint: '#cddfe8', clarity: 0.88 }).object);

  const turn = new Matrix4();
  let angle = 0;
  return {
    object,
    size,
    update({ dt = 0 }, focus = 0) {
      angle += dt * focus * 0.12;
      uniforms.uFocus.value = focus;
      uniforms.uTurn.value.setFromMatrix4(turn.makeRotationY(angle));
    },
  };
}
