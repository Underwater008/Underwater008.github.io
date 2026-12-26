// Who plays: the blocks OAIX is made of, their sizes and paints, and how they stand as letters.
// A letter is 3 units high (three times the small figure), stands on y = 0 with the middle of its feet at x = 0, z = 0, and faces +z.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import * as kit from '../kit.js';

export const HEIGHT = 3;
/** On the way from the letters to the planet (0..1): when each letter touches the ground. From then on the planet's own letter stands there. */
export const LANDS = { O: .485, A: .507, i: .528, X: .55 };
const STROKE = .72, DEEP = .8; export const SOFT = .055; // width of a stroke, depth, roundness of the edges

/** How finely the blocks of OAIX itself are cut: rows of vertices close enough to carry soft light. */
export const fine = { step: .11, round: 3, around: 72, skin: true };

/** Every shape once. `make` builds it (options as in kit.js); `bend`, `half` describe the same body to the light, see light.js. */
export const shapes = {
  ring:   { make: (o) => kit.ring(1.54, 1.54 - STROKE, DEEP, SOFT, o),      kind: 'ring',     half: [STROKE / 2, 9, DEEP / 2], radius: 1.54 - STROKE / 2 },
  arch:   { make: (o) => kit.arch(2.5, 3.02, STROKE, DEEP, SOFT, o),        kind: 'arch',     half: [STROKE / 2, 9, DEEP / 2], radius: 1.25 - STROKE / 2, spring: .26, foot: -1.51 },
  beam:   { make: (o) => kit.bar(3.04, .6, .66, SOFT, o),                   kind: 'bar',      half: [1.52, .3, .33] },
  stroke: { make: (o) => kit.bar(3.44, STROKE, .62, SOFT, o),               kind: 'bar',      half: [1.72, STROKE / 2, .31] },
  brick:  { make: (o) => kit.bar(2.2, .92, .92, SOFT, o),                   kind: 'bar',      half: [1.1, .46, .46] },
  column: { make: (o) => kit.cylinder(.41, 1.94, SOFT, o),                  kind: 'cylinder', half: [.41, .97, .41] },
  dot:    { make: (o) => kit.cylinder(.41, .72, SOFT, o),                   kind: 'cylinder', half: [.41, .36, .41] },
  arc:    { make: (o) => kit.arc(1.98, 1.22, DEEP, 1.4, SOFT, o),           kind: 'arc',      half: [.38, 1.12, DEEP / 2],     radius: 1.6 },
  ball:   { make: (o) => kit.ball(.7, { ...o, around: o?.skin ? 56 : 16 }),  kind: 'ball',     half: [.7, 9, 9] },
  cone:   { make: (o) => kit.cone(.7, 1.4, 0, SOFT, { ...o, around: o?.skin ? 56 : 16 }), kind: 'cone', half: [1, .7, 9], radius: .7, spring: 1.4 },
};

/** The blocks. Those with `size` are smaller sisters of their shape. */
export const cast = [
  { id: 'ring', shape: 'ring', paint: 'blue' },
  { id: 'arch', shape: 'arch', paint: 'red' },
  { id: 'beam', shape: 'beam', paint: 'yellow' },
  { id: 'column', shape: 'column', paint: 'purple' },
  { id: 'bone', shape: 'stroke', paint: 'bone' },
  { id: 'green', shape: 'arc', paint: 'green' },
  { id: 'brick', shape: 'brick', paint: 'black' },
  { id: 'stroke', shape: 'stroke', paint: 'green' },
  { id: 'dot', shape: 'dot', paint: 'black' },
  { id: 'rosy', shape: 'arc', paint: 'red', size: .37 },
  { id: 'pale', shape: 'arc', paint: 'white', size: .47 },
  { id: 'ball', shape: 'ball', paint: '#ee8431', size: .34 },
  { id: 'cone', shape: 'cone', paint: 'bone', size: .4 },
];
export const index = Object.fromEntries(cast.map((c, i) => [c.id, i]));

const LEAN = 48.4 * Math.PI / 180; // of the strokes of the X, from the horizontal
/** Which block goes where in its letter: [x, y, z, turn around z]. Bars are let into one another, as in a good wooden toy. */
export const letters = {
  O: { ring: [0, 1.5, 0, 0] },
  A: { arch: [0, 1.51, 0, 0], beam: [0, 1.16, .25, 0] },
  i: { column: [0, .97, 0, 0], dot: [0, 2.65, 0, 0] },
  X: { bone: [0, 1.5, -.12, LEAN], stroke: [0, 1.5, .12, -LEAN] },
};

/** The parts of a letter, for whoever builds it elsewhere: [{ id, paint, geometry, matrix }]. */
export function letterParts(name, options) {
  return Object.entries(letters[name]).map(([id, [x, y, z, turn]]) => { const it = cast.find((c) => c.id === id); return { id, paint: it.paint, geometry: shapes[it.shape].make(options), matrix: new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, 0, turn)), new Vector3(1, 1, 1)) }; });
}
