# Far: the big land

Everything beyond the near land: mountains, plain, water, sky, mist and rain. Interface: `../README.md`, plus `far.meet(near)`: call it once when the near land exists; then the water mirrors its spur, stones keep off the trail, and squares of the plain that lie under its rock are left out.

| File | What it does |
| --- | --- |
| `far.js` | `createFar(renderer)`: loads, joins everything, draws it, knows heights and depths for the processor |
| `mountains.js`, `delaunay.js` | one net of triangles from `land.bin`; colour from the painting itself where the painting shows the place, otherwise from `land.webp`, with layers, rubble and moss from the shader; `hillside()` for the near land |
| `plain.js` | sand, gravel, puddles, banks and water, on a net of squares that gets finer towards the eye; `plain()` for the near land |
| `stones.js` | loose stones on the plain within 27 m of the eye |
| `river.js` | the river and the height of the sand as formulas, the same in JavaScript and GLSL |
| `tiles.js` | small tiles of gravel, rock, rubble and moss, drawn once at the start |
| `rain.js` | the falling drops |
| `../look.js` | light, air, mist, clouds, sky and scan for all materials |

## Baking

`bake/build.sh [points] [quality]` makes `land.bin` and `land.webp` out of the painting's own formulas (`ground.h` for the shape, `shade()` of `two/bake/render.cpp` for colour and light). Now: `bake/build.sh 29000 82`. It takes two to three minutes; big intermediate files go to `two/bake/far/`. Points go where a triangle would be wrong by the most pixels, seen from 22 places along the way, and what hides behind a ridge may be wrong, but never high enough to look over it. `RECTS` in `mountains.js` must match `bake/atlas.h`.

## How it works

- **Eye of the painting**: the painting is projected back onto the land, so the first live picture is the painting. Where the camera sees a place from much closer or from the side, the projection fades into the land's own colours.
- **Water**: the mountains (and a rough copy of the near land) are drawn once more upside down into a small picture, which is then pulled upwards as waves do it. Bank, depth and wet sand come from one map of distances to the bank, drawn at the start.
- **Weather**: `shared.uDrift` moves mist and clouds, `uRain` (0..1) the rain and its rings, `uClear` (0..1) opens the clouds.
- **Under the near land** lies a rough net, 0.8 m and more below its surface: nothing far is coloured behind its rock, and a crack in it shows rock instead of sky.
- **Near the person**: `far.group` holds the water over the near land, the depth of sand, water and stones around the person (it cuts off the legs) and the rain.
- **Lost context**: river map and tiles are drawn again when the context comes back.

## What it costs

- **Triangles**: 64 000 from the painting's eye (69 000 with the net under the near land), at most about 80 000 down on the plain: mountains 58 000, plain 6 000 to 15 000, stones up to 5 000, the net under the near land 4 000. One draw call each. The mirrored picture draws the mountains a second time, small and without details.
- **Download**: `land.bin` 100 KB, `land.webp` 634 KB. `back.webp` and `back-far.webp` belong to the painting and are in the cache by then.
- **Time**: 0.6 to 1.0 s per frame in software at 960x600, while three other programs were drawing on the same four cores (alone it should be about half; not measured). On the plain about a third is the gravel close to the eye (its anisotropy is set in `tiles.js`), a tenth the air.
- **Start**: 0.4 to 1.4 s for everything together; `far.meet(near)` asks the near land for some 50 000 heights once.
- **Memory on the graphics card**: about 130 MB of textures, most of it the painting, `land.webp` and the river map (2048 x 4096). For weak phones `drawRiver` can be halved.

## What is weak

- Mountains seen from much nearer than the way goes (under about 80 m) are soft: the colours have 1.25 m per texel, everything finer comes from tiles.
- The water has no height of its own: waves only bend the mirror picture. Objects of the works are not mirrored, only land, sky, fires and the figure (as a dark shape).
- Brooks thinner than two metres of the painting end in wet sand or small pools.
- The pale strips of wet sand along dried-up brooks can look a little like mist from half way down.
- Without `far.meet(near)` the shore of the near land shows the edges of its triangles.
