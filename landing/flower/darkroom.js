// The camera: takes petals, threads and grains, exposes them on one film, develops it, and draws on it.
import * as glsl from './xray.js';

export const STEPS = 32;       // ribs of a petal, less one
const ROWS = 384;              // petals that can be on the picture

/** Things of one sort, drawn all at once. `data` is filled anew for every picture. */
class Batch {
  constructor(gl, [shape, indices], sizes, room) {
    this.stride = sizes * 4;
    this.data = new Float32Array(room * this.stride);
    this.room = room;
    this.count = 0;
    this.indices = indices.length;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, shape, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < sizes; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, this.stride * 4, i * 16);
      gl.vertexAttribDivisor(i + 1, 1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** The place in `data` for one more, or -1 when it is full. */
  next() { return this.count < this.room ? this.count++ * this.stride : -1; }

  draw(gl) {
    if (!this.count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * this.stride);
    gl.bindVertexArray(this.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.indices, gl.UNSIGNED_SHORT, 0, this.count);
  }
}

function grid(columns, rows) {
  const shape = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) shape.push(i / columns * 2 - 1, j / rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = j * (columns + 1) + i, b = a + columns + 1;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return [new Float32Array(shape), new Uint16Array(indices)];
}

/** A strip: the first number runs along it, 0..1, the second across, -1..1. */
function ribbon(steps) {
  const shape = [], indices = [];
  for (let i = 0; i <= steps; i++) shape.push(i / steps, -1, i / steps, 1);
  for (let i = 0; i < steps * 2; i += 2) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  return [new Float32Array(shape), new Uint16Array(indices)];
}

const square = [new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), new Uint16Array([0, 1, 2, 2, 1, 3])];

function program(gl, vertex, fragment) {
  const it = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(shader), type === gl.VERTEX_SHADER ? 'vertex' : 'fragment');
    gl.attachShader(it, shader);
  }
  gl.linkProgram(it);
  if (!gl.getProgramParameter(it, gl.LINK_STATUS) && !gl.isContextLost()) console.error(gl.getProgramInfoLog(it));
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(it, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(it, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(it, name);
  }
  return { it, at };
}

/** The four grey tiles of veins.webp become two layers of two channels. */
function leaves(gl, image) {
  const size = image.width / 2;
  const sheet = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d', { willReadFrequently: true });
  sheet.drawImage(image, 0, 0);
  const grey = sheet.getImageData(0, 0, image.width, image.height).data;
  const out = new Uint8Array(size * size * 4);
  for (let layer = 0, o = 0; layer < 2; layer++) for (let y = size - 1; y >= 0; y--) for (let x = 0; x < size; x++) {
    const p = (y * image.width + layer * size + x) * 4;
    out[o++] = grey[p];
    out[o++] = grey[p + size * image.width * 4];
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RG8, size, size, 2);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, size, size, 2, gl.RG, gl.UNSIGNED_BYTE, out);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return texture;
}

/** Some chips promise the format of the film and cannot draw on it. */
function sensitive(gl) {
  const texture = gl.createTexture(), frame = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, 4, 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const fine = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(frame);
  gl.deleteTexture(texture);
  return fine;
}

