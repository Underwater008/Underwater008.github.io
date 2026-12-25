// Clear cast resin, without a refraction pass. A block is two transparent draws:
//
//   inside    the far walls. Follows every view ray through the block: bent on the way in,
//             mirrored by the walls while it is trapped, bent on the way out. That is what
//             makes a solid block look different from an empty glass box.
//   outside   the near walls. Reflections, the sanded edge, bubbles, dust.
//
// Rays that leave are painted from the shared sky, sea, sand and fire, so the block always
// matches the hour. The contents are ordinary opaque meshes in between.

import { BackSide, Color, CustomBlending, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix3, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4 } from 'three';
import { LIGHT_GLSL, LIGHT_UNIFORMS, SKY_GLSL, SKY_UNIFORMS } from './env.js';
import { NOISE_GLSL, seeded } from './look.js';

/**
 * GLSL: `vec3 around(vec3 p, vec3 d)` — what lies in direction `d` from `p` (both in world
 * space) if nothing is in the way: sky and sun, sea, lit sand, the flames. Linear HDR.
 * Needs LIGHT_UNIFORMS, SKY_UNIFORMS, their GLSL, and `...env.uniforms`.
 */
export const AROUND_GLSL = /* glsl */ `
uniform vec3 uSea, uFogColor, uFirePos, uFireColor;
uniform float uFire;
vec3 around(vec3 p, vec3 d) {
  vec3 sky = skyColor(vec3(d.x, abs(d.y), d.z));
  vec3 c = sky;
  if (d.y < 0.015) {
    vec2 to = d.xz * max(p.y + 0.02, 0.0) / max(-d.y, 0.012);
    vec3 at = vec3(p.x + to.x, 0.0, p.z + to.y);
    vec3 sand = vec3(0.046, 0.043, 0.041) * lightAt(at, vec3(0.0, 1.0, 0.0));
    vec3 sea = mix(uSea, sky, 0.12 + 0.6 * exp(d.y * 9.0));
    vec3 low = mix(sea, sand, smoothstep(-4.4, -3.6, at.z));
    low = mix(low, uFogColor, 1.0 - exp(-dot(to, to) * 0.00025));
    c = mix(low, sky, smoothstep(-0.015, 0.015, d.y));
  }
  c += uSunColor * smoothstep(0.9988, 0.9996, dot(d, uSunDir));
  // the campfire: a tall soft flame
  vec3 f = uFirePos - p;
  vec3 miss = f - d * dot(f, d);
  c += uFireColor * uFire * 6.0 * exp(-dot(miss.xz, miss.xz) * 26.0 - miss.y * miss.y * 4.0) * step(0.0, dot(f, d));
  return c;
}
`;

/**
 * GLSL for things cast inside a block. From within, the walls are mirrors, so firelight also
 * reaches the side that faces away from the fire. `block` holds the block's axes in world space.
 *   vec3 lightInside(vec3 p, vec3 n, mat3 block)             light on a matte surface; multiply by albedo
 *   vec3 metalInside(vec3 p, vec3 n, vec3 view, mat3 block)  what brushed metal shows; multiply by its colour
 *   mat3 blockAxes()                                         that `block`, from modelMatrix
 *   float lowSun()                                           how much the sun shines right through things
 * Include CAST_UNIFORMS once and pass `...env.uniforms`.
 */
export const CAST_UNIFORMS = SKY_UNIFORMS + LIGHT_UNIFORMS + 'uniform mat4 modelMatrix;\n';
export const CAST_GLSL = /* glsl */ `
${SKY_GLSL}
${LIGHT_GLSL}
${AROUND_GLSL}
/** 1 while the sun sits low over the sea, 0 before that, little by day. */
float lowSun() { return smoothstep(0.4, 0.7, uDawn) * (1.0 - 0.85 * smoothstep(0.85, 1.0, uDawn)); }
mat3 blockAxes() { return mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz)); }
vec3 lightInside(vec3 p, vec3 n, mat3 block) {
  vec3 f = uFireLightPos - p;
  return lightAt(p, n) + fireAt(p, reflect(n, block[2])) * 0.55 + uFireLight * 0.08 / (1.0 + dot(f, f));
}
vec3 metalInside(vec3 p, vec3 n, vec3 view, mat3 block) {
  vec3 r = reflect(view, n);
  vec3 c = min(around(p, r), vec3(3.0)) * 0.6 + min(around(p, reflect(r, block[2])), vec3(3.0)) * 0.4;
  vec3 f = uFireLightPos - p;
  // the fire shows up eight times, once in every corner of the room of mirrors
  float glint = dot(abs(r * block), abs(normalize(f) * block));
  // firelight on metal is paler than on paint, or gold turns to copper
  c += uFireLight.r / (3.0 + dot(f, f)) * vec3(1.0, 0.62, 0.3) * (0.1 + 0.45 * glint * glint + 1.6 * pow(glint, 24.0));
  c += uMoonLight * 0.9 * pow(max(dot(r, uMoonDir), 0.0), 12.0);
  c += uSunLight * (0.03 + 0.9 * pow(max(dot(r, uSunLightDir), 0.0), 18.0));
  return c;
}
`;

