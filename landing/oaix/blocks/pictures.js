// Small pictures OAIX builds from its own blocks while it answers. A picture is a plate, turned a little like the letters; on it every
// block has its place, and most pictures have one thing that moves. The dot of the i is missing in all of them: it is out with the words.
import { Euler, Quaternion, Vector3 } from 'three';
import { index } from './cast.js';

const RAD = Math.PI / 180, plate = new Quaternion(), tipped = new Quaternion(), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), e = new Euler(0, 0, 0, 'YXZ'), { sin, cos, PI } = Math;
let to = null, big = 1;
const plain = {};
/** id at x, y, z of the plate; rolled around z, then leaned around x and turned around y, then tipped around z again (degrees). */
function put(id, x, y, z = 0, roll = 0, { s = 1, turn = 0, lean = 0, tip = 0, wide = 1, tall = 1, deep = 1 } = plain) {
  const o = to[index[id]]; o.p.set(x, y, z).multiplyScalar(big).applyQuaternion(plate); o.q.setFromEuler(e.set(lean * RAD, turn * RAD, roll * RAD)); if (tip) o.q.premultiply(tipped.setFromAxisAngle(Z, tip * RAD)); o.q.premultiply(plate); o.s = s * big; o.squash.set(wide, tall, deep); o.here = true;
}
const bump = (t, every, long) => { const x = (t % every) / long; return x < 1 ? sin(PI * x) ** 2 : 0; };

const draw = {
  /** One eye open, one winks. The open one looks where the pointer is. */
  face(t, { x, y, say }) {
    const wink = bump(t + 2.2, 3.6, .5); put('ring', -1.72, 2.85, 0, 0, { s: .74 }); put('brick', -1.72 + x * .16, 2.85 + y * .15, .06, 0, { s: .56, turn: 90, wide: .4 });
    put('rosy', 1.7, 3.0 - wink * .12, 0, 180, { s: .76, tall: 1 - wink * .35 }); put('column', .02, 2.0, .1, 0, { s: .6 }); put('green', .06, .14 - say * .06, 0, 4 + wink * 5, { s: 1.06, wide: 1 - say * .07, tall: 1 + say * .16 });
  },
  /** A stick to steer with, and a button. */
  joystick(t, { say }) {
    const sway = 12 * sin(t * 1.7) + 6 * sin(t * 2.9 + 1), hit = Math.max(bump(t, 1.5, .28), say * .7), a = -sway * RAD;
    put('bone', 0, .48, 0, 0, { s: 1.22 }); put('column', -.7 + sin(a) * 1.0, .82 + cos(a) * 1.0, 0, sway, { s: .92 }); put('ball', -.7 + sin(a) * 2.35, .82 + cos(a) * 2.35, 0, 0, { s: .98 }); put('brick', 1.2, 1.0 - hit * .13, 0, 0, { s: .38 });
  },
  /** It writes on the page. */
  pencil(t) {
    const x = sin(t * 2.3) * .55, roll = 57 + 5 * sin(t * 2.3 + .7), c = cos(roll * RAD), s = sin(roll * RAD), X = -1.45 + x, y = .08 + .06 * sin(t * 4.6) ** 2, at = (d) => [X + c * d, y + s * d, .4, roll];
    put('cone', X + c * .33, y + s * .33, .4, roll + 90, { s: .49 }); put('beam', ...at(2.17), { s: 1 }); put('brick', ...at(4.03), { s: .6 });
  },
  /** A fish swims through a ring, between weeds. */
  sea(t) {
    const x = .2 * sin(t * .9), y = 2.12 + .1 * sin(t * 1.3), tail = 24 * sin(t * 5.4), sway = 7 * sin(t * 1.1), z = .34;
    put('ring', 0, 2.12, 0, 0, { s: 1.24, tip: 1.6 * sin(t * .8) }); put('ball', -.2 + x, y, z, 0, { s: .84, wide: 1.2 }); put('rosy', .72 + x, y, z, -90, { s: .52, turn: tail }); put('brick', -.52 + x, y + .17, z + .47, 0, { s: .2, turn: 90, wide: .4 });
    put('green', 2.05 + sway * .01, .98, .5, 96 + sway, { s: .8 }); put('pale', -2.4, .68, .4, -94 - sway, { s: .62 });
  },
  /** A roof, a door, a chimney with smoke. */
  house(t) {
    put('arch', 0, 1.26, 0, 0, { s: .83 }); put('bone', -1.02, 2.72, .02, 38, { s: .84 }); put('stroke', 1.0, 2.72, .1, -38, { s: .84 }); put('brick', 1.22, 3.25, -.12, 90, { s: .52 }); put('green', -2.35, .06, .1, 180, { s: .62 });
    put('pale', 1.62 + .1 * sin(t * .8), 4.12 + .08 * sin(t * .6), -.12, 150 + 6 * sin(t * .5), { s: .4 });
  },
  /** A small world with a ring around it. */
  planet(t) { put('ball', 0, 2.2, 0, 0, { s: 1.52 }); put('ring', 0, 2.2, 0, t * 12, { s: 1.62, lean: -74 + 3 * sin(t * .5), tip: -15 + 3 * sin(t * .4), deep: .24 }); },
  /** Asked something it does not know. */
  question(t, { say }) { const tip = 4 * sin(t * 1.4); put('arch', .24, 3.0, 0, -48 + tip * .5, { s: .8 }); put('column', -.16, 1.36, 0, tip * .3, { s: .54 }); put('ball', -.16, .38 + .14 * Math.max(bump(t, 2.2, .5), say), 0, 0, { s: .5 }); },
};
export const pictures = Object.keys(draw);
/** Puts the picture into `out` (places as in poses.js). look: { x, y: where it looks, say: how much it is speaking }. */
export function drawPicture(name, out, time, look, size = 1) { to = out; big = size; plate.setFromAxisAngle(Y, -14 * RAD); draw[name](time, look); }

/** Which picture goes with a question and its answer, or null: then the letters stay. */
export function pictureFor(question = '', works = []) {
  const q = question.toLowerCase(), has = (re) => re.test(q);
  if (has(/^\W*(hi|hello|hey|yo|good (morning|evening|afternoon|night))\b|你好|嗨|\b(who|what) are you\b|\byour name\b|\bare you\b|\b(thanks?|thank you|bye|goodbye|cool|wow)\b|谢谢|再见/)) return 'face';
  if (has(/\b(reach|contact|e-?mail|mail|hire|write|get in touch|tools?|engine|code|coding|built with)\b|联系|邮箱/)) return 'pencil';
  if (works.length === 1) return { uncredited: 'sea', udream: 'sea', stellarune: 'joystick', junk: 'house' }[works[0]] ?? null;
  if (has(/\b(games?|play)\b|游戏/)) return 'joystick';
  if (has(/\b(hold|touch|objects?|physical|hand)\b/)) return null;
  if (works.length) return 'planet';
  return has(/\boaix\b|\bwho\b|\b(xiao|zhixuan)\b|谁/) ? 'xiao' : 'question';
}
