// How the ground looks: the maps around the camera (maps.js), close to the eye the small tiles (tiles.js), and the light of the valley (../look.js).
import { FIRES, look } from '../look.js';
import { D, MH, MW, NV, NX, V0, V1, X0, X1 } from './ground.js';
import { SLOTS } from './maps.js';
import { BOX, brookCode, noise, SHORE } from './skin.js';
import { METRES } from './tiles.js';

const which = /* glsl */`
uniform vec4 uWindow[${SLOTS}]; uniform float uSolid[${SLOTS}]; uniform int uLayer[${SLOTS}]; // from fine to coarse
/** The finest map that shows p = (x, v), the next one that does, and how far the first has faded into it. */
int mapAt(vec2 p, out int next, out float fade) {
  int a = -1; next = 0; fade = 0.;
  for (int i = 0; i < ${SLOTS}; i++) { vec4 w = uWindow[i]; if (w.z <= 0.) continue; float d = max(abs(p.x - w.x), abs(p.y - w.y)) / w.z; if (d >= 1. && w.w < 700.) continue; next = i; if (a >= 0) return a; a = i; fade = w.w > 700. ? 0. : 1. - (1. - smoothstep(.80, .99, d)) * uSolid[i]; if (fade <= 0.) return a; }
  fade = 0.; return max(a, 0);
}`;

export const vertex = /* glsl */`
attribute vec4 place;
uniform highp sampler2DArray uHeights; uniform sampler2D uMask; uniform int uPoints;
varying vec3 vWorld, vPull;
${which}
float point(ivec2 k, int l) { vec3 b = floor(texelFetch(uHeights, ivec3(k, uLayer[l]), 0).rgb * 255. + .5); return (b.x * 65536. + b.y * 256. + b.z) / 65536. - 8.; }
ivec2 wrapped(vec2 q) { ivec2 a = ivec2(floor(q)) % uPoints; return (a + uPoints) % uPoints; }
float level(vec2 p, int l, float cell) { // smooth between the points of the map; big cells take the mean of a wider place, or narrow cracks would make teeth
  vec2 q = p * float(uPoints) / uWindow[l].w; float wide = .25 * cell * float(uPoints) / uWindow[l].w;
  if (wide > .75) return .25 * (point(wrapped(q + vec2(wide, wide)), l) + point(wrapped(q + vec2(-wide, wide)), l) + point(wrapped(q + vec2(wide, -wide)), l) + point(wrapped(q - vec2(wide, wide)), l));
  q -= .5; vec2 f = q - floor(q); ivec2 a = wrapped(q), b = (a + 1) % uPoints;
  return mix(mix(point(a, l), point(ivec2(b.x, a.y), l), f.x), mix(point(ivec2(a.x, b.y), l), point(b, l), f.x), f.y);
}
void main() {
  vec2 g = position.xz * 16.; g -= mod(g, 2.) * place.w; // odd corners move to their neighbours
  vec2 p = clamp(place.xy + g / 16. * place.z, vec2(${X0}., ${V0}.), vec2(${X1}., ${V1}.));
  float fade; int l2, l = mapAt(p, l2, fade); float cell = place.z / 16. * (1. + place.w), y = level(p, l, cell); if (fade > 0.) y = mix(y, level(p, l2, cell), fade);
  y -= .5 * smoothstep(.90, .96, textureLod(uMask, (p - vec2(${X0}., ${V0}.) + .5) / vec2(${MW}., ${MH}.), 0.).a) * smoothstep(40., 200., distance(cameraPosition, vec3(p.x, y, -p.y))); // big triangles would stand in the water of the shore
  float deep = -position.y * min(place.z * .15, 8.); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, y - deep, -p.y, 1.); vPull = vec3(0.);
  if (deep > 0.) { vec2 to = vec2(cameraPosition.x, -cameraPosition.z) - p; float l = length(to) + .001; vPull = vec3(to / l * min(place.z / 16., deep * l / max(cameraPosition.y - y, .1)), deep); p += vPull.xy; } // a skirt closes the seam to the next patch and shows the ground that one would see there
  vWorld = vec3(p.x, y, -p.y);
}`;

