// The water. The wave field itself is never seen: it is written into the depth buffer only, so that
// a crest hides what lies behind it. What is seen are rows of characters that ride on it.
// Everything is drawn in white on nothing; the blue is the page behind the canvas.
import { createAtlas, atlasGLSL } from './atlas.js';

const EYE = 3, EARTH = 2600; // metres: the eye above still water; a small earth brings the horizon near
const DIP = Math.sqrt(2 * EYE / EARTH);
const NEAR = 0.8, FAR = 1500, DEPTH = `(${((FAR + NEAR) / (FAR - NEAR)).toFixed(6)} * w - ${(2 * FAR * NEAR / (FAR - NEAR)).toFixed(6)})`;
const RINGS = 32;

// First the swell, then the chop: length, height, heading (degrees off the line of sight), sharpness, phase.
const WAVES = [
  [13, 0.42, 12, 0.95, 0.3],
  [9.2, 0.25, -16, 0.9, 2.1],
  [22, 0.34, 28, 0.8, 4.0],
  [5.6, 0.13, 36, 0.8, 1.0],
  [3.7, 0.085, -40, 0.8, 5.2],
  [2.1, 0.034, 8, 0.7, 3.3],
  [1.3, 0.018, -65, 0.6, 0.7],
];
const SWELL = 3, SLOW = 0.62, START = 40; // the first three are swell; time runs heavy; the first picture is a good one
const WEATHER = {
  usual: { swell: 1, chop: 1, foam: 0, haste: 1 },
  calm: { swell: 0.2, chop: 0.35, foam: 0, haste: 0.7 },
  storm: { swell: 1.7, chop: 2.1, foam: 1, haste: 1.3 },
};

const water = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 uLens;            // focal length over half the window, middle of the picture, all in clip units
uniform vec4 uWave[${WAVES.length}];  // wave vector, height, phase
uniform vec4 uForm[${WAVES.length}];  // heading, sideways reach, length
uniform vec4 uRing[${RINGS}];  // centre, radius, height
uniform vec2 uMark[${RINGS}];  // the letter that made it, length
uniform int uRings;
uniform vec4 uTouch;           // the pointer on the water: where, strength, radius
uniform float uLift;           // 0: rings only change the characters, nothing moves
const float EYE = ${EYE.toFixed(2)}, EARTH = ${EARTH.toFixed(1)};

vec4 project(vec3 p) {
  float w = p.z;
  return vec4(p.x * uLens.x + uLens.z * w, (p.y - w * w / (2.0 * EARTH) - EYE) * uLens.y + uLens.w * w, ${DEPTH}, w);
}

// Where the water carries a point of the still surface, and which way the surface runs there.
// stir: how far rings and pointer lift it; letter: whose ring it is.
vec3 ride(vec2 at, float coarse, out vec3 along, out vec3 away, out float stir, out float letter) {
  vec3 p = vec3(at.x, 0.0, at.y);
  along = vec3(1.0, 0.0, 0.0); away = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < ${WAVES.length}; i++) {
    vec4 wave = uWave[i], form = uForm[i];
    float fade = 1.0 - smoothstep(0.35, 0.9, coarse / form.w); // waves too short for these rows would only be noise
    float angle = dot(wave.xy, at) + wave.w, c = cos(angle) * fade, s = sin(angle) * fade;
    p += vec3(-form.x * form.z * s, wave.z * c, -form.y * form.z * s);
    along += vec3(-form.x * form.z * wave.x * c, -wave.z * wave.x * s, -form.y * form.z * wave.x * c);
    away  += vec3(-form.x * form.z * wave.y * c, -wave.z * wave.y * s, -form.y * form.z * wave.y * c);
  }
  stir = 0.0; letter = -1.0;
  float highest = 0.4, rise = 0.0;
  vec2 lean = vec2(0.0);
  for (int i = 0; i < uRings; i++) {
    vec4 ring = uRing[i]; vec2 mark = uMark[i];
    vec2 to = at - ring.xy;
    float distance_ = length(to) + 1e-4, s = distance_ - ring.z, wide = 0.6 * mark.y + 0.1 * ring.z;
    float swell = exp(-s * s / (wide * wide)), k = 6.2832 / mark.y, c = cos(k * s) * swell;
    rise += ring.w * c;
    lean -= ring.w * k * sin(k * s) * swell * to / distance_;
    float felt = ring.w * c / (0.085 * mark.y);
    stir += felt;
    if (mark.x >= 0.0 && c > 0.4 && felt > highest) { highest = felt; letter = mark.x; }
  }
  float give = uLift / (1.0 + 1.6 * abs(rise)); // many rings together do not make a mountain
  p.y += rise * give;
  along.y += lean.x * give; away.y += lean.y * give;
  vec2 to = at - uTouch.xy;
  float near = uTouch.z * exp(-dot(to, to) / (uTouch.w * uTouch.w));
  p.y += 0.16 * uTouch.w * near * uLift;
  stir += near;
  return p;
}
`;

const surfaceVertex = `${water}
layout(location = 0) in vec3 aPlace; // x, z, distance to the next row of characters
void main() {
  vec3 along, away; float stir, letter;
  gl_Position = project(ride(aPlace.xy, aPlace.z, along, away, stir, letter));
}`;
const surfaceFragment = `#version 300 es
precision mediump float;
out vec4 colour;
void main() { colour = vec4(0.0); }`;

const rowsVertex = `${water}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aGlyph; // x, z, size, distance to the next row (negative: only there to thicken the disc's path)
uniform vec4 uSun;    // on the picture plane: where, radius
uniform vec4 uLook;   // relief, focal length, foam, time
out vec2 vA; out vec2 vB;
flat out vec3 vInk;   // on the way from one character to the next, weight, strength
${atlasGLSL}

