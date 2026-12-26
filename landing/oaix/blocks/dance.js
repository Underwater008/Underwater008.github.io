// How blocks get from one picture into another: every block takes a curve of its own, turns in the air and arrives in its own time.
import { Quaternion, Vector3 } from 'three';
import { cast } from './cast.js';
import { form } from './poses.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], TAU = Math.PI * 2, spin = new Quaternion(), axis = new Vector3(), way = new Vector3();
/** id: [begins, ends, up, towards the viewer, whole turns, around, waits at (seen from its place), share of its time in which it slides from there]. */
export const letters = {
  ring:   [.01, .47, 1.7, 2.57, 1, Y],
  arch:   [.05, .56, 1, -1.8, -1, Y],
  column: [.10, .61, 2.41, 1.17, 1, X],
  bone:   [.12, .65, .37, -2.11, -1, Z],
  green:  [.08, .73, .71, 3.85, 1, X],
  brick:  [.13, .72, 1.8, 4.4, 2, X],
  stroke: [.24, .87, .44, 1.93, 1, Z, [.35, .3, 1.15], .26],
  rosy:   [.34, .90, .5, 0, 1, X],
  pale:   [.40, .94, 0, 0, 1, X],
  ball:   [.30, .88, 0, 0, 0, Y],
  cone:   [.36, .92, 0, 0, 1, X],
  beam:   [.31, .95, .8, 1.4, 1, Y, [2.6, 0, .74], .34],
  dot:    [.66, 1.0, 0, 0, 0, X, [0, 4.6, 0], 1],
};
const FRONT = [0, 1.2, 4.8]; // where the word has two lines, the dot of the i comes from the front: above it stands the O
/** Between two pictures without a dance of their own. */
export const plain = Object.fromEntries(cast.map((c, i) => [c.id, [i * .035, .62 + i * .034, .5 + (i % 3) * .3, i % 2 ? 1.3 : -1.1, i % 3 ? 0 : 1, i % 2 ? X : Y]]));

/** Found by a search (no block passes through another): from the letters into every small picture. */
export const toPictures = {
  face: { ring: [0, .72, .62, -3.25], arch: [.03, .62, .84, 1.71], beam: [0, .68, 1.69, -.81], column: [.12, .78, .5, 1.3], bone: [.05, .67, .82, -.87], green: [.18, 1, 1.72, -.01], brick: [.19, .77, .36, -.59], stroke: [.09, .68, 1.1, .54], dot: [0, .6, 1.1, -1.1], rosy: [.19, .9, .5, 1.3], pale: [.12, .73, .48, -.69], ball: [.13, .73, 1.1, 1.3], cone: [.14, .74, .5, -1.1] },
  joystick: { ring: [0, .55, .35, 1.32], arch: [.04, .7, .56, 3.55], beam: [0, .77, 1.96, -.73], column: [.12, .78, .5, 1.3], bone: [.07, .75, .16, -2.33], green: [.06, .67, 1.1, 1.3], brick: [.14, .84, .62, -1.23], stroke: [.1, .68, 1.02, .92], dot: [0, .6, 1.1, -1.1], rosy: [.11, .7, .58, 1.48], pale: [.12, .74, .41, -.39], ball: [.21, .94, 1.1, 1.3], cone: [.14, .74, .5, -1.1] },
  pencil: { ring: [0, .59, .92, .99], arch: [.02, .58, 1.81, -.1], beam: [0, 1, .47, 2.63], column: [.05, .66, .41, 1.51], bone: [.05, .66, .8, -1.1], green: [.05, .64, 1.5, 1.39], brick: [.17, .83, .33, -.93], stroke: [.06, .65, 1.05, 1.37], dot: [0, .6, 1.1, -1.1], rosy: [.09, .73, .53, 1.25], pale: [.15, .77, 1.59, -2.23], ball: [.13, .73, 1.1, 1.3], cone: [.23, .95, .3, -1.13] },
  sea: { ring: [.07, .73, .48, -1.1], arch: [.12, .72, .88, 3.34], beam: [.12, .57, 2.99, 1.71], column: [.04, .64, .55, 1.18], bone: [.05, .66, .8, -1.1], green: [.14, .82, 1.1, 1.3], brick: [.13, .95, .6, -.07], stroke: [.08, .69, .8, 1.3], dot: [0, .6, 1.1, -1.1], rosy: [.25, .87, -.54, -1.71], pale: [.19, .98, 1.3, .9], ball: [.21, .94, 1.1, 1.3], cone: [.14, .74, .5, -1.1] },
  house: { ring: [.01, .62, .6, -.99], arch: [.09, .74, .8, 1.3], beam: [.07, .59, 2.52, .44], column: [.05, .64, 1.04, 2.32], bone: [.16, .86, .68, -2.32], green: [.14, 1, 2.71, 2.25], brick: [.14, .84, .59, -1.47], stroke: [.19, .9, .86, 1.84], dot: [0, .6, 1.1, -1.1], rosy: [.11, .71, .5, 1.3], pale: [.18, .9, 1.71, -.13], ball: [.13, .73, 1.1, 1.3], cone: [.14, .74, .5, -1.1] },
  planet: { ring: [.08, .72, .5, -1.1], arch: [.09, .52, 1.39, 2.54], beam: [.08, .59, 2.22, 3.53], column: [.06, .68, .45, 1.48], bone: [.04, .69, .45, -.99], green: [.05, .66, 1.22, 1.21], brick: [.08, .7, .23, -1.63], stroke: [.18, .63, .25, 1.6], dot: [0, .6, 1.1, -1.1], rosy: [.11, .71, .44, 1.44], pale: [.09, .77, 1.86, -2.29], ball: [.19, .96, 2.14, .45], cone: [.14, .74, .5, -1.1] },
  question: { ring: [0, .62, .69, -1.32], arch: [.08, .79, 1.1, 1.3], beam: [.02, .7, 2.24, .04], column: [.12, .78, .5, 1.3], bone: [.04, .67, .69, -1.28], green: [.06, .65, 1.52, 1.15], brick: [.07, .64, .31, -.07], stroke: [.04, .65, 1.2, .88], dot: [0, .6, 1.1, -1.1], rosy: [.11, .71, .5, 1.3], pale: [.12, .72, .75, -1.05], ball: [.21, .94, 1.1, 1.3], cone: [.14, .74, .5, -1.1] },
};
for (const steps of Object.values(toPictures)) for (const id in steps) steps[id] = [...steps[id], ...plain[id].slice(4)];

