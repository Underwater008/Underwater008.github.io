// The story of the page: a picture, a scan, a way down, seven cold hearths, and a voice that answers. What things look like is made in works/, far/, near/ and walker/.
import { PerspectiveCamera, Vector3, WebGLRenderTarget } from 'three';
import { answer, greeting } from '../shared/talk.js';
import { createPace } from '../shared/pace.js';
import { person, work } from '../shared/works.js';
import { arrival, scan as ring, shared } from './look.js';
import { createStage } from './stage.js';
import { createFires } from './works/fires.js';
import { createGoal } from './works/goal.js';
import { createHand } from './works/hand.js';
import { createList } from './works/list.js';
import { createMarks } from './works/marks.js';
import { createPainting, lensFor, still } from './works/painting.js';
import { createShade } from './works/shade.js';
import { createSound } from './works/sound.js';
import { createTime } from './works/time.js';
import { createWind } from './works/wind.js';
import { createWords } from './works/words.js';

const asked = new URLSearchParams(location.search);
const ORDER = ['uncredited', 'stellarune', 'junk', 'masterworks', 'fu', 'erose', 'udream'], REACH = 1.72; // seconds until a scan is at the far fire
const $ = (id) => document.getElementById(id), canvas = $('land'), field = $('question'), DEG = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(hover: none), (pointer: coarse)');
const START = { x: -2.75, z: -45 }; // where the person stands in the painting

const time = createTime(), words = createWords({ calm, moved: () => measure() }), wind = createWind(shared, calm);
let state = 'picture'; // picture → overlook → walk → arrive → site; asking and the list are possible everywhere
let land = null, walker = null, rig = null, fires = null, marks = null, ready = false, wanted = false, goal = null, wish = null, idle = 0, told = false, seenLand = false, listening = 0;
let scene = time.chapter(), stage = null, painting = null, shade = null, pace = null, spot = null;
const sound = createSound($('sound'));

// ---------------------------------------------------------------- what stays lit while this tab lives
const memory = { read() { try { return JSON.parse(sessionStorage.getItem('valley') ?? '[]'); } catch { return []; } }, write(ids) { try { sessionStorage.setItem('valley', JSON.stringify(ids)); } catch { /* not allowed here */ } } };

// ---------------------------------------------------------------- the story
const inLand = () => state !== 'picture';
const here = () => (walker ? walker.position : START);

/** The signature of the page: a ring runs over the land, and what it reaches answers. */
function scan(ids = null) {
  if (shared.uScan.value.some((s) => s.z >= 0 && s.z < .45)) return;
  if (!calm.matches || !inLand()) ring(here().x, here().z, 1); sound.scan(); time.after(REACH, () => { listening = Math.min(2.2, listening + 1.1); });
  if (inLand()) marks?.reached(here().x, here().z, ids);
}

/** From the painting into the land: the ring takes the painting away, then the eye rises. */
function rise(ids = null) {
  if (!stage || state !== 'picture') return; wanted = true; if (!ready) return patience();
  state = 'overlook'; words.showName(false); painting.leave(); marks.hush(false); seenLand = true; idle = 0;
  if (calm.matches) shared.uScan.value.forEach((s) => { s.z = -1; }); else if (!shared.uScan.value.some((s) => s.z >= 0 && s.z < .3)) { shared.uScan.value.forEach((s) => { s.z = -1; }); ring(START.x, START.z, 1); }
  scene.end(); if (calm.matches) return fade(() => { painting.dispose(); look('overlook'); }, () => { scene.after(.7, () => marks.reached(here().x, here().z, ids)); hint(); }); // first the new view is measured, then the titles look for quiet ground in it
  scene.after(1.15, () => look('overlook'));
  scene.after(4.2, () => { ring(here().x, here().z, 1); sound.scan(); marks.reached(here().x, here().z, ids); }); // when the eye has nearly come to rest
  scene.after(8.5, hint);
}
function look(view, options) { rig.to(view, options); }
/** Somebody wants to go down, and the land is not there yet. */
function patience() {
  const say = () => { if (!ready && !words.talking) words.tell(lost ? 'The land did not load. All works are under Works.' : 'The land is still loading.', lost ? 12 : 60); };
  if (lost) return say(); if (!waiting) time.after(calm.matches ? .3 : 2.5, say); waiting = true;
}
let waiting = false, lost = false;

