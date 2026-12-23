#!/usr/bin/env python3
"""Collect public listings from Trenton brokers' own websites and match them to Atlas properties.

Facts only: address, sale/lease/status, property type, price, size, and the link back to the broker's page.
No photos or descriptions are copied. Each run updates firstSeen/lastSeen, so listings that disappear are
kept as "no longer listed" rather than silently deleted.

Sources (robots.txt checked: listing pages are open to crawlers):
  Segal LaBate   https://segal-labate.com/listings/        (WordPress + Realtyna WPL cards, paginated ?wplpage=N)
  Fennelly       https://www.fennelly.com/all-properties/  (mostly outside Trenton; only Trenton matches are kept)
  Pott           https://pott.managebuilding.com/Resident/public/rentals  (Buildium rental cards)
Output: site/atlas/listings.json
"""
import re, json, os, html, time, datetime, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROPS = os.path.join(ROOT, 'site/atlas/props.json')
OUT = os.path.join(ROOT, 'site/atlas/listings.json')
UA = {'User-Agent': 'TrentonForwardAtlas/1.0 (weekly listings check; kdokyi@trentonforward.org)'}
TRENTON_ZIPS = {'08608', '08609', '08611', '08618', '08629'}
NEAR_ZIPS = {'08610', '08619', '08620', '08628', '08638', '08648', '08690'}   # shared with neighbouring towns

def get(url):
    time.sleep(1.5)   # be polite: one request every ~1.5 s
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read().decode('utf-8', 'replace')

def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()

def money(s):
    m = re.search(r'\$\s*([\d,]+(?:\.\d+)?)', s or '')
    return float(m.group(1).replace(',', '')) if m else None

def sqft(s):
    m = re.search(r'([\d,]{3,})\s*(?:SF|sq\.?\s*ft|square feet)', s or '', re.I)
    return int(m.group(1).replace(',', '')) if m else None

def status_of(s, default):
    t = (s or '').lower()
    if 'under contract' in t: return 'Under contract'
    if re.search(r'\bsold\b', t): return 'Sold'
    if re.search(r'\bleased\b', t): return 'Leased'
    if 'business for sale' in t: return 'Business for sale'
    if 'for lease' in t or 'for rent' in t: return 'For lease'
    if 'for sale' in t: return 'For sale'
    return default

# ---------- sources ----------
def segal():
    out, page = [], 1
    while page <= 6:
        b = get('https://segal-labate.com/listings/' + ('' if page == 1 else '?wplpage=%d' % page))
        cards = re.split(r'<div class="wpl_prp_cont[^"]*"\s+id="wpl_prp_cont(\d+)"', b)[1:]
        if not cards: break
        for i in range(0, len(cards), 2):
            pid, c = cards[i], cards[i + 1][:12000]
            url = (re.search(r'href="(https://segal-labate\.com/listings/[^"]+)"', c) or [None, None])[1]
            alt = html.unescape((re.search(r'<img[^>]+alt="([^"]*)"', c) or [None, ''])[1])
            title = text((re.search(r'<h3 class="wpl_prp_title"[^>]*>(.*?)</h3>', c, re.S) or [None, ''])[1])
            loc = text((re.search(r'<h4 class="wpl_prp_listing_location"[^>]*>(.*?)</h4>', c, re.S) or [None, ''])[1])
            price = text((re.search(r'class="price_box"[^>]*>(.*?)</div>', c, re.S) or [None, ''])[1])
            boxes = text(' '.join(re.findall(r'class="wpl_prp_listing_icon_box"[^>]*>(.*?)</div>\s*</div>', c, re.S)))
            slug = (url or '').rstrip('/').split('/')[-1]
            parts = [p.strip() for p in alt.split(',')]
            ltype = next((p for p in parts if p in ('For Sale', 'For Lease', 'Business For Sale')), '')
            ptype = next((p for p in parts if p in ('Office', 'Retail', 'Industrial', 'Mixed Use', 'Commercial', 'Development Site', 'Land')), '')
            if not ptype:
                m = re.match(r'\d+-(office|retail|industrial|mixed-use|commercial|development-site|land)\b', slug, re.I)
                ptype = m.group(1).replace('-', ' ').title() if m else ''
            addr = parts[0] if parts and re.match(r'\d', parts[0]) else (title if re.match(r'\d', title) else '')
            if not addr:   # fall back to the address inside the page slug
                s = re.sub(r'^\d+-(office|retail|industrial|mixed-use|commercial|development-site|land)-', '', slug, flags=re.I)
                m = re.match(r'(\d[\d-]*-[a-z0-9-]+?)-(?:trenton|new-jersey|nj|ewing)', s, re.I)
                addr = m.group(1).replace('-', ' ') if m else ''
            z = re.findall(r'\b(08\d{3})\b', ' '.join([alt, loc, slug]))
            out.append(dict(src='Segal LaBate', srcId='segal-' + pid, url=url, addr=addr.strip(), city=('Trenton' if re.search(r'trenton', alt + loc + slug, re.I) else ''),
                            zip=z[0] if z else '', type=ptype, status=status_of(' '.join([title, alt, slug]), {'For Sale': 'For sale', 'For Lease': 'For lease', 'Business For Sale': 'Business for sale'}.get(ltype, '')),
                            priceText=price or None, price=money(price), size=sqft(boxes + ' ' + alt + ' ' + title)))
        if 'wplpage=%d' % (page + 1) not in b: break
        page += 1
    return out