const clamp = (x) => Math.min(1, Math.max(0, x));
/** Starts softly and arrives with a little speed left, which the springs turn into a small overshoot. */
const go = (u) => { const s = u * u * (3 - 2 * u); return s + (u * u * (2 - u) - s) * .45; };
const slide = (u) => u * u * (3 - 2 * u);

/** Mixes the places a and b (0..1) into out. dance: 'letters' for the way from the loose picture into the word. */
export function mix(a, b, t, out, dance) {
  const steps = dance === 'letters' ? letters : toPictures[dance] ?? plain;
  t = clamp(t);
  for (let i = 0; i < cast.length; i++) {
    const A = a[i], B = b[i], o = out[i], [from, until, up, near, turns, around, wait, last] = steps[cast[i].id], u = clamp((t - from) / (until - from)); let k = go(u);
    o.here = u <= 0 ? A.here : u >= 1 ? B.here : A.here || B.here; o.moving = u > 0 && u < 1;
    way.copy(B.p); let arc = Math.sin(Math.PI * k);
    if (wait) { const [wx, wy, wz] = form.two && last === 1 ? FRONT : wait; // first to a place beside its own, then it slides in, from the side and from the front, or falls
      const v = clamp((u - (1 - last)) / last), rest = last === 1 ? 1 - v * v : 1 - slide(clamp(v * 1.25)), press = 1 - slide(clamp((v - .62) / .38)); way.x += wx * rest; way.y += wy * rest; way.z += wz * (last === 1 ? rest : press);
      if (last === 1) { k = 1; arc = 0; } else { k = go(clamp(u / (1 - last * .8))); arc = Math.sin(Math.PI * k); }
    }
    o.p.lerpVectors(A.p, way, k); o.p.y += up * arc; o.p.z += near * arc;
    o.q.slerpQuaternions(A.q, B.q, k); if (turns && k > 0 && k < 1) o.q.premultiply(spin.setFromAxisAngle(axis.fromArray(around), turns * TAU * k));
    o.s = A.s + (B.s - A.s) * k; o.squash.lerpVectors(A.squash, B.squash, k);
    if (last === 1 && u <= 0) o.here = A.here;
  }
}
