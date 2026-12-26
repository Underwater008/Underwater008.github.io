# You, small, and the camera behind you

Everything is made in code when it is loaded: nothing to bake, no pictures, no fonts, no other host, no dynamic imports. 80 kB of
source, 28 kB zipped, comments included.

## What is where

| File | What |
|---|---|
| `figure.js` | `createFigure(planet)`: where it is, where it wants to go, hops, falls, strolls. The interface is in `../README.md` |
| `motion.js` | how it moves: feet that stay where they are put, springs for everything that comes late, what it does while it stands |
| `joints.js` | a pose → 8 bones and 4 bent limbs |
| `body.js` | the shapes, the paint, the cloth of shadow (only for planets that do not take the shadow themselves) |
| `solids.js`, `cast.js` | the figure as eight capsules: what they hide of window and room. `castOn` lets the planet's own surfaces take the shadow |
| `follow.js` | `createFollow(planet, figure)`: the camera behind it, and the sky only this camera sees |
| `solid.js` | what stands where on the planet, 32 slices of height for each direction, read once from its meshes: so the camera knows what it can see past, and under |

## More than `../README.md` lists

- `figure.place(dir, heading)`, `figure.drop(from)` (falls in, arms up, and lands on both feet), `figure.sit()`, `figure.look(dir, height)`,
  `figure.go(way, onArrive, { walk: true })` (never faster than a walk), `figure.level` (its height now), `mode`: stand, walk, run, hop, sit.
- `figure.stroll(true, wait)`: from place to place by itself, after so many seconds; it prefers what is near, times `figure.likes(place)` (1, more
  where it would rather not go). `figure.size(k)`: drawn k times bigger, shadow included, for a view from far away; the walk stays the same.
- `steer` with a length of .6 walks, 1 runs. Speeds in `WALK` and `RUN`.
- `follow.snap()`: at once behind the figure; call it before a window opens. `follow.calm = true`: for people who want less motion, the
  camera turns by itself only where something comes between. `follow.heading`, `follow.frame` for whoever wants to draw a compass.
- `follow.resize(w, h)` may be called every frame while the window grows: the framing goes smoothly from the small window over the pane
  and the phone to the whole page (`WINDOW`, `UPRIGHT`, `PAGE` at the top of `follow.js`: angle, distance, height, place of the figure).
- `follow.turn(dx, dy)` takes shares of the window. After 1.6 s without a hand the camera goes back behind the figure when it walks. When it
  stands and looks at something (`figure.look`), the camera comes round until that is in front, also past what stands in the way.

## What must be kept

- The figure is a child of `planet.group`, and so is the camera; directions and tangents are in the planet's space.
- Make both while loading, not when the walk opens: `createFollow` reads the planet's meshes (about 100 ms once), `createFigure` asks for
  a first way so that the planet prepares its map (about 80 ms once). `solid.js` knows `position` and the planet's packed `aSpot` with
  `uSpan`; for anything else it falls back to `planet.obstacles`.
- `castOn` changes the planet's shaders from outside: it looks for `float seen = planetSeen(vWorld, n)` and a room light called
  `ambient`. If those phrases go, the shadow falls back to a cloth that only follows `planet.ground`.
- `shared.uKey` is set for each camera, then `planet.prepare(camera)`, then the picture.
- Any length of step is fine: both cut slow frames into short ones.

## What it costs

- 7,572 triangles (plus 616 for the cloth where it is needed), 1 draw call, 1 more for the sky.
- One processor core: figure about .05 ms a frame, camera .06 to .26 ms.
- Software renderer, 960 x 600: 27 ms of a frame of 368 ms (16 the body, 11 its shadow on the planet).

## Measured, on the planet as it is

A planted foot never slides more than 4 mm in ten minutes of wild steering (the figure is 1 m); the soles stand on the mesh, the median is
exact. All 132 ways between the places arrive. While strolling, something hides the figure .11 % of the time, never longer than .3 s; the
camera jerks by 5 cm once to three times in five minutes.

## What is weak

- Pressed into a corner between houses, the camera swings around or ducks quickly (six noticeable moves a minute under wild steering).
- It does not know moving parts (the mill, the waves): it may walk through them, and the camera looks at their resting place.
- The planet's map of heights and its mesh differ by up to 12 cm at a few edges; a foot can hang or sink there for a moment.
- Stairs: climbing all 402 rises, a foot is more than 3 cm below the tread in .13 % of the frames. The spot where one sees it is the steep
  stair beside `uncredited` when one walks up along its side wall: the body trails behind, feet sink in by up to 20 cm for about a second.
- One mesh, no cloth: when it sits, sweater and trousers can cut into each other by a few millimetres.
- In the software renderer single quarter pixels of the hand can shine through the cuff (coarse snapping there, not seen on a real one yet,
  but not checked either).