/** Rain on still water: rings that spread and fade. Returns how the water leans. */
export const rings = /* glsl */`
vec2 ringAt(vec2 p, float size, float speed, uint seed) {
  vec2 q = p / size, k = floor(q), sum = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ivec2(k) + ivec2(i, j); float own = float(hsh(c.x, c.y, seed) & 1023u) / 1023., time = uTime * speed + own; uint h = hsh(c.x, c.y, seed + 17u + uint(int(floor(time)) & 1023)); float t = fract(time);
    vec2 at = vec2(c) + .5 + .8 * (vec2(float(h & 255u), float((h >> 8) & 255u)) / 255. - .5), d = q - at; float r = length(d), w = r - t * .95; if (r < 1e-4 || abs(w) > .16) continue;
    sum += d / r * sin(w * 39.) * (1. - abs(w) / .16) * (1. - t) * (1. - t) * (float((h >> 16) & 255u) / 255. < uRain ? 1. : 0.);
  }
  return sum;
}`;

export const fragment = (far) => /* glsl */`
precision highp sampler2DArray;
${look}
${noise}
${brookCode}
${rings}
${far.glsl ?? ''}
uniform sampler2DArray uColour, uShape, uTiles; uniform sampler2D uLight, uMask; uniform highp sampler2D uBase; uniform float uPoints2, uRings;
varying vec3 vWorld, vPull;
${which}
const vec3 FREE = vec3(.1304, .5, -.0761); // light from the open sky, as in bake/light.cpp
vec4 tile(int i, float metres, vec2 p, vec2 dx, vec2 dy) { return textureGrad(uTiles, vec3(p / metres, float(i)), dx / metres, dy / metres); }
float tide(vec2 p) { return texture(uMask, (p - vec2(${X0}., ${V0}.) + .5) / vec2(${MW}., ${MH}.)).a; }

/** A piece of a skirt: does the plain lie in front of it? Far has drawn that without depth, so it has to be found on the way to the eye. */
float under(vec2 p, float y) {
  if (y < .02) return 1.; float sand = tide(p); vec2 to = vec2(cameraPosition.x, -cameraPosition.z) - p; float l = length(to) + .001, rise = (cameraPosition.y - y) / l, t = .35; to /= l;
  for (int i = 0; i < 29 && sand < .985 && t < l; i++) { vec2 q = p + to * t; if (tide(q) > .98 && y + rise * t < texelFetch(uBase, clamp(ivec2((q - vec2(${X0}., ${V0}.)) / ${D.toFixed(1)} + .5), ivec2(0), ivec2(${NX - 1}, ${NV - 1})), 0).r - .02) sand = 1.; t *= 1.23; }
  return sand;
}

void main() {
  vec2 p = vec2(vWorld.x, -vWorld.z), dx = dFdx(p), dy = dFdy(p); float ux = dFdx(vWorld.y), uy = dFdy(vWorld.y), sand = 0.;
#ifndef BARE
  sand = tide(p);
  if (vPull.z > 0.) sand = max(sand, under(p - vPull.xy, vWorld.y - vPull.z));
  if (sand > .985) discard; // nothing but the plain: Far draws it there
  vec3 onPlain = vec3(0.); if (sand > .97 && sand <= .985) onPlain = ${/vec3 plain\(/.test(far.glsl ?? '') ? 'plain(vWorld, cameraPosition)' : 'vec3(.03, .031, .033) * daylight(vec3(0., 1., 0.))'}; // sand and banks as Far has them everywhere
#endif
  float fade; int l2, l = mapAt(p, l2, fade); float w = uWindow[l].w, r = distance(cameraPosition, vWorld), at = float(uLayer[l]);
  vec4 c = textureGrad(uColour, vec3(p / w, at), dx / w, dy / w), s = textureGrad(uShape, vec3(p / w, at), dx / w, dy / w);
  float wide = max(length(dx), length(dy)), lod = max(log2(wide * uPoints2 / w) + 2., log2(.22 * uPoints2 / w)); vec4 calm = textureLod(uShape, vec3(p / w, at), lod);
  if (fade > 0.) { float w2 = uWindow[l2].w, at2 = float(uLayer[l2]); c = mix(c, textureGrad(uColour, vec3(p / w2, at2), dx / w2, dy / w2), fade); s = mix(s, textureGrad(uShape, vec3(p / w2, at2), dx / w2, dy / w2), fade); }
  vec3 n = vec3(s.x * 2. - 1., 0., 1. - s.y * 2.); n.y = sqrt(max(1. - dot(n, n), .01)); n = normalize(n);
  vec3 even = vec3(calm.x * 2. - 1., 0., 1. - calm.y * 2.); even.y = sqrt(max(1. - dot(even, even), .01)); even = normalize(even);
  vec3 colour = c.rgb * c.rgb; float gloss = c.a * 2., shade = s.z, pool = smoothstep(1.1, 1.6, gloss); gloss = mix(min(gloss, .66), gloss, pool); float moss = smoothstep(.12, .52, 1. - colour.b / max(colour.g, 1e-4)), stones = clamp(s.w * 1.2, 0., 1.);

  // moss is thick in the middle of a patch and thin at its rim, where the rock shows, and no two places are equally green
  float afar = smoothstep(9., 70., r); if (moss > .02) {
    vec3 around = textureLod(uColour, vec3(p / w, at), clamp(log2(3.2 * uPoints2 / w), lod, 5.)).rgb; around *= around; float inside = clamp((around.g - around.b) / max(colour.g - colour.b, 1e-4), 0., 1.2), v = texture(uNoise, p / 53.).g * .55 + texture(uNoise, p / 14.).b * .45 - .5;
    float thick = mix(1., smoothstep(.30, .90, inside * .95 + v * 1.9), uAway * (.35 + .65 * afar)); colour = mix(vec3(.016, .0165, .018) + colour * vec3(.20, .19, .30), colour * (1. + uAway * (.10 + 1.5 * v * (.4 + .6 * afar))) * mix(vec3(1.), vec3(.95, .94, 1.18), uAway * (.7 + .3 * afar)), thick); // (from the eye of the painting: as painted)
  }

  // seen from low down, bumps hide the hollows behind them
  vec3 view = normalize(cameraPosition - vWorld); float graze = ss(.60, .12, dot(even, view)) * (1. - pool); n = normalize(n + (n - even) * .9 * graze); shade = mix(shade, max(shade, calm.z), .65 * graze);

  // broken faces of the lava: the maps look down on them and have only streaks there, so they are seen from the side
  float side = ss(.88, .66, even.y) * (1. - moss * .8), close = ss(46., 12., r) * (1. - pool); vec4 wall = vec4(.5);
  if (side > .01) {
    vec4 wideColour = textureLod(uColour, vec3(p / w, at), lod); colour = mix(colour, wideColour.rgb * wideColour.rgb, side * .93); n = normalize(mix(n, even, side * .9)); shade = mix(shade, calm.z, side * .85); gloss *= 1. - .7 * side;
    vec3 e = abs(even) + 1e-3; float a = smoothstep(.35, .65, e.x / (e.x + e.z)), q = smoothstep(.30, .70, .5 + 1.1 * gn(p.x / 23., vWorld.y / 17., 610u) + .55 * (smoothstep(25., 110., r) - .5)); vec2 z1 = vec2(p.x, vWorld.y), z2 = vec2(p.y + 3.1, vWorld.y), x1 = vec2(dx.x, ux), y1 = vec2(dy.x, uy), x2 = vec2(dx.y, ux), y2 = vec2(dy.y, uy); vec4 f = vec4(0.); if (close > 0.) wall = vec4(0.);
    if (a < .99) { f += (1. - a) * mix(tile(3, ${METRES[3].toFixed(1)}, z1, x1, y1), tile(3, 19.3, z1 + 5.7, x1, y1), q); if (close > 0.) wall += (1. - a) * tile(0, ${METRES[0]}, z1, x1, y1); }
    if (a > .01) { f += a * mix(tile(3, ${METRES[3].toFixed(1)}, z2, x2, y2), tile(3, 19.3, z2 + 5.7, x2, y2), q); if (close > 0.) wall += a * tile(0, ${METRES[0]}, z2, x2, y2); }
    vec2 t = f.xy * 2. - 1. + (wall.xy * 2. - 1.) * .6 * close; n = normalize(n + side * (vec3(1. - a, 0., 0.) * t.x + vec3(0., 0., -a) * t.x + vec3(0., t.y, 0.)) * mix(1.6, 1.15, smoothstep(25., 110., r))); colour *= mix(1., clamp(.12 + 3.7 * f.w, .16, 3.6), side); // where it broke it is lighter than its skin
    shade *= mix(1., smoothstep(-.05, .70, f.z + .18), side * .85);
  }
  // rock, moss and gravel from close by
  if (close > 0.) {
    const vec4 NONE = vec4(.5, .5, 0., .5); vec4 a = moss < .98 && side < .99 ? tile(0, ${METRES[0]}, p, dx, dy) : vec4(.5), b = moss > .02 ? tile(1, ${METRES[1]}, p, dx, dy) : NONE, g = stones > .02 ? tile(2, ${METRES[2]}, p, dx, dy) : NONE; a = mix(a, vec4(.5, .5, wall.zw), side); // only what can be seen here
    float m = smoothstep(.38, .62, moss + (b.z - a.z) * .6 * close), k = smoothstep(.42, .58, stones + (g.z - .28) * .8 * close) * (1. - m); vec4 t = mix(mix(a, g, k), b, m); vec2 q = t.xy * 2. - 1.;
    // rain stands in the hollows of the rock and leaves its bumps dry
    float film2 = smoothstep(-.30, .22, smoothstep(.10, .60, gloss) * 1.12 - (a.z - .5) * 1.9 - .52) * (1. - m) * (1. - k);
    n = normalize(n + vec3(q.x, 0., -q.y) * close * mix(mix(1.4 * (1. - .70 * film2), .95, k), 1.05, m)); colour *= mix(vec3(1.), clamp(mix(1.36, 1., max(m, k)) + (t.w - .5) * (mix(mix(3.3, 1.9, k), 1.8, m) + m * vec3(.1, 0., .9)), .15, 2.8) * (1. - .30 * film2), close); shade *= mix(1., mix(1., smoothstep(mix(.12, -.25, max(m, k)), mix(.66, .55, max(m, k)), t.z), mix(mix(.62, .8, k), .60, m)), close);
    even = normalize(even + vec3(q.x, 0., -q.y) * close * .42 * (1. - m) * (1. - .75 * film2)); gloss = mix(gloss, mix(mix(.08 + .42 * film2, gloss * (.5 + .8 * g.z), k), .02, m), close);
  }
  even = normalize(mix(even, n, mix(.22, .80, uAway * ss(40., 6., r)) * (1. - pool))); // close by every edge of the wet stone catches the sky for itself
  gloss = mix(gloss, .30 + .62 * gloss, uAway * (1. - moss) * (1. - pool) * (1. - .45 * side)); // it rains: all bare stone is wet (from the eye of the painting: as painted)

  // the brook and the puddles
  float foam = 0.; vec3 lies = vec3(0., 1., 0.); // how the water lies: flat, or down a wall
  bool falls = false;
#ifndef BARE
  falls = p.x > ${BOX[0]}. && p.x < ${BOX[1]}. && p.y > ${BOX[2]}. && p.y < ${BOX[3]}.; if (falls) { vec3 face = cross(vec3(dx.x, ux, -dx.y), vec3(dy.x, uy, -dy.y)); falls = min(even.y, abs(face.y) / max(length(face), 1e-9)) < .86; }
#endif
  if (pool > 0. || falls) {
    vec2 e, wave = vec2(0.); float near = ss(26., 5., r) * uRings;
#ifndef BARE
    vec4 b = flow(p, e); if (b.x < 3.) { // it runs: small waves drawn out along the way it takes; where it falls it parts into white strands
      vec2 u = (p - vec2(${X0}., ${V0}.)) / ${D.toFixed(1)}; ivec2 q = clamp(ivec2(u + .5), ivec2(1), ivec2(${NX - 2}, ${NV - 2})), up = clamp(ivec2(u - e * ${(1.8 / D).toFixed(1)} + .5), ivec2(0), ivec2(${NX - 1}, ${NV - 1})); u = clamp(u - vec2(q) + .5, 0., 1.);
      vec2 rise = vec2(0.), w0 = .5 * (1. - u) * (1. - u), w1 = .75 - (u - .5) * (u - .5), w2 = .5 * u * u; // the slope it lies on, without the stones in it; smooth, or it would change its face at every half metre
      for (int k = 0; k < 9; k++) { ivec2 d = ivec2(k % 3, k / 3) - 1; float y = texelFetch(uBase, q + d, 0).r; vec2 a = d.x < 0 ? vec2(w0.x, u.x - 1.) : d.x > 0 ? vec2(w2.x, u.x) : vec2(w1.x, 1. - 2. * u.x), c = d.y < 0 ? vec2(w0.y, u.y - 1.) : d.y > 0 ? vec2(w2.y, u.y) : vec2(w1.y, 1. - 2. * u.y); rise += y * vec2(a.y * c.x, a.x * c.y) / ${D.toFixed(1)}; }
      // how fast it runs: by the way down along it, and a wall counts always; on gentle ground stones stand out of it
      float steep = length(rise), fast = smoothstep(.10, .42, max(-dot(rise, e), steep * .8 - .45)), lain = mix(1., pool, ss(1.5, .9, steep)), far = smoothstep(18., 60., r), along = b.w - .35 * vWorld.y, across = b.z; lies = normalize(mix(lies, vec3(-rise.x, 1., rise.y), fast));
      float o = gn(across / .11, (along - uTime * 1.1) / .42, 621u) + .7 * gn(across / .05 + 3., (along - uTime * 1.5) / .21, 622u); wave = (vec2(-e.y, e.x) * o * .11 + e * .05 * gn(across / .16, (along - uTime * .8) / .2, 623u)) * (1. - .8 * far) * (1. - fast) * ss(1.7, .6, b.x);
      if (pool > 0. && r < 30.) { // its bed shows through
        vec4 g = tile(2, ${METRES[2]}, p + wave * .4 * ss(9., 3., r), dx, dy); colour = mix(colour, vec3(.034, .035, .034) * clamp(.25 + 1.5 * (g.w - .5) + 1.1 * g.z, .06, 1.6) * mix(.5, 1., ss(.05, .5, b.x)), pool * ss(30., 14., r)); shade *= mix(1., .55 + .45 * smoothstep(.1, .5, g.z), pool * ss(30., 14., r));
      }
      if (fast > 0.) { // long strands, as fine as the picture can show, white where they are thick, torn towards the sides; the wet rock shows between them
        float whole = max(length(vec3(dx, ux)), length(vec3(dy, uy))) + 1e-5, thin = max(max(abs(dx.x * e.y - dx.y * e.x), abs(dy.x * e.y - dy.y * e.x)), wide * .6 + 1e-5), bend = across + .10 * gn(along / 1.7, 3.3, 627u) + .03 * gn(along / .5, across / .25, 632u), s1 = gn(bend / .05, (along - uTime * 2.3) / 2.6, 624u) * smoothstep(1.2, 3., .05 / thin), s2 = gn(bend / .13 + 5., (along - uTime * 2.) / 2., 625u) * smoothstep(1.2, 3., .13 / thin), s3 = gn(bend / .34 + 3.1, (along - uTime * 1.7) / 1.6, 626u) * smoothstep(1.2, 3., .34 / thin), beat = gn(bend / .4, (along - uTime * 2.2) / .8, 630u), torn = gn(bend / .018, (along - uTime * 2.6) / .5, 636u) * smoothstep(1.5, 4., .018 / whole) + .8 * gn(bend / .03 + 2.7, (along - uTime * 2.4) / .16, 637u) * smoothstep(1.5, 4., .03 / whole);
        float body = ss(.56, .12, b.x + .36 * s1 + .42 * s2 + .34 * s3 + .16 * beat + .10 * torn) * lain, wet = fast * ss(2.6, .5, b.x + .5 * s3); foam = fast * body * clamp(.62 + .6 * s1 + .7 * s2 + .5 * s3 + .45 * beat + .5 * torn, .04, 1.); gloss = mix(gloss, max(gloss, .55), wet); colour *= 1. - .35 * wet; gloss = mix(gloss, .9, fast * body); pool = mix(pool, body, fast);
      }
      float lands = smoothstep(.4, 2., texelFetch(uBase, up, 0).r - vWorld.y - 1.8 * steep); // where it lands, it is white and restless
      if (lands > 0.) { float turmoil = gn(p.x / .45 - uTime * .5, p.y / .45 + uTime * .4 + vWorld.y, 629u); lands *= ss(.90, .25, b.x + .4 * gn(p.x / .5, p.y / .5, 633u)) * clamp(.50 + .8 * gn(p.x / .28 + uTime * .7, p.y / .28 - uTime * .9 + vWorld.y * .6, 628u) * ss(26., 9., r) + .8 * turmoil, 0., 1.); foam = max(foam, lands); pool = max(pool, lands); }
    }
    if (p.x > ${SHORE[0]}. && p.x < ${SHORE[1]}. && p.y > ${SHORE[2]}. && p.y < ${SHORE[3]}.) wave += .010 * vec2(gn(p.x / .9 + uTime * .22, p.y / .6 - uTime * .13, 634u), gn(p.x / .6 - uTime * .17, p.y / .9 + uTime * .2, 635u)); // the tarn hardly moves
#endif
    if (near > 0.) wave += near * (ringAt(p, .21, 1.25, 631u) + .8 * ringAt(p + 7.3, .33, .9, 641u)) * .10;
    even = normalize(mix(even, lies, pool) + pool * vec3(wave.x, 0., -wave.y)); n = normalize(mix(n, even, pool));
  }

  vec4 o = texture(uLight, (p - vec2(${X0}., ${V0}.) + .5) / vec2(${MW}., ${MH}.)); vec3 from = o.gba * 2. - 1.003922;
  float seen = clamp((o.r + dot(from, n)) / max(.4614 + dot(FREE, n), .06), 0., 1.15);
  vec3 fires = fireLight(vWorld, n), lit = colour * (daylight(n) * seen * shade + fires * (.4 + .6 * shade)); lit = mix(lit, vec3(.80, .83, .85) * daylight(n) * mix(.45, 1., min(seen, 1.)), foam * .92);

  float nv = max(dot(even, view), .02); vec3 R = reflect(-view, even); float free = mix(1., ss(-.30, .28, R.y), uAway * (1. - pool)); R.y = max(R.y, .02); R = normalize(R); // what looks down sees only other rock
  float F = .03 + .97 * pow(1. - nv, 5.), open = clamp((o.r + dot(from, R)) / (.4614 + dot(FREE, R)), 0., 1.), shine = gloss * open * open * shade * mix(shade, 1., pool) * (1. - foam) * free;
  lit += skyFrom(R) * (min(F, .75) * shine);
  if (fires.r > .002) for (int i = 0; i < ${FIRES}; i++) { vec3 to = uFires[i].xyz + vec3(0., .25, 0.) - vWorld; float q = dot(to, to); if (uFires[i].w > 0. && q < 900.) { float k = max(dot(R, to) / sqrt(q + 1e-4), 0.); k *= k; k *= k; k *= k; k *= k; lit += WARM * uFires[i].w * k * (1. + 3. * pool) * shine * (.04 + F) * 34. / (4. + q); } } // the fire on wet stone
#ifndef BARE
${/vec3 hillside\(/.test(far.glsl ?? '') ? '  float hill = max(ss(-165., -232., p.x), max(ss(-16., -50., p.y), smoothstep(655., 692., p.y))) * smoothstep(2.2, 6., vWorld.y); if (hill > 0.) lit = mix(lit, hillside(vWorld, even), hill); // it runs into the hills as Far has them' : ''}
  if (sand > .97) lit = mix(lit, onPlain, smoothstep(.972, .985, sand)); // the last metre before the plain
#endif
  gl_FragColor = vec4(finish(throughAir(scanned(lit, cameraPosition, vWorld, smoothstep(.6, .95, sand)), cameraPosition, vWorld)), 1.);
}`;
