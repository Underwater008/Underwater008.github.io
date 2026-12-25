// The shape of a hand, the crowd on the wall and the people who dance between them.
// A hand is 1 long from the wrist to the tip of the middle finger, thumb to the left. Every shape
// is a list of bones [x1, y1, x2, y2, thickness at the start, thickness at the end].

const DEG = Math.PI / 180;
export const BONES = 20;

export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Angles: 0 points up, positive to the right.
function chain(bones, x, y, thick, links) {
  for (const [length, angle, next] of links) {
    const toX = x + Math.sin(angle * DEG) * length, toY = y + Math.cos(angle * DEG) * length;
    bones.push([x, y, toX, toY, thick, next]);
    [x, y, thick] = [toX, toY, next];
  }
}

const FINGERS = [ // knuckle x and y, angle, length from the knuckle, thickness, how it leans further out
  [-0.150, 0.452, -8.5, 0.468, 0.0500, 2.5],
  [-0.046, 0.484, -1.0, 0.516, 0.0510, 0.5],
  [0.060, 0.468, 6.0, 0.482, 0.0485, -1.5],
  [0.157, 0.408, 16.5, 0.388, 0.0430, -3.5],
];

/** Palm (6 bones), thumb (2), four fingers of 3 bones each. */
export function handBones({ seed, spread = 1, child = false }) {
  const r = random(seed * 7919 + 13), about = (a) => (r() - 0.5) * 2 * a;
  const fat = child ? 1.12 : 1 + about(0.05), long = (child ? 0.92 : 1) + about(0.035);
  const bones = [
    [0.004, 0.10, 0.006, -0.62, 0.128 * fat, 0.150 * fat],
    [-0.052, 0.13, -0.146, 0.448, 0.098 * fat, 0.066 * fat],
    [-0.022, 0.11, -0.044, 0.470, 0.100 * fat, 0.064 * fat],
    [0.026, 0.11, 0.058, 0.455, 0.100 * fat, 0.062 * fat],
    [0.058, 0.13, 0.150, 0.398, 0.094 * fat, 0.060 * fat],
    [-0.040, 0.15, -0.204, 0.292, 0.104 * fat, 0.072 * fat],
  ];
  const thumb = -40 - 10 * spread + about(7);
  chain(bones, -0.204, 0.292, 0.069 * fat, [
    [0.172 * long, thumb, 0.055 * fat],
    [0.108 * long, thumb + 11 + about(6), 0.043 * fat],
  ]);
  const lean = about(2.5);
  for (const [x, y, angle, length, thick, bend] of FINGERS) {
    const a = angle * spread + lean + about(2), t = thick * fat, l = length * long * (1 + about(0.02)) - t * 0.72;
    chain(bones, x, y, t, [[l * 0.47, a, t * 0.96], [l * 0.31, a + bend + about(1.5), t * 0.85], [l * 0.22, a + bend * 2 + about(2), t * 0.70]]);
  }
  return bones;
}