def fennelly():
    b = get('https://www.fennelly.com/all-properties/')
    out = []
    for url in sorted(set(re.findall(r'href="(https://www\.fennelly\.com/properties/[^"]+)"', b))):
        slug = url.rstrip('/').split('/')[-1]
        i = b.find(url); card = text(b[max(0, i - 200): i + 2500])
        m = re.match(r'(\d[\d-]*(?:-[a-z]+)+?)(?:-(trenton|hamilton|ewing|lawrenceville|robbinsville|princeton|cranbury|monroe|pennington|bordentown|plainsboro|lawrence)\b|-nj\b|$)', slug)
        addr = m.group(1).replace('-', ' ') if m else ''
        out.append(dict(src='Fennelly', srcId='fennelly-' + slug, url=url, addr=addr, city=('Trenton' if re.search(r'\btrenton\b', slug + ' ' + card[:300], re.I) else ''),
                        zip=(re.findall(r'\b(08\d{3})\b', slug + ' ' + card[:300]) or [''])[0], type='',
                        status='For lease' if re.search(r'(-l|lease)$', slug) else 'For sale' if re.search(r'(-s|sale)$', slug) else status_of(card[:400], ''),
                        priceText=None, price=None, size=sqft(card[:600])))
    return out

def pott():
    b = get('https://pott.managebuilding.com/Resident/public/rentals')
    out = []
    for c in re.split(r'class="featured-listing\b', b)[1:]:
        c = c[:6000]
        href = (re.search(r'href="(/Resident/public/rentals/\d+)"', c) or [None, None])[1]
        g = lambda cls: text((re.search(r'class="featured-listing__%s[^"]*"[^>]*>(.*?)</' % cls, c, re.S) or [None, ''])[1])
        address = g('address'); title = g('title'); feats = g('features'); price = g('price')
        z = re.findall(r'\b(08\d{3})\b', address)
        out.append(dict(src='Pott Real Estate', srcId='pott-' + (href or '').split('/')[-1], url=('https://pott.managebuilding.com' + href) if href else None,
                        addr=re.split(r'\s+-\s+|\s+#|\s+(?:unit|suite|ste|office)\b|,', next((x for x in (address, title) if re.match(r'\s*\d', x)), ''), flags=re.I)[0].strip(), unit=title, city='Trenton' if re.search(r'trenton', address, re.I) else '', zip=z[0] if z else '',
                        type='Office' if re.search(r'office', title + feats, re.I) else '', status='For lease', priceText=(price + '/month') if price else None,
                        price=money(price), size=sqft(feats + ' ' + title), available=g('availability') or None))
    return out

# ---------- matching to Atlas ----------
ABBR = {'street': 'st', 'avenue': 'ave', 'av': 'ave', 'boulevard': 'blvd', 'road': 'rd', 'place': 'pl', 'drive': 'dr', 'lane': 'ln', 'court': 'ct',
        'terrace': 'ter', 'parkway': 'pkwy', 'north': 'n', 'south': 's', 'east': 'e', 'west': 'w', 'highway': 'hwy'}
