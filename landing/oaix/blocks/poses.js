// Where every block stands in every picture. The floor is y = 0. A place is { p: position, q: turn, s: size }.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { cast, index, letters } from './cast.js';

const RAD = Math.PI / 180, e = new Euler(0, 0, 0, 'YXZ'), q0 = new Quaternion(), v0 = new Vector3(), Z = new Vector3(0, 0, 1);
export const newPlaces = () => cast.map((c) => ({ p: new Vector3(), q: new Quaternion(), s: c.size ?? 1, squash: new Vector3(1, 1, 1), here: false }));
const set = (to, x, y, z, turn, lean, roll, s) => { to.p.set(x, y, z); to.q.setFromEuler(e.set(lean * RAD, turn * RAD, roll * RAD)); to.s = s; to.squash.set(1, 1, 1); to.here = true; };

/** The loose blocks: x, y, z, turn around y, lean around x, roll around z. Turned like things on a table seen from the corner: one side towards the window, one away from it. */
const loose = {
  ring:   [-1.6, 5.6, 0, -39, 6, 0],
  bone:   [1.5, 6.95, -1.2, -34, 2, 13],
  arch:   [2.2, 4.3, .1, -36, 2, -10],
  beam:   [-1.8, 3.1, .3, -33, 3, -12],
  green:  [-2.7, .8, .1, -37, 0, -37],
  column: [.42, 1.2, .2, 0, 38, -8],
  brick:  [2.62, 1.12, .7, -35, 0, -31],
};
/** Outside the picture, where the others wait. */
export const outside = { stroke: [9.5, 8, -6, 0, 0, 60], dot: [1.9, 11, 0, 0, 0, 0], rosy: [-10, 9, -5, 0, 0, 0], pale: [10, 1.5, 5, 0, 0, 0], ball: [-9, 1, 7, 0, 0, 0], cone: [8, 9, 4, 0, 0, 30] };
export function wait(to) { cast.forEach((c, i) => { const o = outside[c.id] ?? loose[c.id]; set(to[i], ...o, c.size ?? 1); to[i].here = false; }); }
/** Aside, just outside the window: where blocks go that a small picture does not need. edge: half the width of what is seen. */
const sides = { ring: [-1, 2.2, 0], arch: [-1, 3.4, -1.5], beam: [-1, .8, 1.2], bone: [1, 3.6, -1.2], stroke: [1, 1.6, 1.2], column: [1, 1.0, 0], dot: [1, 4.2, 0], brick: [-1, 1.2, 2], rosy: [-1, 3.8, -2], green: [1, 3.9, -2], pale: [1, .8, 2.4], ball: [-1, 2.6, 2.4], cone: [1, 2.8, -.5] };
export function aside(to, edge) { cast.forEach((c, i) => { const [side, y, z] = sides[c.id]; set(to[i], side * (edge + 2.4 + Math.max(0, -z) * .5), y, z, 0, 0, side * -70, c.size ?? 1); to[i].here = false; }); }
/** Where the middle of every letter stands in OAiX and in XiAO: x and y. In one line it is spaced by eye, round next to round closer than straight next to straight; a phone gets two lines. */
const lines = {
  one: { O: [[-4.02, 0], [4.02, 0]], A: [[-.56, 0], [.56, 0]], i: [[1.92, 0], [-1.92, 0]], X: [[4.24, 0], [-4.24, 0]] },
  two: { O: [[-1.72, 3.62], [1.72, 0]], A: [[1.72, 3.62], [-1.72, 0]], i: [[-1.72, 0], [1.72, 3.62]], X: [[1.72, 0], [-1.72, 3.62]] },
};
/** The small pieces circle around the whole word, low in front of it and high behind: half width, height and depth of their way, how it leans,
 *  its middle, where they start (degrees, against the clock from the right), degrees in a second, size. */
export const moons = {
  brick: { wide: 6.2, high: 1.45, deep: 3.0, lean: .03, y: 1.8, at: 170, speed: 5.0, size: .3 },
  rosy:  { wide: 5.95, high: 1.7, deep: 3.1, lean: .015, y: 2.05, at: 94, speed: 6.4, size: .37 },
  green: { wide: 6.1, high: 1.6, deep: 3.2, lean: .03, y: 1.95, at: 38, speed: 5.6, size: .4 },
  pale:  { wide: 6.2, high: 1.3, deep: 3.0, lean: -.03, y: 1.72, at: -38, speed: 5.9, size: .47 },
  ball:  { wide: 6.05, high: 1.55, deep: 3.0, lean: -.015, y: 1.9, at: -112, speed: 6.1, size: .34 },
};
export const FLOAT = .22; // the word hangs just above the floor

