// Draws the white room and the windows, each with the program of its own world.

import { worlds, vertex, fragment, backdrop } from './paintings.js';
import { noiseTexture } from './noise.js';

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function createStage(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const quietly = gl.getExtension('KHR_parallel_shader_compile'), info = gl.getExtension('WEBGL_debug_renderer_info');
  const slow = /swiftshader|llvmpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  let programs, room, calm, glows;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    }
    gl.bindAttribLocation(p, 0, 'corner');
    gl.linkProgram(p);
    return { p, u: null, born: 0 };
  }

  /** Ready to draw with? Asks without waiting where the browser can. */
  function ready(one, now) {
    if (one.u) return true;
    if (one.failed || (quietly && !gl.getProgramParameter(one.p, quietly.COMPLETION_STATUS_KHR))) return false;
    if (!gl.getProgramParameter(one.p, gl.LINK_STATUS)) {
      one.failed = true;
      if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(one.p), ...gl.getAttachedShaders(one.p).map((s) => gl.getShaderInfoLog(s)));
      return false;
    }
    one.u = {};
    for (let i = gl.getProgramParameter(one.p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(one.p, i);
      one.u[name] = gl.getUniformLocation(one.p, name);
    }
    one.born = now;
    return true;
  }

  function build() {
    room = program(backdrop.vertex, backdrop.fragment);
    programs = worlds.map((world) => program(vertex, fragment(world)));
    calm = worlds.map((world) => rgb(world.calm));
    glows = worlds.map((world) => rgb(world.glow));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    noiseTexture(gl);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  build();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', build);

  return {
    /** No graphics card: the processor draws. */
    slow,
    /** `type`: the rectangle of the type as centre and half size. A world that fills the screen calms down there. */
    draw(windows, now, type) {
      const { width, height } = canvas;
      gl.viewport(0, 0, width, height);
      if (!ready(room, now)) return;
      gl.disable(gl.BLEND);
      gl.useProgram(room.p);
      gl.uniform2f(room.u.canvas, width, height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND);
      let last = null;
      for (const w of windows) {
        const one = programs[w.world];
        if (!ready(one, now) || !w.seen) continue;
        // at first they step out of the white, the near ones before the far ones
        const born = Math.min(1, Math.max(0, (now - one.born) / 900 - w.depth * 0.012));
        const fog = 1 - (1 - w.fog) * born * (2 - born);
        if (fog > 0.995) continue;
        const { u } = one;
        if (one !== last) { gl.useProgram(one.p); gl.uniform2f(u.canvas, width, height); last = one; }
        gl.uniform4fv(u.right, w.right);
        gl.uniform4fv(u.up, w.up);
        gl.uniform4fv(u.centre, w.centre);
        gl.uniform2fv(u.size, w.size);
        gl.uniform3fv(u.eye, w.eye);
        gl.uniform2fv(u.shift, w.shift);
        gl.uniform1f(u.margin, Math.max(w.halo, w.soft * 1.05 + 0.01));
        gl.uniform1f(u.halo, w.halo);
        gl.uniform1f(u.spread, w.spread);
        gl.uniform1f(u.soft, w.soft);
        gl.uniform1f(u.t, w.clock);
        gl.uniform1f(u.wake, w.wake.x);
        gl.uniform1f(u.seed, w.seed);
        gl.uniform1f(u.fog, fog);
        const c = calm[w.world], k = w.hush ?? 0;
        gl.uniform4f(u.quiet, type.u, type.v, type.w, type.h);
        gl.uniform4f(u.hush, c[0], c[1], c[2], k * worlds[w.world].hush);
        const g = glows[w.world];
        gl.uniform4f(u.spill, g[0], g[1], g[2], worlds[w.world].warmth * w.shine);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
  };
}
