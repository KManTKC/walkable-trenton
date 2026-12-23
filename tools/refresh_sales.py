#!/usr/bin/env python3
"""Every recorded Trenton property sale since 2020, from the NJ Division of Taxation's statewide SR1A sales files.

Source: https://www.nj.gov/treasury/taxation/lpt/statdata.shtml  (SalesYYYY.zip, YTDSR1AYYYY.zip; layout SR1Afilelayout.pdf)
Privacy: the SR1A record contains grantor (seller) and grantee (buyer) names and addresses. This script reads the two
name columns in memory only to classify each party as business / government / individual / estate-trust, then discards
them. Names and addresses are never written to any file. (In the production Atlas, names go only to the restricted
sale_parties table described in docs/atlas-integration; see PARTIES_SINK below.)
Kept: deed date, reported/verified price, usable-sale flag (U/N) and non-usable reason code, property class,
year built, living space, block/lot. Output: site/atlas/sales.json
"""
import io, json, os, re, zipfile, datetime, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, 'site/atlas/props.json')
OUT = os.path.join(ROOT, 'site/atlas/sales.json')
UA = {'User-Agent': 'TrentonForwardAtlas/1.0 (data refresh)'}
BASE = 'https://www.nj.gov/treasury/taxation/lpt/statdata/'
# 1-based inclusive positions from SR1Afilelayout.pdf (2012 layout, 663-byte records)
POS = {'county': (1, 2), 'district': (3, 4), 'un': (34, 34), 'nu': (35, 37), 'reported': (38, 46), 'verified': (47, 55),
       'deed': (339, 344), 'recorded': (345, 350), 'block': (351, 355), 'bsuf': (356, 359), 'lot': (360, 364), 'lsuf': (365, 368),
       'cls': (627, 629), 'year': (653, 656), 'living': (657, 663),
       'seller': (110, 144), 'buyer': (204, 238)}   # name columns: read in memory for classification only

GOV = re.compile(r'\b(CITY OF|TOWNSHIP OF|COUNTY OF|STATE OF|BOROUGH OF|HOUSING AUTH\w*|AUTHORITY|REDEVELOP\w*|N\.?\s?J\.? (DEPT|DEPARTMENT|ECONOMIC|HOUSING|TRANSIT)|NEW JERSEY (DEPT|DEPARTMENT|ECONOMIC|HOUSING|TRANSIT|STATE)|BOARD OF EDUCATION|UNITED STATES|U\.?S\.? (DEPT|GOVT|SECRETARY)|SECRETARY OF HOUSING|FANNIE MAE|FREDDIE MAC|FEDERAL (NATIONAL|HOME))\b')
BIZ = re.compile(r'\b(LLC|L\.L\.C|INC|CORP|CORPORATION|COMPANY|CO\.?$|LP|L\.P|LLP|LTD|BANK|N\.A\.?|ASSOC|ASSOCIATION|PROPERTIES|PROPERTY|HOLDINGS|REALTY|INVESTMENTS?|GROUP|PARTNERS|ENTERPRISES|DEVELOPMENT|MANAGEMENT|CAPITAL|VENTURES|CHURCH|MINISTR|TEMPLE|FOUNDATION|FUND|MORTGAGE|SERVICING|LENDING|HOMES|REAL ESTATE)\b')
EST = re.compile(r'\b(ESTATE OF|EST OF|EXECUT|ADMINISTRAT|TRUST|TRUSTEE|SHERIFF|RECEIVER)\b')
def party(name):
    n = re.sub(r'\s+', ' ', (name or '').upper()).strip()
    if not n: return None
    if GOV.search(n): return 'G'
    if EST.search(n): return 'E'
    if BIZ.search(n): return 'B'
    return 'I'
PARTIES_SINK = os.environ.get('ATLAS_PARTIES_SINK')   # production only: a restricted database endpoint; unset here, so names go nowhere

def cut(line, k):
    a, b = POS[k]; return line[a - 1:b]

def num(s):
    s = (s or '').strip(); return int(s) if s.isdigit() else 0

def date6(s):
    s = (s or '').strip()
    if not re.fullmatch(r'\d{6}', s): return None
    # the layout says YYMMDD for state dates; deed dates in practice are MMDDYY. Try both and keep a plausible one.
    for order in ('mdy', 'ymd'):
        try:
            if order == 'mdy': m, d, y = int(s[:2]), int(s[2:4]), int(s[4:])
            else: y, m, d = int(s[:2]), int(s[2:4]), int(s[4:])
            y += 2000 if y <= (datetime.date.today().year % 100) + 1 else 1900
            dt = datetime.date(y, m, d)
            if dt.year >= 1990 and dt <= datetime.date.today() + datetime.timedelta(days=60): return dt.isoformat()
        except ValueError:
            continue
    return None

