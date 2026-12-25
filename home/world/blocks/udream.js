// Block 7: Unattainable Dream. The boat itself, once it is empty, cast in a long block of clear
// resin. Behind it a square of torn linen with Xiao's seal, as on the real one.

import { DoubleSide, Group, InstancedBufferGeometry, LinearMipmapLinearFilter, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Vector3, Vector4 } from 'three';
import { KEPT, LINTEL, mix, smooth } from '../../story.js';
import { GLOW, THROUGH_GLSL, createPaperBoat } from '../boat.js';
import { createResin } from '../resin.js';

const HALF = LINTEL.map((v) => v / 2);

// ---------------------------------------------------------------------------------
// Looking into resin. Every wall bends the view its own way, so from a corner the boat is seen
// twice, broken along the edge of the block. The mesh is drawn once for each wall in sight: the
// vertex shader finds where the light of each point leaves the resin (Snell's law), the fragment
// shader keeps only what that wall shows. What the resin has not reached yet is drawn as it is.
// (resin.js does the same for blocks that are whole from the start. This one follows the resin
// while it rises, and works with any material, so the boat looks alike in and out of it.)

const BEND_VERTEX = /* glsl */ `
uniform vec4 uWalls;            // for each copy: 0 1 2, seen through the wall on the x, y or z side; 3, still dry
uniform vec4 uClear;            // and how much of it is let through
uniform mat4 uBlock, uInBlock;  // block → world, mesh → block
uniform vec3 uEye, uHalf;       // the camera and half the size of the block, in block space
uniform float uLevel;           // how high the resin stands
centroid varying vec3 vSeen, vInBlock; // never sampled outside of a triangle, or the cuts below would let specks through
flat varying vec4 vWall;        // which wall, and where it is
flat varying float vClear;

vec3 throughWall(vec3 p, vec3 axis, float wall) {
  float eye = abs(dot(uEye, axis) - wall), deep = abs(dot(p, axis) - wall);
  vec3 across = (p - uEye) * (1.0 - axis);
  float d = max(length(across), 1e-5);
  float x = d * eye / (eye + deep / 1.5);  // right for a small angle; three steps make it right for any
  for (int i = 0; i < 3; i++) {
    float a = length(vec2(x, eye)), b = length(vec2(d - x, deep) + 1e-5);
    float miss = x / a - 1.5 * (d - x) / b;
    x = clamp(x - miss / (eye * eye / (a * a * a) + 1.5 * deep * deep / (b * b * b) + 1e-4), 0.0, d);
  }
  vec3 leaves = uEye + across / d * x + axis * (wall - dot(uEye, axis));
  return leaves + normalize(leaves - uEye) * distance(leaves, p);
}
`;

const BEND_PLACE = /* glsl */ `#include <fog_vertex>
{
  vec3 p = (uInBlock * vec4(transformed, 1.0)).xyz;
  float wall = uWalls[gl_InstanceID];
  vec3 axis = vec3(equal(vec3(wall), vec3(0.0, 1.0, 2.0)));
  float eye = dot(uEye, axis), lo = dot(-uHalf, axis), hi = dot(vec3(uHalf.x, uLevel, uHalf.z), axis);
  vInBlock = p;
  vClear = uClear[gl_InstanceID];
  vWall = vec4(axis, eye < lo ? lo : hi);
  vSeen = wall > 2.5 ? p : throughWall(p, axis, vWall.w);
  gl_Position = projectionMatrix * viewMatrix * uBlock * vec4(vSeen, 1.0);
}`;

const BEND_FRAGMENT = /* glsl */ `
uniform vec3 uEye, uHalf;
uniform float uLevel;
centroid varying vec3 vSeen, vInBlock;
flat varying vec4 vWall;
flat varying float vClear;
`;

const BEND_CUT = /* glsl */ `
if (vWall.x + vWall.y + vWall.z > 0.5) {
  vec3 ray = vSeen - uEye;
  vec3 at = uEye + ray * (vWall.w - dot(uEye, vWall.xyz)) / dot(ray, vWall.xyz);
  vec3 low = -uHalf, high = vec3(uHalf.x, uLevel, uHalf.z);
  if (vInBlock.y > uLevel || any(greaterThan((abs(at - (low + high) * 0.5) - (high - low) * 0.5) * (1.0 - vWall.xyz), vec3(1e-5)))) discard;
#ifndef ALPHA_TO_COVERAGE
  if (vClear < 0.5) discard;
#endif
} else if (vInBlock.y < uLevel) discard;
#include <clipping_planes_fragment>`;

/**
 * Draw `mesh`, a child of `block`, the way it looks through the resin around it.
 * `dry`: whether it is there before the resin reaches it.
 */
