# Order of the Sinking Star — puzzle map & step-by-step replays

An interactive overworld map of every area in *Order of the Sinking Star* (Thekla, 2026), and move-by-move replays of 102 puzzles that you can step through one move at a time.

**Live demo:** https://blackstar1453.github.io/sinking-star-replays/

- **Interactive map.** The overworld map from sinkingstarwalkthrough.com's home page: all three layers (Overworld, Antipode High, Antipode Low), hover an area to see its name and room count, zoom in, and every room links to its solution. Search by area name and puzzle number.
- **Replay player.** For Heroes of Hauling, Heroes 2: Monsters, Heroes 3: Bard, Druid, Heroes and Water and The Mirror Isles: a schematic board, a legend of the pieces, and one step at a time ("Push the boulder right 2 tiles", "Use the mirror: swap with your ghost"). Arrow keys, tap or swipe to step.

Full written solutions for every area, in 11 languages, are on **[Sinking Star Walkthrough](https://sinkingstarwalkthrough.com/)**, which this player was built for.

## How it works

| Part | What it does |
|---|---|
| `scripts/import-site-map.py` | Copies the map (markup, CSS, script, room data) from a build of the site into `src/site-map/`, makes its links absolute and strips ads. The overworld pictures are not copied: the page loads them from sinkingstarwalkthrough.com. |
| `scripts/world-map-extract.py` | Reads `markers.json`, `wt.txt` and `Localization/en.json` from [joric/ootss](https://github.com/joric/ootss) and writes `data/world-map.json`: each area's rooms, its label position and its layer. |
| `scripts/build-moves.mjs` | Runs each puzzle's solution through the ootss PuzzleScript engine in headless Chromium, captures the board after every move and writes `docs/moves/<guide>/<puzzle>.json`. `data/moves-sources.json` pins the ootss commit and maps puzzle numbers to ootss levels. |
| `lib/moves.mjs` | Turns raw engine captures into compact frames, classifies each move (walk, push, pull, sink, swap, reflect, switch, lead, transform…) and merges them into readable steps. Shared by the build script, the browser and the tests. |
| `src/player.ts` | The replay player: SVG pictograms for every piece, the board, the legend, the step list. |
| `src/app.ts` | The area / puzzle picker under the map. |
| `scripts/build-page.mjs` | Assembles `docs/`: the map, the replay section, the bundled script. `IMG_BASE` sets where the overworld pictures load from. |

No game art ships in this repository. The overworld pictures behind the map are © Thekla, Inc. and load from sinkingstarwalkthrough.com at view time; the replay boards are redrawn from tile coordinates.

## Run it

```bash
npm install
npm run build   # bundles src/ into docs/ (GitHub Pages serves docs/)
npm test        # unit tests for lib/moves.mjs and a check of every replay in docs/moves/
npx serve docs  # open http://localhost:3000
```

Rebuilding the data needs a checkout of joric/ootss at the pinned commit:

```bash
git clone https://github.com/joric/ootss /tmp/ootss
git -C /tmp/ootss checkout "$(node -p "require('./data/moves-sources.json').commit")"
python3 -I scripts/world-map-extract.py /tmp/ootss/data > data/world-map.json
PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node scripts/build-moves.mjs /tmp/ootss
```

## Known gaps

- ootss does not solve every level, so Heroes and Water (15 of 33) and Heroes 3 (10 of 25) only have some replays, and Heroes of Hauling puzzles 21–22 have none. See the note in `data/moves-sources.json`.
- Mirror Isles puzzle numbers were checked against the game frame by frame; later areas were matched by starting pieces. Corrections welcome as issues or pull requests.

## Credits and licence

- Level data, map markers, area names and solutions: **[joric/ootss](https://github.com/joric/ootss)** by joric, released under the Unlicense. This project would not exist without it.
- Code in this repository: MIT, see `LICENSE`. The generated data in `data/` and `docs/moves/` is derived from public-domain sources and is offered under the same terms.
- *Order of the Sinking Star* is © Thekla, Inc., published by Arc Games. This is a fan project, not affiliated with or endorsed by Thekla or Arc Games.

Made by the Indie Walkthrough crew.
