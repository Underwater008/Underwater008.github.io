// The look: hand-painted miniatures, photographed at night by firelight.
// Matte stone, wood and paper with visible brushwork. Shared so every object on the
// beach belongs to the same toy box.

import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Value noise and fbm. Include once per shader. */
export const NOISE_GLSL = /* glsl */ `
float sq(float x) { return x * x; } // pow() of a negative number is undefined, even for squares
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y);
}
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash31(i), hash31(i+vec3(1,0,0)), f.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), f.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec3(17.1,9.2,5.3); a*=.5; } return s; }
`;

/** Dents in a surface that has none: tilts the normal at `pos` by a height in metres, or by its slope across and up the screen (Mikkelsen). */
export const BUMP_GLSL = /* glsl */ `
vec3 bump(vec3 n, vec3 pos, vec2 slope) {
  vec3 px = dFdx(pos), py = dFdy(pos), a = cross(py, n), b = cross(n, px);
  float det = dot(px, a);
  vec3 bent = abs(det) * n - sign(det) * (slope.x * a + slope.y * b);
  return dot(bent, bent) > 1e-30 ? normalize(bent) : n; // seen exactly from the edge there is nothing left of it
}
vec3 bump(vec3 n, vec3 pos, float height) { return bump(n, pos, vec2(dFdx(height), dFdy(height))); }
`;

/** Block-world palette. sRGB. */
export const PAINT = {
  stone: '#a9a797', stoneDark: '#6f6f69', moss: '#6f9a3c', mossLight: '#b9cf52',
  paper: '#efe9dc', linen: '#c9b48f', ink: '#14181a', wood: '#8a5f3d', char: '#1d1a18',
  thread: '#d8372a', gold: '#d9a441', ember: '#ff8b3d', sand: '#3a3a3a', petal: '#fbf7ee',
};

export function createLook() {
  /**
   * Painted, matte surface. Lit by the scene lights.
   * @param {object} o
   * @param {string|Color} o.color   base colour
   * @param {string|Color} [o.wash]  second colour, brushed in with large noise
   * @param {number} [o.washAmount]  0..1
   * @param {number} [o.brush]       brightness variation, about 0.05..0.35
   * @param {number} [o.flecks]      0..1 small pale flecks, like the speckle on Woulder's concept art
   * @param {number} [o.scale]       noise scale in object space; larger = finer
   */
  function matte({ color = PAINT.stone, wash = null, washAmount = 0.5, brush = 0.16, flecks = 0, scale = 3, roughness = 0.92, flat = false, ...rest } = {}) {
    const m = new MeshStandardMaterial({ color, roughness, metalness: 0, flatShading: flat, ...rest });
    const u = {
      uWash: { value: new Color(wash ?? color) },
      uPaint: { value: [scale, brush, flecks, wash ? washAmount : 0] },
    };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaintPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaintPos = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vPaintPos;\nuniform vec3 uWash;\nuniform float uPaint[4];\n${NOISE_GLSL}`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          {
            vec3 q = vPaintPos * uPaint[0];
            float broad = fbm(q);
            float edge = fbm(q * 2.7 + 7.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, uWash, uPaint[3] * smoothstep(.42, .6, broad + (edge - .5) * .35));
            diffuseColor.rgb *= 1.0 + uPaint[1] * (edge * 2.0 - 1.0) + uPaint[1] * .6 * (vnoise(q * 11.0) - .5);
            diffuseColor.rgb += uPaint[2] * .5 * smoothstep(.8, .9, vnoise(q * 7.0 + 3.0));
          }`)
        // at the smoothed edge of a shape the sums can come out as less than no light
        .replace('#include <opaque_fragment>', 'outgoingLight = max(outgoingLight, 0.0);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'matte';
    m.userData.uniforms = u;
    return m;
  }

  /** Thin paper: two-sided, a little light gets through. */
  const paper = (o = {}) => new MeshStandardMaterial({ color: PAINT.paper, roughness: 0.95, side: DoubleSide, flatShading: true, ...o });

  /** Unlit HDR colour, for things that make their own light. intensity > 1 blooms. */
  const glow = (color, intensity = 2, o = {}) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), toneMapped: false, fog: false, ...o });

  /** A cube with softened edges, like a sanded toy block. */
  const softBox = (w, h, d, radius = 0.04, segments = 3) => new RoundedBoxGeometry(w, h, d, segments, radius);

  /** Hard facets from any geometry. */
  const facet = (geometry) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.computeVertexNormals();
    return g;
  };

  return { matte, paper, glow, softBox, facet, PAINT };
}

/** Small deterministic random, so the beach looks the same on every visit. */
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
