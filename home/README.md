# The homepage

One continuous shot, driven by scrolling: a paper boat crosses the sea at night, Woulder unloads
seven blocks from it, the blocks become a gate, the sun rises through the gate, and then the
blocks are yours to knock over. The box at the bottom is both dialogue and chat.

Not announced, for people to find: poke Woulder, touch the sand, build something else out of the gate, or
put one of its blocks on Woulder's head.

```bash
npm install
npx vite
```

## Change things

**Words, facts, links** all live in [`content.js`](content.js): the seven works, the credits list,
what is borrowed from others, Woulder's lines, the suggested questions, the small talk, the answers in
Chinese. Save and the page updates. After a change, run this so the live chat knows about it too (then
deploy the function again):

```bash
npm run chat:knowledge
```

**The films in the smoke** are `public/home/clips/<id>.mp4` with a `<id>.webp` poster: 1280×720,
silent, 8 to 10 seconds. `<id>-small.mp4` is the same film for phones, 640×360; without one they show
the poster only. `home/lab/make-clips.sh` shows how the current ones were cut. No film may flash more than
three times a second.

**The still pictures** (the link preview, and the page people see without WebGL) are photographs of the
film. After changing how things look, take them again: `node home/lab/make-stills.mjs`.

**Swap a block.** There are always seven, because the gate is built from them. They appear in the order
of `works` in `content.js`; the last one is the long block on top of the gate.

1. Give the work an entry in `content.js`, in the place of another.
2. Copy the closest file in `world/blocks/` to `world/blocks/<id>.js` and make it yours. It returns
   `{ object, size, update(stage, focus) }`; `focus` is 1 while Woulder is showing it.
3. List it in `world/index.js`, in the place of the old one.
4. Add its two clips and the poster. In `CLIPS` in `world/memory.js`, say at which second of the clip the
   poster was taken, so that one turns into the other.

A work that leaves the boat can go to the list in the credits, `archive` in `content.js`.

**When things happen** is one file, [`story.js`](story.js): a pure function from scroll position to
where everything is, with one staging for wide screens and one for tall ones.

## The picture book

Without scripts, without a graphics card, in a very small window or after two crashes of the graphics
driver, visitors get the same page as a picture book, with the chat. `?book` at the end of the address
opens it anywhere, `?film` insists on the film. On paper it is always the picture book, in ink.

## Turn on the live chat

Until it is on, Woulder answers from `content.js`, and no question leaves the page. To let it talk through
OpenAI, follow [`fu/supabase/functions/woulder/README.md`](../fu/supabase/functions/woulder/README.md). The key
stays on the server and never reaches the browser. The last step puts the address of the chat into
[`config.js`](config.js).

## Where things are

| | |
|---|---|
| `render.js` | turns `content.js` into the HTML inside `index.html` at build time |
| `main.js` | connects scrolling, story, world and dialogue |
| `styles.css` | captions, dialogue box, credits, and the page people see without WebGL |
| `ui/` | dialogue box, chat, scrolling, sound; `distress.js` notices when somebody needs help and not a joke |
| `world/` | everything on the beach; `env.js` is the light, `post.js` the camera and the terminal look |
| `lab/` | a workbench for single parts, screenshots, tests |
| [`SOURCES.md`](SOURCES.md) | where every picture, film and typeface comes from, and the licences |

## Look and check

```bash
npm run home:test
```

asks Woulder questions, knocks the gate over a few times, then clicks through the real page: dialogue,
chat (with a pretend server), keyboard, reduced motion, no WebGL, a crashing graphics driver. The first time,
Playwright needs its browser: `npx playwright install chromium`. `npm run chat:test` tries the server side.

Any part can be looked at alone at any moment of the story. With `npx vite` running, open for example
`/home/lab/?m=blocks/fu&orbit=20,8,2.6,0,.4,0` or `/home/lab/?m=sky,sea,shore&p=10`; the parameters are explained at the
top of `lab/lab.js`.
