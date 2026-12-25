// Colours and light. Five plastics, one sun.

const linear = (hex, k = 1) => [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255;
  return k * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
});

export const plastic = {
  blush: linear('#ff96b4'), poppy: linear('#f03e2a'), milk: linear('#fff9ef'), ocean: linear('#1f62d6'),
};

export const look = {
  family: 'Kodchasan',
  ground: linear('#ffcd2e'), ink: linear('#2c1204'),
  haze: [1.6, 0.9, 0.3], zenith: [1.6, 0.84, 0.66],
  sun: [0.8, 0.41, 0.4], sunColor: [2.05, 1.94, 1.74],
  sky: [0.64, 0.48, 0.4], glow: [0.68, 0.47, 0.18], bounce: [0.72, 0.43, 0.06],
  bend: 1 / 800, blur: 0.02, hazeFrom: 1.15,
};

/** One mould, slightly different batches. */
export function batch(name, rnd) {
  const k = 0.93 + rnd() * 0.14, warm = 1 + (rnd() - 0.5) * 0.06;
  return plastic[name].map((v, i) => Math.min(1, v * k * (i === 1 ? warm : 1)));
}
