# Packs what shape.cpp grew into small files for the page: python3 -I pack.py <dir of the big files> <page folder>
#   heights.bin   heights in centimetres, each sample as the difference to what its three neighbours foretell, unzipped by the browser
#   way.json      the way, the places
import sys, gzip, json, numpy as np
src, out = sys.argv[1:3]; NX, NZ = 921, 1521
def packed(a):  # a: int32 [NZ, NX]
    p = np.zeros_like(a); p[1:, 1:] = a[1:, :-1] + a[:-1, 1:] - a[:-1, :-1]; p[0, 1:] = a[0, :-1]; p[1:, 0] = a[:-1, 0]
    r = a - p; z = np.where(r >= 0, r * 2, -r * 2 - 1).astype('u4'); return np.concatenate([(z & 255).astype('u1').ravel(), (z >> 8).astype('u1').ravel()]).tobytes()
h = np.fromfile(src + '/base.f32', '<f4').reshape(NZ, NX); q = np.round((h + 4) * 100).astype('i4')
b = gzip.compress(packed(q), 9, mtime=0); open(out + '/heights.bin', 'wb').write(b); print('heights', len(b) // 1024, 'KB, from', q.min() / 100 - 4, 'to', q.max() / 100 - 4)
def planes(a):  # bytes [H, W, C], each channel as the difference to what its neighbours foretell
    a = a.astype('i4'); p = np.zeros_like(a); p[1:, 1:] = (a[1:, :-1] + a[:-1, 1:]) // 2; p[0, 1:] = a[0, :-1]; p[1:, 0] = a[:-1, 0]; return ((a - p) & 255).astype('u1').transpose(2, 0, 1).tobytes()
for name, file in (('masks', 'masks.u8'), ('light', 'light.u8')):
    try: a = np.fromfile(src + '/' + file, 'u1').reshape(761, 461, 4)
    except FileNotFoundError: continue
    b = gzip.compress(planes(a), 9, mtime=0); open(f'{out}/{name}.bin', 'wb').write(b); print(name, len(b) // 1024, 'KB')
way = np.loadtxt(src + '/way.txt'); on = np.loadtxt(src + '/on.txt'); sites = {}
trail = [[round(float(x), 1), round(float(z), 1)] for x, z in way[:, :2]] + [[round(float(x), 1), round(float(z), 1)] for x, z in on[:, :2]]
for l in open(src + '/sites.txt'):
    n, x, z, y = l.split(); x, z = float(x), float(z); i = int(np.argmin(np.hypot(way[:, 0] - x, way[:, 1] - z))); a, c = way[max(0, i - 5)], way[max(0, i - 1)]; dx, dz = c[0] - a[0], c[1] - a[1]
    sites[n] = dict(x=x, z=z, turn=round(float(np.degrees(np.arctan2(-dx, -dz))), 1))
sites['xiao'] = dict(x=118, z=-1330, turn=round(float(np.degrees(np.arctan2(-(118 - on[-4, 0]), -(-1330 - on[-4, 1])))), 1))
json.dump(dict(trail=trail, near=len(way), sites=sites), open(out + '/way.json', 'w'), separators=(',', ':')); print(sites)
