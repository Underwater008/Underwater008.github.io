// The cave wall in plain WebGL2. bake() makes the rock and paints everybody's hands on it, once per
// window size; draw() only lights it.

import * as glsl from './shaders.js?v=1798238876';
import { BONES } from './hands.js?v=1798238876';

const MARGIN = 0.03; // of wall beyond the window's edge, for the parallax
const linear = (c) => (c / 255) ** 2.2;
const pigment = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255].map((c) => Math.sqrt(linear(c)));
const PIGMENTS = { red: pigment(0x7d3725), dark: pigment(0x562a24), black: pigment(0x28211e), yellow: pigment(0xb5853c), white: pigment(0xe2d8c6), stone: pigment(0xd9c9ae) };
const BLOWN = 0, PRESSED = 1, DRAWN = 2, DAB = 3, WASH = 4, WIPED = 5;
const BOX = { hand: [-0.78, -0.86, 0.78, 0.98], person: [-0.7, -0.12, 0.7, 1.32], dab: [-0.8, -0.8, 0.8, 0.8] };

export function createWall(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  let programs, textures = {}, frames = {}, world, surface, dark = false; // dark: no hand is awake

  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      p[type] = s;
    }
    gl.linkProgram(p);
    return p;
  }

  function finish(p) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error([gl.getProgramInfoLog(p), gl.getShaderInfoLog(p[gl.VERTEX_SHADER]), gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER])].join('\n'));
    }
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(p, i);
      at[name.replace('[0]', '')] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }

  function build() {
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('EXT_color_buffer_half_float');
    gl.bindVertexArray(gl.createVertexArray());
    const { SCREEN, PATCH } = glsl;
    programs = Object.fromEntries(Object.entries({
      height: [SCREEN, glsl.HEIGHT], halve: [SCREEN, glsl.HALVE], rock: [SCREEN, glsl.ROCK], stone: [SCREEN, glsl.STONE],
      lime: [SCREEN, glsl.LIME], light: [SCREEN, glsl.LIGHT], pigment: [PATCH, glsl.PIGMENT], awake: [PATCH, glsl.AWAKE],
    }).map(([name, [v, f]]) => [name, { p: program(v, f) }]));
    textures = {};
    frames = {};
    dark = false;
  }

  function target(name, width, height, [internal, format, type], filter, mips = false) {
    gl.deleteTexture(textures[name]);
    gl.deleteFramebuffer(frames[name]);
    const t = (textures[name] = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1, internal, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_NEAREST : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = (frames[name] = gl.createFramebuffer());
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    t.size = [width, height];
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  }

  function use(name, values) {
    if (!programs[name].at) programs[name] = finish(programs[name].p); // they compile side by side until then
    const { p, at } = programs[name];
    gl.useProgram(p);
    set(at, values);
    return at;
  }

  const VECTOR = [, , 'uniform2fv', 'uniform3fv', 'uniform4fv'];
  function set(at, values) {
    let unit = 0;
    for (const key in values) {
      const v = values[key], where = at[key];
      if (where === undefined) continue;
      if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(where, unit++); }
      else if (typeof v === 'number') gl.uniform1f(where, v);
      else gl[VECTOR[v.length]](where, v);
    }
  }

  function onto(name) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, name ? frames[name] : null);
    const size = name ? textures[name].size : null;
    gl.viewport(0, 0, size ? size[0] : canvas.width, size ? size[1] : canvas.height);
  }
  const cover = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  function setBones(at, bones) {
    bones.lines ??= Float32Array.from({ length: BONES * 4 }, (_, i) => bones[i >> 2]?.[i & 3] ?? 0);
    bones.widths ??= Float32Array.from({ length: BONES * 2 }, (_, i) => bones[i >> 1]?.[4 + (i & 1)] ?? 0);
    gl.uniform4fv(at.uBone, bones.lines);
    gl.uniform2fv(at.uThick, bones.widths);
    if (at.uBones) gl.uniform1i(at.uBones, bones.length);
  }

  /** Blend one thing onto the paint that is bound. */
  function paint({ x, y, angle = 0, size, side = 1, pigment: name, seed, bones }, kind, age, grow = 1) {
    const at = use('pigment', {
      uRock: textures.rock, uWall: world.toTexture, uPlace: [x, y, angle, size], uSide: side, uColor: PIGMENTS[name], uSeed: seed, uAge: age, uGrow: grow,
      uPixel: world.pixel / size, uTexel: world.pixel, uBox: BOX[kind === DRAWN ? 'person' : kind === DAB ? 'dab' : 'hand'],
    });
    gl.uniform1i(at.uKind, kind);
    if (bones) setBones(at, bones);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // a visitor's hand: it wipes the rock a little, so that it stands out on the crowded wall
  function guest(hand) {
    paint({ ...hand, pigment: 'stone' }, WIPED, 0, hand.grow);
    paint(hand, BLOWN, 0, hand.grow);
  }

  function blend(on) {
    if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
  }

  function bake({ aspect, pixels, people }) {
    const size = [aspect + 2 * MARGIN, 1 + 2 * MARGIN], origin = [-size[0] / 2, -MARGIN];
    const height = 2 * Math.round(pixels * size[1] / 2), width = 2 * Math.round(pixels * size[0] / 2);
    world = { aspect, size, pixel: size[1] / height, toTexture: [1 / size[0], 1 / size[1], -origin[0] / size[0], -origin[1] / size[1]], frame: [...size, ...origin] };
    const common = { uFrame: world.frame, uSize: size, uPixel: world.pixel, uStage: people.stage };
    blend(false);

    if (!target('height', width, height, [gl.R32F, gl.RED, gl.FLOAT], gl.NEAREST)) target('height', width, height, [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], gl.NEAREST);
    onto('height'); use('height', common); cover();
    if (!target('low', width >> 1, height >> 1, [gl.R16F, gl.RED, gl.HALF_FLOAT], gl.LINEAR, true)) target('low', width >> 1, height >> 1, [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], gl.LINEAR, true);
    onto('low'); use('halve', { ...common, uHeight: textures.height }); cover();
    gl.bindTexture(gl.TEXTURE_2D, textures.low);
    gl.generateMipmap(gl.TEXTURE_2D);
    const eight = [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    target('rock', width, height, eight, gl.LINEAR);
    onto('rock'); use('rock', { ...common, uHeight: textures.height, uLow: textures.low }); cover();
    gl.deleteTexture(textures.height); gl.deleteFramebuffer(frames.height);
    delete textures.height; delete frames.height;

    target('ground', width, height, eight, gl.LINEAR);
    onto('ground'); use('stone', { ...common, uRock: textures.rock }); cover();
    blend(true);
    people.hands.forEach((h, i) => {
      if (i === people.firstWhite) for (const wash of people.under) paint(wash, WASH, 0.4);
      paint(h, h.print ? PRESSED : BLOWN, h.hero ? 0.15 : 0.35 + 0.65 * ((h.seed * 0.618) % 1));
    });
    for (const d of people.dots) paint(d, DAB, 0.2);
    for (const p of people.people) paint(p, DRAWN, 0.1);
    use('lime', { ...common, uRock: textures.rock }); cover();
    people.guests.forEach(guest);
    blend(false);

    target('paint', width, height, eight, gl.LINEAR);
    target('awake', width >> 1, height >> 1, eight, gl.LINEAR);
    copyGround();
    surface = { uLow: textures.low, uRock: textures.rock, uPaint: textures.paint, uAwake: textures.awake, uHalf: [aspect / 2, 0.5], uWall: world.toTexture, uFrame: world.frame };
  }

  function copyGround(x0 = 0, y0 = 0, x1 = textures.ground.size[0], y1 = textures.ground.size[1]) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frames.ground);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frames.paint);
    gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }

  /** Hands that are being blown right now. Those with grow = 1 stay for good. */
  function blow(hands) {
    const [w, h] = textures.ground.size, [sx, sy, ox, oy] = world.toTexture;
    for (const { x, y, size } of hands) {
      const r = size * 1.35;
      copyGround(Math.max(0, Math.floor(((x - r) * sx + ox) * w)), Math.max(0, Math.floor(((y - r) * sy + oy) * h)), Math.min(w, Math.ceil(((x + r) * sx + ox) * w)), Math.min(h, Math.ceil(((y + r) * sy + oy) * h)));
    }
    blend(true);
    onto('paint');
    hands.forEach(guest);
    onto('ground');
    hands.filter((hand) => hand.grow >= 1).forEach(guest);
    blend(false);
  }

  /** How pale the wall is around a spot, 0 to 1. */
  function brightness(x, y, r) {
    const [w, h] = textures.ground.size, [sx, sy, ox, oy] = world.toTexture, n = 48, px = new Uint8Array(4 * n);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frames.ground);
    let sum = 0;
    for (const row of [-0.6, 0, 0.6]) {
      gl.readPixels(Math.round((x * sx + ox) * w - n / 2), Math.round(((y + r * row) * sy + oy) * h), n, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let i = 0; i < 4 * n; i += 4) sum += px[i + 1];
    }
    return sum / (3 * n * 255);
  }

  const place = new Float32Array(4);
  function wake(hands) {
    if (!hands.length && dark) return;
    onto('awake');
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    dark = !hands.length;
    if (dark) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const at = use('awake', { uWall: world.toTexture, uBox: BOX.hand });
    for (const { hand, glow } of hands) {
      if (glow <= 0) continue;
      place[0] = hand.x; place[1] = hand.y; place[2] = hand.angle; place[3] = hand.size;
      gl.uniform4fv(at.uPlace, place);
      gl.uniform1f(at.uSide, hand.side);
      gl.uniform1f(at.uGlow, glow);
      setBones(at, hand.bones);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
  }

  function draw(look) {
    onto(null);
    set(use('light', surface), look);
    cover();
  }

  build();
  return { build, bake, blow, wake, draw, brightness, get ready() { return !!textures.awake && !gl.isContextLost(); } };
}
