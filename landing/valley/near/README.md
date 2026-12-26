# Near: the way down

The spur of old lava from the painted ledge to the shore of the lake, 700 m of trail with the seven places on it. Interface: `../README.md`; what there is besides it stands further down.

| File | What it does |
| --- | --- |
| `near.js` | `createNear(renderer, far)`: loads, joins everything, chooses what each picture needs; the overlook camera |
| `ground.js` | unpacks the files; heights every half metre, between them a smooth spline; fills the tarn |
| `skin.js` | what lies on that: slabs with broken rims, joints, folds, cushions of moss, gravel in the hollows, the brook, the tarn under its first fall. Written twice, as GLSL for the eyes and as JavaScript for the feet; both give the same height (0.002 cm apart on average) |
| `maps.js` | draws colour, shape and height of the skin into nine maps around the camera, seven levels from 1.2 cm to 75 cm per point; only the strips that come into view are drawn anew |
| `mesh.js` | the triangles: patches of 16 x 16 cells, small where the shape needs it and along crests, none behind a crest; they take their heights from the maps. Two lists of them: bare rock and moss, and everything with a brook, a shore or a hill in it, which needs the long material |
| `surface.js` | the material: maps, close-up tiles, light from the open sky, rain on puddles, brook, fires on wet stone; runs into Far's hillsides and plain at the borders. With `BARE` defined it is only rock and moss, which is most of what one sees |
| `tiles.js` | close-up tiles of rock, moss, gravel and broken faces, drawn once at the start |
| `stones.js` | boulders, fallen stones, cairns; four round forms and two slabs, each in three degrees of fineness |
| `way.js` | routes and the soft fence |
| `heights.bin`, `masks.bin`, `light.bin`, `way.json` | baked: heights; moss, slabs, gravel, sand; open sky; trail and places |

## Besides the interface

- `near.stones`: `[{ x, z, r }]`, every stone that is in the way; `near.cairns`: `[[x, z], …]`.
- `near.bare(x, z)`: true where nothing but Far's plain lies. There the ground draws nothing, and `height` is `far.height`.
- `near.overlook(width / height, who)`: the overlook for any window. At the beginning of the way it stands beside the person (`who`), from farther along it looks down from above. `near.views.overlook` is the first one for the window as it is now, so read it again after a resize (or a turned phone).
- `near.hurry()`: the next picture draws all maps at once. Not needed for cuts: when the eye moves more than 8 m between two pictures, that happens by itself.
- `near.triangles`, `near.maps`, `near.mesh`, `near.material`: for tests.

`far.meet(near)` belongs right after `createNear`: then the water ends where this ground rises out of it.

## Baking

`./bake.sh [million raindrops]`, about a minute; it needs `g++`, Python 3 with numpy and Pillow, and the painting's bake (`../../bake/render.cpp`, `../../bake/full/land.f32`, `near.f32`). Big files in between go to `../../bake/near-part/`.

- `bake/shape.cpp`: the land. `MARKS` is the way (x, z, height, how wide the crest is, which place), `SHEETS` the terraces, `ROCKS` the blocks that stand up. The ledge is the painting's own; what lies behind it stays below the lines of sight from the painting's eye. Then rain washes gullies, the trail is trodden, and the border is brought to Far's heights.
- `bake/light.cpp`: how much sky each square metre sees, and from where.
- `bake/pack.py`: packs both, writes `way.json`.
- `bake/drain.mjs`: the way water takes over the finished land. Its answer stands in `skin.js` as `BROOK` and `TARN` (`CHANNEL` there is what `shape.cpp` carved; the stones are laid out along it). Run it again when the land has changed.

The rocks that shelter the seven places stand in `stones.js` (`BY_HAND`).

## What it costs

- Download: 1.44 MB (`heights.bin` 700 kB, `light.bin` 405 kB, `masks.bin` 328 kB, `way.json` 6 kB) and about 110 kB of source before the build packs it.
- Triangles, stones included: 80 to 100 thousand at 960x600, 100 to 120 thousand at 1440x900, up to 170 thousand on large dense windows. The number of patches follows the size of the canvas (`choose` in `near.js`).
- One picture in software at 960x600, Far alone in brackets: overlook 1.82 s (0.99), `stellarune` 1.23 s (0.74), the painting's eye 1.21 s (0.66), on the trail at 140 m 1.61 s (0.96), at 480 m 1.85 s (1.22), over the brook 1.35 s (0.44). A phone's 390x844 at density 1.5: 1.7 to 1.9 s (0.9 to 1.2). Nearly all of it is the fragment shader; filtering at flat angles and the broken faces take a quarter each.
- Maps: about 9 thousand points drawn anew per picture while walking, 80 thousand while looking around, never more than about 450 thousand in one picture except after a cut (then all nine maps, once).
- Graphics memory: about 150 MB, 80 MB on phones (maps of 768 instead of 1024 points).

## What is weak

- Only measured in software. The overlook and the trail lie above the 1.5 s one would like, with Far taking more than half; `pace` in `main.js` has to lower the density on weak phones.
- From the painting's eye the crest is a little smoother than painted, and the rock is 3 to 5 of 255 brighter at the lower edge, because the painting darkens there.
- Rock from half a metre is dark and a little soft; moss at middle distance is slightly soft on phones.
- The drawn triangles differ from `height` by less than 2 cm for nine points in ten around the feet; single spots reach 5 to 6 cm.
- After a cut one picture takes longer, because all maps are drawn at once.
- The maps are drawn from above, so moss and fine grain are stretched on walls; close-up tiles from the side cover that for bare rock only.
- `keep` is generous: now and then somebody stands on a slope of 50 degrees beside the trail.
- The light from the open sky was baked before the tarn was filled, so the tarn has the light of its bed. The old line of the brook (`CHANNEL`) is a dry gully beside the new one now.
