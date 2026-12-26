// Titles that stand in the land: a hair-thin line up from each place, beside its top the title and the distance.
// The words are links in the page, the lines are drawn in the land, so that a ridge in front hides their feet.
import { CustomBlending, Float32BufferAttribute, GreaterDepth, Group, InstancedBufferAttribute, InstancedBufferGeometry, LessEqualDepth, Mesh, NormalBlending, OneFactor, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { arrival } from '../look.js';
import { spring } from './spring.js';

const STEP = 22, STAY = 11, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const over = (a, b, m = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + m) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + m);

/** places: [{ id, title, x, y, z }], from near to far. onGo(id): somebody chose one. */
export function createMarks(places, holder, { onGo, needs = () => null }) {
  const N = places.length, v = new Vector3(), size = new Vector2(1, 1), words = places.map(() => new Vector4(1e5, 1e5, 1e5, 1e5));
  const quad = new InstancedBufferGeometry(); quad.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const foot = new InstancedBufferAttribute(new Float32Array(N * 4), 4), look = new InstancedBufferAttribute(new Float32Array(N * 2), 2);
  quad.setAttribute('foot', foot); quad.setAttribute('ink', look);
  const line = (hidden) => new ShaderMaterial({
    transparent: !hidden, blending: hidden ? CustomBlending : NormalBlending, blendSrcAlpha: OneFactor, depthWrite: false, depthFunc: hidden ? GreaterDepth : LessEqualDepth, uniforms: { uSize: { value: size }, uWords: { value: words }, uMuch: { value: hidden ? .20 : 1 } },
    vertexShader: `attribute vec4 foot; attribute vec2 ink; uniform vec2 uSize; varying vec3 vAt; varying vec2 vInk, vPx;
      void main() { vInk = ink; vAt = vec3(position.x * 2., position.y, foot.z); vec2 p = vec2(foot.x + position.x * 2., foot.y - position.y * foot.z); vPx = p; gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., foot.w, 1.); if (ink.x <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec3 vAt; varying vec2 vInk, vPx; uniform float uMuch; uniform vec4 uWords[${N}];
      void main() { float up = vAt.y * vAt.z, free = 1.; for (int i = 0; i < ${N}; i++) { vec2 o = max(uWords[i].xy - vPx, vPx - uWords[i].zw); free = min(free, smoothstep(1., 6., max(o.x, o.y))); } // a line stops where words stand
        float a = free * (1. - smoothstep(.35, 1.15, abs(vAt.x))) * smoothstep(0., 12., up + 3.) * vInk.x * uMuch; gl_FragColor = vec4(mix(vec3(1.), vec3(.07, .085, .095), vInk.y * smoothstep(.25, .8, vAt.y)), a); }`,
  });
  const lines = new Group(); for (const hidden of [false, true]) { const m = new Mesh(quad, line(hidden)); m.frustumCulled = false; m.renderOrder = hidden ? -9 : 50; lines.add(m); } // what a ridge hides stays there, faintly; it is drawn before the person, who hides it altogether

  const marks = places.map((it, i) => {
    const a = document.createElement('a'), title = document.createElement('b'), away = document.createElement('span'); a.className = 'mark'; a.href = `#${it.id}`; title.textContent = it.title; a.append(title, away); holder.append(a);
    const m = { ...it, i, a, away, at: new Vector3(it.x, it.y + .15, it.z), known: false, soon: false, inside: false, asks: false, wait: 0, still: 0, pad: null, edge: 0, turn: 0, last: 0, want: 56, paid: 0, placed: false, plan: { box: { x: 0, y: 0, w: 0, h: 0 }, pole: { x: 0, y: 0, w: 2, h: 0 } }, wake: 0, until: 0, held: false, lit: false, small: false, side: 1, sx: 0, sy: 0, goes: 0, depth: 0, seen: false, far: 0, shown: -1, w: 80, h: 40, x: 0, y: 0, ink: spring(18, 1), words: spring(6, 1), tall: spring(7, .82), faint: spring(5, 1), rest: spring(4, 1), fresh: true };
    m.rest.rest(.40);
    a.addEventListener('click', (e) => { e.preventDefault(); onGo(it.id); });
    for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { a.addEventListener(on, () => { m.held = true; }); a.addEventListener(off, () => { m.held = false; }); }
    return m;
  });
  const by = Object.fromEntries(marks.map((m) => [m.id, m]));
  let now = 0, reach = 1, goal = null, lead = null, guided = false, stay = false, hushed = true, solved = 0;

  const measure = (m) => { m.w = m.a.offsetWidth; m.h = m.a.offsetHeight; };
  document.fonts?.ready.then(() => marks.forEach(measure));

  // ---- room for the words: the line gets longer, or they change to its other side. All of them are planned together, also those the ring reaches next.
  const glow = { x: 0, y: 0, w: 0, h: 0 }, try_ = { box: { x: 0, y: 0, w: 0, h: 0 }, pole: { x: 0, y: 0, w: 2, h: 0 } }, plan = [];
  /** Where words and line would be. */
  function lay(m, side, tall, it) { const top = m.sy - tall; it.box.x = side > 0 ? m.sx + 9 : m.sx - 9 - m.w; it.box.y = top; it.box.w = m.w; it.box.h = m.h; it.pole.x = m.sx - 1; it.pole.y = top; it.pole.h = tall; return it; }
  /** How bad that would be. */
  function weigh(m, side, tall, W, H, taken) {
    const { box, pole } = lay(m, side, tall, try_); let cost = tall * .24 + Math.max(0, 18 - box.x) * 40 + Math.max(0, box.x + box.w - W + 18) * 40 + Math.max(0, 14 - box.y) * 40;
    if (lead && lead !== m && lead.edge > .05) cost += over(box, lead, 10) * 3; // the words that wait at the edge
    if (glow.w && m.i < N - 1) cost += over(box, glow, 4) * 2 + over(pole, glow) * 5; // nothing stands before the far fire
    for (const t of taken) if (t.w) cost += over(box, t, 10) * .5 + over(pole, t, 0) * .1;
    for (const o of plan) if (o !== m && o.placed) cost += over(box, o.plan.box, 9) * 3 + over(box, o.plan.pole, 7) * 2.2 + over(pole, o.plan.box, 7) * 2.2;
    const n = needs(box.x, box.y, box.w, box.h, m.pad?.ink ?? 0); return n ? cost + n.need * 150 : cost; // quiet ground, where letters need no help
  }
  function solve(W, H, taken, since) {
    const end = marks[N - 1]; glow.w = end.inside ? 30 : 0; Object.assign(glow, { x: end.sx - 15, y: end.sy - 18, h: 34 });
    plan.length = 0; for (const m of marks) if (m.inside && (m.full || m.soon)) { plan.push(m); m.placed = !m.fresh; if (m.placed) lay(m, m.side, m.tall.to, m.plan); }
    plan.sort(byRank);
    for (let round = 0; round < 4; round++) {
      let moved = false;
      for (const m of plan) {
        const base = m.small ? 40 : 56; let side = m.side, tall = base, least = Infinity;
        for (let s = 0; s < 2; s++) for (let k = 0; k < 13; k++) { const cost = weigh(m, s ? -m.side : m.side, base + k * STEP, W, H, taken); if (cost < least) { least = cost; side = s ? -m.side : m.side; tall = base + k * STEP; } }
        if (!m.fresh && m.words.x > .02) { const cost = weigh(m, m.side, m.tall.to, W, H, taken); if (!round) m.paid *= Math.exp(-.4 * since); if (m.still < .7 || cost < Math.max(least, m.paid) + (m.still < 4 ? 400 : side === m.side ? 60 : 120)) continue; } // what is being read stays, unless something really gets in its way; only after some seconds a better place is reason enough (the lines of the scan fade meanwhile), and never twice in a moment, while the eye swings round
        m.paid = least; if (m.placed && side === m.side && Math.abs(tall - m.want) < 1) continue;
        moved = true; if (side !== m.side || Math.abs(tall - m.want) > 1) m.still = 0; if (!m.fresh && (side !== m.side || m.words.x < .5)) m.words.rest(0); if (side !== m.side) { m.side = side; m.a.classList.toggle('left', side < 0); } // words that have hardly come do not wander: they come again
        m.want = tall; m.placed = true; lay(m, side, tall, m.plan); if (!m.fresh) m.tall.to = tall;
      }
      if (!moved) break;
    }
    for (const m of plan) if (m.full && m.fresh) { m.tall.to = m.want; m.fresh = false; }
  }
  const byRank = (a, b) => (b === lead) - (a === lead) || a.far - b.far;
  /** Whoever walks by hand is shown the next cold hearth: the nearest one, and the same until another is much nearer. */
  function next() { let it = null; for (const m of marks) if ((!m.lit || m.i === N - 1) && m.far > 7 && (!it || (m.i < N - 1 && m.far - (m === lead ? 15 : 0) < it.far - (it === lead ? 15 : 0)))) it = m; return it; }
  /** Out of the picture words wait at its edge, on the side to which one has to turn, at the height where they are read best. m.edge: how far they have come there (0..1). */
  function hold(m, W, H) {
    m.edge = 0; m.goes = m.sy - Math.max(24, m.fresh ? m.want : m.tall.to); if (m !== lead) return; const off = Math.abs(m.turn), k = m.edge = clamp((off - Math.atan(reach) * .96) / .22, 0, 1), side = Math.sign(m.turn) || 1, right = W - 20 - m.w;
    if (k && side !== m.last) { if (off > 2.4) m.words.rest(0); m.last = side; } // right behind the eye they change from one edge to the other, unseen
    m.x = off > 1.4 ? (side > 0 ? right : 20) : clamp(m.x, 20, right); const much = k * k * (3 - 2 * k); m.y = clamp(mix(m.y, H * m.rest.x, much), 24, H - 130); m.goes = clamp(mix(m.goes, H * m.rest.to, much), 24, H - 130);
    if (!k || now !== solved) return; let least = 9, best = .40; for (const at of [.40, .33, .47, .26, .19]) { const n = needs(m.x, H * at, m.w, m.h, m.pad?.ink ?? 0), cost = (n?.need ?? 0) + Math.abs(at - .40) * .5 + (at === m.rest.to ? 0 : .22); if (cost < least) { least = cost; best = at; } } m.rest.to = best;
  }

  return {
    lines, by, marks,
    /** A ring went out from (x, z): the places light up when it reaches them. ids: only these; from: seconds until it starts. */
    reached(x, z, ids = null, from = 0) {
      for (const m of marks) { if (ids && !ids.includes(m.id)) { m.until = Math.min(m.until, now + .4); continue; } m.wake = now + from + arrival(Math.hypot(m.x - x, m.z - z)); m.until = m.wake + STAY + (ids ? 4 : 0); }
    },
    /** The place somebody walks to keeps its words. */
    goal(id) { goal = by[id] ?? null; if (goal) { goal.known = true; for (const m of marks) if (m !== goal) { m.until = Math.min(m.until, now + .3); m.wake = 0; } } },
    /** guided: the next cold hearth keeps its words, too; stay: all of them do, as long as one looks around. */
    set guided(on) { guided = on; }, set stay(on) { if (stay && !on) for (const m of marks) m.until = Math.min(m.until, now + 2.5); stay = on; },
    lit(id) { if (by[id]) by[id].lit = true; },
    hush(on) { hushed = on; if (on) for (const m of marks) m.until = Math.min(m.until, now); },
    get awake() { return marks.some((m) => m.full); },
    boxes: () => marks.filter((m) => m.asks).map((m) => ({ m, x: m.x, y: m.y, w: m.w, h: m.h, goes: m.goes })),
    /** eye: the camera; from: who walks; taken: boxes other things need; W, H: the window. */
    update(dt, eye, from, taken, W, H) {
      now += dt; size.set(W, H); reach = 1 / eye.projectionMatrix.elements[0]; let busy = false; lead = goal ?? (guided && !hushed ? next() : null);
      for (const m of marks) {
        m.far = m.at.distanceTo(from); v.copy(m.at).applyMatrix4(eye.matrixWorldInverse); const ahead = -v.z; m.turn = Math.atan2(v.x, ahead); v.applyMatrix4(eye.projectionMatrix);
        m.sx = (v.x * .5 + .5) * W; m.sy = (.5 - v.y * .5) * H; m.depth = v.z; const inside = ahead > 2 && m.sx > -20 && m.sx < W + 20 && m.sy > 20 && m.sy < H + 60;
        if (m.wake && now >= m.wake) { m.known = true; m.wake = 0; }
        const near = m.far < 7; m.inside = inside && !hushed && !near; m.seen = (inside || (m === lead && !near)) && !hushed; m.soon = m.wake > 0;
        m.full = !hushed && !near && (m === lead || m.held || (m.known && !m.wake && (stay || now < m.until))); const tick = !hushed && m.known && !near && !m.full && !m.lit && ahead < 900;
        if (!m.full && !m.words.to) { m.fresh = m.fresh || m.words.x < .02; }
        if (m.full && m.tall.to < 24) m.fresh = true; // called again while its words were still going: it stands up anew
        if (m.full && !inside && m.fresh) { m.tall.to = m.want; m.fresh = false; } m.wait = m.full && m.seen ? m.wait + dt : 0; m.still = m.asks ? m.still + dt : 0; m.words.to = m.wait > 0 && (m.words.to || m.pad?.age > 1 && m.still > .3 || m.wait > 1.2) ? 1 : 0; m.faint.to = inside && (m.full || tick) ? (m.full ? .95 : .6) : 0; if (!m.full && m.words.x < .06) m.tall.to = tick ? 13 : 0; // first the line comes; the words when it is known what they will stand against and their place is settled (both happens while the ring is still on its way to them); and they go before it sinks
        m.asks = m.seen && (m.full || (m.soon && m.placed) || m.words.x > .02); if (!m.asks && m.pad) { m.pad.measured = false; m.pad.age = 0; }
        busy ||= m.full && m.fresh;
        const metres = Math.round(m.far); if (metres !== m.shown && (m.asks || m.soon)) { const was = m.away.textContent.length; m.away.textContent = `${metres} m`; m.shown = metres; if (m.away.textContent.length !== was) measure(m); }
        const small = ahead > 260; if (small !== m.small && m.words.x < .02) { m.small = small; m.a.classList.toggle('small', small); measure(m); }
      }
      if (busy || now - solved > .22) { solve(W, H, taken, now - solved); solved = now; }
      marks.forEach((m, i) => {
        for (const s of [m.words, m.tall, m.faint, m.ink, m.rest]) s.step(dt);
        const tall = Math.max(0, m.tall.x), o = clamp(m.words.x, 0, 1) * clamp((tall - 24) / 14, 0, 1);
        m.x = m.side > 0 ? m.sx + 9 : m.sx - 9 - m.w; m.y = m.sy - tall; hold(m, W, H);
        if (o > .3) words[i].set(m.x, m.y, m.x + m.w, m.y + m.h); else words[i].setScalar(1e5);
        const show = o > .004; if (show || m.drawn) { m.a.style.transform = `translate3d(${m.x.toFixed(2)}px, ${(m.y - 1).toFixed(2)}px, 0)`; m.a.style.opacity = o.toFixed(3); m.drawn = show; }
        const awake = m.seen && (m.known || m === lead); if (awake !== m.awake) { m.awake = awake; m.a.classList.toggle('awake', awake); m.a.tabIndex = awake ? 0 : -1; m.a.setAttribute('aria-hidden', !awake); }
        if (awake && !show) m.a.style.transform = `translate3d(${(m.sx - 20).toFixed(1)}px, ${(m.sy - 34).toFixed(1)}px, 0)`; // where one points at the tick
        const n = Math.round(255 - 233 * clamp(m.ink.x, 0, 1)); if (n !== m.grey) { m.grey = n; m.a.classList.toggle('graphite', n < 128); m.a.style.color = `rgb(${n} ${Math.min(255, n + 3)} ${Math.min(255, n + 5)})`; }
        foot.setXYZW(i, m.sx, m.sy, tall, clamp(m.depth - 2e-6, -1, 1)); look.setXY(i, clamp(m.faint.x, 0, 1), clamp(m.ink.x, 0, 1));
      });
      foot.needsUpdate = look.needsUpdate = true;
    },
  };
}
