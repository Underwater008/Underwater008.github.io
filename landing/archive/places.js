// Where the windows hang when nothing happens. Far back a part of the exhibition is still in
// order, on a wall that runs away into the white; towards the viewer it has come apart.
//
// Composed by hand, one list for wide screens and one for tall ones. Each line:
//   world, across, up, depth, size, width : height, turn in degrees, variation
// Across and up run from -1 to 1 over the screen, size is a share of the screen, and depth 7 is
// where things are sharp: nearer ones lie out of focus, further ones fade.

const COLUMNS = [ // from the near end of the wall to the far one: upper, middle, lower row
  ['clouds', 'arches', 'wood'], ['night', 'snow', 'poppies'], ['sea', 'sun', 'aurora'],
  ['wood', 'rain', 'dunes'], ['poppies', 'grass', 'night'], ['aurora', 'sea', 'clouds'],
  ['snow', 'night', 'sun'], ['grass', 'clouds', 'rain'], ['dunes', 'arches', 'snow'],
];

export const ON_THE_WALL = -69; // degrees

/** The wall. `x` and `z`: its near end, `rows`: how high they hang, `seen`: half of what the screen sees at depth 1. */
const wall = ({ x, z, rows, seen: [sx, sy] }) => COLUMNS.flatMap((column, i) => column.map((name, r) => {
  const depth = z + i * 2.75, w = 2.65, h = 1.95;
  return [name, (x - i * 1.02) / depth / sx, rows[r] / depth / sy, depth, Math.sqrt(w * h) / depth / 0.82, w / h, ON_THE_WALL, ((i * 5 + r * 3) % 10) / 10 + 0.05];
}));

export const wide = {
  heart: [-0.60, -0.36], // what one drifts towards: the gap with the name
  list: [
    ['sun', 0.34, 0.05, 7, 0.5, 0.68, -7, 0.5],
    // very near, cut by the edge of the screen
    ['poppies', 1.0, -1.02, 2.7, 0.5, 1.35, -16, 0.32],
    // come off the wall
    ['dunes', -0.565, 0.745, 9.5, 0.1, 1.5, 24, 0.5],
    ['night', 0.835, 0.33, 8.4, 0.2, 0.42, -30, 0.5],
    ['arches', 0.92, -0.34, 9.5, 0.13, 1.4, -24, 0.5],
    ['sea', -0.075, -0.56, 9.5, 0.115, 1.55, 8, 0.4],
    ['rain', -0.225, -0.85, 12, 0.058, 0.62, 16, 0.4],
    ['aurora', 0.99, 0.9, 11, 0.09, 0.8, -30, 0.4],
    ...wall({ x: 0.35, z: 14.4, rows: [5.5, 3.05, 0.6], seen: [0.5186, 0.3241] }),
  ],
};

export const tall = {
  heart: [-0.35, -0.42],
  list: [
    ['sun', 0.27, 0.26, 7, 0.53, 0.7, -8, 0.5],
    ['poppies', 0.98, -0.95, 2.7, 0.42, 0.85, -14, 0.32],
    ['dunes', -0.62, 0.84, 9, 0.18, 1.45, 24, 0.5],
    ['arches', -0.78, -0.1, 9.5, 0.12, 1.4, 20, 0.5],
    ['night', 0.98, 0.93, 8.5, 0.2, 0.5, -26, 0.5],
    ...wall({ x: 1.9, z: 11, rows: [7.0, 4.5, 2.0], seen: [0.279, 0.605] }),
  ],
};
