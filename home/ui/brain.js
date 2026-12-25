// What Woulder says when you ask something. Tries the live chat (a small server function
// that holds the OpenAI key); falls back to what is written in content.js.

import { archive, asks, chinese, listening, person, shrugs, smallTalk, still, works } from '../content.js';
import { telling } from './distress.js';
import { note as jot, recall } from './memo.js';
import { simplify } from './simplify.js';

const TURNS = 6; // how much of the conversation is sent along
const PATIENCE = 12; // seconds without a word from the server before we stop waiting for it
export const MAX_QUESTION = 400;

// ------------------------------------------------------------------ without the server

const THIS_SITE = /\b(this|the|your) (web ?)?(site|page|scene|beach|world)\b.*\b(made|built|work|code|run)|\b(how|what).*\b(made|build|built|make) (this|the) (web ?)?(site|page|scene|beach|world)\b|\bwebgl\b/i;

const contact = `Write to ${person.email}. Say the rock sent you.`;
const CONTACT = new RegExp([
  /\b(contact|e-?mail|hir(e|ing)|freelance|resume|cv|linkedin|instagram|twitter|weibo|socials?|press kit|buy|for sale|available|gallery|museum|curator)\b/,
  /\b(commission (xiao|you|a|an|one)|(work|talk|speak) (to|with) (xiao|you|the artist))\b/, /\bhow much (is|are|does|do|for)\b/, /\brates\b|\b(day|xiao'?s) rate\b/,
  /\b(can|could|may|like to|want to)\b.*\b(exhibit|borrow|loan|display)\b/, /\b(can|could|would) (xiao|zhixuan) (make|build|design|help|create)\b/,
].map((r) => r.source).join('|'), 'i');
const TOPICS = [
  [/\b(who is|who's|about) (xiao|zhixuan|the (artist|author|maker))|\b(xiao|zhixuan)\b.*\b(who|do|does)\b|\b(who|what) (does|do|is)\b.*\b(xiao|zhixuan)\b(?!'s (?!((real|full) )?(name|job|role|work|profession|background|trade)\b))|\bwhose (web ?)?(site|page|work)\b|\b(biography|bio)\b/i, () => ({ text: asks[0].a })],
  [/\b(reach|commissions?|collaborat\w*|job (offer|for)|price|cost|sell)\b/i, () => ({ text: contact })],
  [/\b(best|favou?rite) (works?|pieces?|projects?|blocks?|games?|ones?|things?|parts?)\b|\bwhat('?s| is) (the |your )?best\b|\bfavou?rites?\W*$|\b(see|look at|open|try|start|go|visit) first\b|\bshould i (see|look|open|try|start|visit)\b|\bwhere (do|should|can) i (start|begin)\b|\b(recommend\w*|impress\w*|highlights?|(show)?reel)\b/i, () => ({ text: asks[1].a, show: asks[1].show })],
  [/\bgames?\b/i, () => ({ text: `*Stellarune* is the big one. There are ${archive[0].items.length} more games in the credits, from one where you are a computer bug to one with a Roomba that can only turn right.`, show: 'stellarune' })],
  [/\b(list|portfolio|projects|works)\b|\bwhat( else)? (did|has|have)\b.*\b(make|made|do|done|buil[dt]|creat\w+)\b|\b(what|anything|something) else\b|\b(show|see|look at|tell|what|which|open|is (this|that))\b.*\b(all|everything)\b|^\W*(all|everything)\b/i, () => ({ text: `There are seven in the boat: ${works.map((w) => `*${w.title}*`).join(', ')}. The longer list is at the end, in the morning.` })],
];
const TO_WOULDER = /\b(do|does|can|could|did|are|r|have|will|would) (you|u)\b/i;
const passed = 'I\'m a rock. That sort of thing passes me by. Ask me about something in the boat?';

/** " a sentence as plain words ", with a gap between Chinese and Latin letters, where nobody types one. */
const words = (s) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}:]+/gu, ' ').replace(/(\p{Script=Han})(?=[a-z\d])|([a-z\d])(?=\p{Script=Han})/gu, '$1$2 ').trim()} `;
/** Are there more Chinese characters in it than Latin words? */
export const isChinese = (s) => !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s) && (s.match(/\p{Script=Han}/gu)?.length ?? 0) > (s.match(/[a-z]{2,}/gi)?.length ?? 0);

/**
 * The work or credit a question is about: the longest name in it wins. But if the work on screen
 * has one, too (a boat, a chip, resin), then that is the one that is meant.
 */
function find(question, here) {
  const q = words(question), nearby = here ? words(`${here.about} ${here.facts}`) : '';
  let best = null;
  const consider = (item, kind) => {
    if (words(item.title) === q) best = { item, kind, length: Infinity };
    for (const name of [item.title, ...(item.aliases ?? []), ...(item.topics ?? [])]) {
      const a = words(name);
      if (!a.trim() || !(q.includes(a) || (/[^\x00-\x7f]/.test(name) && question.includes(name)))) continue;
      const own = item === here || (name !== item.title && name !== item.id && (nearby.includes(a) || here?.zh.includes(name)));
      const length = a.length + (own ? 20 : 0);
      if (length > (best?.length ?? 0)) best = own ? { item: here, kind: 'work', length } : { item, kind, length };
    }
  };
  works.forEach((w) => consider(w, 'work'));
  archive.forEach((g) => g.items.forEach((item) => consider(item, 'archive')));
  return best;
}

const sentences = (text) => (text.match(/.+?[.!?]["”’)]*(?=\s|$)/g) ?? [text]).map((x) => x.trim());
const COMMON = new Set('a about all am an and any are as at be but by call called calling can could did do does for from get give go had has have he her his how i if in into is it its just know made make many me more much my of on one or out over please really say she show so some tell than that the their them then there these they thing this to too up us use used very want was we were what when where which who why will with work works would xiao you your zhixuan'.split(' '));
const stem = (w) => w.replace(/(ing|ed|es|s|ly)$/, '');
const terms = (s) => words(s).trim().split(' ').filter((w) => w.length > 1 && !COMMON.has(w)).map(stem);

const WAY = /\b(how (many|much|long)|who|what|when|where|why|how|is|does|can|are)\b/;
const way = (question) => words(question).match(WAY)?.[0];
const HINTS = { people: ['team'], many: ['eighteen', '5000', '15'], long: ['week', 'minute'], where: ['shown', 'factory'] };
const MAKING = /\b(who|when|(what|which) year|how old|role|job|part|team|materials?|medium|credited|made (of|from|with|out of)|did (xiao|zhixuan) do)\b/i;
const ZH_MAKING = /谁(做|画|写|设计|开发|创作)|几个人|多少人|团队|一个人|什么时候|哪一?年|材料|负责/;
const MAKING_TERMS = new Set(terms('year old role job part team material medium credited built build design designer create draw drew paint wrote behind person people help'));
const UNSAID = /\b(how (big|large|small|heavy|tall|wide)|dimensions?|sizes?|editions?|worth)\b(?!.*\b(team|studio|crew)\b)/i;

/**
 * The note about a work that best fits the question, or null if it asks nothing in particular.
 * `sure`: the question is about this work, so words like "who" and "how long" have a meaning here.
 */
function note(work, question, sure = true) {
  const general = new Set(terms([work.title, ...work.aliases].join(' ')));
  const asked = new Set(terms(question).filter((t) => !general.has(t)));
  const notes = [
    ...work.asks.map((a) => ({ text: a.a, has: new Set(terms(`${a.q} ${a.a} ${a.also ?? ''}`)), q: new Set(terms(a.q)), way: way(a.q), also: new Set(terms(a.also ?? '')) })),
    ...sentences(work.facts).map((text) => ({ text, has: new Set(terms(text.replace(/,/g, ''))) })),
  ];
  const known = (t) => notes.some((n) => n.has.has(t));
  if (sure) {
    if (MAKING.test(question) && ![...asked].some((t) => !MAKING_TERMS.has(t) && known(t))) return { text: work.made, score: 2 };
    if (/\bhow long\b/i.test(question)) asked.delete('long');
    const same = !asked.size && ['why', 'how', 'can'].includes(way(question)) && notes.find((n) => n.way === way(question));
    if (same) return { text: same.text, score: 1 };
    if ([...asked].every(known)) for (const w of words(question).trim().split(' ')) (HINTS[w] ?? []).forEach((h) => asked.add(h));
  }
  let best = null;
  for (const n of notes) {
    let score = 0, shared = 0;
    for (const t of asked) {
      if (!n.has.has(t)) continue;
      shared++;
      const passing = n.q && !n.q.has(t) && !n.also.has(t); // only in the answer, by the way
      score += (passing ? 0.9 : 1) / notes.filter((o) => o.has.has(t)).length; // a word that is everywhere says little
      if (n.also?.has(t) || (n.q?.has(t) && n.way === way(question))) score += 1; // nearly one of the suggested questions
    }
    if (score > (best?.score ?? 0)) best = { text: n.text, score, shared };
  }
  return best;
}

/** What Woulder says about something in the credits. */
export const describe = ({ title, year, note: text, say }) => `*${title}*${year ? `, ${year}` : ''}${/[!?.]$/.test(title) && !year ? '' : '.'} ${text} ${say}`;
/** The same after a click on its name there, with the description in plain sight. */
export const comment = ({ title, say }) => `*${title}*${/[!?.]$/.test(title) ? '' : '.'} ${say}`;

let shrug = 0;

/** @returns {{ text: string, show?: string, sure: boolean, urgent?: boolean }} */
export function answerLocally(question, context) {
  question = simplify(question.replace(/[\u2018\u2019\u02bc`\u00b4]/g, '\'')); // phones type don’t, not don't
  const here = works.find((w) => w.id === context);
  if (!here || !MAKING.test(question)) question = question.replace(/\b(the|this) (artist|author|maker|creator|designer)\b(?! of)/gi, 'Xiao');
  const answer = (text, show) => ({ text, show: show === context ? undefined : show, sure: true });
  const unsure = (text) => ({ text, sure: false });
  const listen = (says) => ({ text: says[telling(question)], sure: true, small: true }); // sure, so that no "come back tomorrow" takes its place
  const say = (talk) => ({ ...answer(talk.say, talk.show), urgent: talk.urgent, small: true });
  const chat = (early) => smallTalk.find((t) => Boolean(t.early) === early && t.when.test(question));

  // The suggested questions. "How long did it take?" is about the work on screen, and no other.
  const offered = [here, ...works].flatMap((w) => (w?.asks ?? []).filter((a) => w === here || !/\b(it|this|one)\b/i.test(a.q)).map((a) => ({ ...a, show: w.id })));
  for (const a of [...offered, ...asks]) if (words(a.q) === words(question)) return answer(a.a, a.show);

  if (isChinese(question)) {
    const talk = chinese.talk.find((t) => t.when.test(question) && !(here && t.elsewhere)), hit = !talk && find(question, here);
    if (talk) return say(talk);
    if (hit) return hit.kind === 'work' ? answer(hit.item.zh, hit.item.id) : answer(describe(hit.item));
    if (here && ZH_MAKING.test(question)) return answer(here.zhMade);
    if (here && /[这它那]/.test(question)) return answer(here.zh);
    return telling(question) ? listen(chinese.listening) : unsure(here || /xiao|肖|萧|作者|作品/i.test(question) ? chinese.shrug : chinese.pass);
  }

  if (here && /^\W*((tell|show) me )?more\W*$/i.test(question)) return answer(here.about);
  let talk = chat(true);
  if (talk) return say(talk);
  if (THIS_SITE.test(question)) return answer('Your computer is drawing it right now, with three.js: the sand, the sea, every star. I am also drawn by your computer. Try not to think about it.');
  if (CONTACT.test(question)) return answer(contact);

  const hit = find(question, here);
  if (UNSAID.test(question) && (here || hit?.kind === 'work')) return unsure(shrugs[1]);
  if (hit?.kind === 'work') return answer(note(hit.item, question)?.text ?? hit.item.about, hit.item.id);
  if (hit) return answer(describe(hit.item));

  // "What is this?" and "Who made it?" mean the block on screen, unless they mean the page or Woulder.
  if (here && !/\b(web ?site|site|page|place|beach|you|u)\b/i.test(question)) {
    if (/\bwhat('?s| is| are) (this|that|it|these)\b|\bis (this|that|it) an?\b/i.test(question)) return answer(here.about);
    if (MAKING.test(question) && /\b(this|that|it|these|role|job|part|team|help(ed)?|materials?|medium)\b/i.test(question)) return answer(note(here, question)?.text ?? here.about);
  }
  // Nothing named: first what is on screen, then small talk, then whichever work shares at least two words with the question.
  const nearby = here && note(here, question);
  if (nearby) return answer(nearby.text);
  talk = chat(false);
  if (talk) return say(talk);
  for (const [test, topic] of TOPICS) if (test.test(question)) { const t = topic(); return answer(t.text, t.show); }
  if (here && /\b(it|this|that|its|one)\b/i.test(question)) return unsure(here.about);
  const far = works.map((w) => ({ id: w.id, ...note(w, question, false) })).sort((a, b) => (b.shared ?? 0) - (a.shared ?? 0) || (b.score ?? 0) - (a.score ?? 0))[0];
  if ((far.shared ?? 0) >= 2) return answer(far.text, far.id);
  if (telling(question)) return listen(listening);
  return unsure(TO_WOULDER.test(question) ? passed : /\b(xiao|zhixuan)\b/i.test(question) ? shrugs[1] : shrugs[shrug++ % shrugs.length]);
}

// --------------------------------------------------------------------- with the server

export function createBrain({ url, patience = PATIENCE }) {
  let live = Boolean(url) && recall('woulder') !== 'offline', misses = 0;
  const history = []; // { role, content }
  let heavy = false; // somebody was in distress a moment ago

  const remember = (question, text) => {
    history.push({ role: 'user', content: question }, { role: 'assistant', content: text });
    history.splice(0, history.length - TURNS * 2);
  };

  async function askServer(question, context, { onText, signal }) {
    const line = new AbortController(), hangUp = () => line.abort();
    signal?.addEventListener('abort', hangUp);
    let silence;
    const listen = () => { clearTimeout(silence); silence = setTimeout(hangUp, patience * 1000); };
    let text = '', whole = false;
    try {
      listen();
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [...history, { role: 'user', content: question }], context }),
        signal: line.signal,
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}));
        throw Object.assign(new Error(problem.error ?? 'offline'), { status: response.status, say: problem.message });
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        listen();
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const events = buffer.split('\n\n');
        buffer = events.pop();
        for (const event of events) {
          const data = event.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
          if (!data) continue;
          const message = JSON.parse(data);
          if (message.error) throw new Error(message.error);
          if (message.delta) { text += message.delta; onText(clean(text)); }
          whole ||= Boolean(message.done);
        }
      }
      if (!text.trim() || (!whole && !/[.!?…。！？]["”’)）」]*$/.test(clean(text)))) throw new Error('cut off'); // a text that ends with a full stop will do
    } catch (e) {
      if (signal?.aborted) throw e;
      throw Object.assign(new Error(e.message, { cause: e }), { status: e.status, say: e.say, half: clean(text) });
    } finally {
      clearTimeout(silence);
      signal?.removeEventListener('abort', hangUp);
    }
    return { text: clean(text), show: text.match(TAG)?.[1].toLowerCase() };
  }

  // Tags never reach the screen, not even half-received ones.
  const TAG = /\[\[\s*show:\s*([\w-]*)\s*\]\]/i;
  const clean = (text) => text.replace(new RegExp(TAG, 'gi'), '').replace(/\[{1,2}[^\]]*$/, '').trimEnd();

  return {
    get live() { return live; },
    /**
     * @param {string} question
     * @param {string|null} context  id of the work on screen
     * @param {{ onText(text: string): void, signal: AbortSignal }} o  called with the whole text so far
     */
    async ask(question, context, o) {
      const local = answerLocally(question, context);
      if (local.urgent) {
        heavy = true;
        history.push({ role: 'assistant', content: local.text }); // the model learns what was answered, not what was said
      } else if (heavy && (local.small || !local.sure)) Object.assign(local, { text: isChinese(question) ? chinese.still : still, show: undefined, sure: true });
      else heavy = false;
      if (live && !local.urgent) {
        try {
          const answer = await askServer(question, context, o);
          misses = 0;
          answer.text ||= (local.sure && local.text) || works.find((w) => w.id === answer.show)?.about || local.text; // only a tag came
          remember(question, answer.text);
          return { ...answer, show: works.some((w) => w.id === answer.show) ? answer.show : undefined };
        } catch (e) {
          if (o.signal?.aborted) throw e; // the visitor has left
          if (e.status === 429 && !local.sure && e.say) return { text: e.say };
          // Not there, not for us or switched off: no use asking again. Everything else gets a second chance.
          const gone = [403, 404, 503].includes(e.status), refused = [400, 413, 429].includes(e.status);
          if (gone || (!refused && ++misses > 1)) { live = false; jot('woulder', 'offline'); }
          if (e.half) { // it broke off: what was read already stays, and the notes, if they know, go on from there
            const torn = isChinese(e.half) ? `${e.half}……后面的话被风吹走了。` : `${e.half} ... The wind took the rest. `;
            local.text = (torn + (local.sure ? local.text : '')).trim();
          }
        }
      }
      if (!local.urgent) remember(question, local.text);
      return local;
    },
  };
}
