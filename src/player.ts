// Step-by-step replay player, ported from the sinkingstarwalkthrough.com puzzle pages.
// Board drawing, legend and step list come from that site's player; this file adds a standalone page around it.
import { phases, stepText, unpackFrames } from '../lib/moves.mjs';

/** English labels (the site ships 11 languages; only English is bundled here). */
export const L = {
    open: "Moves",
    title: "Step-by-step",
    zoom: "Step-by-step solution",
    close: "Close",
    part: "Part {n}",
    legend: { you: "You", wait: "Other Trader", ghost: "Your ghost", mirror: "Mirror", boulder: "Boulder", crystal: "Crystal", block: "Block", pad: "Sunken pad", exit: "Exit", monster: "Monster", statue: "Fire statue", gate: "Crystal gate", door: "Block", plate: "Plate", wall: "Wall", jail: "Jail cell", platform: "Rising platform", plant: "Plant", frozen: "Frozen monster" },
    heroes: { trader: "the other Trader", warrior: "the Warrior", thief: "the Thief", wizard: "Izzy", cleric: "the Cleric", bard: "the Bard", druid: "the Druid" },
    heroNames: { trader: "Trader", warrior: "Warrior", thief: "Thief", wizard: "Izzy", cleric: "Cleric", bard: "Bard", druid: "Druid" },
    who: "{hero}: {step}",
    defeat: "{step}, defeating a monster",
    startTitle: "Start",
    start: "Everyone is at the starting position. Press Next for the first move.",
    stepOf: "Step {i} of {n}",
    next: "Next",
    prev: "Back",
    showAll: "Show all steps",
    hideAll: "Hide the list",
    fullList: "Full step-by-step solution ({n} steps)",
    dirs: { L: "left", R: "right", U: "up", D: "down" },
    tiles: { one: "{n} tile", other: "{n} tiles" },
    objects: { mirror: "mirror", boulder: "boulder", crystal: "crystal", block: "block", monster: "monster", statue: "fire statue", hero: "other hero", plant: "plant" },
    steps: {
      walk: "Walk {dir} {tiles}",
      goto: "Walk to the marked tile",
      push: "Push the {obj} {dir} {tiles}",
      pull: "Pull the {obj} {dir} {tiles}",
      sink: "Push the {obj} {dir} {tiles} into the water",
      lead: "Walk {dir} {tiles}; your song carries the {obj} along",
      transform: "Face {dir}: turn the {obj} into a crystal block",
      revert: "Face {dir}: turn the crystal block back into a {obj}",
      trade: "{hero} swaps places with the {obj}",
      tradeHero: "{hero} swaps places with {other}",
      swap: "Use the mirror: swap with your ghost",
      reflect: "Use the mirror: the {obj} swaps with its ghost",
      switch: "Switch to {hero}",
    },
    toGoal: "{step}. Puzzle solved!",
  };

type Cell = [number, number];
type Tagged = [number, number, string];
type Frame = {
  p?: (Cell | Tagged)[]; s?: (Cell | Tagged)[]; g?: Cell[]; m?: Tagged[]; b?: Cell[]; c?: Cell[]; cg?: Cell[]; u?: Cell[]; k?: Cell[]; t?: Cell[]; x?: Cell[];
  o?: Cell[]; f?: Tagged[]; wl?: Cell[]; pl?: Cell[]; fz?: Cell[]; jl?: Cell[]; dc?: Tagged[]; do?: Tagged[]; pu?: Tagged[]; pd?: Tagged[]; sw?: Tagged[]; md?: Cell[]; sv?: Cell[]; wat: string[]; win?: boolean;
};
type Step = { k: string; d?: string; n: number; o?: string; h?: string; kill?: number; from: number; to: number; win?: boolean };
type Piece = 'you' | 'wait' | 'hero' | 'ghost' | 'mirror' | 'boulder' | 'crystal' | 'block' | 'pad' | 'stone' | 'exit' | 'mark' | 'monster' | 'statue' | 'gate' | 'door' | 'plate' | 'wall' | 'jail' | 'platform' | 'plant' | 'frozen';
/** A legend / icon entry: the piece and its variant (a hero type, a colour, a facing). */
type Glyph = [Piece, string?];
type Replay = { w: number; h: number; steps: Step[]; frames: Frame[]; parts: number[][]; pieces: Glyph[]; hero?: string; viewBox: string };
type Detail = { id: string; name: string; moves?: string; hover?: boolean } | null;

