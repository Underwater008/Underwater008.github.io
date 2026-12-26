// The look of the planet: the paint and the room light of ../look.js, the baked light, and one soft shadow from the window that
// belongs to the one who looks. `prepare` draws the shadow picture for the view that comes next.
import { Color, DataTexture, DepthTexture, FloatType, HalfFloatType, LessEqualCompare, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, RedFormat, RGBAFormat, Scene, ShaderMaterial, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { linear } from '../kit.js';
import { look, shared } from '../look.js';
import { createSkin } from '../blocks/skin.js';

const SOFT = .115; // tangent of the half angle under which the window is seen

/** visible part of the window, 0..1, for a point in world space with normal n */
const shadowGlsl = /* glsl */`
uniform highp sampler2DShadow uShade; uniform highp sampler2D uDepth; uniform mat4 uShadeMatrix; uniform vec4 uShadeScale; uniform vec3 uMiddle; // scale: map units per length, depth per length, bias, taps
uniform vec3 uShadeX, uShadeY;
/** The mean of the four pixels that are drawn together: their looks lie between each other, so that a half shadow is read finer than one pixel could, and shows no dots. Where the machine takes only one difference for all four, the last one learns nothing: there it is the mean of three. */
vec2 four(vec2 v) {
  vec2 q = mod(floor(gl_FragCoord.xy), 2.), way = vec2(dFdx(q.x), dFdy(q.y)), a = -way.x * dFdx(v * (1. - q.x)), b = way.x * dFdx(v * q.x), row = .5 * (a + b);
  return abs(dFdy(dFdx(q.x * q.y))) > .5 ? row + (.5 - q.y) * way.y * dFdy(row) : (a + b + way.y * dFdy(v * q.y)) / 3.;
}
/** Look i of a spiral that this pixel shares with its three neighbours. r: how far out, 0..1. */
vec2 spiral(int i, float all, out float r) {
  vec2 q = floor(gl_FragCoord.xy), cell = floor(q * .5); q -= cell * 2.; float k = q.x + q.y * 2., a = float(i) * 2.3999632 + 6.2831853 * (fract(52.9829189 * fract(dot(cell, vec2(.06711056, .00583715)))) + .5 * q.x + .25 * q.y);
  r = sqrt((float(i) + (k + .5) * .25) / all); return vec2(cos(a), sin(a)) * r;
}
float planetSeen(vec3 world, vec3 n) {
  vec3 out_ = world - uMiddle; float high = max(length(out_), 1e-3), seen = smoothstep(-.42, .10, dot(out_, uKey) / high + sqrt(max(high / 12. - 1., 0.) * 2.)); // the planet itself is in the way
  vec4 h = uShadeMatrix * vec4(world + n * .035, 1.); vec3 at = h.xyz * .5 + .5; at.z -= uShadeScale.z;
  float c = dot(n, uKey), r; bool asks = seen > 0. && c > -.12 && uShadeScale.w > .5 && all(lessThan(abs(h.xy), vec2(.995))); // no looks: a view so small that nobody misses the shadows
  vec2 tilt = clamp(vec2(dot(n, uShadeX), dot(n, uShadeY)) / max(c, .14), -6., 6.) * uShadeScale.y, found = vec2(0.), lit_ = vec2(1., 0.); // tilt: how the surface itself falls away around the point
  float pixel = length(fwidth(world)) * .6;
  if (asks) for (int i = 0; i < 24; i++) { // what stands between here and the window, and how far away
    if (float(i) >= uShadeScale.w * .66) break; vec2 o = spiral(i, uShadeScale.w * .66, r) * r * .62; float gap = (at.z + min(dot(o, tilt), .3 * uShadeScale.y) - texture2D(uDepth, at.xy + o * uShadeScale.x).r) / uShadeScale.y;
    if (gap > .01 && length(o) < gap * ${(SOFT * 1.25).toFixed(4)} + .05) found += vec2(gap, 1.);
  }
  found = four(found);
  if (asks && found.y > .2) {
    float wide = lit_.y = clamp(found.x / found.y * ${SOFT.toFixed(3)}, .018, .62), sum = 0.;
    for (int i = 0; i < 32; i++) { if (float(i) >= uShadeScale.w) break; vec2 o = spiral(i, uShadeScale.w, r) * wide; sum += texture(uShade, vec3(at.xy + o * uShadeScale.x, at.z + min(dot(o, tilt), .3 * uShadeScale.y))); }
    lit_.x = mix(1., sum / uShadeScale.w, min(found.y / (.1 * uShadeScale.w), 1.) * smoothstep(-.12, .12, c)); // where only one or two looks find something: less of it
  }
  return min(seen, mix(lit_.x, four(lit_).x, smoothstep(3., 9., lit_.y / pixel))); // a narrow edge keeps its pixels
}
float planetSeen(vec3 world) { return planetSeen(world, normalize(world - uMiddle)); }
`;
const groundGlsl = /* glsl */`
uniform sampler2D uLight, uBones; uniform highp sampler2D uWho; uniform float uLightSize;
vec2 fold(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); return d.y >= 0. ? d.xz : (1. - abs(d.zx)) * vec2(d.x < 0. ? -1. : 1., d.z < 0. ? -1. : 1.); }
/** The room light that reaches the floor in this direction, as far as the things that darken it stand already. */
vec3 floorLight(vec3 dir) {
  vec2 p = fold(dir) * .5 + .5, uv = (p * (uLightSize - 1.) + .5) / uLightSize, dx = dFdx(uv), dy = dFdy(uv); dx *= step(dot(dx, dx), .002); dy *= step(dot(dy, dy), .002);
  vec3 light = textureGrad(uLight, uv, dx, dy).rgb; int who = int(texelFetch(uWho, ivec2(p * 511.99), 0).r * 255. + .5); if (who == 255) return light;
  return mix(vec3(.405, .402, .402), light, texelFetch(uBones, ivec2(3, who), 0).y);
}
`;

/** The hand that spread the plaster: slopes and tone of ../blocks/skin.js, laid on from the three sides. */
const skinGlsl = /* glsl */`
uniform sampler2D uSkin;
vec4 skinOf(vec3 p, vec3 n, float size) {
  vec3 w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z; p *= size;
  vec3 a = texture2D(uSkin, p.zy + .37).rgb * 2. - 1., b = texture2D(uSkin, p.xz).rgb * 2. - 1., c = texture2D(uSkin, p.xy + .71).rgb * 2. - 1.;
  return vec4(vec3(0., a.yx) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.xy, 0.) * w.z, dot(vec3(a.z, b.z, c.z), w)); // slope along the surface, tone
}
/** Deeper corners and richer colour from the neighbours than the plain sum of light would have. */
vec3 deepen(vec3 light) { float g = dot(light, vec3(.2126, .7152, .0722)); return uRoomTone * max(mix(vec3(g), light, 1.5), 0.) * (.64 + .36 * clamp(g / .40, 0., 1.)); }
`;

const spot = new Vector3();
/** Whether the planet itself hides a sphere of its own space from an eye in this direction (a unit vector) whose horizon lies `edge` radians from there. */
export function beyond(sphere, matrix, middle, towards, edge) {
  spot.copy(sphere.center).applyMatrix4(matrix).sub(middle); const far = spot.length(), high = Math.max(far + sphere.radius, 12.01), own = sphere.radius < far ? Math.asin(sphere.radius / far) : Math.PI;
  return spot.divideScalar(far || 1).angleTo(towards) - own > edge + Math.acos(11.98 / high);
}

export function createLight(renderer, data, map) {
  const { head } = data, bones = new Float32Array(256 * 16), boneMap = new DataTexture(bones, 4, 256, RGBAFormat, FloatType), who = new DataTexture(data.who, head.who, head.who, RedFormat); boneMap.needsUpdate = who.needsUpdate = true; who.unpackAlignment = 1;
  const size = renderer.capabilities.maxTextureSize >= 4096 ? 2048 : 1024, target = new WebGLRenderTarget(size, size, { type: HalfFloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: new DepthTexture(size, size, UnsignedIntType), generateMipmaps: false }); Object.assign(target.depthTexture, { compareFunction: LessEqualCompare, minFilter: LinearFilter, magFilter: LinearFilter });
  const uniforms = {
    uBones: { value: boneMap }, uWho: { value: who }, uLight: { value: map }, uLightSize: { value: map.image.width }, uMiddle: { value: new Vector3() }, uSpan: { value: head.span / 32767 },
    uShade: { value: target.depthTexture }, uDepth: { value: target.texture }, uShadeMatrix: { value: new Matrix4() }, uShadeScale: { value: null }, uShadeX: { value: new Vector3() }, uShadeY: { value: new Vector3() },
    uSkin: { value: createSkin(256) }, uPaints: { value: Object.values(head.paints).map((c) => linear(c)) }, uGlow: { value: new Color(1., .82, .5) }, uGround: { value: linear(head.paints.earth) },
  };
  uniforms.uShadeScale.value = Object.assign([1, 1, .001, (globalThis.devicePixelRatio ?? 1) < 1.5 ? 30 : 18], {}); // vec4 as a plain list; where pixels are small, their grain is too
  const paintLook = `vec3 uUp;\n${look.replace(/uKey,\s*uUp/, 'uKey')}`; // here "up" is different at every point
  const bonesGlsl = /* glsl */`
    uniform highp sampler2D uBones; uniform float uSpan; attribute vec4 aSpot, aLean, aLight;
    void moved(out vec3 p, out vec3 n, out vec3 rest, out vec4 more) {
      int b = int(aSpot.w + .5); vec4 r0 = texelFetch(uBones, ivec2(0, b), 0), r1 = texelFetch(uBones, ivec2(1, b), 0), r2 = texelFetch(uBones, ivec2(2, b), 0); more = texelFetch(uBones, ivec2(3, b), 0);
      rest = aSpot.xyz * uSpan; p = vec3(dot(r0, vec4(rest, 1.)), dot(r1, vec4(rest, 1.)), dot(r2, vec4(rest, 1.)));
      n = vec3(dot(cross(r1.xyz, r2.xyz), aLean.xyz), dot(cross(r2.xyz, r0.xyz), aLean.xyz), dot(cross(r0.xyz, r1.xyz), aLean.xyz));
    }`;
  const blocks = new ShaderMaterial({
    uniforms: { ...shared, ...uniforms },
    vertexShader: /* glsl */`${bonesGlsl}
      uniform vec3 uPaints[${Object.keys(head.paints).length}]; varying vec3 vWorld, vNormal, vColour, vAmbient, vRest, vFlat; varying vec3 vKind;
      void main() {
        vec3 p, n; vec4 more; moved(p, n, vRest, more); int code = int(aLight.w * 255. + .5);
        vWorld = (modelMatrix * vec4(p, 1.)).xyz; vNormal = mat3(modelMatrix) * n; vColour = uPaints[code % 16]; vAmbient = aLight.rgb * aLight.rgb; vFlat = aLean.xyz; vKind = vec3(aLean.w * 1.0001, float(code / 16 % 2) * more.x, float(code / 32));
        gl_Position = more.y <= .001 ? vec4(0., 0., 2., 1.) : projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: /* glsl */`${paintLook} ${shadowGlsl} ${groundGlsl} ${skinGlsl}
      uniform vec3 uGlow; uniform mat4 modelMatrix; varying vec3 vWorld, vNormal, vColour, vAmbient, vRest, vFlat; varying vec3 vKind; // kind: lies flat (light from the map), glows, water
      void main() {
        vec3 n = normalize(vNormal), view = normalize(cameraPosition - vWorld), ambient = vAmbient; uUp = normalize(vWorld - uMiddle);
        if (vKind.x > .01) ambient = mix(ambient, floorLight(normalize(vRest)), clamp(vKind.x, 0., 1.));
        float seen = planetSeen(vWorld, n); ambient = deepen(ambient); float open = clamp(ambient.g * 2.4, 0., 1.);
        vec4 skin = skinOf(vRest, normalize(vFlat), .4); vec3 colour = vColour * (1. + skin.w * .04); if (vKind.z < .5) n = normalize(n + mat3(modelMatrix) * skin.xyz * .085);
        vec3 c = lit(colour, n, seen, 0., ambient) + sheen(n, view, seen, open);
        if (vKind.z > .5) { float g = 1. - max(dot(n, view), 0.); g *= g * g * g; c += uPaper * (.012 + .3 * g * g) * open; } // black water shows the bright room where one looks along it
        c = mix(c, uGlow * 1.05, vKind.y * .92);
        gl_FragColor = vec4(finish(c), 1.);
      }`,
  });
  const ground = new ShaderMaterial({
    uniforms: { ...shared, ...uniforms },
    vertexShader: 'varying vec3 vRest, vWorld; void main() { vRest = position; vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }',
    fragmentShader: /* glsl */`${paintLook} ${shadowGlsl} ${groundGlsl} ${skinGlsl}
      uniform vec3 uGround; uniform mat4 modelMatrix; varying vec3 vRest, vWorld;
      void main() { vec3 n = normalize(vWorld - uMiddle), view = normalize(cameraPosition - vWorld), ambient = floorLight(normalize(vRest)); uUp = n; float seen = planetSeen(vWorld, n); ambient = deepen(ambient);
        vec3 up = normalize(vRest); vec4 wide = skinOf(vRest, up, .11), fine = skinOf(vRest, up, .43); vec3 colour = uGround * (1. + wide.w * .05 + fine.w * .03); n = normalize(n + mat3(modelMatrix) * (wide.xyz * .07 + fine.xyz * .07)); float rim = 1. - max(dot(uUp, view), 0.); rim *= rim; rim *= rim; // a white planet on white paper needs its edge
        gl_FragColor = vec4(finish((lit(colour, n, seen, 0., ambient) + sheen(n, view, seen, clamp(ambient.g * 2.4, 0., 1.))) * (1. - .17 * rim)), 1.); }`,
  });
  const cast = new ShaderMaterial({ uniforms: { uBones: uniforms.uBones, uSpan: uniforms.uSpan }, vertexShader: `${bonesGlsl} void main() { vec3 p, n, r; vec4 more; moved(p, n, r, more); gl_Position = more.y <= .001 ? vec4(0., 0., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(p, 1.); }`, fragmentShader: 'void main() { gl_FragColor = vec4(gl_FragCoord.z, 0., 0., 1.); }' });

  // --- the shadow picture: an upright box around what the camera sees of the planet, drawn from the window
  const sun = new OrthographicCamera(), scene = new Scene(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), eye = new Vector3(), p = new Vector3(), q = new Vector3(), side = new Vector3(), ahead = new Vector3(), clear = new Color(), before = { target: null, alpha: 1 }; const shapes = []; scene.matrixAutoUpdate = false;
  const taps = uniforms.uShadeScale.value[3];
  function prepare(camera, group, plain = false) {
    const middle = uniforms.uMiddle.value.setFromMatrixPosition(group.matrixWorld); uniforms.uShadeScale.value[3] = plain ? 0 : taps; if (plain) return; eye.setFromMatrixPosition(camera.matrixWorld).sub(middle); const D = Math.max(eye.length(), 12.05), cap = Math.min(Math.acos(12 / D) + .34, 1.75);
    Z.copy(shared.uKey.value); Y.set(0, 1, 0).applyQuaternion(camera.quaternion); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X); eye.normalize(); side.set(1, 0, 0).addScaledVector(eye, -eye.x).normalize(); ahead.crossVectors(eye, side);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9; const view = camera.matrixWorldInverse, project = camera.projectionMatrix;
    for (let i = 0; i <= 12; i++) for (let j = 0; j < 24; j++) for (const r of i < 9 ? [12, 14.5] : [12, 14.5, 17]) {
      const a = cap * i / 12, b = j / 24 * Math.PI * 2; p.copy(eye).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a) * Math.cos(b)).addScaledVector(ahead, Math.sin(a) * Math.sin(b)).multiplyScalar(r);
      q.copy(p).add(middle).applyMatrix4(view); if (q.z < -.05) { q.applyMatrix4(project); if (Math.abs(q.x) > 1.25 || Math.abs(q.y) > 1.25) continue; } else if (q.lengthSq() > 9) continue;
      const x = p.dot(X), y = p.dot(Y), z = p.dot(Z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z);
    }
    if (x1 < x0) { x0 = y0 = -12; x1 = y1 = 12; z0 = -12; }
    const half = Math.ceil((Math.max(x1 - x0, y1 - y0) / 2 + .8) * 2) / 2, texel = 2 * half / size, cx = Math.round((x0 + x1) / 2 / texel) * texel, cy = Math.round((y0 + y1) / 2 / texel) * texel, far = 17.5, deep = far - z0 + .5; // whole texels, so that nothing swims
    Object.assign(sun, { left: -half, right: half, top: half, bottom: -half, near: 0, far: deep }); sun.position.copy(middle).addScaledVector(X, cx).addScaledVector(Y, cy).addScaledVector(Z, far); sun.matrixWorld.makeBasis(X, Y, Z).setPosition(sun.position); sun.matrixAutoUpdate = false; sun.matrixWorldAutoUpdate = false; sun.matrixWorldInverse.copy(sun.matrixWorld).invert(); sun.updateProjectionMatrix();
    uniforms.uShadeMatrix.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); uniforms.uShadeX.value.copy(X); uniforms.uShadeY.value.copy(Y); const s = uniforms.uShadeScale.value; s[0] = 1 / (2 * half); s[1] = 1 / deep; s[2] = .012 / deep;
    for (const it of shapes) { it.matrixWorld.copy(group.matrixWorld); it.visible = group.visible && !beyond(it.geometry.boundingSphere, group.matrixWorld, middle, shared.uKey.value, 1.9); } // dusk reaches a little beyond the edge
    before.target = renderer.getRenderTarget(); const auto = renderer.autoClear; renderer.getClearColor(clear); before.alpha = renderer.getClearAlpha(); renderer.setRenderTarget(target); renderer.setClearColor(0xffffff, 1); renderer.autoClear = true; renderer.render(scene, sun); renderer.autoClear = auto; renderer.setClearColor(clear, before.alpha); renderer.setRenderTarget(before.target);
  }
  return {
    blocks, ground, uniforms, bones, boneMap, prepare, window: new Vector3(-.75, .47, .46).normalize(),
    casts(geometries) { for (const it of geometries) { const shape = new Mesh(it, cast); shape.matrixAutoUpdate = false; shape.matrixWorldAutoUpdate = false; shapes.push(shape); scene.add(shape); } },
    /** For others who stand in the shadow of the planet's houses. */
    shade: { uniforms: Object.fromEntries(['uShade', 'uDepth', 'uShadeMatrix', 'uShadeScale', 'uShadeX', 'uShadeY', 'uMiddle'].map((k) => [k, uniforms[k]])), glsl: shadowGlsl },
    dispose() { target.dispose(); target.depthTexture.dispose(); boneMap.dispose(); who.dispose(); map.dispose(); uniforms.uSkin.value.dispose(); for (const m of [blocks, ground, cast]) m.dispose(); },
  };
}