/**
 * Contents as they look through the walls. Resin bends the view, and every wall bends it its own
 * way, so near a corner you see the same thing twice, broken along the edge. The mesh is drawn
 * once per wall in sight: the vertex shader finds where the light of each point leaves the
 * resin, the fragment shader keeps only what that wall shows. With `mirrors`, also once for each
 * of the four walls next to it: light that came in through one wall never gets out through its
 * neighbours, so they are perfect mirrors.
 *
 *   geometry        seenThroughWalls(geometry, { mirrors })
 *   vertex shader   gl_Position = throughWall(p);     p in block space, modelMatrix the block's own
 *   fragment        gl_FragColor.a = cutToWall();     how much of the pixel belongs to this wall
 *                   facing()                          instead of gl_FrontFacing
 *   uniform         uHalf, half the size of the block
 *   material        alphaToCoverage where there is multisampling, for a clean cut
 */
export function seenThroughWalls(geometry, { mirrors = false } = {}) {
  const copies = [];
  for (let wall = 0; wall < 3; wall++) {
    copies.push(wall, -1, 0);
    if (mirrors) for (let mirror = 0; mirror < 3; mirror++) if (mirror !== wall) copies.push(wall, mirror, -1, wall, mirror, 1);
  }
  const g = new InstancedBufferGeometry();
  g.index = geometry.index;
  g.attributes = { ...geometry.attributes, aWall: new InstancedBufferAttribute(new Float32Array(copies), 3) };
  g.instanceCount = copies.length / 3;
  return g;
}

/** The shadow of such a mesh needs only one copy. */
export function castOnce(mesh) {
  const { geometry } = mesh, copies = geometry.instanceCount;
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => { geometry.instanceCount = 1; };
  mesh.onAfterShadow = () => { geometry.instanceCount = copies; };
  return mesh;
}

export const WALLS_VERTEX = /* glsl */ `
attribute vec3 aWall; // the wall we look through (0 1 2: x y z), the one that mirrors (-1: none), and its side
uniform vec3 uHalf;
varying vec3 vEye, vSeen, vOut, vMirror;
vec4 throughWall(vec3 p) {
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vOut = vec3(equal(vec3(aWall.x), vec3(0.0, 1.0, 2.0))) * sign(vEye);
  vMirror = vec3(equal(vec3(aWall.y), vec3(0.0, 1.0, 2.0))) * aWall.z;
  p += vMirror * 2.0 * (dot(uHalf, abs(vMirror)) - dot(p, vMirror));
  float wall = dot(uHalf, abs(vOut));
  float above = dot(vEye, vOut) - wall, below = wall - dot(p, vOut);
  if (above <= 0.0) return vec4(2.0, 2.0, 2.0, 1.0); // this wall faces away
  // Snell's law: x is how far along the wall the light comes out, between point and eye
  vec3 along = p - vEye + vOut * (above + below);
  float d = max(length(along), 1e-5), x = d * above / (above + below / 1.5);
  for (int i = 0; i < 3; i++) {
    float a = length(vec2(x, above)), b = length(vec2(d - x, below)) + 1e-5;
    x -= (x / a - 1.5 * (d - x) / b) / (above * above / (a * a * a) + 1.5 * below * below / (b * b * b) + 1e-4);
    x = clamp(x, 0.0, d);
  }
  vec3 leaves = vEye - vOut * above + along * (x / d);
  // Pressed flat against the wall: the order stays right and nothing ends up behind the block.
  vSeen = leaves + normalize(leaves - vEye) * distance(leaves, p) * 0.12;
  return projectionMatrix * modelViewMatrix * vec4(vSeen, 1.0);
}
`;
export const WALLS_FRAGMENT = /* glsl */ `
uniform vec3 uHalf;
varying vec3 vEye, vSeen, vOut, vMirror;
bool facing() { return gl_FrontFacing == (dot(vMirror, vMirror) < 0.5); }
/** 1 where a point in the plane of a wall is more than \`margin\` inside its edges, 0 outside, soft in between. */
float onWall(vec3 at, vec3 wall, float margin) {
  vec3 e = uHalf - abs(at) + abs(wall) * 9.0; // the distance to the wall's own plane does not count
  float inside = min(e.x, min(e.y, e.z)) - margin;
  return clamp(inside / max(fwidth(inside), 1e-5) + 0.5, 0.0, 1.0);
}
float cutToWall() {
  vec3 ray = normalize(vSeen - vEye);
  float above = dot(vEye, vOut) - dot(uHalf, abs(vOut));
  vec3 at = vEye - ray * above / dot(ray, vOut);
  float shown = onWall(at, vOut, 0.012); // the edges are rounded
  vec3 into = refract(ray, vOut, 1.0 / 1.5);
  float towards = dot(into, vMirror);
  float mirrored = onWall(at + into * (dot(uHalf, abs(vMirror)) - dot(at, vMirror)) / max(towards, 1e-4), vMirror, 0.0);
  bool image = dot(vMirror, vMirror) > 0.5;
  if (image) shown *= mirrored * step(1e-4, towards);
  shown *= smoothstep(0.03, image ? 0.3 : 0.12, above / length(vEye)); // seen flat, a wall squeezes everything to slivers
#ifdef ALPHA_TO_COVERAGE
  if (shown < 0.01) discard;
#else
  if (shown < 0.5) discard;
#endif
  return shown;
}
`;

