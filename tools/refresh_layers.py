#!/usr/bin/env python3
"""Public layers that commercial property platforms use, matched to Atlas properties. Output: site/atlas/layers.json

Zoning          Trenton 2023 Land Development Ordinance districts (MAP_CLASS), mapped by the City's planning consultant
                services3.arcgis.com/mx9aZ2XW5KF811jv .../Trenton_Proposed_Zoning/FeatureServer/0
Redevelopment   Trenton redevelopment areas with land-use designations (Area_Name, LandUse)
                services.arcgis.com/4Ko8f1mCWFLyY4NV .../Trenton_Redevelopment_Areas_(with_Land_Use_Designations)/FeatureServer/0
Opportunity     2018 Qualified Opportunity Zones (HUD, 2010 tracts; end Dec 31, 2028) and the 2027 list (NJ DCA nominations, all designated by Treasury Nov 2026; 2020 tracts; effective Jan 1, 2027)
Tracts          2020 census tracts (TIGERweb) + ACS 5-year demographics (api.census.gov)
Contamination   NJDEP Known Contaminated Sites List (updated daily). Site names are kept only for businesses/agencies, never people.
Permits         NJ DCA construction permits reported by Trenton (data.nj.gov w9se-dmra), by block and lot
Code violations Not published by the City of Trenton; the app says so. (Schema is ready in docs/atlas-integration.)
"""
import json, os, re, time, datetime, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, 'site/atlas/props.json')
OUT = os.path.join(ROOT, 'site/atlas/layers.json')
UA = {'User-Agent': 'TrentonForwardAtlas/1.0 (data refresh)'}
BOX = '-74.82,40.18,-74.70,40.26'
OZ2_NOMINATED = {'34021000100', '34021000800', '34021000900', '34021001000', '34021001101', '34021001700', '34021002100'}  # 2027 list: NJ DCA nominations, all designated by Treasury (Nov 2026), effective Jan 1, 2027
LOG = []

def get(url, tries=4):
    for a in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return json.load(r)
        except Exception as e:
            if a == tries - 1: raise
            time.sleep(4 * (a + 1))

def features(layer, fields='*', where='1=1', box=True):
    out, off = [], 0
    while True:
        p = {'where': where, 'outFields': fields, 'outSR': 4326, 'returnGeometry': 'true', 'f': 'geojson', 'resultOffset': off, 'resultRecordCount': 1000}
        if box: p.update({'geometry': BOX, 'geometryType': 'esriGeometryEnvelope', 'inSR': 4326, 'spatialRel': 'esriSpatialRelIntersects'})
        d = get(layer + '/query?' + urllib.parse.urlencode(p))
        if 'error' in d: raise RuntimeError(json.dumps(d['error'])[:300])
        fs = d.get('features', []); out += fs
        if len(fs) < 1000 and not (d.get('properties') or {}).get('exceededTransferLimit'): break
        off += len(fs)
    return out

