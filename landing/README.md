# Four landing pages

Four designs for the new homepage, to choose one from. None of them uses anything from the older projects.

| Folder | What it is |
| --- | --- |
| `oaix` | A host made of toy blocks. The blocks build the letters O A i X, the letters stand on a small planet, and every work has its place there. You can turn the planet or walk on it. |
| `valley` | A wide wet valley at dusk. A click sends a scan across the land and shows the works in it. Then you walk to one. |
| `flower` | A flower beside the short program that draws it. The running line lights up with its values. What you type grows the next flower. |
| `sea` | A sea made of typed characters, in the light of the visitor's own hour. What you type falls into the water. |

To look at them, from the top folder of the repository:

```bash
npx vite landing
```

- `shared/works.js` holds the seven works as plain facts, `shared/talk.js` the sample chat answers. On the finished site a language model answers instead.
- `shared/pace.js` lowers the resolution when a device is too slow, and raises it again.
- Land, planet, figures and veins are made by the scripts in the `bake` folders.
- The typefaces are under the SIL Open Font License; each licence lies beside its font.

Once one is chosen, the others go. The first round of six pages is in the history of this branch.
