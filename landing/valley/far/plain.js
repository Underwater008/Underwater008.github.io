// The plain: black sand, gravel, wet banks, and water that mirrors. Squares of a net, finer towards the eye, reach to the horizon; bank and
// water are decided per pixel from the distance to the bank, so that they stay crisp from everywhere.
import { Box3, BufferAttribute, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, OrthographicCamera, PlaneGeometry, RGFormat, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from 'three';
import { FIRES, look, shared } from '../look.js';
import { glsl as riverCode } from './river.js';

export const NEAR = { left: -260, right: 200, far: -700, close: 60 }; // the near land draws the ground in here, I only add the water

/** Places on the river map: across the valley, and along it with less and less detail. p: x, and z away from the eye. */
const belt = /* glsl */`
float middle(float z) { return 180. + .085 * (z - 700.) + 170. * sin(z / 1500. + .4) * smoothstep(500., 2500., z); }
vec2 belt(vec2 p) { return vec2(.5 + (p.x - middle(p.y)) / 1500., log(max(1. + (p.y + 160.) / 900., .05)) / 2.807); }
float metres(float v) { v = v * 2. - 1.; return 8. * v / (1.001 - abs(v)); } // from the map: fine near the bank, coarse far from it
`;

export const screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
export const flat = 'varying vec2 vUv2; void main() { vUv2 = uv; gl_Position = vec4(position.xy, 1., 1.); }';

/** Red: metres from the bank, above 0 in the water (see metres()). Green: how much of the place is water, for places far away. Drawn in strips, so that nothing else has to wait. */
export async function drawRiver(renderer) {
  const W = 2048, H = 4096, target = new WebGLRenderTarget(W, H, { format: RGFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false });
  target.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); target.scissorTest = true;
  const material = new ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: flat, fragmentShader: `${riverCode} varying vec2 vUv2;
    void main() { float z = (exp(vUv2.y * 2.807) - 1.) * 900. - 160., d = river(vec2((vUv2.x - .5) * 1500. + valleyX(z), z)), soft = max(.6, .75 * 900. * 2.807 / 4096. * exp(vUv2.y * 2.807)); gl_FragColor = vec4(.5 + .5 * d / (abs(d) + 8.), smoothstep(-soft, soft, d), 0., 1.); }` });
  const quad = new Mesh(new PlaneGeometry(2, 2), material), scene = new Scene(), strips = 8; quad.frustumCulled = false; scene.add(quad);
  const redraw = async () => {
    for (let i = 0; i < strips; i++) {
      target.scissor.set(0, i * H / strips, W, H / strips); target.texture.generateMipmaps = i === strips - 1;
      const was = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(target); renderer.render(scene, screen); renderer.setRenderTarget(was); renderer.autoClear = auto;
      await new Promise((done) => setTimeout(done));
    }
  };
  await redraw(); return { target, redraw };
}

