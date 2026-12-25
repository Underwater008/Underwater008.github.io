// Renderer, scene and frame loop glue. Modules are plain functions:
//
//   export function create(ctx) → { object, update(stage), resize?(w, h) }
//
// The seven blocks in blocks/<id>.js are the same, centred on their own middle, plus
//   { size: [w, h, d], update(stage, focus) }   focus 0..1: how much it is being shown off
//
// ctx   = { env, look, renderer, scene, camera, quality, load }
// stage = everything in story.js#createStage, filled in for this frame

import { LinearFilter, PCFShadowMap, PerspectiveCamera, Raycaster, RepeatWrapping, Scene, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer, WebGLRenderTarget } from 'three';
import { works } from '../content.js';
import { aim } from '../story.js';
import { createEnv } from './env.js';
import { createLook } from './look.js';
import { create as createFilm } from './post.js';

/** Pick a quality level once, up front. The loop in main.js can lower `scale` later. */
export function pickQuality() {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory; // Safari does not say, and names fewer cores than an iPhone has
  const good = memory === undefined || (cores >= 6 && memory >= 4);
  const tier = mobile ? (good ? 1 : 0) : cores >= 4 ? 2 : 1;
  return {
    tier, // 2 desktop, 1 good phone, 0 modest
    dpr: [1, 1.5, 2][tier],
    msaa: [0, 4, 4][tier],
    shadows: tier > 0,
  };
}

/** Does the name of the graphics chip promise plenty? Safari calls every chip "Apple GPU". */
function isStrong(gl) {
  let name = gl.getParameter(gl.RENDERER);
  if (/webkit/i.test(name)) { // Chrome keeps the real name elsewhere
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    name = more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : '';
  }
  return /Apple|NVIDIA|GeForce|Radeon (RX|Pro)|\bArc\b/i.test(name);
}

const ORDER = works.map((w) => `blocks/${w.id}`);
const carry = (object, block) => {
  object.visible = block.visible;
  object.position.copy(block.pos);
  object.quaternion.copy(block.quat);
  object.scale.setScalar(block.scale);
};

export function createWorld({ canvas, modules, quality = pickQuality(), createPost = createFilm }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  // The film is developed from more light than a screen can show. Without that, the picture book opens.
  if (!['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => renderer.extensions.has(name))) throw new Error('no half-float pictures');
  const strong = quality.tier === 2 && isStrong(renderer.getContext());
  renderer.setClearColor('#050b12', 1);
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.info.autoReset = false; // count the whole frame, not just its last pass

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 900);
  const env = createEnv(scene);
  const look = createLook();
  const loader = new TextureLoader();
  const loading = [];
  const loaded = new Map();

  const load = {
    /** Colour texture from /public. Returns at once and fills in when loaded. The same picture twice is one texture. */
    texture(url, { srgb = true, repeat = false } = {}) {
      const key = [url, srgb, repeat].join();
      if (loaded.has(key)) return loaded.get(key);
      let t;
      loading.push(new Promise((done) => { t = loader.load(url, done, undefined, done); }));
      if (srgb) t.colorSpace = SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
      t.minFilter = LinearFilter;
      t.generateMipmaps = false;
      t.anisotropy = 4;
      loaded.set(key, t);
      return t;
    },
  };

  /**
   * Pixels to draw per CSS pixel: as many as the screen has, but not more than the chip can paint.
   * A strong one paints more than an ordinary screen has, because paper-white edges against the
   * night still show steps with four samples to a pixel.
   */
  function density(area) {
    const screen = window.devicePixelRatio || 1;
    const wanted = strong ? Math.max(screen, Math.min(1.5, screen * 1.5)) : screen;
    const most = Math.max(Math.sqrt((strong ? 5.5e6 : 3.2e6) / area), Math.min(1, Math.sqrt(5.5e6 / area)));
    return Math.min(wanted, quality.dpr, most);
  }

  const ctx = { env, look, renderer, scene, camera, quality, load };
  const parts = {};
  for (const [name, create] of Object.entries(modules)) {
    try {
      const part = create(ctx);
      parts[name] = part;
      if (part.object) scene.add(part.object);
    } catch (e) {
      console.error(`${name} could not be built`, e); // the beach goes on without it
    }
  }
  const post = createPost(ctx);
  const running = Object.entries(parts).map(([name, part]) => ({ name, part, block: ORDER.indexOf(name) }));

  return {
    ...ctx,
    parts,
    post,
    carry: true, // blocks go where the stage says; the workbench can switch this off
    resize(width, height, scale = 1) {
      const dpr = density(width * height) * scale;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      post.resize(canvas.width, canvas.height, dpr); // whole pixels, as the renderer rounded them
      for (const part of Object.values(parts)) part.resize?.(width, height);
    },
    /** Resolves once every picture asked for so far has arrived, or has failed to. */
    pictures: () => Promise.all(loading),
    /** Build every shader before the first picture, so that scrolling never has to wait for one. */
    async compile() {
      // A shader is built for the buffer it draws to: here the film's linear one, not the screen.
      const film = new WebGLRenderTarget(1, 1);
      renderer.setRenderTarget(film);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      await ready;
      film.dispose();
    },
    render(stage, sway) {
      renderer.info.reset();
      env.update(stage.t, stage.dawn);
      aim(camera, stage.cam, sway);
      camera.updateMatrixWorld();
      for (const one of running) {
        const { name, part, block } = one;
        if (block >= 0 && this.carry) carry(part.object, stage.blocks[block]);
        try {
          part.update?.(stage, block < 0 ? 0 : stage.focus ?? (stage.active === block ? stage.presence : 0));
        } catch (e) {
          console.error(`${name} stopped`, e); // and the beach goes on without it, too
          running.splice(running.indexOf(one), 1);
          part.object?.removeFromParent();
          break; // the others catch up in the next frame
        }
      }
      post.render(scene, camera, stage);
    },
    /** The line of sight through a point in the picture, -1..1 both ways. */
    sight(x, y) {
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(x, y), camera);
      return ray;
    },
    dispose() {
      renderer.dispose();
    },
  };
}
