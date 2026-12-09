// Builds the GitHub Pages site in docs/: the site's map (src/site-map/, see import-site-map.py) with the replay
// player under it. IMG_BASE is where the overworld pictures load from; they are not part of this repository.
import { build } from 'esbuild';
import { cpSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const IMG_BASE = process.env.IMG_BASE ?? 'https://sinkingstarwalkthrough.com';
rmSync(`${root}docs/site-map`, { recursive: true, force: true });
mkdirSync(`${root}docs/data`, { recursive: true });
await build({ entryPoints: [`${root}src/app.ts`], bundle: true, format: 'esm', minify: true, target: 'es2022', outfile: `${root}docs/app.js` });
cpSync(`${root}src/site-map`, `${root}docs/site-map`, { recursive: true });
rmSync(`${root}docs/site-map/map.html`); rmSync(`${root}docs/site-map/entry.txt`);
// The map's area list links every area to its page on sinkingstarwalkthrough.com. They stay as working links but are
// rel="nofollow": this page is a tool, not a link directory for that site. Only the intro, the player's
// "written solution" link and the footer credit (src/index.html) are plain links to it.
const nofollow = (html) => html.replace(/<a\b([^>]*\bhref="https:\/\/sinkingstarwalkthrough\.com[^"]*"[^>]*)>/g,
  (tag, attrs) => (/\brel=/.test(attrs) ? tag.replace(/\brel="([^"]*)"/, (m, r) => (/\bnofollow\b/.test(r) ? m : `rel="${r} nofollow"`)) : `<a${attrs} rel="nofollow">`));
const map = nofollow(readFileSync(`${root}src/site-map/map.html`, 'utf8').replaceAll('{{IMG_BASE}}', IMG_BASE));
const entry = readFileSync(`${root}src/site-map/entry.txt`, 'utf8').trim();
writeFileSync(`${root}docs/index.html`, readFileSync(`${root}src/index.html`, 'utf8').replace('{{MAP}}', map).replace('{{ENTRY}}', entry));
copyFileSync(`${root}src/style.css`, `${root}docs/style.css`);
rmSync(`${root}docs/data`, { recursive: true, force: true }); mkdirSync(`${root}docs/data`);
copyFileSync(`${root}data/moves-sources.json`, `${root}docs/data/moves-sources.json`);
console.log(`docs/ built (pictures from ${IMG_BASE})`);