/** Said once, when it is needed. */
function hint() {
  if (told || state !== 'overlook') return; if (words.talking) { scene.after(1, hint); return; } told = true;
  words.tell(touch.matches ? 'Tap a name to walk there.' : 'W A S D to walk, Enter to ask.', 9);
}

/** The person sets off. */
function goTo(id) {
  if (!ready || state === 'picture') { wish = id; if (state === 'picture') { if (!painting?.leaving) scan(); rise([id]); if (ready) scene.after(calm.matches ? 1.2 : 4.6, () => { if (wish) { const it = wish; wish = null; goTo(it); } }); else words.tell('The land is still loading.', 60); } return; }
  if (state === 'arrive') { wish = id; return; }
  if (words.here === id) return; if (goal === id) return hurry();
  scene.end(); leave(); if (words.own) words.hush(); goal = id; state = 'walk'; idle = 0; told = true;
  if (calm.matches) return fade(() => { place(id); });
  const site = land.sites[id], from = walker.position, way = wayTo(id);
  walker.go(way, () => arrive(id)); marks.goal(id); words.whisper(`On the way to ${id === 'xiao' ? person.short : work(id).title}.`); look('follow'); walker.look(null);
  const left = Math.hypot(from.x - site.x, from.z - site.z);
  if (left > 45) scene.after(5, () => { if (goal === id) look('wide'); });
  if (left > 330) scene.after(13, () => { if (goal === id) leap(id); });
}
const wayTo = (id) => land.route({ x: walker.position.x, z: walker.position.z }, land.sites[id]).map(([x, z]) => [x, z]);
/** Whoever asks twice is in a hurry: they trot. */
function hurry() { if (goal && !calm.matches) walker.go(wayTo(goal), ((id) => () => arrive(id))(goal), { run: true }); }
/** The last fire lies far out on the plain. When they are on their way the picture goes, and comes back where the fire is near. */
function leap(id) {
  const way = wayTo(id), from = walker.position; let i = way.length - 1, left = 0; while (i > 0 && left < 74) { left += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]); i--; }
  let cut = Math.hypot(way[0][0] - from.x, way[0][1] - from.z); for (let k = 0; k < i; k++) cut += Math.hypot(way[k + 1][0] - way[k][0], way[k + 1][1] - way[k][1]); if (cut < 60) return;
  fade(() => { walked += cut; const [x, z] = way[i], [nx, nz] = way[i + 1]; walker.place(x, z, Math.atan2(x - nx, z - nz)); walker.go(way.slice(i + 1), () => arrive(id)); look('follow', { cut: true }); });
}

/** At a cold hearth: the wood is laid down, it catches, the words come. */
function arrive(id) {
  scene.end(); state = 'arrive'; goal = null; marks.goal(null); marks.hush(true); const site = land.sites[id];
  look('site', { site, id }); walker.look(new Vector3(site.x, site.y + .4, site.z));
  if (id === 'xiao' || fires.burns(id)) return scene.after(.8, () => stay(id));
  walker.layWood(new Vector3(site.x, land.height(site.x, site.z), site.z)).then(() => {
    fires.lay(id, false, true); scene.after(.5, () => { fires.light(id); sound.catches(); marks.lit(id); list.lit(id); keep(); });
    scene.after(1.9, () => stay(id));
  });
}
function stay(id) {
  state = 'site'; idle = 0; showWork(id); if (wish && wish !== id) { const next = wish; wish = null; scene.after(1.5, () => goTo(next)); }
}
function showWork(id) {
  if (id === 'xiao') return words.show({ id, title: person.name, when: person.trade, line: walked > 200 ? `You walked ${(walked / 1000).toFixed(1)} km to this fire.` : '', link: person.email, href: `mailto:${person.email}`, label: `Write to ${person.email}` });
  const it = work(id), i = ORDER.indexOf(id), next = [...ORDER.slice(i + 1), ...ORDER.slice(0, i)].find((k) => !fires.burns(k)) ?? 'xiao';
  words.show({ id, title: it.title, when: `${it.kind}, ${it.year}`, line: it.line, link: 'Open', href: it.href, label: `Open ${it.title} in a new tab`, next: next === 'xiao' ? 'On to the last fire' : `On to ${work(next).title}`, go: () => goTo(next) });
}
function leave() { words.leave(); marks?.hush(false); walker?.look(null); }