float hash(int n) { uint h = uint(n) * 2654435761u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; return float(h >> 8) / 16777216.0; }

void main() {
  vec3 along, away; float stir, letter;
  float step_ = abs(aGlyph.w), seed = hash(gl_InstanceID);
  vec3 p = ride(aGlyph.xy, step_, along, away, stir, letter);
  vec3 normal = normalize(cross(away, along));
  vec3 toEye = normalize(vec3(-p.x, EYE - p.y + p.z * p.z / (2.0 * EARTH), -p.z));
  vec3 glance = reflect(-toEye, normal);
  float pixels = aGlyph.z * uLook.y / p.z, fine = 1.0 - smoothstep(6.0, 15.0, pixels);

  // The disc in the water: the ray that leaves the surface towards the sky, and how far it misses.
  // Generous up and down, strict to the sides: that draws the long broken path.
  vec2 off = glance.xy / max(glance.z, 0.05) - uSun.xy;
  float aside = max(abs(off.x) - uSun.z * 0.8, 0.0), above = max(abs(off.y) - uSun.z, 0.0);
  float far = smoothstep(9.0, 60.0, p.z); // waves too far away to be seen still scatter the light
  // On the faces turned to us only slivers of it are left, a few characters long, that come and go.
  float odd = fract(seed * 13.0);
  float sliver = 0.5 + 0.38 * sin(dot(aGlyph.xy, vec2(2.4, 1.3)) + 1.5 * uLook.w + 2.0 * sin(2.1 * aGlyph.y - 0.6 * uLook.w)) + 0.24 * (odd - 0.5);
  float glint = exp(-aside * aside / mix(0.014, 0.0035, far)) * step(0.0, glance.z)
    * mix(min(0.85 * exp(-above * above / 0.03) + 0.85 * sliver * exp(-above * above / 1.6), 1.0), exp(-above * above / 0.9), far);

  // Wind here, a slick there.
  float gust = sin(dot(aGlyph.xy, vec2(0.62, 0.41)) + 0.31 * uLook.w) * sin(dot(aGlyph.xy, vec2(-0.37, 0.83)) - 0.23 * uLook.w);

  // What the water does here decides the character: a face turned to us is dark and nearly empty,
  // backs and crests gather the lines, foam and the disc's light take the heavy ones ...
  float steep = length(vec2(along.y, away.y)), height = p.y / uLook.x;
  float pinch = along.x * away.z - along.z * away.x;
  float foam = 1.0 - smoothstep(0.3 + 0.12 * uLook.z, 0.55 + 0.16 * uLook.z, pinch);
  float face = smoothstep(0.02, 0.3, -normal.z), crest = smoothstep(0.25, 0.95, height);
  float risen = smoothstep(0.1, 0.8, stir), sunk = smoothstep(0.1, 0.8, -stir);
  float state = 0.4 + 2.5 * smoothstep(0.06, 0.28, steep) * (1.0 - 0.35 * face * (1.0 - crest)) + 2.2 * crest + 1.7 * gust;
  state = max(state, 7.6 * foam);
  state = max(state, 1.0 + (4.3 + 3.3 * odd * odd * glint) * glint);
  state = mix(max(state, 1.0 + 4.6 * risen), 1.0, 0.8 * sunk);
  state = clamp(state + (seed - 0.5) * 0.7, 1.0, 8.0);
  float lower = min(floor(state), 7.0), upper = lower + 1.0;
  vInk.x = smoothstep(0.45, 0.55, state - lower);
  if (lower == 1.0 && fract(seed * 7.0) < 0.5) lower = 0.0; // still water is . and ·
  if (letter >= 0.0) { lower = upper = letter; vInk.x = 0.0; }

  // Half lying, half standing, and never taller than the room to the next row allows.
  vec3 right = normalize(along), up = normalize(vec3(0.0, 1.0, 0.0) + normalize(away));
  vec4 here = project(p), next = project(p + away * step_), top = project(p + up * aGlyph.z);
  float room = next.y / next.w - here.y / here.w, tall = top.y / top.w - here.y / here.w;
  float squash = clamp(1.7 * room / max(tall, 1e-5), 0.36, 1.0);
  up *= squash;

  // ... and the light decides its weight.
  float sheen = pow(1.0 - max(dot(normal, toEye), 0.0), 4.0);
  float light = clamp(max(max(glint * 1.5, sheen * 0.85), max(max(0.8 * foam, 0.75 * crest), risen)), 0.0, 1.0);
  vInk.y = clamp(0.1 + light + 0.6 * fine + 0.9 * (1.0 - squash), 0.0, 1.0);
  vInk.z = mix(0.4 + 0.24 * gust, 1.0, max(smoothstep(0.0, 0.4, light), 1.0 - smoothstep(6.5, 9.0, pixels)));
  if (aGlyph.w < 0.0) vInk.z *= smoothstep(0.0, 0.06, glint - 0.5 - 0.3 * odd);

  float reach = aGlyph.z * CELL_EM * 0.5 * (1.0 + 0.2 * risen);
  vec4 at = project(p + (right * aCorner.x + up * aCorner.y) * reach);
  float w = max(p.z - aGlyph.z * 0.5 - step_ * 0.5, 1.0); // as deep as its middle, and a little before the water
  at.z = ${DEPTH} / w * at.w;
  gl_Position = at;
  vA = inCell(aCorner, lower); vB = inCell(aCorner, upper);
}`;

// Letters in the air: always upright to us, sunk where the water stands before them.
const lettersVertex = `${water}
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aPlace; // x, y, z, size
layout(location = 2) in vec4 aGlyph; // character, turn, weight, strength
out vec2 vA; out vec2 vB;
flat out vec3 vInk;
${atlasGLSL}
void main() {
  float c = cos(aGlyph.y), s = sin(aGlyph.y);
  vec2 corner = mat2(c, s, -s, c) * aCorner * aPlace.w * CELL_EM * 0.5;
  gl_Position = project(aPlace.xyz + vec3(corner, 0.0));
  vA = vB = inCell(aCorner, aGlyph.x);
  vInk = vec3(0.0, aGlyph.zw);
}`;

const inkFragment = `#version 300 es
precision mediump float;
uniform sampler2D uAtlas;
in vec2 vA; in vec2 vB;
flat in vec3 vInk;
out vec4 colour;
${atlasGLSL}
void main() {
  float field = mix(fieldAt(uAtlas, vA, vInk.y), fieldAt(uAtlas, vB, vInk.y), vInk.x);
  colour = vec4(clamp((field - 0.5) / max(fwidth(field), 0.001) + 0.5, 0.0, 1.0) * vInk.z);
}`;

const discVertex = `#version 300 es
layout(location = 0) in vec2 aCorner;
uniform vec4 uDisc; // centre and radius in clip units
uniform float uRadius;
out vec2 vAt;
void main() {
  vAt = aCorner * (uRadius + 2.0);
  gl_Position = vec4(uDisc.xy + aCorner * uDisc.zw * (uRadius + 2.0) / uRadius, 0.99999, 1.0);
}`;
const discFragment = `#version 300 es
precision highp float;
uniform highp float uRadius;
in vec2 vAt;
out vec4 colour;
void main() { colour = vec4(clamp(uRadius - length(vAt) + 0.5, 0.0, 1.0)); }`;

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
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const atlas = createAtlas(gl, family);
  const surface = program(gl, surfaceVertex, surfaceFragment), rows = program(gl, rowsVertex, inkFragment);
  const letters = program(gl, lettersVertex, inkFragment), disc = program(gl, discVertex, discFragment);

  // One quad for everything, and per kind the data of each piece.
  const corners = gl.createBuffer(), surfaceData = gl.createBuffer(), surfaceIndex = gl.createBuffer(), rowsData = gl.createBuffer(), lettersData = gl.createBuffer();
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
  const discShape = shape([[corners, 2, 0, 0, 0]]);
  const rowsShape = shape([[corners, 2, 0, 0, 0], [rowsData, 4, 0, 0, 1]]);
  const lettersShape = shape([[corners, 2, 0, 0, 0], [lettersData, 4, 32, 0, 1], [lettersData, 4, 32, 16, 1]]);
  const surfaceShape = shape([[surfaceData, 3, 0, 0, 0]]);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, surfaceIndex);
  gl.bindVertexArray(null);

  const view = { w: 1, h: 1, f: 1, unit: 1, horizon: 0, sunX: 0, sunUp: 0, sunR: 1 };
  let indices = 0, glyphs = 0;

  // How far away the still water is that appears d pixels below the horizon.
  const reach = (d) => { const q = d / view.f + DIP; return EARTH * (q - Math.sqrt(Math.max(0, q * q - DIP * DIP))); };

  /** All in CSS pixels. sun: x, height of its middle above the horizon, radius. highest: how high the horizon ever stands. */
  function resize(w, h, highest, sun) {
    Object.assign(view, { w, h, sunX: sun.x, sunUp: sun.up, sunR: sun.r, f: 0.55 * h + 0.28 * w });
    const f = view.f, unit = view.unit = Math.max(0.8, f / 898);
    const deep = (h - highest) * 1.45 + 60, rowGap = (d) => 1.8 * unit + 0.064 * d;

    // Rows of characters: seen from the eye evenly growing, so on the water ever wider apart.
    const data = [];
    for (let d = 0.8 * unit, i = 0; d < deep; d += rowGap(d), i++) {
      const lay = (d, from, to, sign) => {
        const z = reach(d), size = (6.4 * unit + 0.118 * d) * z / f, gap = size * 0.6, shift = (i * 0.618034) % 1;
        const a = (from - w / 2) * z / f, b = (to - w / 2) * z / f;
        for (let x = (Math.floor(a / gap) + shift) * gap; x < b; x += gap) data.push(x, z, size, sign * (z - reach(d + rowGap(d))));
      };
      const beyond = 0.03 * w + 1.1 * f / reach(d); // the swell carries characters sideways, so there must be some outside
      lay(d, -beyond, w + beyond, 1);
      if (d < 130 * unit) lay(d + rowGap(d) / 2, sun.x - sun.r * 1.5 - 0.3 * d, sun.x + sun.r * 1.5 + 0.3 * d, -1);
    }
    glyphs = data.length / 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, rowsData);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);

    const mesh = [], index = [], columns = Math.ceil(w / (15 * unit)) + 8;
    let lines = 0;
    for (let d = 0.4 * unit; d < deep; d += 1.1 * unit + 0.03 * d, lines++) {
      const z = reach(d), half = (w / 2) * z / f * 1.06 + 1.6;
      for (let j = 0; j <= columns; j++) mesh.push((j / columns * 2 - 1) * half, z, z - reach(d + rowGap(d)));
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
  const ringData = new Float32Array(RINGS * 4), markData = new Float32Array(RINGS * 2), touch = new Float32Array([0, 10, 0, 1]);
  const rings = Array.from({ length: RINGS }, () => ({ x: 0, z: 0, age: 0, height: 0, length: 1, fade: 1, letter: -1, now: 0 }));
  const phases = WAVES.map(([length, , , , phase]) => phase - Math.sqrt(9.8 * 2 * Math.PI / length) * START * SLOW);
  const now = { ...WEATHER.usual };
  let wanted = WEATHER.usual, heave = 0, relief = 1, active = 0, lift = 1, time = START;

  /** One step in time. still: the water stands and only the rings go on. Tells whether anything is under way. */
  function move(dt, still = false) {
    const ease = still ? 1 : 1 - Math.exp(-dt * 0.9);
    lift = still ? 0 : 1;
    for (const key in now) now[key] += (wanted[key] - now[key]) * ease;
    heave *= Math.exp(-dt * 0.35);
    if (!still) time += dt * now.haste;

    let sum = 0, pinch = 0;
    WAVES.forEach(([length, height, heading, sharp], i) => {
      const k = 2 * Math.PI / length, a = heading * Math.PI / 180, dx = -Math.sin(a), dz = -Math.cos(a);
      const h = height * (i < SWELL ? now.swell * (1 + heave) : now.chop * (1 + 0.5 * heave));
      phases[i] = (phases[i] - Math.sqrt(9.8 * k) * SLOW * now.haste * (still ? 0 : dt)) % (2 * Math.PI);
      const at = i * 4;
      wave[at] = k * dx; wave[at + 1] = k * dz; wave[at + 2] = h; wave[at + 3] = phases[i];
      form[at] = dx; form[at + 1] = dz; form[at + 2] = h * sharp; form[at + 3] = length;
      sum += h * h; pinch += k * h * sharp;
    });
    if (pinch > 0.93) for (let i = 0; i < WAVES.length; i++) form[i * 4 + 2] *= 0.93 / pinch; // no wave folds over itself
    relief = Math.max(0.6, 1.6 * Math.sqrt(sum));

    active = 0;
    for (const ring of rings) {
      if (!ring.height) continue;
      ring.age += dt;
      const radius = 2.7 * Math.sqrt(ring.length) * ring.age;
      ring.now = ring.height * Math.min(1, ring.age * 10) * Math.exp(-ring.fade * ring.age) / Math.sqrt(1 + 0.3 * radius / ring.length);
      if (ring.now < 0.004 && ring.age > 0.3) { ring.height = 0; continue; }
      const at = active * 4;
      ringData[at] = ring.x; ringData[at + 1] = ring.z; ringData[at + 2] = radius; ringData[at + 3] = ring.now;
      markData[active * 2] = ring.letter; markData[active * 2 + 1] = ring.length;
      active++;
    }
    return active > 0;
  }

  /** A ring runs outwards from here. A letter gives it its own shape. */
  function ring(x, z, height, length, letter = -1, fade = 1) {
    let weakest = rings[0];
    for (const other of rings) if ((other.height && other.now) < (weakest.height && weakest.now)) weakest = other;
    Object.assign(weakest, { x, z, height, length, fade, letter, age: 0, now: height });
  }

  /** The height of the water (without rings) near a point. */
  function level(x, z) {
    let y = 0;
    for (let i = 0; i < WAVES.length; i++) y += wave[i * 4 + 2] * Math.cos(wave[i * 4] * x + wave[i * 4 + 1] * z + wave[i * 4 + 3]);
    return y;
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

  function use({ it, at }) {
    gl.useProgram(it);
    gl.uniform4fv(at.uLens, lens);
    if (!at.uWave) return at;
    gl.uniform4fv(at.uWave, wave); gl.uniform4fv(at.uForm, form); gl.uniform4fv(at.uTouch, touch);
    gl.uniform4fv(at.uRing, ringData); gl.uniform2fv(at.uMark, markData); gl.uniform1i(at.uRings, active); gl.uniform1f(at.uLift, lift);
    return at;
  }

  function draw(flying, count) {
    const { w, h, f, sunX, sunUp, sunR } = view;
    lens[0] = 2 * f / w; lens[1] = 2 * f / h; lens[2] = 0; lens[3] = 1 - 2 * eyeLine() / h;

    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    use(surface);
    gl.disable(gl.BLEND); gl.colorMask(false, false, false, false);
    gl.bindVertexArray(surfaceShape);
    gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_INT, 0);
    gl.colorMask(true, true, true, true); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(disc.it);
    gl.uniform4f(disc.at.uDisc, 2 * sunX / w - 1, 1 - 2 * (view.horizon - sunUp) / h, 2 * sunR / w, 2 * sunR / h);
    gl.uniform1f(disc.at.uRadius, sunR * canvas.width / w);
    gl.bindVertexArray(discShape);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindTexture(gl.TEXTURE_2D, atlas.texture);
    const at = use(rows);
    gl.uniform4f(at.uSun, (sunX - w / 2) / f, sunUp / f - DIP, sunR / f, 0);
    gl.uniform4f(at.uLook, relief, f, now.foam, time);
    gl.bindVertexArray(rowsShape);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, glyphs);

    if (count) {
      use(letters);
      gl.bindVertexArray(lettersShape);
      gl.bindBuffer(gl.ARRAY_BUFFER, lettersData);
      gl.bufferData(gl.ARRAY_BUFFER, flying, gl.DYNAMIC_DRAW, 0, count * 8);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    }
    gl.bindVertexArray(null);
  }

  return {
    view, touch, resize, sharpen, move, draw, ring, level, reach, toWater, toAir,
    cell: atlas.find,
    weather(name) { wanted = WEATHER[name]; },
    /** A swell rises: 0.5 is half as high again. It takes some seconds to lie down. */
    swell(by) { heave = Math.min(0.75, heave + by); },
  };
}
