// Builds the GitHub Pages site in docs/: bundles src/app.ts, copies the page, the stylesheet and the data.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
mkdirSync(`${root}docs/data`, { recursive: true });
await build({ entryPoints: [`${root}src/app.ts`], bundle: true, format: 'esm', minify: true, target: 'es2022', outfile: `${root}docs/app.js` });
copyFileSync(`${root}src/index.html`, `${root}docs/index.html`);
copyFileSync(`${root}src/style.css`, `${root}docs/style.css`);
for (const f of ['world-map.json', 'moves-sources.json', 'area-pages.json']) copyFileSync(`${root}data/${f}`, `${root}docs/data/${f}`);
console.log('docs/ built');