/** By hand: whoever steers has the person for themselves. */
function steer(x, y, run) {
  if (!inLand() || !ready) { if (y > 0 && !inLand()) { if (!painting?.leaving) scan(); rise(); } return; }
  if (state === 'arrive') return;
  const moving = Math.hypot(x, y) > .05; idle = 0;
  if (!moving) { hands.on = false; walker.steer(0, 0, false); return; }
  if (!hands.on || rig.view !== 'follow') { hands.on = true; hands.until = time.now + (rig.view === 'follow' ? 0 : 1.6); hands.turn = walker.heading; }
  if (state !== 'walk' || goal) { scene.end(); goal = null; marks.goal(null); state = 'walk'; told = true; }
  if (rig.view !== 'follow') look('follow');
  hands.x = x; hands.y = y; hands.run = run; push();
}
const hands = { on: false, x: 0, y: 0, run: false, turn: 0, until: 0 }, ahead = new Vector3();
/** Right and forward as the eye sees them; while the eye still swings behind the person: as the person stands. */
function push() {
  let turn = hands.turn; if (time.now >= hands.until) { rig.camera.getWorldDirection(ahead); turn = Math.atan2(-ahead.x, -ahead.z); }
  const s = Math.sin(turn), c = Math.cos(turn); walker.steer(hands.x * c - hands.y * s, -hands.x * s - hands.y * c, hands.run);
}

/** A tap: on the ground, to go there; on the sky or far away, a scan. */
function tap(x, y) {
  field.blur(); idle = 0;
  if (state === 'picture') { scan(); return rise(); }
  if (!ready || state === 'arrive') return;
  const p = ground(x, y); if (!p) return scan();
  const near = Object.entries(land.sites).find(([, s]) => Math.hypot(s.x - p.x, s.z - p.z) < 3.2); if (near) return goTo(near[0]);
  scene.end(); leave(); goal = null; marks.goal(null); state = 'walk'; told = true;
  if (calm.matches) return;
  walker.go(land.route({ x: walker.position.x, z: walker.position.z }, { x: p.x, z: p.z }), () => { idle = 0; }); spot.show(p.x, p.z, p.distanceTo(rig.camera.position)); look('follow');
}
const from = new Vector3(), way = new Vector3(), kept = new Vector3();
function ground(x, y) {
  from.setFromMatrixPosition(rig.camera.matrixWorld); way.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(rig.camera).sub(from).normalize(); let before = 0;
  for (let t = 1; t < 1500; t += Math.max(.5, t * .02)) {
    if (from.y + way.y * t < land.height(from.x + way.x * t, from.z + way.z * t)) {
      for (let i = 0, a = before, b = t; i < 18; i++) { t = (a + b) / 2; if (from.y + way.y * t < land.height(from.x + way.x * t, from.z + way.z * t)) b = t; else a = t; }
      const p = new Vector3(from.x + way.x * t, 0, from.z + way.z * t); kept.copy(p); land.keep(kept); if (Math.hypot(kept.x - p.x, kept.z - p.z) > 6) return null; p.copy(kept); return p;
    }
    before = t;
  }
  return null;
}

