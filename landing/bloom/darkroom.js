// The camera: takes petals, threads and grains, exposes them on one film and develops it.
import * as glsl from './xray.js';

/** Things of one sort, drawn all at once. `data` is filled anew for every picture. */
class Batch {
  constructor(gl, shape, indices, sizes, room) {
    this.stride = sizes.length * 4;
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
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, this.stride * 4, i * 16);
      gl.vertexAttribDivisor(i + 1, 1);
    });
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

function grid(columns, rows, x) {
  const shape = [], indices = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) shape.push(x(i / columns, j / rows), j / rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const a = j * (columns + 1) + i, b = a + columns + 1;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return [new Float32Array(shape), new Uint16Array(indices)];
}

/** A strip: the first number runs along it, the second across. */
function ribbon(steps) {
  const [shape, indices] = grid(steps, 1, (x) => x);
  for (let i = 1; i < shape.length; i += 2) shape[i] = shape[i] * 2 - 1;
  return [shape, indices];
}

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

export function createFilm(canvas, image) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;

  const petal = program(gl, glsl.petalVertex, glsl.petalFragment);
  const thread = program(gl, glsl.threadVertex, glsl.threadFragment);
  const grain = program(gl, glsl.grainVertex, glsl.grainFragment);
  const develop = program(gl, glsl.fullVertex, glsl.developFragment);
  const full = gl.createVertexArray();

  const lots = [4, 4, 4, 4, 4, 4, 4];
  const film = {
    large: new Batch(gl, ...grid(26, 40, (x) => x * 2 - 1), lots, 260),
    small: new Batch(gl, ...grid(10, 12, (x) => x * 2 - 1), lots, 1500),
    threads: new Batch(gl, ...ribbon(12), [4, 4, 4], 900),
    grains: new Batch(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), new Uint16Array([0, 1, 2, 2, 1, 3]), [4, 4, 4], 4200),
    quiet: new Float32Array(12),
    hush: new Float32Array(3),
    reach: 125,
  };
  const veins = leaves(gl, image);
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

  film.clear = () => { film.large.count = film.small.count = film.threads.count = film.grains.count = 0; };

  /** view: focal x and y, middle x and y (in clip space), lean x and y, distance. */
  film.expose = (view, dot, noise) => {
    const use = ({ it, at }) => {
      gl.useProgram(it);
      gl.uniform4f(at.uLens, view.fx, view.fy, view.cx, view.cy);
      gl.uniform3f(at.uEye, view.leanX, view.leanY, view.distance);
      if (at.uSize) gl.uniform2f(at.uSize, width, height);
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, samples ? plate : target);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, veins);
    gl.bindTexture(gl.TEXTURE_2D, null);
    use(petal);
    film.large.draw(gl);
    film.small.draw(gl);
    use(thread);
    film.threads.draw(gl);
    use(grain);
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
    gl.useProgram(develop.it);
    gl.uniform2f(develop.at.uSize, canvas.width, canvas.height);
    gl.uniform4fv(develop.at.uQuiet, film.quiet);
    gl.uniform1fv(develop.at.uHush, film.hush);
    gl.uniform1f(develop.at.uDot, dot);
    gl.uniform1f(develop.at.uReach, film.reach);
    gl.uniform1f(develop.at.uGrain, noise);
    gl.bindVertexArray(full);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  };
  film.gl = gl;
  return film;
}
