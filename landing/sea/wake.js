// The water that answers. A sheet of real waves lies over the sea: hands, letters and answers push it, then it runs on
// by itself, and what was torn open stays white for a while. The sheet is measured as the eye sees it, aside x / z and
// away ln z: there a circle stays a circle, and is as wide on the page wherever it runs.
export const CELL = 0.0125, NEAREST = Math.log(2.6), AWAY = 232;
const SPEED = 0.21; // how fast its waves run, in this measure, per second
const EDGE = 9; // cells in which a wave dies before it reaches the border and comes back

export function createWake(gl) {
  const texture = gl.createTexture();
  let across = 0, height, speed, white, texels, awake = false;

  /** half: how far aside the water can be seen. */
  function resize(half) {
    const wanted = 2 * Math.ceil(half / CELL + EDGE);
    if (wanted === across) return;
    across = wanted;
    [height, speed, white, texels] = [1, 1, 1, 2].map((each) => new Float32Array(across * AWAY * each));
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, across, AWAY, 0, gl.RG, gl.FLOAT, texels);
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    awake = false;
  }

  /**
   * Pushes the water at x, z metres: the middle down, a rim around it up. Drawn along a line that makes a furrow and two
   * banks. wide: how wide a hand. torn: how white it leaves the water, 0 to 1.
   */
  function push(x, z, wide, force, torn = 0) {
    if (!across) return;
    const ci = x / z / CELL + across / 2 - 0.5, cj = (Math.log(z) - NEAREST) / CELL - 0.5, r = wide / CELL, far = Math.ceil(2.6 * r);
    for (let j = Math.max(1, Math.round(cj) - far); j <= Math.min(AWAY - 2, Math.round(cj) + far); j++) {
      for (let i = Math.max(1, Math.round(ci) - far); i <= Math.min(across - 2, Math.round(ci) + far); i++) {
        const d = ((i - ci) ** 2 + (j - cj) ** 2) / (r * r), near = Math.exp(-d), at = j * across + i;
        speed[at] += force * near * (d - 1);
        white[at] = Math.max(white[at], torn * Math.min(1, 1.6 * near));
      }
    }
    awake = true;
  }

  function step(dt) {
    const pull = (SPEED / CELL) ** 2 * dt, slower = Math.exp(-dt * 0.75), lower = Math.exp(-dt * 0.35), darker = Math.exp(-dt * 0.62);
    for (let j = 1; j < AWAY - 1; j++) {
      for (let at = j * across + 1, end = at + across - 2; at < end; at++) {
        speed[at] = (speed[at] + pull * (height[at - 1] + height[at + 1] + height[at - across] + height[at + across] - 4 * height[at])) * slower;
      }
    }
    let most = 0;
    for (let j = 1; j < AWAY - 1; j++) {
      const shore = Math.min(1, (j + 2) / EDGE, (AWAY - j + 1) / EDGE);
      for (let i = 1, at = j * across + 1; i < across - 1; i++, at++) {
        const calm = Math.min(shore, (i + 2) / EDGE, (across - i + 1) / EDGE);
        height[at] = (height[at] + speed[at] * dt) * lower * (calm < 1 ? 0.8 + 0.2 * calm : 1);
        white[at] *= darker;
        most = Math.max(most, Math.abs(height[at]), white[at] * 0.004);
      }
    }
    return most;
  }

  /** Tells whether the water is still under way. */
  function move(dt) {
    if (!awake || !dt) return awake;
    const steps = Math.ceil(dt * 36);
    let most = 0;
    for (let i = 0; i < steps; i++) most = step(dt / steps);
    if (most < 0.0002) { awake = false; for (const all of [height, speed, white]) all.fill(0); }
    for (let i = 0; i < height.length; i++) { texels[2 * i] = height[i]; texels[2 * i + 1] = white[i]; }
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, across, AWAY, gl.RG, gl.FLOAT, texels);
    return awake;
  }

  return { texture, resize, push, move, get across() { return across; } };
}

/** For the shaders: how high the water that answers stands (for every metre of distance), its slope, and how white it is. */
export const wakeGLSL = `
uniform sampler2D uWake;
uniform vec2 uSheet; // cells of the sheet: across, away
vec2 sheetAt(vec2 at) { return vec2(at.x / at.y / ${CELL} / uSheet.x + 0.5, (log(at.y) - ${NEAREST.toFixed(6)}) / ${CELL} / uSheet.y); }
void wakeAt(vec2 at, out vec2 wake, out vec2 slope) {
  vec2 here = sheetAt(at), one = 1.0 / uSheet;
  wake = textureLod(uWake, here, 0.0).xy;
  float left = textureLod(uWake, here - vec2(one.x, 0.0), 0.0).x, right = textureLod(uWake, here + vec2(one.x, 0.0), 0.0).x;
  float before = textureLod(uWake, here - vec2(0.0, one.y), 0.0).x, beyond = textureLod(uWake, here + vec2(0.0, one.y), 0.0).x;
  vec2 lean = vec2(right - left, beyond - before) / ${(2 * CELL).toFixed(4)};
  slope = vec2(lean.x, wake.x + lean.y - lean.x * at.x / at.y);
}`;
