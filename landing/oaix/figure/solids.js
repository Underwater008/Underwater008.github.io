/** What eight simple solids (capsules from a to b, radius a.w) hide from a point: GLSL. */
export const SOLIDS = 8;
export const solids = /* glsl */`
const float WINDOW = .34; // half the angle under which the window is seen
/** How much of the room a solid hides from a point with normal n. */
float hidesRoom(vec3 p, vec3 n, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz, d = a.xyz + ba * clamp(dot(p - a.xyz, ba) / max(dot(ba, ba), 1e-6), 0., 1.) - p;
  float l = max(length(d), 1e-4), nl = dot(n, d) / l, h = max(l / a.w, 1.02), k = nl * h;
  return k > 1. ? nl / (h * h) : pow(clamp(.5 * (k + 1.) / (h * h), 0., 1.), 1.5);
}
/** How much of the window it hides. key: towards the window. */
float hidesWindow(vec3 p, vec3 key, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz, pa = a.xyz - p; float kb = dot(ba, key), t = clamp((dot(pa, key) * kb - dot(pa, ba)) / max(dot(ba, ba) - kb * kb, 1e-6), 0., 1.);
  vec3 d = pa + ba * t; float l = max(length(d), 1e-4), size = asin(clamp(a.w / l, 0., .999)), angle = acos(clamp(dot(d, key) / l, -1., 1.));
  return (1. - smoothstep(abs(size - WINDOW), size + WINDOW, angle)) * min(1., size * size / (WINDOW * WINDOW));
}
`;
