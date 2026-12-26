// Canvas, scene, loop and clock, the same for the page and for every maker's test page.
import { LinearSRGBColorSpace, NoToneMapping, Scene, WebGLRenderer } from 'three';
import { runScans, shared } from './look.js';

const STEP = 1 / 60;

/**
 * update(dt) moves everything by a small fixed step, draw({ renderer, scene, width, height }) makes one picture.
 * With ?debug nothing runs by itself: await debug.step(seconds) lets that much time pass and draws.
 */
export function createStage(canvas, { update, draw, resize = () => {}, density = 1.5 }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NoToneMapping; renderer.outputColorSpace = LinearSRGBColorSpace; // finish() in look.js does both
  const scene = new Scene(), stage = { renderer, scene, width: 1, height: 1, detail: 1, running: true, fit, step };
  const debug = new URLSearchParams(location.search).has('debug');
  let last = 0, left = 0;

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    Object.assign(stage, { width: w, height: h });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, density) * stage.detail); renderer.setSize(w, h, false);
    resize(w, h);
  }
  function pass(dt) { shared.uTime.value += dt; runScans(dt); update(dt); }
  function step(seconds = STEP) {
    for (let n = Math.max(1, Math.round(seconds / STEP)); n > 0; n--) pass(STEP);
    draw(stage);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !stage.running) { last = 0; return; }
    left = Math.min(left + (last ? (now - last) / 1000 : STEP), .1); last = now; // slow frames make time slow, never jump
    while (left >= STEP / 2) { const dt = Math.min(left, STEP); pass(dt); left -= dt; }
    draw(stage);
  }
  new ResizeObserver(() => { fit(); if (debug || last) draw(stage); }).observe(canvas); // a new size empties the canvas: without a picture at once the window would flicker while it is pulled
  stage.start = () => { fit(); if (debug) { window.debug = Object.assign(window.debug ?? {}, { step: async (s) => step(s), stage }); step(); } else requestAnimationFrame(frame); };
  return stage;
}