/** The next place on the way, or the one before: for the wheel. */
function onward(way) {
  if (state === 'picture') { if (way > 0) { scan(); rise(); } return; }
  if (!ready || state === 'arrive') return;
  const all = [...ORDER, 'xiao'], at = goal ?? words.here; let i = at ? all.indexOf(at) + way : -1;
  if (goal && way > 0) return hurry(); // already on the way
  if (!at) { const d = all.map((id) => Math.hypot(land.sites[id].x - here().x, land.sites[id].z - here().z)); i = d.indexOf(Math.min(...d)); if (way > 0 && fires.burns(all[i])) i++; if (way < 0) i--; }
  if (i < 0) return overlook(); if (i < all.length) goTo(all[i]);
}
function overlook() {
  if (!ready || state === 'arrive') return; scene.end(); leave(); goal = null; marks.goal(null); walker.stop(); state = 'overlook';
  if (calm.matches) return fade(() => look('overlook', { cut: true }), () => scene.after(.7, () => marks.reached(here().x, here().z)));
  look('overlook'); scene.after(2.2, () => scan());
}

/** Escape: one step back. */
function back() {
  if (words.talking) { const own = words.own; words.hush(); if (!own) return; } // a hint is no step
  if (state === 'walk' && (goal || walker.speed > .2)) { scene.end(); goal = null; marks.goal(null); walker.stop(); walker.steer(0, 0, false); look('follow'); return; }
  if (state === 'walk' || state === 'site') overlook();
}

async function question(text) {
  const said = answer(text), was = state; idle = 0; words.heard(text);
  if (was === 'picture') { scan(); rise(said.works.length ? said.works : null); } else scan(said.works.length ? said.works : null);
  if (inLand() || !touch.matches) field.blur();
  if (words.here) marks?.hush(!said.works.length);
  talking = text; time.after(was === 'picture' ? REACH : 1, async () => {
    if (talking !== text) return; const whole = await words.speak(text, () => { listening = Math.min(1.6, listening + .11); }); if (!whole) return;
    if (!ready && wanted) time.after(4, () => { if (!ready) words.tell('The land is still loading.', 60); });
  });
  if (said.go && said.works.length === 1) { if (was === 'picture') wish = said.works[0]; time.after(was === 'picture' ? (calm.matches ? 2 : 5.4) : 1.6, () => { if (talking === text) { wish = null; goTo(said.works[0]); } }); }
}
let talking = null, greeted = false;

/** Without a walking camera: the picture goes away and comes back somewhere else. */
function fade(change, after = () => {}) {
  canvas.classList.add('away'); time.after(.4, () => { change(); settle(); canvas.classList.remove('away'); after(); });
}
function settle() { for (let i = 0; i < 240; i++) { walker.update(1 / 60); rig.update(1 / 60); } } // unseen, until the eye stands still
function place(id) {
  const site = land.sites[id], a = (site.turn ?? 0) * DEG; walker.stop(); const x = site.x + Math.sin(a) * 1.5, z = site.z + Math.cos(a) * 1.5; walker.place(x, z, a); goal = null; marks.goal(null);
  if (id !== 'xiao' && !fires.burns(id)) { fires.lay(id, true); fires.light(id, true); marks.lit(id); list.lit(id); keep(); bundle(walker); }
  marks.hush(true); look('site', { site, id, cut: true }); state = 'site'; stay(id);
}

/** What is still on their back after four branches for every hearth. */
function bundle(person) { person.load = 30 - 4 * ORDER.filter((id) => fires.burns(id)).length; }
function keep() { memory.write(ORDER.filter((id) => fires.burns(id))); if (ORDER.every((id) => fires.burns(id))) wind.clear(); }

// ---------------------------------------------------------------- words and picture
const list = createList({ onGo: hasGL() ? (id) => goTo(id) : null });
function hasGL() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

$('ask').addEventListener('submit', (e) => {
  e.preventDefault(); const text = field.value.trim(); if (text) return question(text);
  field.blur(); scan(); if (!inLand()) rise();
});
field.addEventListener('focus', () => { if (greeted) return; greeted = true; if (!words.talking && !field.value) words.tell(greeting, 8); });
field.addEventListener('input', () => { listening = Math.min(1, listening + .16); });

