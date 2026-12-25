# A look at a grid from above: python3 -I hillshade.py grid.f32 out.png [x0 z0 size]
import sys, struct, numpy as np
from PIL import Image
def load(f):
    b = open(f, 'rb').read(); n, x0, z0, size = struct.unpack('<ifff', b[:16]); return n, x0, z0, size, np.frombuffer(b, '<f4', offset=16).reshape(n, n)
n, x0, z0, size, h = load(sys.argv[1]); dx = size / (n - 1)
if len(sys.argv) > 3:
    x, z, s = map(float, sys.argv[3:6]); i, j, k = int((x - x0) / dx), int((z - z0) / dx), int(s / dx); h = h[max(0, j):j + k, max(0, i):i + k]
gz, gx = np.gradient(h, dx); l = np.array([0.6, 0.62, 0.5]); nrm = np.sqrt(1 + gx**2 + gz**2)
s = np.clip((-gx * l[0] + l[1] - gz * l[2]) / nrm, 0, 1)
im = Image.fromarray((255 * np.clip(s, 0, 1)**0.8).astype('uint8')[::-1]); im.thumbnail((1100, 1100), Image.LANCZOS); im.save(sys.argv[2]); print(h.min(), h.max(), n, dx)
