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
  const memory = navigator.deviceMemory || 4;
  const tier = mobile ? (cores >= 6 && memory >= 4 ? 1 : 0) : cores >= 4 ? 2 : 1;
  return {
    tier, // 2 desktop, 1 good phone, 0 modest
    dpr: [1, 1.5, 2][tier],
    msaa: [0, 4, 4][tier],
    shadows: tier > 0,
  };
}

const ORDER = works.map((w) => `blocks/${w.id}`);
const carry = (object, block) => {
  object.visible = block.visible;
  object.position.copy(block.pos);
  object.quaternion.copy(block.quat);
  object.scale.setScalar(block.scale);
};

export function createWorld({ canvas, modules, quality = pickQuality(), createPost = createFilm }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  renderer.setClearColor('#050b12', 1);
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.info.autoReset = false; // count the whole frame, not just its last pass

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 900);
  const env = createEnv(scene);
  const look = createLook();
  const loader = new TextureLoader();

  const load = {
    /** Colour texture from /public. Returns at once and fills in when loaded. */
    texture(url, { srgb = true, repeat = false } = {}) {
      const t = loader.load(url);
      if (srgb) t.colorSpace = SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
      t.minFilter = LinearFilter;
      t.generateMipmaps = false;
      t.anisotropy = 4;
      return t;
    },
  };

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
      const dpr = Math.min(window.devicePixelRatio || 1, quality.dpr) * scale;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      post.resize(Math.round(width * dpr), Math.round(height * dpr), dpr);
      for (const part of Object.values(parts)) part.resize?.(width, height);
    },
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
