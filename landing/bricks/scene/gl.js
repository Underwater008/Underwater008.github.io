// The little WebGL2 this page needs: programs, meshes with instances, matrices.

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
`;

/** One texture unit per sampler name, the same in every program. */
const UNITS = { uShadow: 0, uDepth: 1, uGrid: 2, uGlyphs: 3, uScene: 4 };

export function createProgram(gl, vertex, fragment, defines = '') {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, HEAD + defines + source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    program[type] = shader;
  }
  gl.linkProgram(program);

  let setters = null;
  function ready() {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const logs = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((t) => gl.getShaderInfoLog(program[t])).join('\n');
      throw new Error(`Shader: ${logs}${gl.getProgramInfoLog(program)}`);
    }
    gl.useProgram(program);
    setters = [];
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(program, i);
      const at = gl.getUniformLocation(program, name);
      if (name in UNITS) { gl.uniform1i(at, UNITS[name]); continue; }
      const set = {
        [gl.FLOAT]: (v) => gl.uniform1f(at, v), [gl.FLOAT_VEC2]: (v) => gl.uniform2fv(at, v),
        [gl.FLOAT_VEC3]: (v) => gl.uniform3fv(at, v), [gl.FLOAT_VEC4]: (v) => gl.uniform4fv(at, v),
        [gl.FLOAT_MAT4]: (v) => gl.uniformMatrix4fv(at, false, v),
      }[type];
      setters.push([name, set]);
    }
  }
  return {
    /** Makes it current and hands over every value it asks for. */
    use(values) {
      if (setters) gl.useProgram(program); else ready();
      for (const [name, set] of setters) set(values[name]);
    },
  };
}

/** Vertices, indices and per-instance rows of vec4. `rows` counts the vec4 of one instance. */
export function createMesh(gl, { vertices, sizes, indices, rows = 0, rowSize = 4 }) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const stride = sizes.reduce((a, b) => a + b, 0) * 4;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  let offset = 0;
  sizes.forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
    offset += size * 4;
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  let instances = null;
  if (rows) {
    instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    for (let r = 0; r < rows; r++) {
      const at = sizes.length + r;
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, rowSize, gl.FLOAT, false, rows * rowSize * 4, r * rowSize * 4);
      gl.vertexAttribDivisor(at, 1);
    }
  }
  gl.bindVertexArray(null);
  let room = 0;
  return {
    count: 0,
    /** New instances: `data` holds them, `count` of them are valid. */
    fill(data, count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      if (data.byteLength > room) { gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); room = data.byteLength; }
      else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * rows * rowSize);
      this.count = count;
    },
    draw() {
      if (rows && !this.count) return;
      gl.bindVertexArray(vao);
      if (rows) gl.drawElementsInstanced(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0, this.count);
      else gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    },
  };
}

// Matrices are column major, as WebGL wants them.

export const normalize = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function multiply(out, a, b) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
}

export function perspective(out, tanHalf, aspect, near, far) {
  out.fill(0);
  out[0] = 1 / (tanHalf * aspect); out[5] = 1 / tanHalf;
  out[10] = (far + near) / (near - far); out[11] = -1; out[14] = 2 * far * near / (near - far);
  return out;
}

export function lookAlong(out, eye, right, up, back) {
  for (let i = 0; i < 3; i++) { out[i * 4] = right[i]; out[i * 4 + 1] = up[i]; out[i * 4 + 2] = back[i]; out[i * 4 + 3] = 0; }
  out[12] = -dot(right, eye); out[13] = -dot(up, eye); out[14] = -dot(back, eye); out[15] = 1;
  return out;
}
