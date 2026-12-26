// Time that passes with the picture, not with the wall clock: it stands still in a background tab and can be stepped by hand.
export function createTime() {
  const waiting = new Set(); let now = 0;
  return {
    get now() { return now; },
    /** Calls fn when so many seconds have passed. Returns a function that calls it off. */
    after(seconds, fn) { const it = { at: now + seconds, fn }; waiting.add(it); return () => waiting.delete(it); },
    /** A group of such calls that can be called off together. */
    chapter() { const calls = new Set(); return { after: (s, fn) => { const it = { at: now + s, fn }; waiting.add(it); calls.add(it); }, end() { calls.forEach((it) => waiting.delete(it)); calls.clear(); } }; },
    tick(dt) { now += dt; for (const it of waiting) if (it.at <= now) { waiting.delete(it); it.fn(); } },
  };
}
