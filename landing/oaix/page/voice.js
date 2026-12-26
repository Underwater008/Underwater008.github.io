// OAIX speaks: word by word, and the dot of the i runs ahead of the sentence as its full stop.
import { answer, works } from '../../shared/talk.js';
import { clamp } from './motion.js';

/** An answer as words; the names of works in it become links. */
function parts(text, named, link) {
  const titles = works.filter((it) => named.includes(it.id) && text.includes(it.title)).sort((a, b) => b.title.length - a.title.length), out = [];
  const mail = /[\w.]+@[\w.]+\w/;
  let rest = text;
  while (rest) {
    rest = rest.trimStart(); const title = titles.find((it) => rest.startsWith(it.title)), after = title && rest.slice(title.title.length).match(/^[^\s]*/)[0];
    if (title) { out.push({ ...link(title), text: title.title }); if (after) out.push({ glue: true, text: after }); rest = rest.slice(title.title.length + after.length); continue; }
    const word = rest.match(/^\S+/)?.[0]; if (!word) break; const address = word.match(mail)?.[0];
    if (address) { out.push({ text: address, href: `mailto:${address}` }); const tail = word.slice(address.length); if (tail) out.push({ glue: true, text: tail }); } else out.push(word);
    rest = rest.slice(word.length);
  }
  return out;
}
/** How long the dot is in the air before a word, and how long it rests after it. */
const beat = (word) => ({ hop: clamp(.085 + word.length * .011, .1, .22), rest: /[.?!]$/.test(word) ? .24 : /[,;:]$/.test(word) ? .1 : 0 });

const between = { from: 0, to: 0, t: 0 }, way = (from, to, t) => { between.from = from; between.to = to; between.t = t; return between; };

export class Voice {
  constructor({ line, link, onThink, onSay, onWord, onDone }) { Object.assign(this, { line, link, onThink, onSay, onWord, onDone, state: 'quiet', time: 0, k: 0, reply: null, after: 0, calm: false }); }
  ask(question) { this.reply = answer(question); this.question = question; this.state = 'thinking'; this.time = this.after = 0; this.line.say(parts(this.reply.text, this.reply.works, this.link), 0); this.onThink(question, this.reply); }
  /** Says the rest at once. */
  stop() { if (this.state === 'quiet') return; if (this.state === 'thinking') this.begin(); this.line.items.forEach((it) => { it.born = 1; }); this.finish(); }
  begin() { this.state = 'speaking'; this.k = 0; this.time = 0; this.next(); this.onSay(this.reply); }
  next() { const it = this.line.items[this.k]; if (!it) return this.finish(); this.word = it; this.beat = beat(it.el.textContent + (this.line.items[this.k + 1]?.glue ? this.line.items[this.k + 1].el.textContent : '')); if (this.k && it.row !== this.line.items[this.k - 1].row) this.beat.hop += .13; this.time = 0; }
  finish() { this.state = 'quiet'; this.word = null; this.after = 1.1; this.onDone(this.reply); }
  /** The dot: between which words it is, and how far (0..1); null while it is at home on its i. */
  get dot() {
    const { items } = this.line, { state, k } = this;
    if (state === 'thinking' && this.time > .36) return way(-1, -1, 1);
    if (state === 'speaking') return way(k - (items[k - 1]?.glue || items[k]?.glue ? 2 : 1), k, clamp(this.time / this.beat.hop));
    return this.after > 0 && items.length ? way(-1, items.length - (items.at(-1).glue ? 2 : 1), 1) : null;
  }
  tick(dt) {
    this.time += dt; if (this.after > 0) this.after -= dt; if (this.state === 'thinking' && this.time > .78) this.begin();
    if (this.state !== 'speaking') return;
    if (this.calm) { const born = clamp(this.time / .6); for (const it of this.line.items) it.born = born; if (born === 1) this.finish(); return; } // all at once, softly
    const { word, beat: { hop, rest } } = this, born = clamp(this.time / hop), tail = this.line.items[this.k + 1]?.glue ? this.line.items[this.k + 1] : null;
    word.born = born; if (tail) tail.born = born; if (born < 1) return;
    if (!word.told) { word.told = true; this.onWord(word); }
    if (this.time > hop + rest) { this.k += tail ? 2 : 1; this.next(); }
  }
}
