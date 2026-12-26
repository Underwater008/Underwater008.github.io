// Letters on a picture. Some times a second the finished picture is looked at from afar (a map of 96 x 60 cells: brightest, darkest); titles use the map to
// find quiet ground, and under words that cannot move the land gets as dark as white letters need, and no darker.
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OrthographicCamera, RawShaderMaterial, Scene, GLSL3, Vector2 } from 'three';

const MOST = 16, COLUMNS = 96, ROWS = 60, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const linear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + .055) / 1.055) ** 2.4));
const WHITE = 1.05 / 4.8 - .05, DARK = .0585 * 4.8 - .05; // the brightest ground for white letters, the darkest for graphite ones
const HALO = .24, beyond = (need) => Math.max(0, 1 - (1 - need) / (1 - HALO)); // so much of it the soft edge of a title's own letters does (style.css; measured on the small, thin distances); the shade does the rest
const whiteNeeds = (high) => 1 - Math.pow(Math.min(1, WHITE / Math.max(high, 1e-4)), 1 / 2.2), darkNeeds = (low) => { if (low >= DARK) return 0; const g = Math.pow(Math.max(low, 0), 1 / 2.2); return clamp((Math.pow(DARK, 1 / 2.2) - g) / (.76 - g), 0, 1); };

export function createShade(renderer) {
  const gl = renderer.getContext(), quad = new InstancedBufferGeometry(), scene = new Scene(), eye = new OrthographicCamera(), size = new Vector2(1, 1);
  quad.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 2, 1, 0, 3, 2]);
  const box = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage), look = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage); quad.setAttribute('box', box); quad.setAttribute('look', look);
  const mesh = new Mesh(quad, new RawShaderMaterial({
    glslVersion: GLSL3, transparent: true, depthTest: false, depthWrite: false, uniforms: { uSize: { value: size } },
    vertexShader: `in vec3 position; in vec4 box; in vec3 look; uniform vec2 uSize; out vec2 vAt; flat out vec2 vHalf; flat out vec3 vLook;
      void main() { vLook = look; vHalf = box.zw * .5; vec2 r = vHalf + look.z; vAt = (position.xy * 2. - 1.) * r; vec2 p = box.xy + vHalf + vAt; gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.); }`,
    fragmentShader: `precision highp float; in vec2 vAt; flat in vec2 vHalf; flat in vec3 vLook; out vec4 colour;
      void main() { // like the shadow of a cloud: a bell that is highest behind the words and has no edge anywhere
        vec2 core = max(vHalf - vec2(26., 10.), 0.), d = max(abs(vAt) - core, 0.) / (vLook.z + vHalf - core); float r = dot(d, d), a = (exp(-3.1 * r) - .045) / .955; a = max(a, 0.) * vLook.x;
        a += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012 * step(.002, a); colour = vec4(vec3(.72, .765, .795) * vLook.y, clamp(a, 0., 1.)); }`,
  }));
  mesh.frustumCulled = false; scene.add(mesh);

  // ---- the look from afar: the picture is copied on the card, made small there, and fetched when it is ready
  const program = gl.createProgram(), part = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\n${text}`); gl.compileShader(s); gl.attachShader(program, s); };
  part(gl.VERTEX_SHADER, 'void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }');
  part(gl.FRAGMENT_SHADER, `precision highp float; uniform sampler2D uPicture; uniform vec2 uCell; out vec4 colour;
    void main() { vec2 at = floor(gl_FragCoord.xy); float up[5] = float[5](0., 0., 0., 0., 0.), down[5] = float[5](1., 1., 1., 1., 1.);
      for (int i = 0; i < 25; i++) {
        float l = dot(texelFetch(uPicture, ivec2((at + (vec2(i % 5, i / 5) + .5) / 5.) * uCell), 0).rgb, vec3(.2126, .7152, .0722)), a = l, b = l, t;
        for (int k = 0; k < 5; k++) { if (a > up[k]) { t = up[k]; up[k] = a; a = t; } if (b < down[k]) { t = down[k]; down[k] = b; b = t; } }
      }
      colour = vec4(up[4], down[4], 0., 1.); }`); // the fifth of 25 from above and from below: thin lines and sparks do not count
  gl.linkProgram(program); const uCell = gl.getUniformLocation(program, 'uCell'), uPicture = gl.getUniformLocation(program, 'uPicture');
  const picture = gl.createTexture(), small = gl.createTexture(), target = gl.createFramebuffer(), nothing = gl.createVertexArray(), buffer = gl.createBuffer(), data = new Uint8Array(COLUMNS * ROWS * 4), high = new Float32Array(COLUMNS * ROWS), low = new Float32Array(COLUMNS * ROWS);
  let fence = null, wait = 0, wide = 0, tall = 0, known = false, looks = 0, W = 1, H = 1;
  gl.bindTexture(gl.TEXTURE_2D, small); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, COLUMNS, ROWS); gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0);
  renderer.resetState();

  function lookOver() {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picture);
    if (w !== wide || h !== tall) { wide = w; tall = h; gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 0, 0, w, h, 0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } else gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, COLUMNS, ROWS); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.useProgram(program); gl.uniform1i(uPicture, 0); gl.uniform2f(uCell, w / COLUMNS, h / ROWS); gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, data.length, gl.STREAM_READ); gl.readPixels(0, 0, COLUMNS, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); renderer.resetState();
  }
  function fetch_() {
    const s = gl.clientWaitSync(fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(fence); fence = null; if (s === gl.WAIT_FAILED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    for (let i = 0; i < high.length; i++) { high[i] = linear[data[i * 4]]; low[i] = linear[data[i * 4 + 1]]; } known = true; looks++;
  }
  const range = { high: 0, low: 1 };
  /** The brightest and the darkest there is in a box of the window. */
  function between(x, y, w, h) {
    const x0 = clamp(Math.floor(x / W * COLUMNS), 0, COLUMNS - 1), x1 = clamp(Math.floor((x + w) / W * COLUMNS), 0, COLUMNS - 1), y0 = clamp(Math.floor((1 - (y + h) / H) * ROWS), 0, ROWS - 1), y1 = clamp(Math.floor((1 - y / H) * ROWS), 0, ROWS - 1); range.high = 0; range.low = 1;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const n = j * COLUMNS + i; if (high[n] > range.high) range.high = high[n]; if (low[n] < range.low) range.low = low[n]; } return range;
  }

  const pads = new Map();
  /** One box of words. ink: white letters (0) or graphite (1), two: it may be either; goes: the height they are moving to; shown: the ink as one sees it; now: how strong the shade is.
   *  atX, atY: where the place they belong to is in the window, free: 1 when they move with it; about: words that stand still look so far around them, for what comes. */
  function pad(id) { if (!pads.has(id)) pads.set(id, { x: 0, y: 0, w: 0, h: 0, on: 0, soft: 40, least: 0, two: false, need: 0, now: 0, ink: 0, shown: 0, goes: 0, went: 0, held: 0, long: 0, from: 0, age: 0, measured: false, atX: 0, atY: 0, free: 0, askX: 0, askY: 0, seenX: 0, seenY: 0, about: 0 }); return pads.get(id); }

  /** Titles choose between two inks, and seldom: for the place they are going to, as soon as that changes; else only when the other ink has been better for a while. Returns how much shade they need where they are now. */
  function either(p, dt) {
    // the picture is a moment old, and since then the eye has turned: what is behind the words now was then where their place was
    const in_ = .7 * W / COLUMNS, w = Math.max(1, p.w - 2 * in_), x = p.x + in_ + clamp(p.seenX - p.atX, -W / 3, W / 3) * p.free, dy = clamp(p.seenY - p.atY, -H / 3, H / 3) * p.free, r = between(x, p.goes + dy, w, p.h), a = whiteNeeds(r.high), b = darkNeeds(r.low), better = p.ink ? b - a : a - b, goes = Math.abs(p.goes - p.went) > 24;
    p.age = p.measured ? looks - p.from : 0; p.held += dt; p.long = better > .08 ? p.long + dt * (better > .25 ? 4 : 1) : 0; p.went = p.goes;
    if (!p.measured) { p.ink = b < a ? 1 : 0; p.held = p.long = 0; p.from = looks; } else if (better > .08 && (goes || p.age < 3 || p.long > 1.6 && p.held > 2)) { p.ink = 1 - p.ink; p.held = p.long = 0; }
    between(x, p.y + dy, w, p.h); return p.ink ? darkNeeds(range.low) : whiteNeeds(range.high);
  }

  const best = { need: 0, ink: 0 };
  return {
    pad, pads,
    /** How much shade words would need there, and in which ink they would need less; null while nothing is known. was: the ink they have now. */
    needs(x, y, w, h, was = 0) { if (!known) return null; const r = between(x, y, w, h), a = whiteNeeds(r.high), b = darkNeeds(r.low); best.ink = was ? (a + .08 < b ? 0 : 1) : (b + .08 < a ? 1 : 0); best.need = best.ink ? b : a; return best; },
    /** list: the pads that count now. Call it when the land is drawn: it looks, then it shades. */
    draw(list, width, height, dt) {
      W = width; H = height; size.set(W, H); wait -= dt; 
      if (fence) { fetch_(); if (!fence) for (const p of list) { p.seenX = p.askX; p.seenY = p.askY; } }
      for (const p of list) if (!p.measured) { p.askX = p.seenX = p.atX; p.askY = p.seenY = p.atY; }
      if (!fence && wait <= 0) { wait = .2; lookOver(); for (const p of list) { p.askX = p.atX; p.askY = p.atY; } }
      let n = 0, foot = 0, top = height;
      for (const p of list) {
        if (known && p.w) {
          if (p.two) p.need = beyond(either(p, dt)); else p.need = Math.max(whiteNeeds(between(p.x - p.about, p.y - p.about, p.w + 2 * p.about, p.h + 2 * p.about).high), p.least);
          if (!p.measured) { p.now = p.need; p.measured = true; }
        }
        const k = 1 - Math.exp(-dt * (p.two && p.need > p.now ? 12 : 6)); p.now += (p.need - p.now) * k; const a = Math.min(1, p.now * p.on * 1.12); if (a < .004 || n >= MOST - 1) continue; // the bell is a little lower at the ends of the words
        if (p.foot) { foot = Math.max(foot, a); top = Math.min(top, p.y); continue; }
        box.setXYZW(n, p.x, p.y, p.w, p.h); look.setXYZ(n, a, p.two ? p.shown : 0, p.soft); n++;
      }
      if (foot) { box.setXYZW(n, -90, top, width + 180, height - top + 90); look.setXYZ(n, foot, 0, 170); n++; } // words at the lower edge share one shade from side to side: a dark foreground and no stains
      if (!n) return; quad.instanceCount = n; box.needsUpdate = look.needsUpdate = true;
      const before = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, eye); renderer.autoClear = before;
    },
  };
}
