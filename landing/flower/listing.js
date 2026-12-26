// The program on the page: every line glows for a moment when it has run, with the value it gave beside
// it. A few numbers can be turned by hand. There are two copies of the text: while we fall, the program
// of the next flower follows on the last line of this one, one step further in.
import { alive, at, kind, lines, numbers, turnNumber, valueOf } from './program.js';

const ROW = 21, GAP = 9; // as in style.css; an indent is --in there
const GLOW = 6.5;        // how fast a line cools down, per second
const REST = 5;          // seconds after a hand has let go of a number until the program goes on

// which numbers a hand can turn: line, the how-manieth on it, limits, how much for one pixel
const turnable = !alive ? [] : [
  { line: at.golden, nth: 0, name: 'Golden angle in degrees', least: 0, most: 360, fine: .1, places: 1, magnets: [90, 120, 144, 180] },
  { line: at.petals, nth: 0, name: 'Fewest petals', least: 1, most: 44, fine: .1, places: 0 },
  { line: at.wide, nth: 0, name: 'Narrowest petal', least: .04, most: .6, fine: .002, places: 2 },
  { line: at.curl, nth: 1, name: 'Curl of the petals in degrees', least: -60, most: 160, fine: .5, places: 0 },
  { line: at.open, nth: 0, name: 'How far the heart is open, in degrees', least: 0, most: 90, fine: .25, places: 0 },
  { line: at.open, nth: 1, name: 'How much further the outermost petal is open, in degrees', least: -20, most: 130, fine: .4, places: 0 },
].map((it) => ({ ...it, i: numbers.indexOf(numbers.filter((other) => other.line === it.line)[it.nth]) }));

const degrees = (v) => `${v.toFixed(1).replace('-', '−')}°`;
const count = (v) => String(v).replace('-', '−'), hundredths = (v) => v.toFixed(2);
const shown = { petals: count, wide: hundredths, belly: hundredths, curl: degrees, s: count, k: count, out: hundredths, turn: degrees, open: degrees, long: hundredths, t: hundredths, bend: degrees, half: (v) => v.toFixed(3) };
const say = lines.map((line, n) => (n === at.flower ? count : n === at.heart ? (v) => count(v + 1) : shown[Object.keys(shown).find((name) => at[name] === n)]));

const tones = (from, to) => Array.from({ length: 33 }, (_, i) => `rgb(${from.map((c, j) => Math.round(c + (to[j] - c) * i / 32))})`);
const codeTone = tones([139, 142, 144], [255, 255, 255]), valueTone = tones([184, 187, 188], [255, 255, 255]);

