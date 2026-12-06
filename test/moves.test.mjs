import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { buildSteps, classify, packFrames, phases, stepText, unpack, unpackFrames } from '../lib/moves.mjs';

const EN = {
  dirs: { L: 'left', R: 'right', U: 'up', D: 'down' },
  tiles: { one: '{n} tile', other: '{n} tiles' },
  objects: { mirror: 'mirror', boulder: 'boulder', crystal: 'crystal', block: 'block' },
  steps: {
    walk: 'Walk {dir} {tiles}',
    push: 'Push the {obj} {dir} {tiles}',
    sink: 'Push the {obj} {dir} {tiles} into the water',
    goto: 'Walk to the marked tile ({n} moves)',
    swap: 'Use the mirror: swap with your ghost',
    reflect: 'Use the mirror: reflect the {obj}',
    switch: 'Switch to the other Trader',
  },
  toGoal: '{step} to the exit',
};

test('unpack expands run-length solutions', () => {
  assert.deepEqual(unpack('RDRXL3R3'), ['R', 'D', 'R', 'X', 'L', 'L', 'L', 'R', 'R', 'R']);
  assert.deepEqual(unpack('CU2'), ['C', 'U', 'U']);
});

test('classify: walk, push, sink, swap, reflect, switch', () => {
  const f = (o) => ({ p: [[1, 1]], m: [[3, 1, 'dr']], ...o });
  assert.deepEqual(classify('R', f(), f({ p: [[2, 1]] })), { k: 'walk' });
  assert.deepEqual(classify('R', f(), f({ p: [[2, 1]], m: [[4, 1, 'dr']] })), { k: 'push', o: 'mirror' });
  assert.deepEqual(classify('R', f({ b: [[2, 1]] }), f({ p: [[2, 1]] , k: [[3, 1]] })), { k: 'sink', o: 'boulder' });
  assert.deepEqual(classify('X', f(), f({ p: [[5, 5]] })), { k: 'swap' });
  assert.deepEqual(classify('X', f({ c: [[2, 2]] }), f({ c: [[6, 6]] })), { k: 'reflect', o: 'crystal' });
  assert.deepEqual(classify('C', f({ s: [[9, 9]] }), f({ p: [[9, 9]], s: [[1, 1]] })), { k: 'switch' });
});

test('buildSteps merges runs of the same walk or push, never swaps', () => {
  const frames = [[0, 0], [1, 0], [2, 0], [5, 5], [5, 4]].map((p) => ({ p: [p] }));
  frames[4].win = true;
  const steps = buildSteps(['R', 'R', 'X', 'U'], frames);
  assert.deepEqual(steps.map((s) => [s.k, s.d, s.n, s.from, s.to]), [['walk', 'R', 2, 0, 2], ['swap', undefined, 1, 2, 3], ['walk', 'U', 1, 3, 4]]);
  assert.equal(steps[2].win, true);
  assert.deepEqual(phases(steps), [[0, 1], [2]]);
});

test('buildSteps turns corner-walking into one goto and a push into the water into one sink', () => {
  const at = (x, y, o = {}) => ({ p: [[x, y]], ...o });
  const frames = [at(0, 0, { b: [[2, 1]] }), at(0, 1, { b: [[2, 1]] }), at(1, 1, { b: [[2, 1]] }), at(2, 1, { b: [[3, 1]] }), at(3, 1, { k: [[4, 1]] })];
  const steps = buildSteps(['D', 'R', 'R', 'R'], frames);
  assert.deepEqual(steps.map((s) => [s.k, s.d, s.n, s.o, s.from, s.to]), [['goto', undefined, 2, undefined, 0, 2], ['sink', 'R', 2, 'boulder', 2, 4]]);
});

test('stepText fills the templates', () => {
  assert.equal(stepText({ k: 'walk', d: 'D', n: 5 }, EN), 'Walk down 5 tiles');
  assert.equal(stepText({ k: 'push', d: 'L', n: 1, o: 'mirror' }, EN), 'Push the mirror left 1 tile');
  assert.equal(stepText({ k: 'walk', d: 'R', n: 2, win: true }, EN), 'Walk right 2 tiles to the exit');
  assert.equal(stepText({ k: 'reflect', n: 1, o: 'crystal' }, EN), 'Use the mirror: reflect the crystal');
});

