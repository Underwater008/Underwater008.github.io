// The text of flower.js is the program that runs. A probe is put after every statement, as a debugger
// does it, and the numbers in the text are read from `now`, so that a hand can turn them.
import text from './flower.js?raw';
import { flower as asImported } from './flower.js';
import * as pen from './pen.js';

export const lines = text.trimEnd().split('\n');

const NUMBER = /(^|[^\w.$])(\d+(?:\.\d+)?)/g;
/** Every number in the text: on which line, where, as it was written, and as it is now. */
export const numbers = [];
const now = [];
lines.forEach((line, n) => {
  const code = line.replace(/\/\/.*/, '');
  if (code.startsWith('import')) return;
  for (const found of code.matchAll(NUMBER)) {
    const at = found.index + found[1].length;
    numbers.push({ line: n, from: at, to: at + found[2].length, written: +found[2], places: (found[2].split('.')[1] ?? '').length });
    now.push(+found[2]);
  }
});

export const at = {}; // the line of each name: at.golden, at.petals, at.turn ...
export const kind = lines.map((line, n) => {
  const [, name] = line.match(/(?:const|let) (\w+)/) ?? [];
  if (name) at[name] = n;
  if (/function\*/.test(line)) return at.flower = n, 'call';
  if (/yield\*/.test(line)) return at.heart = n, 'heart';
  if (/yield stamen/.test(line)) return at.stamen = n, 'stamen';
  if (/yield rib/.test(line)) return at.rib = n, 'rib';
  return /^\s*for/.test(line) ? 'loop' : name ? 'const' : '';
});

function weave() {
  let i = 0, open = false;
  return lines.map((line, n) => {
    let code = line.replace(/\/\/.*/, '').replace(/^import.*|^export /, '');
    code = code.replace(NUMBER, (_, before) => `${before}$[${i++}]`);
    const [, name] = code.match(/(?:const|let) (\w+)/) ?? [];
    if (kind[n] === 'call') return `${code} yield [${n}, depth];`;
    if (kind[n] === 'heart') return `yield [${n}, depth]; ${code}`;
    if (kind[n] === 'loop' && !code.trimEnd().endsWith('{')) { open = true; return `${code} { yield [${n}, ${name}];`; }
    if (kind[n] === 'loop' || kind[n] === 'const') return `${code} yield [${n}, ${name}];`;
    if (/^\s*yield/.test(code)) { const end = open ? ' }' : ''; open = false; return code.replace(/yield (.*);/, `yield [${n}, $1];`) + end; }
    return code;
  }).join('\n');
}

/** Text into program. An inline script, because many pages forbid eval and allow this. */
function compile(code) {
  const script = document.createElement('script'), name = 'flowerFromText';
  script.textContent = `window.${name} = ($, { ${Object.keys(pen).join(', ')} }) => {\n${code}\nreturn flower;\n};`;
  document.head.append(script);
  script.remove();
  const made = window[name];
  delete window[name];
  return made;
}

const made = compile(weave());
export const alive = Boolean(made); // false: this page forbids it; the program runs as imported, and its numbers stay

/** The program, called with a text. Every next() runs one line: [line, value]. */
export function* begin(words, depth) {
  if (made) return yield* made(now, pen)(words, depth);
  let ribs = false;
  yield [at.flower, depth];
  for (const it of asImported(words, depth)) {
    if (it.t === undefined && ribs) { yield [at.heart, depth++]; yield [at.flower, depth]; }
    ribs = it.t !== undefined;
    yield [ribs ? at.rib : at.stamen, it];
  }
}

export const valueOf = (i) => now[i];
export const turnNumber = (i, value) => { now[i] = value; };
