// The type case: every character the sea needs, as distance fields, so that one drawing serves
// for six pixels and for a hundred. Each is cut twice, light and black, side by side: between
// the two the shader can set any weight.

const CELL = 128, ACROSS = 16, DOWN = 8, EM = 100, REACH = 14; // pixels
const LIGHT = 300, BLACK = 900, CASE = ACROSS * DOWN / 2;
export const STILL = '.·-~=≈*#@'; // from still water to foam: the first cells, in this order

const FAR = 1e10;

// Squared distance to the nearest zero, one line at a time (Felzenszwalb and Huttenlocher).
const f = new Float64Array(CELL), z = new Float64Array(CELL + 1), v = new Uint16Array(CELL);
function line(grid, start, stride) {
  v[0] = 0; z[0] = -FAR; z[1] = FAR; f[0] = grid[start];
  for (let q = 1, k = 0, s = 0; q < CELL; q++) {
    f[q] = grid[start + q * stride];
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = FAR;
  }
  for (let q = 0, k = 0; q < CELL; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    grid[start + q * stride] = f[r] + (q - r) * (q - r);
  }
}
function spread(grid) {
  for (let x = 0; x < CELL; x++) line(grid, x, CELL);
  for (let y = 0; y < CELL; y++) line(grid, y * CELL, 1);
}

export function createAtlas(gl, family) {
  const pen = Object.assign(document.createElement('canvas'), { width: CELL, height: CELL }).getContext('2d', { willReadFrequently: true });
  const outside = new Float64Array(CELL * CELL), inside = new Float64Array(CELL * CELL), field = new Uint8Array(CELL * CELL);
  const texture = gl.createTexture(), cells = new Map();
  let next = 0;

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 5, gl.R8, CELL * ACROSS, CELL * DOWN);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  function cut(char, weight, column, row) {
    const middle = CELL / 2, base = middle + 0.33 * EM; // the middle of a cell is where the hyphen sits
    pen.clearRect(0, 0, CELL, CELL);
    pen.font = `${weight} ${EM}px ${family}`;
    pen.textAlign = 'center';
    if (char === '≈') { // not in the font: two tildes
      pen.fillText('~', middle, base - 0.13 * EM);
      pen.fillText('~', middle, base + 0.13 * EM);
    } else pen.fillText(char, middle, base + (char === '*' ? 0.2 * EM : 0));
    const ink = pen.getImageData(0, 0, CELL, CELL).data;
    for (let i = 0; i < CELL * CELL; i++) {
      const a = ink[i * 4 + 3] / 255, d = 0.5 - a;
      outside[i] = a === 0 ? FAR : d > 0 ? d * d : 0;
      inside[i] = a === 1 ? FAR : d < 0 ? d * d : 0;
    }
    spread(outside); spread(inside);
    for (let i = 0; i < CELL * CELL; i++) {
      const d = Math.sqrt(outside[i]) - Math.sqrt(inside[i]);
      field[i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 - d / (2 * REACH))));
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, column * CELL, row * CELL, CELL, CELL, gl.RED, gl.UNSIGNED_BYTE, field);
  }

  function cast(char, cell) {
    const column = (cell * 2) % ACROSS, row = Math.floor(cell * 2 / ACROSS);
    cut(char, LIGHT, column, row);
    cut(char, BLACK, column + 1, row);
  }

  /** The cell of a character. New ones are cut on the spot; when the case is full, the oldest go. */
  function find(char, mips = true) {
    let cell = cells.get(char);
    if (cell !== undefined) return cell;
    cell = next < CASE ? next : STILL.length + ((next - STILL.length) % (CASE - STILL.length));
    next++;
    for (const [old, at] of cells) if (at === cell) cells.delete(old);
    cells.set(char, cell);
    cast(char, cell);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    return cell;
  }
  /** Every character once more: the font has come late. */
  function recast() {
    for (const [char, cell] of cells) cast(char, cell);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  for (const char of STILL) find(char, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  return { texture, find, recast };
}

/** For the shaders: where a corner (-1..1) lies in a cell, and the field there at a weight (0..1). */
export const atlasGLSL = `
const float CELL_EM = ${(CELL / EM).toFixed(4)};
vec2 inCell(vec2 corner, float cell) {
  vec2 at = vec2(mod(cell * 2.0, ${ACROSS}.0), floor(cell * 2.0 / ${ACROSS}.0));
  return (at + 0.5 + corner * vec2(0.496, -0.496)) / vec2(${ACROSS}.0, ${DOWN}.0);
}
float fieldAt(sampler2D atlas, vec2 at, float weight) {
  return mix(texture(atlas, at).r, texture(atlas, at + vec2(${(1 / ACROSS).toFixed(6)}, 0.0)).r, weight);
}`;
