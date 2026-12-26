# A look from above: hill.py base.f32 out.png [x0 z0 sizeX sizeZ scale]   (z in the bake's sense: up in the picture is away)
import sys, numpy as np
from PIL import Image, ImageDraw
NX, NZ = 921, 1521; h = np.fromfile(sys.argv[1], '<f4').reshape(NZ, NX); x0, z0, sx, sz, k = (list(map(float, sys.argv[3:8])) + [-260, -60, 460, 760, 2][len(sys.argv) - 3:])
i, j = int((x0 + 260) * 2), int((z0 + 60) * 2); a = h[j:j + int(sz * 2) + 1, i:i + int(sx * 2) + 1]
gz, gx = np.gradient(a, .5); n = np.sqrt(1 + gx**2 + gz**2); s = np.clip((-gx * -.55 + .62 - gz * .55) / n, 0, 1)**.8; up = 1 / n
im = np.dstack([s * 215 + 25] * 3); w = np.clip((up - .72) / .12, 0, 1)[..., None]; im = im * (1 - w) + im * np.array([.86, 1.04, .66]) * w; im[a < .35] = [130, 165, 205]
q = np.floor(a / 5); e = (q != np.roll(q, 1, 0)) | (q != np.roll(q, 1, 1)); im[e & (a > 1)] *= .72
im = Image.fromarray(np.clip(im, 0, 255).astype('uint8')[::-1]).resize((int(sx * k), int(sz * k)), Image.LANCZOS); d = ImageDraw.Draw(im); P = lambda x, z: ((x - x0) * k, (z0 + sz - z) * k)
W = np.loadtxt(sys.argv[1].replace('base.f32', 'way.txt')); d.line([P(p[0], -p[1]) for p in W], fill=(230, 80, 20))
for z in range(-50, 701, 50): p = P(x0, z); d.text((2, p[1] - 5), str(z), fill=(200, 0, 0))
for x in range(-250, 201, 50): p = P(x, z0); d.text((p[0], 2), str(x), fill=(200, 0, 0))
im.save(sys.argv[2])
