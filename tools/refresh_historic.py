#!/usr/bin/env python3
"""Pull NJ Historic Preservation Office layers for Trenton and match them to Atlas properties.

Sources (public NJDEP GIS, Features/Land MapServer):
  57  Historic Districts  - NHL, National/NJ Register listed, eligible, and locally designated districts
  55  Historic Properties - individually listed / eligible buildings, sites, structures (polygons)
The archaeological site grid (layer 56) is deliberately NOT used: site locations are sensitive.

Output: site/atlas/historic.json  {asOf, source, districts:[...], properties:[...], byId:{atlasId:[[kind,index]]}}
Standard library only, so it runs anywhere (GitHub Actions included).
"""
import json, sys, time, urllib.request, urllib.parse, datetime, os

BASE = 'https://mapsdep.nj.gov/arcgis/rest/services/Features/Land/MapServer/{}/query'
BBOX = '-74.81,40.18,-74.70,40.26'   # Trenton and a margin; matching is done against Atlas points
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, 'site/atlas/props.json')
OUT = os.path.join(ROOT, 'site/atlas/historic.json')

def fetch(layer):
    feats, off = [], 0
    while True:
        q = urllib.parse.urlencode({'where': '1=1', 'geometry': BBOX, 'geometryType': 'esriGeometryEnvelope', 'inSR': 4326,
                                    'spatialRel': 'esriSpatialRelIntersects', 'outFields': '*', 'outSR': 4326,
                                    'returnGeometry': 'true', 'f': 'geojson', 'resultOffset': off, 'resultRecordCount': 1000})
        req = urllib.request.Request(BASE.format(layer) + '?' + q, headers={'User-Agent': 'TrentonForwardAtlas/1.0 (data refresh)'})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(req, timeout=90) as r:
                    d = json.load(r); break
            except Exception as e:
                if attempt == 3: raise
                time.sleep(5 * (attempt + 1))
        if 'error' in d: raise RuntimeError(json.dumps(d['error']))
        fs = d.get('features', [])
        feats += fs
        if len(fs) < 1000 and not d.get('properties', {}).get('exceededTransferLimit'): break
        off += len(fs)
    return feats

def rings(geom):
    if not geom: return []
    if geom['type'] == 'Polygon': return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon': return geom['coordinates']
    return []

def inside_ring(x, y, ring):
    c, j = False, len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]; xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi: c = not c
        j = i
    return c

def contains(polys, x, y):
    for poly in polys:
        if poly and inside_ring(x, y, poly[0]) and not any(inside_ring(x, y, h) for h in poly[1:]): return True
    return False

def bbox(polys):
    xs = [p[0] for poly in polys for ring in poly for p in ring]; ys = [p[1] for poly in polys for ring in poly for p in ring]
    return (min(xs), min(ys), max(xs), max(ys)) if xs else None

def date(ms):
    try: return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).strftime('%Y-%m-%d') if ms else None
    except Exception: return None

def clean(p):
    """Same short schema the app builds live: n name, s status, nr/sr National/NJ Register dates, doe/shpo eligibility, loc local designation, hd district name."""
    out = {'n': (p.get('NAME') or '').strip(), 's': p.get('STATUS') or ''}
    for src, k in (('NRDATE', 'nr'), ('SRDATE', 'sr'), ('DOEDATE', 'doe'), ('SHPODATE', 'shpo'), ('LOCALDATE', 'loc')):
        v = p.get(src)
        if v: out[k] = date(v) if isinstance(v, (int, float)) else v
    if p.get('HD_NAME'): out['hd'] = p['HD_NAME']
    return out

def main():
    rows = json.load(open(PROPS))['rows']
    pts = [(r[0], r[5], r[4]) for r in rows if r[4] and r[5]]   # id, lng, lat
    out = {'asOf': datetime.date.today().isoformat(),
           'source': 'NJDEP Historic Preservation Office GIS (mapsdep.nj.gov Features/Land layers 57 and 55)',
           'credit': 'NJDEP Geographic Information System; the data is not state-authorized for this use and is provided as is.',
           'districts': [], 'properties': [], 'byId': {}, 'counts': {}}
    for layer, kind, key in ((57, 'd', 'districts'), (55, 'p', 'properties')):
        feats = fetch(layer)
        out['counts']['layer%d_features' % layer] = len(feats)
        for f in feats:
            polys = rings(f.get('geometry')); bb = bbox(polys)
            if not bb: continue
            hits = [pid for pid, x, y in pts if bb[0] <= x <= bb[2] and bb[1] <= y <= bb[3] and contains(polys, x, y)]
            if not hits: continue                       # outside Trenton's Atlas properties
            idx = len(out[key]); out[key].append(dict(clean(f.get('properties') or {}), c=len(hits)))
            for pid in hits: out['byId'].setdefault(pid, []).append(kind + str(idx))
    out['counts']['districts'] = len(out['districts']); out['counts']['properties'] = len(out['properties'])
    out['counts']['atlasPropertiesMatched'] = len(out['byId'])
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print(json.dumps(out['counts']))
    print('statuses (districts):', sorted({d.get('STATUS') for d in out['districts']}, key=str))
    print('statuses (properties):', sorted({d.get('STATUS') for d in out['properties']}, key=str))

if __name__ == '__main__':
    main()