const plural = new Intl.PluralRules(document.documentElement.lang || 'en');
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = 24; // SVG units per tile
const ARROW: Record<string, string> = { L: '←', R: '→', U: '↑', D: '↓' };

// Pictograms, each drawn in a 24-unit cell around (0, 0): a Trader, its ghost, a mirror on its diagonal, a boulder,
// a crystal, a sunken pad, the exit, and the "walk here" mark. Colours come from the .mvp CSS tokens.
const PIC: Record<Piece, (o?: string) => string> = {
  you: () => `<g class="pc pc-you"><circle cx="0" cy="-4.5" r="3.6"/><path d="M-6.5 8C-6.5 1.5-3.5 0 0 0c3.5 0 6.5 1.5 6.5 8Z"/></g>`,
  // A Hauling hero in its colour (warrior red, thief green, Izzy purple, cleric white, bard gold, druid teal).
  hero: (t) => `<g class="pc pc-hero pc-h-${t}"><circle cx="0" cy="-4.5" r="3.6"/><path d="M-6.5 8C-6.5 1.5-3.5 0 0 0c3.5 0 6.5 1.5 6.5 8Z"/></g>`,
  monster: () => `<g class="pc pc-monster"><path d="M-7 7C-8 0-6-5 0-5s8 5 7 12Z"/><path class="hn" d="M-5-3-8-9-2-5M5-3 8-9 2-5"/><circle class="e" cx="-2.5" cy="1" r="1.3"/><circle class="e" cx="2.5" cy="1" r="1.3"/></g>`,
  // A fire statue breathes along its facing: the flame points that way.
  statue: (o) => `<g class="pc pc-statue"><rect x="-7" y="-7" width="14" height="14" rx="3"/><path class="fl" transform="rotate(${{ right: 0, down: 90, left: 180, up: 270 }[o ?? 'right']})" d="M7-4 11.5 0 7 4Z"/></g>`,
  gate: () => `<g class="pc pc-gate"><rect x="-9" y="-9" width="18" height="18" rx="2"/><path d="M-9-3H9M-9 3H9M-3-9V9M3-9V9"/></g>`,
  door: (o) => `<g class="pc pc-door c-${o ?? 'purple'}"><rect x="-9" y="-9" width="18" height="18" rx="3"/></g>`,
  plate: (o) => `<g class="pc pc-plate c-${o ?? 'purple'}"><circle r="7.5"/><circle class="in" r="3"/></g>`,
  wall: () => `<g class="pc pc-wall"><rect x="-10" y="-10" width="20" height="20" rx="3"/></g>`,
  // A platform in the water (Heroes and Water): raised it is floor in its colour; sunk it is water with a dashed edge.
  platform: (o) => `<g class="pc pc-platform c-${o ?? 'purple'}"><rect x="-10" y="-10" width="20" height="20" rx="4"/></g>`,
  plant: () => `<g class="pc pc-plant"><circle cx="-3.5" cy="1" r="5"/><circle cx="3.5" cy="1" r="5"/><circle cx="0" cy="-4" r="5"/><path class="st" d="M0 4V9"/></g>`,
  // A monster the Druid turned into a crystal block: its shape inside a pale block.
  frozen: () => `<g class="pc pc-frozen"><rect x="-9" y="-9" width="18" height="18" rx="3"/><path d="M-6 6C-7 0-5-4 0-4s7 4 6 10Z"/></g>`,
  jail: () => `<g class="pc pc-jail"><rect x="-10" y="-10" width="20" height="20" rx="2"/><path d="M-5-10V10M0-10V10M5-10V10"/></g>`,
  wait: () => `<g class="pc pc-wait"><circle cx="0" cy="-4.5" r="3.6"/><path d="M-6.5 8C-6.5 1.5-3.5 0 0 0c3.5 0 6.5 1.5 6.5 8Z"/></g>`,
  ghost: () => `<g class="pc pc-ghost"><circle cx="0" cy="-4.5" r="3.6"/><path d="M-6.5 8C-6.5 1.5-3.5 0 0 0c3.5 0 6.5 1.5 6.5 8Z"/></g>`,
  mirror: (o) => `<g class="pc pc-mirror" transform="rotate(${o === 'dr' || o === 'ul' ? -45 : 45})"><rect x="-4" y="-9" width="8" height="18" rx="4"/><line x1="-1.2" y1="-5" x2="1.4" y2="4"/></g>`,
  boulder: () => `<g class="pc pc-boulder"><path d="M-8 3C-9-3-5-8 0-8c6 0 9 4 8 10-1 5-5 7-10 6-4 0-6-2-6-5Z"/><path class="hi" d="M-4-3c2-3 6-3 8-1"/></g>`,
  crystal: () => `<g class="pc pc-crystal"><path d="M0-9 7-2 3 9h-6l-4-11Z"/><path class="fc" d="M-7-2h14M0-9-3 9M0-9 3 9"/></g>`,
  block: () => `<g class="pc pc-block"><rect x="-8" y="-8" width="16" height="16" rx="3"/></g>`,
  pad: () => `<g class="pc pc-pad"><rect x="-9" y="-9" width="18" height="18" rx="4"/><path class="w" d="M-5 0q2.5-2.5 5 0t5 0"/></g>`,
  stone: () => `<g class="pc pc-stone"><rect x="-9" y="-9" width="18" height="18" rx="3"/></g>`,
  exit: () => `<g class="pc pc-exit"><circle r="8.5"/><circle class="c" r="3"/></g>`,
  mark: () => `<g class="pc pc-mark"><circle r="9"/><circle class="c" r="2.5"/></g>`,
};
const sym = ([k, o]: Glyph) => `<svg viewBox="-12 -12 24 24" aria-hidden="true">${PIC[k](o)}</svg>`;
const HERO_ORDER = ['warrior', 'thief', 'wizard', 'cleric', 'bard', 'druid'];
const LEGEND: Piece[] = ['you', 'wait', 'hero', 'ghost', 'mirror', 'boulder', 'crystal', 'block', 'monster', 'statue', 'frozen', 'gate', 'door', 'platform', 'plate', 'pad', 'plant', 'wall', 'jail', 'exit'];
/** The piece a step acts on: what its icon shows (the hero who acts, or the object). */
const stepGlyph = (s: Step, d: Replay): Glyph => {
  if (s.k === 'transform' || s.k === 'revert') return ['hero', s.h ?? d.hero];
  if (s.k === 'lead') return ['hero', s.h ?? d.hero]; // the Bard acts; her song does the carrying
  if (s.k === 'trade' || (s.o && s.k !== 'trade')) return s.k === 'trade' ? ['hero', s.h ?? d.hero] : [s.o as Piece, s.o === 'mirror' ? 'dr' : undefined];
  if (s.k === 'swap') return ['ghost'];
  if (s.k === 'goto') return ['mark'];
  if (s.k === 'switch') return s.h ? ['hero', s.h] : ['wait'];
  const h = s.h ?? d.hero;
  return h ? ['hero', h] : ['you'];
};
const glyphLabel = ([k, o]: Glyph) => (k === 'hero' ? L.heroNames[o!] : L.legend[k]);
/** Step text with the direction's arrow glyph in front of the direction word. */
function stepHTML(s: Step) {
  let t = esc(stepText(s, L, (k: number) => plural.select(k)));
  if (s.d) t = t.replace(esc(L.dirs[s.d]), `<b class="mvp-ar">${ARROW[s.d]}</b>${esc(L.dirs[s.d])}`);
  return t;
}

