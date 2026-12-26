// "Works": the plain list. It needs no picture.
import { works } from '../../shared/works.js';

const $ = (query) => document.querySelector(query);

export function createList(story) {
  const list = $('#works'), button = $('.to-works'), main = $('main');
  function row(it, i) {
    const li = document.createElement('li'); li.style.setProperty('--i', i); li.innerHTML = '<button></button><span class="line"></span><span class="year"></span><a target="_blank" rel="noopener">Open</a>';
    const [title, line, year, link] = li.children; title.textContent = it.title; line.textContent = it.line; year.textContent = it.year; link.href = it.href; link.setAttribute('aria-label', `Open ${it.title} in a new tab`);
    title.addEventListener('click', () => (story.world ? story.visit(it.id) : open(it.href, '_blank', 'noopener'))); return li;
  }
  list.querySelector('ol').append(...works.map(row));
  const it = {
    get shown() { return !list.hidden; },
    open() { list.hidden = false; if (story.flat) return; main.inert = true; button.textContent = 'Close'; button.setAttribute('aria-expanded', 'true'); story.rest(true); },
    close() { if (list.hidden || story.flat) return; list.hidden = true; main.inert = false; button.textContent = 'Works'; button.setAttribute('aria-expanded', 'false'); story.rest(false); },
  };
  button.addEventListener('click', () => (list.hidden ? it.open() : it.close()));
  return it;
}
