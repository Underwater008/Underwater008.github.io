// The campfire: a ring of stones, burning logs, flames, sparks and smoke.
//
// The flames are painted the way Xiao paints fire: a few soft tones, tongues with hooked
// tips, round hollows of cold air between them. Each sheet of flame is a handful of
// tongues that climb, let go and vanish, twisted by eddies rolling up their sides.
// Everything is a function of the clock, so any moment can be jumped to.

import {
  BufferAttribute, BufferGeometry, CustomBlending, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  Matrix4, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderChunk, ShaderMaterial,
  Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mix, smooth } from '../story.js';
import { NOISE_GLSL, seeded } from './look.js';

// ---------------------------------------------------------------------------------
// The hearth: stones, logs, coals and ash

/** Stones around the fire: [angle° from the camera side, distance, half width, half height, half depth]. */
const RING = [
  [-31, 0.72, 0.17, 0.10, 0.12], [52, 0.72, 0.16, 0.11, 0.13], [-64, 0.74, 0.14, 0.13, 0.13],
  [-96, 0.72, 0.17, 0.18, 0.14], [-132, 0.75, 0.16, 0.13, 0.14], [84, 0.75, 0.15, 0.17, 0.14],
  [114, 0.73, 0.18, 0.14, 0.13], [148, 0.76, 0.15, 0.19, 0.14], [-167, 0.74, 0.2, 0.14, 0.14],
  [9, 0.8, 0.085, 0.05, 0.07], [-47, 0.87, 0.06, 0.04, 0.05], [68, 0.9, 0.05, 0.035, 0.045],
];

/** Logs: [end on the ground, end in the flames, radius, how much of its length is charred]. */
const LOGS = [
  [[0.47, 0.07, 0.7], [-0.09, 0.5, -0.12], 0.072, 0.62],
  [[-0.7, 0.16, 0.24], [0.13, 0.58, -0.06], 0.066, 0.58],
  [[0.56, 0.16, -0.4], [-0.13, 0.67, 0.05], 0.062, 0.6],
  [[-0.42, 0.14, -0.52], [0.1, 0.74, 0.07], 0.058, 0.6],
  [[0.7, 0.18, 0.08], [-0.16, 0.45, 0.03], 0.05, 0.66],
  [[-0.42, 0.095, 0.15], [0.2, 0.1, 0.36], 0.06, 2],
  [[-0.24, 0.1, -0.24], [0.36, 0.11, -0.1], 0.055, 2],
];

/** Trim a face with another cut. Each corner remembers which cut the edge after it runs along. */
function trim(face, { n, d }, id) {
  const out = [];
  face.forEach((a, i) => {
    const b = face[(i + 1) % face.length];
    const da = a.p.dot(n) - d, db = b.p.dot(n) - d;
    if (da <= 0) out.push(a);
    if (da * db < 0) out.push({ p: a.p.clone().lerp(b.p, da / (da - db)), edge: da < 0 ? id : a.edge });
  });
  return out;
}

/**
 * A stone knocked into shape with a few straight blows, then sanded: flat faces, round
 * edges. The attribute `aEdge` is 0 on the faces and 1 along the edges, for paint.
 * Without `sand` the edges stay sharp, at a fifth of the triangles.
 */
function cutStone(rand, half, { cuts = 13, sand = 0.016 } = {}) {
  const planes = Array.from({ length: cuts }, (_, i) => {
    const y = 1 - (2 * i + 1) / cuts, a = i * 2.4 + rand() * 1.1, r = Math.sqrt(1 - y * y);
    const n = new Vector3(Math.cos(a) * r, y + (rand() - 0.5) * 0.35, Math.sin(a) * r).normalize();
    return { n, d: n.clone().multiply(half).length() * (0.74 + rand() * 0.26) - sand };
  });
  const position = [], normal = [], edge = [];
  const put = (p, n, e) => { position.push(p.x + n.x * sand, p.y + n.y * sand, p.z + n.z * sand); normal.push(n.x, n.y, n.z); edge.push(e); };
  const between = (...n) => n.reduce((sum, m) => sum.add(m), new Vector3()).normalize();

  planes.forEach(({ n, d }, i) => {
    const u = new Vector3(n.y, n.z, n.x).cross(n).normalize(), v = n.clone().cross(u);
    let face = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ p: n.clone().multiplyScalar(d).addScaledVector(u, x * 9).addScaledVector(v, y * 9), edge: -1 }));
    planes.forEach((cut, j) => { if (j !== i) face = trim(face, cut, j); });
    face.forEach((a, k) => {
      const b = face[(k + 1) % face.length], before = face[(k + face.length - 1) % face.length];
      if (k > 1) { put(face[0].p, n, 0); put(before.p, n, 0); put(a.p, n, 0); }
      if (!sand) return;
      // this face's share of the rounded edge, and of the rounded corner at its start
      const e = between(n, planes[a.edge].n), f = between(n, planes[before.edge].n);
      const c = between(n, planes[a.edge].n, planes[before.edge].n);
      put(a.p, n, 0); put(a.p, e, 1); put(b.p, e, 1);
      put(a.p, n, 0); put(b.p, e, 1); put(b.p, n, 0);
      put(a.p, n, 0); put(a.p, f, 1); put(a.p, c, 1);
      put(a.p, n, 0); put(a.p, c, 1); put(a.p, e, 1);
    });
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 1));
  return g;
}

