# The homepage

One continuous shot, driven by scrolling: a paper boat crosses the sea at night, Woulder unloads
seven blocks from it, the blocks become a gate, the sun rises through the gate, and then the
blocks are yours to knock over. The box at the bottom is both dialogue and chat.

```bash
npm install
npx vite
```

## Change things

**Words, facts, links** all live in [`content.js`](content.js): the seven works, the credits list,
Woulder's lines, the suggested questions, the small talk. Save and the page updates. After a
change, run this so the live chat knows about it too (then deploy the function again):

```bash
npm run chat:knowledge
```

**The films in the smoke** are `public/home/clips/<id>.mp4` with a `<id>.webp` poster: 1280×720,
silent, 8 to 10 seconds. `home/lab/make-clips.sh` shows how the current ones were cut.

**The still pictures** (the link preview, and the page people see without WebGL) are photographs of the
film. After changing how things look, take them again: `node home/lab/make-stills.mjs`.

**Swap or add a block.** Blocks appear in the order of `works` in `content.js`; the last one is the
long block on top of the gate.

1. Give the work an entry in `content.js`.
2. Copy the closest file in `world/blocks/` to `world/blocks/<id>.js` and make it yours. It returns
   `{ object, size, update(stage, focus) }`; `focus` is 1 while Woulder is showing it.
3. List it in `world/index.js`.
4. Add its clip.

**When things happen** is one file, [`story.js`](story.js): a pure function from scroll position to
where everything is, with one staging for wide screens and one for tall ones.

## Turn on the live chat

Until it is on, Woulder answers from `content.js`. To let it talk through OpenAI, follow
[`fu/supabase/functions/woulder/README.md`](../fu/supabase/functions/woulder/README.md). The key stays on the
server and never reaches the browser. The address the page calls is in [`config.js`](config.js).

## Where things are

| | |
|---|---|
| `render.js` | turns `content.js` into the HTML inside `index.html` at build time |
| `main.js` | connects scrolling, story, world and dialogue |
| `styles.css` | captions, dialogue box, credits, and the page people see without WebGL |
| `ui/` | dialogue box, chat, scrolling, sound |
| `world/` | everything on the beach; `env.js` is the light, `post.js` the camera and the terminal look |
| `lab/` | a workbench for single parts, screenshots, tests |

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
