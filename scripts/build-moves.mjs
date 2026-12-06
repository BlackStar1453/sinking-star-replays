// Builds docs/moves/<guide>/<puzzle>.json: a move-by-move replay of each puzzle for the step-by-step player in the
// puzzle map (src/player.ts).
//
// Source: joric/ootss, a public-domain PuzzleScript remake of the game with a solution for every level. This script
// runs each solution through the remake's own engine in a headless browser and records, after every move, where the
// Traders, ghosts, mirrors, boulders and crystals are and which tiles are water. Nothing from the remake ships with the
// site except these coordinates.
//
// Usage (offline, run by hand when the mapping or the pinned commit changes):
//   git clone https://github.com/joric/ootss /tmp/ootss && git -C /tmp/ootss checkout <commit in moves-sources.json>
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core [CHROME=/path/to/chrome] node scripts/build-moves.mjs /tmp/ootss
//
// A puzzle is written only when the replay ends on a win; otherwise the script reports it and leaves no file.

import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { buildSteps, captureToFrame, packFrames, unpack } from '../lib/moves.mjs';

const repo = process.argv[2];
if (!repo || !existsSync(`${repo}/play.html`)) {
  console.error('usage: node scripts/build-moves.mjs <path to a joric/ootss checkout>');
  process.exit(1);
}
const root = new URL('..', import.meta.url).pathname;
const sources = JSON.parse(readFileSync(`${root}data/moves-sources.json`, 'utf8'));
const head = readFileSync(`${repo}/.git/HEAD`, 'utf8').trim();
if (!head.startsWith(sources.commit)) console.warn(`warning: checkout HEAD is ${head}, moves-sources.json pins ${sources.commit}`);

const solutions = Object.fromEntries(
  readFileSync(`${repo}/data/solutions.txt`, 'utf8').split('\n').map((l) => l.trim().split(':')).filter(([, v]) => v && v.length > 1),
);

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`file://${repo}/play.html`);
await page.waitForFunction(() => typeof state !== 'undefined' && state.levels && state.levels.length > 10, null, { timeout: 60000 });
// A win sets `winning` and starts a timer that clears it and loads the next level, so between two calls the flag can
// be gone or the board can be the next level's. Stay on the solved level (gotoLevel still picks each puzzle) and
// remember the win in a flag of our own that only gotoLevel below resets.
await page.evaluate(() => {
  window.nextLevel = () => {};
  const doWin = window.DoWin;
  window.DoWin = function (...args) { window.__won = true; return doWin.apply(this, args); };
});

// Everything on the board except the floor layers, as { name: [[x, y], ...] }, plus the level size.
const capture = () => page.evaluate(() => {
  const L = curLevel, out = {};
  for (const name in state.objects) {
    if (/^(bedrock|mirrorbackground|herobackground|background|actionflag|los|hasreflection|crossing|spacer|primary|secondary|tertiary|wateranim\d*|characterswap|north|south|east|west|\d\d)$/.test(name)) continue;
    const id = state.objects[name].id, cells = [];
    for (let i = 0; i < L.n_tiles; i++) if (L.getCell(i).get(id)) cells.push([Math.floor(i / L.height), i % L.height]);
    if (cells.length) out[name] = cells;
  }
  return { w: L.width, h: L.height, objects: out, win: !!winning, level: state.levels[curLevelNo].section };
});

const DIRS = { U: 0, L: 1, D: 2, R: 3, X: 4 };
let failed = 0;
for (const [guide, puzzles] of Object.entries(sources.guides)) {
  const dir = `${root}docs/moves/${guide}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [num, level] of Object.entries(puzzles)) {
    const solution = solutions[level];
    if (!solution) { console.error(`${guide} ${num}: no solution for ${level}`); failed++; continue; }
    const moves = unpack(solution);
    const ok = await page.evaluate((name) => {
      const i = state.levels.findIndex((l) => l.section === name);
      if (i < 0) return false;
      winning = false; againing = false; window.__won = false;
      gotoLevel(i);
      return true;
    }, level);
    if (!ok) { console.error(`${guide} ${num}: level ${level} not found`); failed++; continue; }
    const caps = [await capture()];
    for (const m of moves) {
      // C (switch hero) is an extra action key in PuzzleScript Next. A synthetic key press goes through the key buffer,
      // focus and throttling checks and is not always handled before the next move, so call what the key runs,
      // actionKeyInput, directly; directions and X go straight to processInput.
      const won = await page.evaluate((code) => {
        if (code === 'C') {
          if (!actionKeyInput(67)) throw new Error('C is not an action key here');
        } else processInput(code);
        let guard = 0;
        while (againing && guard++ < 100) { againing = false; processInput(-1); }
        return !!(winning || window.__won);
      }, m === 'C' ? 'C' : DIRS[m]);
      caps.push({ ...(await capture()), win: won });
    }
    const last = caps[caps.length - 1];
    if (!last.win || caps.some((c) => c.level !== level)) {
      console.error(`${guide} ${num} (${level}): replay did not end on a win (win=${last.win}, level=${last.level})`);
      failed++;
      if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/${level}.json`, JSON.stringify({ moves, caps }));
      continue;
    }
    const frames = caps.map(captureToFrame);
    const data = {
      v: 1,
      src: { repo: sources.repo, commit: sources.commit, level },
      w: last.w,
      h: last.h,
      moves: moves.join(''),
      steps: buildSteps(moves, frames),
      ...packFrames(frames),
    };
    if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/${level}.json`, JSON.stringify({ moves, caps }));
    writeFileSync(`${dir}/${num}.json`, JSON.stringify(data));
    console.log(`${guide} ${num} (${level}): ${moves.length} moves, ${data.steps.length} steps`);
  }
}
await browser.close();
if (failed) { console.error(`${failed} puzzle(s) failed`); process.exit(1); }
