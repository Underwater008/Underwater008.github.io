# The little planet

A ball of 12 units (the figure is 1 unit tall). The town lies around its pole (+y of `planet.group`), so that its skyline stands
up at every turn. On a long low stage across the pole stand the four letters: from the front they read O A i X, from behind
X i A O. In front of them lie masterworks, uncredited, fu and stellarune, behind them udream, junk and erose. The way goes
through the A. On the far side somebody small walks on a planet of their own.

## What is where

| file | what it does |
| --- | --- |
| `planet.js` | `createPlanet(renderer)`, puts the parts together |
| `views.js` | where the camera stands (`view`, `mapView`), how the planet is turned to bring a place to the front |
| `light.js` | the materials, the shadow picture and its soft reading |
| `motion.js` | growing, hopping, the parts that live by themselves (mill, dot, moon, curl, waves, island, petals) |
| `walk.js` | height of the floor, room to the next obstacle, ways |
| `load.js` | unpacks `planet.bin` and `light.webp` |
| `world.js` | **the plan**: every terrace, house, tree, stone and sign, as numbers on a map. Only the bake reads it |
| `shapes.js` | the shapes of `../kit.js` with as few triangles as the eye needs. Only the bake reads it |
| `signs.json` | the outlines of the titles in the page's typeface, made by `bake/letters.mjs`. Only the bake reads it |
| `bake/` | `scene.mjs` (plan to triangles), `light.cpp` (path tracer), `pack.mjs` (into `planet.bin`), `thin.mjs` (two lighter meshes over the same vertices: for the shadow picture and for the map), `repaint.mjs` (one paint, without baking), `bake.sh` (all of it), `quick.sh` (a rough one), `walk-map.mjs` (looks whether every place can be reached) |

The page needs `planet.js views.js light.js motion.js walk.js load.js planet.bin light.webp`, `../kit.js`, `../look.js` and
`../blocks/skin.js`.

## The map

Everything in `world.js` is placed on a flat map around the pole: x to the right, y towards the viewer, in units along the ground.
`face` is the direction a front looks: 0 towards the viewer, 90 to the right. Things stand upright at their own middle, and the
ground falls away from there by r x r / 24, so whatever is wide needs feet that go down that far.

## More than `../README.md` lists

- `window`: the direction of the window light for views of the planet, in the space of the camera. Set `shared.uKey` from it.
- `facing(id, out)`: the quaternion of the group that brings a place to the front. `null`: the first view, `'xiao'`: from behind.
- `letters(n)`: how many of the four letters stand, from the left (`true`: all). The page lets each one appear where its block lands.
- `places[id]`: also `right`, `front` (unit vectors), `base` (height of the terrace). `places.O.matrix` (A, i, X) maps the space of
  `letterParts()` of `../blocks/cast.js`, 3 units high, feet at y = 0, into planet space.
- `visit(from, place)`: a way like `route`, whose last steps lead towards the place, so that one arrives with it in front.
- `pick` looks at boxes around the pieces as they stand at this moment, letters included, and then at the ground that belongs to a place.
- `obstacles`: `[{ dir, radius, height, base }]`, rough cylinders for a camera. `room(dir)`: units to the next wall, tree or pond.
- `shade`: `{ uniforms, glsl }` with `float planetSeen(vec3 world)` and `planetSeen(vec3 world, vec3 normal)`.
- `figure/cast.js` finds the lines `float seen = planetSeen(vWorld, n)` and `ambient` in `light.js`: leave them as they are.

## Baking

    bake/quick.sh                            # ten seconds: a rough planet in bake/tmp/quick, to copy over the real one for a look
    nice bake/bake.sh 2048 256 .06           # the real one, about five minutes on four cores
    node bake/walk-map.mjs                   # the room at every place, whether the ways from home arrive, and a map of it all

`letters.mjs` is only needed when a title changes. It wants a folder with two npm packages unpacked, `@fontsource/gabarito` 5.0.7 in
`old/package` and `opentype.js` 1.3.4 in `x-opentype.js-1.3.4.tgz/package`.

The bake wants node, g++ with OpenMP, python3 with Pillow, and the packages of the project. After a change of `world.js`, of the paints in
`../kit.js` or of the letters in `../blocks` it has to run again, and `world.js` must rest while it runs: the last step reads it once
more. The numbers are the size of the map, rays per point, and how far the light may be off before a triangle is split; the last one
decides how many triangles there are (.055 made 6 % more). At most 254 things can move by themselves; 16 paints.

What is baked: how much of the bright room every point sees, and what comes back from the coloured things around it, up to three
times. It lies in the vertices of the blocks (split where the light bends) and in one octahedral map for the ground and everything
flat on it. A second small map says which thing darkens which part of the ground, so that the darkness grows with the thing.
The window light is not baked: it belongs to the one who looks. `prepare(camera)` draws one shadow picture for it, 2048 x 2048, and
the shaders read it with a width that grows with the distance to what casts the shadow. The four pixels that a graphics chip draws together
share their looks (`four` in `light.js`): a wide half shadow is read three to four times finer than one pixel could.

## What it costs

| | |
| --- | --- |
| download | `planet.bin` 1.1 MB, `light.webp` 0.08 MB, scripts 38 KB before packing |
| triangles | about 176,000 for all things, 6,500 for the ball; 67,000 in the shadow picture, 15,000 on the map (`thin.mjs`) |
| draw calls | the town is cut into 26 quarters, only those a camera or the light can see are drawn, the nearest first: about 15 to 20 for a picture and as many for its shadow picture |
| shadow picture | 2048 x 2048, drawn again for the page and for the small window; none for the map |
| looks into the shadow picture | at most 12 + 18 for each pixel, 20 + 30 on screens with large pixels; none where a surface turns away from the window |
| start | unpacking takes about a quarter of a second on a slow machine |

If it has to be cheaper: the last number of `uShadeScale` in `light.js` (30 and 18), then `size` there (1024), then a bake with .08.

## What is weak

- Where light only grazes a wall, a half shadow keeps a faint grain on screens with a pixel ratio of 1; at 2 the eye does not find it.
- Seen exactly from the side the word O A i X is four thin blocks. The gate and the mill keep their shape, the O does not.
- The far side is quiet on purpose: a few stones, pines and the small planet. Whoever walks there finds little.
- `keep` can leave somebody a little too close to a wall in a pocket closed on all sides (50 of 3,000 random points).
- Drawn and timed in software only; not seen on a real graphics chip, in Safari or on a phone.
