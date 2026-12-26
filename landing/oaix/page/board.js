// Puts words, field, buttons and their paper where they belong between two stops.
import { LETTERS, PLANET, WALK } from './layout.js';
import { Spring, clamp, ease, mix, over, part, soon } from './motion.js';
import { compose } from './stops.js';
import { DRIFT, bent, seen } from './words.js';

const $ = (query) => document.querySelector(query), springs = (n, z) => Array.from({ length: n }, () => new Spring(0, 3.4, z));
export const PRESS = ' scale(var(--press, 1))'; // a pill gives way under the finger: style.css
export function put(el, x, y, w, h, more = '') { el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${more}`; if (w !== undefined) { el.style.width = `${w.toFixed(2)}px`; el.style.height = `${h.toFixed(2)}px`; } }
export function show(el, alpha) { el.style.visibility = alpha > .01 ? 'visible' : 'hidden'; el.style.opacity = alpha > .995 ? 1 : clamp(alpha); }

export function createBoard(story) {
  const { words, scroll, voice } = story, { hello, line, small, note } = words, all = [hello, line, small, note], names = ['hello', 'line', 'small', 'note'];
  const field = $('.field'), beads = $('.stops'), sheet = $('.sheet'), open = $('.open'), talk = $('.talk'), walk = $('.walk'), { style } = document.documentElement;
  const box = springs(4, .86), paper = springs(5, .9), openAt = springs(2, .9), waysAt = new Spring(0, 3.4, .9);
  let stops = null, fresh = true, settled = false, opened = 0, ways = 0;

  /** Follows its goal, or stands there at once after a change of the window. ride: goes along with it; only what was still missing swings out. */
  const follow = (spring, to, dt, ride = false) => { if (ride) spring.at += to - spring.to; spring.to = to; if (settled) spring.step(dt); else spring.set(to); return spring.at; };
  function way(el, k, when, dt) {
    const { at } = story, { p } = scroll, h = at.planet.ways, row = at.row && talk.offsetWidth + walk.offsetWidth + 8 < at.W - 2 * at.M + 8, come = over(part(p - LETTERS, when, when + .14)) * ways * (1 - part(p, PLANET, PLANET + .35)), shown = clamp(come);
    el.style.setProperty('--h', `${h}px`); put(el, at.M + (row ? k * (talk.offsetWidth + 8) : 0), waysAt.at + (row ? 0 : k * (h + 10)) + (1 - shown) * 14, undefined, undefined, `${PRESS} scale(${(.92 + .08 * come).toFixed(3)})`); show(el, shown);
  }

  return {
    /** The words have changed. */
    changed() { fresh = true; },
    /** How much of the walk is covered by words, 0..1. */
    get covered() { return clamp(paper[4].at); },
    /** How far up the words below the letters reach, in pixels. */
    get top() { return stops[LETTERS].top; },
    /** The window has changed: everything stands where it should at once. */
    resized() { fresh = true; settled = false; },
    lay(dt) {
      const changed = fresh; if (fresh) { stops = compose(story.at, words, { says: story.says, place: story.place, flat: story.flat, openWidth: open.offsetWidth }); fresh = false; }
      const { p } = scroll, i = clamp(Math.floor(p), 0, 2), t = p - i, a = stops[i], b = stops[i + 1];
      const u = i === LETTERS ? part(t, .28, .68) : i === 0 ? part(t, .08, .74) : t, bend = i === 0 ? .4 : i === LETTERS ? -.45 : 0, e = ease(u); // on the way to the planet the words leave after the letters have jumped; they go around the blocks, not through them
      const ready = p > PLANET + .5 && b.sheet?.[4] ? part(paper[4].at, .6, .95) : 1; // in the walk the paper comes first, then the words
      const hop = story.at.tall && i <= LETTERS; // on an upright window the blocks stand between here and there
      for (let k = 0; k < 4; k++) { all[k][hop && k ? 'hand' : 'place'](k === 0 && a.out ? a.out : a[names[k]], b[names[k]], u, bend); all[k].draw(dt, story.calm, ready); }

      const f = i > LETTERS ? u : clamp(u * 1.1 - (b.field[1] < a.field[1] ? .1 : 0)); // the field keeps below the words: ahead of them on the way down, behind them on the way up
      const near = u < .5 ? a.field : b.field, goal = (k) => (hop ? near[k] + (mix(a.field[k], b.field[k], e) - near[k]) * (k < 2 ? DRIFT : 0) : mix(a.field[k], b.field[k], bent(f, k === 1 ? -bend : bend)));
      for (let k = 0; k < 4; k++) follow(box[k], goal(k), dt, t > 0 && i <= LETTERS && !changed); field.style.opacity = hop && u > 0 && u < 1 ? seen(u) : '';
      put(field, box[0].at, box[1].at, box[2].at, box[3].at); field.style.setProperty('--h', `${box[3].at.toFixed(1)}px`);
      if (a.sheet && b.sheet) { for (let k = 0; k < 5; k++) follow(paper[k], mix(a.sheet[k], b.sheet[k], e), dt); put(sheet, paper[0].at, paper[1].at, paper[2].at, paper[3].at); sheet.style.borderRadius = `${(box[3].at / 2 + 8).toFixed(1)}px`; }
      show(sheet, a.sheet && b.sheet ? clamp(paper[4].at * 8) : 0); // it grows out of the field, which is of the same paper

      // Open, under the words of a place
      const stop = stops[p > PLANET + .5 ? WALK : PLANET], wanted = stop.open && (story.flat || p > PLANET - .25) && voice.state === 'quiet' && ready === 1 ? 1 : 0; opened += (wanted - opened) * soon(dt, wanted ? 9 : 16);
      if (stop.open) for (let k = 0; k < 2; k++) { openAt[k].to = stop.open[k]; if (opened < .05 || !settled) openAt[k].set(stop.open[k]); else openAt[k].step(dt); }
      put(open, openAt[0].at, openAt[1].at + (story.calm ? 0 : (1 - opened) * 10), undefined, undefined, PRESS);
      show(open, opened * (story.flat ? 1 : part(p, PLANET - .25, PLANET)) * (p > PLANET + .5 ? part(box[1].at - openAt[1].at - open.offsetHeight, -20, 4) : 1)); // in the walk it is gone before the field slides over it

      // Two ways to go on
      if (stops[PLANET].ways === undefined) { show(talk, 0); show(walk, 0); } else {
        waysAt.to = stops[PLANET].ways; if (ways < .05 || !settled) waysAt.set(waysAt.to); else waysAt.step(dt);
        ways += ((story.says === 'greeting' ? 1 : 0) - ways) * soon(dt, 9); way(talk, 0, .80, dt); way(walk, 1, .86, dt);
      }
      show(beads, 1 - part(p, 1.1, 1.5)); // from the planet on there are other ways
      style.setProperty('--over', part(p, 2.45, 2.8).toFixed(3)); settled = true;
    },
  };
}
