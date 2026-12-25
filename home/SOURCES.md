# Where the pictures and films come from

Everything in `public/home` comes from the projects in this repository or from public domain data, or was
drawn by a script.

## Taken from Xiao's own work

- `fu.webp`: Xiao's gold 福, lifted from the photograph `fu-presentation/public/media/slide4_img4.png`, with two small repairs.
- `handwriting.webp` (the paper boat): Xiao's real handwriting, lifted from the photograph `public/images/udreamPreview3.jpg`. The lines were straightened and laid out again so that the picture repeats.
- `linen-seal.webp`: Xiao's seal on torn paper, cut out of the photograph `public/images/sealPreview.jpg`.
- `seal.webp`, `icon.png`, `icon-180.png`: `public/images/favicon.svg` in other sizes.
- `packs.webp`: the two real pack fronts, `lovecraft_pack.jpg` and `poe_pack.jpg` in `moh-presentations/assets/`.
- `packs-foil.webp`: where bare foil shines through, calculated from the same two pictures.
- `junk.webp`: the word JUNK, traced from the site's own lettering, and its line "World Building", both from the screenshot `junk-presentation/assets/f19253ae-b263-442d-8164-32b19a5c9ea5.png`.
- `runes.webp`: six runes from Stellarune, all from `public/stellarune-assets/`: four from `Stellarune overview dice spin cinematic.mp4`, one from `Stellarune title thunder motif.png`, the key from `Stellarune project montage.jpg`.

## Drawn or calculated by a script

- `rose-code.webp` (the writing on the paper rose): **looks handwritten, but is not.** A script drew every letter from its own pen strokes. The words are real lines of the program in `public/images/codepreview.png`. A scan of the real paper could take its place.
- `rose-light.webp`: how much light reaches each spot between the petals, calculated from the folding code in `home/world/blocks/erose.js`.
- `compass.webp`: the star compass on the Stellarune die, drawn again after the concept art in `Stellarune project montage.jpg`.
- `foam.webp`: the foam in the Uncredited block, drawn by `home/lab/make-foam.mjs`.
- `glyphs.webp`: the characters of the typeface, drawn by `home/lab/make-glyphs.mjs`.
- `og.jpg`, `still-title.webp`, `still-title-tall.webp`, `still-gate.webp`: photographs of the page itself, taken by `home/lab/make-stills.mjs`.

## Public domain data

- `planet.webp`: coastlines and borders from Natural Earth, through the npm package world-atlas 2.0.2.

## Films

They are in `clips/`, all cut by `home/lab/make-clips.sh`. The `.webp` is one frame of the film, `-small` is the
same film for phones.

- `uncredited`: `uncredited/presentation/media/2026-site-capture.mp4`
- `junk`: three screenshots of the site in `junk-presentation/assets/`
- `masterworks`: `moh-presentations/assets/vid_landscape_b.mov`
- `stellarune`: `public/stellarune-assets/Stellarune trailer.mp4`
- `fu`: `walkthrough.mp4`, `slide4_img3.png` and `slide4_img5.png` in `fu-presentation/public/media/`
- `erose`: `public/images/eRosePreview2.jpg` and `eRosePreview1.jpg`
- `udream`: `public/images/udreamPreview3.jpg` and `uncredited/presentation/media/2023-newdream.mp4`

## Typeface and licences

- `recursive.woff2`: Recursive, from the npm package @fontsource-variable/recursive 5.3.1 (Latin letters), reduced to upright letters in weights 300 to 900. SIL Open Font License, see `recursive-LICENSE.txt`.
- `cannon-es-LICENSE.txt`: the licence of cannon-es, the physics behind the falling gate.
