// Letters in the air between the page and the water: what is typed falls in, what is answered leaps out.
const FALL = 25, LEAP = 19; // metres per second squared: down, and the gentler pull on the way up
const MOST = 420, FIELDS = 8;
const PAGE_WEIGHT = 0.25; // the weight of the text on the page, between the light and the black cut

const between = (a, b) => a + Math.random() * (b - a);
const smooth = (t) => t * t * (3 - 2 * t);

export function createLetters(sea) {
  const data = new Float32Array(MOST * FIELDS), flying = [];

  function add(letter) {
    if (flying.length < MOST) flying.push({ turn: 0, spin: 0, wait: 0, age: 0, weight: PAGE_WEIGHT, strength: 1, vx: 0, vy: 0, vz: 0, ...letter });
  }

  function splash(x, z, size, cell, many) {
    const y = sea.level(x, z), marks = [cell, cell, sea.cell('·'), sea.cell('*'), sea.cell('.')];
    for (let i = 0; i < many; i++) {
      const round = Math.random() * 6.28, out = between(0.5, 1.7);
      add({ how: 'spray', cell: marks[i % marks.length], x, y, z, size: size * between(0.3, 0.6), weight: 0.7,
        vx: Math.cos(round) * out, vz: Math.sin(round) * out, vy: between(3, 6.2), turn: between(-1, 1), spin: between(-6, 6) });
    }
  }

  /** Letters let go of the page. from: [{ char, x, y }] in CSS pixels, size: their font size, open: how much sea is in sight. */
  function fall(from, size, open, { spread = 0, rings = 1, force = 1 } = {}) {
    const every = Math.max(1, Math.ceil(from.length / rings));
    from.forEach(({ char, x, y }, i) => {
      const z = sea.reach(between(0.3, 0.54) * open);
      add({ how: 'fall', cell: sea.cell(char), ...sea.toAir(x, y, z), size: size * z / sea.view.f, wait: Math.random() * spread,
        vy: between(1.2, 2.4), spin: between(-2.4, 2.4), ring: i % every === 0 ? force : 0 });
    });
  }

  /** Letters leap out of the water to their places on the page. landed() when all are there. */
  function rise(to, size, open, landed) {
    const group = { left: to.length, landed };
    const z = sea.reach(between(0.34, 0.5) * open), far = between(-0.2, 0.35) * z;
    to.forEach(({ char, x, y }, i) => {
      const at = sea.toAir(x, y, z), x0 = at.x + far + between(-0.5, 0.5);
      add({ how: 'rise', cell: sea.cell(char), group, px: x, py: y, x0, x: x0, y: -9, z, size: size * z / sea.view.f,
        turn0: between(-1.6, 1.6), wait: i * 0.02 + Math.random() * 0.05, ring: i === 0 });
    });
  }

  /** Whatever is still on its way up falls back. */
  function scatter() {
    for (const l of flying) if (l.how === 'rise') Object.assign(l, { how: 'fall', vy: 0, ring: 0, wait: 0, spin: between(-2, 2), strength: l.y < -5 ? 0 : 1 });
  }

  function step(l, dt) {
    if ((l.wait -= dt) > 0) return true;
    if (l.how === 'rise') {
      if (!l.age) {
        l.y0 = sea.level(l.x0, l.z) - l.size;
        if (l.ring) sea.ring(l.x0, l.z, 0.012 * l.z, 0.11 * l.z, -1, 1.3);
      }
      const to = sea.toAir(l.px, l.py, l.z);
      l.age += dt / Math.sqrt(2 * Math.max(0.5, to.y - l.y0) / LEAP);
      const t = Math.min(1, l.age);
      l.x = l.x0 + (to.x - l.x0) * smooth(t);
      l.y = l.y0 + (to.y - l.y0) * t * (2 - t); // thrown so that it comes to rest exactly at its place
      l.turn = l.turn0 * (1 - t) * (1 - t);
      l.weight = 1 + (PAGE_WEIGHT - 1) * smooth(t);
      if (l.age >= 1 && !l.there) { l.there = true; if (--l.group.left === 0) { l.group.done = true; l.group.landed?.(); } }
      return !l.group.done;
    }
    l.vy -= (l.how === 'sink' ? 3 : FALL) * dt;
    l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
    l.turn += l.spin * dt;
    if (l.how === 'sink') return (l.strength -= dt * 1.5) > 0;
    const surface = sea.level(l.x, l.z);
    if (l.how === 'spray') return l.y > surface - 0.1 || l.vy > 0;
    if (l.y < surface) {
      if (l.ring) { sea.ring(l.x, l.z, l.ring * 0.0165 * l.z, 0.14 * l.z, l.cell, 0.8); splash(l.x, l.z, l.size, l.cell, 7); }
      Object.assign(l, { how: 'sink', vy: l.vy * 0.25, spin: l.spin * 0.4 });
    }
    return l.strength > 0;
  }

  function move(dt) {
    let kept = 0;
    for (let i = 0; i < flying.length; i++) if (step(flying[i], dt)) flying[kept++] = flying[i];
    flying.length = kept;
    for (let i = 0; i < kept; i++) {
      const l = flying[i], at = i * FIELDS;
      data[at] = l.x; data[at + 1] = l.y; data[at + 2] = l.z; data[at + 3] = l.size;
      data[at + 4] = l.cell; data[at + 5] = l.turn; data[at + 6] = l.weight; data[at + 7] = l.strength;
    }
  }

  return { fall, rise, scatter, splash, move, data, get count() { return flying.length; } };
}