function castIn(block, mesh, uniforms, dry) {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(mesh.geometry.index);
  for (const name in mesh.geometry.attributes) geometry.setAttribute(name, mesh.geometry.attributes[name]);
  mesh.geometry = geometry;
  mesh.frustumCulled = false; // it is seen beside where it is
  mesh.updateMatrix();
  const walls = new Vector4(), clear = new Vector4();
  const own = { ...uniforms, uInBlock: { value: mesh.matrix }, uWalls: { value: walls }, uClear: { value: clear } };

  const { material } = mesh;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader) => {
    before(shader);
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader.replace('void main() {', `${BEND_VERTEX}\nvoid main() {`).replace('#include <fog_vertex>', BEND_PLACE);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${BEND_FRAGMENT}\nvoid main() {`).replace('#include <clipping_planes_fragment>', BEND_CUT)
      .replace('#include <opaque_fragment>', 'diffuseColor.a *= vClear;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => `${key} cast`;

  /**
   * One more copy, for a wall seen at an angle with this sine. Almost edge-on it would squeeze
   * everything into bright slivers; by then a real wall only mirrors, so it fades out.
   */
  const add = (wall, sine) => {
    const amount = smooth(0.13, 0.17, sine);
    if (amount === 0) return;
    walls.setComponent(geometry.instanceCount, wall);
    clear.setComponent(geometry.instanceCount++, amount);
  };
  mesh.onBeforeShadow = () => { geometry.instanceCount = 1; };
  mesh.onBeforeRender = (renderer, scene, camera) => {
    uniforms.uBlock.value.copy(block.matrixWorld);
    const eye = block.worldToLocal(uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld)), far = eye.length();
    const { x, y, z } = uniforms.uHalf.value, level = uniforms.uLevel.value;
    geometry.instanceCount = 0;
    if (level > -y + 1e-3) {
      add(0, (Math.abs(eye.x) - x) / far);
      add(1, Math.max(eye.y - level, -y - eye.y) / far);
      add(2, (Math.abs(eye.z) - z) / far);
    }
    if (dry && level < y) add(3, 1);
  };
}

// ---------------------------------------------------------------------------------

// The boat as the walls of the block mirror it: its seven planes, plain paper.
const MIRRORED = /* glsl */ `
  const float S = ${(1 / KEPT.scale).toFixed(5)};
  vec3 o = (from - vec3(0.0, ${KEPT.y}, 0.0)) * S, d = dir * S;
  vec3 end = vec3(1.1, 0.0, 0.1), tip = vec3(1.7, 0.8, 0.0), side = vec3(0.0, 0.43, 0.58), left = vec3(-1.0, 1.0, 1.0), back = vec3(1.0, 1.0, -1.0);
  float near = reach, rim = 0.0; vec3 n = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    vec3 a = end * left, b = side, c = end;
    if (i == 1 || i == 4) { a = end * left; b = tip * left; c = side; }
    if (i == 2 || i == 5) { a = end; b = side; c = tip; }
    if (i > 2 && i < 6) { a *= back; b *= back; c *= back; }
    if (i == 6) { a = vec3(-1.04, 0.0, 0.0); b = vec3(0.0, 1.31, 0.0); c = vec3(1.04, 0.0, 0.0); }
    vec3 u = b - a, v = c - a, h = cross(d, v), s = o - a, q = cross(s, u);
    float k = 1.0 / dot(u, h), x = dot(s, h) * k, y = dot(d, q) * k, t = dot(v, q) * k;
    if (x > 0.0 && y > 0.0 && x + y < 1.0 && t > 0.001 && t < near) { near = t; n = normalize(cross(u, v)); rim = min(min(x, y), 1.0 - x - y); }
  }
  if (near == reach) return vec4(0.0);
  vec3 local = o + d * near, at = worldPoint(from + dir * near);
  n = toWorld(n * -sign(dot(n, d)));
  vec3 lit = 0.45 * lightAt(at, n) + 0.14 * lightAt(at, -n) + vec3(0.09, 0.075, 0.055) / (1.0 + 2.0 * dot(local, local));
  lit *= 1.0 - 0.45 * smoothstep(0.52, 0.72, vnoise(local * vec3(26.0, 60.0, 26.0))); // writing, too small to read
  return vec4(lit, 0.85 * smoothstep(0.0, 0.05, rim));`;

export function create(ctx) {
  const object = new Group();
  const uniforms = { uBlock: { value: new Matrix4() }, uEye: { value: new Vector3() }, uHalf: { value: new Vector3(...HALF) }, uLevel: { value: HALF[1] } };

  const boat = createPaperBoat(ctx);
  boat.object.scale.setScalar(KEPT.scale);
  boat.object.position.y = KEPT.y;

  const seal = ctx.load.texture('/home/linen-seal.webp');
  seal.generateMipmaps = true;
  seal.minFilter = LinearMipmapLinearFilter;
  const linen = new Mesh(new PlaneGeometry(0.56, 0.56, 6, 6), new MeshLambertMaterial({ map: seal, alphaTest: 0.5, side: DoubleSide }));
  linen.material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>', THROUGH_GLSL); };
  linen.position.set(0.94, 0.16, -HALF[2] + 0.03);
  linen.rotation.z = -0.06;

  castIn(object, boat.object, uniforms, true);
  castIn(object, linen, uniforms, false);
  boat.object.material.alphaToCoverage = linen.material.alphaToCoverage = ctx.quality.msaa > 0;
  const resin = createResin(ctx, { size: LINTEL, clarity: 0.9, mirrored: MIRRORED });
  object.add(boat.object, linen, resin.object);

  return {
    object,
    size: LINTEL,
    update({ blocks, dawn, t }, focus) {
      const { show } = blocks[6];
      resin.set(show);
      uniforms.uLevel.value = mix(-HALF[1], HALF[1], show);
      linen.visible = show > 0;
      // the lantern dies down to a last warmth in the folds
      boat.glow(mix(GLOW.shore, 0.36 + 0.14 * focus, show) * (1 - 0.5 * dawn) * (1 + 0.04 * Math.sin(t * 0.9) + 0.02 * Math.sin(t * 2.3)));
    },
  };
}
