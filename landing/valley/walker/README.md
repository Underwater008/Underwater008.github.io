# Walker: the person and the eye

The person of the painting, able to walk, trot, turn, stumble, wade, kneel and lay wood, and the camera that follows them. Interface: `../README.md`; what there is besides it stands further down. Nothing is recorded: every movement is computed from where the feet stand.

| File | What it does |
| --- | --- |
| `walker.js` | `createWalker(land)`: goes where one steers or sends them, at the pace the ground allows; joins all the parts below |
| `feet.js` | one clock for both feet; where the next foot lands, how it rolls over heel and ball; a foot on the ground stays where it is |
| `pose.js` | from the feet up: hips, trunk, load, head, arms, staff, each a little later than the one before |
| `limb.js` | two bones that reach a goal |
| `fireside.js` | down on one knee, four branches from the back onto the hearth, up again |
| `cloth.js`, `load.js` | the skirt of the coat; thirty branches, their ropes and the loose end |
| `body.js` | loads `person.bin`: one mesh, one draw call, 197 bones in a texture, its material |
| `shadow.js` | the soft shadow at their feet, a small net that lies on the ground |
| `rig.js` | `createRig(land, walker)`: the views and the one move that leads from any of them to any other |
| `boom.js` | keeps the eye behind the shoulder out of rocks; `Soft`, a value that follows without a jolt |
| `scout.js` | looks for places for the wide pictures: the person small and dark before water, mist or sky, and a way there that does not brush past them |
| `math.js` | springs and small helpers |
| `person.bin` | the baked sculpture |

## Besides the interface

Walker
- `go(points, onArrive, { run })`: `run: true` trots. A way that ends in a hearth ends 1.5 m before it.
- `layWood(point, { stay })`: a promise that resolves with the number of branches when they lie there (about 3 s). They stay by the fire for `stay` seconds, or until somebody steers them away.
- `place(x, z, heading)`: at once somewhere, at rest. `load = n`: branches on the back, 0 to 30, without a scene.
- `mode`: `stand`, `walk`, `run`, `kneel`. `guided`, `left` (metres still to go), `ahead(metres, out)`.
- `onStep({ x, y, z, side, strength, kind })`, `onStaff(…)`, `stumble()`.

Rig
- `to(view, { site, id, cut })` with `picture`, `overlook`, `follow`, `wide`, `site`. A move may be interrupted by the next one at any time. `cut: true` jumps; with reduced motion every change does.
- `drag(dx, dy)` in degrees, `point(x, y)` from -1 to 1, `resize(w, h, nameRight)`, `moving`, `turn`, `tilt`.
- From the painting to the person's side the eye flies 36 m in 3.7 s. To a fire it takes 2.6 s or a little more, to a wide picture 4 to 6 s. A wide picture stands for 9 s, then the eye is behind the person again; where the scout finds no silhouette it never leaves them.
- No move brings the eye right past the person: a long one is bent around them, the wider the faster it is, and from high above the eye comes down on its own side and goes round behind them when it is there. On all ways it turns by at most 60 to 90 degrees a second and never loses them from the picture.
- Beside a fire it tries 396 places and never takes one from which flame or person are hidden, if there is another.

## Baking

`bake/build.sh`, about twenty seconds, needs `g++`. `sculpt.h` is the body as a distance field, `wood.h` the branches and the staff, `mesh.h` makes triangles of them, `light.h` how much sky each point sees; `person.cpp` joins them, gives every point its bones and writes `../person.bin`. `bake/look.sh out.png "yaw pitch distance height"` draws the sculpture without the page.

## Costs

- 8,578 points, 15,930 triangles in one draw call, and 1,800 for the shadow in a second one. No image, no second pass.
- 0.2 to 0.4 ms a frame for all movement, 0.03 ms for the camera. In software at 960 x 600 the person takes 45 to 70 ms of a frame when they fill the picture as in `follow`.
- Download: 44 KB of code and 159 KB for `person.bin` (281 KB unpacked).

## What the numbers say

A standing foot slides 0.2 to 3 mm on test ground and 5 to 7 mm on Near's rock (95 % below 21, worst 40). The hips never jerk by more than 70 m/s² on any of the seven ways, and that is a heel striking rock. The camera has no jolt and stays at least 0.46 m above the ground while it follows. All eight fires have a free sight on flame and person in all five window shapes tried.

## What is weak

- The motion was judged by contact sheets and numbers, never at 60 pictures a second on a real graphics card. Look at that first. The likeliest dials: `WALK` in `walker.js`, `stride` in `feet.js`, the springs at the top of `pose.js`, `FOLLOW` in `rig.js`.
- The first way takes 16 s, the others 32 to 40 s; whoever chooses the same place twice (or turns the wheel again) makes them trot. The last fire is 450 s away on foot: `leap()` in `../main.js` cuts to the last 70 m of it. On steep rock they take 140 to 155 steps a minute, which is brisk.
- On Near's bent rock the soles stand 2 cm in the ground on average, in the worst places 7 to 18 cm at one edge of the boot.
- Whoever steers across ledges of half a metre sees deep knee bends; the hips then sink by up to 0.6 m.
- The coat does not know the branches, the arms or itself; only legs and ground. When they kneel, it can pass through a knee for a moment.
- 15,930 triangles are 900 more than planned. A third of them are branches: fewer sides in `wood.h` would do it, at the price of visible corners in `follow`.
