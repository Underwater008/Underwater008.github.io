// The field and the bubble. Words come from shared/talk.js; what they do to the picture is main.js's business.

import { ask } from '../../shared/talk.js';

export function createChat({ onType, onSend, onWord, calm }) {
  const form = document.querySelector('#ask'), field = document.querySelector('#question');
  const bubble = document.querySelector('#bubble'), words = bubble.querySelector('p'), said = document.querySelector('#said');
  let current = null;

  function close() {
    current?.abort();
    current = null;
    bubble.classList.remove('open');
  }
  /** The bubble grows with its words instead of jumping from line to line. */
  function fit() { bubble.style.height = `${words.offsetHeight}px`; }

  /** Beside the field the last answer can stay while the next question is written; above it, it would be in the way. */
  const inTheWay = () => getComputedStyle(bubble).position !== 'absolute';

  field.addEventListener('input', () => { if (field.value && inTheWay()) close(); onType(field.value); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const question = field.value.trim();
    if (!question) { field.focus({ preventScroll: true }); return; }
    close();
    const mine = current = new AbortController();
    field.value = '';
    onSend();
    words.replaceChildren();
    said.textContent = '';
    let whole = '', count = 0;
    for await (const word of ask(question, { signal: mine.signal, pause: calm ? 300 : 950 })) {
      if (mine.signal.aborted) return;
      const span = document.createElement('span');
      span.textContent = word;
      words.append(span);
      whole += word;
      if (!count) { bubble.style.transition = 'none'; fit(); void bubble.offsetHeight; bubble.style.transition = ''; bubble.classList.add('open'); }
      fit();
      onWord(count++, word);
    }
    if (!mine.signal.aborted) said.textContent = whole;
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { field.value = ''; close(); onType(''); return; }
    // a real keyboard writes into the field from anywhere
    if (e.target === field || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.key.length !== 1 || e.key === ' ') return;
    if (e.target instanceof HTMLButtonElement || e.defaultPrevented) return;
    field.focus({ preventScroll: true });
  });
  addEventListener('resize', fit);
  return { close };
}