// Thin people. Each limb is a line of points with a thickness at every point.
const limb = (...points) => points.slice(1).map(([x, y, t], i) => [points[i][0], points[i][1], x, y, points[i][2], t]);
const leg = (hip, thigh, knee, calf, ankle, toe) => limb([...hip, 0.047], [...thigh, 0.042], [...knee, 0.022], [...calf, 0.029], [...ankle, 0.012], [...toe, 0.008]);
const arm = (shoulder, elbow, hand) => limb([...shoulder, 0.023], [...elbow, 0.0165], [...hand, 0.009]);
const trunk = (chest, ribs, waist, hip) => limb([...chest, 0.052], [...ribs, 0.043], [...waist, 0.028], [...hip, 0.047]);
const head = (neck, chin, crown) => limb([...neck, 0.019], [...chin, 0.018]).concat(limb([...chin, 0.034], [...crown, 0.031]));
const DANCERS = [
  [ // running after the ball
    head([0.14, 0.86], [0.205, 0.945], [0.225, 0.985]), trunk([0.13, 0.835], [0.09, 0.735], [0.03, 0.625], [-0.01, 0.52]),
    arm([0.14, 0.845], [0.285, 0.725], [0.44, 0.815]), arm([0.12, 0.845], [-0.035, 0.735], [-0.185, 0.83]),
    leg([0.0, 0.515], [0.13, 0.51], [0.265, 0.455], [0.325, 0.36], [0.415, 0.225], [0.50, 0.24]),
    leg([-0.01, 0.51], [-0.11, 0.435], [-0.22, 0.365], [-0.325, 0.37], [-0.475, 0.335], [-0.535, 0.265]),
  ],
  [ // leaping, arms thrown up
    head([0.06, 0.975], [0.10, 1.055], [0.135, 1.09]), trunk([0.055, 0.945], [0.055, 0.845], [0.025, 0.725], [0.0, 0.615]),
    arm([0.07, 0.955], [0.215, 1.035], [0.275, 1.215]), arm([0.04, 0.955], [-0.12, 1.035], [-0.22, 1.20]),
    leg([0.01, 0.61], [0.13, 0.63], [0.265, 0.61], [0.35, 0.54], [0.465, 0.445], [0.545, 0.48]),
    leg([-0.01, 0.605], [-0.115, 0.545], [-0.22, 0.475], [-0.315, 0.505], [-0.435, 0.57], [-0.495, 0.63]),
  ],
  [ // bent low, dancing
    head([0.285, 0.715], [0.365, 0.755], [0.41, 0.765]), trunk([0.27, 0.70], [0.175, 0.67], [0.08, 0.605], [0.0, 0.51]),
    arm([0.265, 0.70], [0.36, 0.55], [0.505, 0.60]), arm([0.245, 0.71], [0.105, 0.81], [-0.065, 0.88]),
    leg([0.01, 0.50], [0.09, 0.395], [0.135, 0.275], [0.085, 0.165], [0.02, 0.03], [0.10, 0.0]),
    leg([-0.015, 0.50], [-0.075, 0.385], [-0.10, 0.265], [-0.165, 0.175], [-0.25, 0.055], [-0.175, 0.012]),
  ],
  [ // reaching for the ball
    head([0.025, 0.90], [0.05, 0.98], [0.075, 1.02]), trunk([0.02, 0.875], [0.03, 0.775], [0.01, 0.645], [0.0, 0.525]),
    arm([0.035, 0.885], [0.17, 0.98], [0.225, 1.165]), arm([0.005, 0.885], [-0.11, 1.0], [-0.055, 1.19]),
    leg([0.01, 0.515], [0.08, 0.405], [0.13, 0.285], [0.15, 0.17], [0.175, 0.03], [0.255, 0.004]),
    leg([-0.01, 0.515], [-0.07, 0.405], [-0.12, 0.29], [-0.175, 0.19], [-0.245, 0.055], [-0.175, 0.016]),
  ],
  [ // a long stride
    head([0.225, 0.86], [0.29, 0.93], [0.32, 0.965]), trunk([0.215, 0.835], [0.155, 0.73], [0.075, 0.62], [0.005, 0.52]),
    arm([0.22, 0.84], [0.245, 0.675], [0.40, 0.65]), arm([0.20, 0.845], [0.04, 0.80], [-0.06, 0.68]),
    leg([0.02, 0.515], [0.16, 0.495], [0.29, 0.435], [0.32, 0.325], [0.355, 0.16], [0.44, 0.165]),
    leg([0.0, 0.51], [-0.085, 0.415], [-0.18, 0.325], [-0.28, 0.28], [-0.42, 0.195], [-0.465, 0.125]),
  ],
].map((limbs) => limbs.flat());

/** What people have left on a wall. x runs from -aspect/2 to aspect/2, y from 0 at the bottom to 1.
 *  Oldest first. `text` is the corner the words take: where the name ends, and its top. */
