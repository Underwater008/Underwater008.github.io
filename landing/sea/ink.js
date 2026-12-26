// The colour of the words. They stand in the sky, so it goes along with the day: dark ink on a light sky, light on a
// dark one, never closer than 4.5 to 1. Between the two there is no way that could be read, so nothing fades: the
// change runs down the page, one line after the other, in a tenth of a second.
import { css, luminance } from './day.js';

const CROSSING = Math.cbrt(0.18); // the lightness on which black and white are equally easy to read
const mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const NAMES = ['--ink', '--soft', '--ground', '--low', '--sea', '--deep'], NONE = ['', '', '']; // the first three colour the words
const put = (it, colours) => colours.forEach((colour, i) => it.style.setProperty(NAMES[i], colour)); // '' takes it away

/** page: where the colours are written. lines: what is written on it, from the top. bar: the meta element that colours the browser around the page. */
export function createInk(day, page, lines, bar) {
  // dark: whether the words are dark. darkest, lightest: how far the sky may go behind them. colour: the ink itself, in OKLab.
  const ink = { dark: true, darkest: 0, lightest: 1, colour: [0, 0, 0], mix, move };
  let known = NONE, turned = lines.length, since = 0; // turned: how many lines have the new ink already

  /** The hour's own dark or light, as far from black or white as it can be on this ground. */
  function inkOn(ground, dark) {
    const [, a, b] = day.tone(dark ? 'DEEP' : 'HEART'), from = dark ? [0.2, a, b] : [0.93, a / 2, b / 2], to = [dark ? 0 : 1, 0, 0];
    for (let t = 0; t < 1; t += 0.1) { const colour = mixed(from, to, t); if (contrast(luminance(colour), ground) >= 5) return colour; }
    return to;
  }

  /** After the day has moved on. */
  function mix() {
    const skies = ['TOP', 'HIGH', 'MID'].map((name) => [...day.tone(name)]), middle = (skies[0][0] + skies[1][0]) / 2;
    const far = Math.min(1, Math.abs(middle - CROSSING) / 0.12), play = 0.03 * far, free = 0.6 * far * far;
    const low = Math.min(...skies.map(([l, a, b]) => luminance([Math.max(middle - play, Math.min(l, middle)), a, b])));
    const high = Math.max(...skies.map(([l, a, b]) => luminance([Math.min(middle + play, Math.max(l, middle)), a, b])));
    const reach = (dark) => (dark ? contrast(0, low) : contrast(1, high));
    if (reach(ink.dark) < 4.55 && reach(!ink.dark) > reach(ink.dark)) {
      ink.dark = !ink.dark;
      for (const line of lines) put(line, known.slice(0, 3));
      turned = since = 0;
    }
    const { dark } = ink;
    // Under dark ink the sky is free to be lighter, and the other way round. Only where both inks are equally hard to read it has to keep still.
    ink.darkest = middle - play - (dark ? 0 : free);
    ink.lightest = middle + play + (dark ? free : 0);

    const full = inkOn(dark ? low : high, dark), ground = [middle, skies[0][1], skies[0][2]];
    let soft = full; // the quiet ink, as close to the sky as the rules allow
    for (let t = 0.05; t < 0.5; t += 0.05) { const quieter = mixed(full, ground, t); if (contrast(luminance(quieter), dark ? low : high) < 4.7) break; soft = quieter; }
    ink.colour = full;
    const colours = [full, soft, ground, day.tone('LOW'), day.tone('BODY'), day.tone('DEEP')].map(css);
    if (colours.join() === known.join()) return;
    put(page, colours);
    bar.content = colours[2];
    known = colours;
  }

  /** The change runs down the page. Tells whether it is still on its way. */
  function move(dt) {
    if (turned === lines.length) return false;
    for (since += dt; turned < lines.length && since >= 0.02 * turned; turned++) put(lines[turned], NONE);
    return true;
  }

  mix();
  return ink;
}
