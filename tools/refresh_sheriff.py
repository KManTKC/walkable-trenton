#!/usr/bin/env python3
"""Mercer County sheriff's foreclosure sales in Trenton, from the county's own published sale list.

Source: Mercer County Sheriff's Office, "Sheriff's Foreclosure Sale List" (a Tyler Technologies report the
county posts on mercercounty.org as document 15431 and updates on Mondays, Wednesdays and Thursdays).
Sales are held every other Wednesday at 2:00 pm at the Mercer County Civil Courthouse, 175 South Broad Street.

What is kept, per sale: case number, property address and its Atlas parcel, original and current sale dates,
status (scheduled, minimum bid, sold, redeemed, bankruptcy, adjourned...), the status amount (for example the
sold price), the judgment ("upset") amount, and the plaintiff when it is an organization (bank, agency, trust).
What is never kept: defendants. They are homeowners; their names stay out of Atlas entirely.
Output: site/atlas/sheriff.json. Sales that disappear from the county list are kept, marked as no longer listed.
"""
import re, json, os, sys, subprocess, tempfile, datetime, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collect_listings import build_index, match   # same address matching as listings

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site/atlas/sheriff.json')
PAGE = 'https://www.mercercounty.org/government/sheriff-/informational/sheriff-s-foreclosure-sale'
DOC = 'https://www.mercercounty.org/home/showpublisheddocument/15431'
UA = {'User-Agent': 'TrentonForwardAtlas/1.0 (sheriff sale list check; kdokyi@trentonforward.org)'}

def get(url, binary=False):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        b = r.read()
        return b if binary else b.decode('utf-8', 'replace')

def current_doc_url():
    try:
        html = get(PAGE)
        v = sorted(set(re.findall(r'showpublisheddocument/15431/(\d+)', html)), key=int)
        if v: return DOC + '/' + v[-1]
    except Exception as e:
        print('sale page not read:', e)
    return DOC

CASE = re.compile(r'\bF-\d{5,6}-\d{2}\b')
DATE = re.compile(r'\b(\d{2})/(\d{2})/(\d{4})\b')
AMT = re.compile(r'(?<![\d/])\d{1,3}(?:,\d{3})*\.\d{2}(?!\d)')
STATUS = re.compile(r'\b(SOLD|MINIMUM BID|REDEMPTION|REDEEMED|BANKRUPTCY|ADJOURNED|ADJOURN|CANCELL?ED|STAYED|WITHDRAWN|POSTPONED|SCHEDULED|ON HOLD|VACATED|DISMISSED)\b\s*(\d{1,3}(?:,\d{3})*\.\d{2})?')
TOWNS = r'TRENTON|HAMILTON(?: TWP| TOWNSHIP)?|EWING(?: TWP| TOWNSHIP)?|LAWRENCE(?: TWP| TOWNSHIP)?|LAWRENCEVILLE|PRINCETON|HOPEWELL(?: TWP| TOWNSHIP| BOROUGH)?|PENNINGTON|WEST WINDSOR|EAST WINDSOR|ROBBINSVILLE|HIGHTSTOWN|MERCERVILLE|YARDVILLE|WASHINGTON(?: TWP)?|TITUSVILLE'
ST = r'(\d+[A-Z]?(?:\s*-\s*\d+[A-Z]?)?(?:\s+\d/\d)?\s+[A-Z0-9][A-Z0-9 .\'&/#-]*?)'
ADDR_T = re.compile(r'^\s*' + ST + r'[,\s]+(' + TOWNS + r')\s*,\s*NJ\s+(\d{5})')     # known Mercer towns, comma optional
ADDR_C = re.compile(r'^\s*' + ST + r',\s*([A-Z][A-Z .]+?)\s*,\s*NJ\s+(\d{5})')        # any other town, after a comma
ORG = re.compile(r'\b(LLC|L\.L\.C|INC|CORP|CORPORATION|COMPANY|CO\.|BANK|N\.A\.|FSB|F\.S\.B|TRUST|TRUSTEE|ASSOCIATION|AGENCY|AUTHORITY|MORTGAGE|FUND|FINANCE|FINANCIAL|CREDIT|SERVIC\w*|SOCIETY|HOLDINGS|CAPITAL|FEDERAL|CITY OF|TOWNSHIP|COUNTY|STATE OF|UNITED STATES|SECRETARY|L\.P\.|LP|LTD|PARTNERS|INVESTMENTS?|ACQUISITIONS?|VENTURES|PROPERTIES|REALTY|GROUP|CONDOMINIUM|HOMEOWNERS)\b')
HEADER = re.compile(r'Through|Page \d+ of|\.rpt|Tyler Technologies|Original Sale|Court Case|Upset|Attorney|Defendant\s*$', re.I)
CORE = {'08608', '08609', '08611', '08618'}

