#!/usr/bin/env python3
"""Building footprints for the 3D model view. Output: site/atlas/buildings.json

Footprints  OpenStreetMap buildings (ODbL; credit "© OpenStreetMap contributors"), one Overpass query for Trenton.
Parcels     NJ OGIS cadastral parcels (Trenton City, Mercer) to tie each building to an Atlas property.
Height      In order: OSM height tag, OSM building:levels, Atlas stories from the 2026 tax list, else one story
            (flagged as assumed). As footprints and stories improve, the model improves with them.

Compact format: b = [[heightMeters, heightSource, atlasId, [dx1, dy1, dx2, dy2, ...]], ...]
dx/dy are integer millionths of a degree from 'origin'. heightSource: 0 OSM height, 1 OSM levels, 2 tax-list stories, 3 assumed.
"""
import json, os, re, sys, time, datetime, urllib.request, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refresh_layers import features, polys, inring, ROOT, UA

PROPS = os.path.join(ROOT, 'site/atlas/props.json')
OUT = os.path.join(ROOT, 'site/atlas/buildings.json')
S, W, N, E = 40.180, -74.820, 40.260, -74.700
OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
STORY = 3.6
CELL = 0.002

def overpass():
    q = '[out:json][timeout:240];(way["building"](%f,%f,%f,%f);relation["building"]["type"="multipolygon"](%f,%f,%f,%f););out geom tags;' % (S, W, N, E, S, W, N, E)
    last = None
    for url in OVERPASS:
        for attempt in range(2):
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers=UA)
                with urllib.request.urlopen(req, timeout=300) as r:
                    return json.load(r)['elements']
            except Exception as e:
                last = e; time.sleep(20)
    raise RuntimeError('Overpass unavailable: %s' % last)

def num(v):
    m = re.match(r'^\s*([\d.]+)', str(v or ''))
    return float(m.group(1)) if m else None

def main():
    rows = json.load(open(PROPS))['rows']
    by_pin = {}
    for r in rows:
        if r[0].startswith('NJP') and r[2] is not None and r[3] is not None:
            by_pin.setdefault('1111_%s_%s' % (r[2], r[3]), r)

    els = overpass(); print('osm buildings', len(els))
    parcels = []
    try:
        for f in features('https://maps.nj.gov/arcgis/rest/services/Framework/Cadastral/MapServer/0', 'PAMS_PIN', "MUN_NAME='TRENTON CITY' AND COUNTY='MERCER'", box=False):
            ps = polys(f.get('geometry'))
            xs = [c[0] for p in ps for ring in p for c in ring]; ys = [c[1] for p in ps for ring in p for c in ring]
            if xs: parcels.append(((f.get('properties') or {}).get('PAMS_PIN'), ps, min(xs), min(ys), max(xs), max(ys)))
        print('parcels', len(parcels))
    except Exception as e:
        print('parcels FAILED', e)
    G = {}
    for i, p in enumerate(parcels):
        for gx in range(int(p[2] // CELL), int(p[4] // CELL) + 1):
            for gy in range(int(p[3] // CELL), int(p[5] // CELL) + 1):
                G.setdefault((gx, gy), []).append(i)

    def parcel_at(x, y):
        for i in G.get((int(x // CELL), int(y // CELL)), ()):
            pin, ps, x0, y0, x1, y1 = parcels[i]
            if x0 <= x <= x1 and y0 <= y <= y1 and any(p and inring(x, y, p[0]) and not any(inring(x, y, h) for h in p[1:]) for p in ps):
                return pin
        return None

    ox, oy = W, S
    out, src_n, linked = [], [0, 0, 0, 0], 0
    for el in els:
        if el['type'] == 'way':
            ring = [(g['lon'], g['lat']) for g in el.get('geometry', [])]
        else:
            outer = [m for m in el.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
            ring = [(g['lon'], g['lat']) for g in outer[0]['geometry']] if outer else []
        if len(ring) < 4: continue
        if ring[0] == ring[-1]: ring = ring[:-1]
        cx = sum(p[0] for p in ring) / len(ring); cy = sum(p[1] for p in ring) / len(ring)
        pin = parcel_at(cx, cy) if parcels else None
        if parcels and not pin: continue          # outside Trenton (or on a street)
        row = by_pin.get(pin) if pin else None
        t = el.get('tags') or {}
        h, src = num(t.get('height')), 0
        if not h:
            lv = num(t.get('building:levels'))
            if lv: h, src = lv * STORY + 1, 1
        if not h and row and row[11]: h, src = float(row[11]) * STORY + 1, 2
        if not h: h, src = STORY + 1, 3
        h = round(min(max(h, 3), 160), 1)
        src_n[src] += 1
        aid = row[0] if row else ''
        if aid: linked += 1
        flat = []
        for x, y in ring: flat += [round((x - ox) * 1e6), round((y - oy) * 1e6)]
        out.append([h, src, aid, flat])
    data = {'asOf': datetime.date.today().isoformat(),
            'source': 'OpenStreetMap buildings (© OpenStreetMap contributors, ODbL); heights from OSM tags or the 2026 NJ tax list (stories); parcels NJ OGIS',
            'fields': ['height_m', 'height_source', 'atlas_id', 'ring_e6'], 'heightSources': ['OSM height', 'OSM levels', 'Tax-list stories', 'Assumed one story'],
            'origin': [ox, oy], 'scale': 1e6, 'b': out,
            'counts': {'buildings': len(out), 'linkedToAtlas': linked, 'byHeightSource': src_n}}
    if not out: raise SystemExit('no buildings: keeping the previous file')
    json.dump(data, open(OUT, 'w'), separators=(',', ':'))
    print(json.dumps(data['counts']))

if __name__ == '__main__':
    main()