const VERTEX = /* glsl */ `
varying vec3 vLocal, vEye, vNormalLocal;
void main() {
  vLocal = position;
  vNormalLocal = normal;
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SHARED = /* glsl */ `
varying vec3 vLocal, vEye, vNormalLocal;
uniform mat3 uTurn; // how far the contents have turned inside the block
uniform vec3 uHalf, uTint;
uniform float uClarity;
${CAST_UNIFORMS}
${CAST_GLSL}
${NOISE_GLSL}
const float BEND = 1.5;
float pixel; // width of a pixel on the block, set by main

vec3 toWorld(vec3 dir) { return normalize(mat3(modelMatrix) * dir); }
vec3 worldPoint(vec3 p) { return (modelMatrix * vec4(p, 1.0)).xyz; }

/**
 * An edge of the block near a point on one of its walls. xyz: the way the edge faces.
 * w: how much of it the pixel sees; reaches 1 on the edge itself, which hides the jump
 * between what one wall shows and what the next one does.
 */
vec4 edgeNear(vec3 p, float width) {
  vec3 e = max(uHalf - abs(p), 0.0); // on the outline a pixel can lie beside the block
  float d = max(min(e.x, e.y), min(max(e.x, e.y), e.z)); // the middle one: the smallest is the wall itself
  vec3 n = sign(p) * exp(-e * 40.0);
  return vec4(normalize(n), exp(-d / width));
}

/** Looking towards the low sun, thick resin fills with light. 1 at the sun itself. */
float dazzle(vec3 dir) { return exp(-20.0 * sqrt(max(2.0 - 2.0 * dot(dir, uSunDir), 0.0))) * lowSun(); }

/** Light hanging in the resin itself, around a point, looking along dir. */
vec3 hanging(vec3 world, vec3 dir) {
  vec3 f = uFireLightPos - world;
  vec3 c = uTint * uTint * (uMid * 0.7 + uHorizon * 0.6);
  c += uFireLight * 0.03 / (0.6 + dot(f, f));
  c += uSunLight * (0.02 + 0.3 * pow(max(dot(dir, uSunLightDir), 0.0), 6.0));
  return c;
}

/** Light an edge picks up from the side it faces and pipes towards the eye. */
vec3 piped(vec3 p, vec3 n) {
  // sanded by hand, so it comes and goes; from afar only the longer waves are left
  float hand = vnoise(p * 9.0) * mix(vnoise(p * 31.0 + 4.0), 0.5, smoothstep(0.0025, 0.007, pixel)) * 2.6;
  vec3 world = worldPoint(p);
  vec3 c = lightAt(world, toWorld(n)) * 0.34 * (0.12 + hand);
  c /= 1.0 + 1.6 * max(c.r, max(c.g, c.b)); // a glint, not a neon tube
  c = uTint * (c + uTint * uHorizon * 0.2);
  // against the low sun the edges are where all the trapped light gets out
  return c + uSunLight * lowSun() * (0.012 + 0.3 * dazzle(normalize(world - cameraPosition))) * (0.6 + 0.6 * hand);
}
`;

const INSIDE = /* glsl */ `
${SHARED}
/** What the walls mirror of the contents: colour, and how much of the ray it stops. */
vec4 contents(vec3 from, vec3 dir, float reach);
MIRRORED

