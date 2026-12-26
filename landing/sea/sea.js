// The sea and the sky over it: a mesh that carries the waves, rows of characters that ride on it, and what moves them.
// How all of it is painted stands in paint.js.
import { createAtlas } from './atlas.js';
import { createNoise } from './noise.js';
import { EARTH, EYE, NEXT, RINGS, WAVES, shaders } from './paint.js';
import { AWAY, createWake } from './wake.js';

const DIP = Math.sqrt(2 * EYE / EARTH); // how far the horizon lies below the height of the eye
const SWELL = 3, SLOW = 0.62, START = 40; // the first three waves are swell; time runs heavy; the first picture is a good one

function program(gl, vertex, fragment) {
  const it = gl.createProgram(), at = {};
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(it, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
  }
  gl.linkProgram(it);
  if (!gl.getProgramParameter(it, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(it));
  for (let i = (gl.getProgramParameter(it, gl.ACTIVE_UNIFORMS) ?? 0) - 1; i >= 0; i--) {
    const { name } = gl.getActiveUniform(it, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(it, name);
  }
  return { it, at };
}

export function createSea(canvas, family) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const atlas = createAtlas(gl, family), noise = createNoise(gl), wake = createWake(gl);
  const [surface, sky, clouds, rows, letters] = ['surface', 'sky', 'clouds', 'rows', 'letters'].map((name) => program(gl, ...shaders[name]));

  // One quad for everything, and per kind the data of each piece.
  const corners = gl.createBuffer(), surfaceData = gl.createBuffer(), surfaceIndex = gl.createBuffer(), rowsData = gl.createBuffer(), cloudData = gl.createBuffer(), lettersData = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  function shape(parts) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    parts.forEach(([buffer, size, stride, offset, each], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(i, each);
    });
    return vao;
  }
  const skyShape = shape([[corners, 2, 0, 0, 0]]);
  const cloudShape = shape([[corners, 2, 0, 0, 0], [cloudData, 3, 0, 0, 1]]);
  const rowsShape = shape([[corners, 2, 0, 0, 0], [rowsData, 4, 20, 0, 1], [rowsData, 1, 20, 16, 1]]);
  const lettersShape = shape([[corners, 2, 0, 0, 0], [lettersData, 4, 32, 0, 1], [lettersData, 4, 32, 16, 1]]);
  const surfaceShape = shape([[surfaceData, 3, 20, 0, 0], [surfaceData, 2, 20, 12, 0]]);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, surfaceIndex);
  gl.bindVertexArray(null);

  const view = { w: 1, h: 1, f: 1, unit: 1, horizon: 0, right: 0, bottom: 0, strip: 0, beside: 1, darkest: 0, lightest: 1, ink: [0, 0, 0], lamp: 0, aside: 0, lift: 1, seen: 1, warm: 0 }; // from right on: where the words stand, how dark and light their sky may be, their colour; then the light: its place, how far it has to step aside, how high it may climb, how much of it is seen, whether a hand is near it
  let indices = 0, glyphs = 0, wisps = 0;

  // How far away the still water is that appears d pixels below the horizon.
  const reach = (d) => { const q = d / view.f + DIP; return EARTH * (q - Math.sqrt(Math.max(0, q * q - DIP * DIP))); };

  /** All in CSS pixels. highest: how high the horizon ever stands. */
  function resize(w, h, highest) {
    Object.assign(view, { w, h, f: 0.55 * h + 0.28 * w });
    const f = view.f, unit = view.unit = Math.max(0.8, f / 898), slim = Math.min(1, Math.max(0.55, w / 1000));
    wake.resize(w / f * 0.55);
    const deep = (h - highest) * 1.75 + 60, rowGap = (d) => 1.4 * unit + 0.036 * slim * d;
    // Counts the rows, a dab of the brush being about two of them high, and more where they are only hairlines: near the horizon.
    const row = (d) => 0.0264 * (Math.log(1 + 0.036 * slim * d / (1.4 * unit)) / Math.log(1 + 0.036 * slim)) ** 1.35;

    // Rows of characters: seen from the eye evenly growing, so on the water ever wider apart.
    const data = [];
    for (let d = 0.8 * unit, i = 0; d < deep; d += rowGap(d), i++) {
      const z = reach(d), size = (6 * unit + 0.08 * slim * d) * z / f, gap = size * 0.6, shift = (i * 0.618034) % 1;
      const beyond = 0.03 * w + 1.1 * f / z; // the swell carries characters sideways, so there must be some outside
      const a = (-beyond - w / 2) * z / f, b = (w / 2 + beyond) * z / f;
      for (let x = (Math.floor(a / gap) + shift) * gap; x < b; x += gap) data.push(x, z, size, z - reach(d + rowGap(d)), row(d));
    }
    glyphs = data.length / 5;
    gl.bindBuffer(gl.ARRAY_BUFFER, rowsData);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);

    const sky = [];
    for (let d = 5 * unit, i = 0; d < 0.36 * f; d += 5 * unit + 0.075 * d, i++) {
      const size = Math.min(24 * unit, 7 * unit + 0.11 * d), gap = size * 0.6;
      for (let x = -w / 2 - ((i * 0.618034) % 1) * gap; x < w / 2 + gap; x += gap) sky.push(x / f, d / f, size);
    }
    wisps = sky.length / 3;
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudData);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sky), gl.STATIC_DRAW);

    const mesh = [], index = [], columns = Math.ceil(w / (14 * unit)) + 8;
    let lines = 0;
    for (let d = 0.4 * unit; d < deep; d += 1.1 * unit + 0.024 * d, lines++) {
      const z = reach(d), half = (w / 2) * z / f * 1.06 + 1.6, gap = 0.6 * (6 * unit + 0.08 * slim * d) * z / f;
      for (let j = 0; j <= columns; j++) { const x = (j / columns * 2 - 1) * half; mesh.push(x, z, z - reach(d + rowGap(d)), x / gap, row(d)); }
    }
    for (let i = 0; i < lines - 1; i++) for (let j = 0; j < columns; j++) {
      const a = i * (columns + 1) + j, b = a + columns + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
    indices = index.length;
    gl.bindVertexArray(surfaceShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, surfaceData);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** How many real pixels one CSS pixel gets. */
  function sharpen(ratio) {
    canvas.width = Math.round(view.w * ratio); canvas.height = Math.round(view.h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  // ---- what moves

  const lens = new Float32Array(4), wave = new Float32Array(WAVES.length * 4), form = new Float32Array(WAVES.length * 4);
  const ringData = new Float32Array(RINGS * 4), heard = new Float32Array(RINGS);
  const rings = Array.from({ length: RINGS }, () => ({ age: 99, loud: 0, newer: 0 }));
  const swells = WAVES.map(([length, height, heading, sharp], i) => {
    const k = 2 * Math.PI / length, a = heading * Math.PI / 180;
    return { length, height, sharp, k, dx: -Math.sin(a), dz: -Math.cos(a), pace: Math.sqrt(9.8 * k) * SLOW, long: i < SWELL };
  });
  const phases = WAVES.map(([, , , , phase], i) => phase - swells[i].pace * START);
  let heave = 0, relief = 1, lift = 1, time = START, pulse = 9, flare = 0;

  /** One step in time. still: the swell stands, and only what answers goes on. Tells whether anything is under way. */
  function move(dt, day, still = false) {
    view.lamp = ((day.x - 0.5) * view.w + view.aside) / view.f;
    lift = still ? 0 : 1;
    heave *= Math.exp(-dt * 0.35);
    pulse += dt;
    flare += (Math.max(view.warm, pulse < 0.5 ? 1 : 0) - flare) * (1 - Math.exp(-dt * 6));
    if (!still) time += dt;

    let sum = 0, pinch = 0;
    for (let i = 0, at = 0; i < swells.length; i++, at += 4) {
      const { length, height, sharp, k, dx, dz, pace, long } = swells[i], h = height * (long ? day.swell * (1 + heave) : day.chop * (1 + 0.5 * heave));
      if (!still) phases[i] = (phases[i] - pace * dt) % (2 * Math.PI);
      wave[at] = k * dx; wave[at + 1] = k * dz; wave[at + 2] = h; wave[at + 3] = phases[i];
      form[at] = dx; form[at + 1] = dz; form[at + 2] = h * sharp; form[at + 3] = length;
      sum += h * h; pinch += k * h * sharp;
    }
    if (pinch > 0.93) for (let i = 0; i < WAVES.length; i++) form[i * 4 + 2] *= 0.93 / pinch; // no wave folds over itself
    relief = Math.max(0.35, 1.6 * Math.sqrt(sum));

    let told = false;
    for (let i = 0; i < RINGS; i++) {
      const ring = rings[i], { age } = ring;
      ring.age += dt;
      ring.loud *= Math.exp(-dt * 1.6 * Math.max(0, ring.newer - 2)); // where many letters fall, the older ones give way
      ringData[i * 4 + 2] = 0.13 * (1 - Math.exp(-2.4 * age)); // it comes to rest, and is as wide on the page wherever it fell
      heard[i] = ring.loud * Math.min(1, age * 6) * Math.min(1, Math.max(0, (1.7 - age) / 0.8));
      if (heard[i] > 0) told = true;
    }
    return wake.move(dt) || told || pulse < 3 || Math.abs(view.warm - flare) > 0.01;
  }

  let next = 0;
  /** A letter fell in here: the rows around it repeat it, in a ring that runs outwards. */
  function ring(x, z, letter) {
    for (const other of rings) other.newer++;
    Object.assign(rings[next], { age: 0, loud: 1, newer: 0 });
    ringData[next * 4] = x / z; ringData[next * 4 + 1] = Math.log(z); ringData[next * 4 + 3] = letter;
    next = (next + 1) % RINGS;
  }

  /** The height of the water (without rings) near a point. */
  function level(x, z) {
    let y = 0;
    for (let i = 0; i < WAVES.length; i++) y += wave[i * 4 + 2] * (i === NEXT ? 1.7 - 0.07 * Math.min(10, Math.max(0, z - 5)) : 1) * Math.cos(wave[i * 4] * x + wave[i * 4 + 1] * z + wave[i * 4 + 3]);
    return y;
  }

  /** How far away, in this column of the page, there is water that can be seen and leans towards us. from, to: pixels below the horizon. */
  function facing(px, from, to) {
    let highest = Infinity, best = reach((from + to) / 2), most = -Infinity;
    for (let i = 0; i <= 20; i++) { // outwards: what stands lower on the page than something nearer is hidden
      const z = reach(to + (from - to) * i / 20), x = (px - view.w / 2) * z / view.f, down = (EYE - level(x, z)) / z;
      if (down > highest) continue;
      highest = down;
      const lean = (level(x, z + 0.2) - level(x, z - 0.2)) * 2.5 + 0.35 * Math.random();
      if (lean > most) { most = lean; best = z; }
    }
    return best;
  }

  // Both answers are one and the same object every time: take the numbers, do not keep it.
  const eyeLine = () => view.horizon - view.f * DIP, spot = { x: 0, y: 0, z: 0 };
  /** From the page to the still water, or null above the horizon. */
  function toWater(px, py) {
    if (py < view.horizon + 2) return null;
    spot.z = reach(py - view.horizon); spot.x = (px - view.w / 2) * spot.z / view.f; spot.y = 0;
    return spot;
  }
  /** From the page to a plane z metres away; there one metre is f / z pixels. */
  function toAir(px, py, z) {
    spot.x = (px - view.w / 2) * z / view.f; spot.y = EYE + z * z / (2 * EARTH) + (eyeLine() - py) * z / view.f; spot.z = z;
    return spot;
  }

  // ---- drawing

  function use({ it, at }, day) {
    gl.useProgram(it);
    gl.uniform4f(at.uFrame, view.w, view.h, view.horizon, view.f);
    gl.uniform3fv(at.uTone, day.tones);
    gl.uniform4f(at.uLamp, view.lamp, day.up * view.lift, day.radius * (1 + 0.16 * flare), day.disc * view.seen);
    gl.uniform4f(at.uAir, day.haze, day.cover, day.flat, time);
    gl.uniform2f(at.uCloud, day.base, day.hour / 24);
    gl.uniform4f(at.uType, view.right, view.bottom, view.strip, view.beside); gl.uniform2f(at.uStill, view.darkest, view.lightest);
    gl.uniform4f(at.uWater, relief, day.rough, day.foam, day.path);
    gl.uniform3f(at.uPulse, Math.max(2, 130 * Math.exp(-2.6 * pulse)), Math.min(1, 6 * pulse) * Math.exp(-2.2 * Math.max(0, pulse - 1)), flare);
    if (at.uAtlas) gl.uniform1i(at.uAtlas, 1);
    if (!at.uLens) return at;
    gl.uniform4fv(at.uLens, lens);
    gl.uniform4fv(at.uWave, wave); gl.uniform4fv(at.uForm, form);
    gl.uniform1i(at.uWake, 2); gl.uniform2f(at.uSheet, wake.across, AWAY); gl.uniform1f(at.uLift, lift);
    if (at.uRing) { gl.uniform4fv(at.uRing, ringData); gl.uniform1fv(at.uHeard, heard); }
    return at;
  }

  function draw(day, flying, count) {
    const { w, h, f } = view;
    lens[0] = 2 * f / w; lens[1] = 2 * f / h; lens[2] = 0; lens[3] = 1 - 2 * eyeLine() / h;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, wake.texture);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlas.texture);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noise);

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.BLEND);
    use(surface, day);
    gl.bindVertexArray(surfaceShape);
    gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_INT, 0);
    use(sky, day);
    gl.bindVertexArray(skyShape);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(clouds, day);
    gl.bindVertexArray(cloudShape);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, wisps);
    use(rows, day);
    gl.bindVertexArray(rowsShape);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, glyphs);

    if (count) {
      gl.uniform3fv(use(letters, day).uInk, view.ink);
      gl.bindVertexArray(lettersShape);
      gl.bindBuffer(gl.ARRAY_BUFFER, lettersData);
      gl.bufferData(gl.ARRAY_BUFFER, flying, gl.DYNAMIC_DRAW, 0, count * 8);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
    gl.bindVertexArray(null);
  }

  return {
    view, resize, sharpen, move, draw, ring, push: wake.push, level, reach, facing, toWater, toAir,
    cell(char) { gl.activeTexture(gl.TEXTURE1); return atlas.find(char); },
    recast() { gl.activeTexture(gl.TEXTURE1); atlas.recast(); },
    /** A swell rises: 0.5 is half as high again. It takes some seconds to lie down. */
    swell(by) { heave = Math.min(0.75, heave + by); },
    /** The light flares up, and a wave of it runs from the horizon towards us. */
    glow() { pulse = 0; },
    /** The direction of the light, aside: metres per metre of distance. */
    light: () => view.lamp,
  };
}
