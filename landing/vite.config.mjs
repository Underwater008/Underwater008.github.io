import { defineConfig } from 'vite';
import { readdirSync, existsSync } from 'node:fs';

// Four landing pages to choose from, and one page that shows them side by side.
//   npx vite landing          to look at them
//   npx vite build landing    puts them into landing/dist
const here = import.meta.dirname;
const pages = readdirSync(here).filter((d) => d !== 'dist' && existsSync(`${here}/${d}/index.html`));

export default defineConfig({
  root: here,
  base: './',
  appType: 'mpa',
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: { input: { index: `${here}/index.html`, ...Object.fromEntries(pages.map((p) => [p, `${here}/${p}/index.html`])) } },
  },
});
