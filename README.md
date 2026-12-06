# Order of the Sinking Star — interactive map & step-by-step puzzle replays

An open-source toolkit for *Order of the Sinking Star* (Thekla, 2026): an interactive map of every room in the game, move-by-move replays of 102 puzzles, the data behind them, and the code that builds it all. Use the page as it is, take the data for your own guide or tool, or reuse the player.

**Live page:** https://blackstar1453.github.io/sinking-star-replays/
**Full written solutions (11 languages):** https://sinkingstarwalkthrough.com/

## What's in it

| You want… | Use | Where |
|---|---|---|
| A map of where every puzzle room is | The interactive map: Overworld, Antipode High and Antipode Low, hover for area names, zoom, search by area and puzzle number, every room links to its solution | The live page |
| To watch a solution one move at a time | The replay player: 102 puzzles from The Mirror Isles, Heroes of Hauling, Heroes 2: Monsters, Heroes 3: Bard, Druid and Heroes and Water | The live page, under the map |
| Puzzle data for your own project | One JSON file per puzzle: board size, every frame of the solution, the steps in plain terms | `docs/moves/<area>/<puzzle>.json` |
| Room positions and official area names | Every room of the three layers with tile coordinates, grouped by area, plus the six Gold Rooms | `data/world-map.json` |
| Code to turn PuzzleScript solutions into readable steps | Frame packing, move classification (walk, push, pull, sink, swap, reflect, switch…), step merging and text | `lib/moves.mjs` |
| A step-by-step player for your own site | The player component: SVG board, legend, Back / Next, step list | `src/player.ts` + `src/style.css` |

## How to use it

### 1. Link to it or embed it

Link to the live page, or embed it in your own page:

```html
<iframe src="https://blackstar1453.github.io/sinking-star-replays/" width="100%" height="900" style="border:0" loading="lazy" title="Order of the Sinking Star map"></iframe>
```

### 2. Use the puzzle data

GitHub Pages serves every file with open CORS, so you can fetch the data straight from a browser or a script:

```js
const res = await fetch('https://blackstar1453.github.io/sinking-star-replays/moves/mirror-isles-solutions/1.json');
const replay = await res.json();
console.log(replay.moves);   // "RRXLLLLXLLLLLLU"
console.log(replay.steps);   // [{ k: 'walk', d: 'R', n: 2, from: 0, to: 2 }, { k: 'swap', ... }, ...]
```

Areas with replays (folder names under `moves/`): `mirror-isles-solutions` (1–27), `heroes-of-hauling-solutions` (20 puzzles), `heroes-2-monsters-solutions` (1–30), `heroes-3-bard-druid-solutions` (10 puzzles), `heroes-and-water-solutions` (15 puzzles). `data/moves-sources.json` lists every puzzle number and the ootss level it comes from.

**Replay file format**

| Field | Meaning |
|---|---|
| `src` | Where the solution comes from: the ootss repository, commit and level name |
| `w`, `h` | Board size in tiles |
| `moves` | The full solution: `L` `R` `U` `D` move, `X` use the mirror, `C` switch character |
| `steps` | The solution in readable steps. `k` is the kind (walk, goto, push, pull, sink, swap, reflect, switch, lead, transform, revert, trade), `d` the direction, `n` how many moves, `o` the object, `h` the hero, `kill` monsters defeated, `from`/`to` the frame range, `win` on the last step |
| `frames` | The board after every move. Each frame lists cells `[x, y]` (or `[x, y, kind]`) per piece type: `p` active hero, `s` waiting heroes, `g` ghosts, `m` mirrors, `b` boulders, `c` crystals, `o` monsters, `f` fire statues, `x` exits, `wl` walls, `wat` water rows (`~` = water)… Lists that never change (exits, walls, stones) are stored once at the top level |

`unpackFrames()` in `lib/moves.mjs` turns the stored frames back into one full board per move. The full list of keys is documented in that file.

### 3. Use the code

```bash
git clone https://github.com/BlackStar1453/sinking-star-replays
cd sinking-star-replays
npm install
npm test         # 14 tests: the move logic, and a check that every replay ends on a win
npm run build    # builds the page into docs/
npx serve docs   # open http://localhost:3000
```

- **Use the step logic in Node or the browser:** `import { unpackFrames, phases, stepText } from './lib/moves.mjs'`. It has no dependencies.
- **Put the player on your own page:** copy `src/player.ts` and the player rules in `src/style.css` (everything after "Player"). Create it with `new Player(element, onError)`, then call `player.show('<url of a replay json>')`. The English text it shows is the `L` object at the top of `src/player.ts`. Change it there to translate.
- **Host your own copy:** fork the repository, then turn on GitHub Pages (Settings → Pages → branch `main`, folder `/docs`).

### 4. Rebuild the data

All the puzzle data comes from [joric/ootss](https://github.com/joric/ootss), a public-domain PuzzleScript remake of the game. To rebuild it or add more puzzles:

```bash
git clone https://github.com/joric/ootss /tmp/ootss
git -C /tmp/ootss checkout "$(node -p "require('./data/moves-sources.json').commit")"
# Room positions and area names
python3 -I scripts/world-map-extract.py /tmp/ootss/data > data/world-map.json
# Replays: plays each solution in the remake's own engine (headless Chromium) and records every move
PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node scripts/build-moves.mjs /tmp/ootss
```

To add a puzzle, map its number to an ootss level name in `data/moves-sources.json` and run `build-moves.mjs` again. A replay is written only if the solution ends on a win.

`scripts/import-site-map.py <site build>` refreshes the interactive map from a build of sinkingstarwalkthrough.com. Only the maintainers need it.

## How the repository is laid out

```
data/            room positions (world-map.json) and the puzzle → ootss level table (moves-sources.json)
lib/moves.mjs    replay logic, shared by the scripts, the page and the tests
src/             the page: player.ts, app.ts, index.html, style.css, site-map/ (the map, imported from the site)
scripts/         data builders (world-map-extract.py, build-moves.mjs), import-site-map.py, build-page.mjs
docs/            the built page that GitHub Pages serves, including docs/moves/ (the replay files)
test/            node --test unit tests
```

## Known gaps

- ootss doesn't solve every level, so some areas have only some replays: Heroes and Water 15 of 33, Heroes 3 10 of 25, and Heroes of Hauling puzzles 21–22 are missing.
- Mirror Isles puzzle numbers were checked against the game frame by frame. Later areas were matched by their starting pieces, so a number may be off. Please report it.
- There is no game art in this repository. The overworld pictures behind the map are © Thekla, Inc. and load from sinkingstarwalkthrough.com when you view the page. A fork that loads its own copy should check the game's terms first.

## Contributing

Issues and pull requests are welcome: a wrong puzzle number, a missing replay, a translation of the player text, or a bug in the map. Please run `npm test` before you open a pull request.

## Credits and licence

- Level data, solutions, room markers and area names: **[joric/ootss](https://github.com/joric/ootss)** by joric, Unlicense. This project would not exist without it.
- Code: MIT, see `LICENSE`. The generated data in `data/` and `docs/moves/` comes from public-domain sources and is offered under the same terms. Fraunces font: SIL Open Font License.
- *Order of the Sinking Star* is © Thekla, Inc., published by Arc Games. This is a fan project, not affiliated with or endorsed by Thekla or Arc Games.

Made by the Indie Walkthrough crew, who also write [sinkingstarwalkthrough.com](https://sinkingstarwalkthrough.com/).
