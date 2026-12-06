// The replay picker under the site's map: choose an area, then a puzzle, and step through it in the player.
import { Player } from './player';

type Sources = { guides: Record<string, Record<string, string>> };
const SITE = 'https://sinkingstarwalkthrough.com';
const NAMES: Record<string, string> = {
  'mirror-isles-solutions': 'The Mirror Isles',
  'heroes-of-hauling-solutions': 'Heroes of Hauling',
  'heroes-2-monsters-solutions': 'Heroes 2: Monsters',
  'heroes-3-bard-druid-solutions': 'Heroes 3: Bard, Druid',
  'heroes-and-water-solutions': 'Heroes and Water',
};
const $ = (s: string) => document.querySelector(s) as HTMLElement;

async function main() {
  const { guides } = (await fetch('data/moves-sources.json').then((r) => r.json())) as Sources;
  const player = new Player($('#player-slot'), () => { $('#player').hidden = true; });
  const pages = Object.keys(NAMES).filter((p) => guides[p]);
  let page = pages[0];

  const nums = () => Object.keys(guides[page]).sort((a, b) => +a - +b);
  function pickArea(p: string, n?: string) {
    page = p;
    document.querySelectorAll('#quick button').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.p === p)));
    $('#nums').innerHTML = nums().map((k) => `<button type="button" data-n="${k}">${k}</button>`).join('');
    play(n && guides[p][n] ? n : nums()[0]);
  }
  async function play(n: string) {
    $('#player').hidden = false;
    $('#player-title').textContent = `${NAMES[page]}: puzzle ${n}`;
    $('#player-link').setAttribute('href', `${SITE}/${page}/#puzzle-${n}`);
    document.querySelectorAll('#nums button').forEach((b) => b.setAttribute('aria-current', String((b as HTMLElement).dataset.n === n)));
    await player.show(`moves/${page}/${n}.json`);
  }

  $('#quick').innerHTML = pages.map((p) => `<button type="button" data-p="${p}">${NAMES[p]} <small>${Object.keys(guides[p]).length}</small></button>`).join('');
  $('#quick').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-p]') as HTMLElement | null;
    if (b) pickArea(b.dataset.p!);
  });
  $('#nums').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button[data-n]') as HTMLElement | null;
    if (b) play(b.dataset.n!);
  });
  pickArea(page);
}
main();
