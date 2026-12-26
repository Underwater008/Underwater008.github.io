// The page under the blocks, and the shadows on it. They are real: from every point of the page many rays go up, a hundred to the window
// and some more into the room. Drawn the other way round this is cheap: for every ray direction the plain bodies of all blocks are pushed
// along it down onto the page and counted there, each direction once. High blocks are counted apart from low ones, so that the steps
// between the directions can be smoothed away without softening what almost touches. The colour of a block falls onto the page the same way.
// The rays to the window and those into the room are drawn in turns, one half in every picture: soft shadows do not show it.
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LessDepth, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, FrontSide, Matrix4, Color } from 'three';
import { light as glow, look } from '../look.js';

const kept = new Color(), WINDOW = 112, ROOM = 72, SIZE = [512, 352];

/** bodies: [{ geometry (plain, low), tint }], world: shared uniforms with uBlockMatrix, uBlockTint, uKey … */
export function createFloor(renderer, bodies, world) {
  const map = { value: new Vector4(0, 0, 9, 9 * SIZE[1] / SIZE[0]) }, position = [], normal = [], block = [], index = [];
  // every ray counts once, for the first face it meets here: so faces are kept from low to high, and so are the blocks, anew for every picture
  const parts = bodies.map((g, b) => {
    const first = position.length / 3, start = index.length, y = g.attributes.position, faces = []; position.push(...y.array); normal.push(...g.attributes.normal.array); for (let i = 0; i < y.count; i++) block.push(b);
    for (let i = 0; i < g.index.count; i += 3) { const f = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)]; faces.push([y.getY(f[0]) + y.getY(f[1]) + y.getY(f[2]), f]); } faces.sort((a, b) => a[0] - b[0]); for (const [, f] of faces) index.push(first + f[0], first + f[1], first + f[2]);
    return { start, count: index.length - start };
  });
  // two bundles of rays, spread like the seeds of a sunflower: to the window (thinner towards its rim), and into the room as a floor sees it
  const bundle = (count, make) => { const rays = []; for (let i = 0; i < count; i++) rays.push(...make((i + .5) / count, i * 2.399963)); return new InstancedBufferAttribute(new Float32Array(rays), 2); };
  const toWindow = bundle(WINDOW, (u, a) => { const r = Math.pow(u, .62); return [r * Math.cos(a), r * Math.sin(a)]; }), toRoom = bundle(ROOM, (u, a) => { const r = Math.sqrt(u) * .985; return [r * Math.cos(a + 1), r * Math.sin(a + 1)]; });
  const all = new Uint32Array(index), sorted = new BufferAttribute(new Uint32Array(index), 1).setUsage(DynamicDrawUsage), last = [], corners = new BufferAttribute(new Float32Array(position), 3), sides = new BufferAttribute(new Float32Array(normal), 3), blocks = new BufferAttribute(new Float32Array(block), 1);
  const bodiesAlong = (rays) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', corners); g.setAttribute('normal', sides); g.setAttribute('block', blocks); g.setAttribute('ray', rays); g.setIndex(sorted); g.instanceCount = rays.count; return g; };

  const target = (count, depth) => { const t = new WebGLRenderTarget(...SIZE, { count, type: HalfFloatType, format: RGBAFormat, depthBuffer: depth, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }); return t; };
  const window = target(1, true), room = target(2, true), light = target(1, false), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1), count = bodies.length;
  const uniforms = { ...world, uFloorMap: map, uKeyX: { value: new Vector3() }, uKeyY: { value: new Vector3() } };
  /** The plain bodies of all blocks, pushed down along every ray of a bundle. Each ray lies a little nearer than the one before and so counts once. */
  const cast = (rays, into) => {
    const mesh = new Mesh(bodiesAlong(rays), new ShaderMaterial({
      uniforms, depthFunc: LessDepth, side: FrontSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, transparent: true, defines: { [into]: 1 },
      vertexShader: /* glsl */`${glow}
        uniform mat4 uBlockMatrix[${count}]; uniform vec3 uBlockTint[${count}], uKeyX, uKeyY; uniform vec4 uFloorMap; attribute float block; attribute vec2 ray; varying float vHigh; varying vec3 vGlow;
        void main() {
          int b = int(block + .5); vec3 p = (uBlockMatrix[b] * vec4(position, 1.)).xyz;
          #ifdef WINDOW
          vec3 a = normalize(uKey + (uKeyX * ray.x + uKeyY * ray.y) * .60);
          #else
          vec3 a = vec3(ray.x, sqrt(max(1. - dot(ray, ray), .02)), ray.y);
          #endif
          a.y = max(a.y, .2); float high = max(p.y, -1.); vHigh = max(high, 0.); high /= 1. + vHigh * .12; // what floats high throws its shadow a little closer than it would
          vec2 at = p.xz - a.xz / a.y * high; gl_Position = vec4((at - uFloorMap.xy) / uFloorMap.zw, 1. - 2. * float(gl_InstanceID + 1) / ${(rays.count + 1).toFixed(1)}, 1.);
          #ifdef ROOM
          vec3 n = normalize(mat3(uBlockMatrix[b]) * normal); vGlow = uBlockTint[b] * (KEY * window(dot(n, uKey)) + room(n) * (vHigh + .1) / (vHigh + .6)) / (1. + vHigh * vHigh * .6);
          #endif
        }`,
      fragmentShader: /* glsl */`precision highp float; varying float vHigh; varying vec3 vGlow;
        #ifdef ROOM
        layout(location = 1) out vec4 oGlow;
        #endif
        void main() {
          float a = smoothstep(.25, 1.1, vHigh), b = smoothstep(1.3, 3.2, vHigh); gl_FragColor = vec4(vec3(1. - a, a * (1. - b), a * b) / ${rays.count.toFixed(1)}, 0.);
          #ifdef ROOM
          oGlow = vec4(vGlow / ${rays.count.toFixed(1)}, 0.);
          #endif
        }`,
    })), scene = new Scene().add(mesh); mesh.frustumCulled = false; scene.matrixWorldAutoUpdate = false; return { mesh, scene };
  };
  const casts = [cast(toWindow, 'WINDOW'), cast(toRoom, 'ROOM')]; let turn = false;

  const screen = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const smooth = new Mesh(screen, new ShaderMaterial({
    uniforms: { ...world, tWindow: { value: window.texture }, tRoom: { value: room.textures[0] }, tGlow: { value: room.textures[1] }, uFloorMap: map }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`precision highp float; ${look}
      uniform sampler2D tWindow, tRoom, tGlow; uniform vec4 uFloorMap; varying vec2 vUv;
      vec3 around(sampler2D map, float radius, int many) { // radius on the page, in units
        float texel = uFloorMap.z * 2. / ${SIZE[0].toFixed(1)}, lod = max(0., log2(radius / texel * .55)); vec3 sum = vec3(0.);
        for (int i = 0; i < many; i++) { float r = sqrt((float(i) + .5) / float(many)) * radius, a = float(i) * 2.399963; sum += textureLod(map, vUv + vec2(cos(a), sin(a)) * r / (uFloorMap.zw * 2.), lod).rgb; }
        return sum / float(many);
      }
      void main() {
        // where the page lies open one wide look is enough; the nearer the shadow, the closer it looks
        vec3 hidden = textureLod(tWindow, vUv, 5.).rgb, closed = textureLod(tRoom, vUv, 5.).rgb, glow = textureLod(tGlow, vUv, 5.).rgb; float h = smoothstep(5e-4, .012, dot(hidden, vec3(1.))), c = smoothstep(.03, .08, dot(closed, vec3(1.)));
        if (h > 0.) hidden = mix(hidden, vec3(around(tWindow, .045, 5).r, around(tWindow, .19, 9).g, around(tWindow, .46, 9).b), h);
        if (c > 0.) { closed = mix(closed, vec3(around(tRoom, .07, 5).r, around(tRoom, .34, 9).g, around(tRoom, .8, 9).b), c); glow = mix(glow, around(tGlow, .16, 7), c); }
        float w = window(dot(uUp, uKey)); vec3 r = room(uUp), full = KEY * w + r;
        vec3 l = (KEY * w * max(0., 1. - dot(hidden, vec3(1.))) + r * max(0., 1. - dot(closed, vec3(1.))) + glow) / full;
        l = pow(max(l, 0.), vec3(.82, .87, .92)); // printed lighter than nature, and a little warm
        float far = length(vUv * 2. - 1.); gl_FragColor = vec4(mix(l, vec3(1.), smoothstep(.3, .98, far)), 1.); // the page has no end: the shadows lose themselves on it
      }`,
  })), smoothScene = new Scene().add(smooth); smooth.frustumCulled = false; smoothScene.matrixWorldAutoUpdate = false;

  const page = new Mesh(screen, new ShaderMaterial({ // the page itself, behind everything
    uniforms: { ...world, uFloor: { value: light.texture }, uFloorMap: map, uUnproject: { value: new Matrix4() } }, depthWrite: false,
    vertexShader: 'uniform mat4 uUnproject; varying vec3 vRay; void main() { vec4 p = uUnproject * vec4(position.xy, 1., 1.); vRay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: /* glsl */`precision highp float; ${look}
      uniform sampler2D uFloor; uniform vec4 uFloorMap; uniform float uFloorOn; varying vec3 vRay;
      vec3 bicubic(sampler2D map, vec2 uv) { // smooth between the texels: four fetches for sixteen
        vec2 size = vec2(${SIZE.map((s) => s.toFixed(1)).join(', ')}), p = uv * size - .5, f = fract(p); p -= f;
        vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w3 = f * f * (-.5 + .5 * f), b0 = (1. - f) * (1. - f) * (1. - f) / 6., b1 = (4. - 6. * f * f + 3. * f * f * f) / 6., b3 = f * f * f / 6., b2 = 1. - b0 - b1 - b3, s0 = b0 + b1, s1 = b2 + b3, a = (p - .5 + b1 / s0) / size, b = (p + 1.5 + b3 / s1) / size;
        return (texture2D(map, a).rgb * s0.x + texture2D(map, vec2(b.x, a.y)).rgb * s1.x) * s0.y + (texture2D(map, vec2(a.x, b.y)).rgb * s0.x + texture2D(map, b).rgb * s1.x) * s1.y;
      }
      void main() {
        vec3 l = vec3(1.); if (vRay.y < -1e-4) { vec2 at = (cameraPosition.xz - vRay.xz * cameraPosition.y / vRay.y - uFloorMap.xy) / uFloorMap.zw * .5 + .5; if (at.x > 0. && at.y > 0. && at.x < 1. && at.y < 1.) l = mix(l, bicubic(uFloor, at), uFloorOn); }
        gl_FragColor = vec4(finish(uPaper * l), 1.);
      }`,
  })); page.frustumCulled = false; page.renderOrder = 10;

  return {
    page, texture: light.texture, map,
    /** Works out the light on the page. x, z, wide: which part of it; order: the blocks that are there, the lowest first. Window and room take turns, unless something has jumped. */
    prepare(x, z, wide, order, jumped) {
      let same = order.length === last.length; for (let k = 0; same && k < order.length; k++) same = order[k] === last[k];
      if (!same) { jumped = true; last.length = 0; let to = 0; for (const i of order) last.push(i); for (const i of order) { const { start, count } = parts[i]; sorted.array.set(all.subarray(start, start + count), to); to += count; } sorted.needsUpdate = true; for (const { mesh } of casts) mesh.geometry.setDrawRange(0, to); }
      map.value.set(x, z, wide, wide * SIZE[1] / SIZE[0]); const key = world.uKey.value, { uKeyX: kx, uKeyY: ky } = uniforms; kx.value.set(0, 1, 0).cross(key).normalize(); ky.value.crossVectors(key, kx.value);
      const before = renderer.getRenderTarget(), clear = renderer.autoClear, alpha = renderer.getClearAlpha(), colour = renderer.getClearColor(kept); renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
      turn = !turn; if (jumped || turn) { renderer.setRenderTarget(window); renderer.render(casts[0].scene, eye); } if (jumped || !turn) { renderer.setRenderTarget(room); renderer.render(casts[1].scene, eye); }
      renderer.setRenderTarget(light); renderer.render(smoothScene, eye);
      renderer.setRenderTarget(before); renderer.autoClear = clear; renderer.setClearColor(colour, alpha);
    },
    look(camera) { page.material.uniforms.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); },
    dispose() { for (const it of [window, room, light, screen]) it.dispose(); for (const { mesh } of casts) { mesh.geometry.dispose(); mesh.material.dispose(); } smooth.material.dispose(); page.material.dispose(); },
  };
}
