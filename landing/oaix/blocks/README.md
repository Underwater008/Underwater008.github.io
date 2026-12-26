# Blocks

Thirteen painted toy blocks. Seven lie about loosely, twelve make O A i X with five small pieces circling, two to seven make a small
picture. Everything is worked out while it runs, except how a ring and an arch shade themselves (baked, `own-light.js`).

| file | what |
|---|---|
| `blocks.js` | the interface (`../README.md`); springs, looking, breathing, hand, falling in, jump to the planet |
| `cast.js` | the blocks: shape, paint, size; `letters`: which blocks make which letter. Change a shape here, then bake |
| `poses.js` | where they lie loosely, the word in one line or two (`setForm`) and its turn into XIAO, the orbits |
| `dance.js` | how each block gets from one picture into the next: when, over which curve, how it turns |
| `bodies.js` | weight: springs, knocks, floor, what a ray hits |
| `pictures.js` | `face joystick pencil sea house planet question`, and which question gets which |
| `light.js` | the paint: window, room, neighbours, colour thrown from one to the other |
| `floor.js` | the page as a floor: real soft shadows without a shadow map, colour on the paper |
| `own.js`, `own-light.js`, `sh.js`, `bake.mjs` | the baked part |
| `skin.js` | brush strokes and plaster grain, made at the start |
| `ways.js`, `views.js` | the thin orbits; where the camera stands, fitted to the room `page/README.md` leaves |

**More than `../README.md` lists:** `leaving(targets, t)` is the jump by hand (0 to 1; each letter is on its target at `LANDS` in `cast.js` and is not
drawn any more from there on; targets as for a letter one unit high), `dot(point, size)` lends the dot of the i to the page and `dot(null)` takes it back, `over(ray)` says which block is
there, `heightOf(id)`. No picture uses the dot, so it is always free to run along the words. `pictureFor` may answer `'xiao'`.
In `between('loose', 'letters', t)` the last block lands at t = .92, the rest is for the springs. With reduced motion nothing falls or
flies: one picture shrinks away and the next one grows.

**Bake:** `node oaix/blocks/bake.mjs`, only after a change of the ring, the arch or `fine` in `cast.js`; without it the page
says so in an error. New ways through the air must not lead through other blocks: `dance.js` was searched by a script, so change a
number and look at a sheet of pictures.

**Cost:** loose 34,500 triangles in 7 calls, letters 52,000 in 12 (all thirteen blocks 55,500); 5 thin lines; the page itself; and for the
shadows 3 calls into small pictures of 512 x 352 (112 rays to the window in one frame, 72 into the room in the next, then smoothed). No
shadow map, no post-processing. Moving everything: about .2 ms a frame. Making everything: about .3 s. One frame of the letters in
software at 960 x 600, on a busy machine: 335 ms, of which the blocks 195, the shadows 140. Download: 300 kB, 94 kB
compressed (more than half of it the baked light), with `kit.js` and `look.js`.

**Weak:** never seen on a real graphics card or in Safari, only drawn in software. On their way blocks may graze each other by a tenth
of a unit. The shadow of a block thrown hard follows it one frame late. A ring or an arch squashed far more than now would show that
its own shade is baked. The orbits are fixed ellipses, narrower and higher around a word of two lines; the small pieces do not make way for the letters, they pass before and behind.