/** Everything a material needs to draw this ground: plain() for sand and gravel, waterAt() for what lies over it. Needs `look` before it. */
export const plainCode = /* glsl */`
uniform sampler2D uRiver, uMirror, uGravel; uniform vec2 uMirrorSize; uniform float uPitch; uniform vec4 uBody;
${belt}
${riverCode.slice(0, riverCode.indexOf('float valleyX'))}
vec2 stepX, stepY; // how far the ground moves from one pixel to the next
void steps(vec2 p) { stepX = dFdx(p); stepY = dFdy(p); }

/** Small stones: how they lean, how high they stand (metres), how light they are (1: as usual), and how much of all that one can see from here. */
struct Gravel { vec2 lean; float high, tone, close; };
Gravel gravelAt(vec2 p) {
  const mat2 T = mat2(.8, .6, -.6, .8);
  float lx = length(stepX), ly = length(stepY), foot = .5 * (lx + ly), small = min(lx, ly); Gravel g = Gravel(vec2(0.), 0., 1., smoothstep(.085, .018, foot)); vec4 usual = textureLod(uGravel, vec2(.5), 10.);
  float wide = smoothstep(.22, .05, small) * (1. - .75 * g.close), high = smoothstep(1.1, .3, small) * (1. - wide) * (1. - g.close); // farther away the stones run together into patches
  if (high > 0.) { vec4 c = textureGrad(uGravel, T * p / 67., T * stepX / 67., T * stepY / 67.) - usual; g.lean = c.rg * T * high; g.tone += c.a / usual.a * .6 * high; }
  if (wide > 0.) { vec4 c = textureGrad(uGravel, p / 14.7, stepX / 14.7, stepY / 14.7) - usual; g.lean += c.rg * 1.3 * wide; g.tone += c.a / usual.a * .8 * wide; }
  if (g.close <= 0.) return g;
  float k = smoothstep(.47, .53, texture(uNoise, p / 23.).b);
  vec4 n = k < 1. ? textureGrad(uGravel, p / 3.2, stepX / 3.2, stepY / 3.2) - usual : vec4(0.), m = k > 0. ? textureGrad(uGravel, T * p / 3.2 + .37, T * stepX / 3.2, T * stepY / 3.2) - usual : vec4(0.); m.rg = m.rg * T; n = mix(n, m, k) * g.close;
  g.lean += n.rg * 2.; g.high = n.b / 16.; g.tone = max(g.tone + n.a / usual.a, .1); return g;
}

vec3 mossTone(float t, float v) { vec3 a = vec3(.235, .245, .040), b = vec3(.120, .128, .030), c = vec3(.105, .082, .038); return (t < .5 ? mix(a, b, t * 2.) : mix(b, c, t * 2. - 1.)) * (1. + .4 * v); }

/** Metres from the bank (above 0 in the water), and how much of this pixel is water; g: the stones here. p: x, and z away from the eye. */
vec2 bank(vec2 p, out Gravel g) {
  vec2 m = textureGrad(uRiver, belt(p), belt(p + stepX) - belt(p), belt(p + stepY) - belt(p)).rg; m.r = metres(m.r); float w = fwidth(m.r);
  if (m.r > 12. + 3. * w) { g = Gravel(vec2(0.), 0., 1., 0.); return vec2(m.r, 1.); } // out on the water nobody asks for stones
  g = gravelAt(p);
  m.r -= g.close * (texture(uNoise, p / 31.).a - .5) * 2.4 * smoothstep(9., 1., abs(m.r)) + g.high * 20.; // the bank is not drawn with a ruler: water stands in every hollow
  float soft = max(w * .7, .05); return vec2(m.r, mix(smoothstep(-soft, soft, m.r), m.g, smoothstep(.5, 1.6, w)));
}
/** The mirrored land and sky at this pixel, moved a little by waves. a: how much of it is open sky. */
vec4 mirrored(vec2 shake) { return textureLod(uMirror, clamp(gl_FragCoord.xy / uMirrorSize + shake, .002, .998), 0.); }

/** Fires in the water: each a bright shape upside down that the waves pull towards the eye. lean: slope of the water here. */
vec4 fireMirrored(vec3 world, vec3 eye, vec2 lean) {
  vec2 to = world.xz - eye.xz; float r = max(length(to), .01), down = degrees(atan(eye.y - world.y, r)), glow = 0.;
  for (int i = 0; i < ${FIRES}; i++) {
    vec2 f = uFires[i].xz - eye.xz; float away = length(f), h = uFires[i].y; if (uFires[i].w <= 0. || h < -9. || h > 16. || away < r || away > 4000.) continue;
    float side = degrees((f.x * to.y - f.y * to.x) / (r * away)), low = degrees(atan(eye.y + h, away)), tall = degrees(1.2 / away), dn = down - low; if (dn < -.4 || dn > 6. + tall || dot(f, to) < 0. || abs(side) > 4. + 40. / away) continue;
    float j = (texture(uNoise, vec2(dn * 1.9 + uTime * .05, side * .05 - uTime * .03)).b - .5) * (.10 + .36 * min(dn, 3.)) + degrees(lean.x) * .5, w = .055 + degrees(.22 / away) + .085 * max(dn, 0.);
    float rip = .45 + .9 * texture(uNoise, vec2(side * .23, dn * 3.4 + uTime * .11)).a;
    glow += uFires[i].w * (.88 + .12 * sin(uTime * 5.1 + float(i) + 1.7 * sin(uTime * 1.9))) * 1.15 * rip * exp(-(side + j) * (side + j) / (w * w)) * exp(-max(dn - tall * .7, 0.) / .62) * smoothstep(0., .10 + tall * .3, dn) * smoothstep(16., 6., h);
  }
  return vec4(2.3, .74, .14, clamp(glow, 0., .9));
}
/** The pool of light around a fire far away, as the painting has it. */
vec3 firePool(vec3 world, vec3 eye) {
  float sum = 0.; for (int i = 0; i < ${FIRES}; i++) { vec3 to = uFires[i].xyz - world; float q = dot(to, to); if (uFires[i].w <= 0. || q > 6000.) continue; sum += uFires[i].w * smoothstep(120., 900., distance(uFires[i].xyz, eye)) * (.42 * exp(-q / 169.) + .10 * exp(-q / 1500.)); }
  return vec3(1., .34, .07) * sum;
}

/** Large patches where the wind lies on the water. */
float wind(vec2 p) { return 1. + (texture(uNoise, p / vec2(260., 640.) + uTime * .0035).r - .5) * .42; }
/** Sand and gravel, lit. d: metres from the bank. Under water it is the bed. */
vec3 sandAt(vec3 world, vec3 eye, float d, Gravel g) {
  vec2 p = vec2(world.x, -world.z), q = vec2(p.x - middle(p.y), p.y); vec3 to = eye - world; float r = length(to); vec3 view = to / r;
  float n1 = gnoise(p / 190., 320u), n2 = gnoise(p / 41., 321u), n3 = gnoise(p / 9., 322u), s = max(-d, 0.);
  float wet = smoothstep(-26., 0., d + 7. * n2 + 4. * n3), bar = smoothstep(.05, .5, n1 * .6 + n2 * .5 + .25 * n3);
  // what floods have left: courses that ran dry, lighter bars of gravel between them, lines where the water stood
  float near = smoothstep(1000., 350., r); vec2 bent = q + vec2(46. * n1 + 6. * n2 + 1.5 * n3, 0.); vec4 o1 = texture(uNoise, bent / vec2(330., 1900.)), o2 = texture(uNoise, bent / vec2(120., 790.) + .37), o3 = texture(uNoise, bent / vec2(41., 230.) + .71);
  float run = (o1.g - .5) * .9 + (o2.g - .5) * .7, dry = max(1. - smoothstep(.014, .026, abs(o1.b - .5)), .8 * (1. - smoothstep(.016, .034, abs(o2.b - .5)))) * smoothstep(-.4, .3, n2 + run), fine = (o3.g - .5) * smoothstep(700., 160., r);
  float heap = smoothstep(.02, .075, run + fine * .5) * smoothstep(-.3, .3, n1 + n2 * .6); // bars of gravel with an edge
  float m = log2(1. + s / 2.4) * 2.2 + n3 * .8 + run * 2., mark = pow(.5 + .5 * cos(m * 6.2832), 4.) * smoothstep(-.1, .5, n2 + n3 * .6) * exp(-s / 9.) * smoothstep(.0, 1.2, s) * smoothstep(260., 70., r);
  wet = max(wet, near * dry * .75);
  vec3 c = mix(vec3(.030, .031, .033), vec3(.062, .062, .060), clamp(bar + (heap * .42 + run * .5 + fine * .8 - .10) * near, 0., 1.) * (1. - wet));
  c *= 1. + near * (heap * .22 + run * .3 + fine * .8 - dry * .28 + mark * .5 - .04);
  float side = smoothstep(330., 760., abs(q.x) + 120. * n1 + 50. * n2), edge = mix(.25, .5, uAway), green = side * smoothstep(-edge, edge, n1 * .5 + n2 * .6 + .5 * n3 + (run + fine) * near) * .8;
  c = mix(c, mossTone(clamp(.45 + .5 * n2, 0., 1.), 0.), green);
  float stony = mix(.5, 1., smoothstep(-.2, .5, bar * .6 + n3 * .5 + run + .2)), low = smoothstep(90., 12., eye.y) * near; c *= mix(1., g.tone * g.tone * .35 + g.tone * .65, stony);
  vec3 n = normalize(vec3(g.lean.x * stony + (o3.a - .5) * .10 * low, 1., -g.lean.y * stony + (o3.b - .5) * .16 * low));
  float film = wet * wet, streak = smoothstep(1100., 420., r) * smoothstep(24., 60., r); if (streak > 0.) film *= mix(1., smoothstep(.34, .60, texture(uNoise, bent / vec2(17., 71.)).b + (wet - .5) * .35) * .75, streak * step(d, 0.));
  float stands = smoothstep(-.004, .010, g.high - .012 * film) * g.close; // stones stand out of the film of water
  c *= mix(1., .62, max(film, step(0., d)) * g.close);
  vec3 lit = c * (daylight(n) * .93 * (1. + min(g.high, 0.) * 26.) + fireLight(world, n) * 2.) + firePool(world, eye) * (1. - .5 * step(0., d));
  if (d > .7 * max(length(stepX), length(stepY))) return lit; // the bed: what shines lies above it
  float hollow = texture(uNoise, p / 19. + .61).g + texture(uNoise, p / 5.3).b * .22 - .76 + film * .12 + dry * .10 * low - g.high * 3., rim = max(.5 * (length(stepX) + length(stepY)) * (.4 + 1.6 * g.close), .025), pool = smoothstep(0., rim, hollow) * film * smoothstep(260., 60., r) * mix(1., .4, smoothstep(6., 40., eye.y)); // puddles
  float core = smoothstep(-3.2, -.8, d) * smoothstep(1300., 500., r); if (core > 0.) core *= smoothstep(1., 2.4, d - metres(textureLod(uRiver, belt(p), 3.5).r)); // the middle of a brook that has run dry: higher than what lies around it on the map
  if (core > 0.) { float thread = texture(uNoise, bent / vec2(19., 88.) + .23).b - .60 + .16 * core; pool = max(pool, smoothstep(0., max(.03, .10 * (length(stepX) + length(stepY))), thread) * core * .9); } // where a brook seeps away it leaves threads of water
  float F = min(.03 + .97 * pow(1. - max(view.y, .02), 5.), .75), nv = max(dot(n, view), 0.); vec2 lean = mix(vec2(n.x, -n.z) * .5, vec2(0.), pool); vec4 sky = mix(vec4(skyFrom(reflect(-view, vec3(0., 1., 0.))) * .9, .7), mirrored(vec2(lean.x * view.y, lean.y) * uPitch * .35), smoothstep(3., 1., world.y)); // only what lies low lies in the mirror
  float shine = mix(mix(.05, .42, film) * mix(1., 1.9 * (1. - stands), g.close * film), 1., pool);
  float damp = low * (1. - pool) * (.25 + .75 * uRain) * (.035 + .55 * pow(1. - min(nv + .12, 1.), 4.)) * mix(.30, 1., smoothstep(-.001, .006, g.high) * g.close + (1. - g.close) * .4) * (1. - .6 * film) * (.6 + run + fine); // every stone is wet with rain
  vec4 f = fireMirrored(world, eye, lean); vec3 R = reflect(-view, n); R.y = abs(R.y);
  return mix(lit, lit * .55, pool) + sky.rgb * mix(sky.a, 1., pool) * mix(F, (.10 + .90 * pow(1. - max(view.y, 0.), 2.2)) * wind(p), pool) * shine + skyFrom(R) * max(damp, 0.) * mix(.35, 1., sky.a) + f.rgb * f.a * film * F * .5;
}
/** For the near land: the ground of the plain at a point of it, lit, before scan and air. */
vec3 plain(vec3 world, vec3 eye) { if (world.y < 0. && eye.y > 0.) world += (eye - world) * (-world.y / (eye.y - world.y)); /* below the water the bank is where the eye meets the water */ vec2 p = vec2(world.x, -world.z); steps(p); Gravel g; float d = bank(p, g).x; return d > 12. ? vec3(.020, .021, .022) : sandAt(world, eye, d, g); }

/** Rings of falling drops: slope of the water. */
vec2 drops(vec2 p, float size, float seed) {
  p /= size; vec2 c = floor(p), f = p - c; vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9))) + seed) * 43758.5453);
  float t = uTime * (.55 + .35 * h.x) + h.y * 9., k = floor(t), a = t - k; vec2 at = .32 + .36 * fract(vec2(h.z, h.x) * 7.3 + k * vec2(.618, .381)) - f; float r = length(at), w = r - a * .55;
  return step(fract(h.z * 13.7 + k * .7548), .55 * uRain) * at / max(r, 1e-3) * sin(w * 44.) * exp(-w * w * 260.) * (1. - a) * (1. - a);
}
/** The water: what it mirrors, darker where one looks down into it, clear at its edge. a: how much of the light of its bed comes through. */
vec4 waterAt(vec3 world, vec3 eye, float d) {
  vec2 p = vec2(world.x, -world.z); vec3 to = eye - world; float r = length(to); vec3 view = to / r;
  float foot = max(length(stepX), length(stepY)), gust = uWind.z, a = texture(uNoise, p / vec2(90., 260.) + uTime * vec2(.010, .016)).g - .5, b = texture(uNoise, p / vec2(290., 839.) - uTime * .004).r;
  vec2 lean = vec2(0.), blow = vec2(uWind.x, -uWind.y);
  float ruffled = smoothstep(.44, .66, texture(uNoise, (p - blow * uTime * 1.6) / vec2(170., 118.)).r + (gust - .4) * .25) * smoothstep(0., 7., d); // cat's paws: the rest lies still
  float seen = smoothstep(1.1, .12, foot); if (seen > 0.) {
    vec4 w1 = texture(uNoise, (p - blow * uTime * .55) / 19.), w2 = texture(uNoise, (p * vec2(1., .72) - blow * uTime * .32) / 6.1 + .4), w3 = texture(uNoise, (p.yx + blow * uTime * .2) / 47.);
    lean += seen * ((vec2(w1.g, w1.b) - .5) * mix(.010, .050, ruffled) + (vec2(w2.b, w2.a) - .5) * mix(.006, .050, ruffled) * smoothstep(.25, .03, foot) + (w3.gb - .5) * .012) * smoothstep(0., 2.5, d);
  }
  float close = smoothstep(.030, .008, foot); if (close > 0. && uRain > 0.) lean += close * .22 * (drops(p, .34, 0.) + drops(p + 7.7, .53, 3.1));
  vec2 out1 = p - vec2(uBody.x, -uBody.y); float R = max(length(out1), .05); if (uBody.w > .01 && R < 7.) lean += out1 / R * sin(R * 17. - uTime * 9.) * .085 * uBody.w * exp(-R * .75) * smoothstep(.05, .3, R);
  vec4 m = mirrored(vec2(lean.x * view.y, -lean.y) * 2. * uPitch + vec2(0., -a * (.06 + .30 * b * b) * .0175 * uPitch * smoothstep(3000., 600., r) * smoothstep(0., 3., d)));
  float nv = clamp(view.y + dot(lean, vec2(view.x, -view.z)) * 1.6, 0., 1.), F = .10 + .90 * pow(1. - nv, 2.2);
  if (uBody.z > .01) { // somebody stands in the picture
    vec3 back = vec3(-view.x - lean.x * 2.5, view.y, -view.z + lean.y * 2.5); vec2 go = back.xz / max(length(back.xz), 1e-3), be = uBody.xy - world.xz; float along = dot(be, go), off = abs(be.x * go.y - be.y * go.x), up = along * back.y / max(length(back.xz), 1e-3);
    float half1 = up < .75 ? .15 : mix(.25, .11, smoothstep(1.36, 1.52, up)); m.rgb *= 1. - .84 * uBody.z * smoothstep(half1 + .07, half1 - .05, off) * smoothstep(1.86, 1.70, up) * smoothstep(-.1, .2, along);
  }
  float deep = .40 * (1. - exp(-max(d, 0.) / 5.)) + .22 * smoothstep(18., 60., d), clear = max(exp(-deep * 8.) - .06, 0.) * 1.06 * smoothstep(320., 90., r) * (1. - F);
  vec3 c = ((vec3(.018, .021, .022) + uAway * vec3(.100, .108, .112)) * (1. - F - clear) + m.rgb * F) * wind(p); // it comes from the glaciers: seen from above it is milky
  vec4 f = fireMirrored(world, eye, lean); return vec4(mix(c, f.rgb, f.a), clear * (1. - f.a));
}
`;

