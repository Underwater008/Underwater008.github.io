// The dialogue box. One box, two moods:
//   story  a storybook speech box: Woulder's line for this part of the beach
//   chat   the same box as a terminal: opens when you type, closes when you scroll on
// The typeface has axes for exactly this, so the change is a morph, not a swap.

import { archive, asks, person, works } from '../content.js';
import { createBrain, isChinese, MAX_QUESTION } from './brain.js';

const el = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className }, props);

/** For the voice of a screen reader, and for the shapes of the characters. */
const tongue = (text) => (isChinese(text) ? 'zh' : 'en');

/** "a *name* here" → [{ text, name }] */
const segments = (line) => line.split('*').map((text, i) => ({ text, name: i % 2 === 1 })).filter((s) => s.text);
/** Keeps a short last word from standing alone in a row. (With text-wrap: pretty the rows would change while typing.) */
const together = (line) => line.replace(/ (\S{1,9})$/, '\u00a0$1');

// Addresses Woulder may mention, and where they lead. Anything else stays plain text.
const HOST = 'underwater008.github.io';
const ADDRESSES = [
  [person.email, `mailto:${person.email}`],
  ['findahelpline.com', 'https://findahelpline.com/'],
  [person.github.replace('https://', ''), person.github],
  ...[...works.flatMap((w) => w.links), ...archive.flatMap((g) => g.items).filter((i) => i.href)].map(({ href }) => (href[0] === '/' ? [HOST + href, href] : [href.replace('https://', ''), href])),
].sort((a, b) => b[0].length - a[0].length);

/** Makes the addresses in a finished line clickable. */
function linkUp(element) {
  for (const span of element.children) {
    const text = span.textContent, parts = [];
    const plain = text.replace(/[A-Z]/g, (c) => c.toLowerCase()); // toLowerCase() makes a Turkish İ longer, and moves every link after it
    let from = 0;
    while (from < text.length) {
      const next = ADDRESSES.map(([name, href]) => ({ name, href, at: plain.indexOf(name.toLowerCase(), from) }))
        .filter((n) => n.at >= 0).sort((a, b) => a.at - b.at || b.name.length - a.name.length)[0];
      if (!next) break;
      const link = el('a', '', { href: next.href, textContent: text.slice(next.at, next.at + next.name.length) });
      if (/^https/.test(next.href)) Object.assign(link, { target: '_blank', rel: 'noopener' });
      parts.push(text.slice(from, next.at), link);
      from = next.at + next.name.length;
    }
    if (parts.length) span.replaceChildren(...parts, text.slice(from));
  }
}

/**
 * Types a line into an element, a letter at a time. The untyped rest is already laid out
 * but invisible, so words never jump to the next row. `start` resolves to true once the
 * line is complete, or to false if another one came first.
 * A browser that translates the page would take out the nodes being typed into, so it is
 * given the line only when it is complete, as plain text.
 */
