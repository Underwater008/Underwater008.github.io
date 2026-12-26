// The small window with the walk in it, the round map, the way back, and two hints that are gone after the first drag or step.
import { PLANET, WALK } from './layout.js';
import { Spring, clamp, ease, mix, over, part, soon } from './motion.js';
import { PRESS, put, show } from './board.js';

const $ = (query) => document.querySelector(query), HINTS = { turn: 'Drag to turn', keys: 'Walk with the arrow keys', thumb: 'Drag to walk' };

export function createWindows(story) {
  const { scroll } = story, small = $('.view.small'), sign = $('.view.small svg'), map = $('.view.map'), back = $('.return'), hint = $('.hint');
  const grown = new Spring(0, 1.9, .72), walkView = { rect: [0, 0, 0, 0], round: 0 }, mapView = { rect: [0, 0, 0, 0], round: 0 }, views = [null, null], known = { turn: false, walk: false };
  let hinted = 0, waited = 0, text = '';

  function hints(dt) {
    const { at, touch } = story, { p } = scroll, want = Math.abs(p - PLANET) < .01 && !known.turn && story.says === 'greeting' ? 'turn' : p > WALK - .01 && !known.walk && !(at.low && story.says !== 'greeting') ? touch ? 'thumb' : 'keys' : '';
    waited = want ? waited + dt : 0; if (want && want !== text && hinted < .02) { text = want; hint.textContent = HINTS[want]; }
    hinted += ((want && waited > 1.1 && want === text ? 1 : 0) - hinted) * soon(dt, 7); if (hinted < .01 || story.calm && !want) { hinted = 0; return show(hint, 0); }
    const [cx, cy] = text === 'turn' ? at.small : at.map, x = text === 'turn' && !at.tall ? cx - hint.offsetWidth - 24 : at.M, y = x + hint.offsetWidth > cx - 8 ? cy - 56 : at.foot - 44 - (text !== 'turn' && at.phone ? 60 : 0); // beside the window in the corner, or above it
    put(hint, x, y + (1 - hinted) * 10); show(hint, hinted);
  }
  return {
    /** What the hand has learned: 'turn' or 'walk'. */
    learned(what) { known[what] = true; },
    /** The windows of this moment, [walk, map], in pixels, for the picture; null where there is none. */
    tick(dt) {
      const { at, says } = story, { p } = scroll, t = clamp(p - PLANET), open = part(p, PLANET - .1, PLANET), { rect } = walkView; views[0] = views[1] = null; hints(dt);
      if (open <= 0 || !story.world?.planet) { show(small, 0); show(map, 0); show(back, 0); grown.set(0); return views; }

      grown.to = open > .3 && !(at.tall && says !== 'greeting') ? 1 : 0; if (t > 0 || story.calm) grown.set(t > 0 ? 1 : grown.to); else grown.step(dt); // long words on an upright window need its place
      const pop = Math.max(0, grown.at), e = ease(part(t, 0, .8)), [sx, sy, sw, sh] = at.small;
      rect[0] = mix(sx + sw * (1 - pop) / 2, 0, e); rect[1] = mix(sy + sh * (1 - pop) / 2, 0, e); rect[2] = mix(sw * pop, at.W, e); rect[3] = mix(sh * pop, at.H, e); walkView.round = 20 * Math.min(1, pop) * (1 - part(t, .5, .8));
      const seen = pop > .04; if (seen) views[0] = walkView; put(small, rect[0] - 3, rect[1] - 3, rect[2] + 6, rect[3] + 6); small.style.borderRadius = `${walkView.round + 3}px`; show(small, seen ? 1 - part(t, .55, .8) : 0); small.style.pointerEvents = t > .2 ? 'none' : ''; sign.style.opacity = part(pop, .6, 1) * (1 - part(t, 0, .2));

      const m = Math.max(0, over(part(t, .62, 1))), [mx, my, size] = at.map, r = size * m, inset = (size - r) / 2, b = part(t, .8, 1);
      if (m > .04) { mapView.rect[0] = mx + inset; mapView.rect[1] = my + inset; mapView.rect[2] = mapView.rect[3] = r; mapView.round = r / 2; views[1] = mapView; } put(map, mx + inset - 3, my + inset - 3, r + 6, r + 6); show(map, m > .04 ? 1 : 0);
      put(back, at.phone ? at.M : mx - 14 - back.offsetWidth + (1 - b) * 12, my + size - 48, undefined, undefined, PRESS); show(back, b);
      return views;
    },
  };
}
