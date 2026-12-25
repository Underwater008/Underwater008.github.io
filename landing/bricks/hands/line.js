// The question, letter by letter: small bricks that fall in front of the name while somebody types.

export function createLine({ bricks, grid, glyph, place, colors, calm }) {
  let tiles = []; // one per character, null for a space
  const { x, z, length, w, rows, gap } = place;

  /** Where each character goes; whole words move to the next row together. */
  function layout(text) {
    const spots = [], fit = Math.floor(length / w);
    let column = 0, row = 0;
    for (const word of text.split(/(\s)/)) {
      const chars = [...word];
      if (column > 0 && column + chars.length > fit && word.trim()) { column = 0; row++; }
      for (const char of chars) {
        if (column >= fit) { column = 0; row++; }
        spots.push(char.trim() ? { char, x: x + column * w, row } : null);
        column++;
      }
    }
    const first = Math.max(0, row - rows + 1); // long questions move on, their beginning leaves
    return spots.map((s) => s && s.row >= first ? { ...s, z: z + (s.row - first) * gap } : null);
  }

  function leave(tile, wait = 0) {
    if (!tile || tile.gone || !tile.typed) return;
    grid.take(tile);
    if (calm) return bricks.remove(tile);
    bricks.leap(tile, { high: 2.4, time: 0.34, wait, flips: 0.4, to: [tile.px + 1, -2, tile.pz + 3], leave: true });
  }

  return {
    write(text) {
      const spots = layout(text), next = [];
      for (let i = 0; i < Math.max(spots.length, tiles.length); i++) {
        const spot = spots[i] ?? null, old = tiles[i] ?? null;
        if (old && spot && old.typed && old.char === spot.char) {
          if (old.x !== spot.x || old.z !== spot.z) {
            grid.take(old);
            Object.assign(old, { x: spot.x, z: spot.z, y: grid.rest(spot.x, spot.z, w, 1) });
            grid.put(old);
            if (calm) { grid.hide(old); old.shown = false; bricks.settleAt(old); } else bricks.leap(old, { high: 2, time: 0.32 });
          }
          next[i] = old;
          continue;
        }
        leave(old);
        next[i] = null;
        if (!spot) continue;
        const y = grid.rest(spot.x, spot.z, w, 1);
        if (y > grid.h - 2) continue;
        next[i] = bricks.add({ x: spot.x, y, z: spot.z, w, d: 1, color: colors[i % colors.length], glyph: glyph(spot.char), char: spot.char, typed: true });
        if (calm) bricks.settleAt(next[i]); else bricks.rain(next[i], 11, 0, 16);
      }
      tiles = next;
      bricks.settle();
    },
    /** Off they go, one after the other over the letters. */
    send() {
      tiles.filter((t) => t?.typed && !t.gone).forEach((tile, i) => {
        grid.take(tile);
        if (calm) return bricks.remove(tile);
        bricks.leap(tile, { high: place.over, time: 0.95, wait: 0.05 + i * 0.022, flips: 1, to: [tile.px * 0.86 - 2, place.floor, -8], leave: true });
      });
      tiles = [];
    },
  };
}
