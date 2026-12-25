// The three shapes of this world. One unit is the distance between two studs.

export const BRICK = 1.2;  // height of a brick
export const STUD = 0.21;  // height of a stud
const RADIUS = 0.3;

/**
 * A box with rounded edges that keeps its radius at any size: every vertex knows its corner (-1 or 1)
 * and the direction in which it bulges from there.
 */
export function roundedBox(steps) {
  const line = [];
  for (let i = 0; i <= steps; i++) line.push([-1, -Math.tan((1 - i / steps) * Math.PI / 4)]);
  for (let i = 0; i <= steps; i++) line.push([1, Math.tan(i / steps * Math.PI / 4)]);
  const vertices = [], indices = [], n = line.length;
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const first = vertices.length / 6, u = (axis + 1) % 3, v = (axis + 2) % 3;
    for (const [sv, ev] of line) for (const [su, eu] of line) {
      const corner = [], round = [];
      corner[axis] = side; corner[u] = su; corner[v] = sv;
      const l = Math.hypot(1, eu, ev);
      round[axis] = side / l; round[u] = eu / l; round[v] = ev / l;
      vertices.push(...corner, ...round);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = first + j * n + i, b = a + 1, c = a + n, d = c + 1;
      indices.push(...(side > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d]));
    }
  }
  return { vertices: new Float32Array(vertices), sizes: [3, 3], indices: new Uint16Array(indices) };
}

/** A stud with a rounded rim; its top is shaded as if it were very slightly domed. */
export function stud(segments, rim) {
  const b = 0.095, dome = 0.26;
  const profile = [[RADIUS, 0, 1, 0], [RADIUS, STUD - b, 1, 0]];
  for (let i = 1; i <= rim; i++) {
    const a = i / rim * (Math.PI / 2 - dome);
    profile.push([RADIUS - b * (1 - Math.cos(a)), STUD - b * (1 - Math.sin(a)), Math.cos(a), Math.sin(a)]);
  }
  profile.push([0, STUD, 0, 1]);
  const vertices = [], indices = [], ring = segments + 1;
  for (const [r, y, nr, ny] of profile) for (let i = 0; i <= segments; i++) {
    const a = i / segments * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    vertices.push(r * c, y, r * s, nr * c, ny, nr * s);
  }
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < segments; i++) {
    const a = j * ring + i, c = a + ring;
    indices.push(a, c, a + 1);
    if (j < profile.length - 2) indices.push(a + 1, c, c + 1);
  }
  return { vertices: new Float32Array(vertices), sizes: [3, 3], indices: new Uint16Array(indices) };
}

/** The ground: a flat disc, finer in the middle. The bend of the world happens in the shader. */
export function disc(radius, rings, segments) {
  const vertices = [], indices = [], n = segments + 1;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= segments; i++) {
    const r = radius * (j / rings) ** 1.6, a = i / segments * Math.PI * 2;
    vertices.push(r * Math.cos(a), r * Math.sin(a));
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) {
    const a = j * n + i, c = a + n;
    indices.push(a, a + 1, c, a + 1, c + 1, c);
  }
  return { vertices: new Float32Array(vertices), sizes: [2], indices: new Uint16Array(indices) };
}
