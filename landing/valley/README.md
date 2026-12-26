# Valley: the light far away, and the way to it

One painting that one can walk into. `picture -> scan -> overlook -> walk -> arrive -> site`, and asking (OAIX) or the plain list of works at any time. Everything is drawn in the browser with three.js; nothing is recorded, nothing comes from another host.

| Where | What |
| --- | --- |
| `index.html`, `style.css`, `main.js` | the page, its type, the story |
| `stage.js` | canvas, clock, loop; with `?debug` nothing runs by itself, `await debug.step(seconds)` lets time pass and draws |
| `look.js` | one light, one air, one film: the uniforms `shared` and the GLSL `look` that every material uses |
| `parts.js`, `land.js` | the land, the person and the eye, fetched while the painting is looked at; `land.js` joins far and near |
| `far/` | mountains, plain, river, sky, rain |
| `near/` | the way down: rock, moss, brook, stones, the trail and its seven places |
| `walker/` | the person and the camera that follows |
| `works/` | the painting, titles in the land, fires, smoke, words, list, sound |
| `front.webp`, `back.webp`, `front-far.webp`, `back-far.webp` | the painting in two layers, each with its distance |
| `../shared/` | the works (`works.js`), what OAIX says (`talk.js`), fewer pixels on slow machines (`pace.js`) |

Each folder has a README with its files, its numbers and what is weak.

## Axes

Metres, x right, y up, the valley opens towards -z (the bakes have z the other way round). The eye of the painting stands at (0, 134.5, 0), tilted -3.2 degrees; the person at (-2.75, 125.4, -45); the far fire at (118, 1, -1330). The near land fills x -260..200, z +60..-700.

## What the parts offer each other

- `createLand(renderer)`: `height`, `normal(x, z, out)`, `water` (metres from the bank, above 0 in the water), `depth`, `kind` (rock, moss, gravel, sand, water), `trail`, `sites`, `route(from, to)`, `keep(position)`, `update(dt, camera, walker)`, `resize`, `draw(stage, camera)`, `dispose`. Heights are what is drawn, to about two centimetres.
  It draws the near land first, into the nearer half of the depth, then what is far, then everything else: what the ground at our feet hides is never shaded.
- `createWalker(land)`: `position`, `heading` (0 looks to -z), `speed`, `load`, `steer(x, z, run)`, `go(points, onArrive, { run })`, `stop()`, `place(x, z, heading)`, `layWood(point)`, `look(target)`, `onStep(fn)`.
- `createRig(land, walker)`: `camera`, `view`, `to('picture' | 'overlook' | 'follow' | 'wide' | 'site', { site, id, cut })`, `drag`, `point`, `resize`.
- `shared.uAway` is 0 at the eye of the painting and 1 everywhere else: there the air has more depth, mist lies in the valley beside the spur, rock and wool are wet and the lens is a little wider open. That is how the first live picture is the painting, and the land still reads from above. `land.js` sets it.

## Baking

Only needed when the shape of the land or of the person changes. All three need `g++`; far and near also Python 3 with numpy and Pillow, and the grown land in `../bake/full/` (`../bake/build.sh`). Big files in between go to `../bake/`, never in here.

- `far/bake/build.sh 29000 82`: `far/land.bin`, `far/land.webp`, two to three minutes
- `near/bake.sh`: `near/heights.bin`, `masks.bin`, `light.bin`, `way.json`, about a minute
- `walker/bake/build.sh`: `walker/person.bin`, about twenty seconds