def iso(m): return '%s-%s-%s' % (m[2], m[0], m[1])

def parse(txt):
    lines = [l for l in txt.splitlines() if l.strip()]
    starts = [i for i, l in enumerate(lines) if CASE.search(l)]
    recs = []
    for n, s in enumerate(starts):
        chunk = lines[s:starts[n + 1] if n + 1 < len(starts) else len(lines)]
        body = '\n'.join(l for l in chunk if not HEADER.search(l))
        case = CASE.search(lines[s]).group(0)
        dates = [iso(m) for m in DATE.findall(body)]
        st = STATUS.search(body)
        status = st.group(1).title().replace('Minimum Bid', 'Minimum bid') if st else 'Scheduled'
        status_amt = float(st.group(2).replace(',', '')) if st and st.group(2) else None
        amts = [float(a.replace(',', '')) for a in AMT.findall(body)]
        upset = next((a for a in amts if a != status_amt), None)
        a = None
        for l in chunk:
            m = ADDR_T.search(l.upper()) or ADDR_C.search(l.upper())
            if m: a = m; break
        if not a: continue
        plaintiff = ''
        for l in chunk:
            if re.search(r'Plaintiff', l):
                cand = l.split('Plaintiff')[0].strip().strip(' ,')
                # only an organization's name is kept; anything that could be a person is dropped
                if cand and ORG.search(cand.upper()) and not re.search(r';|\bHUSBAND\b|\bWIFE\b|\bHEIRS?\b|\bESTATE OF\b|\bEXECUT', cand.upper()): plaintiff = cand[:140]
                break
        recs.append(dict(case=case, addr=re.sub(r'\s+', ' ', a.group(1)).strip(), city=a.group(2).strip().title(), zip=a.group(3),
                         firstDate=dates[0] if dates else None, saleDate=(dates[1] if len(dates) > 1 else dates[0]) if dates else None,
                         status=status, statusAmount=status_amt, upset=upset, plaintiff=plaintiff))
    return recs

def parse_layout(txt):
    """A sale list saved or printed from a browser: each sale is a block that starts with 'Original Sale Date:'."""
    blocks = re.split(r'\n(?=\s*Original Sale Date:)', txt)
    recs = []
    for b in blocks:
        if 'Original Sale Date:' not in b: continue
        case = CASE.search(b)
        if not case: continue
        od = re.search(r'Original Sale Date:\s*(\d{2})/(\d{2})/(\d{4})', b); cd = re.search(r'Current Sale Date:\s*(\d{2})/(\d{2})/(\d{4})', b)
        st = re.search(r'^\s*(SOLD|MINIMUM BID|REDEMPTION|REDEEMED|BANKRUPTCY|ADJOURNED|CANCELL?ED|STAYED|WITHDRAWN|POSTPONED|SCHEDULED|ON HOLD|VACATED|DISMISSED)\b\s*([\d,]+\.\d{2})?', b, re.M)
        loc = re.search(r'Location:\s*([^\n]+)', b)
        a = None
        if loc:
            l = loc.group(1).strip()
            a = ADDR_T.search(l) or ADDR_C.search(l)
        if not a: continue
        pl = re.search(r'Plaintiff\s+([^\n]+)', b)
        cand = re.sub(r'\s{2,}.*$', '', pl.group(1).strip()) if pl else ''
        plaintiff = cand[:140] if cand and ORG.search(cand.upper()) and not re.search(r';|\bHUSBAND\b|\bWIFE\b|\bHEIRS?\b|\bESTATE OF\b|\bEXECUT', cand.upper()) else ''
        status = (st.group(1).capitalize() if st else 'Scheduled').replace('Minimum bid','Minimum bid')
        amt = float(st.group(2).replace(',', '')) if st and st.group(2) else None
        recs.append(dict(case=case.group(0), addr=re.sub(r'\s+', ' ', a.group(1)).strip(), city=a.group(2).strip().title(), zip=a.group(3),
                         firstDate=iso(od.groups()) if od else None, saleDate=iso(cd.groups()) if cd else (iso(od.groups()) if od else None),
                         status=status, statusAmount=amt, upset=None, plaintiff=plaintiff))
    return recs

