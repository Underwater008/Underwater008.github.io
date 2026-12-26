// The room a window gives, in CSS pixels, for any shape of window. One margin (M), one scale (s), four sizes of type.
import { clamp } from './motion.js';

export const BLOCKS = 0, LETTERS = 1, PLANET = 2, WALK = 3;
const even = (x) => Math.round(x / 2) * 2;

/** safe: the strips a phone keeps for itself, or that its keyboard covers. */
export function room(W, H, { top = 0, bottom = 0, side = 0 } = {}) {
  const tall = W < H * 1.05, phone = W < 560, low = H < 520, flat = !tall && H < 640, row = tall || flat; // low: a phone held sideways; flat: name and trade share one line at the very top; row: the two buttons stand side by side
  const s = clamp(tall ? Math.min(W / 760, H / 900) : Math.min(W / 1440, H / 900), .62, 1.3);
  const M = Math.round(Math.max(clamp(W * .0445, 24, 72), side && side + 8)), wide = W - 2 * M;
  const head = (flat ? Math.min(M, Math.round(H * .062)) : M) + top, foot = H - Math.max(M * (tall ? .9 : .8), 20) - bottom;

  // The sizes: headline, voice, voice in a narrow column; text is set in style.css as well.
  const big = even(tall ? Math.min(100, wide / 5.3) : 108 * s), voice = even(clamp(38 * s, phone ? 28 : 26, 46)), column = even(clamp(28 * s, phone ? 22 : 21, 34));
  const field = even(clamp(72 * s, 56, 80)), slim = even(clamp(60 * s, 54, 66)), gap = even(24 * Math.max(s, .75)), text = phone ? 16 : 18;
  const at = { W, H, M, s, tall, phone, low, row, head, foot, big, voice, column, text, gap };

  // 1 blocks: headline, line and field as one group, a little below the middle; on an upright window at the top.
  const under = big + gap * 1.1, after = under + voice * 1.24 + gap * 1.3, y = tall ? Math.max(H * .13 + top + (phone ? 0 : 12), head + 68) : H * .54 - (after + field) / 2;
  at.blocks = { hello: [M, y, big], line: [M, y + under, voice], field: [M, y + after, Math.min(wide, tall ? 560 : even(Math.min(W * .47 - M, clamp(540 * s, 400, 700)))), field] };

  // 2 letters: everything in the middle, the field at the foot, words grow upwards from it.
  const w = Math.min(wide, even(clamp(640 * s, 420, 800)));
  at.letters = { field: [(W - w) / 2, foot - field, w, field], bottom: foot - field - gap * 1.1, width: Math.min(wide, 900 * Math.max(s, .8)) };

  // 3 planet: one column in the top left corner, the small window bottom right.
  const small = tall ? even(clamp(W * .4, 148, 280)) : even(clamp(304 * s, 208, 390)), high = Math.round(small * .592);
  at.planet = { top: head + (phone ? 66 : even(88 * Math.max(s, .8))), width: phone ? wide : even(clamp(440 * s, 340, 560)), field: slim, ways: even(clamp(56 * s, 44, 60)) };
  at.small = [W - M - small, foot - high, small, high];

  // The planet (planet/views.js) goes aside where the column is wide for the window, and comes up where the small window would cover the figure on its blue stage.
  at.aside = tall ? 0 : 1.3 * Math.max(0, M + at.planet.width - W * .35);
  const R = Math.min(H * .72, W * .5), middle = H * 1.14, stage = W * .662 + at.aside + R * .17, free = middle - R * 1.28 - head - 40; // free: above the letters
  at.up = tall ? 0 : clamp((stage - at.small[0]) / 40) * clamp(middle - R * .47 + 8 - at.small[1], 0, Math.max(0, free));

  // 4 walk: the same column on paper of its own, the map bottom right.
  const map = even(phone ? 112 : clamp(190 * s, 140, 240));
  at.walk = { top: head + 58, width: tall ? Math.min(wide, 680) : even(clamp(400 * s, 320, 480)) }; // on an upright window wide and low, so that the place itself stays in view
  at.map = [W - M - map, foot - map, map, map];
  return at;
}
