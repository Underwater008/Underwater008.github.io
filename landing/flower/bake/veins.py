"""Bakes veins.webp: what one petal looks like when it is laid flat and X-rayed.

Two kinds of petal, two pictures each, as four grey tiles in one file:
    fan: veins        parallel: veins
    fan: crease slope parallel: crease slope
Across a tile runs s (one margin to the other), upwards v (claw to tip); the page wraps this around its
curved petals. Run: python3 veins.py
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SIZE, OVER = 1024, 4
BIG = SIZE * OVER


def girth(v, claw=0.16):
    """How wide the petal is at height v, as the page draws it, near enough."""
    return claw + (1 - claw) * np.sin(np.clip(v / 0.62, 0, 1) * np.pi / 2)


class Leaf:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.img = Image.new('L', (BIG, BIG), 0)
        self.fine = Image.new('L', (BIG, BIG), 0)
        self.paths = []

    def stroke(self, img, pts, w0, w1, tone0, tone1):
        d = ImageDraw.Draw(img)
        n = len(pts)
        for i in range(n - 1):
            t = i / max(1, n - 1)
            w = w0 + (w1 - w0) * t
            tone = int(tone0 + (tone1 - tone0) * t)
            (s0, v0), (s1, v1) = pts[i], pts[i + 1]
            # a line of constant real width is wider in s where the petal is narrow
            wide = 1.25 * w / girth((v0 + v1) / 2) ** 0.55
            a = ((s0 * .5 + .5) * BIG, (1 - v0) * BIG)
            b = ((s1 * .5 + .5) * BIG, (1 - v1) * BIG)
            d.line([a, b], fill=tone, width=max(1, round(wide)))
            r = wide / 2
            d.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], fill=tone)

    def grow(self, left, right, s, v, weight, spacing, calm):
        """One vein: it drifts to the middle of its territory, and forks when that gets too wide."""
        rng = self.rng
        goal = (left + right) / 2 + rng.normal(0, 0.10) * (right - left)
        pts, start, s0 = [(s, v)], v, s
        phase, sway = rng.uniform(0, 6.28), rng.uniform(.03, .09) * (right - left)
        drift = rng.uniform(.16, .30)
        limit = spacing * rng.uniform(.75, 1.5)
        step = 0.008
        while v < 1.0:
            v += step
            t = min(1, (v - start) / drift)
            ease = t * t * (3 - 2 * t)
            s = s0 + (goal - s0) * ease + sway * np.sin(v * 21 + phase) * min(1, (v - start) * 8)
            pts.append((s, v))
            if (right - left) * girth(v) > limit and v - start > calm * rng.uniform(.6, 1.3) and v < .95:
                mid = left + (right - left) * rng.uniform(.4, .6)
                share = np.sqrt((mid - left) / (right - left))
                self.vein(pts, weight, weight * .86)
                self.grow(left, mid, s, v, weight * max(.62, share) * .98, spacing, calm)
                self.grow(mid, right, s, v, weight * max(.62, np.sqrt(1 - share ** 2)) * .98, spacing, calm)
                return
        self.vein(pts, weight, weight * .35)

    def vein(self, pts, w0, w1):
        self.paths.append(np.array(pts))
        tone = lambda w, v: (95 + 160 * min(1, w / 13)) * strength * (1 - .45 * max(0, v - .5) * 2)
        strength = self.rng.uniform(.42, 1.0)
        self.stroke(self.img, pts, w0, w1, tone(w0, pts[0][1]), tone(w1, pts[-1][1]))

    def net(self, count, reach):
        """The finest veins: slanting bridges between neighbours, more of them towards the margin."""
        rng = self.rng
        rows = np.linspace(0, 1, 400)
        table = [[] for _ in rows]
        for p in self.paths:
            for s, v in p:
                table[min(399, int(v * 399))].append(s)
        table = [np.sort(np.array(t)) for t in table]
        for _ in range(count):
            v = rng.beta(2.6, 1.25)
            row = table[int(v * 399)]
            if len(row) < 2:
                continue
            i = rng.integers(0, len(row) - 1)
            a, b = row[i], row[i + 1]
            if not .004 < b - a < reach:
                continue
            slant = rng.uniform(.25, .9) * (b - a) * .55 * rng.choice([1, 1, 1, -1])
            other = table[int(np.clip(v + slant, 0, 1) * 399)]
            if len(other) == 0:
                continue
            b = other[np.argmin(abs(other - b))]
            bow = rng.normal(0, .22) * abs(b - a)
            ts = np.linspace(0, 1, 9)
            pts = [(a + (b - a) * t, v + slant * t + bow * np.sin(np.pi * t) * .6) for t in ts]
            self.stroke(self.fine, pts, 3.4, 2.6, 118, 90)

    def hairs(self, count):
        rng = self.rng
        for _ in range(count):
            s, v = rng.uniform(-1, 1), rng.uniform(.02, .75)
            long, lean, bend = rng.uniform(.10, .5), rng.normal(0, .035), rng.normal(0, .02)
            pts = [(s + lean * t + bend * np.sin(t * 5), v + long * t) for t in np.linspace(0, 1, 14)]
            tone = rng.uniform(30, 85)
            self.stroke(self.fine, pts, 3.0, 2.0, tone, tone * .3)

    def veins(self, halo):
        down = lambda im: np.asarray(im.resize((SIZE, SIZE), Image.BOX), float) / 255
        main, fine = down(self.img), down(self.fine)
        soft = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r)), float) / 255
        return main * .74 + fine * .40 + soft(main, 5) * halo + soft(main, 16) * halo * .8


def smooth_noise(rng, nx, ny):
    """Even noise with nx by ny bumps over the tile."""
    g = rng.normal(size=(ny + 3, nx + 3)).astype('f4')
    im = Image.fromarray(g).resize((int(SIZE * (nx + 3) / nx), int(SIZE * (ny + 3) / ny)), Image.BICUBIC)
    a = np.asarray(im)
    y, x = (a.shape[0] - SIZE) // 2, (a.shape[1] - SIZE) // 2
    return a[y:y + SIZE, x:x + SIZE]


def creases(seed, octaves, cross):
    """The slope of the tissue across the petal: long folds that run with the veins, and a little crepe."""
    rng = np.random.default_rng(seed)
    h = np.zeros((SIZE, SIZE))
    for nx, ny, amount in octaves:
        h += smooth_noise(rng, nx, ny) * amount / nx
    v = np.linspace(1, 0, SIZE)[:, None]
    s = np.linspace(-1, 1, SIZE)[None, :]
    crepe = smooth_noise(rng, 70, 46) * cross / 70 * np.clip(v * 1.6 - .3, 0, 1)
    h = h * (.35 + .65 * v) + crepe
    slope = np.gradient(h, axis=1) * SIZE
    slope *= np.clip((1 - abs(s)) * 9, 0, 1)
    return np.tanh(slope / np.percentile(abs(slope), 88) * .7)


fan = Leaf(5)
edges = np.linspace(-1, 1, 8)
for i in range(7):
    a, b = edges[i], edges[i + 1]
    fan.grow(a, b, (a + b) / 2 * .8, -.02, 15 - abs(i - 3) * 1.6, .058, .085)
fan.net(6500, .10)
fan.hairs(900)

par = Leaf(11)
edges = np.linspace(-1, 1, 18)
for i in range(17):
    a, b = edges[i], edges[i + 1]
    par.grow(a, b, (a + b) / 2 * .92, -.02, 13.5 if i == 8 else 9.5 - abs(i - 8) * .35, .078, .24)
par.net(2600, .12)
par.hairs(1500)

tiles = np.zeros((SIZE * 2, SIZE * 2))
tiles[:SIZE, :SIZE] = fan.veins(.34)
tiles[:SIZE, SIZE:] = par.veins(.30)
tiles[SIZE:, :SIZE] = .5 + .5 * creases(3, [(7, 2, 1.0), (15, 3, 1.0), (34, 5, .9), (80, 9, .55)], .9)
tiles[SIZE:, SIZE:] = .5 + .5 * creases(8, [(6, 1, 1.0), (13, 2, 1.0), (30, 3, .7), (72, 4, .35)], .25)
rng = np.random.default_rng(1)
out = np.clip(tiles * 255 + rng.uniform(-.5, .5, tiles.shape), 0, 255).round().astype('u1')
here = __file__.rsplit('/', 1)[0]
Image.fromarray(out).save(f'{here}/../veins.webp', quality=82, method=6)
