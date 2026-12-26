// Titles that stand in the land: a hair-thin line up from each place, beside its top the title and the distance.
// The words are links in the page, the lines are drawn in the land, so that a ridge in front hides their feet.
import { Float32BufferAttribute, GreaterDepth, Group, InstancedBufferAttribute, InstancedBufferGeometry, LessEqualDepth, Mesh, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';
import { arrival } from '../look.js';
import { spring } from './spring.js';

const STEP = 22, STAY = 11, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const over = (a, b, m = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + m) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + m);

/** places: [{ id, title, x, y, z }], from near to far. onGo(id): somebody chose one. */
export function createMarks(places, holder, { onGo, needs = () => null }) {
  const N = places.length, v = new Vector3(), size = new Vector2(1, 1), words = places.map(() => new Vector4(1e5, 1e5, 1e5, 1e5));
  const quad = new InstancedBufferGeometry(); quad.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const foot = new InstancedBufferAttribute(new Float32Array(N * 4), 4), look = new InstancedBufferAttribute(new Float32Array(N * 2), 2);
  quad.setAttribute('foot', foot); quad.setAttribute('ink', look);
  const line = (hidden) => new ShaderMaterial({
    transparent: true, depthWrite: false, depthFunc: hidden ? GreaterDepth : LessEqualDepth, uniforms: { uSize: { value: size }, uWords: { value: words }, uMuch: { value: hidden ? .20 : 1 } },
    vertexShader: `attribute vec4 foot; attribute vec2 ink; uniform vec2 uSize; varying vec3 vAt; varying vec2 vInk, vPx;
      void main() { vInk = ink; vAt = vec3(position.x * 2., position.y, foot.z); vec2 p = vec2(foot.x + position.x * 2., foot.y - position.y * foot.z); vPx = p; gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., foot.w, 1.); if (ink.x <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec3 vAt; varying vec2 vInk, vPx; uniform float uMuch; uniform vec4 uWords[${N}];
      void main() { float up = vAt.y * vAt.z, free = 1.; for (int i = 0; i < ${N}; i++) { vec2 o = max(uWords[i].xy - vPx, vPx - uWords[i].zw); free = min(free, smoothstep(1., 6., max(o.x, o.y))); } // a line stops where words stand
        float a = free * (1. - smoothstep(.35, 1.15, abs(vAt.x))) * smoothstep(0., 12., up + 3.) * vInk.x * uMuch; gl_FragColor = vec4(mix(vec3(1.), vec3(.07, .085, .095), vInk.y * smoothstep(.25, .8, vAt.y)), a); }`,
  });
  const lines = new Group(); for (const hidden of [false, true]) { const m = new Mesh(quad, line(hidden)); m.frustumCulled = false; m.renderOrder = 50; lines.add(m); } // what a ridge hides stays there, faintly

  const marks = places.map((it, i) => {
    const a = document.createElement('a'), title = document.createElement('b'), away = document.createElement('span'); a.className = 'mark'; a.href = `#${it.id}`; title.textContent = it.title; a.append(title, away); holder.append(a);
    const m = { ...it, i, a, away, at: new Vector3(it.x, it.y + .15, it.z), known: false, soon: false, inside: false, want: 56, paid: 0, placed: false, plan: { box: { x: 0, y: 0, w: 0, h: 0 }, pole: { x: 0, y: 0, w: 2, h: 0 } }, wake: 0, until: 0, held: false, lit: false, small: false, side: 1, sx: 0, sy: 0, depth: 0, seen: false, far: 0, shown: -1, w: 80, h: 40, x: 0, y: 0, ink: spring(7, 1), wantInk: 0, words: spring(6, 1), tall: spring(7, .82), faint: spring(5, 1), fresh: true };
    a.addEventListener('click', (e) => { e.preventDefault(); onGo(it.id); });
    for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { a.addEventListener(on, () => { m.held = true; }); a.addEventListener(off, () => { m.held = false; }); }
    return m;
  });
  const by = Object.fromEntries(marks.map((m) => [m.id, m]));
  let now = 0, goal = null, hushed = true, solved = 0, only = null;

  const measure = (m) => { m.w = m.a.offsetWidth; m.h = m.a.offsetHeight; };
  document.fonts?.ready.then(() => marks.forEach(measure));

  // ---- room for the words: the line gets longer, or they change to its other side. All of them are planned together, also those the ring reaches next.
  const try_ = { box: { x: 0, y: 0, w: 0, h: 0 }, pole: { x: 0, y: 0, w: 2, h: 0 } }, plan = [];
  /** Where words and line would be. */
  function lay(m, side, tall, it) { const top = m.sy - tall; it.box.x = side > 0 ? m.sx + 9 : m.sx - 9 - m.w; it.box.y = top; it.box.w = m.w; it.box.h = m.h; it.pole.x = m.sx - 1; it.pole.y = top; it.pole.h = tall; return it; }
  /** How bad that would be. */
  function weigh(m, side, tall, W, H, taken) {
    const { box, pole } = lay(m, side, tall, try_); let cost = tall * .24 + Math.max(0, 18 - box.x) * 40 + Math.max(0, box.x + box.w - W + 18) * 40 + Math.max(0, 14 - box.y) * 40;
    for (const t of taken) if (t.w) cost += over(box, t, 10) * .5 + over(pole, t, 0) * .1;
    for (const o of plan) if (o !== m && o.placed) cost += over(box, o.plan.box, 9) * 3 + over(box, o.plan.pole, 7) * 2.2 + over(pole, o.plan.box, 7) * 2.2;
    const n = needs(box.x, box.y, box.w, box.h, m.pad?.ink ?? 0); return n ? cost + n.need * 180 : cost; // quiet ground, where letters need no help
  }
  function solve(W, H, taken, since) {
    plan.length = 0; for (const m of marks) if (m.inside && (m.full || m.soon)) { plan.push(m); m.placed = !m.fresh; if (m.placed) lay(m, m.side, m.tall.to, m.plan); }
    plan.sort(byRank);
    for (let round = 0; round < 4; round++) {
      let moved = false;
      for (const m of plan) {
        const base = m.small ? 40 : 56; let side = m.side, tall = base, least = Infinity;
        for (let s = 0; s < 2; s++) for (let k = 0; k < 13; k++) { const cost = weigh(m, s ? -m.side : m.side, base + k * STEP, W, H, taken); if (cost < least) { least = cost; side = s ? -m.side : m.side; tall = base + k * STEP; } }
        if (!m.fresh) { const cost = weigh(m, m.side, m.tall.to, W, H, taken); if (!round) m.paid *= Math.exp(-.4 * since); if (cost < Math.max(least, m.paid) + (side === m.side ? 30 : 80)) continue; } // what is being read stays, unless something really gets in its way; after some seconds a better place is reason enough
        m.paid = least; if (m.placed && side === m.side && Math.abs(tall - m.want) < 1) continue;
        moved = true; if (side !== m.side) { m.side = side; if (!m.fresh) m.words.rest(0); m.a.classList.toggle('left', side < 0); }
        m.want = tall; m.placed = true; lay(m, side, tall, m.plan); if (!m.fresh) m.tall.to = tall;
      }
      if (!moved) break;
    }
    for (const m of plan) if (m.full && m.fresh) { m.tall.to = m.want; m.fresh = false; }
  }
  const byRank = (a, b) => (b === goal) - (a === goal) || a.far - b.far;

  return {
    lines, by, marks,
    /** A ring went out from (x, z): the places light up when it reaches them. ids: only these; from: seconds until it starts. */
    reached(x, z, ids = null, from = 0) {
      only = ids;
      for (const m of marks) { if (ids && !ids.includes(m.id)) { m.until = Math.min(m.until, now + .4); continue; } m.wake = now + from + arrival(Math.hypot(m.x - x, m.z - z)); m.until = m.wake + STAY + (ids ? 4 : 0); }
    },
    /** The place somebody walks to keeps its words. */
    goal(id) { goal = by[id] ?? null; if (goal) { goal.known = true; for (const m of marks) if (m !== goal) { m.until = Math.min(m.until, now + .3); m.wake = 0; } } },
    lit(id) { if (by[id]) by[id].lit = true; },
    hush(on) { hushed = on; if (on) for (const m of marks) m.until = Math.min(m.until, now); },
    get awake() { return marks.some((m) => m.full); },
    boxes: () => marks.filter((m) => m.words.x > .05 && m.seen).map((m) => ({ m, x: m.x, y: m.y, w: m.w, h: m.h })),
    /** eye: the camera; from: who walks; taken: boxes other things need; W, H: the window. */
    update(dt, eye, from, taken, W, H) {
      now += dt; size.set(W, H); let busy = false;
      for (const m of marks) {
        m.far = m.at.distanceTo(from); v.copy(m.at).applyMatrix4(eye.matrixWorldInverse); const ahead = -v.z; v.applyMatrix4(eye.projectionMatrix);
        m.sx = (v.x * .5 + .5) * W; m.sy = (.5 - v.y * .5) * H; m.depth = v.z; const inside = ahead > 2 && m.sx > -20 && m.sx < W + 20 && m.sy > 20 && m.sy < H + 60;
        if (m.wake && now >= m.wake) { m.known = true; m.wake = 0; }
        const near = m.far < 7; m.inside = inside && !hushed && !near; m.seen = inside && !hushed; m.soon = m.wake > 0;
        m.full = !hushed && !near && (m === goal || m.held || (m.known && !m.wake && now < m.until)); const tick = !hushed && m.known && !near && !m.full && !m.lit && ahead < 900;
        if (!m.full && !m.words.to) { m.fresh = m.fresh || m.words.x < .02; }
        if (m.full && m.tall.to < 24) m.fresh = true; // called again while its words were still going: it stands up anew
        m.words.to = m.full && inside ? 1 : 0; m.faint.to = inside && (m.full || tick) ? (m.full ? .95 : .6) : 0; if (!m.full) m.tall.to = tick ? 13 : 0;
        busy ||= m.full && m.fresh;
        const metres = Math.round(m.far); if (metres !== m.shown && (m.words.x > .01 || m.words.to)) { const was = m.away.textContent.length; m.away.textContent = `${metres} m`; m.shown = metres; if (m.away.textContent.length !== was) measure(m); }
        const small = ahead > 260; if (small !== m.small && m.words.x < .02) { m.small = small; m.a.classList.toggle('small', small); measure(m); }
      }
      if (busy || now - solved > .22) { solve(W, H, taken, now - solved); solved = now; }
      marks.forEach((m, i) => {
        for (const s of [m.words, m.tall, m.faint, m.ink]) s.step(dt);
        const tall = Math.max(0, m.tall.x), o = clamp(m.words.x, 0, 1) * clamp((tall - 24) / 14, 0, 1);
        m.x = m.side > 0 ? m.sx + 9 : m.sx - 9 - m.w; m.y = m.sy - tall;
        if (o > .3) words[i].set(m.x, m.y, m.x + m.w, m.y + m.h); else words[i].setScalar(1e5);
        const show = o > .004; if (show || m.drawn) { m.a.style.transform = `translate3d(${m.x.toFixed(2)}px, ${(m.y - 1).toFixed(2)}px, 0)`; m.a.style.opacity = o.toFixed(3); m.drawn = show; }
        const awake = m.seen && (m.known || m === goal); if (awake !== m.awake) { m.awake = awake; m.a.classList.toggle('awake', awake); m.a.tabIndex = awake ? 0 : -1; m.a.setAttribute('aria-hidden', !awake); }
        if (awake && !show) m.a.style.transform = `translate3d(${(m.sx - 20).toFixed(1)}px, ${(m.sy - 34).toFixed(1)}px, 0)`; // where one points at the tick
        const n = Math.round(255 - 233 * clamp(m.ink.x, 0, 1)); if (n !== m.grey) { m.grey = n; m.a.style.color = `rgb(${n} ${Math.min(255, n + 3)} ${Math.min(255, n + 5)})`; }
        foot.setXYZW(i, m.sx, m.sy, tall, clamp(m.depth - 2e-6, -1, 1)); look.setXY(i, clamp(m.faint.x, 0, 1), clamp(m.ink.x, 0, 1));
      });
      foot.needsUpdate = look.needsUpdate = true;
    },
  };
}