/** fixed: no number can be turned. */
export function createListing(section, { onTurn, onHold, fixed }) {
  const tops = [];
  let height = 0;
  for (const line of lines) { tops.push(height); height += line ? ROW : GAP; }
  height += GAP;

  const make = (tag, text = '', name = '') => Object.assign(document.createElement(tag), { textContent: text, className: name });

  function write() {
    const block = make('div', '', 'block');
    const it = { block, depth: null, y: 0, heat: new Float32Array(lines.length), tone: new Int8Array(lines.length).fill(-1), value: new Array(lines.length), stale: new Uint8Array(lines.length), rows: [], values: [], dials: [] };
    lines.forEach((line, n) => {
      const row = make('p'), inner = line.trimStart(), indent = line.length - inner.length;
      row.style.paddingLeft = `calc(var(--in) * ${indent / 2})`;
      const [code, comment] = [line.slice(indent).replace(/\s*\/\/.*/, ''), line.match(/\/\/.*/)?.[0]];
      let from = 0;
      if (!fixed) for (const dial of turnable.filter((d) => d.line === n)) {
        const { from: a, to: b } = numbers[dial.i];
        row.append(code.slice(from, a - indent), it.dials[dial.i] = number(dial));
        from = b - indent;
      }
      if (line) row.append(code.slice(from));
      if (say[n]) row.append(it.values[n] = make('b'));
      if (comment) row.append(make('s', comment));
      it.rows.push(row);
      block.append(row);
    });
    section.append(block);
    return it;
  }

  // --- numbers under a hand -------------------------------------------------------

  let glide = null;               // { dial, from, to, t }: a number on its way back
  let busy = null, patience = 0;  // the line of the number somebody turns or has reached by keyboard: it stays in sight, for so many seconds

  function set(dial, value) {
    value = Math.min(dial.most, Math.max(dial.least, value));
    const { written } = numbers[dial.i];
    for (const magnet of [written, ...dial.magnets ?? []]) if (Math.abs(value - magnet) < dial.fine * 2.6) value = magnet;
    if (value !== written) value = +value.toFixed(dial.places);
    if (value === valueOf(dial.i)) return;
    turnNumber(dial.i, value);
    onTurn(dial.line === at.golden);
    show(dial);
  }
  function show(dial) {
    const value = valueOf(dial.i), { written, places } = numbers[dial.i];
    for (const { dials } of blocks) {
      dials[dial.i].textContent = value === written ? written.toFixed(places) : value.toFixed(dial.places).replace('-', '−');
      dials[dial.i].setAttribute('aria-valuenow', value);
    }
  }
  const back = (dial) => { glide = { dial, from: valueOf(dial.i), to: numbers[dial.i].written, t: 0 }; };

  function number(dial) {
    const it = make('span', numbers[dial.i].written.toFixed(numbers[dial.i].places), 'number');
    for (const [name, value] of Object.entries({ role: 'slider', tabindex: 0, 'aria-label': dial.name, 'aria-valuemin': dial.least, 'aria-valuemax': dial.most, 'aria-valuenow': numbers[dial.i].written })) it.setAttribute(name, value);
    let grip = null;
    it.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      event.preventDefault(); event.stopPropagation();
      it.classList.add('held', 'grasped'); // grasped: by a pointer, which needs no frame around it
      it.focus({ preventScroll: true });
      it.setPointerCapture(event.pointerId);
      busy = dial.line; patience = Infinity;
      glide = null;
      grip = { x: event.clientX, value: valueOf(dial.i) };
      onHold(true);
    });
    it.addEventListener('pointermove', (event) => {
      if (!grip) return;
      grip.value = Math.min(dial.most, Math.max(dial.least, grip.value + (event.clientX - grip.x) * dial.fine * (event.shiftKey ? .1 : 1)));
      grip.x = event.clientX;
      set(dial, grip.value);
    });
    for (const type of ['pointerup', 'pointercancel']) it.addEventListener(type, () => { if (!grip) return; grip = null; it.classList.remove('held'); patience = REST; onHold(false, REST); });
    it.addEventListener('dblclick', () => back(dial));
    it.addEventListener('keydown', (event) => {
      const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[event.key];
      if (way) { glide = null; set(dial, valueOf(dial.i) + way * Math.max(10 ** -dial.places, dial.fine * 5)); }
      else if (event.key === 'Escape' || event.key === 'Home') back(dial);
      else return;
      event.preventDefault(); event.stopPropagation();
      if (it.classList.contains('grasped')) { patience = REST; onHold(false, REST); }
      else onHold(true);
    });
    it.addEventListener('focus', () => { busy = dial.line; patience = Infinity; onHold(true); });
    it.addEventListener('blur', () => { busy = null; it.classList.remove('grasped'); onHold(false, REST); });
    return it;
  }

  const blocks = [write(), write()];
  let room = section.clientHeight;
  new ResizeObserver(() => { room = section.clientHeight; }).observe(section);
  let top = null, running = 0, line = 0, latest = null, clock = 1; // the line the program stands at

  function empty(it) {
    it.depth = null;
    it.heat.fill(0);
    it.stale.fill(0);
    for (const b of it.values) if (b) b.textContent = '';
  }

  // how far to the right each line reaches, with room for its value; where the section stands on the page
  const ends = new Float32Array(lines.length), corner = { left: 0, top: 0, bottom: 0 }, inside = document.createRange();

  return {
    /** The page has another size, or the words have moved. */
    measure() {
      const { left, top, bottom } = section.getBoundingClientRect();
      Object.assign(corner, { left, top, bottom });
      blocks[0].rows.forEach((row, n) => {
        inside.selectNodeContents(row);
        ends[n] = lines[n] ? inside.getBoundingClientRect().right - blocks[0].block.getBoundingClientRect().left + (blocks[0].values[n]?.textContent === '' ? 70 : 6) : 0;
      });
    },

    /** How far to the right the text reaches between two heights of the page. */
    edge(from, to) {
      let far = 0;
      if (to < corner.top || from > corner.bottom) return far;
      for (const it of blocks) {
        if (it.depth === null || it.block.style.visibility === 'hidden') continue;
        const start = corner.top + it.y;
        for (let n = 0; n < lines.length; n++) if (start + tops[n] < to && start + tops[n] + ROW > from) far = Math.max(far, corner.left + ends[n]);
      }
      return far;
    },

    /** The value beside a line, as it stands there. */
    beside(n) { return latest?.values[n]?.textContent ?? ''; },

    /** Nothing has run yet. */
    clear() { blocks.forEach(empty); top = null; },

    /** A line has run. `hurried`: in a crowd of others, all at once. */
    ran(n, value, depth, hurried) {
      line = n;
      const it = blocks[depth & 1];
      if (it.depth !== depth) {
        empty(it);
        it.depth = depth;
        it.rows[0].style.visibility = depth ? 'hidden' : ''; // only the function calls itself, not the whole file
      }
      it.heat[n] = Math.max(it.heat[n], hurried ? .4 : 1);
      latest = it;
      if (say[n] && typeof value === 'number') { it.value[n] = value; it.stale[n] = 1; }
      running = depth * height + tops[n];
    },

    /** What ran long ago is cool; only the last line is not. */
    rest() { for (const { heat } of blocks) for (let n = 0; n < heat.length; n++) if (n !== line) heat[n] = 0; clock = 1; },

    /** depth: of the camera, in calls. still: without rolling. */
    tick(dt, depth, still) {
      if (glide) {
        const t = glide.t = Math.min(1, glide.t + dt / .9), { dial, from, to } = glide;
        set(dial, from + (to - from) * t * t * (3 - 2 * t));
        if (t === 1) { set(dial, to); glide = null; }
      }
      if ((patience -= dt) < 0) busy = null;
      const cool = Math.exp(-dt * GLOW), window = room;
      for (const { heat } of blocks) for (let i = 0; i < heat.length; i++) heat[i] *= cool;
      if (latest) latest.heat[line] = 1;
      const pad = Math.min(ROW * 3, window * .34), low = depth * height, high = low + Math.max(0, height - window), at = busy === null ? running : low + tops[busy];
      let goal = top ?? low;
      if (at < goal + pad) goal = at - pad;
      if (at > goal + window - pad - ROW) goal = at - window + pad + ROW;
      goal = Math.min(high, Math.max(low, goal));
      if (goal < high) goal = low + (tops.find((y) => y >= goal - low - 1) ?? 0); // no line is cut off at the top
      top = still || top === null || Math.abs(goal - top) > height * 1.5 ? goal : top + (goal - top) * (window >= height ? 1 : 1 - Math.exp(-dt * 3.2));
      clock += dt;
    },

    /** Put on the page what has changed. */
    draw(depth) {
      const slack = Math.max(0, room - height) / 2, write = clock > .07;
      if (write) clock = 0;
      for (const it of blocks) {
        const far = it.depth === null ? 9 : it.depth - depth, seen = Math.abs(far) < 1.6;
        it.block.style.visibility = seen ? '' : 'hidden';
        it.block.inert = Math.abs(far) > .5;
        if (!seen) continue;
        it.y = it.depth * height - top + slack;
        it.block.style.transform = `translate3d(calc(var(--in) * ${far.toFixed(3)}), ${it.y.toFixed(2)}px, 0)`;
        for (let n = 0; n < lines.length; n++) {
          const tone = Math.round(Math.min(1, it.heat[n] * 1.15) * 32);
          if (tone !== it.tone[n]) {
            it.tone[n] = tone;
            it.rows[n].style.color = codeTone[tone];
            if (it.values[n]) it.values[n].style.color = valueTone[tone];
          }
          if (write && it.stale[n]) { it.stale[n] = 0; it.values[n].textContent = say[n](it.value[n]); }
        }
      }
    },
  };
}
