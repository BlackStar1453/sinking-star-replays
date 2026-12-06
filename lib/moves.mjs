// Move-by-move replays for the step-by-step player (built by scripts/build-moves.mjs, shown by
// src/components/MovesPlayer.astro). Plain JS so the build script, the browser and tests/moves.test.mjs share it.

/** "RDRXL3R3" -> ['R','D','R','X','L','L','L','R','R','R'] (the remake stores solutions run-length encoded). */
export const unpack = (s) => s.replace(/([A-Z])(\d+)/g, (_, l, n) => l.repeat(+n)).split('');

const sortCells = (a) => a.slice().sort((p, q) => p[1] - q[1] || p[0] - q[0]);
const key = (v) => JSON.stringify(v ?? []);

// Remake object name -> hero. The Trader (Mirror Isles) stays untyped in the data ([x, y]); the Hauling heroes carry
// their type ([x, y, 'warrior']), which names them in the steps when a puzzle has more than one.
const HEROES = { fighter: 'warrior', thief: 'thief', wizard: 'wizard', priest: 'cleric', bard: 'bard', druid: 'druid' };

/**
 * One engine capture -> one frame.
 * p: active heroes, s: waiting heroes, g: Trader ghosts, m: mirrors [x, y, facing], b: boulders, c: crystals,
 * cg: crystal ghosts, u: mundane blocks, k: sunken pads (anything that sank into the water), t: stones, x: exits,
 * o: monsters (goblins), f: fire statues [x, y, facing], wl: walls, dc / do: closed / open coloured blocks [x, y, colour],
 * sw: plates [x, y, colour], md: monster gates, sv: heroes already on an exit,
 * wat: water rows ('~' water, '.' anything else). Empty lists are left out.
 */
export function captureToFrame(cap) {
  const o = cap.objects;
  const get = (re) => sortCells(Object.entries(o).filter(([k]) => re.test(k)).flatMap(([, v]) => v));
  // Cells of the objects matching re, each tagged with what the name's match group says (a hero type, a colour...).
  const tagged = (re, tag) => sortCells(Object.entries(o).flatMap(([k, v]) => { const m = k.match(re); return m ? v.map(([x, y]) => [x, y, tag(m)]) : []; }));
  const heroes = (prefix) => sortCells([
    ...(o[`${prefix}mirrorguy`] ?? []),
    ...tagged(new RegExp(`^${prefix}(${Object.keys(HEROES).join('|')})$`), (m) => HEROES[m[1]]),
  ]);
  // A door over the basement is a platform in the water (Heroes and Water): closed = sunk, so the tile is water;
  // open = raised, so it is floor. Plain doors stay doors.
  const basement = new Set((o.basement ?? []).map(([x, y]) => `${x},${y}`));
  const onBasement = ([x, y]) => basement.has(`${x},${y}`);
  const closed = tagged(/^(yellow|purple|blue|green)door$/, (m) => m[1]);
  const open = tagged(/^(yellow|purple|blue|green)open$/, (m) => m[1]);
  const sunk = closed.filter(onBasement);
  const water = new Set([...(o.hole ?? []), ...(o.water ?? []), ...sunk].map(([x, y]) => `${x},${y}`));
  const f = {
    p: heroes(''),
    s: heroes('s'),
    g: get(/^s?mirrorguyreflection$/),
    m: sortCells(Object.entries(o).filter(([k]) => /^mirror(ul|ur|dl|dr)$/.test(k)).flatMap(([k, v]) => v.map(([x, y]) => [x, y, k.slice(6)]))),
    b: get(/^normalcrate$/),
    c: get(/^(reflectablecrate|crate)$/),
    o: get(/^goblin$/),
    f: tagged(/^dragon(left|right|up|down)$/, (m) => m[1]),
    wl: get(/^wall$/),
    pl: get(/^bush$/),
    fz: get(/^frozen(goblin|dragon(left|right|up|down))$/),
    jl: get(/^jail$/), // a hero on a jail cell cannot walk; only a swap gets it out
    dc: closed.filter((c) => !onBasement(c)),
    do: open.filter((c) => !onBasement(c)),
    pd: sunk,
    pu: open.filter(onBasement),
    sw: tagged(/^(yellow|purple|blue|green)switch$/, (m) => m[1]),
    md: get(/^monsterdoor$/),
    sv: get(/^saved$/),
    cg: get(/^cratereflection$/),
    u: get(/^mundane$/),
    k: get(/inhole$/),
    t: get(/^stone$/),
    x: get(/^(target|goal)$/),
    wat: Array.from({ length: cap.h }, (_, y) => Array.from({ length: cap.w }, (_, x) => (water.has(`${x},${y}`) ? '~' : '.')).join('')),
  };
  if (cap.win) f.win = true;
  for (const k of Object.keys(f)) if (Array.isArray(f[k]) && !f[k].length) delete f[k];
  return f;
}

// Lists that never change in most puzzles; packFrames stores them once at the top when they really don't.
const STATIC = ['t', 'x', 'wl', 'sw', 'jl', 'pl'];

