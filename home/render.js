// content.js → HTML. Runs in Node at build time (see vite.config.js), so the page is
// complete before any script runs: for search engines, screen readers, slow phones and
// browsers without WebGL. With WebGL the same elements become the captions of the film.

import { archive, borrowed, lines, person, quote, scenes, thanks, works } from './content.js';
import { BEAT, BLOCKS } from './story.js';

if (works.length !== BLOCKS) throw new Error(`content.js needs exactly ${BLOCKS} works, because the gate is built from ${BLOCKS} blocks. It has ${works.length}.`);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => esc(s.replace(/\*/g, ''));
const tidy = (s) => esc(s).replace(/ (\d{1,2})\b/g, '&nbsp;$1'); // "Unreal Engine 5" stays on one line
const name = (s) => esc(s).replace(/[\u4e00-\u9fff]+/g, '<span lang="zh">$&</span>'); // read aloud properly
const link = ({ href, label }) => `<a href="${esc(href)}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}>${esc(label)}</a>`;

const beat = (n, id, body, cls = '') => `
    <section class="beat ${cls}" id="${id}" data-beat="${n}">
      <div class="caption">${body}
      </div>
    </section>`;

/** Words for a picture that stands behind the text in the picture book. In the film the canvas has its own. */
const seen = (text) => `<span class="seen sr-only" role="img" aria-label="${esc(text)}"></span>`;

const title = () => beat(BEAT.title, 'top', `
        <h1>${esc(person.name)}</h1>
        <p class="trade">${esc(person.trade)}</p>
        <p>${esc(person.tagline)}</p>
        ${seen(scenes.title)}`, 'title');

const crossing = () => beat(BEAT.crossing, 'crossing', `
        <blockquote><p>${esc(quote.text)}</p><cite>${esc(quote.source)}</cite></blockquote>`, 'quote');

const hello = () => beat(BEAT.hello, 'woulder', `
        <p class="said">${plain(lines.hello)}</p>`, 'hello');

const role = (w) => `<span class="did">${tidy(w.role)}${w.with ? ',' : ''}</span>${w.with ? ` <span class="with">${tidy(w.with)}</span>` : ''}`;

const work = (w, i) => beat(BEAT.works + i, w.id, `
        <img class="poster" src="/home/clips/${w.id}.webp" alt="${esc(w.alt)}" width="960" height="540" loading="lazy" decoding="async">
        <h2>${name(w.title)}</h2>
        <p class="what">${tidy(w.kind)}, ${esc(w.year)}</p>
        <p class="role">${role(w)}</p>
        <p class="said">${plain(w.line)}</p>
        <p class="links">${w.links.map(link).join(' ')}</p>`, 'work');

const gate = () => beat(BEAT.gate, 'gate', `
        ${seen(scenes.gate)}
        <blockquote><p>${esc(lines.epigraph.text)}</p><cite>${esc(lines.epigraph.source)}</cite></blockquote>
        <p class="said">${plain(lines.gateBook)}</p>`, 'gate quote');

// Where a row in the credits leads.
const go = (links) => `<span class="go">${links.map(link).join(' ')}</span>`;

// A name in the credits. With scripts it is a button that asks Woulder about it.
const credit = (item, id) => `
            <div class="credit"><dt data-ask="${esc(id)}">${esc(item.title)}</dt><dd>${esc(item.note)}${item.href ? ` ${go([{ href: item.href, label: 'Open' }])}` : ''}</dd></div>`;

// Something by somebody else, with its maker and licence.
const loan = ({ title, href, note, licence }) => `
            <div class="credit"><dt>${href ? link({ label: title, href }) : esc(title)}</dt><dd>${esc(note)}${licence ? ` ${go([licence])}` : ''}</dd></div>`;

const credits = () => `
    <section class="beat credits" id="about" data-beat="${BEAT.credits}">
      <div class="roll">
        <h2 class="who">${esc(person.name)}</h2>
        <p class="bio">${esc(person.bio)}</p>
        <div class="group">
          <h3>Seven blocks</h3>
          <dl>${works.map((w) => `
            <div class="credit"><dt data-ask="${w.id}">${name(w.title)}</dt><dd>${tidy(w.kind)}, ${esc(w.year)}. ${role(w)}. ${go(w.links)}</dd></div>`).join('')}
          </dl>
        </div>${archive.map((g) => `
        <div class="group">
          <h3>${esc(g.group)}</h3>
          <dl>${g.items.map((item) => credit(item, item.title)).join('')}
          </dl>
        </div>`).join('')}
        <div class="group borrowed">
          <h3>Borrowed</h3>
          <dl>${borrowed.map(loan).join('')}
          </dl>
        </div>
        <div class="group contact">
          <h3>Say hello</h3>
          <p><a href="mailto:${esc(person.email)}">${esc(person.email)}</a></p>
          <p><a href="${esc(person.github)}" target="_blank" rel="noopener">GitHub</a></p>
        </div>
        <p class="thanks">${esc(thanks.text)}</p>
        <p class="seal"><img src="/home/seal.webp" alt="Xiao's red seal" width="350" height="348" loading="lazy"></p>
        <p class="again"><a href="#top">Back to the first star</a></p>
      </div>
    </section>`;

export const renderStory = () => [title(), crossing(), hello(), ...works.map(work), gate(), credits()].join('\n');

export function renderHead() {
  const intro = `${person.trade}. ${person.tagline}`;
  const description = `${person.name}. ${intro} ${works.map((w) => w.title).join(', ')}.`;
  const url = 'https://underwater008.github.io/';
  return `
  <title>${esc(person.name)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(person.name)}">
  <meta property="og:description" content="${esc(intro)}">
  <meta property="og:image" content="${url}home/og.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Night over a black beach. Red threads tie a small paper boat to stars that spell XIAO, and a stone golem waits by a campfire.">
  <meta name="twitter:card" content="summary_large_image">`;
}
