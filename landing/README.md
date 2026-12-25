# Six landing pages

Six different designs for the new homepage, to choose one from. None of them uses anything from the older projects.

| Folder | What it is |
| --- | --- |
| `sea` | A sea made of typed characters. What you type falls into the water. |
| `hands` | A cave wall of painted hands. The cursor is the torch, a click leaves a hand. |
| `bricks` | The name built from toy bricks that can be picked up and stacked. |
| `archive` | A white room of windows onto twelve small worlds. A click flies into one. |
| `bloom` | A flower among stars that are flowers. Each sentence grows its own. |
| `land` | A wide wet valley with one far fire. A click sends a scan across the land. |

To look at them, from the top folder of the repository:

```bash
npx vite landing
```

- `shared/talk.js` holds the sample chat answers. On the finished site a language model answers instead.
- `shared/pace.js` lowers the resolution when a device is too slow, and raises it again.
- The pictures in `bloom` and `land` are made by the scripts in their `bake` folders.
- The typefaces are under the SIL Open Font License; each licence lies beside its font.

Once one is chosen, the others go.
