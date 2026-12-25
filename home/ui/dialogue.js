// The dialogue box. One box, two moods:
//   story  a storybook speech box: Woulder's line for this part of the beach
//   chat   the same box as a terminal: opens when you type, closes when you scroll on
// The typeface has axes for exactly this, so the change is a morph, not a swap.

import { asks, works } from '../content.js';
import { createBrain, MAX_QUESTION } from './brain.js';

const el = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className }, props);

/** "a *name* here" → [{ text, name }] */
const segments = (line) => line.split('*').map((text, i) => ({ text, name: i % 2 === 1 })).filter((s) => s.text);

/**
 * Types a line into an element, a letter at a time. The untyped rest is already laid out
 * but invisible, so words never jump to the next row.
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
  return {
    get busy() { return !!run && (run.shown < run.length || run.open); },
    /** `open` lines may still grow (streamed answers). */
    start(target, line, { open = false, speed = 42 } = {}) {
      run?.done();
      return new Promise((done) => {
        run = { target, shown: 0, wait: 0, speed, open, done };
        build(line);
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
    stop() { run?.done(); run = null; },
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
        run.done();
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
  const box = el('aside', 'talk hidden');
  box.setAttribute('aria-label', 'Talk to Woulder');
  const name = el('p', 'talk-name', { textContent: 'Woulder' });
  const log = el('div', 'talk-log');
  const says = el('p', 'talk-line');
  says.setAttribute('aria-hidden', 'true');
  const spoken = el('p', 'sr-only');
  spoken.setAttribute('aria-live', 'polite');
  const next = el('button', 'talk-next', { type: 'button', innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8.5 12 16l7-7.5" /></svg>' });
  next.setAttribute('aria-label', 'Continue');
  const chips = el('div', 'talk-chips');
  const form = el('form', 'talk-form');
  form.innerHTML = `<label class="sr-only" for="ask">Ask Woulder a question</label><span class="prompt" aria-hidden="true">&gt;</span>
    <input id="ask" name="ask" type="text" maxlength="${MAX_QUESTION}" autocomplete="off" autocapitalize="sentences" enterkeyhint="send" placeholder="Ask Woulder anything">
    <button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" /></svg></button>`;
  const input = form.querySelector('input');
  const note = el('p', 'talk-note', { textContent: 'Answers are written by an AI and can be wrong.' });
  const close = el('button', 'talk-close', { type: 'button', textContent: 'esc' });
  close.setAttribute('aria-label', 'Close the chat');
  box.append(name, close, log, says, next, chips, form, note, spoken);
  document.body.append(box);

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
    spoken.textContent = text.replace(/\*/g, '');
    typer.start(says, text).then(() => { box.classList.add('done'); since = 0; });
  }

  // ---- chat mood
  function openChat() {
    if (mood === 'chat') return;
    mood = 'chat';
    box.classList.add('chat');
    box.classList.toggle('live', brain.live);
    typer.finish();
    offer();
    onChat(true);
  }
  function closeChat({ blur = true } = {}) {
    if (mood === 'story') return;
    mood = 'story';
    waiting?.abort();
    waiting = null;
    typer.stop();
    box.classList.remove('chat', 'thinking');
    if (blur) input.blur();
    log.replaceChildren();
    onChat(false);
    speak(line);
    typer.finish();
  }

  /** Suggested questions, as a numbered menu. */
  function offer() {
    const here = works.find((w) => w.id === context);
    const asked = new Set([...log.querySelectorAll('.q')].map((q) => q.textContent));
    const list = [...(here?.asks ?? []), ...asks].map((a) => a.q).filter((q) => !asked.has(q)).slice(0, 3);
    chips.replaceChildren(...list.map((q) => {
      const b = el('button', 'chip', { type: 'button', textContent: q });
      b.addEventListener('click', () => ask(q));
      return b;
    }));
  }

  async function ask(question) {
    question = question.trim().slice(0, MAX_QUESTION);
    if (!question || waiting) return;
    openChat();
    input.value = '';
    chips.replaceChildren();
    const q = el('p', 'q', { textContent: question });
    const a = el('p', 'a');
    a.setAttribute('aria-hidden', 'true');
    log.append(q, a);
    while (log.children.length > 8) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    box.classList.add('thinking');
    const me = (waiting = new AbortController());
    let started = false;
    const begin = (text, open) => {
      if (!started) { started = true; box.classList.remove('thinking'); typer.start(a, text, { open, speed: 70 }).then(() => (log.scrollTop = log.scrollHeight)); }
      else typer.grow(text, open);
    };
    try {
      const patience = brain.live ? 0 : 420; // the notes answer at once; a moment's thought reads better
      const [answer] = await Promise.all([
        brain.ask(question, context, { signal: me.signal, onText: (text) => begin(text, true) }),
        new Promise((r) => setTimeout(r, patience)),
      ]);
      if (me.signal.aborted) return;
      begin(answer.text, false);
      spoken.textContent = answer.text.replace(/\*/g, '');
      const work = works.find((w) => w.id === answer.show);
      if (work && work.id !== context) {
        const go = el('button', 'show', { type: 'button', textContent: `Show me ${work.title}` });
        go.addEventListener('click', () => { closeChat(); onShow(work.id); });
        log.append(go);
      }
    } catch (e) {
      if (e.name !== 'AbortError') begin('The wind took that one. Ask me again?', false);
    } finally {
      if (waiting === me) { waiting = null; box.classList.remove('thinking'); if (mood === 'chat') offer(); box.classList.toggle('live', brain.live); }
      log.scrollTop = log.scrollHeight;
    }
  }

  // ---- events
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  input.addEventListener('focus', openChat);
  next.addEventListener('click', () => (typer.busy ? typer.finish() : onNext()));
  close.addEventListener('click', () => closeChat());
  says.addEventListener('click', () => typer.finish());
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeChat(); });

  // Sit on top of the on-screen keyboard.
  const view = window.visualViewport;
  const lift = () => box.style.setProperty('--keyboard', `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`);
  view?.addEventListener('resize', lift);
  view?.addEventListener('scroll', lift);

  return {
    element: box,
    get chatting() { return mood === 'chat'; },
    get thinking() { return box.classList.contains('thinking'); },
    /** 0..1, how open the mouth is right now */
    get mouth() { return mouth; },
    openChat, closeChat, ask,
    show(on) { box.classList.toggle('hidden', !on); box.inert = !on; },
    /** Set what Woulder says here. Same key twice does nothing. */
    say(key, text, { id = null, more = true } = {}) {
      context = id;
      box.classList.toggle('last', !more);
      if (key === lineKey) return;
      lineKey = key;
      line = text;
      if (mood === 'story') speak(text); else offer();
    },
    update(dt) {
      typer.update(dt);
      mouth = Math.max(0, mouth - dt * 9);
      // Said and read: in the credits on a phone the box then makes room for the text.
      since += dt;
      if (since > 3 + line.length / 22 && box.classList.contains('done')) box.classList.add('quiet');
    },
  };
}