createHand(canvas, field, {
  point(x, y, dx, far, type, held) {
    painting?.point(x, y, dx, far); if (!calm.matches && type === 'mouse') painting?.look(x, y);
    if (!calm.matches) rig?.point?.(x, y); idle = Math.min(idle, 4);
  },
  look(dx, dy) { if (state === 'picture') { if (!calm.matches) { drift.x -= dx / innerWidth * 2.6; drift.y += dy / innerHeight * 2.6; painting?.look(drift.x, drift.y); rig?.point?.(drift.x, drift.y); } } else if (ready && !calm.matches) { idle = 0; if (rig.view === 'wide') look('follow'); rig.drag(dx * -.22, dy * -.18); } },
  rest(type) { if (type !== 'mouse') { drift.x = drift.y = 0; painting?.look(0, 0); rig?.point?.(0, 0); } },
  tap, steer, scan: () => { scan(); if (!inLand()) rise(); }, ask() { if (inLand()) field.focus(); else { scan(); rise(); } }, away() { field.value = ''; field.blur(); words.hush(); talking = null; }, back, on: onward,
}, () => inLand());
const drift = { x: 0, y: 0 };

/** Where words stand the picture has to be quiet. */
function measure() {
  if (!stage) return; const k = stage.renderer.getPixelRatio(), H = innerHeight;
  if (painting?.alive) [words.name, words.answer].forEach((e, i) => { const b = e.getBoundingClientRect(); if (i === 0 && painting.leaving) return; if (b.height) painting.quiet(i, b.left * k, (H - b.bottom) * k, b.right * k, (H - b.top) * k); else painting.quiet(i, -1e4, -1e4, -1e4, -1e4); });
}

const pads = [];
function shadeWords(dt) {
  pads.length = 0; if (!seenLand) return pads;
  const on = (id, element, shown, soft, set = {}) => {
    const p = shade.pad(id), b = element.getBoundingClientRect(); Object.assign(p, set); p.soft = soft; p.on += ((shown ? 1 : 0) - p.on) * (1 - Math.exp(-dt * 5)); 
    if (b.width) { p.x = b.left; p.y = b.top; p.w = b.width; p.h = b.height; } pads.push(p); return p;
  };
  on('field', $('ask'), true, 130, { least: .10, foot: true }); on('corner', $('corner'), true, 130, { least: .10, foot: true });
  on('answer', words.answer, words.talking, 120, { least: .12 }); on('place', words.place, !!words.here && !words.place.classList.contains('gone'), 150, { least: .12 });
  for (const b of marks.boxes()) { const p = shade.pad(b.m.id); p.two = true; p.soft = 38; p.on = list.open ? 0 : Math.min(1, b.m.words.x); p.x = b.x; p.y = b.y; p.w = b.w; p.h = b.h; b.m.pad = p; if (b.m.words.x < .08) p.measured = false; b.m.ink.to = p.ink; if (b.m.words.x < .1) b.m.ink.rest(p.ink); pads.push(p); }
  return pads;
}
/** Boxes the titles in the land keep away from. */
const taken = Array.from({ length: 5 }, () => ({ x: 0, y: 0, w: 0, h: 0 })), foot = new Vector3(), head = new Vector3();
function keepFree() {
  foot.copy(walker.position).project(rig.camera); head.copy(walker.position); head.y += 2; head.project(rig.camera); const h = Math.abs(foot.y - head.y) * .5 * innerHeight, t = taken[0];
  if (foot.z < 1 && h < innerHeight) Object.assign(t, { x: (foot.x * .5 + .5) * innerWidth - h * .4, y: (.5 - head.y * .5) * innerHeight - h * .1, w: h * .8, h: h * 1.15 }); else t.w = t.h = 0;
  [$('ask'), $('corner'), words.talking ? words.answer : null, words.here ? words.place : null].forEach((e, i) => { const b = e?.getBoundingClientRect(), q = taken[i + 1]; if (b) Object.assign(q, { x: b.left, y: b.top, w: b.width, h: b.height }); else q.w = q.h = 0; });
  return taken;
}

