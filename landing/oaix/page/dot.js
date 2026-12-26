// The dot of the i runs ahead of the sentence as its full stop. In front of the letters it is the real block, later a flat one.
import { LETTERS } from './layout.js';
import { clamp, mix, soon } from './motion.js';

export function createDot(story) {
  const el = document.querySelector('.dot'), { voice, scroll, words: { line } } = story, a = {}, b = {}, at = { x: 0, y: 0, up: 0, size: 0 }; let seen = 0;
  return (dt) => {
    const d = story.calm || !line.items.length ? null : voice.dot, blocks = story.world?.blocks, solid = !!blocks?.dot && Math.abs(scroll.p - LETTERS) < .02;
    if (d) { line.end(d.from, a); line.end(d.to, b); const { t } = d; at.x = mix(a.x, b.x, t * t * (3 - 2 * t) * .4 + t * .6); at.y = mix(a.y, b.y, t * t); at.up = 4 * t * (1 - t) * clamp(Math.hypot(b.x - a.x, b.y - a.y) * .32, 8, 40); at.size = mix(a.size, b.size, t); }
    if (blocks?.dot) { if (d && solid) story.world.dot(at); else blocks.dot(null); }
    seen += ((d && !solid ? 1 : 0) - seen) * (solid ? 1 : soon(dt, 14)); if (seen < .02) { el.style.visibility = 'hidden'; return; }
    const size = at.size * seen / 20, wide = 1 + clamp(1 - at.up / 5) * .1; // a little flatter on the ground
    el.style.visibility = 'visible'; el.style.transform = `translate(${at.x.toFixed(2)}px, ${(at.y - at.up).toFixed(2)}px) scale(${(size * wide).toFixed(4)}, ${(size / wide).toFixed(4)}) translate(-50%, -100%)`;
  };
}
