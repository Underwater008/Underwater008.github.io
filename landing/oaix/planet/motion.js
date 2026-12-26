// What moves on the planet: things pop up in a wave (a pure function of t), places hop and wake up, and a few parts live a life
// of their own. Writes one 3 x 4 matrix per bone (planet space to planet space) and { glow, stands } beside it.
import { Vector3 } from 'three';

const { sin, cos, min, max, sqrt, PI, exp, abs } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
/** 0 → 1 like something springy that is let go: shoots over, swings back, stands. */
const pop = (u, wild = 1) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - exp(-6.2 * u) * cos(u * PI * 2.6) * (1 - u) ** .5 * wild - (1 - wild) * (1 - u) ** 3);

export function createMotion(head, bones, texture) {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1; // the parts that live by themselves rest when somebody asks for calm
  const list = head.bones.map((b, k) => ({ ...b, k, name: b.name ?? null, base: b.base ?? 0, spring: { s: 1, v: 0, lift: 0, fall: 0, wait: 0 }, m: new Float32Array(12), late: 0 })), roots = list.filter((b) => b.id), home = new Vector3(...head.places.home.dir), v = new Vector3();
  let far = 0; for (const b of roots) { b.dir = v.set(...b.up).clone(); b.away = b.dir.angleTo(home) * head.R; far = max(far, b.away); b.pivot = b.up.map((x) => x * (head.R + b.base - .02)); b.letter = 'OAiX'.includes(b.id); b.order = 'OAiX'.indexOf(b.id); }
  for (const b of roots) { const flat = /stage|floor|well-|pond|hill|back-|wall|stone/.test(b.id); b.late = (b.away / far) ** .62 * .7 + (flat ? 0 : .035) + ((b.k * 37) % 17) / 17 * .03; b.quick = flat ? .16 : .26; b.calm = flat ? .35 : 1; }
  const wakes = Object.fromEntries(Object.keys(head.places).map((id) => [id, { want: 0, now: 0, was: 0 }]));
  let grown = 1, letters = 0, all = true, time = 0;

  /** Matrix of a map given in a bone's own axes: a (3 x 3, rows), then t; around `pivot`. */
  function set(out, b, a, tx, ty, tz) {
    const X = b.right, Y = b.up, Z = b.front, p = b.pivot;
    for (let i = 0; i < 3; i++) {
      const u = X[i] * a[0] + Y[i] * a[3] + Z[i] * a[6], w = X[i] * a[1] + Y[i] * a[4] + Z[i] * a[7], q = X[i] * a[2] + Y[i] * a[5] + Z[i] * a[8]; // B · a
      const r0 = u * X[0] + w * Y[0] + q * Z[0], r1 = u * X[1] + w * Y[1] + q * Z[1], r2 = u * X[2] + w * Y[2] + q * Z[2]; // · Bᵀ
      out[i * 4] = r0; out[i * 4 + 1] = r1; out[i * 4 + 2] = r2; out[i * 4 + 3] = p[i] + X[i] * tx + Y[i] * ty + Z[i] * tz - r0 * p[0] - r1 * p[1] - r2 * p[2];
    }
  }
  const a = new Float32Array(9), own = new Float32Array(12);
  const turnX = (g) => { const c = cos(g), s = sin(g); a.set([1, 0, 0, 0, c, -s, 0, s, c]); }, turnY = (g) => { const c = cos(g), s = sin(g); a.set([c, 0, s, 0, 1, 0, -s, 0, c]); }, turnZ = (g) => { const c = cos(g), s = sin(g); a.set([c, -s, 0, s, c, 0, 0, 0, 1]); };
  const life = { // one function per part that moves by itself: sets `own`
    mill(b, wake) { // stands as an X, and goes on by a quarter every few seconds
      const T = 7 - wake * 5; b.clock = (b.clock ?? 3) + b.dt; if (b.clock > T) { b.clock -= T; b.turns = (b.turns ?? 0) + 1; } const u = clamp(b.clock / 1.9); turnZ(-((b.turns ?? 0) - 1 + smooth(u * .55) / smooth(.55) * u + (1 - u) * u * sin(u * PI * 3) * .12) * PI / 2); set(own, b, a, 0, 0, 0); },
    moon(b, wake) { b.turn = (b.turn ?? 0) + b.dt * (.1 + wake * .9); turnY(b.turn); set(own, b, a, 0, 0, 0); },
    curl(b, wake) { b.turn = (b.turn ?? 0) + b.dt * (.55 + wake * 2.4); turnY(-b.turn); set(own, b, a, 0, 0, 0); },
    petal(b, wake) { const n = +b.name.slice(-1); b.open = (b.open ?? 0) + (wake - (b.open ?? 0)) * min(1, b.dt * (3.4 - n)); turnY(n * (.1 * sin(time * .31 + n * 1.3) + b.open * 1.05)); set(own, b, a, 0, 0, 0); },
    wave(b, wake) { const n = +b.name.slice(-1), w = 1.05 + wake * 1.1, g = (b.phase = (b.phase ?? 0) + b.dt * w) + n * 2.1; turnZ(-.09 * cos(g)); set(own, b, a, .15 * sin(g), .035 * (1 - cos(2 * g)), 0); },
    isle(b) { turnY(.12 * sin(time * .23)); set(own, b, a, .1 * sin(time * .31), .012 * sin(time * 1.1), .08 * sin(time * .24 + 1)); },
    dot(b, wake) { // hangs above the i; now and then it lets itself fall, touches down and springs back
      const T = wake > .3 ? 1.4 : 6.5, u = (b.clock = ((b.clock ?? 2) + b.dt) % T), drop = b.drop ?? .38, fall = .3; let y = 0, s = 1;
      if (u < fall) y = -drop * (u / fall) ** 2; else if (u < fall + .12) { y = -drop; s = 1 - .22 * sin((u - fall) / .12 * PI); } else if (u < fall + 1.1) { const r = (u - fall - .12) / .98; y = -drop * (1 - pop(r)); s = 1 + .1 * (1 - r) ** 3; }
      a.set([1 / sqrt(s), 0, 0, 0, s, 0, 0, 0, 1 / sqrt(s)]); set(own, b, a, 0, y, 0);
    },
  };
  function write(b, m, glow, stands) { const o = b.k * 16; for (let k = 0; k < 12; k++) bones[o + k] = m[k]; bones[o + 12] = glow; bones[o + 13] = stands; }
  function root(b, dt) {
    const p = b.spring; // the hop: a push, a flight, a landing
    if (p.wait > 0 && (p.wait -= dt) <= 0) p.fall = 2.7;
    if (p.fall || p.lift > 0) { p.fall -= 13 * dt; p.lift += p.fall * dt; if (p.lift <= 0 && p.fall < 0) { p.lift = 0; p.v += p.fall * .85; p.fall = 0; } }
    p.v += ((1 - p.s) * 190 - p.v * 11) * dt; p.s += p.v * dt; if (abs(p.v) < .002 && abs(1 - p.s) < .0005) { p.v = 0; p.s = 1; }
    const u = b.letter ? (b.order < letters ? 1 : 0) : clamp((grown - b.late) / b.quick), up = b.calm < 1 ? smooth(u) + (pop(u) - smooth(u)) * b.calm : pop(u), side = b.calm < 1 ? smooth(u * 1.3) : pop(clamp(u * 1.1 - .06), .75), s = max(.0005, up * p.s), w = max(.0005, side / sqrt(clamp(p.s, .5, 2)));
    a.set([w, 0, 0, 0, s, 0, 0, 0, w]); set(b.m, b, a, 0, p.lift, 0); b.stands = u <= 0 ? 0 : clamp(up) * (1 - clamp(p.lift * 1.4) * .6); b.still = p.s === 1 && !p.lift && !p.wait && !p.fall;
    const wake = wakes[b.place]; write(b, b.m, wake ? wake.now : 0, b.stands);
  }
  const parts = list.filter((b) => b.name), rootOf = (b) => list[b.of];
  function part(b, dt) { dt *= calm;
    const r = rootOf(b), wake = r.place ? wakes[r.place].now : 0; b.dt = dt; if (r.letter && r.order >= letters) { b.clock = 2; b.turns = 0; } /* it rests, as the letter that is on its way here */ life[b.name.replace(/\d$/, '')](b, wake); const m = r.m, n = b.m; // the thing's own matrix, then this one inside it
    for (let i = 0; i < 3; i++) { const x = m[i * 4], y = m[i * 4 + 1], z = m[i * 4 + 2]; for (let j = 0; j < 4; j++) n[i * 4 + j] = x * own[j] + y * own[4 + j] + z * own[8 + j] + (j === 3 ? m[i * 4 + 3] : 0); }
    write(b, n, wake, r.stands);
  }
  const jump = (b, strength = 1) => { b.spring.v -= 4.2 * strength; b.spring.wait = .09; };
  return {
    grow(t) { t = clamp(t); if (t !== grown) { grown = t; all = true; } }, get grown() { return grown; },
    /** How many of the four letters stand (true: all). A new one gives way under the landing. */
    letters(on) { on = on === true ? 4 : +on || 0; if (on === letters) return; for (const b of roots) if (b.letter && b.order >= letters && b.order < on) b.spring.v = -3.2 * calm; letters = on; all = true; },
    light(id, amount) { const w = wakes[id]; if (!w) return; amount = clamp(amount); if (amount > .5 && w.was <= .5) for (const b of roots) if (b.place === id) jump(b); w.was = amount; w.want = amount; },
    update(dt) {
      time += dt * calm; for (const id in wakes) { const w = wakes[id]; w.now += (w.want - w.now) * min(1, dt * 5); if (abs(w.want - w.now) < .002) w.now = w.want; }
      for (const b of roots) if (all || !b.still || b.place) root(b, dt); for (const b of parts) part(b, dt); all = false; texture.needsUpdate = true;
    },
    /** Height that a hop adds to the ground of a place, for whoever stands on it. */
    list,
  };
}
