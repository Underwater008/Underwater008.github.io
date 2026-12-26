// One light and one film for everything OAIX is made of. Materials are ShaderMaterials with { uniforms: { ...shared, own } }, start their
// fragment shader with `look`, work in linear light and end with  gl_FragColor = vec4(finish(colour), 1.);
// The light belongs to the one who looks: a large soft window up on the left, a bright room around, a pale floor below.
import { Color, Vector3 } from 'three';
import { paper } from './kit.js';

/** The light that leaves fully lit paper: finish(uPaper) is exactly the colour of the page. */
const unfinished = new Color(paper); for (const k of ['r', 'g', 'b']) if (unfinished[k] > .88) unfinished[k] = .88 - .12 * Math.log((1 - unfinished[k]) / .12);

export const shared = {
  uTime: { value: 0 },
  uKey: { value: new Vector3(-.46, .68, .56).normalize() }, // towards the window, in world space; each view may turn it
  uUp: { value: new Vector3(0, 1, 0) },                      // away from the floor (on the planet: away from its middle)
  uPaper: { value: unfinished },
  uKeyTone: { value: new Vector3(.80, .795, .785) },         // the light of the window,
  uRoomTone: { value: new Vector3(1, 1, 1) },                // and that of the room: page/world.js warms the one and cools the other on the way to the planet
};
/** The light alone, for vertex shaders too. */
export const light = /* glsl */`
uniform float uTime; uniform vec3 uKey, uUp, uPaper, uKeyTone, uRoomTone;
/** What a wide window gives a surface that leans away from it by an angle with this cosine: it does not end at the edge of night, it fades. */
float window(float c) { float s = clamp(c + .42, 0., .84); return max(c, s * s / 1.68); }
#define KEY uKeyTone
/** Light of the room around: from above, from the sides, from the pale floor. */
vec3 room(vec3 n) { float up = dot(n, uUp); return uRoomTone * mix(vec3(.385, .372, .358), up > 0. ? vec3(.405, .402, .402) : vec3(.35, .325, .30), abs(up)); }

/** Matte paint. n: normal, seen: how much of the window is seen (0..1), open: how much of the room (0..1), bounce: coloured light from things close by. */
vec3 lit(vec3 colour, vec3 n, float seen, float open, vec3 bounce) {
  return colour * (KEY * window(dot(n, uKey)) * seen + room(n) * open + bounce);
}
/** The faint shine of matte paint, broad and without a colour of its own; add it to lit(). view: from the surface to the eye. */
vec3 sheen(vec3 n, vec3 view, float seen, float open) {
  float h = max(dot(n, normalize(uKey + view)), 0.), g = 1. - max(dot(n, view), 0.); h *= h; h *= h; h *= h; g *= g; g *= g;
  return vec3(1., .99, .97) * (h * h * .028 * seen + (.006 + .03 * g) * open);
}
`;
/** Light and film, for the start of every fragment shader. */
export const look = /* glsl */`${light}
float grain3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
/** Leaves everything as bright as its paint and rolls off softly just below white; then sRGB and a breath of grain. */
vec3 finish(vec3 c) {
  c = max(c, 0.); c = mix(c, 1. - .12 * exp((.88 - max(c, .88)) / .12), step(.88, c));
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  return clamp(c, 0., 1.) + (grain3(vec3(gl_FragCoord.xy, 1.)) - .5) * .010;
}
`;
