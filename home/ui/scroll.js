// Scroll position ↔ story position. The page is an ordinary long page and the browser does
// the scrolling. This measures it in beats, smooths it, and can travel to a beat.

import { clamp, mix } from '../story.js';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

/** `credits`: the beat at which the shot is over and the reading begins. */
export function createScroll({ reduced = false, credits }) {
  const first = document.querySelector('[data-beat]');
  let unit = 0; // one beat in px
  let end = 0; // the last beat of the page
  let p = 0; // smoothed position, what the story sees
  let trip = null; // { from, to, t, seconds, y, settling }
  let idle = 0; // seconds since the last scroll event
  let heading = 1; // which way the last movement went
  let lastY = 0;
  let touching = false;
  let gestures = 0;

  const at = () => window.scrollY / unit;
  const put = (beat) => { window.scrollTo(0, beat * unit); lastY = window.scrollY; };

  /** A window of another size stays at the same beat, and in the credits at the same line, roughly. */
  function measure() {
    const was = { unit, end };
    unit = first.offsetHeight || window.innerHeight;
    end = (document.documentElement.scrollHeight - window.innerHeight) / unit;
    if (!was.unit || was.unit === unit) return;
    const beat = lastY / was.unit;
    put(beat <= credits ? beat : mix(credits, end, (beat - credits) / (was.end - credits)));
    if (trip) trip.y = window.scrollY;
  }
  measure();
  p = at();
  lastY = window.scrollY;

  const cancel = () => { trip = null; };
  const byHand = () => { cancel(); idle = 0; gestures++; };
  addEventListener('scroll', () => {
    const y = window.scrollY;
    if (Math.abs(y - lastY) > 1) heading = Math.sign(y - lastY);
    lastY = y;
    if (!trip) idle = 0;
  }, { passive: true });
  addEventListener('wheel', byHand, { passive: true });
  // What the finger went down on is told when it is lifted, even if it has been taken off the page meanwhile. The page is not.
  const lift = (e) => { touching = e.touches.length > 0; idle = 0; };
  addEventListener('touchstart', (e) => {
    cancel();
    touching = true;
    for (const over of ['touchend', 'touchcancel']) e.target.addEventListener(over, lift, { passive: true });
  }, { passive: true });
  addEventListener('touchmove', () => { gestures++; }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!KEYS.includes(e.key) || e.target.closest?.('input, textarea') || (e.key === ' ' && e.target.closest?.('button'))) return;
    byHand();
  });

  /** Scroll to a beat. Long trips run the story as a time-lapse. */
  function travel(to, seconds = clamp(1.9 + Math.abs(to - at()) * 0.35, 1.2, 6), settling = false) {
    cancel();
    heading = to - at();
    if (reduced || document.hidden) put(to);
    else trip = { from: at(), to, t: 0, seconds, y: window.scrollY, settling };
  }

  return {
    /** Where the story is, and where the page is: the story follows a little later. */
    get p() { return p; },
    get at() { return at(); },
    /** The last beat of the page, once everything is laid out. */
    get end() { return end; },
    /** The page moves by itself, and somebody asked for it. */
    get travelling() { return !!trip; },
    get asked() { return !!trip && !trip.settling; },
    /** Goes up whenever the visitor scrolls by hand. */
    get gestures() { return gestures; },
    measure, travel, put,
    /** Be where the page is, without running there. */
    arrive() { measure(); lastY = window.scrollY; p = at(); },
    /** Hold still, e.g. while a block is being dragged, and settle on the nearest beat afterwards. */
    rest() { cancel(); idle = 0; heading = Math.round(at()) - at(); },
    update(dt) {
      if (trip && Math.abs(window.scrollY - trip.y) > 4) cancel(); // someone took the scrollbar
      if (trip) {
        trip.t = Math.min(1, trip.t + dt / trip.seconds);
        put(mix(trip.from, trip.to, ease(trip.t)));
        trip.y = window.scrollY;
        if (trip.t === 1) { cancel(); idle = 0; }
      } else if (!reduced && !touching) {
        // Stopped halfway through a movement? Let the movement finish, the way it was going.
        idle += dt;
        const now = at(), to = heading > 0 ? Math.ceil(now) : Math.floor(now);
        if (idle > 0.55 && now < credits - 0.4 && Math.abs(now - Math.round(now)) > 0.17) travel(to, 0.7 + 1.5 * Math.abs(to - now), true);
      }
      const target = at();
      if (reduced) p = target > end - 0.55 ? end : Math.min(Math.round(target), credits); // cuts, no moves
      else p += (target - p) * (1 - Math.exp(-dt * (trip ? 30 : 9)));
      if (Math.abs(target - p) < 0.0005) p = target;
      return p;
    },
  };
}