/** Frames as stored: lists that never move (stones, exits, walls, plates) once at the top, water only where it changes. */
export function packFrames(frames) {
  const [first] = frames;
  const fixed = STATIC.filter((k) => frames.every((f) => key(f[k]) === key(first[k])));
  if (!fixed.includes('t') || !fixed.includes('x')) throw new Error('stones or exits moved');
  let wat;
  const out = frames.map((f) => {
    const { wat: w, ...rest } = f;
    for (const k of fixed) delete rest[k];
    if (key(w) !== key(wat)) { wat = w; rest.wat = w; }
    return rest;
  });
  const top = {};
  for (const k of fixed) if (first[k]) top[k] = first[k];
  return { ...top, frames: out };
}

/** The reverse of packFrames: fixed lists back on every frame, water carried forward from the last frame that had it. */
export function unpackFrames(packed) {
  let wat;
  const top = Object.fromEntries(STATIC.filter((k) => packed[k]).map((k) => [k, packed[k]]));
  return packed.frames.map((f) => {
    if (f.wat) wat = f.wat;
    return { ...top, ...f, wat };
  });
}

const OBJ = { m: 'mirror', b: 'boulder', c: 'crystal', u: 'block' };
const STEP = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };
const cells = (list) => (list ?? []).map(([x, y]) => `${x},${y}`).sort().join(' ');
const at = (list, [x, y]) => (list ?? []).some((q) => q[0] === x && q[1] === y);
const gone = (from, to) => (from ?? []).find((q) => !at(to, q)); // a cell of `from` that is empty in `to`

/**
 * What one move did: { k: walk|push|pull|sink|lead|transform|revert|trade|swap|reflect|switch, o?: mirror|boulder|crystal|block|monster|statue|hero|plant,
 * kill?: monsters defeated, h?: the hero switched to, w?: the hero Izzy traded places with }.
 */
export function classify(move, a, b) {
  if (move === 'C') {
    const h = b.p?.[0]?.[2];
    return h ? { k: 'switch', h } : { k: 'switch' };
  }
  const moved = (t) => cells(a[t]) !== cells(b[t]);
  const players = moved('p') || moved('s');
  if (move === 'X') {
    // Using the mirror: if no Trader moved, it was an object that swapped with its ghost.
    const obj = !players && ['c', 'b', 'm'].find((t) => moved(t));
    return obj ? { k: 'reflect', o: OBJ[obj] } : { k: 'swap' };
  }
  const monsters = (f) => (f.o?.length ?? 0) + (f.f?.length ?? 0);
  const kill = Math.max(0, monsters(a) - monsters(b));
  const withKill = (r) => (kill ? { ...r, kill } : r);
  // The Druid stays put and changes what is next to her: a plant or a monster becomes a crystal block (a hero turns
  // to stone), and a block she made turns back.
  const actor = a.p?.[0];
  if (actor?.[2] === 'druid' && STEP[move] && !moved('p')) {
    const n = [actor[0] + STEP[move][0], actor[1] + STEP[move][1]];
    const what = (f) => (at(f.pl, n) ? 'plant' : at(f.c, n) ? 'crystal' : at(f.o, n) || at(f.f, n) ? 'monster'
      : at(f.fz, n) ? 'frozen' : at(f.s, n) ? 'hero' : at(f.wl, n) ? 'wall' : undefined);
    const was = what(a), now = what(b);
    if (was === 'plant' && now === 'crystal') return { k: 'transform', o: 'plant' };
    if (was === 'crystal' && now === 'plant') return { k: 'revert', o: 'plant' };
    if (was === 'monster' && now === 'frozen') return { k: 'transform', o: 'monster' };
    if (was === 'frozen' && now === 'monster') return { k: 'revert', o: 'monster' };
    if (was === 'hero' && now === 'wall') return { k: 'transform', o: 'hero' };
  }
  // The hero that moved: the active one that left its tile, and where it went.
  const from = gone(a.p, b.p);
  const to = gone(b.p, a.p);
  // Izzy swaps places with what is in line, next to her or further: she lands where the thing was, and the thing lands
  // on the tile she left (a pull differs: the thing was behind the hero, not where it went).
  if (from && to) {
    const t = ['c', 'o', 'b', 'm'].find((k) => at(a[k], to) && at(b[k], from) && !at(a[k], from));
    if (t) return withKill({ k: 'trade', o: t === 'o' ? 'monster' : OBJ[t] });
    const other = (a.s ?? []).find((q) => q[0] === to[0] && q[1] === to[1]);
    if (other && at(b.s, from)) return other[2] ? { k: 'trade', w: other[2] } : { k: 'trade' };
  }
  // The Bard's song moves what is around her the way she walks: crystals (sunk ones too), monsters, other heroes.
  if (from && to && from[2] === 'bard') {
    const led = [['c', 'crystal'], ['k', 'crystal'], ['o', 'monster'], ['f', 'statue'], ['s', 'hero']].find(([t]) => moved(t));
    if (led) return withKill({ k: 'lead', o: led[1] });
  }
  const changed = Object.keys(OBJ).find((t) => moved(t));
  if (!changed) return withKill({ k: 'walk' });
  const sank = (b.k?.length ?? 0) > (a.k?.length ?? 0) && (b[changed]?.length ?? 0) < (a[changed]?.length ?? 0);
  // The Thief pulls: the object moves into the tile the hero just left.
  const landed = gone(b[changed], a[changed]);
  if (!sank && from && landed && landed[0] === from[0] && landed[1] === from[1]) return withKill({ k: 'pull', o: OBJ[changed] });
  return withKill({ k: sank ? 'sink' : 'push', o: OBJ[changed] });
}

