// What Woulder says when you ask something. Tries the live chat (a small server function
// that holds the OpenAI key); falls back to what is written in content.js.

import { archive, asks, person, shrugs, smallTalk, works } from '../content.js';
import { note as jot, recall } from './memo.js';

const TURNS = 6; // how much of the conversation is sent along
export const MAX_QUESTION = 400;

// ------------------------------------------------------------------ without the server

const THIS_SITE = /\b(this|the|your) (web ?)?(site|page|scene|beach|world)\b.*\b(made|built|work|code|run)|\b(how|what).*\b(made|build|built|make) (this|the) (web ?)?(site|page|scene|beach|world)\b|\bwebgl\b/i;

const contact = `Write to ${person.email}. Say the rock sent you.`;
const CONTACT = /\b(contact|e-?mail|hire|hiring|freelance|resume|cv|linkedin|buy|for sale|commission (xiao|you|a|an|one)|work with (xiao|you))\b|\bhow much (is|are|does|do|for)\b|联系|邮箱|简历|多少钱/i;
const TOPICS = [
  [/\b(reach|job|commissions?|collaborat\w*|available|price|cost|sell)\b/i, () => ({ text: contact })],
  [/\b(who is|who's|about) (xiao|zhixuan|the (artist|author|maker))|\b(xiao|zhixuan)\b.*\b(who|do|does)\b|\b(who|what) (does|do|is)\b.*\b(xiao|zhixuan)\b|\b(biography|bio)\b|作者/i, () => ({ text: asks[0].a })],
  [/\b(best|favou?rite|first|start|recommend|should i)\b/i, () => ({ text: asks[1].a, show: asks[1].show })],
  [/\bgames?\b|游戏/i, () => ({ text: `*Stellarune* is the big one. There are ${archive[0].items.length} more games in the credits, from a jam winner about a computer bug to a Roomba that can only turn right.`, show: 'stellarune' })],
  [/\b(all|list|everything|portfolio|projects|works|what have|what has|what did .* make)\b|作品/i, () => ({ text: `There are seven in the boat: ${works.map((w) => `*${w.title}*`).join(', ')}. The longer list is at the end, in the morning.` })],
];

const words = (s) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}:]+/gu, ' ').trim()} `;

/** The work or credit a question is about: the longest name in it wins, and what is on screen wins ties. */
function find(question, context) {
  const q = words(question);
  let best = null;
  const consider = (item, kind) => {
    if (words(item.title) === q) best = { item, kind, length: Infinity };
    for (const alias of [item.title, ...(item.aliases ?? [])]) {
      const a = words(alias);
      const named = a.trim() && (q.includes(a) || (/[^\x00-\x7f]/.test(alias) && question.includes(alias)));
      const length = a.length + (item.id && item.id === context ? 20 : 0);
      if (named && length > (best?.length ?? 0)) best = { item, kind, length };
    }
  };
  works.forEach((w) => consider(w, 'work'));
  archive.forEach((g) => g.items.forEach((item) => consider(item, 'archive')));
  return best;
}

const sentences = (text) => (text.match(/.+?[.!?]["”’)]*(?=\s|$)/g) ?? [text]).map((x) => x.trim());
const COMMON = new Set('a about all am an and any are as at be but by can could did do does for from get give go had has have he her his how i if in into is it its just know made make me more my of on one or out over please really say she show so some tell than that the their them then there these they thing this to too up us use used very want was we were what when where which who why will with work works would xiao you your zhixuan'.split(' '));
const stem = (w) => w.replace(/(ing|ed|es|s|ly)$/, '');
const terms = (s) => words(s).trim().split(' ').filter((w) => w.length > 1 && !COMMON.has(w)).map(stem);
const HINTS = { who: ['team', 'director'], people: ['team'], many: ['eighteen', '5000', '15'], long: ['week'], where: ['shown', 'factory'] };

const ASKING = /\b(how (many|much|long)|who|what|when|where|why|how|is|does|can|are)\b/;

/** The note about a work that best fits the question, or null if the question asks nothing in particular. */
function note(work, question) {
  const general = new Set(terms(`${work.id} ${work.title}`));
  const asked = new Set(terms(question).filter((t) => !general.has(t)));
  for (const w of words(question).trim().split(' ')) (HINTS[w] ?? []).forEach((h) => asked.add(h));
  if (!asked.size) return null;
  const notes = [
    ...work.asks.map((a) => ({ text: a.a, has: new Set(terms(`${a.q} ${a.a}`)), q: new Set(terms(a.q)), way: words(a.q).match(ASKING)?.[0] })),
    ...sentences(work.facts).map((text) => ({ text, has: new Set(terms(text.replace(/,/g, ''))) })),
  ];
  const way = words(question).match(ASKING)?.[0];
  let best = null;
  for (const n of notes) {
    let score = 0, shared = 0;
    for (const t of asked) {
      if (!n.has.has(t)) continue;
      shared++;
      score += 1 / notes.filter((o) => o.has.has(t)).length; // a word that is everywhere says little
      if (n.q?.has(t) && n.way === way) score += 1; // nearly one of the suggested questions
    }
    if (score > (best?.score ?? 0)) best = { text: n.text, score, shared };
  }
  // "Tell me about the rose": the general answer covers it, unless one note is clearly closer.
  const about = new Set(terms(work.about));
  return best && (best.score >= 1 || ![...asked].every((t) => about.has(t))) ? best : null;
}

/** What Woulder says about something in the credits. */
export const describe = ({ title, year, note: text }) => `*${title}*${year ? `, ${year}` : ''}${/[!?.]$/.test(title) && !year ? '' : '.'} ${text}`;

let shrug = 0;

/** @returns {{ text: string, show?: string, sure: boolean }} */
export function answerLocally(question, context) {
  const here = works.find((w) => w.id === context);
  const answer = (text, show) => ({ text, show: show === context ? undefined : show, sure: true });
  const chat = (early) => smallTalk.find((t) => Boolean(t.early) === early && t.when.test(question));

  for (const a of [...(here?.asks ?? []), ...works.flatMap((w) => w.asks), ...asks]) {
    if (words(a.q) === words(question)) return answer(a.a, a.show);
  }
  let talk = chat(true);
  if (talk) return answer(talk.say, talk.show);
  if (THIS_SITE.test(question)) return answer('Your computer is drawing it right now, with three.js: the sand, the sea, every star. I am also drawn by your computer. Try not to think about it.');

  if (CONTACT.test(question)) return answer(contact);

  const hit = find(question, context);
  if (hit?.kind === 'work') return answer(note(hit.item, question)?.text ?? hit.item.about, hit.item.id);
  if (hit) return answer(describe(hit.item));

  talk = chat(false);
  if (talk) return answer(talk.say, talk.show);
  for (const [test, topic] of TOPICS) if (test.test(question)) { const t = topic(); return answer(t.text, t.show); }

  // Nothing named. The block on screen first, then whichever work shares at least two words with the question.
  const nearby = here && note(here, question);
  if (nearby) return answer(nearby.text);
  if (here && /\b(it|this|that|its|one)\b/i.test(question)) return { text: here.about, sure: false };
  const far = works.map((w) => ({ id: w.id, ...note(w, question) })).sort((a, b) => (b.shared ?? 0) - (a.shared ?? 0) || (b.score ?? 0) - (a.score ?? 0))[0];
  if ((far.shared ?? 0) >= 2) return answer(far.text, far.id);
  return { text: shrugs[shrug++ % shrugs.length], sure: false };
}

// --------------------------------------------------------------------- with the server

export function createBrain({ url }) {
  let live = Boolean(url) && recall('woulder') !== 'offline', misses = 0;
  const history = []; // { role, content }

  const remember = (question, text) => {
    history.push({ role: 'user', content: question }, { role: 'assistant', content: text });
    history.splice(0, history.length - TURNS * 2);
  };

  async function askServer(question, context, { onText, signal }) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [...history, { role: 'user', content: question }], context }),
      signal,
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw Object.assign(new Error(problem.error ?? 'offline'), { status: response.status, say: problem.message });
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '', text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const events = buffer.split('\n\n');
      buffer = events.pop();
      for (const event of events) {
        const data = event.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data) continue;
        const message = JSON.parse(data);
        if (message.error && !text) throw new Error(message.error);
        if (message.delta) { text += message.delta; onText(clean(text)); }
      }
    }
    if (!text.trim()) throw new Error('empty');
    return { text: clean(text), show: text.match(/\[\[show:(\w+)\]\]/)?.[1] };
  }

  // Tags never reach the screen, not even half-received ones.
  const clean = (text) => text.replace(/\[\[show:\w*\]\]/g, '').replace(/\[{1,2}[^\]]*$/, '').trimEnd();

  return {
    get live() { return live; },
    /**
     * @param {string} question
     * @param {string|null} context  id of the work on screen
     * @param {{ onText(text: string): void, signal: AbortSignal }} o  called with the whole text so far
     */
    async ask(question, context, o) {
      const local = answerLocally(question, context);
      if (live) {
        try {
          const answer = await askServer(question, context, o);
          misses = 0;
          remember(question, answer.text);
          return { ...answer, show: works.some((w) => w.id === answer.show) ? answer.show : undefined };
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          if (e.status === 429 && !local.sure && e.say) return { text: e.say };
          // Not there, not for us or switched off: no use asking again. Everything else gets a second chance.
          const gone = [403, 404, 503].includes(e.status), refused = [400, 413, 429].includes(e.status);
          if (gone || (!refused && ++misses > 1)) { live = false; jot('woulder', 'offline'); }
        }
      }
      remember(question, local.text);
      return local;
    },
  };
}
