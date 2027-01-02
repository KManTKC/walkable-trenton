#!/usr/bin/env python3
"""Pull Trenton's tax-list (MOD-IV) fields from the State's public parcels layer and attach them to Atlas properties.

Source: NJ Office of GIS, Parcels and MOD-IV Composite (Framework/Cadastral MapServer/0). Owner names are redacted
by the State in this service; we also never request them.
Fields kept: building description (BLDG_DESC, which carries building square feet such as "3SB 3784SF"), year built,
last recorded sale price/date and sales code, property class, land/improvement/net value, last year's tax.
Output: site/atlas/modiv.json {asOf, source, byId: {atlasId: {...}}, counts}
"""
import json, os, re, time, datetime, urllib.request, urllib.parse

BASE = 'https://maps.nj.gov/arcgis/rest/services/Framework/Cadastral/MapServer/0/query'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, 'site/atlas/props.json')
OUT = os.path.join(ROOT, 'site/atlas/modiv.json')
FIELDS = 'PAMS_PIN,PROP_LOC,PROP_CLASS,BLDG_DESC,YR_CONSTR,SALE_PRICE,DEED_DATE,SALES_CODE,LAND_VAL,IMPRVT_VAL,NET_VALUE,LAST_YR_TX,CALC_ACRE'
UA = {'User-Agent': 'TrentonForwardAtlas/1.0 (data refresh)'}

def fetch():
    out, off = [], 0
    while True:
        q = urllib.parse.urlencode({'where': "MUN_NAME='TRENTON CITY' AND COUNTY='MERCER'", 'outFields': FIELDS, 'returnGeometry': 'false',
                                    'f': 'json', 'resultOffset': off, 'resultRecordCount': 1000, 'orderByFields': 'OBJECTID'})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(BASE + '?' + q, headers=UA), timeout=120) as r:
                    d = json.load(r); break
            except Exception:
                if attempt == 3: raise
                time.sleep(5 * (attempt + 1))
        if 'error' in d: raise RuntimeError(json.dumps(d['error']))
        fs = [f['attributes'] for f in d.get('features', [])]
        out += fs
        if not fs or (len(fs) < 1000 and not d.get('exceededTransferLimit')): break
        off += len(fs)
    return out

def sqft(desc):
    d = desc or ''
    if re.search(r'PARKING|PAVING|FENC|LOT\b', d, re.I): return None   # paved or lot area is not building floor area
    m = re.search(r'(\d{1,3}(?:,\d{3})+|\d{3,7})\s*S\.?\s*F', d, re.I)
    return int(m.group(1).replace(',', '')) if m else None

def deed(d):
    d = (d or '').strip()
    if not re.fullmatch(r'\d{6}', d): return None
    yy, mm, dd = int(d[:2]), int(d[2:4]), int(d[4:])
    yy += 2000 if yy <= datetime.date.today().year % 100 else 1900
    try: return datetime.date(yy, mm, dd).isoformat()
    except ValueError: return None

def implausible_acres(e):
    a, l, c = e.get('acres'), e.get('land') or 0, e.get('cls')
    if not a: return False
    return a > 500 or (c == '2' and a > 3) or (c in ('4A', '4B', '4C', '1') and l > 0 and a > 2 and l / (a * 43560) < 0.05)

def main():
    rows = json.load(open(PROPS))['rows']
    pin2id = {}
    for r in rows:
        if r[0].startswith('NJP-') and r[2] and r[3]: pin2id.setdefault('1111_%s_%s' % (r[2], r[3]), r[0])
    recs = fetch(); byId = {}
    for a in recs:
        pid = pin2id.get((a.get('PAMS_PIN') or '').strip())
        if not pid: continue
        e = {'desc': (a.get('BLDG_DESC') or '').strip() or None, 'sqft': (None if (re.fullmatch(r'\s*[\d,]+\s*S\.?\s*F\.?\s*', a.get('BLDG_DESC') or '', re.I) and not (a.get('IMPRVT_VAL') or 0)) else sqft(a.get('BLDG_DESC'))),  # a bare area on a lot with no improvements is land
             'year': a.get('YR_CONSTR') or None, 'cls': (a.get('PROP_CLASS') or '').strip() or None,
             'sale': a.get('SALE_PRICE') or None, 'saleDate': deed(a.get('DEED_DATE')), 'saleCode': (a.get('SALES_CODE') or '').strip() or None,
             'land': a.get('LAND_VAL'), 'impr': a.get('IMPRVT_VAL'), 'net': a.get('NET_VALUE'), 'lastTax': a.get('LAST_YR_TX'),
             'acres': (round(a['CALC_ACRE'], 3) if isinstance(a.get('CALC_ACRE'), (int, float)) and a['CALC_ACRE'] > 0 else None)}  # lot area from the State's parcel map; never a building size
        if implausible_acres(e): e['acres'] = None   # the State's computed lot area is garbled for some lots (e.g. 8922 acres); unknown stays blank
        byId[pid] = {k: v for k, v in e.items() if v not in (None, '', 0)}
    out = {'asOf': datetime.date.today().isoformat(), 'source': 'NJ Office of GIS, Parcels and MOD-IV Composite (owner names redacted by the State)',
           'byId': byId, 'counts': {'records': len(recs), 'matched': len(byId), 'withSqft': sum(1 for v in byId.values() if v.get('sqft')),
                                     'withSale': sum(1 for v in byId.values() if v.get('saleDate')), 'withLot': sum(1 for v in byId.values() if v.get('acres'))}}
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    lite = {k: [v.get('sqft') or 0, v.get('saleDate') or '', v.get('sale') or 0, v.get('acres') or 0] for k, v in byId.items() if v.get('sqft') or v.get('saleDate') or v.get('acres')}
    json.dump({'asOf': out['asOf'], 'source': out['source'], 'fields': ['sqftFromDescription', 'lastSaleDate', 'lastSalePrice', 'lotAcres'], 'byId': lite},
              open(os.path.join(ROOT, 'site/atlas/taxlist.json'), 'w'), separators=(',', ':'))
    print(json.dumps(out['counts']))

if __name__ == '__main__':
    main()