test('packFrames keeps water only where it changes and round-trips', () => {
  const frames = [
    { p: [[0, 0]], t: [[3, 3]], x: [[4, 4]], wat: ['~.'] },
    { p: [[1, 0]], t: [[3, 3]], x: [[4, 4]], wat: ['~.'] },
    { p: [[1, 0]], t: [[3, 3]], x: [[4, 4]], wat: ['..'] },
  ];
  const packed = packFrames(frames);
  assert.deepEqual(packed.frames.map((f) => !!f.wat), [true, false, true]);
  assert.deepEqual(unpackFrames(packed), frames);
});

// The built replays (docs/moves) must each end on a win, and their steps must cover every move exactly once.
const dir = new URL('../docs/moves/', import.meta.url);
const files = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.json')) : [];
test('built replays are complete and end on a win', { skip: !files.length && 'no built replays' }, () => {
  for (const f of files) {
    const d = JSON.parse(readFileSync(new URL(String(f), dir), 'utf8'));
    const moves = unpack(d.moves);
    assert.equal(d.frames.length, moves.length + 1, `${f}: frames`);
    assert.equal(d.frames.at(-1).win, true, `${f}: win`);
    assert.equal(d.steps.reduce((n, s) => n + (s.to - s.from), 0), moves.length, `${f}: steps cover moves`);
    d.steps.forEach((s, i) => assert.equal(s.from, i ? d.steps[i - 1].to : 0, `${f}: step ${i} contiguous`));
    assert.ok(d.frames[0].wat, `${f}: first frame has water`);
  }
});

// Heroes areas: typed heroes ([x, y, type]), crystals (crate), goblins / fire statues, walls.
const HL = {
  ...EN,
  objects: { ...EN.objects, monster: 'monster' },
  heroes: { trader: 'the other Trader', warrior: 'the Warrior', thief: 'the Thief', wizard: 'Izzy', cleric: 'the Cleric', bard: 'the Bard', druid: 'the Druid' },
  heroNames: { trader: 'Trader', warrior: 'Warrior', thief: 'Thief', wizard: 'Izzy', cleric: 'Cleric', bard: 'Bard', druid: 'Druid' },
  steps: { ...EN.steps, switch: 'Switch to {hero}', pull: 'Pull the {obj} {dir} {tiles}', trade: '{hero} swaps places with the {obj}' },
  who: '{hero}: {step}',
  defeat: '{step}, defeating a monster',
};

test('heroes: pull, swap places, defeat and switch are told apart', () => {
  const f = (o) => ({ p: [[2, 2, 'thief']], s: [[9, 9, 'wizard']], ...o });
  // Thief walks right and the crystal behind it follows: a pull.
  assert.deepEqual(classify('R', f({ c: [[1, 2]] }), f({ p: [[3, 2, 'thief']], c: [[2, 2]] })), { k: 'pull', o: 'crystal' });
  // Crystal ahead moves: a push; a goblin it hits disappears: defeated.
  assert.deepEqual(classify('R', f({ c: [[3, 2]], o: [[4, 2]] }), f({ p: [[3, 2, 'thief']], c: [[4, 2]] })), { k: 'push', o: 'crystal', kill: 1 });
  // Izzy jumps to where the crystal was and the crystal lands where Izzy stood: swap places.
  const w = (o) => ({ p: [[2, 2, 'wizard']], ...o });
  assert.deepEqual(classify('R', w({ c: [[5, 2]] }), w({ p: [[5, 2, 'wizard']], c: [[2, 2]] })), { k: 'trade', o: 'crystal' });
  assert.deepEqual(classify('R', w({ o: [[5, 2]] }), w({ p: [[5, 2, 'wizard']], o: [[2, 2]] })), { k: 'trade', o: 'monster' });
  // C makes the waiting hero active: switch, naming who.
  assert.deepEqual(classify('C', f(), { p: [[9, 9, 'wizard']], s: [[2, 2, 'thief']] }), { k: 'switch', h: 'wizard' });
});

