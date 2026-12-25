// Scroll position ↔ story position. The page is an ordinary long page and the browser does
// the scrolling. This measures it in beats, smooths it, and can travel to a beat.

import { clamp } from '../story.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function createScroll({ reduced = false, lastBeat }) {
  const first = document.querySelector('[data-beat]');
  let unit = 1; // one beat in px
  let p = 0; // smoothed position, what the story sees
  let trip = null; // { from, to, t, seconds, done }
  let idle = 0; // seconds since the last scroll event
  let heading = 1; // direction of the last scroll
  let lastY = 0;
  let touching = false;

  const at = () => window.scrollY / unit;
  const measure = () => { unit = first.offsetHeight || window.innerHeight; };
  measure();
  p = at();
  lastY = window.scrollY;

  const cancel = () => { trip?.done(false); trip = null; };
  addEventListener('scroll', () => {
    const y = window.scrollY;
    if (Math.abs(y - lastY) > 1) heading = Math.sign(y - lastY);
    lastY = y;
    if (!trip) idle = 0;
  }, { passive: true });
  addEventListener('wheel', () => { cancel(); idle = 0; }, { passive: true });
  addEventListener('touchstart', () => { cancel(); touching = true; }, { passive: true });
  for (const end of ['touchend', 'touchcancel']) addEventListener(end, () => { touching = false; idle = 0; }, { passive: true });
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName)) cancel();
  });

  /** Scroll to a beat. Long trips run the story as a time-lapse. */
  function travel(beat, seconds) {
    cancel();
    const from = window.scrollY, to = beat * unit;
    if (reduced || document.hidden) { window.scrollTo(0, to); return Promise.resolve(true); }
    const far = Math.abs(to - from) / unit;
    return new Promise((done) => {
      trip = { from, to, y: from, t: 0, seconds: seconds ?? clamp(1.9 + far * 0.35, 1.2, 6), done };
    });
  }

  return {
    get p() { return p; },
    get travelling() { return !!trip; },
    measure,
    /** The last beat of the page, once everything is laid out. */
    get end() { return (document.documentElement.scrollHeight - window.innerHeight) / unit; },
    travel,
    /** Hold still, e.g. while a block is being dragged. */
    rest() { cancel(); idle = 0; },
    update(dt) {
      if (trip && Math.abs(window.scrollY - trip.y) > 4) cancel(); // someone took the scrollbar
      if (trip) {
        trip.t += dt / trip.seconds;
        window.scrollTo(0, trip.from + (trip.to - trip.from) * ease(Math.min(trip.t, 1)));
        trip.y = window.scrollY;
        if (trip.t >= 1) { trip.done(true); trip = null; idle = 0; }
      } else if (!reduced && !touching) {
        // Stopped halfway through a movement? Let the movement finish, the way it was going.
        idle += dt;
        const now = at(), off = now - Math.round(now);
        if (idle > 0.55 && now < lastBeat && Math.abs(off) > 0.17) travel(heading > 0 ? Math.ceil(now) : Math.floor(now), 0.7 + 1.5 * Math.abs(heading > 0 ? Math.ceil(now) - now : now - Math.floor(now)));
      }
      const target = at();
      if (reduced) p = target < lastBeat ? Math.round(target) : target;
      else p += (target - p) * (1 - Math.exp(-dt * (trip ? 30 : 9)));
      if (Math.abs(target - p) < 0.0005) p = target;
      return p;
    },
  };
}
