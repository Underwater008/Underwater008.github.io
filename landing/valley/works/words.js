// Everything that is said: the name, the answers as subtitles, and the work beside its fire.
import { ask } from '../../shared/talk.js';

const $ = (id) => document.getElementById(id);
/** A number never begins a line without the word it belongs to. */
const whole = (text) => text.replace(/ (?=\d)/g, '\u00a0');

export function createWords({ calm, moved }) {
  const name = $('name'), answer = $('answer'), spoken = $('spoken'), field = $('question'), place = $('place'), marks = $('marks');
  const [title, when, line, acts] = place.children, [link, next] = acts.children, PROMPT = field.placeholder;
  let talk = null, silence = 0, here = null, own = false;

  /** A long answer needs the dark ground above it: the name moves up, or steps back; at last the oldest sentence goes. */
  function makeRoom() {
    const h = innerHeight, gone = name.classList.contains('gone'), beside = answer.offsetLeft > name.offsetLeft + name.offsetWidth;
    const top = gone ? h * .5 : beside ? h * .74 : name.offsetTop > h / 2 ? h * .635 : name.offsetTop - 14;
    while (answer.childElementCount > 1 && answer.offsetTop < top) answer.firstElementChild.remove();
    const talking = answer.childElementCount && !answer.classList.contains('gone') && !beside;
    const lift = talking ? Math.max(0, name.offsetTop + name.offsetHeight + 24 - answer.offsetTop) : 0, fits = lift <= Math.max(0, name.offsetTop - top);
    name.style.translate = lift && fits ? `0 ${-lift}px` : ''; name.style.opacity = fits || gone ? '' : 0;
    // on narrow windows the words of a place stand where answers stand
    if (here) place.classList.toggle('gone', !here.shown || !!(talking && answer.getBoundingClientRect().top < place.offsetTop + place.offsetHeight && answer.getBoundingClientRect().left < place.offsetLeft + place.offsetWidth));
    moved();
  }
  name.addEventListener('transitionend', () => moved());

  /** One sentence at a time, whole, like a subtitle; the ones before it make room. */
  function say(sentence) {
    const row = document.createElement('span'), before = answer.offsetHeight;
    row.textContent = whole(sentence.trim()); answer.append(row); makeRoom();
    if (before && !calm.matches) answer.animate([{ translate: `0 ${answer.offsetHeight - before}px` }, { translate: '0 0' }], { duration: 800, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  }

  const words = {
    name, answer, place, marks,
    get talking() { return !answer.classList.contains('gone') && answer.childElementCount > 0; },
    /** What stands there is a line of the page, no answer. */
    get own() { return own && words.talking; },
    get here() { return here?.id ?? null; },
    makeRoom,
    showName(on) { name.classList.toggle('gone', !on); makeRoom(); },
    hush() { talk?.abort(); talk = null; silence = 0; answer.classList.add('gone'); field.placeholder = PROMPT; makeRoom(); },
    /** One line of the page's own, said once. */
    tell(text, seconds = 7) { words.hush(); own = true; answer.replaceChildren(); answer.classList.remove('gone'); say(text); spoken.textContent = text; silence = seconds; },
    /** Only for people who listen to the page. */
    whisper(text) { spoken.textContent = text; },
    /** The question stays readable while the light is on its way. */
    heard(question) { words.hush(); field.value = ''; field.placeholder = question; },
    /** Speaks the answer; onWord with every word that comes. */
    async speak(question, onWord = () => {}) {
      talk?.abort(); own = false; const { signal } = talk = new AbortController(); answer.replaceChildren(); answer.classList.remove('gone'); let all = '', sentence = '';
      for await (const word of ask(question, { signal, pause: 200 })) {
        if (signal.aborted) return false;
        all += word; sentence += word; onWord();
        if (/[.!?]\s*$/.test(word)) { say(sentence); sentence = ''; }
      }
      if (signal.aborted) return false;
      if (sentence) say(sentence);
      spoken.textContent = all; field.placeholder = PROMPT; silence = 5 + all.length * .055; return true;
    },
    /** The words of a place: title, year and kind, one line, a link, the way on. They come one after the other. */
    show(it) {
      if (here?.id === it.id && here.shown) return;
      here = { id: it.id, shown: true }; title.textContent = it.title; when.textContent = it.when; line.textContent = whole(it.line); link.textContent = it.link; link.href = it.href;
      if (/^mailto:/.test(it.href)) link.removeAttribute('target'); else link.target = '_blank';
      link.setAttribute('aria-label', it.label); next.textContent = it.next ?? ''; next.onclick = it.go ?? null;
      place.hidden = true; void place.offsetWidth; place.hidden = false; place.classList.remove('gone'); makeRoom();
    },
    leave() { if (!here) return; const it = here; it.shown = false; place.classList.add('gone'); setTimeout(() => { if (here === it) { here = null; place.hidden = true; moved(); } }, 520); moved(); },
    update(dt) { if (silence > 0 && (silence -= dt) <= 0) words.hush(); },
  };
  return words;
}