def norm_part(s):
    s = (s or '').strip().lstrip('0') or '0'
    return s

def main():
    rows = json.load(open(PROPS))['rows']
    key2id = {}
    for r in rows:
        if r[0].startswith('NJP-') and r[2] and r[3]: key2id.setdefault((str(r[2]).strip(), str(r[3]).strip()), r[0])
    this = datetime.date.today().year
    names = ['Sales%d.zip' % y for y in range(2020, this + 1)] + ['YTDSR1A%d.zip' % y for y in (this, this + 1)]
    byId, sizes, report, seen, ptypes = {}, {}, [], set(), {}
    prof, prof_n = {}, [0]
    for name in names:
        try:
            data = urllib.request.urlopen(urllib.request.Request(BASE + name, headers=UA), timeout=300).read()
        except Exception as e:
            report.append({'file': name, 'error': str(e)[:80]}); continue
        z = zipfile.ZipFile(io.BytesIO(data)); n_all = n_tr = n_match = 0
        for member in z.namelist():
            for raw in z.open(member):
                line = raw.decode('latin-1').rstrip('\r\n')
                if len(line) < 600: continue
                n_all += 1
                if cut(line, 'county') != '11' or cut(line, 'district') != '11': continue   # Mercer County, Trenton City
                n_tr += 1
                for w in range(55, 338, 5):   # layout check: share of letters per 5-column window (counts only; no text is kept or printed)
                    prof[w] = prof.get(w, 0) + sum(ch.isalpha() for ch in line[w:w + 5])
                prof_n[0] += 1
                block = norm_part(cut(line, 'block')); lot = norm_part(cut(line, 'lot'))
                bs, ls = cut(line, 'bsuf').strip(), cut(line, 'lsuf').strip()
                def variants(base, suf):
                    if not suf.strip('0 '): return [base]
                    t = suf.strip(); u = t.lstrip('0')
                    return [base + '.' + v for v in dict.fromkeys([t, u.zfill(2), u, t.zfill(2)])] + [base]
                pid = next((key2id[(b, l)] for b in variants(block, bs) for l in variants(lot, ls) if (b, l) in key2id), None)
                if not pid: continue
                n_match += 1
                deed = date6(cut(line, 'deed')) or date6(cut(line, 'recorded'))
                price = num(cut(line, 'verified')) or num(cut(line, 'reported'))
                st, bt = party(cut(line, 'seller')), party(cut(line, 'buyer'))
                rec = [deed, price, 1 if cut(line, 'un') == 'U' else 0, cut(line, 'nu').strip() or None, cut(line, 'cls').strip() or None, st, bt]
                ptypes[(st, bt)] = ptypes.get((st, bt), 0) + 1
                k = (pid, deed, price)
                if k in seen: continue   # the year-to-date file repeats sales that later appear in the annual file
                seen.add(k); byId.setdefault(pid, []).append(rec)
                lv, yb = num(cut(line, 'living')), num(cut(line, 'year'))
                if lv >= 300 and (pid not in sizes or (deed or '') > sizes[pid][2]): sizes[pid] = [lv, yb if 1700 <= yb <= this else 0, deed or '']
        report.append({'file': name, 'records': n_all, 'trenton': n_tr, 'matched': n_match})
    for v in byId.values(): v.sort(key=lambda x: x[0] or '', reverse=True)
    out = {'asOf': datetime.date.today().isoformat(), 'source': 'NJ Division of Taxation SR1A sales files (buyer and seller names are never read)',
           'fields': ['deedDate', 'price', 'usable', 'nonUsableCode', 'propertyClass', 'sellerType', 'buyerType'], 'partyTypes': {'B': 'business', 'G': 'government', 'I': 'individual', 'E': 'estate, trust or sheriff'}, 'byId': byId,
           'livingSpace': {'fields': ['sqft', 'yearBuilt', 'asOfSale'], 'byId': sizes}, 'files': report,
           'counts': {'properties': len(byId), 'sales': sum(len(v) for v in byId.values()), 'usable': sum(1 for v in byId.values() for s in v if s[2]),
                      'withLivingSpace': len(sizes)}}
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print(json.dumps(report)); print(json.dumps(out['counts']))
    print('letters per column window (layout check):', json.dumps({'%d-%d' % (w + 1, w + 5): round(v / max(prof_n[0], 1), 2) for w, v in sorted(prof.items())}))
    print('party types (seller,buyer):', json.dumps({'%s>%s' % k: v for k, v in sorted(ptypes.items(), key=lambda x: -x[1])[:12]}))

if __name__ == '__main__':
    main()