export function crowd({ aspect, text }) {
  const r = random(41), about = (a) => (r() - 0.5) * 2 * a, pick = (list) => list[Math.floor(r() * list.length)];
  const upright = aspect < 0.8 || aspect / 2 - 0.63 < text.name - 0.03; // no room beside the name: the dancers go above it
  const free = 1 - text.top;
  const size = upright ? 0.215 : Math.min(0.235, 0.36 * free); // of a grown-up's hand
  const focus = upright ? { x: 0.02, y: text.top + free * 0.47 } : { x: Math.min(0.30, aspect * 0.14), y: text.top + free * 0.44 };

  // the ones that are seen first, placed by hand: x and y from the focus in hands, degrees, size, thumb side, pigment
  const heroes = [
    [-0.02, 0.02, -7, 1.12, 1, 'red', 1.15],
    [0.88, 0.20, 13, 1.02, -1, 'white', 1.0],
    [-0.90, 0.26, -19, 1.0, 1, 'dark', 1.05],
    [0.47, 0.98, 4, 0.98, 1, 'red', 1.1],
    [-0.46, 1.10, -11, 0.94, -1, 'black', 1.0],
    [-1.66, -0.12, -27, 0.98, -1, 'yellow', 1.1],
    [1.74, -0.02, 22, 1.04, 1, 'red', 1.1],
    [0.58, -0.62, 24, 0.66, 1, 'yellow', 1.2],
    [1.42, 0.98, 10, 0.92, -1, 'yellow', 0.9],
    [-2.62, 0.66, -16, 1.0, 1, 'red', 1.0],
    [-3.46, 0.02, -28, 1.04, 1, 'dark', 1.1],
    [-3.72, 1.12, -9, 0.96, -1, 'red', 1.05],
    [-2.66, -0.58, -20, 0.68, -1, 'black', 1.1],
  ];
  const hands = [], placed = [], washes = [];
  heroes.forEach(([x, y, angle, s, side, pigment, spread], i) => {
    if (pigment === 'white') washes.push({ x: focus.x + x * size, y: focus.y + (y - 0.05) * size, angle: 0, size: s * size * 1.05, pigment: 'dark', seed: 900 + i });
    placed.push({ x: focus.x + x * size, y: focus.y + y * size, angle: -angle * DEG, size: s * size, side, pigment, spread, seed: 100 + i, child: s < 0.8, hero: true });
  });

  // people playing, on a patch that the hands leave alone
  const tall = upright ? 0.068 : 0.115;
  const stage = upright ? { x: 0.0, y: text.top + 0.075 } : { x: Math.min(text.name + 0.38, aspect / 2 - 0.33), y: 0.165 };
  const patch = [stage.x, stage.y + tall * 0.5, upright ? 0.26 : 0.36, upright ? 0.07 : 0.14];

  // everybody else: a flock that crosses the wall, turning as it goes
  const half = aspect / 2 + 0.12, all = [...placed];
  const floor = (x) => (upright ? stage.y + tall + 0.05 : text.top + 0.045 + 0.02 * Math.sin(x * 5) + (x > stage.x - 0.1 ? 0.05 : 0));
  const ceiling = (x) => 0.935 + 0.035 * Math.sin(x * 4.1 + 1) + 0.02 * Math.sin(x * 9.7);
  for (let i = 0; i < 9000 && all.length < 260; i++) {
    const x = about(half), y = r() * 1.02, child = r() < 0.17, s = size * (child ? 0.60 + r() * 0.12 : 0.86 + r() * 0.22);
    if (y < floor(x) || y > ceiling(x)) continue;
    if (all.some((h) => Math.hypot((h.x - x) * 1.12, h.y - y) < (h.hero ? 0.74 : 0.56) * (h.size + s) / 2)) continue;
    const flock = 26 * Math.sin(x * 2.3 + 0.5) * Math.cos(y * 2.1) + about(20), astray = r() < 0.09 ? about(130) : 0;
    const region = Math.sin(x * 5.3 + y * 3.1) + Math.sin(y * 7.7 - x * 2.2);
    const pigment = r() < 0.62 ? 'red' : region > 0.7 ? pick(['black', 'dark']) : region < -0.7 ? pick(['yellow', 'white']) : pick(['dark', 'dark', 'yellow', 'white', 'black']);
    const hand = { x, y, angle: -(flock + astray) * DEG, size: s, side: r() < 0.5 ? 1 : -1, pigment, spread: 0.5 + r() * 0.8, seed: i + 1, child, print: r() < 0.06 };
    all.push(hand);
    hands.push(hand);
    if (pigment === 'white') washes.push({ x, y, angle: 0, size: s, pigment: r() < 0.7 ? 'red' : 'black', seed: 900 + i });
  }
  hands.sort((a, b) => (a.pigment === 'white') - (b.pigment === 'white') || a.seed - b.seed);
  const white = hands.findIndex((h) => h.pigment === 'white'), firstWhite = white < 0 ? hands.length : white;

  const dots = [];
  const row = (x, y, dx, dy, bow, n, pigment) => { for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5; dots.push({ x: focus.x + (x + dx * t) * size + about(0.002), y: focus.y + (y + dy * t + bow * (0.25 - t * t)) * size + about(0.002), size: size * (0.062 + about(0.007)), pigment, seed: 700 + dots.length }); } };
  row(-1.45, 1.02, 1.15, 0.30, 0.18, 8, 'red');
  row(-1.41, 0.86, 1.15, 0.30, 0.18, 8, 'red');
  row(1.05, -0.62, 0.0, 0.62, 0.0, 5, 'black');

  const steps = [-2.12, -1.08, -0.04, 1.02, 2.04];
  const people = [4, 0, 2, 1, 3].map((pose, i) => ({ x: stage.x + steps[i] * tall, y: stage.y + [-0.03, 0.04, -0.02, 0.10, 0.0][i] * tall, angle: about(0.04), size: tall * [0.88, 1, 0.95, 1, 1.02][i], bones: DANCERS[pose], pigment: 'dark', seed: 800 + i }));
  dots.push({ x: stage.x + 2.2 * tall, y: stage.y + 1.36 * tall, size: tall * 0.1, pigment: 'dark', seed: 790 });

  return { firstWhite, hands: [...hands, ...placed], under: washes, dots, people, focus, size, stage: patch, resting: text.top,
    spot: upright ? { x: -0.10, y: focus.y - 0.62 * size } : { x: focus.x - 2.45 * size, y: focus.y + 0.42 * size } };
}
