# OAIX

A page about the works of Zhixuan Xiao, hosted by OAIX, a figure made of toy blocks. One page, four stops: loose blocks, the letters
O A i X, a small planet with a place for every work, a walk on it. Whoever chooses a work on the planet sees the figure go there in the
small window, and "Explore as yourself" leads on to the same place. Each part has a README of its own.

| | |
|---|---|
| `index.html`, `style.css`, `main.js`, `page/` | words, field, stops, scroll, answers, windows: `page/README.md` |
| `blocks/` | the thirteen blocks, their light and what they do: `blocks/README.md` |
| `planet/` | the planet, baked once: `planet/README.md` |
| `figure/` | the small figure and the camera behind it: `figure/README.md` |
| `look.js` | one light for everything: paint, window, room. `shared` holds what changes from picture to picture |
| `kit.js` | the shapes and the paints |
| `stage.js` | canvas and clock |
| `../shared/` | works, answers (`talk.js`), and `pace.js`, which lowers the resolution where frames come too slowly |

## One light, one paint

The same paints and the same `lit()` colour the blocks, the letters, the houses and the figure. At the blocks the window is neutral;
on the way to the planet its light gets lower and warmer and the shade a little cooler (`LATE` in `page/world.js`, `window` in
`planet/light.js`). Each letter is a block until it touches the ground (`LANDS` in `blocks/cast.js`), from then on it is the planet's own.

## How the parts speak to each other

One unit is the height of the figure, axes as in three.js. The blocks stand on y = 0. The planet is a group of its own with its middle at
the origin, 12 units in radius; a direction (`dir`) is a unit vector from there in the planet's own space, and places, figure and ways
are given as directions.

    createBlocks(renderer) → { group, view(name, w, h, out), show(name), between(a, b, t), leaving(targets, t), pictures, pictureFor(question, works),
      type(), think(on), speak(word), dot(point, size), hover(ray), grab(ray), drag(ray), release(), update(dt), draw(camera), dispose() }
    createPlanet(renderer) → Promise of { group, radius, places, ground(dir), keep(dir, radius), route(from, to), visit(from, place), pick(ray),
      grow(t), letters(n), light(id, amount), facing(id, out), view(w, h, out), mapView(w, h, out), prepare(camera), update(dt), dispose() }
    createFigure(planet) → { group, dir, ahead, speed, mode, steer(tangent), go(dirs, onArrive), stop(), stroll(on, wait), likes(place), size(k),
      place(dir, heading), drop(from), wave(), look(dir), onStep(fn), update(dt) }
    createFollow(planet, figure) → { camera, turn(dx, dy), steerFrom(x, y), resize(w, h), snap(), update(dt) }

`parts.js` says where these four come from. Colours and light: `paint`, `paper`, `linear(name)` in `kit.js`; the uniforms `shared` and the GLSL
`lit(colour, n, seen, open, bounce)` and `finish(c)` in `look.js`.

## Looking at it

`?debug` stops the clock: `await debug.step(seconds)` lets time pass, `debug.go(0..3)`, `debug.at(p)`, `debug.ask('…')`,
`debug.visit('fu')`, `debug.greet()`. Without `?debug` it simply runs. `#planet`, `#walk` and `#works` open a stop or the list.

## After a change

| changed | then |
|---|---|
| ring, arch or `fine` in `blocks/cast.js` | `node blocks/bake.mjs` (seconds) |
| `planet/world.js`, a letter, a title | `nice planet/bake/bake.sh 2048 256 .06` (five minutes); a rough look first: `planet/bake/quick.sh` |
| only one paint | `node planet/bake/repaint.mjs pine '#248046'`, and the same in `kit.js` |
| the planet, the figure or the camera | in the walk go from work to work and look at each arrival, on a phone and on a wide window |
| anything in `main.js` or `page/` | look once **without** `?debug`: the stopped clock hides what happens in the first second and between two pictures |
