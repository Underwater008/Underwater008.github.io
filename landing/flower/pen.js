// What the program in flower.js needs to draw with. Angles are in degrees.

/** Numbers that look thrown, and are always the same for the same words at the same depth. */
export function chance(text, depth = 0) {
  let h = 2780327;
  for (const letter of text.trim().toLowerCase()) h = Math.imul(h ^ letter.codePointAt(0), 16777619);
  let a = Math.imul(h ^ (h >>> 13) ^ Math.imul(depth + 1, 0x9e3779b1), 0x5bd1e995);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const sin = (degrees) => Math.sin(degrees * Math.PI / 180);

/** One step along the midrib of a petal. t: 0 at the claw, 1 at the tip. bend: its angle to the axis. half: from the midrib to the margin, in lengths of the petal. */
export const rib = (turn, long, t, bend, half) => ({ turn, long, t, bend, half });

export const stamen = (turn, lean) => ({ turn, lean });
