import { chance, rib, sin, stamen } from './pen.js';

export function* flower(text, depth = 0) {
  const golden = 137.507; // degrees
  const say = chance(text, depth); // same words, same flower
  const petals = 13 + 42 * say() | 0;
  const wide = 0.16 + 0.3 * say();
  const belly = 0.8 + 1.2 * say();
  const curl = 85 * say() - 55;

  for (let s = 0; s < 144; s++)
    yield stamen(s * golden, 5 * s ** 0.5);

  for (let k = 0; k < petals; k++) {
    const out = k / petals;
    const turn = k * golden % 360;
    const open = 24 + 60 * out;
    const long = 0.5 + 0.5 * out;

    for (let t = 0; t <= 1; t += 1 / 32) {
      const bend = open + curl * t * t;
      const half = wide * sin(180 * t ** belly);
      yield rib(turn, long, t, bend, half);
    }
  }

  yield* flower(text, depth + 1); // in its heart, for ever
}