const cache = new Map<string, Promise<Replay>>();
function load(url: string) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((d) => {
      const frames = unpackFrames(d) as Frame[];
      const r: Replay = { w: d.w, h: d.h, steps: d.steps, frames, parts: phases(d.steps), pieces: [], viewBox: '' };
      r.pieces = piecesIn(r);
      r.hero = r.frames[0].p?.[0]?.[2]; // a Hauling puzzle's first hero; undefined for the Trader
      r.viewBox = viewBox(r);
      return r;
    }));
  }
  return cache.get(url)!;
}

// The pieces that ever appear, in legend order; a Hauling puzzle lists its heroes by name instead of "you" / "waiting".
function piecesIn(d: Replay): Glyph[] {
  const has = new Set<Piece>(['exit']);
  const heroes = new Set<string>();
  for (const f of d.frames) {
    for (const q of [...(f.p ?? []), ...(f.s ?? [])]) if (q[2]) heroes.add(q[2]); else has.add(f.s?.includes(q) ? 'wait' : 'you');
    if (f.g?.length) has.add('ghost');
    if (f.m?.length) has.add('mirror');
    if (f.b?.length) has.add('boulder');
    if (f.c?.length) has.add('crystal');
    if (f.u?.length) has.add('block');
    if (f.k?.length) has.add('pad');
    if (f.o?.length) has.add('monster');
    if (f.f?.length) has.add('statue');
    if (f.md?.length) has.add('gate');
    if (f.dc?.length || f.do?.length) has.add('door');
    if (f.pu?.length || f.pd?.length) has.add('platform');
    if (f.sw?.length) has.add('plate');
    if (f.wl?.length) has.add('wall');
    if (f.jl?.length) has.add('jail');
    if (f.pl?.length) has.add('plant');
    if (f.fz?.length) has.add('frozen');
  }
  const color = (k: 'dc' | 'sw' | 'pu' | 'pd') => d.frames.find((f) => f[k]?.length)?.[k]?.[0][2];
  return LEGEND.flatMap((k): Glyph[] =>
    k === 'hero' ? HERO_ORDER.filter((t) => heroes.has(t)).map((t): Glyph => ['hero', t])
      : !has.has(k) ? []
      : [[k, k === 'mirror' ? 'dr' : k === 'statue' ? 'right' : k === 'door' ? color('dc') ?? d.frames.find((f) => f.do?.length)?.do?.[0][2] : k === 'plate' ? color('sw') : k === 'platform' ? color('pu') ?? color('pd') : undefined]]);
}

