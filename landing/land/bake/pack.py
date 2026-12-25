# Turns the two painted layers into small files for the page: python3 -I pack.py <dir> <page dir>
#   back.webp   the land in its air, alpha = where it ends against the sky
#   front.webp  the ledge and the person, twice as bright as it is (dark colours keep more steps that way)
#   back-far.webp, front-far.webp   lossless, half size: distance (red green, logarithmic), water or wind (blue)
import sys, os, numpy as np
from PIL import Image
src, out = sys.argv[1:3]
def load(f):
    b = open(f, 'rb'); W, H, *box = np.frombuffer(b.read(24), '<f4'); W, H = int(W), int(H); return np.frombuffer(b.read(), '<f4').reshape(H, W, 7).copy(), box
srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1)**(1 / 2.4) - .055)
byte = lambda c: (np.clip(c, 0, 1) * 255 + .5).astype('uint8')
def grow(img, ok, steps):  # let colours run out over the edge, so that no dark seam shows when it is filtered
    img = img.copy(); ok = ok.copy()
    for _ in range(steps):
        s = np.zeros_like(img); n = np.zeros(ok.shape, 'f4')
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            o = np.roll(ok, (dy, dx), (0, 1)); s += np.roll(img, (dy, dx), (0, 1)) * o[..., None]; n += o
        new = ~ok & (n > 0); img[new] = s[new] / n[new][:, None]; ok |= new
    return img, ok
def smooth(d, ok, steps, limit):  # takes the crumbs out of the distances, never across an edge
    for _ in range(steps):
        s = d.copy(); n = np.ones_like(d)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = np.roll(d, (dy, dx), (0, 1)); w = (np.abs(q - d) < limit) & np.roll(ok, (dy, dx), (0, 1)) & ok; s += np.where(w, q, 0); n += w
        d = s / n
    return d
def far(v, name, extra, steps, limit, near, span):
    H, W = v.shape[0] // 2 * 2, v.shape[1] // 2 * 2; q = v[:H, :W].reshape(H // 2, 2, W // 2, 2, 7).transpose(0, 2, 1, 3, 4).reshape(H // 2, W // 2, 4, 7)
    d = np.sort(np.where(q[..., 3] > 0, q[..., 3], 1e9), -1)[..., 1]; ok = d < 1e8  # one of the four, not their mean: edges stay edges
    l = smooth(np.log(np.where(ok, d, near) / near) / span, ok, steps, limit)
    if extra == 5:
        l = grow(l[..., None], ok, 120)[0][..., 0]; e = q[..., 5].max(-1); man = ok & (np.abs(d - np.hypot(2.75, 45)) < .02); e = np.where(man, .15 + .85 * e, 0)
    else: l = np.where(ok, np.clip(l, 0, .9995), 1); e = q[..., 4].mean(-1)
    code = np.round(np.clip(l, 0, 1) * 16383).astype('u4')
    Image.fromarray(np.dstack([code >> 7, code & 127, np.round(np.clip(e, 0, 1) * 31) * 8]).astype('uint8')).save(f'{out}/{name}', lossless=True, quality=100, method=6)

v, box = load(src + '/back.f32'); d, cov = v[..., 3], np.clip(v[..., 6:7], 0, 1)
T = np.exp(-(np.maximum(d, 1) / 6000)**1.75)[..., None]; el = np.linspace(box[3], box[2], v.shape[0])[:, None, None]
low = np.exp(-np.maximum(el + 1.0, 0) / 5)  # the air is whitest where the valley ends
air = np.array([0.60, 0.655, 0.70]) * (1 - low) + np.array([0.70, 0.75, 0.785]) * low
c = v[..., :3] * T + air * (1 - T)
c, _ = grow(c, cov[..., 0] > .6, 4)
f, fbox = load(src + '/front.f32'); a = np.clip(f[..., 6:7], 0, 1)
# what the ledge always hides needs no detail
H = v.shape[0]; ppd = H / (box[3] - box[2]); off = int(round((box[3] - fbox[3]) * ppd)); top = np.argmax(a[..., 0] > .5, 0) + off; row = np.arange(H)[:, None]; hide = np.clip((row - top[None] - 3.2 * ppd) / (0.6 * ppd), 0, 1)[..., None]
c = c * (1 - hide) + np.array([.05, .052, .055]) * hide
Image.fromarray(np.dstack([byte(srgb(c)), byte(np.where(hide > 0, 1, cov))])).save(out + '/back.webp', quality=int(sys.argv[3]) if len(sys.argv) > 3 else 82, method=6, exact=True, alpha_quality=100)
g, _ = grow(f[..., :3], a[..., 0] > .6, 5)
Image.fromarray(np.dstack([byte(srgb(g * 2)), byte(a)])).save(out + '/front.webp', quality=int(sys.argv[4]) if len(sys.argv) > 4 else 80, method=6, exact=True, alpha_quality=100)
far(v, 'back-far.webp', 4, 5, .016, 60, 5.6); far(f, 'front-far.webp', 5, 8, .05, 9, 2.2)
for n in ('back', 'front', 'back-far', 'front-far'): p = f'{out}/{n}.webp'; print(n, Image.open(p).size, os.path.getsize(p) // 1024, 'KB')
print('box', box, fbox)