// ---------------------------------------------------------------- the clock
function update(dt) {
  time.tick(dt); wind.update(dt); words.update(dt); painting.update(dt);
  listening = Math.max(0, listening - dt * .5); flame += (.62 + listening * .5 - flame) * Math.min(1, dt * 5); painting.fire(flame); painting.dim.to = words.talking && !seenLand ? 1 : 0;
  if (!ready) return;
  if (hands.on) push();
  const x = walker.position.x, z = walker.position.z, had = walker.load; walker.update(dt); if (walker.load < had && state === 'arrive') time.after(1.95, sound.wood); walked += Math.min(.2, Math.hypot(walker.position.x - x, walker.position.z - z)); rig.update(dt); land.update(dt, rig.camera, walker); fires.update(dt, rig.camera, walker, flame);
  if (!inLand()) return;
  idle += dt; settleStory();
  marks.update(dt, rig.camera, walker.position, keepFree(), stage.width, stage.height); spot.update(dt); sound.update(dt, heard); marks.lines.visible = !list.open;
}
/** What there is to hear where the person stands. */
const air = { gust: 0, high: 1, wet: 1, stream: 0, fire: 0, side: 0 };
function heard() {
  const p = here(); let near = 1e9; air.gust = shared.uWind.value.z; air.high = Math.min(1, Math.max(0, p.y / 110)); air.wet = shared.uRain.value; air.stream = Math.min(1, Math.max(0, (60 - p.y) / 58)); air.fire = 0;
  for (const f of fires.all) if (f.lit) { const d = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z); if (d < near) { near = d; air.fire = f.power / (1 + (d / 3.2) ** 2); const e = rig.camera.matrixWorld.elements; air.side = ((f.x - p.x) * e[0] + (f.z - p.z) * e[2]) / (d + 1); } }
  return air;
}
let flame = .62, walked = 0;

/** What happens by itself: the eye comes back before the arrival, a hearth is found by walking up to it, words go when one walks on. */
function settleStory() {
  const p = walker.position;
  if (state === 'walk' && goal) { const s = land.sites[goal], d = Math.hypot(s.x - p.x, s.z - p.z); if (d < 16 && rig.view === 'wide') look('follow'); return; }
  if (state !== 'walk' && state !== 'site') return;
  for (const [id, s] of Object.entries(land.sites)) {
    const d = Math.hypot(s.x - p.x, s.z - p.z), dark = id !== 'xiao' && !fires.burns(id);
    if (state === 'walk' && d < 2.9 && (dark ? !hands.on || towards(s) : !hands.on && walker.speed < .3)) { hands.on = false; goTo(id); return; }
    if (words.here === id && d > 4.2) { state = 'walk'; leave(); }
  }
  if (state === 'walk' && !goal && !hands.on && idle > 9 && rig.view === 'follow' && walker.speed > .5) look('wide');
}
const towards = (s) => { const dx = s.x - walker.position.x, dz = s.z - walker.position.z, l = Math.hypot(dx, dz) || 1; return -Math.sin(walker.heading) * dx / l - Math.cos(walker.heading) * dz / l > .5; };

const still0 = new PerspectiveCamera();
function draw(s) {
  const beat = performance.now(); if (!window.debug?.step && lastBeat) pace.frame((beat - lastBeat) / 1000); lastBeat = document.hidden ? 0 : beat;
  const seesLand = ready && seenLand; let dt = Math.min(.1, Math.max(0, time.now - drawn)); drawn = time.now;
  if (seesLand) land.draw(s, rig.camera); else { s.renderer.setRenderTarget(null); s.renderer.setClearColor(0x0c0e0f); s.renderer.clear(); }
  if (painting.alive) painting.draw(s.renderer, ready ? rig.camera : null, dt);
  if (seesLand) shade.draw(shadeWords(dt), s.width, s.height, dt);
}
let drawn = 0, lastBeat = 0;

const size = { w: 0, h: 0, n: null };
/** Where the name ends (0..1 of the width) while it stands up on the black cliff: the eye never turns that away. */
const nameEnds = (w = innerWidth, h = innerHeight) => (words.name.offsetTop < h * .5 ? (words.name.offsetLeft + words.name.offsetWidth) / w : null);
function resize(w, h) {
  const n = nameEnds(w, h), same = w === size.w && h === size.h && n === size.n; painting?.resize(w, h, n); land?.resize?.(w, h);
  if (!same) rig?.resize(w, h, n); // fewer pixels are no new view
  Object.assign(size, { w, h, n }); words.makeRoom();
}

