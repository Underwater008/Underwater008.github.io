# A quick look at both layers through a lens, with simple air: python3 -I look.py <dir> out.png [yaw pitch vfov w h]
import sys, numpy as np
from PIL import Image
D = np.pi / 180
def load(f):
    b = open(f, 'rb'); W, H, *box = np.frombuffer(b.read(24), '<f4'); W, H = int(W), int(H); return np.frombuffer(b.read(), '<f4').reshape(H, W, 7), box
def sample(c, box, A, E):
    H, W = c.shape[:2]; a0, a1, e0, e1 = box
    U = np.clip((A - a0) / (a1 - a0) * W - .5, 0, W - 1.01); V = np.clip((e1 - E) / (e1 - e0) * H - .5, 0, H - 1.01); i, j = U.astype(int), V.astype(int); u, t = (U - i)[..., None], (V - j)[..., None]
    return (c[j, i] * (1 - u) + c[j, i + 1] * u) * (1 - t) + (c[j + 1, i] * (1 - u) + c[j + 1, i + 1] * u) * t
yaw, pitch, fov, w, h = list(map(float, sys.argv[3:8])) + [0, -3.2, 35.3, 1440, 900][len(sys.argv) - 3:]; w, h = int(w), int(h)
y, x = np.mgrid[0:h, 0:w]; ty = np.tan(fov / 2 * D); X = (2 * (x + .5) / w - 1) * ty * w / h; Y = (1 - 2 * (y + .5) / h) * ty; Z = np.ones_like(X)
cp, sp = np.cos(pitch * D), np.sin(pitch * D); Y, Z = Y * cp + Z * sp, Z * cp - Y * sp; A = np.arctan2(X, Z) / D + yaw; E = np.arctan2(Y, np.hypot(X, Z)) / D
b, box = load(sys.argv[1] + '/back.f32'); d, cov = b[..., 3], b[..., 6:7]
T = np.where(d > 0, np.exp(-(np.maximum(d, 1) / 6000)**1.75), 0)[..., None]
c = (b[..., :3] * T + np.array([0.64, 0.695, 0.74]) * (1 - T)) * cov + np.array([0.76, 0.81, 0.85]) * (1 - cov)
o = sample(c, box, A, E)
f, box = load(sys.argv[1] + '/front.f32'); p = np.concatenate([f[..., :3] * f[..., 6:7], f[..., 6:7]], -1); q = sample(p, box, A, E); q[E > box[3]] = 0; o = o * (1 - q[..., 3:]) + q[..., :3]
o = np.clip(o, 0, None); o = o * (1 + o * 0.12) / (1 + o * 0.28) * 1.05; s = np.where(o < .0031308, o * 12.92, 1.055 * np.clip(o, 1e-6, 1)**(1 / 2.4) - .055)
Image.fromarray((np.clip(s, 0, 1) * 255 + .5).astype('uint8')).save(sys.argv[2])