void main() {
  vec3 dir = normalize(vLocal - vEye) + 1e-6; // divided by below, so none of it may be zero
  vec3 seen = toWorld(dir);
  vec3 enter = min((-uHalf - vEye) / dir, (uHalf - vEye) / dir);
  vec3 p = vEye + dir * max(enter.x, max(enter.y, enter.z));
  vec3 wall = -sign(dir) * step(enter.yzx, enter) * step(enter.zxy, enter);
  pixel = length(fwidth(vLocal)) * 0.6;
  float width = max(0.0028, pixel * 0.8);

  vec3 c = vec3(0.0);     // light collected on the way
  float through = 1.0;    // what is left of the ray
  float depth = 0.0;      // resin crossed so far
  bool trapped = false;

  vec4 edge = edgeNear(p, width);
  if (edge.w > 0.003) c += piped(p, edge.xyz) * edge.w * 0.7;
  through *= 1.0 - edge.w;

  dir = refract(dir, wall, 1.0 / BEND);
  for (int i = 0; i < BOUNCES; i++) {
    vec3 leave = (sign(dir) * uHalf - p) / dir;
    float reach = max(min(leave.x, min(leave.y, leave.z)), 0.0);
    if (trapped) {
      vec4 thing = contents(p * uTurn, dir * uTurn, reach);
      c += through * thing.rgb * thing.a;
      through *= 1.0 - thing.a;
    }
    p += dir * reach;
    depth += reach;
    wall = sign(dir) * step(leave, leave.yzx) * step(leave, leave.zxy);
    edge = edgeNear(p, width);
    if (edge.w > 0.003) c += through * piped(p, edge.xyz) * edge.w * exp(-0.55 * (depth - reach)); // mirrored edges are fainter
    through *= 1.0 - edge.w;

    vec3 away = refract(dir, -wall, BEND);
    if (dot(away, away) > 0.0) {
      if (trapped) {
        c += through * around(worldPoint(p), toWorld(away)) * pow(uTint, vec3(depth * 1.4));
        through = 0.0;
      }
      break;
    }
    dir = reflect(dir, wall);
    trapped = true;
  }
  vec3 light = hanging(worldPoint(p), seen);
  if (trapped) { c += through * light * 0.5; through = 0.0; } // still trapped after the last bounce: dim

  float haze = 1.0 - exp(-depth * (0.02 + 0.35 * (1.0 - uClarity)));
  c = mix(c, light, haze) + uSunLight * dazzle(seen) * depth * 0.16;
  gl_FragColor = vec4(max(c, 0.0), 1.0 - through * (1.0 - haze)); // straight through, the real scene shows
}`;

const OUTSIDE = /* glsl */ `
${SHARED}
uniform vec4 uBubbles[BUBBLES];
/** Colour in the resin around the contents. Premultiplied. */
vec4 bled(vec3 from, vec3 dir);
BLED

