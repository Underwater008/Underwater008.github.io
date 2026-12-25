// The endless fall: in the heart of every flower lies the next one, a twelfth of its size. The heads of
// the stamens drift apart into the dark, become stars, and the stars are flowers.
import { Flower, SLOTS, STAMENS, arrange, chance, clamp, flowerOf, mix, smooth, rotation } from './flower.js';

export const STEP = 12; // one flower is so many times larger than the next
export const DISTANCE = 2.7;
const LOOSE = 420, STARS = STAMENS + LOOSE;
const TAU = Math.PI * 2;
const FIELDS = 14; // of a star: place (3), size, quaternion (4), petals, seed, light, whorls, two for the width of its petals

// The flowers nobody has written. The first one is the picture everybody sees first.
const garden = [
  () => ({ ...arrange('lotus', 5, 8, [], { count: 150, length: .235, lean: 64 }), tilt: 38, toward: 2.2, roll: .2 }),
  () => ({ ...arrange('poppy', 3, 21, [{ length: 1.02 }, { open: 50 }, { open: 32, length: .62 }]), tilt: 30, toward: 1.1, roll: 0 }),
  () => ({ ...arrange('peony', 5, 4), tilt: 34, toward: 2.6, roll: .4 }),
  () => ({ ...arrange('anemone', 4, 13), tilt: 36, toward: 3.7, roll: .1 }),
  () => ({ ...arrange('cherry', 3, 6), tilt: 28, toward: 2.0, roll: .7 }),
  () => ({ ...arrange('lotus', 7, 17), tilt: 32, toward: 5.2, roll: 0 }),
  () => ({ ...arrange('lily', 3, 12, [], { count: 34 }), tilt: 26, toward: 2.9, roll: .3 }),
];

const cycle = (k, n) => ((k % n) + n) % n;
const seedOf = (k) => Math.imul(k + 1009, 2654435761) >>> 0;

/** Large companions in the sky of the next flower: where on the picture, size on the picture. */
const company = [
  [[-1.31, -.13, .052], [.79, -.63, .15], [.61, -1.20, .085], [.47, 1.22, .08]],
  [[-1.30, -.06, .085], [.98, .70, .12], [.42, -1.18, .08], [.45, 1.22, .07]],
  [[-1.22, .20, .11], [1.0, -.62, .07], [-.45, -1.14, .09], [.55, 1.2, .06]],
];

function skyOf(level) {
  const say = chance(seedOf(level)), stars = new Float32Array(STARS * FIELDS), large = company[cycle(level + 1, company.length)];
  const q = new Float32Array(4);
  for (let i = 0; i < STARS; i++) {
    const o = i * FIELDS;
    let x = mix(-2.1, 1.7, say()), y = mix(-2.2, 1.7, say());
    let size = Math.min(.030, .00085 / Math.pow(say() + .010, .86)), z = -9 * say() * say() + .5 * say();
    const own = large[i - STAMENS];
    if (own) { [x, y, size] = own; z = mix(-1.2, .3, say()); }
    // nothing large stands in front of the flower
    else if (size > .009 && (Math.hypot(x, y) < 1.12 || (x < -.95 && Math.abs(y) > .4))) size *= .25;
    const veiled = own ? 1 : mix(.3, 1, smooth(.75, 1.15, Math.hypot(x, y)));
    const w = (DISTANCE - z) / DISTANCE / STEP;
    stars[o] = x * w + wander(level, 0); stars[o + 1] = y * w + wander(level, 1); stars[o + 2] = z / STEP; stars[o + 3] = size * w;
    const tilt = .15 + Math.sqrt(say()) * .5, toward = say() * TAU, roll = say() * TAU;
    turning(q, tilt, toward, roll);
    stars.set(q, o + 4);
    stars[o + 8] = 5 + Math.floor(say() * 4);
    stars[o + 9] = say() * (own ? .3 : 1);
    if (own) stars[o + 8] = 7 + (i & 1);
    stars[o + 10] = own ? 1 : mix(.35, 1, say()) * veiled;
    stars[o + 11] = own || size > .012 || say() > .6 ? 2 : 1;
    stars[o + 12] = say();
    stars[o + 13] = mix(.75, 1.1, say());
  }
  return stars;
}

function turning(q, tilt, toward, roll) {
  const s = Math.sin(tilt / 2), c = Math.cos(tilt / 2), ax = -Math.sin(toward) * s, ay = Math.cos(toward) * s, rs = Math.sin(roll / 2), rc = Math.cos(roll / 2);
  q[0] = ax * rc + ay * rs; q[1] = ay * rc - ax * rs; q[2] = c * rs; q[3] = c * rc;
}

