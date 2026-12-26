// "Works": the plain list of all seven, for people who do not play.
import { works } from '../../shared/works.js';

export function createList({ onGo, onOpen = () => {} }) {
  const list = document.getElementById('list'), opener = document.getElementById('works'), rows = new Map();
  const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
  const all = make('ul');
  for (const it of works) {
    const dot = make('span', { className: 'unseen' }), title = onGo ? make('button', { type: 'button', className: 'title', textContent: it.title }) : make('span', { className: 'title', textContent: it.title });
    if (onGo) title.addEventListener('click', () => { list.close(); onGo(it.id); });
    const link = make('a', { className: 'open', href: it.href, target: '_blank', rel: 'noopener', textContent: 'Open' }); link.setAttribute('aria-label', `Open ${it.title}`);
    const row = make('li', {}, make('span', {}, title, dot), make('span', { className: 'year', textContent: it.year }), make('span', { className: 'line', textContent: it.line }), link);
    rows.set(it.id, { row, dot }); all.append(row);
  }
  const close = make('button', { type: 'button', className: 'close', textContent: 'Close' });
  close.addEventListener('click', () => list.close());
  list.append(all, close);
  list.addEventListener('click', (e) => { if (e.target === list) list.close(); });
  opener.addEventListener('click', () => { list.showModal(); onOpen(); });
  return {
    get open() { return list.open; },
    lit(id) { const it = rows.get(id); if (it) { it.row.classList.add('lit'); it.dot.textContent = ', its fire is burning'; } },
  };
}
