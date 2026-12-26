# Works: the page, its words, places and fires

Nothing here is baked: every picture, shape and sound is made in the browser. Together with `../index.html`, `../style.css`,
`../main.js` (the story) and `../parts.js` (land, person, eye).

| file | what |
|---|---|
| `painting.js`, `painting.glsl.js` | the painting of round one, drawn over the land; `leave()` lets the running ring take it away, `dispose()` frees it; `still()` without WebGL |
| `words.js` | name, answers as subtitles, the words of a place, who makes room for whom |
| `marks.js` | the titles in the land: DOM links beside hair-thin lines; all of them are planned together (`solve`). From the overlook they stay; on the way only the goal keeps its title, or, for whoever steers, the next cold hearth, and out of the picture it waits at the edge (`hold`). Place and ink are chosen while the ring is still on its way (`m.asks`), so the words come with the line and stay where they are |
| `shade.js` | looks at the finished picture five times a second (96 x 60 cells) and tells how much shade letters need where; titles look for quiet ground with it and choose white or graphite letters (each look is a moment old: they ask for the spot where their place was then, `atX/seenX`), whose own soft edge (`--halo` in `style.css`) does most of it; the other words get as much shade as 4.5:1 needs, and no more |
| `list.js`, `hand.js` | "Works"; mouse, keys, thumb and wheel turned into a few wishes |
| `fires.js` | everything that burns: `lay(id)`, `light(id)`, `burns(id)`, `update(dt, camera, walker, power)`; writes `shared.uFires` |
| `flame.js`, `sparks.js`, `smoke.js`, `hearth.js` | one instanced box per flame, marched; sparks; a thread of puffs in the wind; stones, ash, wood, embers and their shadows |
| `wind.js` | gusts (`uWind`), and the weather that clears up when all seven burn (`uRain`, `uClear`) |
| `sound.js` | all sounds, off until "Sound" is pressed; `createAir(context)` also works offline |
| `goal.js`, `grain.js`, `spring.js`, `time.js` | the ring where one taps, 3D noise, springs, a clock whose chapters can be called off |

## The story (`main.js`)

`picture → overlook → walk → arrive → site`; asking and the list are possible everywhere. `scan()` is the one action everything begins with; from the painting it leads on to `rise()`: ring at
0 s, the eye leaves at 1.15 s, a second ring at 3.8 s lights up the titles. `drop()` calls off whatever would have happened next. `goTo(id)` sends the person off, `arrive(id)` waits for
`walker.layWood()`, `settleStory()` is what happens by itself. Reduced motion: `fade()` and `place(id)`. All times run on the
stage clock, so `?debug` can step through everything.

## Looking at it

`valley/?debug`: `await debug.step(seconds)`, `debug.story.goTo('fu')`, `.question('…')`, `.overlook()`, `debug.fires`, `debug.marks`.

## What it costs

- Triangles: 16,240 for each of the two hearths that are drawn near by, about 600 for all flames, glows and smoke threads together.
- Time, in software at 960 x 600: the painting 0.19 s a frame; a burning place 1.95 s, of which 0.13 s are fires, smoke, titles and
  shade; the rest is land and person. The machine was busy with other pictures
  at the time, so only the proportions count.
- Download: 1.39 MB for the four pictures of the painting, 33 KB for the type, 609 KB of script (three.js and the chat included), 7 KB of style.

## What is weak

- The sounds were measured and looked at, never heard. Loudness and character need ears.
- Never seen on a real graphics card, nor in Safari or Firefox; no frame rate is known.
- The titles are planned again whenever the eye moves: now and then one changes its side, and on a way of 40 to 47 s the goal's title changes its ink two to six times (about an eighth of a second each, in which it is grey and below 4.5:1).
- When the graphics card takes the picture away, the page starts afresh (at most four times); lit fires are remembered.
- The long way down to the last fire was tested by setting the person down near it, not by walking all 1.3 km.
- `xiao@example.com` comes from `shared/works.js` and stands at the last fire: the real address belongs there.