/** Where the next flower lies in the heart of this one: a direction, and not quite the middle. */
const wander = (level, turn) => {
  const a = Math.sin(level * 12.9898 + 4.1) * 43758.5453, r = Math.sin(level * 78.233 + 1.7) * 12543.853;
  return (turn ? Math.sin : Math.cos)((a - Math.floor(a)) * TAU) * mix(.012, .03, r - Math.floor(r));
};

export function createDive(film) {
  const flowers = new Map(), skies = new Map(), written = new Map();
  const spare = [], opened = [], pollen = { count: 0, age: 1e9, level: 0, data: new Float32Array(260 * 8) };
  const matrix = new Float32Array(9), heart = [0, 0];
  let depth = 0; // 0: in front of the first flower, 1: in front of the one in its heart

  function flowerAt(level) {
    let it = flowers.get(level);
    if (it) return it;
    it = spare.pop() ?? new Flower();
    const wild = garden[cycle(level, garden.length)](), text = written.get(level), plan = (text && flowerOf(text)) || wild;
    dress(plan, wild);
    it.plan = plan;
    it.become(plan, true);
    it.bloom = opening(Math.pow(STEP, depth - level)); it.bloomV = 0; it.extra = 0;
    flowers.set(level, it);
    return it;
  }
  /** It holds its head like the flower that stood here before. */
  function dress(plan, before) { plan.tilt = before.tilt; plan.toward = before.toward; plan.roll = before.roll; }
  /** What lies far behind or far ahead can be made again when it is needed. */
  function forgetFar(it, level, all) {
    if (Math.abs(level - depth) < 4.5) return;
    all.delete(level);
    if (all === flowers) spare.push(it);
  }
  function skyAt(level) {
    let it = skies.get(level);
    if (!it) skies.set(level, it = skyOf(level));
    return it;
  }
  /** How far the middle of this flower lies from the point everything falls towards. */
  function middle(level, out) {
    out[0] = 0; out[1] = 0;
    for (let i = 0, s = 1; i < 5; i++, s /= STEP) { out[0] -= wander(level + i, 0) * s; out[1] -= wander(level + i, 1) * s; }
  }

  /** How open a flower is when it has this size on the picture. */
  const opening = (size) => .10 + .82 * smooth(-2.3, .1, Math.log(size)) + .16 * smooth(.2, 1.2, Math.log(size));

  /** A small flower far away, in petals. */
  function star(batch, x, y, z, size, stars, o, open, ink, blur) {
    const petals = stars[o + 8], seed = stars[o + 9], whorls = stars[o + 11], d = batch.data;
    for (let w = 0; w < whorls; w++) for (let j = 0; j < petals; j++) {
      const at = batch.next();
      if (at < 0) return;
      const own = Math.sin(seed * 60 + j * 2.4 + w * 9), other = Math.sin(seed * 37 + j * 5.1 + w * 4);
      d[at] = x; d[at + 1] = y; d[at + 2] = z; d[at + 3] = size;
      d[at + 4] = stars[o + 4]; d[at + 5] = stars[o + 5]; d[at + 6] = stars[o + 6]; d[at + 7] = stars[o + 7];
      d[at + 8] = TAU * (j + w * .5) / petals + own * .09;
      d[at + 9] = mix(.55, w ? .92 : 1.28, open) + other * .07; d[at + 10] = mix(-1.0, w ? -.5 : -.22, open); d[at + 11] = .06;
      d[at + 12] = (w ? .7 : 1) * (1 + own * .07); d[at + 13] = mix(2.3, 3.1, stars[o + 12]) / petals * stars[o + 13] * mix(.7, 1, open); d[at + 14] = mix(2.4, 1.3, open); d[at + 15] = .025;
      d[at + 16] = mix(.10, .55, seed); d[at + 17] = .56; d[at + 18] = 0; d[at + 19] = mix(.05, .3, seed);
      d[at + 20] = .022; d[at + 21] = .016; d[at + 22] = (seed * 7 + j * .37 + w * .21) % 1; d[at + 23] = own * .12;
      d[at + 24] = .19 * ink; d[at + 25] = seed > .5 ? .8 : .2; d[at + 26] = blur; d[at + 27] = 0;
    }
  }

  /** Its stamens, once they can be seen. */
  function centre(x, y, z, size, stars, o, open, ink, fine) {
    const m = matrix, seed = stars[o + 9], n = fine ? 34 : 14;
    rotation(stars, m, o + 4);
    grain(x + m[2] * size * .03, y + m[5] * size * .03, z + m[8] * size * .03, size * .075, 0, 1, 0, 1, 1.1 * ink, .5, 0);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, t = Math.sqrt((i + .5) / n), r = size * (.05 + mix(.13, .25, seed) * t * open), h = size * (.26 - .10 * t);
      const ca = Math.cos(a), sa = Math.sin(a), px = x + m[0] * ca * r + m[1] * sa * r + m[2] * h, py = y + m[3] * ca * r + m[4] * sa * r + m[5] * h, pz = z + m[6] * ca * r + m[7] * sa * r + m[8] * h;
      grain(px, py, pz, size * (fine ? .0125 : .017), 0, 1, 0, 1, 1.0 * ink * open, 1, 0);
      if (!fine) continue;
      const at = film.threads.next(), d = film.threads.data;
      if (at < 0) continue;
      const q = r * .35, k = h * .6;
      d[at] = x; d[at + 1] = y; d[at + 2] = z; d[at + 3] = size * .0035;
      d[at + 4] = x + m[0] * ca * q + m[1] * sa * q + m[2] * k; d[at + 5] = y + m[3] * ca * q + m[4] * sa * q + m[5] * k; d[at + 6] = z + m[6] * ca * q + m[7] * sa * q + m[8] * k; d[at + 7] = .6 * ink * open;
      d[at + 8] = px; d[at + 9] = py; d[at + 10] = pz; d[at + 11] = .6;
    }
  }

  function grain(x, y, z, size, angle, slender, petals, open, ink, warm, blur) {
    const o = film.grains.next(), d = film.grains.data;
    if (o < 0) return;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size;
    d[o + 4] = angle; d[o + 5] = slender; d[o + 6] = petals; d[o + 7] = open;
    d[o + 8] = ink; d[o + 9] = warm; d[o + 10] = blur; d[o + 11] = 0;
  }

  /** One star of a sky: a point when it is far, a flower when it is near. */
  function twinkle(x, y, z, size, stars, o, open, ink, pixels) {
    const w = DISTANCE - z;
    if (w < .15 || ink < .004) return;
    const across = size * pixels * DISTANCE / w; // radius in pixels
    const near = smooth(10, 16, across);
    if (near < 1) grain(x, y, z, size, stars[o + 9] * TAU, 1, stars[o + 8], open, 1.5 * ink * (1 - near), .5, 0);
    if (near > 0) {
      star(across > 60 ? film.large : film.small, x, y, z, size, stars, o, open, ink * near, smooth(70, 300, across) * 1.6);
      if (across > 15) centre(x, y, z, size, stars, o, open, ink * near, across > 34);
      else grain(x, y, z, size * .13, 0, 1, 0, 1, 1.4 * ink * near, .8, 0);
    }
  }

  return {
    get depth() { return depth; },
    set depth(to) { depth = to; },
    flowerAt,
    /** The flower one is looking at. */
    get level() { return Math.round(depth); },
    sizeOf: (level) => Math.pow(STEP, depth - level),

    /** A sentence for the flower of a level; empty: it stays as it is. */
    write(level, sentence, now = false) {
      const plan = flowerOf(sentence);
      if (!plan) return;
      const it = flowerAt(level);
      dress(plan, it.plan);
      written.set(level, sentence);
      it.plan = plan;
      it.become(plan, now);
    },
    /** Back to the flower that grew here by itself. */
    forget(level) {
      if (!written.delete(level)) return;
      const it = flowerAt(level), plan = garden[cycle(level, garden.length)]();
      it.plan = plan;
      it.become(plan);
    },

    /** Open a star at a place on the picture (in flower sizes around the middle). */
    open(x, y) {
      const level = Math.floor(depth), s = Math.pow(STEP, depth - level), say = chance((x * 7919 + y * 104729 + opened.length * 31) * 1000 | 0);
      const star = new Float32Array(FIELDS), q = new Float32Array(4);
      turning(q, .25 + say() * .5, say() * TAU, say() * TAU);
      star.set(q, 4);
      star[3] = mix(.07, .115, say()) / s; star[8] = 5 + Math.floor(say() * 4); star[9] = say(); star[10] = 1; star[11] = 2; star[13] = mix(.75, 1.05, say());
      if (opened.length > 23) opened.shift();
      opened.push({ level, x: x / s, y: y / s, star, bloom: 0, speed: 0 });
    },

    /** The heads of the stamens let go of their pollen. */
    release(level) {
      const it = flowerAt(level), n = Math.round(it.stamensTo[0]), d = pollen.data, say = chance(it.plan.seed + 77);
      pollen.count = 170; pollen.age = 0; pollen.level = level;
      for (let i = 0; i < pollen.count; i++) {
        const h = Math.floor(say() * n) * 3, o = i * 8, a = Math.atan2(it.heads[h + 1], it.heads[h]) + (say() - .5) * 1.5, far = .25 + 1.5 * say() * say();
        d[o] = it.heads[h]; d[o + 1] = it.heads[h + 1]; d[o + 2] = it.heads[h + 2];
        d[o + 3] = Math.cos(a) * far; d[o + 4] = Math.sin(a) * far; d[o + 5] = mix(.05, .9, say());
        d[o + 6] = mix(.0009, .0042, Math.pow(say(), 2.6)); d[o + 7] = say();
      }
    },

    /** Let time pass. hand: { x, y, vx, vy, near } in flower sizes around the middle. */
    step(dt, hand) {
      const first = Math.floor(depth) - 1;
      flowers.forEach(forgetFar);
      skies.forEach(forgetFar);
      for (let level = first; level <= first + 3; level++) {
        const s = Math.pow(STEP, depth - level);
        if (s > 9 || s < .02) continue;
        const it = flowerAt(level);
        it.bloomTo = opening(s) + it.extra;
        if (s < .3) { it.bloom = it.bloomTo; it.bloomV = 0; }
        if (hand && hand.near > .001 && s > .3 && s < 5) touch(it, s, hand, dt);
        it.step(dt);
      }
      for (const it of opened) { it.speed += ((1 - it.bloom) * 9 - it.speed * 3.6) * dt; it.bloom += it.speed * dt; }
      pollen.age += dt;
    },

    /** Fill the batches for one picture. pixels: how many a size of 1 covers. */
    draw(time, pixels, calm) {
      film.clear();
      const base = Math.floor(depth);
      for (let level = base - 2; level <= base + 2; level++) {
        const s = Math.pow(STEP, depth - level);
        middle(level, heart);
        const x = heart[0] * s, y = heart[1] * s, log = Math.log(s);
        const loose = smooth(.75, 2.0, log);                      // the heads have left the stamens
        const old = 1 - smooth(Math.log(20), Math.log(95), log);  // and the last ones drown in the dark
        if (s > .02 && s < 9) {
          const it = flowerAt(level), plan = it.plan;
          const tissue = mix(1, .5, smooth(.1, 1.2, log)) * (1 - smooth(1.5, 2.17, log)) * smooth(Math.log(.021), Math.log(.05), log);
          const clearing = Math.pow(smooth(.25, 2.3, log), 1.6) * 1.05; // the night opens in the heart
          const front = 1 - smooth(.1, 1.6, log) * .55;
          it.face(plan.tilt * front * Math.PI / 180, plan.toward, plan.roll + (depth - level) * .5 + time * .004 * calm);
          const blur = smooth(Math.log(1.7), Math.log(7), log) * 2.6;
          it.petals(s > .1 ? film.large : film.small, x, y, 0, s, tissue * mix(1.15, 1, smooth(-2.5, -.6, log)), blur, clearing, time, calm);
          const gone = Math.min(.95, clearing * 3.2);
          it.filaments(film.threads, x, y, 0, s, .55 * (1 - smooth(.3, .85, gone)) * smooth(Math.log(.05), Math.log(.3), log), .0017 * Math.min(s, Math.pow(s, .4)), gone, time);
          const m = it.matrix, dense = tissue * (1 - smooth(-.1, .9, log)); // the seat of the flower
          if (dense > .01) grain(x + m[2] * s * .01, y + m[5] * s * .01, m[8] * s * .01, s * .06, 0, 1, 0, 1, 1.3 * dense, .5, .3);
          if (dense > .01) grain(x, y, 0, s * .010, 0, 1, 0, 1, 8 * dense, 0, .6);
          if (s > .12 && loose < 1) {
            const count = it.stamens[0], shown = smooth(Math.log(.12), Math.log(.4), log);
            for (let i = 0; i < STAMENS; i++) heads(it, i, x, y, s, clamp(count - i) * shown, loose, level, pixels);
          }
        }
        if (loose > 0 && old > 0) sky(level, x, y, s, loose, old, pixels, loose < 1 ? STAMENS : 0);
      }
      for (const it of opened) {
        const s = Math.pow(STEP, depth - it.level), log = Math.log(s);
        const away = (1 - smooth(Math.log(20), Math.log(95), log)) * smooth(Math.log(.01), Math.log(.05), log);
        if (away > 0) twinkle(it.x * s, it.y * s, 0, it.star[3] * s * mix(.10, 1, clamp(it.bloom, 0, 1.2)), it.star, 0, clamp(it.bloom), away * smooth(0, .12, it.bloom), pixels);
      }
      if (pollen.age < 16) dust(pixels);
    },
  };

  function heads(it, i, x, y, s, here, loose, level, pixels) {
    if (here <= 0) return;
    const h = i * 3, l = i * 4, { heads: at, lots } = it;
    const stars = skyAt(level), o = i * FIELDS;
    const go = loose * loose * (3 - 2 * loose);
    const px = x + s * mix(at[h], stars[o], go), py = y + s * mix(at[h + 1], stars[o + 1], go), pz = s * mix(at[h + 2], stars[o + 2], go);
    const pod = 1 - smooth(0, .22, loose), small = Math.min(s, Math.pow(s, .35));
    if (pod > 0) for (let k = 0; k < 2; k++) {
      const a = i * 2.4 + lots[l + 3], r = .0060 * (.65 + .75 * lots[l]), d = (k - .5) * r * .9;
      grain(px - Math.sin(a) * d * small, py + Math.cos(a) * d * small, pz, r * small, a, .55, 0, 1, (.5 + .75 * lots[l + 2]) * here * pod, 1, 0);
    }
    if (pod < 1) {
      const size = Math.exp(mix(Math.log(.0075 + .006 * lots[l]), Math.log(stars[o + 3]), go));
      twinkle(px, py, pz, size * s, stars, o, smooth(.05, .8, loose), here * (1 - pod) * stars[o + 10], pixels);
    }
  }

  function sky(level, x, y, s, loose, old, pixels, from) {
    const stars = skyAt(level);
    for (let i = from; i < STARS; i++) {
      const o = i * FIELDS, born = i < STAMENS ? 1 : smooth(.15 + stars[o + 9] * .5, .6 + stars[o + 9] * .4, loose);
      if (born <= 0) continue;
      twinkle(x + stars[o] * s, y + stars[o + 1] * s, stars[o + 2] * s, stars[o + 3] * s, stars, o, i < STAMENS ? 1 : .3 + .7 * born, stars[o + 10] * born * old, pixels);
    }
  }

  function dust(pixels) {
    const { age, data: d, level } = pollen, s = Math.pow(STEP, depth - level);
    middle(level, heart);
    const x = heart[0] * s, y = heart[1] * s;
    for (let i = 0; i < pollen.count; i++) {
      const o = i * 8, t = Math.max(0, age - d[o + 7] * .55), way = 1 - Math.exp(-t * .85), slow = age * .02;
      const fade = smooth(0, .12, t) * (1 - smooth(7 + d[o + 7] * 5, 11 + d[o + 7] * 5, age));
      if (fade <= 0) continue;
      const sway = Math.sin(t * .9 + d[o + 7] * 30) * .03 * way, a = d[o + 7] * 60;
      grain(x + s * (d[o] + d[o + 3] * (way + slow) + sway * Math.cos(a)), y + s * (d[o + 1] + d[o + 4] * (way + slow) + sway * Math.sin(a)), s * (d[o + 2] + d[o + 5] * way),
        d[o + 6] * s, a, .8, 0, 1, 1.5 * fade, .75, 0);
    }
  }

  /** A hand passes over: petals near it are pressed down and carried along, and swing back. */
  function touch(it, s, hand, dt) {
    const m = it.matrix, speed = Math.min(6, Math.hypot(hand.vx, hand.vy));
    for (let i = 0; i < it.here.length; i++) {
      if (it.here[i] < .2) continue;
      const w = Math.floor(i / SLOTS), far = (.62 - w * .055) * s, a = it.turn[i], ca = Math.cos(a), sa = Math.sin(a);
      const x = (m[0] * ca + m[1] * sa + m[2] * .3) * far, y = (m[3] * ca + m[4] * sa + m[5] * .3) * far;
      const dx = hand.x - x, dy = hand.y - y, near = Math.exp(-(dx * dx + dy * dy) / (.10 * s * s + .02)) * hand.near;
      if (near < .004) continue;
      const tx = -(m[0] * sa - m[1] * ca), ty = -(m[3] * sa - m[4] * ca); // the way around the axis
      it.pressV[i] += near * (5 + speed * 9) * dt;
      it.pushV[i] += near * (hand.vx * tx + hand.vy * ty) * 7 * dt;
    }
  }
}