test('heroes: steps name the hero when a puzzle has several, and kills never merge', () => {
  const frames = [
    { p: [[0, 0, 'warrior']], s: [[5, 5, 'thief']] },
    { p: [[1, 0, 'warrior']], s: [[5, 5, 'thief']] },
    { p: [[2, 0, 'warrior']], s: [[5, 5, 'thief']], c: [[3, 0]] },
    { p: [[5, 5, 'thief']], s: [[2, 0, 'warrior']], c: [[3, 0]] },
  ];
  frames[0].c = [[3, 0]]; frames[1].c = [[3, 0]];
  const steps = buildSteps(['R', 'R', 'C'], frames);
  assert.deepEqual(steps.map((s) => [s.k, s.n, s.h]), [['walk', 2, 'warrior'], ['switch', 1, 'thief']]);
  assert.equal(stepText(steps[0], HL), 'Warrior: Walk right 2 tiles');
  assert.equal(stepText(steps[1], HL), 'Switch to the Thief');
  assert.equal(stepText({ k: 'push', d: 'R', n: 1, o: 'crystal', kill: 1, h: 'warrior' }, HL), 'Warrior: Push the crystal right 1 tile, defeating a monster');
  // Mirror Isles data has untyped Traders: no name prefix, switch says "the other Trader".
  assert.equal(stepText({ k: 'switch', n: 1 }, HL), 'Switch to the other Trader');
});

test('heroes: jail cells are read and kept once at the top', async () => {
  const { captureToFrame } = await import('../lib/moves.mjs');
  const cap = (p) => ({ w: 3, h: 1, objects: { wizard: [p], jail: [[2, 0]], goal: [[1, 0]] } });
  const frames = [captureToFrame(cap([0, 0])), captureToFrame(cap([1, 0]))];
  assert.deepEqual(frames[0].jl, [[2, 0]]);
  const packed = packFrames(frames);
  assert.deepEqual(packed.jl, [[2, 0]]);
  assert.equal(packed.frames[0].jl, undefined);
});

test('heroes: Izzy swapping with the crystal or hero right next to her is a swap, not a pull or a walk', () => {
  const w = (o) => ({ p: [[2, 2, 'wizard']], ...o });
  // The crystal was on the tile Izzy moved onto, and lands where she stood.
  assert.deepEqual(classify('R', w({ c: [[3, 2]] }), w({ p: [[3, 2, 'wizard']], c: [[2, 2]] })), { k: 'trade', o: 'crystal' });
  // The Thief's real pull: the crystal was behind, not where the hero went.
  const t = (o) => ({ p: [[2, 2, 'thief']], ...o });
  assert.deepEqual(classify('R', t({ c: [[1, 2]] }), t({ p: [[3, 2, 'thief']], c: [[2, 2]] })), { k: 'pull', o: 'crystal' });
  // Izzy and the waiting Warrior trade places, near or far.
  assert.deepEqual(classify('U', w({ s: [[2, 1, 'warrior']] }), { p: [[2, 1, 'wizard']], s: [[2, 2, 'warrior']] }), { k: 'trade', w: 'warrior' });
  assert.deepEqual(classify('U', w({ s: [[2, 0, 'warrior']] }), { p: [[2, 0, 'wizard']], s: [[2, 2, 'warrior']] }), { k: 'trade', w: 'warrior' });
  const L = { ...HL, steps: { ...HL.steps, tradeHero: '{hero} swaps places with {other}' } };
  assert.equal(stepText({ k: 'trade', n: 1, h: 'wizard', w: 'warrior' }, L), 'Izzy swaps places with the Warrior');
});

