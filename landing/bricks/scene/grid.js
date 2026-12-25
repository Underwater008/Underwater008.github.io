// Who stands where. The grid answers every question about support and room, and its picture is what
// the shaders look into for light. Cells are one stud wide and one brick high.

export function createGrid({ x, z, w, h, d }) {
  const cells = new Array(w * h * d).fill(null);
  const picture = new Uint8Array(w * h * d * 4);
  const at = (cx, y, cz) => cx - x + w * (y + h * (cz - z));
  const inside = (cx, cz) => cx >= x && cx < x + w && cz >= z && cz < z + d;

  function each(brick, act) {
    for (let j = 0; j < brick.d; j++) for (let i = 0; i < brick.w; i++) act(brick.x + i, brick.y, brick.z + j);
  }
  const grid = {
    x, z, w, h, d, picture, changed: true,
    get: (cx, y, cz) => (y >= 0 && y < h && inside(cx, cz) ? cells[at(cx, y, cz)] : null),
    /** The place is taken, from now on and for everybody. */
    put(brick) { each(brick, (cx, y, cz) => { if (y < h && inside(cx, cz)) cells[at(cx, y, cz)] = brick; }); },
    take(brick) { each(brick, (cx, y, cz) => { if (y < h && inside(cx, cz) && cells[at(cx, y, cz)] === brick) cells[at(cx, y, cz)] = null; }); },
    /** The brick has arrived: from now on it blocks light and throws some back. */
    show(brick) {
      each(brick, (cx, y, cz) => {
        if (y >= h || !inside(cx, cz)) return;
        const i = at(cx, y, cz) * 4;
        for (let k = 0; k < 3; k++) picture[i + k] = Math.round(brick.color[k] * 255);
        picture[i + 3] = 255;
      });
      grid.changed = true;
    },
    hide(brick) {
      each(brick, (cx, y, cz) => { if (y < h && inside(cx, cz)) picture.fill(0, at(cx, y, cz) * 4, at(cx, y, cz) * 4 + 4); });
      grid.changed = true;
    },
    /** The layer on which something this wide would come to rest, below `from`. */
    rest(cx, cz, bw, bd, from = h) {
      let top = 0;
      for (let j = 0; j < bd; j++) for (let i = 0; i < bw; i++) {
        for (let y = Math.min(from, h) - 1; y >= top; y--) if (inside(cx + i, cz + j) && cells[at(cx + i, y, cz + j)]) { top = y + 1; break; }
      }
      return top;
    },
    clear() { cells.fill(null); picture.fill(0); grid.changed = true; },
  };
  return grid;
}
