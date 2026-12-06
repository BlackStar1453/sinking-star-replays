#!/usr/bin/env python3
"""Build src/data/world-map.json (the /map/ page's data) from joric/ootss (Unlicense, public domain).

Usage: python3 -I scripts/world-map-extract.py <ootss data dir> > data/world-map.json
The dir holds markers.json, wt.txt and en.json (data/Localization/en.json) from https://github.com/joric/ootss.
Only plain JSON / CSV is read; nothing from there is executed.

- Every Level_Entry is one room on the overworld; wt.txt names its official area (level id -> area slug).
- Area_Pin features are where the game prints each area's name; en.json gives the official English name.
- Layer: Area_Pin prefix area_g_ (surface, stage 1), area_s_ (Antipode High, sky), area_u_ (Antipode Low, under);
  rooms on another layer than their area's pin are dropped (a few long highways cross layers).
- The six worlds_collide_* rooms are the Gold Rooms (one per pair of worlds); they are listed apart.
Coordinates are game tiles: x grows east, y grows north.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

src = Path(sys.argv[1])
markers = json.loads((src / 'markers.json').read_text())['features']
en = json.loads((src / 'en.json').read_text())
wt = {}
for line in (src / 'wt.txt').read_text().splitlines():
    p = line.strip().split(',')
    if len(p) == 3:
        wt[p[0]] = p[1]

slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
layer_of_z = lambda z: 'surface' if abs(z) < 5 else 'high' if z > 0 else 'low'
PREFIX = {'g': 'surface', 's': 'high', 'u': 'low'}
GOLD = {
    'worlds_collide_heroes_and_mirrors_v3': 'HxM', 'worlds_collide_mirrors_and_stones_v2': 'MxS',
    'worlds_collide_heroes_and_promesst_v4': 'HxB', 'worlds_collide_ps': 'SxB',
    'worlds_collide_heroes_and_stones': 'HxS', 'worlds_collide_alt': 'MxB',
}

pins = {}
for f in markers:
    p = f['properties']
    if p['type'] != 'Area_Pin':
        continue
    key = p['entity_properties'].get('local_area_name')
    if not key or key not in en:
        continue
    x, y, _z = f['geometry']['coordinates']
    pins[slug(en[key])] = {'name': en[key], 'layer': PREFIX[key.split('_')[1]], 'pin': [round(x), round(y)]}

points = defaultdict(list)
gold = []
for f in markers:
    p = f['properties']
    if p['type'] != 'Level_Entry':
        continue
    x, y, z = f['geometry']['coordinates']
    if p['name'] in GOLD:
        gold.append({'code': GOLD[p['name']], 'at': [round(x), round(y)]})
        continue
    area = wt.get(p['name'])
    if area:
        points[area].append((round(x), round(y), layer_of_z(z)))

areas = []
for a in sorted(set(points) | set(pins)):
    pts = points.get(a, [])
    info = pins.get(a)
    layer = info['layer'] if info else Counter(l for *_, l in pts).most_common(1)[0][0]
    kept = sorted({(x, y) for x, y, l in pts if l == layer})
    if not kept and not info:
        continue
    areas.append({
        'id': a,
        'name': info['name'] if info else a.replace('-', ' ').title(),
        'layer': layer,
        'pin': info['pin'] if info else None,
        'points': [list(p) for p in kept],
    })

xs = [p[0] for a in areas for p in a['points'] + ([a['pin']] if a['pin'] else [])]
ys = [p[1] for a in areas for p in a['points'] + ([a['pin']] if a['pin'] else [])]
json.dump({
    'source': 'https://github.com/joric/ootss (Unlicense): data/markers.json, data/wt.txt, data/Localization/en.json',
    'bounds': [min(xs), min(ys), max(xs), max(ys)],
    'gold': sorted(gold, key=lambda g: g['code']),
    'areas': areas,
}, sys.stdout, separators=(',', ':'))
sys.stdout.write('\n')
