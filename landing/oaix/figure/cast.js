// The figure's shadow for other materials. Exact, soft, on whatever is there: ground, stairs, walls.
//   uniforms: { ...cast.uniforms }     fragment shader: ${cast.glsl}
//   vec2 f = figureHides(p, n, key);  seen *= 1. - f.x;  open *= 1. - f.y;
// p, n and key (the direction to the window) in the planet's space: key = uKey * mat3(modelMatrix) for a mesh that is not turned in planet.group.
import { Vector4 } from 'three';
import { SOLIDS, solids } from './solids.js';

export const cast = {
  uniforms: { uFigure: { value: Array.from({ length: SOLIDS * 2 }, () => new Vector4(0, 0, 0, .001)) }, uFigureAt: { value: new Vector4(0, 1e6, 0, 1) } }, // uFigureAt.w: 0 hides nothing
  glsl: /* glsl */`uniform vec4 uFigure[${SOLIDS * 2}]; uniform vec4 uFigureAt;
${solids}
/** How much of the window (x) and of the room (y) the figure hides from a point. */
vec2 figureHides(vec3 p, vec3 n, vec3 key) {
  vec3 d = uFigureAt.xyz - p; float l2 = dot(d, d); if (uFigureAt.w <= 0. || l2 > 4.) return vec2(0.); // far away: most points
  float seen = 1., open = 1., l = sqrt(max(l2, 1e-6)); key = normalize(key);
  if (l < 1.45) { for (int i = 0; i < ${SOLIDS}; i++) open *= 1. - hidesRoom(p, n, uFigure[i * 2], uFigure[i * 2 + 1]) * .94; open = mix(open, 1., smoothstep(1., 1.45, l)); }
  if (l < .7 || dot(d, key) / l > cos(asin(min(.62 / l, 1.)) + WINDOW)) { for (int i = 0; i < ${SOLIDS}; i++) seen *= 1. - hidesWindow(p, key, uFigure[i * 2], uFigure[i * 2 + 1]); seen = mix(seen, 1., smoothstep(1.7, 2., l)); }
  return (1. - vec2(seen, open)) * uFigureAt.w;
}`,
};

/**
 * Lets the planet's own surfaces take the figure's shadow: exact on stairs, stones and walls, for one distance per far pixel. It is
 * done from here, to every material of the planet that says `float seen = planetSeen(vWorld, n)` and calls its room light `ambient`.
 * A planet that does it itself sets `planet.takesFigure = true` first. Is no such material found, the cloth of body.js stays.
 */
export function castOn(planet, group) {
  if (planet.takesFigure) return; const mark = /float seen = planetSeen\(vWorld, n\)/, own = new Set();
  planet.group.traverse((it) => { if (it.isMesh && it.material.isShaderMaterial && mark.test(it.material.fragmentShader) && /vec3[^;]*\bambient\b/.test(it.material.fragmentShader)) own.add(it); });
  for (const it of own) {
    const m = it.material, before = it.onBeforeRender; it.onBeforeRender = (...all) => { before.apply(it, all); cast.uniforms.uFigureAt.value.w = group.visible ? 1 : 0; };
    if (m.uniforms.uFigureAt) continue; Object.assign(m.uniforms, cast.uniforms); m.needsUpdate = true;
    m.fragmentShader = m.fragmentShader.replace('void main() {', `${/uniform mat4 modelMatrix/.test(m.fragmentShader) ? '' : 'uniform mat4 modelMatrix;'}\n${cast.glsl}\nvoid main() {`)
      .replace(mark, 'mat3 turn_ = mat3(modelMatrix); vec2 figure_ = figureHides((vWorld - modelMatrix[3].xyz) * turn_ / dot(turn_[0], turn_[0]), normalize(n * turn_), uKey * turn_); ambient *= 1. - figure_.y; float seen = planetSeen(vWorld, n) * (1. - figure_.x)');
  }
  planet.takesFigure = own.size > 0;
}