/**
 * Moves + the frames around them -> the instructions the player shows. Consecutive moves of the same kind, direction
 * and object merge into one step: { k, d?, n, o?, from, to, win? } where frames[from]..frames[to] is the step.
 * Swaps, reflections and switches are never merged.
 */
export function buildSteps(moves, frames) {
  if (frames.length !== moves.length + 1) throw new Error(`${moves.length} moves but ${frames.length} frames`);
  // A puzzle with heroes of more than one type names the hero on every step ("Warrior: walk right 2 tiles").
  const types = new Set(frames.flatMap((f) => [...(f.p ?? []), ...(f.s ?? [])].map((q) => q[2]).filter(Boolean)));
  const named = types.size > 1;
  const steps = [];
  moves.forEach((m, i) => {
    const c = classify(m, frames[i], frames[i + 1]);
    const dir = /[LRUD]/.test(m) ? m : undefined;
    // Who acts: the hero switched to; else, in a puzzle with several heroes (or for a swap, which needs a subject), the mover.
    const h = c.k === 'switch' ? c.h : named || c.k === 'trade' ? frames[i].p?.[0]?.[2] : undefined;
    const last = steps[steps.length - 1];
    const mergeable = (c.k === 'walk' || c.k === 'push' || c.k === 'pull' || c.k === 'lead') && !c.kill && last && !last.kill &&
      last.k === c.k && last.d === dir && last.o === c.o && last.h === h;
    if (mergeable) { last.n++; last.to = i + 1; }
    else steps.push({ k: c.k, ...(dir && { d: dir }), n: 1, ...(c.o && { o: c.o }), ...(c.w && { w: c.w }), ...(c.kill && { kill: c.kill }), ...(h && { h }), from: i, to: i + 1 });
  });
  const merged = mergeSteps(steps);
  if (frames[frames.length - 1].win) merged[merged.length - 1].win = true;
  return merged;
}

/**
 * Second pass that keeps the list readable: a push straight into the water becomes one sink step ("push the boulder
 * up 3 tiles into the water"), and walking that turns corners between two actions becomes one goto step ("walk to the
 * marked tile"), since the map shows the path better than "down 1, right 1, up 1" does.
 */
function mergeSteps(steps) {
  const out = [];
  for (const s of steps) {
    const last = out[out.length - 1];
    if (last && s.k === 'sink' && last.k === 'push' && last.d === s.d && last.o === s.o && !last.kill) {
      Object.assign(last, { k: 'sink', n: last.n + s.n, to: s.to });
    } else if (last && s.k === 'walk' && (last.k === 'walk' || last.k === 'goto') && !s.kill && !last.kill && last.h === s.h) {
      Object.assign(last, { k: 'goto', n: last.n + s.n, to: s.to });
      delete last.d;
    } else out.push({ ...s });
  }
  return out;
}

/** Steps grouped into phases: each phase ends with a swap (the moment the board changes most). */
export function phases(steps) {
  const out = [];
  let cur = [];
  steps.forEach((s, i) => {
    cur.push(i);
    if (s.k === 'swap') { out.push(cur); cur = []; }
  });
  if (cur.length) out.push(cur);
  return out;
}

/**
 * One step as text, from the language's `moves` bundle (see src/i18n/types.ts). `plural` picks the tile word for n.
 * @param {{ k: string, d?: string, n: number, o?: string, win?: boolean }} step
 */
export function stepText(step, L, plural = (n) => (n === 1 ? 'one' : 'other')) {
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const tiles = fill(L.tiles[plural(step.n)] ?? L.tiles.other, { n: step.n });
  const hero = step.k === 'switch' ? L.heroes?.[step.h ?? 'trader'] : L.heroNames?.[step.h];
  const v = { dir: step.d ? L.dirs[step.d] : '', n: step.n, tiles, obj: step.o ? L.objects[step.o] : '', hero: hero ?? '' };
  // Izzy trading places with another hero: {other} with an article where the language wants one, {otherName} bare.
  const tmpl = step.k === 'trade' && step.w ? L.steps.tradeHero : L.steps[step.k];
  if (step.w) Object.assign(v, { other: L.heroes?.[step.w] ?? '', otherName: L.heroNames?.[step.w] ?? '' });
  let text = fill(tmpl, v);
  if (step.kill && L.defeat) text = fill(L.defeat, { step: text });
  if (step.h && step.k !== 'switch' && step.k !== 'trade' && L.who) text = fill(L.who, { hero: L.heroNames[step.h], step: text });
  if (step.win) text = fill(L.toGoal, { step: text });
  return text;
}
