// Seven red threads. They hang from seven stars of the name down to the boat, and later
// each one lifts its block out of it. Drawn as ribbons a pixel or two wide on screen.

import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three';
import { BLOCK, BLOCKS, BOAT, KEPT, LINTEL, mix, smooth } from '../story.js';
import { PAINT } from './look.js';
import { starName } from './title.js';

const STEPS = 28;
const PEAK = KEPT.y + BOAT.height * KEPT.scale; // the tip of the paper boat inside the long block

export function create({ env, renderer }) {
  const from = Array.from({ length: BLOCKS }, () => new Vector3());
  const to = Array.from({ length: BLOCKS }, () => new Vector3());
  const uniforms = {
    uTime: env.uniforms.uTime,
    uFrom: { value: from },
    uTo: { value: to },
    uLight: { value: new Float32Array(BLOCKS) }, // how visible each thread is
    uDrop: { value: new Float32Array(BLOCKS) }, // how far it has come down, 0..1
    uSag: { value: new Float32Array(BLOCKS) },
    uView: { value: new Vector3(1, 1, 1) }, // drawing buffer size, px per css px
    uRed: { value: new Color(PAINT.thread) },
    uClear: { value: 0.25 }, // how much of a thread, from the top, melts into the dark
  };

  // Two vertices per step; the shader pulls them apart to a constant width on screen.
  const strip = [], index = [];
  for (let id = 0; id < BLOCKS; id++) {
    const base = strip.length / 3;
    for (let i = 0; i <= STEPS; i++) for (const side of [-1, 1]) strip.push(i / STEPS, side, id);
    for (let i = 0; i < STEPS; i++) { const a = base + i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(strip), 3));
  geometry.setIndex(index);

  const object = new Mesh(geometry, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
    vertexShader: /* glsl */ `
      uniform vec3 uFrom[${BLOCKS}], uTo[${BLOCKS}], uView;
      uniform float uLight[${BLOCKS}], uDrop[${BLOCKS}], uSag[${BLOCKS}], uTime;
      varying vec3 vRibbon; // across, along, brightness
      vec4 at(float t, int id) {
        vec3 p = mix(uFrom[id], uTo[id], t);
        float belly = 4.0 * t * (1.0 - t);
        p.y -= uSag[id] * belly;
        p.x += sin(uTime * 0.55 + float(id) * 1.9 + t * 3.0) * belly * uSag[id] * 0.10;
        return projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
      void main() {
        int id = int(position.z + 0.5);
        float t = position.x * uDrop[id];
        vec4 a = at(t, id), b = at(t + 0.01, id);
        vec2 along = (b.xy / b.w - a.xy / a.w) * uView.xy;
        vec2 out2 = normalize(vec2(-along.y, along.x) + 1e-6);
        float px = clamp(26.0 / a.w, 0.85, 1.7) * uView.z; // half width with its soft edge
        a.xy += out2 * position.y * (px + 0.5) * 2.0 / uView.xy * a.w;
        gl_Position = a;
        vRibbon = vec3(position.y * (px + 0.5), t, uLight[id]);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vRibbon;
      uniform vec3 uRed, uView;
      uniform float uClear;
      void main() {
        float px = 0.55 * uView.z;
        float line = 1.0 - smoothstep(px - 0.6, px + 0.6, abs(vRibbon.x));
        float a = line * vRibbon.z * smoothstep(max(uClear - 0.55, 0.0), uClear, vRibbon.y);
        if (a < 0.003) discard;
        gl_FragColor = vec4(uRed * 1.7, a);
      }`,
  }));
  object.frustumCulled = false;
  object.renderOrder = 6;

  let anchors = null, built = null;
  const size = new Vector2();

  return {
    object,
    update(stage) {
      if (built !== stage.layout) { built = stage.layout; anchors = starName(built).anchors; }
      renderer.getDrawingBufferSize(size);
      uniforms.uView.value.set(size.x, size.y, renderer.getPixelRatio());

      const tall = built.name === 'tall';
      const hanging = (1 - smooth(1.4, 1.9, stage.p)) * mix(1, 0.75, stage.p);
      const hoist = smooth(1.9, 2.3, stage.p); // from the stars to straight overhead
      uniforms.uClear.value = mix(0.25, 0.9, smooth(0.45, 0.85, stage.p) * (1 - hoist)); // the quote is read up there
      let seen = 0;
      for (let i = 0; i < BLOCKS; i++) {
        const b = stage.blocks[i];
        // Tied to the top of the block; the last one to the boat's peak, until the resin has risen past it.
        const top = i < BLOCKS - 1 ? BLOCK / 2 : mix(PEAK, LINTEL[1] / 2, smooth(0.9, 1, b.show));
        to[i].copy(b.pos);
        to[i].y += top * b.scale;
        from[i].copy(anchors[i]);
        from[i].x = mix(from[i].x, b.pos.x + (tall ? 9 : -1.2), hoist); // on a phone it comes in past the picture, elsewhere left of 'All works'
        from[i].y = mix(from[i].y, b.pos.y + 13, hoist);
        from[i].z = mix(from[i].z, b.pos.z - 3, hoist);
        uniforms.uSag.value[i] = mix(mix(1.1, 0.4, (i % 3) / 2), 0.02, hoist);
        uniforms.uLight.value[i] = stage.play ? 0 : Math.max(hanging * 0.85, b.thread * hoist);
        uniforms.uDrop.value[i] = 1 - smooth(0.02 + i * 0.03, 0.3 + i * 0.03, stage.intro);
        seen += uniforms.uLight.value[i];
      }
      object.visible = seen > 0.004;
    },
  };
}
