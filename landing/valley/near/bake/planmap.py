import numpy as np, sys
from PIL import Image, ImageDraw
nx, nz = 561, 841
a = np.fromfile('work/near-part/plan.f32', '<f4').reshape(nz, nx, 5)
h, r, l, c = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
hh = np.where(l > -1, l, h); gz, gx = np.gradient(hh, 1.0); s = np.clip((-gx * .6 + .62 - gz * .5) / np.sqrt(1 + gx**2 + gz**2), 0, 1)**.8
im = np.dstack([s * 210 + 30] * 3); water = (h < 1.2) & (r > 0); im[water] = [120, 160, 210]
q = np.floor(hh / 10); e = (q != np.roll(q, 1, 0)) | (q != np.roll(q, 1, 1)); im[e & (hh > 2)] *= .6
q = np.floor(c / 20); e = (q != np.roll(q, 1, 0)) | (q != np.roll(q, 1, 1)); im[e & (c < 200) & (c > -20)] = [220, 60, 30]
im = Image.fromarray(np.clip(im, 0, 255).astype('uint8')[::-1]).resize((nx * 2, nz * 2), Image.LANCZOS); d = ImageDraw.Draw(im)
P = lambda x, z: ((x + 300) * 2, (nz - 1 - (z + 100)) * 2)
for z in range(-100, 741, 50): p = P(-300, z); d.line((0, p[1], 10, p[1]), fill=(0, 0, 0)); d.text((12, p[1] - 5), str(z), fill=(0, 0, 0))
for x in range(-300, 261, 50): p = P(x, 0); d.line((p[0], 0, p[0], 10), fill=(0, 0, 0)); d.text((p[0] + 2, 12), str(x), fill=(0, 0, 0))
for x, z in ((0, 0), (-2.75, 45)): p = P(x, z); d.ellipse((p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4), fill=(230, 60, 20))
im.save('work/near-part/plan.png')
for z in range(-60, 701, 20):
    print(z, 'massif', ' '.join(f'{h[z + 100, x + 300]:5.0f}' for x in range(-140, 121, 20)), '| allowed', ' '.join(f'{min(c[z + 100, x + 300], 999):5.0f}' for x in range(-140, 121, 20)))