/** Fill a vertex attribute from a function of the vertex. */
function paintVertices(g, name, size, fn) {
  const { position, normal } = g.attributes;
  const out = new Float32Array(position.count * size);
  const p = new Vector3(), n = new Vector3();
  for (let i = 0; i < position.count; i++) out.set(fn(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i), i), i * size);
  g.setAttribute(name, new BufferAttribute(out, size));
  return g;
}

function ringOfStones(rand) {
  const parts = RING.map(([deg, r, x, y, z]) => {
    const a = (deg * Math.PI) / 180;
    const g = cutStone(rand, new Vector3(x, y, z), { cuts: y > 0.08 ? 15 : 11, sand: Math.min(x, y, z) * 0.15 });
    const lean = new Matrix4().makeRotationX((rand() - 0.5) * 0.4);
    g.applyMatrix4(lean.premultiply(new Matrix4().makeRotationY(a + (rand() - 0.5) * 0.8)).setPosition(Math.sin(a) * r, y * 0.6, Math.cos(a) * r));
    const tone = 0.7 + rand() * 0.6;
    const { aEdge } = g.attributes;
    paintVertices(g, 'color', 3, (p, n, i) => {
      const inward = -(p.x * n.x + p.z * n.z) / Math.hypot(p.x, p.z);
      const soot = 1 - 0.65 * smooth(0.1, 0.9, inward);
      const ground = mix(0.4, 1, smooth(0, 0.08, p.y));
      const v = tone * ground * soot * mix(1, 1.9, aEdge.array[i]);
      return [v, v * 0.99, v * 0.97];
    });
    g.deleteAttribute('aEdge');
    return g;
  });
  return mergeGeometries(parts);
}

/**
 * A round log with bark, sawn at one end and burning at the other. `aGrain` holds the
 * place in the log itself (metres along, then across), `aBurn` how charred, hot and ashen.
 */