def main():
    today = datetime.date.today().isoformat()
    # A sale list PDF saved from the county's page in a browser can be read directly: python3 tools/refresh_sheriff.py list.pdf
    if len(sys.argv) > 1:
        pdf = open(sys.argv[1], 'rb').read(); print('list: saved file', sys.argv[1])
    else:
        url = current_doc_url(); print('list:', url)
        pdf = get(url, binary=True)
    if not pdf.startswith(b'%PDF'): raise SystemExit('The sale list did not come back as a PDF; nothing changed.')
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(pdf); f.flush()
        txt = subprocess.run(['pdftotext', f.name, '-'], capture_output=True, text=True, check=True).stdout
        lay = subprocess.run(['pdftotext', '-layout', f.name, '-'], capture_output=True, text=True, check=True).stdout
    recs = parse(txt)
    alt = parse_layout(lay)
    if len(alt) > len(recs): recs = alt   # a browser-saved copy reads better from its layout
    print('records read:', len(recs))
    idx = build_index(); tr = []
    for r in recs:
        if r['city'].upper() != 'TRENTON': continue
        m = match(idx, r['addr'].title())
        r['id'] = m[2] if m else None; r['atlasAddr'] = m[3] if m else None
        # many Hamilton and Ewing homes use a Trenton mailing address: keep a sale only if it is on a Trenton parcel
        # or in a ZIP code that is mostly inside the city
        if r['id'] or r['zip'] in CORE: tr.append(r)
    old = {s['case']: s for s in (json.load(open(OUT)).get('sales', []) if os.path.exists(OUT) else [])}
    seen = set()
    for r in tr:
        p = old.get(r['case'], {})
        r['firstSeen'] = p.get('firstSeen', today); r['lastSeen'] = today; r['listed'] = True
        if p and (p.get('status') != r['status'] or p.get('saleDate') != r['saleDate']):
            r['changed'] = today; r['previous'] = {'status': p.get('status'), 'saleDate': p.get('saleDate')}
        seen.add(r['case'])
    kept = tr + [dict(s, listed=False) for k, s in old.items() if k not in seen]
    kept.sort(key=lambda s: (s.get('saleDate') or ''), reverse=True)
    upcoming = [s for s in kept if s.get('listed') and (s.get('saleDate') or '') >= today and s['status'] not in ('Sold', 'Redemption', 'Redeemed')]
    thr = re.search(r'Through\s+(\d{2})/(\d{2})/(\d{4})', lay + txt)
    out = {'asOf': today, 'listThrough': iso(thr.groups()) if thr else None, 'source': "Mercer County Sheriff's Office, Sheriff's Foreclosure Sale List", 'sourceUrl': PAGE,
           'note': 'Sales happen every other Wednesday at 2:00 pm at the Mercer County Civil Courthouse, 175 South Broad Street. Dates change often; confirm with the Sheriff\u2019s Sales Office, (609) 989-6102. Homeowners\u2019 names are not shown. Under the Community Wealth Preservation Program, owners, their next of kin and tenants may have a right to buy first.',
           'counts': {'trenton': len(tr), 'matched': sum(1 for r in tr if r['id']), 'upcoming': len(upcoming)}, 'sales': kept}
    json.dump(out, open(OUT, 'w'), indent=0, ensure_ascii=False)
    from collections import Counter
    print(json.dumps(out['counts']), dict(Counter(r['status'] for r in tr)))
    for r in upcoming[:3]: print('  e.g.', r['saleDate'], r['addr'], r['status'], r['upset'], '|', r['plaintiff'][:40], '| parcel', r['id'])

if __name__ == '__main__':
    main()