// The map is cropped to everything that is ever land or occupied (plus one tile of water), so open sea around a
// puzzle does not shrink it.
function viewBox(d: Replay) {
  let x0 = d.w, y0 = d.h, x1 = 0, y1 = 0;
  const take = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const f of d.frames) {
    f.wat.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '~') take(x, y); });
    for (const k of ['p', 's', 'm', 'b', 'c', 'x'] as const) for (const c of f[k] ?? []) take(c[0], c[1]);
  }
  if (x1 < x0) return `0 0 ${d.w * C} ${d.h * C}`;
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(d.w - 1, x1 + 1); y1 = Math.min(d.h - 1, y1 + 1);
  return `${x0 * C} ${y0 * C} ${(x1 - x0 + 1) * C} ${(y1 - y0 + 1) * C}`;
}

const cx = (v: number) => v * C + C / 2;
const at = (k: Piece, x: number, y: number, o?: string) => `<g transform="translate(${cx(x)},${cx(y)})">${PIC[k](o)}</g>`;
const land = (f: Frame) => {
  const isLand = (x: number, y: number) => !!f.wat[y] && !!f.wat[y][x] && f.wat[y][x] !== '~';
  let s = '';
  f.wat.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '~') continue;
      const edge = [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => !isLand(x + dx, y + dy));
      s += `<rect class="mv-ground${(x + y) % 2 ? ' alt' : ''}" x="${x * C + 1}" y="${y * C + 1}" width="${C - 2}" height="${C - 2}" rx="${edge ? 6 : 3}"/>`;
    }
  });
  return s;
};