const FINEST = 8, CELLS = 8, REACH = 1.7, MOST = 360;
/** The net: squares of 8 by 8 cells, chosen for every picture. Corners stand still in the world; before a coarser square takes over they slide into its net. */
function net() {
  const g = new InstancedBufferGeometry(), corner = new Float32Array((CELLS + 1) ** 2 * 3), index = [], place = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3); place.setUsage(DynamicDrawUsage);
  for (let j = 0, i = 0; j <= CELLS; j++) for (let k = 0; k <= CELLS; k++, i += 3) { corner[i] = k; corner[i + 2] = j; }
  for (let j = 0; j < CELLS; j++) for (let k = 0; k < CELLS; k++) { const a = j * (CELLS + 1) + k, b = a + 1, c = a + CELLS + 1, d = c + 1; index.push(a, d, b, a, c, d); }
  g.setAttribute('position', new BufferAttribute(corner, 3)); g.setAttribute('place', place); g.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  const frustum = new Frustum(), matrix = new Matrix4(), box = new Box3(), eye = new Vector3(); let count = 0, without = null, around = null, within = 0;
  const visit = (x, z, size) => {
    box.min.set(x, -.7, z); box.max.set(x + size, 1.1, z + size); if (!frustum.intersectsBox(box)) return;
    if (without?.(x, z, size)) return;
    if (around && Math.hypot(Math.max(x - around.x, 0, around.x - x - size), Math.max(z - around.z, 0, around.z - z - size)) > within) return;
    if (size > FINEST && Math.hypot(Math.max(x - eye.x, 0, eye.x - x - size), Math.max(eye.y, 0), Math.max(z - eye.z, 0, eye.z - z - size)) < size * REACH) {
      const h = size / 2, i = eye.x > x + h ? h : 0, j = eye.z > z + h ? h : 0; visit(x + i, z + j, h); visit(x + h - i, z + j, h); visit(x + i, z + h - j, h); visit(x + h - i, z + h - j, h); return;
    }
    if (count < MOST) { place.array[count * 3] = x; place.array[count * 3 + 1] = z; place.array[count++ * 3 + 2] = size; }
  };
  /** hidden(x, z, size): is this square under somebody else's land? middle, radius: only what is near this point. */
  return { geometry: g, choose(camera, hidden = null, middle = null, radius = 0) {
    count = 0; without = hidden; around = middle; within = radius; eye.setFromMatrixPosition(camera.matrixWorld); frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let z = 0; z > -3; z--) for (let x = -1; x < 1; x++) visit(x * 8192, z * 8192, 8192);
    g.instanceCount = count; place.clearUpdateRanges(); place.addUpdateRange(0, count * 3); place.needsUpdate = true; return count;
  } };
}