def polys(g):
    if not g: return []
    return [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []

def inring(x, y, R):
    c, j = False, len(R) - 1
    for i in range(len(R)):
        xi, yi = R[i][0], R[i][1]; xj, yj = R[j][0], R[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi: c = not c
        j = i
    return c

CELL = 0.002   # grid cell (~200 m) so each polygon only tests the properties near it
GRID = {}
def grid(pts):
    if not GRID:
        for pt in pts: GRID.setdefault((int(pt[1] // CELL), int(pt[2] // CELL)), []).append(pt)
    return GRID

def assign(feats, pts, key, label):
    """Point-in-polygon: give each Atlas property the attributes of the polygon that contains it."""
    hit = 0; G = grid(pts)
    for f in feats:
        ps = polys(f.get('geometry'))
        xs = [c[0] for p in ps for r in p for c in r]; ys = [c[1] for p in ps for r in p for c in r]
        if not xs: continue
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys); val = label(f.get('properties') or {})
        if val is None: continue
        near = [pt for gx in range(int(x0 // CELL), int(x1 // CELL) + 1) for gy in range(int(y0 // CELL), int(y1 // CELL) + 1) for pt in G.get((gx, gy), ())]
        for pid, x, y, rec in near:
            if key in rec or not (x0 <= x <= x1 and y0 <= y <= y1): continue
            if any(p and inring(x, y, p[0]) and not any(inring(x, y, h) for h in p[1:]) for p in ps): rec[key] = val; hit += 1
    return hit

def step(name, fn):
    try:
        n = fn(); LOG.append({'layer': name, 'ok': True, 'matched': n}); print(name, 'ok', n)
    except Exception as e:
        LOG.append({'layer': name, 'ok': False, 'error': str(e)[:200]}); print(name, 'FAILED', e)

PERSON = re.compile(r'^[A-Z][A-Z\'\-]+,?\s+[A-Z][A-Z\'\-]+(\s+[A-Z]\.?)?$')
ORG = re.compile(r'\b(INC|LLC|L\.L\.C|CORP|CO\b|COMPANY|LP|LTD|BANK|STATION|SERVICE|CITY|COUNTY|STATE|AUTHORITY|SCHOOL|HOSPITAL|CHURCH|NJ\s|DEPT|DEPARTMENT|TRANSIT|RAIL|PLANT|FACILITY|FORMER|PROPERTY|PROPERTIES|ASSOC|PARTNERS|INDUSTR|MFG|MANUFACTUR|TERMINAL|OIL|GAS|SUNOCO|EXXON|MOBIL|SHELL|GETTY|LUKOIL|CITGO|AUTO|CLEANERS|POTTERY|STEEL|WORKS|CENTER|PLAZA|BUILDING|MILL|ROEBLING|HOUSING|APARTMENTS|UST|SITE)\b')

def main():
    rows = json.load(open(PROPS))['rows']
    recs = {r[0]: {} for r in rows if r[4] and r[5]}
    pts = [(r[0], r[5], r[4], recs[r[0]]) for r in rows if r[0] in recs]
    out = {'asOf': datetime.date.today().isoformat(), 'tracts': {}, 'city': {}, 'sites': [], 'byId': recs, 'log': LOG}

    step('zoning', lambda: assign(features('https://services3.arcgis.com/mx9aZ2XW5KF811jv/arcgis/rest/services/Trenton_Proposed_Zoning/FeatureServer/0', 'MAP_CLASS'),
                                  pts, 'z', lambda a: (a.get('MAP_CLASS') or '').strip() or None))
    step('redevelopment', lambda: assign(features('https://services.arcgis.com/4Ko8f1mCWFLyY4NV/arcgis/rest/services/Trenton_Redevelopment_Areas_(with_Land_Use_Designations)/FeatureServer/0', 'Area_Name,LandUse'),
                                         pts, 'rd', lambda a: [(a.get('Area_Name') or '').strip(), (a.get('LandUse') or '').strip()] if (a.get('Area_Name') or '').strip() else None))
    step('opportunity zones (current)', lambda: assign(features('https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Opportunity_Zones/FeatureServer/13', 'GEOID10', "STATE='34' AND COUNTY='021'", box=False),
                                                       pts, 'oz', lambda a: a.get('GEOID10')))
    def flood():
        # FEMA National Flood Hazard Layer, as NJDEP publishes it (FEMA's own server asks robots not to query it)
        fs = features('https://mapsdep.nj.gov/arcgis/rest/services/Features/Hydrography/MapServer/43', 'FLD_ZONE,ZONE_SUBTY')
        def zone(a):
            z = (a.get('FLD_ZONE') or '').strip().upper(); sub = (a.get('ZONE_SUBTY') or '').upper()
            if re.match(r'^(A|AE|AH|AO|AR|A99|V|VE)$', z): return z + (' floodway' if 'FLOODWAY' in sub else '')
            if '0.2' in sub: return '0.2% (500-year)'
            return None   # minimal flood hazard is not a flood zone
        n = assign(fs, pts, 'fz', zone)
        json.dump({'asOf': datetime.date.today().isoformat(), 'source': 'FEMA National Flood Hazard Layer via NJDEP',
                   'sourceUrl': 'https://mapsdep.nj.gov/arcgis/rest/services/Features/Hydrography/MapServer/43',
                   'byId': {pid: rec['fz'] for pid, x, y, rec in pts if rec.get('fz')}},
                  open(os.path.join(os.path.dirname(OUT), 'flood.json'), 'w'), separators=(',', ':'))
        return n
    step('flood zones (FEMA via NJDEP)', flood)
    tr_layer = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0'
    step('census tracts', lambda: assign(features(tr_layer, 'GEOID,NAME', "STATE='34' AND COUNTY='021'", box=False), pts, 't', lambda a: a.get('GEOID')))
    for pid, x, y, rec in pts:
        if rec.get('t') in OZ2_NOMINATED: rec['oz2'] = 1

    def acs():
        V = {'B01003_001E': 'pop', 'B19013_001E': 'income', 'B01002_001E': 'age', 'B25003_001E': 'occ', 'B25003_002E': 'own', 'B25002_001E': 'units', 'B25002_003E': 'vacant',
             'B25064_001E': 'rent', 'B25077_001E': 'value', 'B17001_001E': 'povU', 'B17001_002E': 'pov', 'B23025_003E': 'lf', 'B23025_005E': 'unemp'}
        errs = []
        for yr in (datetime.date.today().year - 2, datetime.date.today().year - 3, datetime.date.today().year - 4):
            try:
                base = 'https://api.census.gov/data/%d/acs/acs5?get=NAME,%s' % (yr, ','.join(V)) + ('&key=' + os.environ['CENSUS_API_KEY'] if os.environ.get('CENSUS_API_KEY') else '')
                T = get(base + '&for=tract:*&in=state:34%20county:021', tries=2); C = get(base + '&for=place:74000&in=state:34', tries=2)
            except Exception as e:
                errs.append('%d: %s' % (yr, str(e)[:80])); continue
            def conv(row, head):
                d = dict(zip(head, row)); o = {'name': d['NAME']}
                for k, v in V.items():
                    try: n = float(d[k]); o[v] = None if n < 0 else n
                    except Exception: o[v] = None
                pct = lambda a, b: round(100 * o[a] / o[b], 1) if o.get(a) is not None and o.get(b) else None
                return {'name': o['name'].split(';')[0], 'pop': o['pop'], 'income': o['income'], 'age': o['age'], 'rent': o['rent'], 'value': o['value'],
                        'ownerPct': pct('own', 'occ'), 'vacantPct': pct('vacant', 'units'), 'povertyPct': pct('pov', 'povU'), 'unempPct': pct('unemp', 'lf')}
            out['tracts'] = {r[-3] + r[-2] + r[-1]: conv(r, T[0]) for r in T[1:]}
            out['city'] = conv(C[1], C[0]); out['acsYear'] = '%d-%d ACS 5-year' % (yr - 4, yr)
            return len(out['tracts'])
        raise RuntimeError('ACS not available: ' + '; '.join(errs))
    step('demographics (ACS)', acs)

    def kcs():
        fs = features('https://mapsdep.nj.gov/arcgis/rest/services/Features/Environmental_NJEMS/MapServer/0', 'SITE_ID,PI_NAME,PI_NUMBER,STATUS,REM_LEVEL,CEA_STATUS,DN_STATUS,EC_STATUS,NPL_STATUS,STATUS_DT,MUNIC,CATEGORY',
                      "MUNIC LIKE 'TRENTON%'")
        import math
        def d(a, b, c, e): return 6371000 * math.hypot(math.radians(e - b) * math.cos(math.radians(a)), math.radians(c - a))
        n = 0
        for f in fs:
            a = f.get('properties') or {}; g = f.get('geometry') or {}
            if g.get('type') != 'Point': continue
            lng, lat = g['coordinates'][:2]
            nm = (a.get('PI_NAME') or '').strip().upper()
            name = nm.title() if (ORG.search(nm) and not PERSON.match(nm)) else None   # never keep a person's name
            dt = a.get('STATUS_DT'); dt = datetime.datetime.fromtimestamp(dt / 1000, datetime.timezone.utc).date().isoformat() if isinstance(dt, (int, float)) else None
            i = len(out['sites'])
            out['sites'].append({k: v for k, v in {'id': a.get('SITE_ID'), 'pi': a.get('PI_NUMBER'), 'name': name, 'status': a.get('STATUS'), 'level': a.get('REM_LEVEL'),
                                                   'cea': a.get('CEA_STATUS'), 'deed': a.get('DN_STATUS'), 'eng': a.get('EC_STATUS'), 'npl': a.get('NPL_STATUS'), 'date': dt,
                                                   'lat': round(lat, 6), 'lng': round(lng, 6)}.items() if v not in (None, '', ' ')})
            best = None
            G = grid(pts); cx, cy = int(lng // CELL), int(lat // CELL)
            for pid, x, y, rec in [pt for gx in range(cx - 2, cx + 3) for gy in range(cy - 2, cy + 3) for pt in G.get((gx, gy), ())]:
                if abs(x - lng) > 0.003 or abs(y - lat) > 0.003: continue
                dd = d(lat, lng, y, x)
                if dd <= 250: rec.setdefault('kn', []).append(i)
                if dd <= 40 and (best is None or dd < best[0]): best = (dd, rec)
            if best: best[1].setdefault('ks', []).append(i); n += 1
        for rec in recs.values():
            if 'kn' in rec: rec['kn'] = len(rec['kn'])   # keep only the count of nearby sites
        return n
    step('contaminated sites (NJDEP KCSL)', kcs)

    # More State and federal environmental records, each its own step so one failing never blocks the rest.
    # Stored per property as short codes in 'ev' (the app explains each one; it never calls a property contaminated).
    NJ = 'https://mapsdep.nj.gov/arcgis/rest/services/Features/'
    EPA = 'https://geopub.epa.gov/ArcGIS/rest/services/EMEF/efpoints/MapServer/'
    import math
    def _d(a, b, c, e): return 6371000 * math.hypot(math.radians(e - b) * math.cos(math.radians(a)), math.radians(c - a))
    def tag(rec, code):
        ev = rec.setdefault('ev', [])
        if code not in ev: ev.append(code)
    def points(code, url, reach=40):
        def run():
            G = grid(pts); n = 0
            for f in features(url, '*'):
                g = f.get('geometry') or {}
                if g.get('type') != 'Point': continue
                lng, lat = g['coordinates'][:2]; cx, cy = int(lng // CELL), int(lat // CELL); best = None
                for pid, x, y, rec in [pt for gx in range(cx - 1, cx + 2) for gy in range(cy - 1, cy + 2) for pt in G.get((gx, gy), ())]:
                    dd = _d(lat, lng, y, x)
                    if dd <= reach and (best is None or dd < best[0]): best = (dd, rec)
                if best: tag(best[1], code); n += 1
            return n
        return run
    def areas(code, url):
        def run():
            n = assign(features(url, '*'), pts, '_' + code, lambda a: 1)
            for pid, x, y, rec in pts:
                if rec.pop('_' + code, None): tag(rec, code)
            return n
        return run
    for code, name, url in [('dc', 'dry cleaners (NJDEP)', NJ + 'Environmental_NJEMS/MapServer/4'), ('gs', 'gas stations (NJDEP)', NJ + 'Environmental_NJEMS/MapServer/5'),
                            ('ab', 'auto body shops (NJDEP)', NJ + 'Environmental_NJEMS/MapServer/3'), ('ust', 'underground storage tanks (NJDEP)', NJ + 'Environmental_NJEMS/MapServer/9'),
                            ('iec', 'immediate environmental concerns (NJDEP)', NJ + 'Environmental_NJEMS/MapServer/20'), ('srp', 'cleanup program sites (NJDEP)', NJ + 'Environmental_NJEMS/MapServer/24'),
                            ('npl', 'Superfund (EPA)', EPA + '0'), ('rcra', 'hazardous waste handlers (EPA)', EPA + '4'), ('bf', 'brownfields (EPA)', EPA + '5')]:
        step(name, points(code, url))
    step('deed notice areas (NJDEP)', areas('dn', NJ + 'Environmental/MapServer/40'))
    step('groundwater restriction areas (NJDEP)', areas('cea', NJ + 'Environmental_mon_gw/MapServer/11'))

    def permits():
        key2id = {}
        for r in rows:
            if r[0].startswith('NJP-') and r[2] and r[3]: key2id.setdefault((str(r[2]).strip(), str(r[3]).strip()), r[0])
        allp, off = [], 0
        while True:
            q = urllib.parse.urlencode({'$select': 'block,lot,permitno,permitdate,permittypedesc,usegroupdesc,constcost,status,permitstatusdesc,certdate,certtypedesc',
                                        '$where': "comu='1111'", '$order': 'permitdate DESC', '$limit': 50000, '$offset': off})
            d = get('https://data.nj.gov/resource/w9se-dmra.json?' + q); allp += d
            if len(d) < 50000: break
            off += len(d)
        n = 0
        for p in allp:
            b = (p.get('block') or '').strip().lstrip('0') or '0'; l = (p.get('lot') or '').strip().lstrip('0') or '0'
            pid = key2id.get((b, l))
            if not pid or pid not in recs: continue
            rec = recs[pid]; L = rec.setdefault('pm', [])
            rec['pc'] = rec.get('pc', 0) + 1
            if len(L) < 6:
                L.append([(p.get('permitdate') or '')[:10], p.get('permittypedesc'), p.get('usegroupdesc'), float(p.get('constcost') or 0), p.get('permitstatusdesc'), (p.get('certdate') or '')[:10] or None])
            n += 1
        out['permitsTotal'] = len(allp)
        return n
    step('construction permits (NJ DCA)', permits)

    for k in [k for k, v in recs.items() if not v]: del recs[k]
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print(json.dumps(LOG))

if __name__ == '__main__':
    main()