// ---------------------------------------------------------------- beginning
async function begin() {
  if (!hasGL()) { // the words, the chat and the works are still there
    const show = () => still(canvas, lensFor(innerWidth, innerHeight, nameEnds())); show(); addEventListener('resize', show); setInterval(() => { time.tick(.05); words.update(.05); }, 50); return;
  }
  painting = createPainting(calm); stage = createStage(canvas, { update, draw, resize }); shade = createShade(stage.renderer);
  pace = createPace({ lowest: Math.max(.4, .6 / Math.min(devicePixelRatio || 1, 1.5)), onChange: (d) => { stage.detail = d; stage.fit(); measure(); } });
  if (asked.has('debug')) window.debug = { ...window.debug, story: { goTo, scan, rise, question, steer, tap, onward, overlook, get state() { return state; }, get goal() { return goal; } }, time, words, shared, painting, shade, get land() { return land; }, get walker() { return walker; }, get rig() { return rig; }, get fires() { return fires; }, get marks() { return marks; } };
  stage.start(); document.fonts?.ready.then(() => { resize(innerWidth, innerHeight); });
  await painting.loaded;
  try { await grow(); } catch (e) { console.error(e); lost = true; if (wanted && !words.talking) patience(); }
}

/** The land, while the painting is looked at. */
async function grow() {
  const parts = await import('./parts.js'), made = await parts.createLand(stage.renderer), person = parts.createWalker(made); await person.ready; const eye = parts.createRig(made, person); await eye.ready; eye.resize(stage.width, stage.height, nameEnds()); made.resize?.(stage.width, stage.height);
  fires = createFires(made, [...ORDER, 'xiao'], stage); marks = createMarks([...ORDER, 'xiao'].map((id) => ({ id, title: id === 'xiao' ? 'Xiao' : work(id).title, x: made.sites[id].x, y: made.sites[id].y, z: made.sites[id].z })), $('marks'), { onGo: goTo, needs: shade.needs });
  spot = createGoal(made); stage.scene.add(made.group, person.group, fires.group, marks.lines, spot.mesh);
  for (const id of memory.read()) if (ORDER.includes(id)) { fires.lay(id, true); fires.light(id, true); marks.lit(id); list.lit(id); }
  bundle(person); if (ORDER.every((id) => fires.burns(id))) wind.clear(1e3);
  eye.update(1 / 60); fires.update(1 / 60, eye.camera, person, .62); await Promise.all([stage.scene, made.far.pictures.scene, made.far.pictures.mirrorScene].map((s) => stage.renderer.compileAsync(s, eye.camera)));
  const small = new WebGLRenderTarget(8, 8); stage.renderer.setRenderTarget(small); made.draw(stage, eye.camera); stage.renderer.setRenderTarget(null); small.dispose(); // everything is on the card before it is seen
  land = made; walker = person; rig = eye; person.onStep?.((it) => sound.step(it)); person.onStaff?.((it) => sound.staff(it)); ready = true;
  if (words.talking && /still loading/.test(words.answer.textContent)) words.hush();
  if (wanted) { scan(); rise(); if (wish) scene.after(5, () => { if (wish) { const it = wish; wish = null; goTo(it); } }); }
}

// ---------------------------------------------------------------- the window
// a keyboard on the screen: the page stands in what is left above it
const seen = () => { const v = visualViewport, keys = v.scale < 1.02 && innerHeight - v.height > 120; Object.assign($('ask').parentElement.style, keys ? { top: `${v.offsetTop}px`, bottom: 'auto', height: `${v.height}px` } : { top: '', bottom: '', height: '' }); words.makeRoom(); };
visualViewport?.addEventListener('resize', seen); visualViewport?.addEventListener('scroll', seen);
// the graphics card took everything away: once it is back, a fresh start; the fires are remembered
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (stage) stage.running = false; });
canvas.addEventListener('webglcontextrestored', () => { let often = 0; try { often = +sessionStorage.getItem('valley-lost') || 0; sessionStorage.setItem('valley-lost', often + 1); } catch { often = 9; } if (often < 4) location.reload(); });

begin();
