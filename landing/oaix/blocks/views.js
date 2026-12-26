// Where the camera stands, so that the blocks fill the room the page leaves them (page/README.md has the numbers).
import { Vector3 } from 'three';
const RAD = Math.PI / 180;
/** middle and size of what is to be seen (size on the picture plane), how far the camera looks down, its lens. */
const subject = { loose: { at: [.02, 3.72, 0], size: [7.8, 8.35], down: 20, fov: 24 }, letters: { at: [0, 1.72, 0], size: [11.3, 3.4], down: 11, fov: 24 }, lines: { at: [0, 3.5, 0], size: [6.5, 7], down: 9, fov: 24 } };
/** On a phone the word takes two lines. */
export const twoLines = (w, h) => w < .7 * h;
const wordIn = (w, h) => (twoLines(w, h) ? 'lines' : 'letters');
/** Free room on the page: middle and size in shares of the window. The word stands where a short line below it leaves it; for a long answer the page moves it up (out.crown, out.foot: from where to where the word and what circles it reach, in pixels). */
function room(name, w, h) {
  const wide = w > 1.05 * h, m = Math.min(72, Math.max(24, w * .0445)) / w;
  if (name === 'loose') return wide ? [(.51 + 1 - m) / 2 + .003, .5, 1 - m - .51, .8] : [.5, .715, 1 - m, .49];
  const k = Math.min(1, Math.max(0, (h - 390) / 250)); // a window as low as a phone on its side: smaller and higher
  return wide ? [.5, .375 + .08 * k, .78, .33 + .07 * k] : name === 'lines' ? [.5, .43, .84, .44] : [.5, .495, .88, .36];
}
/** For small pictures: how much bigger than the letters they may be, and half the width of the window in their units. A picture is up to 4.5 high and stands on the floor, which words below it have moved up a little; in a low or upright window it stays below the words at the top. */
export function pictureRoom(w, h) {
  const name = wordIn(w, h), [, middle, rw, rh] = room(name, w, h), { size, at } = subject[name], wide = w > 1.05 * h, high = Math.max(size[0] / rw / (w / h), size[1] / rh);
  const floor = middle - (wide ? .08 : 0) + at[1] * .98 / high, top = h < 520 || !wide ? (Math.min(72, Math.max(24, w * .0445)) + (wide ? 32 : 54)) / h : .02;
  return { big: Math.min(2, high * w / h * rw / 6.6, (floor - top) * high / 4.5), edge: high * w / h / 2 };
}
export function frames(name, w, h, out) {
  if (name !== 'loose') name = wordIn(w, h); const { at, size, down, fov } = subject[name], [x, y, rw, rh] = room(name, w, h), tan = Math.tan(fov * RAD / 2), s = Math.sin(down * RAD), c = Math.cos(down * RAD);
  const high = Math.max(size[0] / rw / (w / h), size[1] / rh), d = high / 2 / tan, right = (.5 - x) * high * w / h, up = (y - .5) * high; // units the window is high at the distance of the blocks
  out.target ??= new Vector3(); out.position ??= new Vector3(); out.target.set(at[0] + right, at[1] + up * c, at[2] - up * s); out.position.set(out.target.x, out.target.y + s * d, out.target.z + c * d); out.fov = fov; out.top = out.target.y + high / 2 / c; out.crown = (y - (size[1] / 2 + .8) * c / high) * h; out.foot = (y + (at[1] + .8) * c / high) * h; return out;
}