test('heroes: what the Bard\'s song carries along is a lead step, and leads merge like walks', () => {
  const b = (x, o) => ({ p: [[x, 0, 'bard']], ...o });
  assert.deepEqual(classify('R', b(2, { k: [[0, 0]] }), b(3, { k: [[1, 0]] })), { k: 'lead', o: 'crystal' });
  assert.deepEqual(classify('R', b(2, { c: [[0, 1]] }), b(3, { c: [[1, 1]] })), { k: 'lead', o: 'crystal' });
  assert.deepEqual(classify('R', b(2, { o: [[2, 2]] }), b(3, { o: [[3, 2]] })), { k: 'lead', o: 'monster' });
  assert.deepEqual(classify('R', b(2, { s: [[2, 1, 'warrior']] }), b(3, { s: [[3, 1, 'warrior']] })), { k: 'lead', o: 'hero' });
  assert.deepEqual(classify('R', b(2), b(3)), { k: 'walk' });
  const frames = [0, 1, 2].map((x) => b(x + 2, { k: [[x, 0]] }));
  const steps = buildSteps(['R', 'R'], frames);
  assert.deepEqual(steps.map((s) => [s.k, s.n, s.o]), [['lead', 2, 'crystal']]);
  const L = { ...HL, steps: { ...HL.steps, lead: 'Walk {dir} {tiles}; your song carries the {obj} along' } };
  assert.equal(stepText(steps[0], L), 'Walk right 2 tiles; your song carries the crystal along');
});

test('heroes: a door over the basement is a platform in the water: closed = sunk (water), open = raised', async () => {
  const { captureToFrame } = await import('../lib/moves.mjs');
  const f = captureToFrame({ w: 4, h: 1, objects: {
    fighter: [[0, 0]], basement: [[1, 0], [2, 0]], yellowdoor: [[1, 0], [3, 0]], yellowopen: [[2, 0]], goal: [[3, 0]],
  } });
  assert.deepEqual(f.dc, [[3, 0, 'yellow']]);
  assert.equal(f.do, undefined);
  assert.deepEqual(f.pd, [[1, 0, 'yellow']]);
  assert.deepEqual(f.pu, [[2, 0, 'yellow']]);
  assert.deepEqual(f.wat, ['.~..']);
});

test('heroes: the Druid turns the thing next to her into a crystal block and back, without moving', async () => {
  const { captureToFrame } = await import('../lib/moves.mjs');
  const d = (o) => ({ p: [[2, 2, 'druid']], ...o });
  assert.deepEqual(classify('R', d({ pl: [[3, 2]] }), d({ c: [[3, 2]] })), { k: 'transform', o: 'plant' });
  assert.deepEqual(classify('U', d({ c: [[2, 1]] }), d({ pl: [[2, 1]] })), { k: 'revert', o: 'plant' });
  assert.deepEqual(classify('L', d({ o: [[1, 2]] }), d({ fz: [[1, 2]] })), { k: 'transform', o: 'monster' });
  assert.deepEqual(classify('L', d({ fz: [[1, 2]] }), d({ o: [[1, 2]] })), { k: 'revert', o: 'monster' });
  assert.deepEqual(classify('D', d({ s: [[2, 3, 'thief']] }), d({ wl: [[2, 3]] })), { k: 'transform', o: 'hero' });
  // Plants are their own list, not walls; frozen monsters too.
  const f = captureToFrame({ w: 3, h: 1, objects: { druid: [[0, 0]], bush: [[1, 0]], wall: [[2, 0]], frozengoblin: [[2, 0]], goal: [[0, 0]] } });
  assert.deepEqual([f.pl, f.wl, f.fz], [[[1, 0]], [[2, 0]], [[2, 0]]]);
  const L = { ...HL, objects: { ...HL.objects, plant: 'plant', hero: 'other hero' }, steps: { ...HL.steps, transform: 'Face {dir}: turn the {obj} into a crystal block', revert: 'Face {dir}: turn the crystal block back into a {obj}' } };
  assert.equal(stepText({ k: 'transform', d: 'R', n: 1, o: 'plant', h: 'druid' }, L), 'Druid: Face right: turn the plant into a crystal block');
});
