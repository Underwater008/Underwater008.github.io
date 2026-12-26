// Flames. The hot gas over the embers is a volume whose thin skin glows; every pixel looks through it. Seen edge-on the skin is long and
// bright, seen from the front it is a veil: that is what makes sheets. What leaves the embers gets faster, so all shapes stretch upwards and tear.
import { AddEquation, BackSide, BoxGeometry, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial } from 'three';
import { look, shared } from '../look.js';
import { grainTexture } from './grain.js';

export function createFlames(count) {
  const base = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage); // where the embers are, and how much larger than life it is drawn
  const heat = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage); // power, a number of its own, detail 0..1, light of the whole
  const lean = new InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(DynamicDrawUsage);
  const over = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
  const instanced = (geometry) => { const g = new InstancedBufferGeometry(); g.index = geometry.index; g.setAttribute('position', geometry.getAttribute('position')); g.setAttribute('base', base); g.setAttribute('heat', heat); g.setAttribute('lean', lean); g.instanceCount = count; return g; };
  const uniforms = { ...shared, uGrain: { value: grainTexture() } };

  const flames = new Mesh(instanced(new BoxGeometry(1.9, 1.75, 1.9).translate(0, .78, 0)), new ShaderMaterial({
    ...over, side: BackSide, uniforms,
    vertexShader: `attribute vec4 base, heat; attribute vec2 lean; varying vec3 vLocal; flat varying vec3 vEye; flat varying vec4 vHeat, vBase; flat varying vec2 vLean;
      void main() { vLocal = position; vEye = (cameraPosition - base.xyz) / base.w; vHeat = heat; vBase = base; vLean = lean; gl_Position = heat.x > .004 ? projectionMatrix * viewMatrix * vec4(base.xyz + position * base.w, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */`${look}
      uniform sampler3D uGrain; uniform mat4 projectionMatrix;
      varying vec3 vLocal; flat varying vec3 vEye; flat varying vec4 vHeat, vBase; flat varying vec2 vLean;
      const float SKIN_ = .075, DEEP = .80;
      float tall;

      vec2 bend(float y) { float t = uTime * .8 + vHeat.y * 9.; return vLean * y * sqrt(max(y, 0.)) + .035 * y * vec2(sin(t * 2.1 + y * 3.1), cos(t * 1.7 + y * 2.6)); }

      /** Above 0 inside the hot gas. The envelope is a wide low cone: high up only the strongest streaks reach through it, and end in points. */
      float gas(vec3 p) {
        float y = max(p.y, 0.), v = y / tall, up = sqrt(y + .015); vec2 q = p.xz - bend(y); // up: how long it has been on its way
        float t = uTime + vHeat.y * 31.7, flow = up * 1.02 - t, tw = 1.5 * y + .21 * t; float r = length(q); q = mat2(cos(tw), sin(tw), -sin(tw), cos(tw)) * q;
        vec4 w = texture(uGrain, vec3(q.x * .95, flow * .47, q.y * .95 + .4)); q += (w.rg - .5) * .24 * smoothstep(0., .45, y);
        vec4 a = texture(uGrain, vec3(q.x * 2.15, flow * .72, q.y * 2.15 + t * .06)), c = texture(uGrain, vec3(q.x * 4.6 + .3, flow * 1.55, q.y * 4.6 - t * .09));
        float n = ((a.r - .5) * 2.05 + (c.g - .5) * .70 + (c.b - .5) * .40) * vHeat.z + (w.b - .5) * 1.5 * (1. - vHeat.z);
        return .50 - r * (3.0 - 1.0 * min(v, 1.) + .7 * (1. - vHeat.z)) - v * 1.10 - .75 * max(v - .72, 0.) + n * (.62 + 1.08 * min(v, 1.1));
      }
      #define SKIN (SKIN_ + .10 * (1. - vHeat.z))
      float skin(float f) { return SKIN * tanh(f / SKIN); }
      float deep(float f) { float u = clamp(f / DEEP, 0., 1.); return DEEP * u * u * u * (1. - .5 * u) + max(f - DEEP, 0.); }

      void main() {
        vec3 d = normalize(vLocal - vEye); tall = .95 * (.30 + .70 * vHeat.x);
        // where the ray passes the bent middle of the flame
        float l = max(dot(d.xz, d.xz), 1e-4), t = dot(-vEye.xz, d.xz) / l; for (int i = 0; i < 2; i++) t = dot(bend(clamp(vEye.y + d.y * t, 0., 1.5)) - vEye.xz, d.xz) / l;
        float half_ = .27 / max(sqrt(l), .55); vec3 mid = vEye + d * max(t - .05, .02);
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), fine = vHeat.z > .5 ? 1. : 2.2;
        float thin = mix(1., .62, smoothstep(.35, .95, mid.y / tall)); // high up the tongues are thin
        float s = max(t - half_, .03), end = t + half_, dt = .007 * j * fine, was = gas(vEye + d * s), rim = 0., core = 0., high = 0.; s += dt;
        for (int i = 0; i < 54; i++) {
          if (s > end) break; vec3 p = vEye + d * s; float f = gas(p), df = f - was, a, b;
          if (abs(df) > 1e-3) { a = (skin(f) - skin(was)) / df; b = (deep(f) - deep(was)) / df; } else { float h = tanh(f / SKIN); a = 1. - h * h; b = smoothstep(0., DEEP, f); }
          float low = smoothstep(-.03, .12, p.y); rim += a * dt * low; core += b * dt * low; high += b * dt * low * p.y; was = f;
          dt = clamp((abs(f) - .05) * .080, .0125, .036) * fine * thin; s += dt; // small steps at the skin, large ones where nothing is
        }
        float v = clamp(high / max(core, 1e-4) / tall, 0., 1.);
        vec3 c = mix(vec3(1., .33, .062), vec3(1., .24, .036), smoothstep(.15, .9, mid.y / tall)) * rim * 7.4 + mix(vec3(1., .60, .230), vec3(1., .40, .085), smoothstep(.12, .72, v)) * core * 13.;
        c *= 1. + 1.1 * (1. - vHeat.z); float cover = 1. - exp(-(rim * 9. + core * 9.) * (1. + 1.6 * (1. - vHeat.z))), far = length(vEye) * vBase.w; c *= vHeat.w * exp(-pow(far / 6000., 1.75));
        if (cover < .003) discard;
        c = finish(c); c.g = min(c.g, c.r * .90); c.b = min(c.b, c.g * .78); // where all of it is too bright it stays the yellow of fire, never lemon
        gl_FragColor = vec4(c * smoothstep(.003, .03, cover), cover * .92);
        vec4 clip = projectionMatrix * viewMatrix * vec4(vBase.xyz + mid * vBase.w, 1.); gl_FragDepth = clamp(gl_DepthRange.near + gl_DepthRange.diff * (clip.z / clip.w * .5 + .5), 0., 1.); // the land shares the depth out (land.js)
      }`,
  }));

  // the light that hangs in the wet air around it
  const glow = new Mesh(instanced(new PlaneGeometry(2, 2)), new ShaderMaterial({
    ...over, uniforms,
    vertexShader: `attribute vec4 base, heat; varying vec2 vAt; varying vec3 vSee; flat varying float vPower;
      void main() { vec3 middle = base.xyz + vec3(0., .42 * base.w, 0.), to = cameraPosition - middle; float d = max(length(to), .1), r = max(d * .062, 1.25 * base.w); to /= d; // as wide as in the painting, seen from far
        vec3 side = normalize(vec3(to.z, 0., -to.x) + vec3(1e-5, 0., 0.)), up = cross(to, side); vAt = position.xy * r / (d * .01745 + .16 * base.w); vSee = vec3(position.xy, 0.); vPower = heat.x * heat.w;
        vec3 w = middle + (side * position.x + up * position.y) * r + to * min(r * .8, d * .3); gl_Position = heat.x > .004 ? projectionMatrix * viewMatrix * vec4(w, 1.) : vec4(2., 2., 2., 1.); }`,
    fragmentShader: `${look} varying vec2 vAt; varying vec3 vSee; flat varying float vPower;
      void main() { float r = length(vAt), e = 1. - smoothstep(.55, 1., length(vSee.xy)); float g = .36 * exp(-r * r / .085) + .13 * exp(-r / .5) + .030 * exp(-r / 1.8);
        vec3 c = vec3(1., .40, .11) * g * vPower * e; c = 1.055 * pow(c + 1e-5, vec3(1. / 2.2)) - .018; float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
        c = max(c * c * .9 + n * .008 * e, 0.); gl_FragColor = vec4(c, 0.); }`,
  }));
  for (const m of [flames, glow]) { m.frustumCulled = false; } glow.renderOrder = 20; flames.renderOrder = 21;

  return {
    meshes: [glow, flames],
    set(i, x, y, z, size, power, seed, detail, light, lx, lz) { base.setXYZW(i, x, y, z, size); heat.setXYZW(i, power, seed, detail, light); lean.setXY(i, lx, lz); },
    done() { base.needsUpdate = heat.needsUpdate = lean.needsUpdate = true; },
    dispose() { for (const m of [flames, glow]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
