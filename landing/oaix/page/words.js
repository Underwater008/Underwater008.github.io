// Lines of words that travel: every word is an element of its own with a place at every stop, and goes there by itself.
import { clamp, ease, mix } from './motion.js';

const BASE = 40; // words are laid out at this size once, then only scaled
/** Of this typeface, in em: the baseline, and the full stop (its room, the middle and the width of its ink). */
const type = { base: .8, stop: .24, middle: .12, ink: .14 };
export function readType() {
  const pen = document.createElement('canvas').getContext('2d'); pen.font = '400 200px Gabarito'; const m = pen.measureText('.');
  type.base = .5 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 400; type.stop = m.width / 200; type.middle = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 400; type.ink = (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 200;
}

/** Where the way is barred, things fade where they are and come back where they will be: how much of them is seen, how far they drift. */
export const seen = (t) => clamp(Math.abs(t - .5) * 5 - .5), DRIFT = .3;
/** The later (bend > 0) or the earlier half of a bent way. */
export const bent = (t, bend) => { const far = Math.abs(bend); return ease(clamp(t * (1 + far) - Math.max(0, bend))); };

export class Words {
  /** spread: how much later the last word leaves than the first one; flies: every word by itself. */
  constructor(parent, { className = '', leading = 1.24, spread = .3, flies = true } = {}) {
    this.root = document.createElement('p'); this.root.className = `words ${className}`; parent.append(this.root);
    Object.assign(this, { leading, spread, flies, space: .24, items: [], old: [] });
  }
  /** parts: strings; { text, href, onChoose } for a link; { text, glue } for what follows without a space. born: 1 stands at once, 0 waits to be spoken. The old words fall away. */
  say(parts, born = 1) {
    this.old.push(...this.items.map((it) => ({ ...it, gone: 0 })));
    this.items = parts.map((part, i) => {
      const el = document.createElement(part.href ? 'a' : 'span'); el.textContent = part.text ?? part; el.style.visibility = 'hidden'; this.root.append(el);
      if (part.href) { el.href = part.href; if (part.outside) { el.target = '_blank'; el.rel = 'noopener'; } }
      if (part.onChoose) el.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); part.onChoose(); });
      return { el, i, born, glue: !!part.glue, x: 0, y: 0, size: 1, row: 0, shown: 0, width: 0 };
    });
    this.measure();
  }
  measure() { for (const it of this.items) { it.el.style.transform = 'none'; it.width = it.el.getBoundingClientRect().width / BASE; } }
  /** Where the dot stands after word k: its middle, on the line, and its size. After the last word it is the full stop itself. */
  end(k, out) {
    const { items } = this, it = items[k + 1]?.glue ? items[k + 1] : items[k]; if (!it) { const first = items[0]; out.x = first.x + first.size * .16; out.y = first.y + type.base * first.size; out.size = first.size * .36; return out; }
    const stop = it === items.at(-1) && it.el.textContent.endsWith('.'); out.x = it.x + (it.width + (stop ? type.middle - type.stop : .32)) * it.size; out.y = it.y + type.base * it.size; out.size = it.size * (stop ? type.ink * 1.12 : .36); return out;
  }

  /** Breaks into lines that are as even as possible; places are in em, relative to the block. */
  flow(size, width, middle = false) {
    const { items, space } = this, most = Math.max(width / size, ...items.map((it) => it.width));
    const fill = (limit) => {
      const lines = [[]]; let x = 0;
      items.forEach((it, i) => {
        if (it.glue) { lines.at(-1).push(it); x += it.width; return; }
        const need = it.width + (items[i + 1]?.glue ? items[i + 1].width : 0); if (x && x + need > limit + .001) { lines.push([]); x = 0; } lines.at(-1).push(it); x += it.width + space;
      });
      return lines;
    };
    let lines = fill(most); const count = lines.length, places = []; let widest = 0;
    if (count > 1) { let a = most * .4, b = most; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (fill(m).length > count) a = m; else b = m; } lines = fill(b); }
    lines.forEach((line, row) => {
      const long = line.reduce((sum, it) => sum + it.width + (it.glue ? 0 : space), -space); widest = Math.max(widest, long); let x = middle ? -long / 2 : 0;
      for (const it of line) { if (it.glue) x -= space; places[it.i] = { x, y: row * this.leading, row }; x += it.width + space; }
    });
    return { places, middle, lines: count, width: widest * size, height: count * this.leading * size };
  }
  /** a, b: { x, y, size, flow, alpha } at the stop before and after, t: how far between them; bend > 0: first up or down, then sideways, < 0: the other way round. */
  place(a, b, t, bend = 0) {
    if (this.items.length > 6 || !this.flies) return this.hand(a, b, t); const n = Math.max(1, this.items.length - 1), left = (it) => it.x - (it.flow.middle ? it.flow.width / 2 : 0), right = left(b) > left(a); // who stands in front goes first, so nobody is overtaken
    for (const it of this.items) {
      const own = clamp(t * (1 + this.spread) - this.spread * (right ? n - it.i : it.i) / n), e = ease(own), p = a.flow.places[it.i], q = b.flow.places[it.i]; it.row = e < .5 ? p.row : q.row;
      it.size = mix(a.size, b.size, e); it.x = mix(a.x + p.x * a.size, b.x + q.x * b.size, bent(own, bend)); it.y = mix(a.y + p.y * a.size, b.y + q.y * b.size, bent(own, -bend));
      it.shown = mix(a.alpha, b.alpha, a.alpha > b.alpha ? clamp(t * 6 - (n - it.i) / n * .5) : clamp(t * 3 - 2)); // what leaves is gone, the last word first, before anything flies through its place
    }
  }
  /** Many words do not fly, and none does on an upright window, where the blocks stand in the way. */
  hand(a, b, t) {
    const from = t < .5 ? a : b, e = ease(t), alpha = a.alpha && b.alpha ? seen(t) : mix(a.alpha, b.alpha, a.alpha > b.alpha ? clamp(t * 3) : clamp(t * 3 - 2)), dx = (mix(a.x, b.x, e) - from.x) * DRIFT, dy = (mix(a.y, b.y, e) - from.y) * DRIFT;
    for (const it of this.items) { const p = from.flow.places[it.i]; it.row = p.row; it.size = from.size; it.x = from.x + p.x * from.size + dx; it.y = from.y + p.y * from.size + dy; it.shown = alpha; }
  }
  /** ready: 0 while there is no paper yet for the words. */
  draw(dt, calm, ready = 1) {
    for (const it of this.items) this.put(it, it.born < 1 && !calm ? 1 - it.born : 0, it.shown * clamp(it.born * 1.6) * ready); if (!this.old.length) return;
    for (const it of this.old) { it.gone += dt * 5; this.put(it, calm ? 0 : -it.gone * .6, it.shown * (1 - it.gone)); if (it.gone >= 1) it.el.remove(); } this.old = this.old.filter((it) => it.gone < 1);
  }
  /** rise: how far below its place, in parts of a line. */
  put(it, rise, alpha) {
    const { style } = it.el; if (alpha < .01) { if (style.visibility !== 'hidden') style.visibility = 'hidden'; return; }
    style.visibility = ''; style.opacity = alpha > .99 ? '' : alpha.toFixed(3); style.transform = `translate(${it.x.toFixed(2)}px, ${(it.y + rise * it.size * .28).toFixed(2)}px) scale(${(it.size / BASE).toFixed(4)})`;
  }
}
