// Where the camera stands. The planet itself is turned by the page: around its pole (the y axis) and a little up and down.
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';

const R = 12, rad = Math.PI / 180, probe = new PerspectiveCamera(), v = new Vector3();

/** A camera `up` degrees above the planet's equator that shows it with `radius` pixels, its middle at (x, y) of a window of w × h pixels. */
function place(out, w, h, { fov, up, radius, x, y }) {
  const f = h / 2 / Math.tan(fov * rad / 2), D = R / Math.sin(Math.atan(radius / f)), wx = x / w * 2 - 1, wy = 1 - y / h * 2;
  out.fov = fov; out.position ??= new Vector3(); out.target ??= new Vector3(); out.position.set(0, Math.sin(up * rad), Math.cos(up * rad)).multiplyScalar(D);
  probe.fov = fov; probe.aspect = w / h; probe.near = .1; probe.far = 500; probe.position.copy(out.position); probe.updateProjectionMatrix();
  let turn = 0, tilt = -up * rad; // look at the middle, then away from it until it stands where it should
  const at = (a, b) => { out.target.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)).multiplyScalar(D).add(out.position); probe.lookAt(out.target); probe.updateMatrixWorld(); return v.set(0, 0, 0).project(probe); };
  for (let k = 0; k < 12; k++) { const p = at(turn, tilt), ex = wx - p.x, ey = wy - p.y, a = at(turn + .001, tilt).x, a0 = at(turn, tilt).x, b = at(turn, tilt + .001).y, b0 = v.y; const c = at(turn, tilt); turn += Math.max(-.2, Math.min(.2, ex / ((a - a0) / .001))); tilt += Math.max(-.2, Math.min(.2, ey / ((b - c.y) / .001))); }
  at(turn, tilt); return out;
}
export const tune = { up: 23, radius: .72, x: .59, y: 1.14, fov: 29 };
/** Stop 3: words on the left (above, on upright windows), the planet cut by the lower edge. */
export function view(w, h, out = {}) {
  if (w > 1.05 * h) return place(out, w, h, { fov: tune.fov, up: tune.up, radius: Math.min(h * tune.radius, w * .5), x: w * tune.x, y: h * tune.y });
  const wish = Math.max(w * .52, h * .46), radius = Math.min(wish, w * .83); // on a phone the whole word has to fit
  return place(out, w, h, { fov: 27, up: 17, radius, x: w * .52, y: h * 1.04 - (wish - radius) * 1.284 });
}
/** The whole planet, for the small window of a walk. */
export function mapView(w, h, out = {}) { const r = Math.min(w, h) * .44; return place(out, w, h, { fov: 24, up: 48, radius: r, x: w / 2, y: h / 2 + r * .08 }); }

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), half = new Quaternion();
/** Turns the planet: yaw around its pole, pitch up and down, in radians. */
export const turned = (yaw, pitch, out) => out.setFromAxisAngle(X, pitch).multiply(half.setFromAxisAngle(Y, yaw));
/** The turn that brings a place { dir, front } to the front spot, and its front towards the viewer as far as that goes. */
export function front(place, out) {
  if (!place) return turned(0, 0, out); if (place === 'xiao') return turned(Math.PI, 0, out);
  if (place.letter) return turned(-place.dir.x * .6, 0, out); // the word is read from the front
  const { dir, front: f } = place, far = Math.acos(Math.min(1, Math.max(-1, dir.y))), s = Math.sin(far) || 1, u = dir.x / s, w = dir.z / s;
  const aside = f ? Math.atan2(f.x * w - f.z * u, f.x * u * Math.cos(far) - f.y * Math.sin(far) + f.z * w * Math.cos(far)) / rad : 0;
  return turned(-Math.atan2(dir.x, dir.z) + Math.min(4, Math.max(-19, -aside * .9)) * rad, Math.min(34, Math.max(-24, (FRONT - far / rad) * .8)) * rad, out);
}
const FRONT = 37; // degrees from the pole at which something stands in front
