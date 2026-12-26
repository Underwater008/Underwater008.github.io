// The two small pictures on the buttons: built from the same blocks, in the same light, photographed once.
import { Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3 } from 'three';
import { ball, bar, cone, cylinder, linear } from '../kit.js';
import { look, shared } from '../look.js';

const key = { value: new Vector3(-.46, .68, .56).normalize() };
const matte = (paint) => new ShaderMaterial({ uniforms: { ...shared, uKey: key, uColour: { value: linear(paint) } }, vertexShader: 'varying vec3 vN; void main() { vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${look} varying vec3 vN; uniform vec3 uColour; void main() { gl_FragColor = vec4(finish(lit(uColour, normalize(vN), 1., 1., vec3(0.))), 1.); }` });
/** The painted disc behind, with a soft shadow of what stands before it. */
const ground = (paint, [x, y, r]) => new Mesh(new PlaneGeometry(9, 9).translate(0, 0, -.55), new ShaderMaterial({ uniforms: { ...shared, uKey: key, uColour: { value: linear(paint) }, uDark: { value: new Vector3(x, y, r) } }, vertexShader: 'varying vec2 v; void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${look} varying vec2 v; uniform vec3 uColour, uDark; void main() { float s = 1. - .55 * exp(-pow(length(v - uDark.xy) / uDark.z, 3.)); gl_FragColor = vec4(finish(lit(uColour, normalize(vec3(0., .25, 1.)), s, mix(.7, 1.05, s), vec3(0.))), 1.); }` }));
const block = (shape, paint, [x, y, z], turn = [0, 0, 0]) => { const it = new Mesh(shape, matte(paint)); it.position.set(x, y, z); it.rotation.set(...turn); return it; };

const pictures = {
  talk: () => [ground('red', [.12, -.12, 1.25]), block(bar(2.1, 1.62, .56, .27), 'white', [0, .1, 0], [0, .12, 0]), block(bar(.52, .52, .4, .1), 'white', [-.62, -.62, -.02], [0, 0, .5]), block(cylinder(.17, .2, .05), 'black', [-.4, .16, .3], [Math.PI / 2, 0, 0]), block(cylinder(.17, .2, .05), 'black', [.4, .16, .3], [Math.PI / 2, 0, 0])],
  walk: () => [ground('blue', [.14, -.2, 1.3]), block(ball(.93), 'white', [0, .28, .1]), block(cone(1.12, 1.5, .5, .2), 'orange', [0, -1.28, 0]), block(ball(.11), 'black', [-.32, .3, .98]), block(ball(.11), 'black', [.32, .3, .98])],
};

export function drawIcons(renderer, canvases, size) {
  const camera = new PerspectiveCamera(20, 1, 1, 50), ratio = renderer.getPixelRatio(), side = Math.min(200, renderer.domElement.height / ratio); camera.position.set(0, 0, 10.2); camera.updateMatrixWorld();
  for (const [name, canvas] of Object.entries(canvases)) {
    const scene = new Scene(); scene.add(...pictures[name]()); renderer.setScissorTest(false); renderer.setViewport(0, 0, side, side); renderer.clear(); renderer.render(scene, camera);
    const from = Math.round(side * ratio), to = Math.round(size * Math.min(3, devicePixelRatio || 1) * 1.5); canvas.width = canvas.height = to; const pen = canvas.getContext('2d'); pen.imageSmoothingQuality = 'high'; pen.drawImage(renderer.domElement, 0, renderer.domElement.height - from, from, from, 0, 0, to, to);
    scene.traverse((it) => { it.geometry?.dispose(); it.material?.dispose(); });
  }
}
