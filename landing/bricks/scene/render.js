// Draws one picture: the sun's view of the bricks, the scene into a smoothed target, then the lens.

import { createProgram, createMesh, multiply, perspective, lookAlong, normalize, cross, dot } from './gl.js';
import { roundedBox, stud, disc } from './shapes.js';
import * as shaders from './shaders.js';

export function createRenderer(canvas, { grid, look, small }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const FORMAT = hdr ? gl.RGBA16F : gl.RGBA8, TYPE = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  const effort = shaders.effort(small);
  const sky = createProgram(gl, shaders.screenVertex, shaders.skyFragment);
  const lens = createProgram(gl, shaders.screenVertex, shaders.lensFragment, effort);
  const ground = createProgram(gl, shaders.groundVertex, shaders.groundFragment, effort);
  const groundStuds = createProgram(gl, shaders.groundStudVertex, shaders.studFragment, effort);
  const boxes = createProgram(gl, shaders.boxVertex, shaders.boxFragment, effort);
  const studs = createProgram(gl, shaders.studVertex, shaders.studFragment, effort);
  const boxShadows = createProgram(gl, shaders.boxVertex, shaders.depthFragment, '#define SHADOW\n');
  const studShadows = createProgram(gl, shaders.studVertex, shaders.depthFragment, '#define SHADOW\n');

  const boxMesh = createMesh(gl, { ...roundedBox(2), rows: 5 });
  const studMesh = createMesh(gl, { ...stud(20, 4), rows: 4 });
  const nearStuds = createMesh(gl, { ...stud(16, 3), rows: 1, rowSize: 2 });
  const farStuds = createMesh(gl, { ...stud(9, 1), rows: 1, rowSize: 2 });
  const groundMesh = createMesh(gl, disc(330, 60, 90));

  // ---- the sun: a fixed window that covers every place a brick can go

  const sun = normalize(look.sun), lightX = normalize(cross([0, 1, 0], sun)), lightY = cross(sun, lightX);
  const lightMatrix = new Float32Array(16), lightUnit = new Float32Array(3);
  const SHADOW = small ? 1536 : 2048;
  const depth = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
  [[gl.LINEAR, gl.COMPARE_REF_TO_TEXTURE], [gl.NEAREST, gl.NONE]].forEach(([filter, mode], unit) => {
    const s = gl.createSampler();
    gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, filter);
    gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, filter);
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(s, gl.TEXTURE_COMPARE_MODE, mode);
    gl.samplerParameteri(s, gl.TEXTURE_COMPARE_FUNC, gl.LESS);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.bindSampler(unit, s);
  });
  const shadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);

  /** area: [x0, y0, z0, x1, y1, z1] */
  function setSunWindow(area) {
    const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) {
      const p = [area[i & 1 ? 3 : 0], area[i & 2 ? 4 : 1], area[i & 4 ? 5 : 2]];
      [dot(p, lightX), dot(p, lightY), dot(p, sun)].forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); });
    }
    const half = low.map((v, k) => (high[k] - v) / 2 + 0.5), mid = low.map((v, k) => (high[k] + v) / 2);
    [lightX, lightY, sun].forEach((axis, k) => {
      const f = (k === 2 ? -1 : 1) / half[k];
      for (let i = 0; i < 3; i++) lightMatrix[i * 4 + k] = axis[i] * f;
      lightMatrix[12 + k] = -mid[k] * f;
      lightUnit[k] = 0.5 / half[k];
    });
    lightMatrix[15] = 1;
  }

  // ---- the grid as a picture in three dimensions

  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_3D, 4, gl.RGBA8, grid.w, grid.h, grid.d);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);

  function sendGrid() {
    gl.activeTexture(gl.TEXTURE2);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, grid.w, grid.h, grid.d, gl.RGBA, gl.UNSIGNED_BYTE, grid.picture);
    gl.generateMipmap(gl.TEXTURE_3D);
  }

  // ---- letters for the small tiles: 8 by 8 places in one picture

  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const pen = sheet.getContext('2d', { willReadFrequently: false });
  const glyphTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, glyphTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const places = new Map();
  function sendSheet() {
    gl.activeTexture(gl.TEXTURE3);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  pen.fillStyle = '#000'; pen.fillRect(0, 0, 1024, 1024);
  sendSheet();
  /** The place of a character on the sheet; draws it the first time. */
  function glyph(char) {
    if (places.has(char)) { const at = places.get(char); places.delete(char); places.set(char, at); return at; }
    let at = places.size;
    if (at >= 64) { const oldest = places.keys().next().value; at = places.get(oldest); places.delete(oldest); }
    places.set(char, at);
    const x = at % 8 * 128, y = Math.floor(at / 8) * 128;
    pen.fillStyle = '#000'; pen.fillRect(x, y, 128, 128);
    pen.save();
    pen.beginPath(); pen.rect(x + 2, y + 2, 124, 124); pen.clip();
    pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic';
    pen.font = `700 122px ${look.family}`;
    const wide = pen.measureText(char).width;
    pen.translate(x + 64, y + (/[gjpqy]/.test(char) ? 84 : 98));
    pen.scale(Math.min(1.06, 98 / wide), 1);
    pen.fillText(char, 0, 0);
    pen.restore();
    sendSheet();
    return at;
  }

  // ---- targets

  const scene = gl.createFramebuffer(), flat = gl.createFramebuffer();
  let paint = null, paintDepth = null, picture = null, width = 0, height = 0;
  const samples = Math.min(4, ...gl.getInternalformatParameter(gl.RENDERBUFFER, FORMAT, gl.SAMPLES).slice(0, 1));

  function setSize(w, h) {
    if (w === width && h === height) return;
    width = canvas.width = w; height = canvas.height = h;
    for (const old of [paint, paintDepth]) gl.deleteRenderbuffer(old);
    gl.deleteTexture(picture);
    paint = gl.createRenderbuffer(); paintDepth = gl.createRenderbuffer(); picture = gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
    gl.bindRenderbuffer(gl.RENDERBUFFER, paint);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, FORMAT, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, paint);
    gl.bindRenderbuffer(gl.RENDERBUFFER, paintDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, paintDepth);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, FORMAT, w, h, 0, gl.RGBA, TYPE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
  }

  // ---- the camera

  const projection = new Float32Array(16), view = new Float32Array(16), both = new Float32Array(16);
  const eye = new Float32Array(3), ahead = new Float32Array(3);
  const camera = { eye, matrix: both, right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], tan: 0.2, aspect: 1, distance: 100 };

  /** Looks at `target` from `distance`, so that `span` units fit the height of the window there. */
  function setCamera({ yaw, pitch, distance, target, span }) {
    const back = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const right = normalize(cross([0, 1, 0], back)), up = cross(back, right);
    for (let i = 0; i < 3; i++) { eye[i] = target[i] + back[i] * distance; ahead[i] = -back[i]; }
    Object.assign(camera, { right, up, back, tan: span / 2 / distance, aspect: width / height, distance });
    perspective(projection, camera.tan, camera.aspect, 12, 520);
    multiply(both, projection, lookAlong(view, eye, right, up, back));
  }

  /** Window position (-1 to 1) and depth of a point, with the bend of the world. */
  function project(x, y, z) {
    y -= (x * x + z * z) * look.bend;
    const m = both, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w];
  }

  const values = {
    uView: both, uLight: lightMatrix, uEye: eye, uAhead: ahead, uBend: look.bend,
    uSun: sun, uSunColor: look.sunColor, uSky: look.sky, uGlow: look.glow, uBounce: look.bounce, uLightX: lightX, uLightY: lightY, uLightUnit: lightUnit,
    uGridFrom: [grid.x, 0, grid.z], uGridSize: [grid.w, grid.h, grid.d],
    uHeld: new Float32Array(4), uHeldAt: new Float32Array(4), uGhost: new Float32Array(4), uGhostAt: new Float32Array(2),
    uCeiling: new Float32Array([1e3, 2e3]), uFocus: new Float32Array([100, 1, 0.02]), uHazeAt: new Float32Array(2), uTime: 0,
    uHaze: look.haze, uZenith: look.zenith, uHorizon: 1, uGround: look.ground, uFade: new Float32Array(2), uInk: look.ink,
    uPixel: new Float32Array(2), uBlur: 8,
  };

  /** Everything that depends on the window: the horizon, the haze, which studs can be seen. */
  function survey() {
    const [bx, , bz] = camera.back, l = Math.hypot(bx, bz);
    let top = -1, away = 200;
    for (let r = 0; r < 320; r += 2) {
      const [, y, w] = project(-bx / l * r, 0, -bz / l * r);
      if (w > 0 && y > top) { top = y; away = w; }
    }
    values.uHorizon = top;
    values.uHazeAt[0] = camera.distance * look.hazeFrom; values.uHazeAt[1] = away * 0.97;
    values.uFade[0] = away * 0.62; values.uFade[1] = away * 0.86;
    const near = [], far = [], edge = 1.2;
    for (let z = -250; z < 70; z++) for (let x = -170; x < 170; x++) {
      const [px, py, w] = project(x + 0.5, 0.1, z + 0.5);
      if (w < 10 || w > values.uFade[1] || Math.abs(px) > edge || Math.abs(py) > edge) continue;
      const wide = height / 2 / camera.tan / w; // pixels per unit
      (wide > 13 ? near : far).push(x + 0.5, z + 0.5);
    }
    nearStuds.fill(new Float32Array(near), near.length / 2);
    farStuds.fill(new Float32Array(far), far.length / 2);
    values.uPixel[0] = 1 / width; values.uPixel[1] = 1 / height;
    values.uBlur = Math.max(height, width * 0.7) * look.blur;
    return { near: near.length / 2, far: far.length / 2, top, away };
  }

  function drawShadows() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    boxShadows.use(values); boxMesh.draw();
    studShadows.use(values); studMesh.draw();
  }

  function draw() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
    gl.viewport(0, 0, width, height);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    boxes.use(values); boxMesh.draw();
    studs.use(values); studMesh.draw();
    groundStuds.use(values); nearStuds.draw(); farStuds.draw();
    ground.use(values); groundMesh.draw();
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    sky.use(values); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    lens.use(values); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { gl, values, camera, setSize, setCamera, setSunWindow, survey, project, sendGrid, glyph, drawShadows, draw, boxes: boxMesh, studs: studMesh, get height() { return height; } };
}