function createTyper({ onLetter, instant }) {
  let run = null;
  const paint = () => {
    let left = run.shown;
    for (const s of run.spans) {
      const n = Math.max(0, Math.min(s.text.length, left));
      left -= s.text.length;
      s.on.data = s.text.slice(0, n);
      s.off.data = s.text.slice(n);
    }
  };
  const build = (line) => {
    run.spans = segments(line).map(({ text, name }) => {
      const span = el('span', name ? 'name' : ''), rest = el('i', 'rest');
      const on = new Text(''), off = new Text(text);
      rest.append(off);
      span.append(on, rest);
      return { text, on, off, span };
    });
    run.line = line;
    run.length = run.spans.reduce((n, s) => n + s.text.length, 0);
    run.target.replaceChildren(...run.spans.map((s) => s.span));
  };
  const plain = () => {
    if (!run || run.plain) return;
    run.plain = run.target.translate = true;
    for (const s of run.spans) s.span.textContent = s.text;
  };
  return {
    get busy() { return !!run && (run.shown < run.length || run.open); },
    /** What is still to come. It begins where the next letter will be. */
    get rest() { return run?.spans.find((s) => s.off.data)?.off.parentNode; },
    /** `open` lines may still grow (streamed answers). */
    start(target, line, { open = false, speed = 42 } = {}) {
      this.stop();
      return new Promise((done) => {
        run = { target, shown: 0, wait: 0, speed, open, done };
        target.translate = false;
        build(open ? line : together(line));
        if (instant && !open) run.shown = run.length;
        paint();
      });
    },
    grow(line, open) {
      if (!run) return;
      build(line);
      run.open = open;
      paint();
    },
    finish() {
      if (!run) return;
      run.shown = run.length;
      paint();
    },
    stop() { this.finish(); plain(); run?.done(false); run = null; },
    update(dt) {
      if (!run) return;
      if (run.shown < run.length) {
        run.wait -= dt;
        while (run.wait <= 0 && run.shown < run.length) {
          run.shown++;
          const letter = letterAt(run, run.shown - 1);
          onLetter(letter);
          run.wait += 1 / run.speed + (/[.!?]/.test(letter) ? 0.2 : /[,;:]/.test(letter) ? 0.09 : 0);
          if (instant) run.shown = run.length;
        }
        paint();
      } else if (!run.open && !run.settled) {
        run.settled = true;
        plain();
        run.done(true);
      }
    },
  };
}
const letterAt = (run, i) => {
  for (const s of run.spans) { if (i < s.text.length) return s.text[i]; i -= s.text.length; }
  return '';
};

/**
 * @param {object} o
 * @param {string} o.url            live chat endpoint, or ''
 * @param {() => void} o.onNext     the ▼ button
 * @param {(id: string) => void} o.onShow   "show me that block"
 * @param {(open: boolean) => void} o.onChat  chat opened or closed
 * @param {(letter: string) => void} o.onLetter  for the voice
 */
