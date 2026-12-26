// The places of all words and of the field at the four stops, for the words of this moment.
import { BLOCKS, LETTERS, PLANET, WALK } from './layout.js';

const LINE = 1.24, FREE = 1e4, OPEN = 44;

/** The largest type in which the words are no higher than `room`; rather a wider column than small type. */
function fit(words, size, width, room, { middle = false, widest = width, least = 18 } = {}) {
  let best = null; const widths = widest > width ? [width, (width + widest) / 2, widest] : [width];
  for (const k of [1, .88, .78, .7, .6]) for (const wide of widths) {
    const type = Math.max(least, Math.round(size * k)); best = { size: type, flow: words.flow(type, wide, middle) }; if (best.flow.height <= room) return best;
  }
  return best;
}

/** says: 'greeting', 'thinking', 'answer' or 'place'. Every place of words is { x, y, size, alpha, flow }. */
export function compose(at, { hello, line, small, note }, { says, place, flat, openWidth }) {
  const { W, H, M, big, voice, column, text, phone, tall, low, foot, gap } = at, beside = phone || low, least = beside ? 16 : 18, tiny = 16, row = tiny * LINE, greeting = says === 'greeting';
  const put = (words, x, y, size, alpha, width = FREE, middle = false) => ({ x, y, size, alpha, flow: words.flow(size, width, middle) });

  /** Words under each other and the field below them. rest: how low the field may stand. */
  function stack(x, top, width, rest, { type = column, widest = width, walking = false, field = at.planet.field } = {}) {
    const aside = beside || walking && tall; let y = top, open = null, hi = put(hello, x - voice * .05, top, voice, 0), li, sm, no = put(note, x, top, text, 0, width);
    if (says === 'place') {
      const title = fit(line, voice, aside ? width - openWidth - 12 : width, voice * 1.5);
      li = { x, y, alpha: 1, ...title }; y += title.flow.height; sm = put(small, x, y + 2, tiny, 1, width); y += row + text * .7;
      no = put(note, x, y, text, 1, width); y += no.flow.height + text * .9; if (aside) open = [x + width - openWidth, top + voice / 2 - OPEN / 2]; else { open = [x, y]; y += OPEN + text * .4; }
    } else if (!greeting) {
      sm = put(small, x, y, tiny, low ? 0 : 1, width); if (!low) y += sm.flow.height + tiny * .5; const last = place && !low ? OPEN + text * .8 : 0;
      const words = fit(line, type, width, rest - y - last - gap * .8 - field, { widest, least }); li = { x, y, alpha: 1, ...words }; y += words.flow.height; if (last) { open = [x, y + text * .6]; y += last; }
    } else {
      li = put(line, x, y + voice * 1.22, voice, walking ? 0 : 1, width); sm = put(small, x, y, tiny, 0, width); if (!walking) { hi.alpha = 1; y += voice * 1.22 + li.flow.height; }
    }
    return { hello: hi, line: li, small: sm, note: no, open, end: y };
  }

  const stops = [], one = at.blocks, [hx, hy, hs] = one.hello, [lx, ly, ls] = one.line;
  stops[BLOCKS] = { hello: put(hello, hx - hs * .07, hy, hs, 1), line: greeting ? put(line, lx, ly, ls, 1) : put(line, lx, ly, column, 0, at.letters.width * .7), small: put(small, lx, ly - row, tiny, 0), note: put(note, lx, ly, text, 0, at.planet.width), field: one.field };
  if (flat) { // no picture: the words keep the left half (on an upright window the upper one), the list stands beside them
    const width = tall ? W - 2 * M : W * .4, top = tall ? at.planet.top : H * .3, it = greeting ? stops[BLOCKS] : stack(M, top, width, tall ? H * .5 : foot, { type: tall ? column : voice, field: one.field[3] }); it.field ??= [M, it.end + gap, Math.min(width, one.field[2]), one.field[3]];
    return [it, it, it, it];
  }

  { const { bottom, width, field } = at.letters, ask = small.flow(tiny, width, true), asked = low ? 0 : ask.height + tiny * .7, words = greeting ? put(line, 0, 0, voice, 1, width, true) : fit(line, voice, width, bottom - H * .6 - asked, { middle: true, least }), y = bottom - words.flow.height, lit = says === 'place' ? 0 : 1, x = W / 2;
    stops[LETTERS] = { hello: put(hello, hx - hs * .5, hy, hs, 0), line: { ...words, x, y, alpha: lit }, small: { x, y: y - asked, size: tiny, alpha: greeting || low ? 0 : lit, flow: ask }, note: put(note, x, y, text, 0, at.planet.width, true), field, top: y - asked }; }

  const { top, width, field } = at.planet, three = stack(M, top, width, tall ? H * .52 : foot, { widest: tall ? width : Math.min(W * .46, width * 1.4) }), y3 = three.end + gap * .8;
  stops[PLANET] = { ...three, field: [M, y3, width, field], ways: y3 + field + gap * (phone ? .6 : at.row ? .8 : 1.3) };

  // In the walk the words lie on a sheet of paper that grows out of the field.
  const pad = phone ? 16 : 24, wide = at.walk.width, under = at.map[0] - 214 < M + wide ? foot - 60 : foot, /* there the way back begins */ four = stack(M + pad, at.walk.top + Math.max(pad - 4, 18) /* Open needs air above it */, wide - 2 * pad, tall ? H * .52 : under, { type: phone ? 19 : column, walking: true, field: field + 8 }), y4 = greeting ? at.walk.top : four.end + pad * .7;
  stops[WALK] = { ...four, field: greeting ? [M, y4, wide, field] : [M + 8, y4, wide - 16, field], sheet: [M, at.walk.top, wide, greeting ? field : y4 + field + 8 - at.walk.top, greeting ? 0 : 1] };
  stops[PLANET].sheet = [...stops[PLANET].field, 0]; stops[LETTERS].out = { ...stops[PLANET].hello, alpha: 0 }; // the greeting comes back where it will stand
  return stops;
}
