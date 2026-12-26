# Page: words, stops and story

One position runs from 0 to 3: 0 the loose blocks, 1 the letters, 2 the planet, 3 the walk. Everything between two stops is a
function of it, so a slow scroll moves the letters by hand, in both directions.

## What is where

| file | what it does |
|---|---|
| `../index.html`, `../style.css` | the elements and how they look; places and sizes come from the code |
| `../main.js` | the story: what OAIX says, where one is, which part hears of what. `tick(dt)` is the whole loop |
| `../parts.js` | the four parts of the picture; another folder can be put in here |
| `layout.js` | the room of a window in numbers: margin, scale, sizes of type, places. Change sizes here |
| `stops.js` | places of all words at the four stops, for the words of this moment; finds the largest type that fits |
| `words.js` | lines of words that travel, each word by itself; line breaking; where the full stop stands |
| `board.js` | puts words, field, paper and buttons between two stops, every frame |
| `scroll.js` | wheel, finger and keys become the position. One gesture is one stop; seconds per way in `SECONDS` |
| `hands.js` | pointer, finger, stick and keys: what they mean at each stop |
| `voice.js`, `dot.js` | OAIX speaks word by word, and the dot of the i runs ahead as the full stop |
| `world.js` | the picture: cameras, light, planet under a hand, landing of the letters, three windows in one canvas |
| `windows.js` | the small window, the map, the way back, the two hints |
| `list.js`, `icons.js`, `motion.js` | the list of works; the two drawn icons; springs and curves |
| `type/` | Gabarito, variable, weights 400 to 900, OFL |

Words of the page: `main.js` (greeting), `index.html` (buttons), `windows.js` (hints). Works and answers come from `../../shared/`.

## Where words stand, so that pictures can leave room

`W`, `H`: window in CSS pixels. *Wide* is `W > 1.05 H`, all else is *upright* (phone 390x844, pane 720x850), *low* is `H < 520`
(a phone held sideways); below `H = 640` a wide window has name and trade in one line at the very top. Margin `M` is 4.45 % of W, 24 to 72. Sizes scale with `s = min(W / 1440, H / 900)`, .62 to 1.3.
Name and trade stand in the top left corner (300 x 44), "Works" in the top right one. All numbers for a window: `room(W, H)`.

| stop | wide | upright |
|---|---|---|
| 1 blocks | words `x` from `M` to `.46 W`, `y` from `.36 H` to `.74 H`. **Blocks: `x` from `.51 W` to `W - M`, `y` from `.10 H` to `.90 H`** | words `y` from `.13 H` to `.46 H`, full width. **Blocks: `y` from `.47 H` to `.96 H`** |
| 2 letters | field at the foot in the middle, words grow upwards from it to `.60 H` at most. **Letters: around `.455 H`, `.78 W` wide**; for more lines they go up, then they get smaller (`makeRoom` in `main.js`, `reach` in `world.js`) | the same. **Letters: around `.495 H`, `.88 W` wide; on a phone (`W < .7 H`) in two lines, O A over i X, around `.43 H`** |
| 3 planet | one column top left, `x` from `M` to `M + 440 s`: greeting, field, two buttons; or question, answer; or title, year, line, "Open". Small window `304 s x 180 s` bottom right. The picture moves `.072 W` to the right, with long words `.142 W` and `.03 H` down, and more where the column takes more than a third of the window (`at.aside`); it comes up where the small window would hide the figure (`at.up`). **Highest roof at the left below `.52 H`; the place in front at `.53 W, .64 H`** | the column fills the width and ends at `.36 H` (a long answer: `.52 H`). With words other than the greeting the small window leaves and the picture moves down by `.06 H`, on a tall phone beside a place only by `.012 H`. On a phone the planet is just small enough for the whole word (`planet/views.js`). **Planet below `.38 H`** |
| 4 walk | the same column on a sheet of paper, `400 s` wide, only while there are words; the picture then moves over by `.4` of its width. Round map bottom right, `190 s`, "Back to the planet" beside it. **Figure in the lower middle** | sheet over the full width (680 at most), "Open" beside the title, picture moves down by `.12 H`, on a phone by `.07 H`. On a phone the map is 112 and the way back stands at the left margin, the hint above it |

## What the picture needs from its parts

- Letters jump by `blocks.leaving(targets, t)`; targets are the world matrices of `planet.places.O/A/i/X`, brought to a letter 1 high.
  Each one lands in its own moment (`LANDS` in `blocks/cast.js`, .485 to .55); from there on it is the planet's: `planet.letters(1..4)`.
  The figure falls in at `.64`, always onto its blue stage, and is drawn 1.5 times bigger there than it is (`FAR`), so that one sees it
  beside a whole planet; its shadow grows with it. `lead(id)` brings a place to the front and sends the figure there, `idle()` lets it stroll,
  best where one can see it.
- The planet's light turns from the blocks' direction to `planet.window` while it rolls up, and gets a little warmer, its shade a
  little cooler (`LATE` in `world.js`).
- Three windows are drawn from front to back (map, walk, page), each sealed by depth, so nothing is drawn twice. The map gets a
  coarse planet without a shadow picture; the others only the quarters of the town that their camera can see.
- With `?debug`: `debug.go(stop)`, `at(p)`, `ask(text)`, `visit(id)`, `greet()`, `step(seconds)`, `ready`, `story`, `scroll`.

## What it costs

Page alone: 40 kB of script (17 compressed), 10 kB of style, 33 kB of type. The whole page as a built folder: 2.5 MB, 1.5 compressed;
the first stop needs 0.3 of it. The words stand after .1 s. Measured with all final parts (software rendering at 960x600, all four in one run,
others at work on the same machine; compare such times only within a run):

| stop | draw calls | triangles | one frame |
|---|---|---|---|
| 1 blocks | 10 | 79 k and 104 k in turn | 204 ms |
| 2 letters | 20 | 139 k and 186 k in turn | 302 ms |
| 3 planet | 84 to 93 | 397 k to 435 k | 536 ms |
| 4 walk | 45 | 207 k | 408 ms |

At stop 3 the town is drawn four times: two windows, each with its shadows, but only the quarters in sight. If a phone is slow there,
let the small window rest while the planet turns. Moving everything takes .1 to .2 ms per frame; what three.js needs to draw it comes on top.

## What to know

- Without WebGL, or when the context is lost for more than 4 s, `flat()` shows words, chat and list on paper.
- The typeface is waited for 1.5 s at most; until then, or for good, the system's stands in, and the words take their places again when it comes.
  `style.css` knows the margins of `layout.js` too, for the moment before the script runs.
- A planet that does not arrive leaves stops 1 and 2 as they are; whoever asks for it gets the list of works, and the next wish
  tries again.
- On an upright window the blocks stand between the places of the words: there words and field fade out and in (`hand` in `words.js`,
  `hop` in `board.js`) instead of travelling.
- `prefers-reduced-motion`: no travelling, the page turns behind paper; answers appear at once.
- Safari has not been tried; nothing newer than Safari 15.5 is needed (`inert`), and `@property` only smooths the pressing of a pill.
