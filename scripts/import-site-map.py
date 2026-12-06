#!/usr/bin/env python3
"""Copy the interactive overworld map from a build of sinkingstarwalkthrough.com into src/site-map/.

Usage: python3 -I scripts/import-site-map.py <site dist dir>

The map (markup, CSS, script, room data) is the site's own home page tool. Links are made absolute so every area
and room opens its solution on sinkingstarwalkthrough.com. The background pictures of the game's overworld are NOT
copied: the page loads them from the site (IMG_BASE), so this repository ships no game art.
"""
import re
import shutil
import sys
from pathlib import Path

SITE = 'https://sinkingstarwalkthrough.com'
dist = Path(sys.argv[1])
root = Path(__file__).resolve().parent.parent
out = root / 'src' / 'site-map'
if out.exists():
    shutil.rmtree(out)
(out / 'home-map').mkdir(parents=True)
(out / 'quickfind').mkdir()

html = (dist / 'index.html').read_text()
main = html[html.index('<main'):html.index('</main>') + len('</main>')]
# Drop inline scripts (ad loaders) and the ad units; the map's own script is loaded separately.
main = re.sub(r'<script>.*?</script>', '', main, flags=re.S)
main = re.sub(r'<aside class="hx-rail">.*?</aside>', '', main, flags=re.S)
main = re.sub(r'<div class="hx-adm">.*?</ins></div></div>', '', main, flags=re.S)
main = re.sub(r'<div class="ad-rail">.*?</ins></div>', '', main, flags=re.S)
assert 'adsbygoogle' not in main, 'an ad unit is left in the map'
# Our own title and intro (the site's text stays on the site), and no long text section under the map.
main = re.sub(r'<h1>.*?</h1>', '<h1>Order of the Sinking Star interactive map</h1>', main, count=1, flags=re.S)
main = re.sub(r'<p class="hx-intro">.*?</p>', '<p class="hx-intro">Every room of the overworld, Antipode High and Antipode Low. Hover or tap an area, zoom in, and each room opens its solution. Step-by-step replays are <a href="#replays">below the map</a>.</p>', main, count=1, flags=re.S)
main = re.sub(r'<section class="hx-more">.*?</section>', '', main, flags=re.S)
main = '<div class="shell no-rail">' + main + '</div>'
main = re.sub(r'(src|data-src|data-hi)="/img/', r'\1="{{IMG_BASE}}/img/', main)
main = re.sub(r'href="/', f'href="{SITE}/', main)
main = main.replace('&quot;/', f'&quot;{SITE}/')
(out / 'map.html').write_text(main)

css = [m for m in re.findall(r'<link rel="stylesheet" href="(/_astro/[^"]+\.css)"', html)]
(out / 'site.css').write_text('\n'.join((dist / c.lstrip('/')).read_text() for c in css).replace('url(/fonts/', 'url(fonts/'))
# Fraunces is under the SIL Open Font License, so the font file ships with the page.
(out / 'fonts').mkdir()
shutil.copy(dist / 'fonts' / 'fraunces-latin.woff2', out / 'fonts' / 'fraunces-latin.woff2')

entry = re.search(r'<script type="module" src="(/_astro/HomeTool[^"]+\.js)"', html).group(1)
todo, seen = [entry.lstrip('/')], set()
while todo:
    f = todo.pop()
    if f in seen:
        continue
    seen.add(f)
    js = (dist / f).read_text()
    for dep in re.findall(r'from"\./([^"]+\.js)"', js) + re.findall(r'import\("\./([^"]+\.js)"\)', js):
        todo.append(f'_astro/{dep}')
    js = js.replace('`/home-map/', '`./site-map/home-map/').replace('`/quickfind/', '`./site-map/quickfind/')
    (out / Path(f).name).write_text(js)
(out / 'entry.txt').write_text(Path(entry).name)

for f in ['en.json', 'regions.json']:
    shutil.copy(dist / 'home-map' / f, out / 'home-map' / f)
qf = (dist / 'quickfind' / 'en.json').read_text()
(out / 'quickfind' / 'en.json').write_text(re.sub(r'"/(?=[a-z0-9#?])', f'"{SITE}/', qf))
print('copied', sorted(seen))
