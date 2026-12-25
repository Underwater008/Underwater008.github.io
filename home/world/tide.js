// Where sand meets water. The sea, the sand and everything placed on the beach read the
// shape of the shore from here, in GLSL or in JS, so they always agree.

export const SEA_LEVEL = -0.35;

/**
 * float beachHeight(vec2 xz)          sand height; flat around the camp, then under the sea
 * float waterEdge(float x, float t)   z where the thin sheet of water ends right now
 */
export const TIDE_GLSL = /* glsl */ `
float beachHeight(vec2 p) {
  float h = min(p.y + 2.6, 0.0) * 0.22;                         // down into the sea
  float away = smoothstep(7.5, 16.0, length(p - vec2(0.0, 1.0))); // low dunes, away from the camp
  h += away * smoothstep(-3.0, 2.0, p.y) * (0.34 + 0.22 * sin(p.x * 0.31 + 1.7) * cos(p.y * 0.27) + 0.09 * sin(p.x * 0.83 + p.y * 0.61));
  return h;
}
float waterEdge(float x, float t) {
  float breath = sin(t * 0.52 + x * 0.10) * 0.6 + sin(t * 0.31 + x * 0.23 + 2.0) * 0.4;
  return -3.75 + 0.42 * breath + 0.16 * sin(x * 0.55 + 0.6) + 0.07 * sin(x * 1.7 + t * 0.2);
}
`;

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function beachHeight(x, z) {
  const away = smoothstep(7.5, 16, Math.hypot(x, z - 1));
  return Math.min(z + 2.6, 0) * 0.22 + away * smoothstep(-3, 2, z) * (0.34 + 0.22 * Math.sin(x * 0.31 + 1.7) * Math.cos(z * 0.27) + 0.09 * Math.sin(x * 0.83 + z * 0.61));
}

export function waterEdge(x, t) {
  const breath = Math.sin(t * 0.52 + x * 0.1) * 0.6 + Math.sin(t * 0.31 + x * 0.23 + 2) * 0.4;
  return -3.75 + 0.42 * breath + 0.16 * Math.sin(x * 0.55 + 0.6) + 0.07 * Math.sin(x * 1.7 + t * 0.2);
}
