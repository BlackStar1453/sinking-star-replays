// Standalone page: an overworld map of every area (from joric/ootss marker data) and the step-by-step replay player.
import { Player } from './player';

type Area = { id: string; name: string; layer: 'surface' | 'high' | 'low'; pin: [number, number]; points: [number, number][] };
type WorldMap = { bounds: [number, number, number, number]; gold: { code: string; at: [number, number] }[]; areas: Area[] };
type Sources = { guides: Record<string, Record<string, string>> };

const SITE = 'https://sinkingstarwalkthrough.com';
const LAYERS = { surface: 'Overworld', high: 'Antipode High', low: 'Antipode Low' } as const;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;

async function main() {
  const [map, sources, pages] = await Promise.all([
    fetch('data/world-map.json').then((r) => r.json()) as Promise<WorldMap>,
    fetch('data/moves-sources.json').then((r) => r.json()) as Promise<Sources>,
    fetch('data/area-pages.json').then((r) => r.json()) as Promise<Record<string, string>>,
  ]);
  const replays = sources.guides;
  let layer: keyof typeof LAYERS = 'surface';
  let selected: Area | undefined;
  const player = new Player($('#player-slot'), () => { $('#player').hidden = true; });

  const [x0, y0, x1, y1] = map.bounds;
  const W = x1 - x0, H = y1 - y0;
  const X = (x: number) => x - x0, Y = (y: number) => y1 - y;

  function drawMap() {
    const svg = $('#map svg');
    svg.setAttribute('viewBox', `-4 -4 ${W + 8} ${H + 8}`);
    const areas = map.areas.filter((a) => a.layer === layer);
    svg.innerHTML =
      (layer === 'surface' ? map.gold.map((g) => `<g class="gold"><rect x="${X(g.at[0]) - 3}" y="${Y(g.at[1]) - 3}" width="6" height="6" rx="1"/><text x="${X(g.at[0])}" y="${Y(g.at[1]) + 9}">Gold ${g.code}</text></g>`).join('') : '') +
      areas.map((a) => {
        const page = pages[a.id];
        const cls = ['area', page && replays[page] ? 'has-replay' : '', page ? 'has-page' : '', selected?.id === a.id ? 'sel' : ''].join(' ');
        return `<g class="${cls}" data-id="${a.id}" tabindex="0" role="button" aria-label="${esc(a.name)}">` +
          a.points.map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="1.3"/>`).join('') +
          `<text x="${X(a.pin[0])}" y="${Y(a.pin[1])}">${esc(a.name)}</text></g>`;
      }).join('');
    document.querySelectorAll('#layers button').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.layer === layer)));
  }

  function showArea(a: Area, n?: string) {
    selected = a;
    drawMap();
    const page = pages[a.id];
    const levels = page ? replays[page] : undefined;
    $('#area').innerHTML = `<h2>${esc(a.name)}</h2>
      <p class="meta">${LAYERS[a.layer]} · ${a.points.length} puzzle room${a.points.length === 1 ? '' : 's'} on the map</p>
      ${page ? `<p><a class="guide" href="${SITE}/${page}/">Written solutions for ${esc(a.name)} →</a></p>` : '<p class="meta">No guide page for this area yet.</p>'}
      ${levels ? `<p class="meta">Step-by-step replays (${Object.keys(levels).length}):</p><div class="nums">${Object.keys(levels).sort((p, q) => +p - +q).map((k) => `<button type="button" data-n="${k}">${k}</button>`).join('')}</div>` : ''}`;
    if (levels && n && levels[n]) play(page!, n, a.name);
  }

  async function play(page: string, n: string, name: string) {
    $('#player').hidden = false;
    $('#player-title').textContent = `${name} — puzzle ${n}`;
    $('#player-link').setAttribute('href', `${SITE}/${page}/#puzzle-${n}`);
    document.querySelectorAll('#area .nums button').forEach((b) => b.setAttribute('aria-current', String((b as HTMLElement).dataset.n === n)));
    history.replaceState(null, '', `#${selected!.id}/${n}`);
    await player.show(`moves/${page}/${n}.json`);
    $('#player').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  $('#layers').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-layer]') as HTMLElement | null;
    if (b) { layer = b.dataset.layer as typeof layer; drawMap(); }
  });
  const pick = (e: Event) => {
    const g = (e.target as Element).closest('g.area') as SVGGElement | null;
    const a = g && map.areas.find((q) => q.id === g.dataset.id);
    if (a) { showArea(a); history.replaceState(null, '', `#${a.id}`); }
  };
  $('#map svg').addEventListener('click', pick);
  $('#map svg').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter') pick(e); });
  $('#area').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-n]') as HTMLElement | null;
    if (b && selected) play(pages[selected.id], b.dataset.n!, selected.name);
  });

  // Quick list of the areas that have replays.
  const seen = new Set<string>();
  $('#quick').innerHTML = map.areas.filter((a) => replays[pages[a.id]] && !seen.has(pages[a.id]) && !!seen.add(pages[a.id])).map((a) => `<button type="button" data-id="${a.id}">${esc(a.name)} <small>${Object.keys(replays[pages[a.id]]).length}</small></button>`).join('');
  $('#quick').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-id]') as HTMLElement | null;
    const a = b && map.areas.find((q) => q.id === b.dataset.id);
    if (a) { layer = a.layer; showArea(a, '1'); }
  });

  const [id, n] = location.hash.slice(1).split('/');
  const start = map.areas.find((a) => a.id === id) ?? map.areas.find((a) => a.id === 'the-mirror-isles' || a.id === 'mirror-isles');
  drawMap();
  if (start) { layer = start.layer; showArea(start, n ?? (id ? undefined : '1')); }
}
main();