// The Trader a step moves: the one that left its tile on the first move (another Trader may stand still), then
// followed frame by frame to the nearest Trader, since the frame lists are sorted by position, not by identity.
function moverPath(d: Replay, step: Step, last: number): Cell[] {
  const ps = (j: number) => d.frames[j].p ?? [];
  const next = ps(Math.min(step.from + 1, d.frames.length - 1));
  let cur = ps(step.from).find(([x, y]) => !next.some((q) => q[0] === x && q[1] === y)) ?? ps(step.from)[0];
  if (!cur) return [];
  const path: Cell[] = [cur];
  for (let j = step.from + 1; j <= last; j++) {
    const c: Cell = cur;
    const best = ps(j).reduce<Cell | undefined>((a, q) => (!a || Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) < Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) ? q : a), undefined);
    if (best) { cur = best; path.push(best); }
  }
  return path;
}

export class Player {
  root: HTMLElement;
  url = '';
  data?: Replay;
  i = -1; // index of the last step shown (-1: start)
  part = 0;
  folded = new Set<number>();
  showAll = false;
  timer = 0;
  pending?: Promise<boolean>;
  onFail: () => void;
  constructor(slot: HTMLElement, onFail: () => void) {
    this.root = slot;
    this.onFail = onFail;
    slot.innerHTML = `<div class="mvp" tabindex="0">
      <div class="mvp-main">
        <div class="mvp-board"><svg aria-hidden="true"><g class="mv-land"></g><g class="mv-trail"></g><g class="mv-things"></g></svg></div>
        <div class="mvp-legend"></div>
        <div class="mvp-progress"><div class="mvp-bar"></div><span class="mvp-n"></span></div>
      </div>
      <div class="mvp-side">
        <div class="mvp-cur" aria-live="polite"><p class="mvp-where"></p><p class="mvp-what"><span class="mvp-ic"></span><span class="mvp-t"></span></p></div>
        <div class="mvp-ctl">
          <button type="button" class="mvp-prev" aria-label="${L.prev}">←</button>
          <button type="button" class="mvp-next">${L.next}</button>
        </div>
        <button type="button" class="mvp-toggle" aria-expanded="false">${L.showAll}</button>
        <ol class="mvp-list" hidden></ol>
      </div>
    </div>`;
    // Arrow keys step from anywhere in the dialog, not only while the player box itself has focus.
    (slot.closest('dialog') ?? this.q('.mvp')).addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { this.go(1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { this.go(-1); e.preventDefault(); }
    });
    this.q('.mvp-next').addEventListener('click', () => this.go(1));
    this.q('.mvp-prev').addEventListener('click', () => this.go(-1));
    this.q('.mvp-toggle').addEventListener('click', () => {
      this.showAll = !this.showAll;
      const ol = this.q('.mvp-list');
      ol.hidden = !this.showAll;
      this.q('.mvp-toggle').textContent = this.showAll ? L.hideAll : L.showAll;
      this.q('.mvp-toggle').setAttribute('aria-expanded', String(this.showAll));
      if (this.showAll) this.mark();
    });
    const pick = (e: Event) => {
      const li = (e.target as HTMLElement).closest('li[data-i]') as HTMLElement | null;
      if (li && this.data) { this.set(+li.dataset.i!, true); e.preventDefault(); }
    };
    this.root.querySelector('.mvp-list')?.addEventListener('click', pick);
    this.root.querySelector('.mvp-list')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') pick(e); });
    // Part headers fold and unfold their steps.
    this.root.querySelector('.mvp-list')?.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-p]') as HTMLElement | null;
      if (!b) return;
      const p = +b.dataset.p!;
      if (this.folded.has(p)) this.folded.delete(p); else this.folded.add(p);
      this.mark();
    });
    // Tap a legend entry and its pieces pulse on the map.
    this.root.querySelector('.mvp-legend')?.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-k]') as HTMLElement | null;
      if (!b || reduced) return;
      this.root.querySelectorAll<SVGElement>(`.mv-things .pc-${b.dataset.k}`).forEach((g) => g.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }],
        { duration: 900, easing: 'cubic-bezier(.23,1,.32,1)' }));
    });
    // Tap the map for the next step; swipe right on it to go back.
    let sx: number | null = null;
    const board = this.q('.mvp-board');
    board.addEventListener('pointerdown', (e) => { sx = e.button === 0 ? e.clientX : null; });
    board.addEventListener('pointerup', (e) => {
      if (sx === null || e.button !== 0) return;
      const dx = e.clientX - sx;
      sx = null;
      if (dx > 30) this.go(-1);
      else if (this.data && this.i >= this.data.steps.length - 1) this.set(-1, false);
      else this.go(1);
    });
  }
  q(s: string) { return this.root.querySelector(s) as HTMLElement; }
  /** Resolves true once the replay is on the board (at step 0 for a new puzzle), false when it could not be loaded. */
  async show(url: string): Promise<boolean> {
    if (url === this.url) return !!this.data || this.pending!;
    const pending = this.load(url);
    this.pending = pending;
    return pending;
  }
  async load(url: string): Promise<boolean> {
    this.url = url;
    this.data = undefined;
    clearInterval(this.timer);
    // Clear the previous puzzle so it never shows under the new name while this one loads.
    this.root.querySelectorAll('.mv-land, .mv-trail, .mv-things').forEach((g) => { g.innerHTML = ''; });
    this.root.classList.add('loading');
    try {
      const d = await load(url);
      if (this.url !== url) return false;
      this.data = d;
      this.q('svg').setAttribute('viewBox', d.viewBox);
      this.root.classList.remove('loading');
      this.q('.mvp-bar').innerHTML = d.steps.map((s, j) => `<i class="${j > 0 && d.steps[j - 1].k === 'swap' ? 'p' : ''}"></i>`).join('');
      const legend = this.root.querySelector('.mvp-legend');
      if (legend) legend.innerHTML = d.pieces.map((g) => `<button type="button" data-k="${g[0] === 'hero' ? `h-${g[1]}` : g[0]}">${sym(g)}<span>${glyphLabel(g)}</span></button>`).join('');
      this.part = 0;
      this.folded = new Set(); // every part open; a folded one unfolds when the current step enters it
      this.list();
      this.set(-1, false);
      return true;
    } catch {
      // No replay after all (offline, missing file): forget it so a later visit retries, and let the host hide us.
      cache.delete(url);
      if (this.url === url) this.url = '';
      this.root.classList.remove('loading');
      this.onFail();
      return false;
    }
  }
  // Every step, numbered, under a header per part (a part ends with a swap).
  list() {
    const ol = this.root.querySelector('.mvp-list');
    if (!ol || !this.data) return;
    const d = this.data;
    ol.innerHTML = d.parts.map((part, pi) =>
      (d.parts.length > 1 ? `<li class="mvp-part" data-part="${pi}"><button type="button" data-p="${pi}" aria-expanded="true"><span class="mvp-chev">▾</span>${fill(L.part, { n: pi + 1 })}<span class="mvp-range">${part[0] + 1}–${part[part.length - 1] + 1}</span></button></li>` : '') +
      part.map((i) => `<li data-i="${i}" data-part="${pi}" role="button" tabindex="0"><span class="mvp-no">${i + 1}</span><span class="mvp-ic">${sym(stepGlyph(d.steps[i], d))}</span><span class="mvp-t">${stepHTML(d.steps[i])}</span></li>`).join('')).join('');
    this.mark();
  }
  // Done / current / ahead on the list; ahead steps blur unless "show all steps" is on.
  mark() {
    const ol = this.root.querySelector<HTMLElement>('.mvp-list');
    if (!ol) return;
    ol.querySelectorAll<HTMLElement>('li[data-i]').forEach((li) => {
      const j = +li.dataset.i!;
      li.classList.toggle('cur', j === this.i);
      li.classList.toggle('done', j < this.i);
      li.classList.toggle('ahead', j > this.i);
      li.hidden = this.folded.has(+li.dataset.part!);
    });
    ol.querySelectorAll<HTMLElement>('li.mvp-part').forEach((li) => {
      const p = +li.dataset.part!;
      li.classList.toggle('folded', this.folded.has(p));
      li.classList.toggle('on', p === this.part && this.i >= 0);
      li.querySelector('button')!.setAttribute('aria-expanded', this.folded.has(p) ? 'false' : 'true');
    });
    const c = ol.querySelector<HTMLElement>('li.cur');
    if (c && !ol.hidden) {
      const r = c.getBoundingClientRect(), o = ol.getBoundingClientRect();
      if (r.top < o.top || r.bottom > o.bottom) ol.scrollTop += r.top - o.top - o.height / 3;
    }
  }
  go(d: number) {
    if (!this.data) return;
    const n = this.data.steps.length;
    const i = Math.max(-1, Math.min(n - 1, this.i + d));
    if (i !== this.i) this.set(i, d > 0);
  }
  set(i: number, animate: boolean) {
    const d = this.data!;
    clearInterval(this.timer);
    this.i = i;
    const step = i >= 0 ? d.steps[i] : undefined;
    this.q('.mvp-n').textContent = `${i + 1} / ${d.steps.length}`;
    // The current-state card: where we are and what this step is.
    this.q('.mvp-where').textContent = step ? fill(L.stepOf, { i: i + 1, n: d.steps.length }) : L.startTitle;
    this.q('.mvp-cur .mvp-ic').innerHTML = sym(step ? stepGlyph(step, d) : d.hero ? ['hero', d.hero] : ['you']);
    this.q('.mvp-cur .mvp-t').innerHTML = step ? stepHTML(step) : esc(L.start);
    (this.q('.mvp-prev') as HTMLButtonElement).disabled = i < 0;
    (this.q('.mvp-next') as HTMLButtonElement).disabled = i >= d.steps.length - 1;
    // A button that goes disabled while focused drops focus to the page; keep it in the player so arrow keys still work.
    const active = document.activeElement as HTMLButtonElement | null;
    if (active && active.disabled && this.root.contains(active)) this.q('.mvp').focus({ preventScroll: true });
    this.root.querySelectorAll<HTMLElement>('.mvp-bar i').forEach((e, j) => e.classList.toggle('d', j <= i));
    if (step) {
      this.part = d.parts.findIndex((part) => part.includes(i));
      this.folded.delete(this.part);
    }
    this.mark();
    const end = step ? step.to : 0;
    if (step && animate && !reduced && step.to - step.from > 1) {
      let f = step.from;
      this.draw(f, step);
      this.timer = window.setInterval(() => {
        f++;
        this.draw(f, step);
        if (f >= end) clearInterval(this.timer);
      }, 150);
    } else this.draw(end, step);
  }
  // Board at frame fi; while a step plays, the moving Trader's path is traced and a goto's tile is marked.
  draw(fi: number, step?: Step) {
    const d = this.data!;
    const f = d.frames[fi];
    const onLand = ([x, y]: Cell) => !!f.wat[y] && f.wat[y][x] !== '~';
    this.q('.mv-land').innerHTML = land(f) +
      (f.wl ?? []).map(([x, y]) => `<rect class="mv-wall" x="${x * C}" y="${y * C}" width="${C}" height="${C}" rx="2"/>`).join('') +
      (f.pu ?? []).map(([x, y, c]) => at('platform', x, y, c)).join('') +
      (f.pd ?? []).map(([x, y, c]) => `<g class="mv-sunk">${at('platform', x, y, c)}</g>`).join('') +
      (f.sw ?? []).map(([x, y, c]) => at('plate', x, y, c)).join('') + (f.jl ?? []).map(([x, y]) => at('jail', x, y)).join('') + (f.pl ?? []).map(([x, y]) => at('plant', x, y)).join('') +
      (f.k ?? []).map(([x, y]) => at('pad', x, y)).join('') + (f.t ?? []).map(([x, y]) => at('stone', x, y)).join('') +
      (f.x ?? []).map(([x, y]) => at('exit', x, y)).join('') +
      // A hero who reached an exit leaves the board; a check on the exit shows it.
      (f.sv ?? []).map(([x, y]) => `<path class="mv-saved" d="M${cx(x) - 5} ${cx(y)}l3.5 3.5 7-7.5"/>`).join('');
    let trail = '';
    // Only walking and pushing leave a path; a swap is a jump, and a line across the water would read as a walk.
    if (step && !['swap', 'reflect', 'switch'].includes(step.k)) {
      const pts = moverPath(d, step, fi).map(([x, y]) => `${cx(x)},${cx(y)}`);
      if (pts.length > 1) trail += `<polyline class="mv-path" points="${pts.join(' ')}"/>`;
      const dest = step.k === 'goto' ? moverPath(d, step, step.to).at(-1) : undefined;
      if (dest) trail += at('mark', dest[0], dest[1]);
    }
    this.q('.mv-trail').innerHTML = trail;
    const hero = (q: Cell | Tagged, active: boolean) => {
      const [x, y, t] = q as Tagged;
      if (!t) return at(active ? 'you' : 'wait', x, y);
      // The hero you control wears a ring; the others are dimmed.
      return active ? `<g transform="translate(${cx(x)},${cx(y)})"><circle class="mv-ring" r="11"/>${PIC.hero(t)}</g>` : `<g class="mv-idle">${at('hero', x, y, t)}</g>`;
    };
    this.q('.mv-things').innerHTML =
      (f.dc ?? []).map(([x, y, c]) => at('door', x, y, c)).join('') +
      (f.do ?? []).map(([x, y, c]) => `<g class="mv-open">${at('door', x, y, c)}</g>`).join('') +
      (f.md ?? []).map(([x, y]) => at('gate', x, y)).join('') +
      (f.f ?? []).map(([x, y, o]) => at('statue', x, y, o)).join('') +
      (f.u ?? []).map(([x, y]) => at('block', x, y)).join('') +
      (f.m ?? []).map(([x, y, o]) => at('mirror', x, y, o)).join('') +
      (f.b ?? []).map(([x, y]) => at('boulder', x, y)).join('') +
      (f.c ?? []).map(([x, y]) => at('crystal', x, y)).join('') +
      (f.cg ?? []).filter(onLand).map(([x, y]) => `<g class="ghosted">${at('crystal', x, y)}</g>`).join('') +
      (f.o ?? []).map(([x, y]) => at('monster', x, y)).join('') + (f.fz ?? []).map(([x, y]) => at('frozen', x, y)).join('') +
      (f.g ?? []).filter(onLand).map(([x, y]) => at('ghost', x, y)).join('') +
      (f.s ?? []).map((q) => hero(q, false)).join('') +
      (f.p ?? []).map((q) => hero(q, true)).join('');
  }
}