export function createDialogue({ url, reduced, onNext, onShow, onChat, onLetter }) {
  const brain = createBrain({ url });
  let context = null; // work on screen
  let line = ''; // what Woulder says here
  let lineKey = '';
  let mood = 'story';
  let waiting = null; // AbortController of the running question
  let mouth = 0;
  let since = 0; // seconds since the line was finished

  // ---- elements
  const box = el('aside', 'talk hidden', { tabIndex: -1, inert: true });
  box.setAttribute('aria-label', 'Talk to Woulder');
  const name = el('p', 'talk-name', { textContent: 'Woulder' });
  const log = el('div', 'talk-log', { tabIndex: 0, role: 'group', ariaLabel: 'Conversation' });
  const says = el('p', 'talk-line');
  says.setAttribute('aria-hidden', 'true');
  const next = el('button', 'talk-next', { type: 'button', innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8.5 12 16l7-7.5" /></svg>' });
  next.setAttribute('aria-label', 'Continue');
  const chips = el('div', 'talk-chips');
  const form = el('form', 'talk-form');
  form.innerHTML = `<label class="sr-only" for="ask">Ask Woulder anything</label><span class="prompt" aria-hidden="true">&gt;</span>
    <input id="ask" name="ask" type="text" maxlength="${MAX_QUESTION}" autocomplete="off" autocapitalize="sentences" enterkeyhint="send" placeholder="Ask Woulder anything">
    <button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" /></svg></button>`;
  const input = form.querySelector('input');
  const note = el('p', 'talk-note', { id: 'ask-note', textContent: 'Answers come from an AI and can be wrong. Your questions are sent to OpenAI.' });
  const close = el('button', 'talk-close', { type: 'button', textContent: 'esc' });
  close.setAttribute('aria-label', 'Esc, close the chat');
  box.append(name, close, log, says, next, chips, form, note);

  // For screen readers: a line is read out once the page has come to rest, because a trip across
  // the beach passes ten of them. Outside the box, which is closed to them while it is hidden.
  const spoken = el('p', 'sr-only spoken');
  spoken.setAttribute('aria-live', 'polite');
  let unread = null, rested = 0;
  const announce = (text) => { unread = text.replace(/\*/g, ''); rested = 0; };
  let told = ''; // the part of the beach whose line was read out. After a remark it comes back to the box, not to the voice
  let later = ''; // a line that came while the chat was open
  document.querySelector('#story').before(box, spoken); // the keyboard comes here first, then to the links of the works

  const typer = createTyper({
    instant: reduced,
    onLetter(letter) {
      if (/\p{L}|\p{N}/u.test(letter)) mouth = /[aeiouyáéíóú]/i.test(letter) ? 1 : 0.65;
      onLetter(letter);
    },
  });

  // ---- story mood
  function speak(text) {
    box.classList.remove('done', 'quiet');
    following = true;
    typer.start(says, text).then((whole) => { if (whole) { box.classList.add('done'); since = 0; } });
  }

  // ---- chat mood
  /** Says who answers. */
  function sign() {
    box.classList.toggle('live', brain.live);
    if (brain.live) input.setAttribute('aria-describedby', note.id);
    else input.removeAttribute('aria-describedby');
  }
  sign();
  function openChat() {
    if (mood === 'chat') return;
    mood = 'chat';
    box.classList.add('chat');
    sign();
    typer.finish();
    offer();
    onChat(true);
  }
  /** `back`: the keyboard goes back to where the story goes on. */
  function closeChat({ back = false } = {}) {
    if (mood === 'story') return;
    mood = 'story';
    waiting?.abort();
    waiting = null;
    typer.stop();
    box.classList.remove('chat', 'thinking');
    input.blur();
    log.replaceChildren();
    onChat(false);
    speak(line);
    typer.finish();
    if (later) announce(later);
    later = '';
    if (back) (next.offsetParent ? next : box).focus({ preventScroll: true }); // there is no ▼ in the credits and in the picture book
  }

  // Keeps the letter being typed in view, unless somebody is reading further up.
  let following = true;
  const follow = () => {
    if (!following) return;
    const pane = mood === 'chat' ? log : says, letter = typer.rest?.getClientRects()[0];
    pane.scrollTop = letter ? pane.scrollTop + Math.max(0, letter.bottom - pane.getBoundingClientRect().bottom) : pane.scrollHeight;
  };
  for (const pane of [log, says]) for (const hand of ['wheel', 'touchmove', 'keydown']) pane.addEventListener(hand, () => { following = false; }, { passive: true });

  /** After a tap on something in the box you can type on, except on a phone, where that would open the keyboard. */
  const hovers = matchMedia('(hover: hover)');
  const stay = () => (hovers.matches ? input : log).focus({ preventScroll: true });

  /** Suggested questions, as a numbered menu. */
  function offer() {
    const here = works.find((w) => w.id === context);
    const asked = new Set([...log.querySelectorAll('.q')].map((q) => q.textContent));
    const list = [...(here?.asks ?? []), ...asks].map((a) => a.q).filter((q) => !asked.has(q)).slice(0, 3);
    chips.replaceChildren(...list.map((q) => {
      const b = el('button', 'chip', { type: 'button', textContent: q });
      b.addEventListener('click', () => { ask(q); stay(); });
      return b;
    }));
  }

  async function ask(question) {
    question = question.trim().slice(0, MAX_QUESTION);
    if (!question) return;
    waiting?.abort(); // this one instead
    openChat();
    input.value = '';
    chips.replaceChildren();
    const q = el('p', 'q', { textContent: question, lang: tongue(question) });
    const a = el('p', 'a');
    a.setAttribute('aria-hidden', 'true');
    log.append(q, a);
    while (log.children.length > 8) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    following = true;
    box.classList.add('thinking');
    const me = (waiting = new AbortController());
    let started = false;
    const slow = setTimeout(() => { if (!started) announce('Woulder is thinking.'); }, 1500);
    const begin = (text, open) => {
      a.lang = tongue(text);
      if (!started) { started = true; box.classList.remove('thinking'); typer.start(a, text, { open, speed: 70 }).then((whole) => { if (whole) follow(); linkUp(a); }); }
      else typer.grow(text, open);
      if (open) return;
      a.removeAttribute('aria-hidden');
      announce(text);
    };
    try {
      const patience = brain.live ? 0 : 420; // the notes answer at once; a moment's thought reads better
      const [answer] = await Promise.all([
        brain.ask(question, context, { signal: me.signal, onText: (text) => begin(text, true) }),
        new Promise((r) => setTimeout(r, patience)),
      ]);
      if (me.signal.aborted) return;
      begin(answer.text, false);
      const work = works.find((w) => w.id === answer.show);
      if (work && work.id !== context) {
        const go = el('button', 'show', { type: 'button', textContent: `Show me ${work.title}` });
        go.addEventListener('click', () => { closeChat(); onShow(work.id); });
        log.append(go);
      }
    } catch (e) {
      if (!me.signal.aborted) begin('The wind took that one. Ask me again?', false);
    } finally {
      clearTimeout(slow);
      if (me.signal.aborted && !started) a.remove();
      if (waiting === me) { waiting = null; box.classList.remove('thinking'); if (mood === 'chat') offer(); sign(); }
    }
  }

  // ---- events
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim()) return input.focus({ preventScroll: true });
    ask(input.value);
    if (box.classList.contains('tight')) stay(); // the answer needs the room of the keyboard
  });
  input.addEventListener('focus', openChat);
  // Safari scrolls the whole page to a field it puts the keyboard under. The box moves up by itself, so ask it not to.
  let finger = null;
  input.addEventListener('touchstart', (e) => { finger = e.changedTouches[0]; }, { passive: true });
  input.addEventListener('touchend', (e) => {
    const { clientX, clientY } = e.changedTouches[0];
    if (!e.cancelable || document.activeElement === input || Math.hypot(clientX - finger.clientX, clientY - finger.clientY) > 9) return;
    e.preventDefault();
    input.focus({ preventScroll: true });
  });
  next.addEventListener('click', () => (typer.busy ? typer.finish() : onNext()));
  close.addEventListener('click', () => closeChat({ back: true }));
  says.addEventListener('click', () => typer.finish());
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) closeChat({ back: true }); }); // 229: Safari, while composing
  box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) closeChat(); });

  // Sit on top of the on-screen keyboard, and fit into what it leaves. (Zooming in makes the view smaller, too.)
  const view = window.visualViewport;
  function fit() {
    const zoomed = view.scale > 1.01, room = zoomed ? window.innerHeight : view.height;
    box.style.setProperty('--room', `${Math.round(room)}px`);
    box.style.setProperty('--keyboard', `${zoomed ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`);
    box.classList.toggle('tight', room < 420);
  }
  if (view) {
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    fit();
  }

  return {
    element: box,
    get chatting() { return mood === 'chat'; },
    get thinking() { return box.classList.contains('thinking'); },
    /** 0..1, how open the mouth is right now */
    get mouth() { return mouth; },
    openChat, closeChat, ask,
    show(on) {
      box.classList.toggle('hidden', !on);
      box.inert = !on;
      if (!on && lineKey) { lineKey = told = later = ''; unread = null; spoken.textContent = ''; } // next time it is said again
    },
    /** Set what Woulder says here. Same key twice does nothing. */
    say(key, text, { id = null, more = true } = {}) {
      context = id;
      box.classList.toggle('last', !more);
      if (key === lineKey) return;
      lineKey = key;
      line = text;
      if (mood === 'story') speak(text);
      else if (!waiting) offer();
      const aside = /^(remark|credits) /.test(key);
      if (!aside && key === told) return;
      if (!aside) told = key;
      const title = works.find((w) => w.id === id)?.title ?? '';
      const aloud = text.includes(title) ? text : `${title}. ${text}`; // the name of the block is only to be seen
      if (mood === 'story') announce(aloud);
      else later = aloud;
    },
    /** `moving`: the page is on its way somewhere. */
    update(dt, moving = false) {
      typer.update(dt);
      if (typer.busy) follow();
      rested = moving ? 0 : rested + dt;
      if (unread !== null && rested > 0.7) { spoken.lang = tongue(unread); spoken.textContent = unread; unread = null; }
      mouth = Math.max(0, mouth - dt * 9);
      // Said and read: in the credits on a phone the box then makes room for the text.
      since += dt;
      if (since > 3 + line.length / 22 && box.classList.contains('done')) box.classList.add('quiet');
    },
  };
}