void main() {
  vec3 dir = normalize(vLocal - vEye);
  vec3 flat_ = normalize(vNormalLocal);
  vec3 m = abs(flat_);
  pixel = length(fwidth(vLocal)) * 0.6;

  // the top was poured, so it is never quite flat; the sides were sanded, almost
  vec3 q = vLocal * 4.5;
  float w = vnoise(q);
  vec3 wave = vec3(w - vnoise(q + vec3(0.3, 0.0, 0.0)), w - vnoise(q + vec3(0.0, 0.3, 0.0)), w - vnoise(q + vec3(0.0, 0.0, 0.3)));
  vec3 n = normalize(flat_ + wave * mix(0.02, 0.14, smoothstep(0.7, 0.98, flat_.y)));

  vec3 p = worldPoint(vLocal);
  float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(dot(-dir, n), 0.0, 1.0), 5.0);
  vec3 c = min(around(p, toWorld(reflect(dir, n))), vec3(6.0)) * fresnel;
  float a = fresnel;

  // the sanded edge
  float round_ = smoothstep(0.02, 0.25, 1.0 - max(m.x, max(m.y, m.z)));
  if (round_ > 0.0) c += piped(vLocal, flat_) * round_;
  a = max(a, round_ * 0.5);

  // scratches left by the paper, only near the edges, only when close enough to see them
  vec2 uv = m.x > m.y && m.x > m.z ? vLocal.zy : m.y > m.z ? vLocal.xz : vLocal.xy;
  float swing = vnoise(uv * 3.0) * 1.6; // the paper goes round in the hand
  uv = mat2(cos(swing), sin(swing), -sin(swing), cos(swing)) * uv;
  float marks = smoothstep(0.70, 1.0, vnoise(uv * vec2(8.0, 260.0)));
  vec3 e = uHalf - abs(vLocal);
  float rub = exp(-max(min(e.x, e.y), min(max(e.x, e.y), e.z)) * 30.0) * (1.0 - smoothstep(0.2, 0.7, pixel * 260.0));
  c += lightAt(p, toWorld(flat_)) * marks * rub * 0.07;

  // a few bubbles, along the bent ray
  vec3 in_ = refract(dir, sign(flat_) * step(max(m.x, max(m.y, m.z)), m), 1.0 / BEND);
  vec3 light = hanging(p, toWorld(dir));
  for (int i = 0; i < BUBBLES; i++) {
    vec3 to = uBubbles[i].xyz - vLocal;
    float along = dot(to, in_);
    float size = max(uBubbles[i].w, pixel);
    float miss = length(to - in_ * along) / size;
    float disc = (1.0 - smoothstep(0.7, 1.0, miss)) * step(0.0, along) * sq(uBubbles[i].w / size);
    if (disc == 0.0) continue;
    vec3 side = normalize(to - in_ * along);
    c += disc * (light * 0.3 + piped(vLocal, -side) * smoothstep(0.3, 0.85, miss));
    a = max(a, disc * 0.3);
  }

  vec4 colour = bled(vLocal * uTurn, in_ * uTurn);
  colour *= 1.0 - round_;
  c += colour.rgb * (1.0 - a);
  a += colour.a * (1.0 - a);
  gl_FragColor = vec4(max(c, 0.0), a);
}`;

/**
 * @param {object} ctx        the module context
 * @param {object} o
 * @param {number[]} o.size   [w, h, d]
 * @param {string} [o.tint]   colour of thick resin
 * @param {number} [o.clarity] 0 milky … 1 clear
 * @param {number} [o.radius] rounding of the edges
 * @param {string} [o.mirrored] GLSL body for `vec4 contents(vec3 from, vec3 dir, float reach)`: a rough
 *   stand-in for what is in the block, seen only as reflections in its walls. Colour and coverage.
 * @param {string} [o.bled] GLSL body for `vec4 bled(vec3 from, vec3 dir)`: colour in the resin itself,
 *   premultiplied. Both work in the contents' own space and may call worldPoint(p), toWorld(dir),
 *   lightAt(world, normal), vnoise and fbm.
 * @param {{value: Matrix3}} [o.turn] uniform with the rotation of the contents, if they turn
 * @returns {{object: Group, set(show:number):void}}  add `object` around the contents
 */
export function createResin({ env, look, quality }, { size, tint = '#cfe2ee', clarity = 0.8, radius = 0.018, mirrored = 'return vec4(0.0);', bled = 'return vec4(0.0);', turn = { value: new Matrix3() } }) {
  const half = new Vector3(...size).multiplyScalar(0.5);
  const random = seeded(Math.round(size[0] * 100 + size[1] * 10));
  const bubbles = Array.from({ length: 7 }, () => new Vector4((random() * 2 - 1) * half.x * 0.92, (1 - 1.7 * random() ** 2) * half.y * 0.92, (random() * 2 - 1) * half.z * 0.92, 0.0025 + 0.005 * random() ** 2));
  const uniforms = {
    ...env.uniforms,
    uHalf: { value: half },
    uTurn: turn,
    uTint: { value: new Color(tint) },
    uClarity: { value: clarity },
    uBubbles: { value: bubbles },
  };
  const defines = { BOUNCES: quality.tier > 0 ? 4 : 3, BUBBLES: bubbles.length };

  // A hair smaller than its size, so stacked blocks never share a surface.
  const geometry = look.softBox(size[0] - 0.004, size[1] - 0.004, size[2] - 0.004, radius, 3);
  const shell = (side, fragmentShader) => new Mesh(geometry, new ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader, defines, side, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
  }));
  const body = new Group();
  body.add(
    shell(BackSide, INSIDE.replace('MIRRORED', `vec4 contents(vec3 from, vec3 dir, float reach) { ${mirrored} }`)),
    shell(FrontSide, OUTSIDE.replace('BLED', `vec4 bled(vec3 from, vec3 dir) { ${bled} }`)),
  );
  for (const mesh of body.children) mesh.renderOrder = 2; // in front of the picture in the smoke
  const object = new Group();
  object.add(body);

  return {
    object,
    /** 0 nothing there yet … 1 set hard. In between, the resin is poured from the floor up. */
    set(show) {
      object.visible = show > 0.012; // any thinner and the sums run out of digits
      body.scale.y = Math.max(show, 0.012);
      body.position.y = -half.y * (1 - show);
    },
  };
}