function log(rand, from, to, radius, charred) {
  const a = new Vector3(...from), b = new Vector3(...to);
  const axis = b.clone().sub(a), length = axis.length();
  axis.normalize();
  const side = new Vector3().crossVectors(axis, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(side, axis);
  const AROUND = 18, ALONG = 14;
  const seed = rand() * 50;
  const ridges = Array.from({ length: 5 }, (_, i) => [2 + i * 2, rand() * 6.3, (rand() - 0.5) * 3, 0.045 / (1 + i * 0.4)]);
  const knot = { at: 0.14 + rand() * 0.2, angle: rand() * 6.3 };

  const position = [], grain = [], color = [], burn = [], index = [];
  const ring = (s, size, { wood, ragged = 0 } = {}) => {
    const start = position.length / 3;
    for (let i = 0; i < AROUND; i++) {
      const th = (i / AROUND) * Math.PI * 2;
      let r = 1;
      for (const [n, phase, twist, amount] of ridges) r += amount * Math.sin(th * n + phase + twist * s);
      r += 0.22 * Math.exp(-((s - knot.at) ** 2) * 160 - (1 - Math.cos(th - knot.angle)) * 5);
      r *= radius * size * mix(1.06, 0.92, s);
      const cy = Math.cos(th) * r, cz = Math.sin(th) * r;
      const bend = Math.sin(s * 2.6 + seed) * 0.005;
      const at = s * length - ragged * rand();
      const q = a.clone().addScaledVector(axis, at).addScaledVector(side, cy + bend).addScaledVector(up, cz);
      position.push(q.x, q.y, q.z);
      grain.push(at + seed, cy, cz);
      color.push(...(wood ?? [0.085, 0.062, 0.048]));
      const char = charred > 1 ? 1 : smooth(1 - charred - 0.18, 1 - charred + 0.16, s);
      burn.push(char, char * (charred > 1 ? 0.9 : 0.25 + 0.75 * s), 0.25 * char);
    }
    return start;
  };
  const bridge = (p, q) => { for (let i = 0; i < AROUND; i++) { const j = (i + 1) % AROUND; index.push(p + i, p + j, q + i, p + j, q + j, q + i); } };

  // the sawn end, with its year rings; separate vertices keep the rim crisp
  const pale = [0.36, 0.23, 0.13], dark = [0.2, 0.115, 0.06];
  const cap = [0.02, 0.24, 0.3, 0.52, 0.58, 0.78, 0.84, 0.95].map((k, i) => ring(0, k, { wood: i % 3 === 2 ? dark : pale }));
  for (let k = 1; k < cap.length; k++) bridge(cap[k], cap[k - 1]);
  let last = ring(0, 0.96);
  for (let k = 1; k <= ALONG; k++) {
    const s = k / ALONG;
    const eaten = 1 - 0.34 * smooth(0.5, 1, s) - 0.3 * smooth(0.9, 1, s) + (rand() - 0.5) * 0.12 * smooth(0.45, 0.7, s);
    const next = ring(s, eaten, { ragged: k === ALONG ? 0.055 : 0 });
    bridge(last, next);
    last = next;
  }
  bridge(last, ring(0.86, 0.02)); // hollowed out by the fire

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('aGrain', new BufferAttribute(new Float32Array(grain), 3));
  g.setAttribute('aBurn', new BufferAttribute(new Float32Array(burn), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function burningWood(rand) {
  const parts = LOGS.map((l) => log(rand, ...l));
  const logs = parts.reduce((n, g) => n + g.attributes.position.count, 0);

  // coals, hottest in the middle
  for (let i = 0; i < 30; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.5, s = 0.03 + rand() * 0.042;
    const g = cutStone(rand, new Vector3(s * (1 + rand() * 0.7), s * 0.8, s), { cuts: 9, sand: 0 });
    g.applyMatrix4(new Matrix4().makeRotationY(rand() * 6).setPosition(Math.sin(a) * r, 0.075 - r * r * 0.14 + s * 0.35, Math.cos(a) * r));
    paintVertices(g, 'color', 3, () => [0.03, 0.028, 0.028]);
    paintVertices(g, 'aGrain', 3, (p) => [p.x * 1.6 + i, p.y * 1.6, p.z * 1.6]);
    paintVertices(g, 'aBurn', 3, (p, n) => [1, 1.05 - r, smooth(0.2, 0.9, n.y) * 0.8]);
    g.deleteAttribute('aEdge');
    parts.push(g);
  }

  // the bed: a heap of ash, thinning out into the sand
  const bed = new PlaneGeometry(1, 1, 56, 12);
  bed.deleteAttribute('uv');
  const p = bed.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = -p.getX(i) * Math.PI * 2, k = p.getY(i) + 0.5, r = k * 0.8;
    const rim = 0.86 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7 + 4), rise = Math.max(1 - (k / rim) ** 2, 0) ** 2;
    const lumps = 0.018 * Math.sin(a * 5 + k * 9) * Math.sin(k * 17 + a * 2);
    p.setXYZ(i, Math.sin(a) * r, 0.012 + (0.1 + lumps) * rise - 0.03 * smooth(rim, 1, k), Math.cos(a) * r);
  }
  bed.computeVertexNormals();
  paintVertices(bed, 'color', 3, (v) => { const k = 1 - 0.5 * smooth(0.4, 0.7, Math.hypot(v.x, v.z)); return [0.045 * k, 0.042 * k, 0.041 * k]; });
  paintVertices(bed, 'aGrain', 3, (v) => [v.x, v.y, v.z]);
  // where the ash runs out, its first number goes below zero
  paintVertices(bed, 'aBurn', 3, (v) => { const r = Math.hypot(v.x, v.z); return [-smooth(0.42, 0.8, r), 1.15 - 1.1 * smooth(0.08, 0.5, r), 1 - 0.5 * smooth(0.4, 0.7, r)]; });
  parts.push(bed.toNonIndexed());

  const g = mergeGeometries(parts);
  g.userData.logs = logs; // they come first
  return g;
}

// The scene's fire light is a point, and the hearth stands right inside it. Here the flames
// are three soft balls of light, one above the other, plus what the sand throws back.
const HEARTH_LIGHT_GLSL = /* glsl */ `
vec3 hearthLight(vec3 p, vec3 n) {
  vec3 c = vec3(1.0, 0.24, 0.05) * 0.10 * (0.5 - 0.5 * n.y) * exp(-dot(p.xz, p.xz) * 0.6);
  for (int i = 0; i < 3; i++) {
    vec3 l = vec3(0.0, 0.10 + 0.36 * float(i), 0.0) - p;
    float d2 = dot(l, l);
    float facing = max(dot(n, l) / sqrt(d2 + 1e-4) * 0.88 + 0.12, 0.0);
    c += mix(vec3(1.0, 0.17, 0.025), vec3(1.0, 0.30, 0.07), float(i) * 0.5) * facing / (d2 + 0.14);
  }
  return c * uFire;
}`;

const BURNT_GLSL = /* glsl */ `
{
  vec3 burn = vec3(vBurn.x, clamp(vBurn.yz, 0.0, 1.15)); // interpolation runs past the ends on the outline
  float loose = step(0.3, burn.z);           // ash and coals rather than logs
  float crumbs = fbm(vPaintPos * 9.0) + 0.45 * vnoise(vPaintPos * 47.0) + min(burn.x, 0.0) * 1.25;
  if (crumbs < 0.0) discard;                 // the ash thins out, blackens and ends
  float bark = vnoise(vGrain * vec3(8.0, 105.0, 105.0)) * 0.6 + vnoise(vGrain * vec3(19.0, 48.0, 48.0)) * 0.4;
  diffuseColor.rgb *= mix(0.45 + 1.15 * bark, 1.0, loose);
  float charred = smoothstep(0.35, 0.6, burn.x + (fbm(vGrain * vec3(9.0, 26.0, 26.0)) - 0.47) * 0.8);

  // charred wood splits into little tiles, longer along the grain
  vec3 q = vGrain * vec3(21.0, 40.0, 40.0) + 0.7 * vec3(vnoise(vGrain * 31.0), vnoise(vGrain * 31.0 + 5.0), 0.0), i = floor(q), f = fract(q);
  float f1 = 9.0, f2 = 9.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z);
    vec3 r = g + vec3(hash31(i + g), hash31(i + g + 31.7), hash31(i + g + 71.3)) - f;
    float d = dot(r, r);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  float seam = sqrt(f2) - sqrt(f1);
  seam = mix(seam, 0.3, smoothstep(0.25, 0.9, fwidth(q.x) + fwidth(q.y) + fwidth(q.z))); // too far to tell

  vec3 coal = mix(vec3(0.0025), vec3(0.013, 0.0115, 0.0115), smoothstep(0.04, 0.5, seam));
  diffuseColor.rgb = mix(diffuseColor.rgb, coal, charred);
  float powder = fbm(vPaintPos * 15.0) + 0.16 * worldN.y;
  float ash = burn.z * smoothstep(0.42, 0.66, powder);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.09, 0.088) * (0.6 + 0.8 * vnoise(vPaintPos * 90.0)), ash * 0.9);

  diffuseColor.rgb *= mix(1.0, 0.12 + 0.88 * smoothstep(0.05, 0.6, crumbs), loose * step(burn.x, 0.0));

  // Embers breathe: slow air moving over them wakes one patch and lets another sleep. The glow
  // starts in the cracks and spreads over the surface as it gets hotter.
  float air = vnoise(vPaintPos * 6.0 + vec3(0.0, -uTime * 0.25, uTime * 0.14)) * 0.75 + vnoise(vPaintPos * 17.0 - uTime * 0.1) * 0.25;
  float awake = smoothstep(0.42, 0.78, air + 0.06 * sin(uTime * 0.8 + vGrain.x * 7.0) - 0.14 * worldN.y);
  float heat = burn.y * mix(0.16, 0.92, awake) * (0.55 + 0.45 * uFire);
  float below = 0.55 - 0.45 * worldN.y;      // the side that faces the bed glows more
  float g = max(heat * 1.4 - 0.26 - seam * 1.6, 0.0) * max(charred, loose) * (0.5 + 0.9 * below) * (1.0 - 0.85 * ash);
  totalEmissiveRadiance += vec3(2.6 * g, 0.42 * g * g, 0.07 * g * g * g);

  // Flames behind a log eat into its outline, as they do on film. Follow the view ray on to the
  // middle of the fire: how far is it, how far off to the side, how high up?
  vec3 ray = vPaintPos - cameraPosition;
  vec2 to = normalize(ray.xz);
  float ahead = -dot(vPaintPos.xz, to), high = vPaintPos.y + ray.y / length(ray.xz) * ahead;
  vec2 aside = vPaintPos.xz + to * ahead;
  float flames = smoothstep(-0.05, 0.12, ahead) * exp(-dot(aside, aside) * 14.0) * smoothstep(0.05, 0.2, high) * (1.0 - smoothstep(0.4, 0.95, high / uSize));
  float outline = 1.0 - min(abs(dot(nonPerturbedNormal, normalize(vViewPosition))), 1.0);
  totalEmissiveRadiance += (vec3(1.3, 0.23, 0.027) * pow(outline, 4.0) + vec3(0.06, 0.007, 0.0) * outline) * flames * uFire * (1.0 - loose * step(burn.x, 0.5));
}`;

/** Teach a painted material about the fire it stands in, and how to burn. */
function inTheFire(material, uniforms, { burnt }) {
  const paint = material.onBeforeCompile;
  material.onBeforeCompile = (s) => {
    paint(s);
    Object.assign(s.uniforms, uniforms);
    if (burnt) {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aGrain, aBurn;\nvarying vec3 vGrain, vBurn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = aGrain; vBurn = aBurn;');
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uFire, uSize;\n${burnt ? 'varying vec3 vGrain, vBurn;' : ''}\n${HEARTH_LIGHT_GLSL}`)
      // worked by hand: the surface is never quite even
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        vec3 dents = ${burnt ? 'vBurn.z < 0.3 ? vGrain * vec3(16.0, 75.0, 75.0) : vPaintPos * 48.0' : 'vPaintPos * 26.0'};
        normal = normalize(normal + (vec3(vnoise(dents), vnoise(dents + 9.0), vnoise(dents + 19.0)) - 0.5) * ${burnt ? '0.75' : '0.3'});`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        ${burnt ? BURNT_GLSL : ''}
        totalEmissiveRadiance += diffuseColor.rgb * hearthLight(vPaintPos, worldN);`)
      .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace('NUM_POINT_LIGHTS > 0', '0 > 1'));
  };
  material.customProgramCacheKey = () => (burnt ? 'burning-wood' : 'hearthstone');
  return material;
}

/** What the fire does to the sand around it: soot, and long soft shadows behind the stones. */
function shadowsOnSand() {
  const AROUND = 96, OUT = 12, near = 0.34, far = 2.3;
  const g = new PlaneGeometry(1, 1, AROUND, OUT);
  g.deleteAttribute('uv');
  const p = g.attributes.position, dark = new Float32Array(p.count * 4);
  const cast = [...RING, [34, 0.86, 0.09, 0.09, 0.09]]; // the last one is the log that sticks out
  for (let i = 0; i < p.count; i++) {
    const a = -p.getX(i) * Math.PI * 2, r = mix(near, far, (p.getY(i) + 0.5) ** 1.6);
    let light = 1;
    for (const [deg, dist, w, h, d] of cast) {
      let turn = a - (deg * Math.PI) / 180;
      turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      const out = r - dist, half = Math.atan(w / dist), soft = 0.05 + 0.32 * Math.max(out, 0);
      const shadow = smooth(half + soft, half * 0.72 - soft * 0.4, turn) * smooth(-d * 1.1, d * 0.2, out) * Math.exp(-Math.max(out, 0) / (h * 4.2));
      const under = (turn * dist) ** 2 / (w * 1.25) ** 2 + out ** 2 / (d * 1.35) ** 2;
      light *= (1 - 0.93 * shadow) * (1 - 0.8 * smooth(1.5, 0.7, under));
    }
    light *= 1 - 0.95 * smooth(1.3, 0.66, r + 0.07 * Math.sin(a * 4 + 2) + 0.05 * Math.sin(a * 9)); // soot
    p.setXYZ(i, Math.sin(a) * r, 0.01, Math.cos(a) * r);
    dark[i * 4 + 3] = (1 - light) * smooth(far, far * 0.6, r);
  }
  g.setAttribute('color', new BufferAttribute(dark, 4));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(p.count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }));
  m.renderOrder = -1;
  return m;
}

// ---------------------------------------------------------------------------------
// Flames

/** Sheets of flame, far to near: [x, z, size, seed, how hot]. */
const SHEETS = [
  [-0.03, -0.12, 1.17, 1.7, 1.0],
  [0.1, 0.06, 0.86, 5.3, 0.95],
  [-0.2, 0.21, 0.46, 9.1, 0.95],
  [0.17, 0.27, 0.4, 3.9, 0.95],
];
const CARD = [1.7, 1.7]; // for a sheet of size 1; its flames end well inside it

// The sheets are flat, so a log would cut them along a straight line. `clearance` looks along
// the view ray for a log just behind this point of a sheet, and lets the flame thin out before
// it. It takes the logs for a little fatter than they are, to cover their knots.
const vec = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;
const CLEARANCE_GLSL = /* glsl */ `
float clearOf(vec3 p, vec3 d, vec3 a, vec3 b, float r) {
  vec3 ab = b - a, ap = p - a;
  float l = dot(ab, ab), abd = dot(ab, d), abp = dot(ab, ap);
  float k2 = l - abd * abd, k1 = l * dot(d, ap) - abp * abd, k0 = l * dot(ap, ap) - abp * abp - r * r * l;
  float h = k1 * k1 - k2 * k0;
  if (h < 0.0) return 1.0;
  h = sqrt(h);
  float t = max((-k1 - h) / k2, 0.0), along = abp + t * abd;
  if (h < k1 || along < 0.0 || along > l) return 1.0; // all of it on the near side, or past its ends
  return mix(1.0, smoothstep(0.0, 0.11, t), smoothstep(0.0, r * 0.6, h / k2));
}
float clearance(vec3 p, vec3 d) {
  return ${LOGS.map(([a, b, r]) => `clearOf(p, d, ${vec(a)}, ${vec(b)}, ${(r * 1.25).toFixed(3)})`).join('\n    * ')};
}`;

const flameVertex = /* glsl */ `
attribute vec3 aFoot, aKind;
varying vec2 vQ;
varying vec2 vKind;
varying vec3 vWorld;
uniform float uSize;
void main() {
  // stands upright and turns to face the camera
  vec2 f = normalize(cameraPosition.xz - aFoot.xz);
  vec2 size = aKind.x * vec2(sqrt(uSize), uSize);
  vec3 p = aFoot + vec3(f.y, 0.0, -f.x) * position.x * size.x + vec3(0.0, position.y * size.y, 0.0);
  vQ = position.xy;
  vKind = aKind.yz;
  vWorld = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const flameFragment = /* glsl */ `
varying vec2 vQ;                              // 1 is as high as the tallest tongues get
varying vec2 vKind;
varying vec3 vWorld;
uniform float uTime, uLean, uGlow;
${NOISE_GLSL}
${CLEARANCE_GLSL}

float smax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }

void main() {
  float seed = vKind.x, t = uTime * 0.86;
  vec2 q = vQ;
  float up = smoothstep(0.05, 0.9, q.y);

  // the whole sheet leans and snakes
  q.x -= uLean * q.y * q.y * 0.22;
  q.x += (0.05 * sin(q.y * 3.6 - t * 2.1 + seed) + 0.026 * sin(q.y * 8.0 - t * 3.7 + seed * 2.3)) * up;

  // cold air rolls up both sides and winds the flame around itself
  for (int k = 0; k < 6; k++) {
    float s = k < 3 ? 1.0 : -1.0;
    float beat = t * 0.9 + s * 0.27 + seed * 0.37;
    float id = floor(beat) - mod(float(k), 3.0);
    float age = beat - id;                    // 0..3
    float r1 = hash11(id * 1.37 + s * 7.7 + seed), r2 = hash11(id * 2.11 + s * 3.3 + seed);
    vec2 c = vec2(s * (0.33 - 0.085 * age + 0.07 * (r1 - 0.5)), 0.12 + 0.29 * age + 0.06 * age * age * (0.6 + r2));
    float r = 0.075 + 0.045 * age + 0.04 * r2;
    vec2 d = q - c;
    float a = s * (1.4 + 1.6 * r1) * smoothstep(0.0, 1.0, age) * (1.0 - smoothstep(2.2, 3.0, age)) * exp(-dot(d, d) / (r * r));
    float cs = cos(a), sn = sin(a);
    q = c + vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
  }

  float drawn = length(vec2(dFdx(q.x) / dFdx(vQ.x), dFdy(q.x) / dFdy(vQ.y))); // how many times thinner that made it here

  // How deep inside the flame, negative outside: a low body, and tongues that climb out of it,
  // let go and burn up. And how thick is the part of it that this is in?
  float b = q.y / 0.6, thick = 0.29 * sqrt(max(1.0 - b * b, 0.0));
  float d = thick - abs(q.x) - max(b - 1.0, 0.0) * 0.4;
  thick *= smoothstep(-0.03, 0.0, d);
  float lick = 0.0;
  for (int k = 0; k < TONGUES; k++) {
    float n = float(k);
    float beat = t * 0.5 + n / float(TONGUES) + seed * 0.71;
    float id = floor(beat), a = fract(beat);
    float r1 = hash11(id * 3.17 + n * 5.1 + seed), r2 = hash11(id * 1.93 + n * 9.7 + seed), r3 = hash11(id * 7.31 + n * 2.9 + seed);
    float tip = mix(0.36, 0.74 + 0.42 * r1 * r1, 1.0 - (1.0 - a) * (1.0 - a));
    float foot = mix(-0.3, tip, smoothstep(0.4, 1.0, a));
    float len = tip - foot;
    float u = clamp((q.y - foot) / max(len, 1e-3), 0.0, 1.0);
    float w = (0.19 + 0.13 * r2) * pow(u, 0.55) * pow(1.0 - u, 0.85) * smoothstep(0.0, 0.4, len) * (1.0 - 0.4 * a);
    float x = (r3 - 0.5) * 0.5 * (1.0 - 0.5 * q.y) + (r2 - 0.5) * 0.3 * q.y * q.y;
    float beyond = max(max(foot - q.y, q.y - tip), 0.0);
    float inside = w - abs(q.x - x) - beyond * 1.5;
    d = smax(d, inside, 0.05);
    thick = max(thick, w * smoothstep(-0.03, 0.0, inside));

    // a brighter stroke laid into some of them
    vec2 e = vec2(q.x - x * 0.8 - (r1 - 0.5) * 1.6 * (q.y - tip * 0.6) * (q.y - tip * 0.6), (q.y - mix(0.1, tip * 0.75, a)) * 0.22);
    lick = max(lick, (1.0 - smoothstep(0.006, 0.03, length(e))) * sin(3.1416 * a));
  }

  // brush marks run with the flow
  float brush = vnoise(vec2(q.x * 42.0 + seed, q.y * 6.0 - t * 1.9)) - 0.5;
  float lost = vnoise(q * 5.0 + vec2(seed, -t * 0.7)); // some edges sharp, some lost
  d += brush * 0.016 * up;
  float cover = smoothstep(0.003, mix(0.014, 0.048, lost), d);
  cover *= mix(1.0, smoothstep(0.012, 0.045, thick / drawn), smoothstep(1.2, 2.4, drawn)); // threads burn up
  if (cover < 0.003) discard;

  // a few tones of gouache, from the red rim to the white heart; hotter low down
  float hot = (d * 3.3 + (0.5 - q.y) * 0.9) * vKind.y + lick * 0.34 + brush * 0.10;
  vec3 c = vec3(0.30, 0.022, 0.006);
  c = mix(c, vec3(0.95, 0.075, 0.012), smoothstep(-0.30, -0.16, hot));
  c = mix(c, vec3(1.70, 0.150, 0.022), smoothstep(-0.05, 0.10, hot));
  c = mix(c, vec3(2.30, 0.330, 0.045), smoothstep(0.24, 0.36, hot));
  c = mix(c, vec3(2.80, 0.660, 0.120), smoothstep(0.52, 0.70, hot));
  c = mix(c, vec3(3.40, 1.500, 0.420), smoothstep(0.92, 1.15, hot));

  float fade = smoothstep(0.02, 0.16, vWorld.y - 0.09 + 0.12 * dot(vWorld.xz, vWorld.xz));
  fade *= clearance(vWorld, normalize(vWorld - cameraPosition));
  fade *= (1.0 - smoothstep(1.4, 1.65, vQ.y)) * (1.0 - smoothstep(0.7, 0.84, abs(vQ.x)));
  gl_FragColor = vec4(c * uGlow, 0.7) * cover * fade;
}`;

function createFlames(uniforms, quality) {
  const g = new InstancedBufferGeometry();
  const card = new PlaneGeometry(CARD[0], CARD[1]);
  card.translate(0, CARD[1] / 2, 0);
  g.index = card.index;
  g.attributes.position = card.attributes.position;
  g.setAttribute('aFoot', new InstancedBufferAttribute(new Float32Array(SHEETS.flatMap(([x, z]) => [x, 0.03, z])), 3));
  g.setAttribute('aKind', new InstancedBufferAttribute(new Float32Array(SHEETS.flatMap(([, , size, seed, hot]) => [size, seed, hot])), 3));
  g.instanceCount = SHEETS.length;
  return overlay(g, new ShaderMaterial({ uniforms, vertexShader: flameVertex, fragmentShader: flameFragment, defines: { TONGUES: [4, 5, 6][quality.tier] } }), 6);
}

// ---------------------------------------------------------------------------------
// Sparks

const sparkVertex = /* glsl */ `
attribute vec4 aSpark; // seed, lifetime, how eager to fly, size
uniform float uTime, uSparks, uLean, uPixel;
varying vec2 vCorner;
varying vec3 vGlow;
${NOISE_GLSL}
vec3 path(float a, vec4 r, float high) {
  float h = high * a * (1.5 - 0.5 * a);
  vec3 p = vec3((r.x - 0.5) * 0.3, 0.3 + h, (r.y - 0.5) * 0.3);
  float loose = h / (h + 1.0);
  p.x += loose * (0.28 * sin(h * 1.9 + r.z * 6.3 + uTime * 0.6) + 0.12 * sin(h * 4.7 + r.w * 6.3 - uTime * 1.1)) + 0.05 * h * h / (h + 2.0) + uLean * 0.25 * loose;
  p.z += loose * (0.24 * sin(h * 2.3 + r.w * 6.3 + uTime * 0.5) + 0.10 * sin(h * 5.3 + r.z * 6.3));
  return p;
}
void main() {
  float beat = uTime / aSpark.y + aSpark.x * 17.0, id = floor(beat), a = fract(beat);
  vec4 r = vec4(hash11(id + aSpark.x * 91.0), hash11(id * 1.7 + aSpark.x * 57.0), hash11(id * 2.3 + aSpark.x * 33.0), hash11(id * 3.1 + aSpark.x * 71.0));
  // most burn out over the flames, a few make it to the stars
  float high = aSpark.y * (0.42 + 0.35 * r.w);
  vec4 now = viewMatrix * vec4(path(a, r, high), 1.0), was = viewMatrix * vec4(path(max(a - 0.022 / aSpark.y, 0.0), r, high), 1.0);
  float far = -now.z, smallest = 0.75 * uPixel * far; // never thinner than a pixel and a half: dimmer instead
  vec2 go = now.xy - was.xy;
  float speed = length(go);
  go = speed > 1e-5 ? go / speed : vec2(0.0, 1.0);
  float width = aSpark.w * (1.0 - 0.5 * a), drawn = max(width, smallest);
  now.xy += go * position.y * (drawn * 2.0 + speed) + vec2(go.y, -go.x) * position.x * drawn * 2.0;
  float flicker = 0.7 + 0.3 * sin(uTime * (5.0 + 6.0 * r.z) + r.x * 40.0);
  float alive = smoothstep(0.0, 0.04, a) * pow(1.0 - a, 1.4) * flicker * smoothstep(aSpark.z - 0.05, aSpark.z + 0.05, uSparks);
  vCorner = position.xy * 2.0;
  vGlow = mix(vec3(2.6, 0.26, 0.03), vec3(4.6, 1.7, 0.4), sq(1.0 - a)) * alive * min(1.0, (width * width) / (drawn * drawn));
  gl_Position = alive < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * now;
}`;

const sparkFragment = /* glsl */ `
varying vec2 vCorner;
varying vec3 vGlow;
void main() {
  float d = dot(vCorner, vCorner);
  gl_FragColor = vec4(vGlow * pow(max(1.0 - d, 0.0), 1.5), 0.0);
}`;

function createSparks(uniforms, quality, rand) {
  const count = [26, 44, 64][quality.tier];
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const far = i % 7 === 3; // the ones that go up to the stars
    data.set([rand(), far ? 7 + rand() * 5 : 1.8 + rand() * 2.6, (i + 0.5) / count, 0.0035 + rand() * 0.0045], i * 4);
  }
  const quad = new PlaneGeometry(1, 1), g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.attributes.position = quad.attributes.position;
  g.setAttribute('aSpark', new InstancedBufferAttribute(data, 4));
  g.instanceCount = count;
  return overlay(g, new ShaderMaterial({ uniforms, vertexShader: sparkVertex, fragmentShader: sparkFragment }), 8);
}

// ---------------------------------------------------------------------------------
// Smoke

const SMOKE = [0.2, 11]; // from, to

const smokeVertex = /* glsl */ `
varying vec2 vQ;
varying vec3 vWorld;
void main() {
  vec2 f = normalize(cameraPosition.xz);
  float h = uv.y;
  vQ = vec2(position.x * mix(1.0, 6.0, h), h);
  vWorld = vec3(f.y, 0.0, -f.x) * vQ.x + vec3(0.0, mix(${SMOKE[0].toFixed(2)}, ${SMOKE[1].toFixed(2)}, h), 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;

const smokeFragment = /* glsl */ `
varying vec2 vQ;
varying vec3 vWorld;
uniform float uTime, uFire, uSize, uSmoke, uPicture, uReading;
uniform vec3 uHemiSky, uSunLight, uSunLightDir;
${NOISE_GLSL}
void main() {
  float h = vQ.y, t = uTime;
  // the column wanders more the higher it gets
  float x = vQ.x - 0.9 * h * h - (sin(h * 9.0 - t * 0.45) * 0.10 + sin(h * 21.0 - t * 0.8 + 1.0) * 0.035) * smoothstep(0.0, 0.35, h) * (1.0 + 2.0 * h);
  x += (fbm(vec2(vQ.x * 1.4, h * 9.0 - t * 0.16)) - 0.47) * 0.9 * h;

  // Smoke hangs in thin sheets that twist as they rise. Seen from the side a curled sheet is
  // brightest where it turns away, so each ribbon is two bright edges with a faint fill.
  float d = 0.0;
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float curl = (0.035 + 0.55 * h) * (0.35 + 0.65 * abs(sin(h * (10.0 + 3.0 * n) - t * (0.30 + 0.07 * n) + n * 2.1)));
    float c = (0.03 + 0.4 * h) * sin(h * (6.0 + 2.0 * n) - t * 0.33 + n * 2.4);
    float inside = curl * curl - (x - c) * (x - c);
    float thin = 0.0012 + 0.35 * h * h;
    d += (inside > 0.0 ? 1.0 / sqrt(inside + thin) : exp(inside / thin) / sqrt(thin)) * curl * 0.34;
  }
  // over flames it only shows above their tips; from embers it rises straight away
  d *= smoothstep(0.0, 0.12, h - 0.05 * uSize) * pow(max(1.0 - 1.7 * h, 0.0), 1.6) * (0.55 + 0.9 * fbm(vec2(x * 3.0 + 5.0, h * 14.0 - t * 0.5)));
  d *= 1.0 + 1.3 * exp(-h * 9.0);
  d *= 1.0 - smoothstep(0.32, 0.5, abs(vQ.x) / mix(1.0, 6.0, h));
  d *= mix(1.0, 0.12, uPicture * smoothstep(0.02, 0.09, h) * (1.0 - smoothstep(0.35, 0.5, h)));
  float a = 1.0 - exp(-d * uSmoke * (1.0 - 0.85 * uReading));
  if (a < 0.002) discard;

  // lit from below by the fire, by the sky, and from behind by the low sun
  vec3 view = normalize(vWorld - cameraPosition);
  float through = pow(max(dot(view, uSunLightDir), 0.0), 6.0);
  vec3 c = uHemiSky * 0.30 + uSunLight * (0.06 + 0.42 * through);
  c += vec3(1.0, 0.28, 0.07) * uFire * 0.9 * exp(-(vWorld.y - 0.8) * 1.5);
  gl_FragColor = vec4(c * a, a);
}`;

/** Light and air, drawn over whatever is behind it. */
function overlay(geometry, material, order) {
  Object.assign(material, { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true });
  const m = new Mesh(geometry, material);
  m.frustumCulled = false; // the shaders place them
  m.renderOrder = order;
  return m;
}

// ---------------------------------------------------------------------------------

export function create({ env, look, quality, renderer }) {
  const rand = seeded(8);
  const uniforms = {
    ...env.uniforms,
    uSize: { value: 1 }, // height of the flames
    uGlow: { value: 1 },
    uLean: { value: 0 }, // away from the boat, so that it never burns
    uSparks: { value: 0.4 }, // 0..1 how many are flying
    uSmoke: { value: 0.1 },
    uPicture: { value: 0 }, // the memory hangs in the smoke, which makes room for it
    uReading: { value: 0 }, // looking up at the credits: keep the sky clear
    uPixel: { value: 0.001 }, // size of a pixel one metre away
  };

  const stones = new Mesh(ringOfStones(rand), inTheFire(look.matte({ color: '#58585a', vertexColors: true, brush: 0.35, scale: 7, flecks: 0.05 }), uniforms, { burnt: false }));
  const wood = new Mesh(burningWood(rand), inTheFire(look.matte({ color: '#ffffff', vertexColors: true, brush: 0.4, scale: 9 }), uniforms, { burnt: true }));
  for (const m of [stones, wood]) m.castShadow = m.receiveShadow = true;
  // coals and ash are too low to cast a shadow worth drawing
  wood.onBeforeShadow = () => wood.geometry.setDrawRange(0, wood.geometry.userData.logs);
  wood.onAfterShadow = () => wood.geometry.setDrawRange(0, Infinity);
  const shadows = shadowsOnSand();
  const flames = createFlames(uniforms, quality);
  const sparks = createSparks(uniforms, quality, rand);
  const smoke = overlay(new PlaneGeometry(1, 1, 1, 12), new ShaderMaterial({ uniforms, vertexShader: smokeVertex, fragmentShader: smokeFragment }), 0);

  const object = new Group();
  object.add(stones, wood, shadows, smoke, flames, sparks);
  const buffer = new Vector2();

  return {
    object,
    update(stage) {
      const fire = env.uniforms.uFire.value;
      const burning = 1 - smooth(0.5, 0.92, stage.dawn); // then only embers and smoke
      uniforms.uSize.value = mix(0.16, 1, burning) * (0.8 + 0.2 * fire);
      uniforms.uGlow.value = 0.75 + 0.25 * fire;
      uniforms.uLean.value = env.stoke * (stage.layout.name === 'tall' ? 1 : -0.45);
      uniforms.uSparks.value = mix(0.06, 0.45 + 0.6 * env.stoke, burning);
      uniforms.uSmoke.value = mix(0.13, 0.03, burning);
      uniforms.uPicture.value = stage.memory.on;
      uniforms.uReading.value = smooth(0.14, 0.35, stage.cam.tilt);
      uniforms.uPixel.value = (2 * Math.tan((stage.cam.fov * Math.PI) / 360)) / renderer.getDrawingBufferSize(buffer).y;
      flames.visible = burning > 0.001;
      shadows.material.opacity = mix(0.5, 0.98, burning);
    },
  };
}