const vertexShader = `attribute vec3 place; uniform sampler2D uRiver; uniform vec3 uEye; varying vec3 vWorld; ${belt} ${riverCode.slice(0, riverCode.indexOf('float valleyX'))}
  void main() {
    // (no corner on a round number: one that lies exactly in the plane of the camera confuses some drivers)
    float cell = place.z / ${CELLS}.; vec2 at = place.xy + position.xz * cell; float r = distance(uEye, vec3(at.x, 0., at.y));
    at = place.xy + (position.xz - mod(position.xz, 2.) * smoothstep(${(REACH * 1.5).toFixed(2)}, ${(REACH * 1.96).toFixed(3)}, r / place.z)) * cell + vec2(.0137, .0071); r = distance(uEye, vec3(at.x, 0., at.y)); // to the last bit the same in both squares, or light shines through
    vec2 p = vec2(at.x, -at.y); float s = -metres(textureLod(uRiver, belt(p), 0.).r), y = 0.; // as sand() in river.js
    if (s > 0.) y = .34 * (1. - exp(-s / 7.)) + .42 * smoothstep(6., 55., s) + (.16 * gnoise(p / 23., 401u) + .05 * gnoise(p / 7., 402u)) * smoothstep(1., 16., s) * smoothstep(500., 200., r);
    vWorld = vec3(at.x, y, at.y); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  }`;

