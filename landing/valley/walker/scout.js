// Looks for a place for a wide shot: far off, to the side or behind, with a free sight on the way they will take while the eye rests
// there, the open valley behind them, and something bright right behind them, for they are small and dark.
import { Vector3 } from 'three';
import { clamp, DEG, mix, settle, wrap } from './math.js';

const FAR = [14, 18, 23, 29, 36, 46], HIGH = [.8, 1.7, 3.4, 6], STEPS = 20, POINTS = 11, LONG = 26; // metres away, metres over the ground there, directions; how much of the way counts
const BEHIND = [2.5, 5, 9, 16, 30, 55, 90, 140, 210, 300, 420, 580, 800, 1100, 1500, 2100];
const way = Array.from({ length: POINTS }, () => new Vector3()), places = Array.from({ length: FAR.length * HIGH.length * STEPS }, () => ({ p: new Vector3(), worth: 0, turn: 0, far: 0 })), sorted = [];
const then = new Vector3(), best = { p: new Vector3(), time: 0, turn: 0, tilt: 0, lens: .3, worth: 0, hidden: 0, seen: 0 }; let side = 1;

const azimuth = (c, q) => Math.atan2(c.x - q.x, c.z - q.z); // the turn of an eye at c that looks at q
/** Is a person at p seen from c? */
function free(high, c, p) { const n = Math.ceil(Math.hypot(c.x - p.x, c.z - p.z) / 2); for (let k = 0; k < n; k++) { const u = k / n; if (high(mix(c.x, p.x, u), mix(c.z, p.z, u)) + .25 * Math.min(1, u * 6) > mix(c.y, p.y + .9, u)) return false; } return true; }
/** Seconds the eye takes from e to c. */
const flight = (e, c) => clamp(e.distanceTo(c) / 7, 4.2, 6.4);
/** Can the eye, now at e and as fast as v, get to c in that time without brushing the person, who walks on, and not through a hill? */
function clear(high, e, v, c, walker) {
  const time = flight(e, c); for (let k = 1; k < 14; k++) { const s = time * k / 14, x = c.x + settle(e.x - c.x, v.x, s, time), z = c.z + settle(e.z - c.z, v.z, s, time), y = c.y + settle(e.y - c.y, v.y, s, time); walker.ahead(walker.speed * s, then); if (Math.hypot(x - then.x, z - then.z) < 4 || high(x, z) > y + 2.2) return false; } return true;
}
/** What a point y metres over p stands against, seen from c: 0 the rock right behind, 1 the far plain, more the water or the sky. */
function against(land, c, p, over) {
  const dx = p.x - c.x, dy = p.y + over - c.y, dz = p.z - c.z, l = Math.hypot(dx, dz);
  for (const d of BEHIND) { const t = 1 + d / l, x = c.x + dx * t, z = c.z + dz * t, y = c.y + dy * t; if (x < -100 && y < 40 && z < -80 && z > -700) return 1.35; /* mist */ if (y < Math.max(0, land.height(x, z))) return d < 12 ? 0 : d < 60 ? .1 : land.water?.(x, z) > 0 && y < 3 ? 1.35 : d < 250 ? .5 : .8; } return 1.35;
}

/** eye, speed: where it is now and how it moves; high(x, z): the ground with its stones. */
export function scout(land, high, walker, eye, speed, aspect, upright) {
  const first = Math.max(walker.speed, 1.6) * 4.4, a = way[0], m = way[POINTS >> 1], e = way[POINTS - 1]; way.forEach((q, i) => walker.ahead(first + 1 + i * LONG / (POINTS - 1), q)); if (a.distanceTo(e) < 6) walker.ahead(0, a);
  const on = Math.atan2(a.x - e.x, a.z - e.z), lens = mix(Math.tan(16.5 * DEG), Math.tan(24 * DEG), upright), half = Math.atan(lens * aspect), h = land.height; let n = 0;
  // everything that costs little first; then the best of them are looked at closely
  for (const far of FAR) for (const over of HIGH) for (let k = 0; k < STEPS; k++) {
    const it = places[n], c = it.p, around = k / STEPS * 2 * Math.PI; c.set(m.x + Math.sin(around) * far, 0, m.z + Math.cos(around) * far); if (c.x < -245 || c.x > 185 || c.z > 48 || c.z < -1500) continue;
    c.y = Math.max(high(c.x, c.z) + over, 1.8); if (c.y < m.y - 7) continue;
    const turn = azimuth(c, m), down = Math.atan2(c.y - m.y - 1, far) / DEG, off = Math.abs(wrap(turn - on)), spread = Math.abs(wrap(azimuth(c, a) - azimuth(c, e))) / (2 * half * .62); // off: 0 from behind, 180 from ahead
    it.turn = turn; it.far = far; it.worth = 1.4 * (Math.cos(turn) * .94 - Math.sin(turn) * .35) - Math.abs(down - 1) * .025 - Math.abs(far - mix(24, 18, upright)) * mix(.012, .03, upright) - eye.distanceTo(c) * .007 - 1.1 * Math.max(0, spread - 1) - .5 * Math.max(0, .35 - spread)
      + (Math.sign(wrap(turn - on)) === side ? .12 : 0) - (off > 125 * DEG ? .8 : 0) - (down < -2 ? 1 : 0);
    sorted[n++] = it;
  }
  sorted.length = n; sorted.sort((p, q) => q.worth - p.worth); let score = -1e9, tried = 0;
  for (const { p: c, worth: cheap, turn, far } of sorted) {
    if (cheap + 5.5 < score || tried > 48) break; if (!clear(high, eye, speed, c, walker) || !free(high, c, a) || !free(high, c, m)) continue; tried++; let worth = cheap, hidden = 0; const sx = Math.sin(turn), cz = Math.cos(turn);
    for (const q of way) if (!free(high, c, q)) { worth -= .5; hidden++; }
    for (const d of [60, 140, 300]) worth += .28 * clamp((mix(c.y, m.y + 1, (far + d) / far) - h(m.x - sx * d, m.z - cz * d)) / (d * .1), -1, 1); // open behind them
    const low = Math.atan2(c.y - m.y - 1, far) + Math.atan(lens) * .45; for (const d of [2.5, 5, 9]) for (const s of [-.5, 0, .5]) if (high(c.x - sx * d + cz * s * d * lens * aspect, c.z - cz * d - sx * s * d * lens * aspect) > c.y - Math.tan(low) * d) worth -= .16; // no big rock right before the eye
    if (worth + 4.7 < score) continue; let seen = 0; for (let i = 0; i < POINTS; i += 2) seen += (against(land, c, way[i], .8) + against(land, c, way[i], 1.7)) / POINTS; worth += 3.6 * Math.min(seen, 1.3);
    if (worth > score) { score = worth; Object.assign(best, { worth, hidden, seen }).p.copy(c); }
  }
  if (score < -50) return null;
  const c = best.p, from = azimuth(c, a), mid = azimuth(c, m), to = azimuth(c, e); side = Math.sign(wrap(mid - on)) || 1;
  best.time = flight(eye, c); best.lens = lens; best.turn = mid + wrap((from + wrap(to - from) / 2) - mid) * .5; best.tilt = Math.atan2(m.y + 1 - c.y, Math.hypot(m.x - c.x, m.z - c.z)) + Math.atan(lens) * mix(.42, .50, upright); // the person low in the picture, land and sky above
  return best;
}