/** The word as this window shows it. stands: as above, middle: its height, ways: the ways of the small pieces, news: counts the changes. */
export const form = { two: false, stands: lines.one, middle: 1.7, ways: {}, news: 0 };
/** edge: how far to the sides the small pieces may go. */
export function setForm(two, edge) {
  Object.assign(form, { two, stands: two ? lines.two : lines.one, middle: two ? 3.6 : 1.7 }); form.news++;
  for (const id in moons) { const m = moons[id]; form.ways[id] = { ...m, wide: Math.min(m.wide * (two ? .78 : 1), edge * m.wide / 6.2), ...(two ? { high: m.high * 2.1, deep: m.deep * 1.05, y: 3.75 + (m.y - 1.9) } : {}) }; }
}
setForm(false, 9);

/** What moves the letters: how each is turned (degrees: around y, x, z), lifted and pressed; the angle of every small piece. blocks.js lets it live. */
export const newMood = () => ({ turn: { O: [-17, 0, 0], A: [-15, 0, 0], i: [-15, 0, 0], X: [-13, 0, 0] }, lift: { O: 0, A: 0, i: 0, X: 0 }, press: { O: 0, A: 0, i: 0, X: 0 }, way: Object.fromEntries(Object.entries(moons).map(([id, m]) => [id, m.at])) });
/** O and A pass in front, i and X behind, when the four change places: how deep, when they go. */
export const swap = { O: [2.72, 0, .79], A: [.56, .18, .85], i: [-1.68, .1, .8], X: [-2.97, .04, .95] };
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };

const L = new Quaternion(), tangent = new Vector3(), up = new Vector3(), face = new Vector3(), M = new Matrix4();
/** A point on the way of a small piece. */
export function onWay(id, angle, to) { const m = form.ways[id], c = Math.cos(angle * RAD), s = Math.sin(angle * RAD), r = s * (1.3 - .3 * s * s); return to.set(m.wide * c, m.y + m.high * r + m.lean * m.wide * c, -m.deep * r); } // soon low in front, soon high behind
/** A piece on its way: lying along it, its round side outwards, its face to the viewer. */
function onItsWay(id, angle, t) {
  const m = form.ways[id], c = Math.cos(angle * RAD), s = Math.sin(angle * RAD); onWay(id, angle, t.p);
  const d = c * (1.3 - .9 * s * s); tangent.set(-m.wide * s, m.high * d - m.lean * m.wide * s, -m.deep * d * .3).normalize(); /* at the sides it would show only its end: there it stands up a little */ face.set(.25, .35, 1).addScaledVector(tangent, -tangent.dot(face.set(.25, .35, 1))).normalize(); up.crossVectors(face, tangent);
  t.q.setFromRotationMatrix(M.makeBasis(tangent, up, face)); t.s = m.size; t.squash.set(1, 1, 1); t.here = true;
}
export const arrange = {
  loose(to) { cast.forEach((c, i) => { const l = loose[c.id]; to[i].here = !!l; if (l) set(to[i], ...l, 1); }); },
  letters(to, mood) { word(to, mood, 0); },
  xiao(to, mood) { word(to, mood, 1); },
};
/** The word: t = 0 reads OAiX, t = 1 reads XiAO, between them the letters walk around each other. */
export function word(to, mood, t = 0) {
  for (const p of to) p.here = false;
  for (const name in letters) {
    const [deep, from, until] = swap[name], u = (t - from) / (until - from), k = smooth(u), arc = u > 0 && u < 1 ? Math.sin(Math.PI * k) : 0, turn = mood.turn[name], press = mood.press[name], wide = 1 - press * .45, tall = 1 + press, [[x0, y0], [x1, y1]] = form.stands[name], side = Math.sign(x1 - x0);
    L.setFromEuler(e.set(turn[1] * RAD, (turn[0] + arc * 30 * side) * RAD, (turn[2] - arc * 7 * side) * RAD));
    for (const id in letters[name]) {
      const [dx, dy, dz, roll] = letters[name][id], p = to[index[id]]; v0.set(dx * wide, dy * tall - 1.5, dz).applyQuaternion(L);
      p.p.set(x0 + (x1 - x0) * k + v0.x, y0 + (y1 - y0) * k + FLOAT + 1.5 + mood.lift[name] + arc * .35 + v0.y, arc * deep + v0.z); p.q.copy(L).multiply(q0.setFromAxisAngle(Z, roll && Math.atan(Math.tan(roll) * tall / wide))); p.s = 1; p.here = true;
      if (roll) p.squash.set(1 + press * .3, 1 - press * .3, 1); else p.squash.set(wide, tall, 1);
    }
  }
  for (const id in moons) onItsWay(id, mood.way[id], to[index[id]]);
}