SUFFIX = {'st', 'ave', 'blvd', 'rd', 'pl', 'dr', 'ln', 'ct', 'ter', 'pkwy', 'way', 'hwy', 'aly'}
def norm(a):
    w = [ABBR.get(x, x) for x in re.sub(r"[.,#']", ' ', (a or '').lower()).split()]
    return ' '.join(w)
def split(a):
    m = re.match(r'^(\d+)[a-z]?(?:\s*-\s*(\d+)[a-z]?|\s+(?=\d+[a-z]?\s+[a-z])(\d+)[a-z]?)?(?:-rear|-aft|-bef)?\s+(.*)$', norm(a))
    if not m: return None
    street = [x for x in m.group(4).split() if x not in ('unit', 'suite', 'ste', 'fl', 'floor')]
    while street and street[-1] in SUFFIX: street = street[:-1]
    return int(m.group(1)), int(m.group(2) or m.group(3) or m.group(1)), ' '.join(street)

def build_index():
    rows = json.load(open(PROPS))['rows']; idx = {}
    for r in rows:
        s = split(r[1])
        if s: idx.setdefault(s[2], []).append((s[0], s[1], r[0], r[1]))
    return idx

def match(idx, addr):
    s = split(addr)
    if not s: return None
    lo, hi, st = s
    cands = idx.get(st) or []
    exact = [c for c in cands if c[0] == lo and c[1] == hi] or [c for c in cands if c[0] <= lo <= c[1]] or [c for c in cands if lo <= c[0] <= hi]
    if not exact: return None
    exact.sort(key=lambda c: ('rear' in c[3].lower() or 'aft' in c[3].lower() or 'bef' in c[3].lower(), c[1] - c[0]))
    return exact[0]

def main():
    today = datetime.date.today().isoformat()
    old = {l['srcId']: l for l in (json.load(open(OUT)).get('listings', []) if os.path.exists(OUT) else [])}
    idx = build_index(); found, report = [], []
    for name, fn in (('Segal LaBate', segal), ('Fennelly', fennelly), ('Pott Real Estate', pott)):
        try:
            got = fn(); err = None
        except Exception as e:
            got, err = [], str(e)
        kept = 0
        for l in got:
            m = match(idx, l['addr']) if l.get('addr') else None
            inTrenton = bool(m) and (l['zip'] in TRENTON_ZIPS or l['city'] == 'Trenton' or (not l['zip'] and l['src'] != 'Fennelly') or (l['zip'] in NEAR_ZIPS and l['city'] == 'Trenton'))
            if l['zip'] in NEAR_ZIPS and l['city'] != 'Trenton' and not (m and l['src'] == 'Pott Real Estate'): inTrenton = False
            if not inTrenton and not (l['city'] == 'Trenton' or l['zip'] in TRENTON_ZIPS): continue   # outside Trenton
            l['id'] = m[2] if (m and inTrenton) else None
            l['atlasAddr'] = m[3] if (m and inTrenton) else None
            prev = old.get(l['srcId'], {})
            l['firstSeen'] = prev.get('firstSeen', today); l['lastSeen'] = today; l['active'] = True
            if prev and prev.get('status') != l['status']: l['statusChanged'] = today; l['previousStatus'] = prev.get('status')
            found.append(l); kept += 1
        report.append({'source': name, 'read': len(got), 'trenton': kept, 'matched': sum(1 for l in found if l['src'] == name and l['id']), 'error': err})
    seen = {l['srcId'] for l in found}
    failed = {r['source'] for r in report if r['error']}
    for k, l in old.items():   # listings that disappeared stay, marked as no longer listed (unless their source failed this run)
        if k not in seen:
            if l['src'] in failed: found.append(l)
            else: found.append(dict(l, active=False))
    out = {'asOf': today, 'note': 'Facts collected from brokers\u2019 public listing pages; each links to the original. Not verified by Trenton Forward.',
           'sources': report, 'listings': found}
    json.dump(out, open(OUT, 'w'), indent=0, ensure_ascii=False)
    print(json.dumps(report))
    for l in found:
        if l['active'] and not l['id']: print('unmatched:', l['src'], '|', l['addr'], '|', l['zip'], '|', l['status'])

if __name__ == '__main__':
    main()
