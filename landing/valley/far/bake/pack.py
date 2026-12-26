# From the bake to small files for the page: python3 -I pack.py <bake dir> <far dir> [quality]
#   land.webp   colours of the mountains, lit; square root of a tenth more than they are, so that dark rock keeps its steps
#   land.bin    the net: x, z, height of every point, ordered along a curve, differences in bytes, deflated
import sys, os, zlib, numpy as np
from PIL import Image
src, out = sys.argv[1:3]; Q = int(sys.argv[3]) if len(sys.argv) > 3 else 82
AW, AH = 4096, 2048
def down(a): return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
def up(a, w, h):
    a = np.repeat(np.repeat(a, 2, 0), 2, 1)[:h, :w]; b = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge'); return (b[:-2, 1:-1] + b[2:, 1:-1] + b[1:-1, :-2] + b[1:-1, 2:] + 4 * b[1:-1, 1:-1]) / 8
def pull(c, w):  # fills what has no weight from coarser and coarser pictures
    levels = [(c * w, w)]
    while min(levels[-1][0].shape[:2]) > 4: levels.append((down(levels[-1][0]), down(levels[-1][1])))
    f = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)
    for p, q in levels[-2::-1]: f = up(f, p.shape[1], p.shape[0]); k = np.minimum(q * 4, 1); f = f * (1 - k) + p / np.maximum(q, 1e-6) * k
    return f
def grow(m, n):
    for _ in range(n): b = np.pad(m, 1); m = np.maximum.reduce([b[1:-1, 1:-1], b[:-2, 1:-1], b[2:, 1:-1], b[1:-1, :-2], b[1:-1, 2:]])
    return m
a = np.fromfile(src + '/atlas.f32', '<f4').reshape(AH, AW, 4); c, s = a[..., :3], a[..., 3]
land = (s > 0).astype('f4'); seen = grow((s > .75).astype('f4'), 5)
for _ in range(3): b = np.pad(seen, 1, 'edge'); seen = (b[1:-1, 1:-1] * 2 + b[:-2, 1:-1] + b[2:, 1:-1] + b[1:-1, :-2] + b[1:-1, 2:]) / 6
full = pull(c, land[..., None])
soft = full
for _ in range(3): soft = down(soft)
for _ in range(3): soft = up(soft, soft.shape[1] * 2, soft.shape[0] * 2)
c = soft + (full - soft) * (seen * land)[..., None]
print('brightest', c.max(), 'seen', (seen * land > .5).mean(), 'land', land.mean())
im = Image.fromarray((np.sqrt(np.clip(c * 1.1, 0, 1)) * 255 + .5).astype('uint8'))
im.save(out + '/land.webp', quality=Q, method=6); print('land.webp', os.path.getsize(out + '/land.webp') // 1024, 'KB')
im.resize((2048, 1024), Image.LANCZOS).save(src + '/atlas.png')
# the net
P = np.fromfile(src + '/net.i32', '<i4').reshape(-1, 3)
def curve(x, y, bits=16):  # Hilbert
    d = np.zeros(len(x), 'i8'); x = x.astype('i8').copy(); y = y.astype('i8').copy(); t = 1 << (bits - 1)
    while t: rx = ((x & t) > 0).astype('i8'); ry = ((y & t) > 0).astype('i8'); d += t * t * ((3 * rx) ^ ry); f = (ry == 0) & (rx == 1); x[f] = t * 2 - 1 - (x[f] & (t * 2 - 1)); y[f] = t * 2 - 1 - (y[f] & (t * 2 - 1)); f = ry == 0; x[f], y[f] = y[f].copy(), x[f].copy(); t >>= 1
    return d
P = P[np.argsort(curve(P[:, 0], P[:, 1]))]; D = np.diff(P, axis=0, prepend=0); Z = np.where(D < 0, -2 * D - 1, 2 * D).astype('u4')
raw = np.array([len(P)], '<u4').tobytes() + b''.join(((Z[:, k] >> s) & 255).astype('u1').tobytes() for k in range(3) for s in (0, 8, 16))
z = zlib.compressobj(9, zlib.DEFLATED, -15); data = z.compress(raw) + z.flush(); open(out + '/land.bin', 'wb').write(data); print('land.bin', len(P), 'points', len(data) // 1024, 'KB')