export function createFilm(canvas, image) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) || !sensitive(gl)) return null;

  const petal = program(gl, glsl.petalVertex, glsl.petalFragment);
  const thread = program(gl, glsl.threadVertex, glsl.threadFragment);
  const grain = program(gl, glsl.grainVertex, glsl.grainFragment);
  const develop = program(gl, glsl.fullVertex, glsl.developFragment);
  const line = program(gl, glsl.inkVertex, glsl.inkFragment);
  const stroke = program(gl, glsl.strokeVertex, glsl.inkFragment);
  const point = program(gl, glsl.pointVertex, glsl.pointFragment);
  const full = gl.createVertexArray();

  const film = {
    large: new Batch(gl, grid(24, STEPS), 6, 260),
    small: new Batch(gl, grid(8, STEPS / 2), 6, 260),
    threads: new Batch(gl, ribbon(12), 3, 600),
    grains: new Batch(gl, square, 2, 1400),
    lines: new Batch(gl, ribbon(STEPS), 8, 1800),
    strokes: new Batch(gl, ribbon(10), 3, 160),
    points: new Batch(gl, square, 2, 24),
    ribs: new Float32Array(ROWS * (STEPS + 1) * 4),
    rows: 0,
    quiet: new Float32Array(16),
    hush: new Float32Array(4),
    reach: 95,
    light: 1,
  };
  /** Room for the ribs of one more petal: its row, or -1. */
  film.row = () => (film.rows < ROWS ? film.rows++ : -1);

  const veins = leaves(gl, image), ribs = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, ribs);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, STEPS + 1, ROWS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const target = gl.createFramebuffer(), plate = gl.createFramebuffer(), sheet = gl.createRenderbuffer();
  const most = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RG16F, gl.SAMPLES)?.[0] ?? 0);
  let ink = null, width = 0, height = 0, samples = 0;

  /** Sizes of the canvas and of the exposure; `fine`: several samples per pixel. */
  film.resize = (w, h, inkWidth, inkHeight, fine) => {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (inkWidth === width && inkHeight === height && samples === (fine ? most : 0)) return;
    samples = fine ? most : 0;
    [width, height] = [inkWidth, inkHeight];
    if (ink) gl.deleteTexture(ink);
    ink = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, ink);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.RG16F, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ink, 0);
    if (!samples) return;
    gl.bindRenderbuffer(gl.RENDERBUFFER, sheet);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RG16F, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, plate);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, sheet);
  };

  film.clear = () => {
    film.rows = 0;
    for (const it of [film.large, film.small, film.threads, film.grains, film.lines, film.strokes, film.points]) it.count = 0;
  };

  /** view: focal x and y, middle x and y (in clip space), lean x and y, distance. dot: canvas pixels per CSS pixel. */
  film.expose = (view, dot, noise) => {
    const use = ({ it, at }, w, h) => {
      gl.useProgram(it);
      if (at.uLens) gl.uniform4f(at.uLens, view.fx, view.fy, view.cx, view.cy);
      if (at.uEye) gl.uniform3f(at.uEye, view.leanX, view.leanY, view.distance);
      if (at.uSize) gl.uniform2f(at.uSize, w, h);
      if (at.uRibs) gl.uniform1i(at.uRibs, 1);
      if (!at.uQuiet) return;
      gl.uniform4fv(at.uQuiet, film.quiet);
      gl.uniform1fv(at.uHush, film.hush);
      gl.uniform1f(at.uReach, film.reach);
      gl.uniform1f(at.uDot, dot);
    };
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, ribs);
    if (film.rows) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, STEPS + 1, film.rows, gl.RGBA, gl.FLOAT, film.ribs);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, veins);

    gl.bindFramebuffer(gl.FRAMEBUFFER, samples ? plate : target);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    use(petal, width, height);
    film.large.draw(gl);
    film.small.draw(gl);
    use(thread, width, height);
    film.threads.draw(gl);
    use(grain, width, height);
    film.grains.draw(gl);

    gl.disable(gl.BLEND);
    if (samples) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, plate);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, ink);
    gl.generateMipmap(gl.TEXTURE_2D);
    use(develop, canvas.width, canvas.height);
    gl.uniform1f(develop.at.uLight, film.light);
    gl.uniform1f(develop.at.uGrain, noise);
    gl.bindVertexArray(full);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // white ink, over everything
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(line, canvas.width, canvas.height);
    film.lines.draw(gl);
    use(stroke, canvas.width, canvas.height);
    film.strokes.draw(gl);
    use(point, canvas.width, canvas.height);
    film.points.draw(gl);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
  return film;
}