export function createPlain(uniforms) {
  const far = net(), close = net(), own = { ...shared, ...uniforms, uEye: { value: new Vector3() } };
  const material = new ShaderMaterial({ uniforms: own, vertexShader, fragmentShader: `${look} ${plainCode} varying vec3 vWorld;
      void main() {
        vec2 p = vec2(vWorld.x, -vWorld.z); steps(p); Gravel g; vec2 b = bank(p, g); vec4 w = b.y > .001 ? waterAt(vWorld, cameraPosition, b.x) : vec4(0.); float through = mix(1., w.a, b.y);
        vec3 c = w.rgb * b.y; if (through > .004) c += through * sandAt(vWorld, cameraPosition, b.x, g);
        gl_FragColor = vec4(finish(throughAir(scanned(c, cameraPosition, vWorld, 1.), cameraPosition, vWorld)), 1.);
      }` });
  const mesh = new Mesh(far.geometry, material); mesh.frustumCulled = false;
  // near the person the same net again, only its depth: sand and water cut off the legs
  const cut = new Mesh(close.geometry, new ShaderMaterial({ uniforms: own, vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false })); cut.frustumCulled = false; cut.renderOrder = -5;
  // the water that stands over the near land
  const sheet = new PlaneGeometry(NEAR.right - NEAR.left + .7, NEAR.close - NEAR.far + .7, 21, 37); sheet.rotateX(-Math.PI / 2); sheet.translate((NEAR.left + NEAR.right) / 2, 0, (NEAR.far + NEAR.close) / 2);
  const shore = { value: null }, water = new Mesh(sheet, new ShaderMaterial({ uniforms: { ...own, uShore: shore }, transparent: true, depthWrite: false, vertexShader: `varying vec3 vWorld; uniform vec3 uEye;
      void main() { // the near land is made of triangles, large ones far away: for the depth test the water lies a little higher, so that its bank stays the drawn one
        vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); vec4 up = projectionMatrix * viewMatrix * vec4(position + vec3(0., .05 + .45 * smoothstep(12., 130., distance(position, uEye)), 0.), 1.); if (up.w > .1 && gl_Position.w > .1) gl_Position.z = up.z / up.w * gl_Position.w;
      }`, fragmentShader: `${look} ${plainCode} varying vec3 vWorld; uniform sampler2D uShore;
      void main() {
        vec2 p = vec2(vWorld.x, -vWorld.z); steps(p); Gravel g; vec2 b = bank(p, g);
        float ground = 2.06 - 4. * texture(uShore, ((vWorld.xz - vec2(${NEAR.left}., ${NEAR.far}.)) / 2. + .5) / vec2(${(NEAR.right - NEAR.left) / 2 + 1}., ${(NEAR.close - NEAR.far) / 2 + 1}.)).r - g.high * 2., soft = max(fwidth(ground), .004); // how deep the near land lies here
        b = vec2(min(b.x, ground * 9.), b.y * smoothstep(-soft, soft, ground)); if (b.y < .002) discard; vec4 w = waterAt(vWorld, cameraPosition, b.x);
        const vec3 BED = vec3(.020, .021, .022); vec3 c = w.rgb + w.a * BED; float a = 1. - w.a * pow(clamp(.021 / max(dot(c, vec3(.33)), 1e-3), 0., 1.), .55); // blended after finish(): as bright as if it had been mixed as light
        gl_FragColor = vec4((finish(throughAir(scanned(c, cameraPosition, vWorld, 1.), cameraPosition, vWorld)) - (1. - a) * finish(BED)) / a, a * b.y);
      }` })); water.frustumCulled = false; water.renderOrder = 5;
  return { mesh, cut, water, shore, material, uniforms: own, far, close, dispose() { for (const it of [mesh, cut, water]) { it.geometry.dispose(); it.material.dispose(); } } };
}
