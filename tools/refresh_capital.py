#!/usr/bin/env python3
"""Capital and incentives catalog for Atlas. Output: site/atlas/capital.json

Sources, in order of trust:
  atlas     tools/data/capital_atlas_export.json  the 102 approved programs in Trenton Forward Atlas (governed records)
  curated   tools/data/capital_curated.json       programs Trenton Forward added from official pages
  state     tools/data/navigator_fundings_tags.json  Business.NJ.gov Navigator funding library (MIT, NJ Innovation Authority):
            used for eligibility tags on Atlas records, and for statewide programs Atlas does not have yet
  federal   Grants.gov Search2 API (no key): live posted/forecasted federal opportunities open to Trenton applicants,
            refreshed weekly. Listings only (title, agency, dates, link); details stay on Grants.gov.
Partner programs are added in the app and reviewed by Trenton Forward before they are published (see docs/atlas-integration).
"""
import html, json, os, re, datetime, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'tools/data')
OUT = os.path.join(ROOT, 'site/atlas/capital.json')
UA = {'User-Agent': 'TrentonForwardAtlas/1.0 (capital catalog)', 'Content-Type': 'application/json'}

USES = [('real_estate', r'real estate|property|acqui|building|facilit|site control|land\b|leasehold|lease'), ('construction', r'construct|rehab|renovat|retrofit|fit-?out|improvement'),
        ('housing', r'housing|homes?\b|dwelling|rental|apartment|homebuyer'), ('environmental', r'brownfield|remediat|contamina|hazardous|underground storage|cleanup|clean-up'),
        ('energy', r'energy|solar|electric vehicle|\bev\b|charging|zero[- ]emission|decarbon|efficien|clean tech|clean-?energy|fuel cell|heat pump'),
        ('workforce', r'training|apprentic|hiring|hire|employ|workforce|internship|job'), ('operations', r'working capital|operat|payroll|inventory|rent\b|utilities'),
        ('equipment', r'equipment|machinery|vehicle'), ('startup', r'start-?up|r&d|research|innovation|seed|venture|angel|founder|technology'),
        ('historic', r'historic'), ('food', r'food|supermarket|grocer|restaurant'), ('arts', r'\barts?\b|cultural|film|digital media'),
        ('planning', r'planning|predevelopment|pre-development|feasibility|technical assistance|counsel|readiness'), ('community', r'community|neighborhood|public facilit|placemaking')]
WHO = [('small_business', r'small business|micro|sba size|fewer than \d+ (full-time )?employees'), ('nonprofit', r'non-?profit|501\(c\)'), ('developer', r'developer|sponsor|project owner'),
       ('local_government', r'municipal|local government|county|public entit|government unit|cdbg'), ('startup', r'start-?up|early-stage|founder|emerging'),
       ('business', r'business|compan|employer|manufactur|for-profit'), ('property_owner', r'owner')]
LEVEL = lambda prov: 'federal' if re.search(r'^U\.?S\.?|Federal|National Park|IRS|EPA|HUD|Treasury', prov) else 'lender' if re.search(r'UCEDC|CDFI|Bank|Capital\b', prov) else 'state'

def L(v):
    if isinstance(v, list): return [x for x in v if x]
    v = (v or '').strip()
    if v.startswith('['): return [x.strip().strip('"\'') for x in v.strip('[]').split(',') if x.strip()]
    return [v] if v else []

def tags(text, pats):
    t = (text or '').lower(); return [k for k, p in pats if re.search(p, t)]

def iso_date(v):
    v = (v or '').strip(); m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', v)
    if m: return '%s-%02d-%02d' % (m.group(3), int(m.group(1)), int(m.group(2)))
    return v if re.match(r'^\d{4}-\d{2}-\d{2}$', v) else ''

MONEY = r'\$\s?([\d,.]+)\s*(million|billion|k\b|thousand)?'
def _v(num, unit):
    v = float(num.replace(',', '').rstrip('.')); u = (unit or '').lower()
    return v * (1e6 if u == 'million' else 1e9 if u == 'billion' else 1e3 if u in ('k', 'thousand') else 1)
def amounts(text):
    """Award size only when the terms say it plainly: 'up to $X' or '$X–$Y'. Program budgets and fees are ignored."""
    t = text or ''
    m = re.search(MONEY + r'\s*(?:–|-|to)\s*' + MONEY, t, re.I)
    if m and not re.search(r'(program|pilot|fund|total|budget|allocat)\w*\s*$', t[:m.start()][-40:], re.I):
        lo, hi = _v(m.group(1), m.group(2)), _v(m.group(3), m.group(4))
        if 1000 <= lo < hi: return lo, hi
    m = re.search(r'(?:up to|maximum(?: of)?|max\.?|not to exceed)\s*' + MONEY, t, re.I)
    if m:
        after = t[m.end():m.end() + 30].lower()
        if not re.search(r'program|pilot|in total|total|available|fund', after):
            v = _v(m.group(1), m.group(2))
            if v >= 1000: return None, v
    return None, None

def compact(p):
    return {k: v for k, v in p.items() if v not in (None, '', [], {})}

def from_atlas(nav):
    out = []
    for a in json.load(open(os.path.join(DATA, 'capital_atlas_export.json'))):
        n = nav.get(a['slug'], {}); text = ' '.join([a['name'], a['summary'], a['eligible_applicants'], a['eligible_activities']] + L(n.get('sector')))
        certs = L(n.get('certifications'))
        out.append(compact({'id': 'atlas:' + a['slug'], 'name': a['name'], 'provider': a['provider'], 'level': LEVEL(a['provider']), 'kind': a['program_type'],
            'summary': a['summary'], 'applicants': a['eligible_applicants'], 'activities': a['eligible_activities'], 'amount': a['amount_terms'], 'conditions': a['conditions'],
            'geo': 'trenton' if 'Trenton' in a['geography'] else 'statewide' if re.search(r'New Jersey|In State|statewide', a['geography'], re.I) else 'national' if 'United States' in a['geography'] else 'statewide',
            'availability': a['availability'], 'deadline': (n.get('dueDate') or '') or (a['deadline'] if not a['deadline'].startswith('Unknown') else ''),
            'url': a['application_url'] or a['official_source_url'], 'source_url': a['official_source_url'], 'reviewed': a['reviewed'], 'source': 'atlas',
            'uses': tags(text, USES), 'who': tags(a['eligible_applicants'] + ' ' + (n.get('businessStage') or ''), WHO), 'certs': certs, 'sectors': L(n.get('sector'))}))
    return out

def from_curated():
    d = json.load(open(os.path.join(DATA, 'capital_curated.json'))); out = []
    for c in d['programs']:
        t = c.get('tags', {})
        out.append(compact({'id': 'tf:' + c['slug'], 'name': c['name'], 'provider': c['provider'], 'level': c['level'], 'kind': c['kind'], 'summary': c['summary'], 'applicants': c['applicants'], 'amount': c.get('amount', ''),
            'geo': c['geo'], 'availability': c['availability'], 'url': c['url'], 'source_url': c['url'], 'reviewed': d['reviewed'], 'source': 'curated',
            'uses': t.get('uses') or tags(c['summary'], USES), 'who': t.get('who') or tags(c['applicants'], WHO), 'certs': t.get('certs', []), 'match': t.get('match', [])}))
    return out

# Navigator files that describe a program Atlas already has under another name (or that serve only another city)
SAME_AS_ATLAS = {'direct-loans', 'clean-energy-loans', 'the-small-business', 'brownfield-impact-fund', 'working-in-newark-neighborhoods',
                 'hazardous-discharge-site', 'dep-vehicle-charging', 'njeda-historic-property', 'nj-cool', 'gnec-dreammaker-loan'}
def from_navigator(nav, have):
    out = []
    for slug, n in nav.items():
        if slug in have or slug in SAME_AS_ATLAS: continue
        counties = L(n.get('county'))
        if counties and not ({'All', 'Mercer'} & set(counties)): continue
        body = re.sub(r':::[^\n]*|\{[^}]*\}|[#>*_`]+', ' ', n.get('body') or ''); body = re.sub(r'\s+', ' ', body).strip()
        summ = re.sub(r'^\W+', '', (n.get('summaryDescriptionMd') or n.get('sidebarCardBodyText') or '')).strip()
        kind = {'loan': 'loan', 'grant': 'grant', 'tax credit': 'tax_credit', 'tax exemption': 'tax_benefit', 'technical assistance': 'technical_assistance', 'investment': 'equity'}.get((n.get('fundingType') or '').lower(), 'unknown')
        status = (n.get('status') or '').lower()
        out.append(compact({'id': 'nj:' + slug, 'name': n.get('name') or slug, 'provider': ', '.join(L(n.get('agency'))).upper() or 'State of New Jersey', 'level': 'state', 'kind': kind,
            'summary': summ, 'applicants': body[:400], 'geo': 'statewide', 'availability': 'closed' if 'closed' in status else 'rolling' if 'rolling' in status or 'first come' in status else 'unknown',
            'deadline': n.get('dueDate') or '', 'url': n.get('callToActionLink') or 'https://business.nj.gov/', 'source_url': 'https://business.nj.gov/funding', 'source': 'state',
            'uses': tags(summ + ' ' + ' '.join(L(n.get('sector'))), USES), 'who': tags(body + ' ' + (n.get('businessStage') or ''), WHO),
            'certs': L(n.get('certifications')), 'sectors': L(n.get('sector'))}))
    return out

# Grants.gov: federal opportunities open to the kinds of applicants Atlas serves, in relevant categories
GG_GROUPS = [('nonprofit', '12|13'), ('local_government', '01|02|08'), ('small_business', '23|22'), ('any', '25|99')]
GG_CATS = 'CD|HO|BC|EN|ENV|RD|ELT|IIJ|T|AR|HU|NR'
# Agencies whose programs fund community and economic development; research institutes, embassies and land agencies are left out.
GG_AGENCY = re.compile(r'^(EPA|HUD|DOC-EDA|DOL|SBA|DOT|DOE|NEA|NEH|IMLS|TREAS|USDT|HHS-ACF|AC|DHS-FEMA|DOJ-OJP|ED-OESE|CNCS)', re.I)
GG_SKIP = re.compile(r'^(RFI\b|Request for Information|Notice of Intent|NOI\b)', re.I)
GG_OFFTOPIC = re.compile(r'aviation|nuclear|indemnity|jazz masters|newspaper|research grants|research labs|clinical|international|alaska|tribe|tribal|native american|native hawaiian|hawaii|puerto rico|pacific|insular|guam|virgin islands', re.I)
def gg_keep(code, title): return bool(GG_AGENCY.match(code or '')) and not GG_SKIP.match((title or '').strip()) and not GG_OFFTOPIC.search(title or '')
def tidy(t):
    # ALL-CAPS federal titles read badly: switch to title case, keeping short acronyms
    if t.isupper() and len(t) > 12:
        t = ' '.join(w if (len(w) <= 4 and w.isalpha() and w not in ('LAND', 'ACT', 'AND', 'FOR', 'THE', 'OF')) else w.capitalize() for w in t.split())
    return t
def from_grants_gov():
    seen = {}
    for who, elig in GG_GROUPS:
        start = 0
        while True:
            body = json.dumps({'rows': 250, 'startRecordNum': start, 'oppStatuses': 'forecasted|posted', 'eligibilities': elig, 'fundingCategories': GG_CATS, 'keyword': ''}).encode()
            req = urllib.request.Request('https://api.grants.gov/v1/api/search2', data=body, headers=UA)
            d = json.load(urllib.request.urlopen(req, timeout=60)).get('data', {})
            hits = d.get('oppHits', [])
            for h in hits:
                r = seen.setdefault(h['id'], {'h': h, 'who': set()}); r['who'].add(who)
            start += len(hits)
            if not hits or start >= int(d.get('hitCount', 0)) or start >= 1500: break
    out = []
    for oid, r in seen.items():
        h = r['h']; who = sorted(w for w in r['who'] if w != 'any')
        if not gg_keep(h.get('agencyCode') or h.get('agency') or '', h.get('title')): continue
        def iso(s):
            m = re.match(r'(\d{2})/(\d{2})/(\d{4})', s or ''); return '%s-%s-%s' % (m.group(3), m.group(1), m.group(2)) if m else ''
        out.append(compact({'id': 'gg:' + str(oid), 'name': tidy(html.unescape(h.get('title', '')).strip()), 'provider': h.get('agencyName') or h.get('agencyCode') or 'Federal agency', 'agency': h.get('agencyCode') or '', 'level': 'federal', 'kind': 'grant',
            'summary': 'Federal funding opportunity %s from %s. Full eligibility, amounts and instructions are in the Grants.gov listing.' % (h.get('number', ''), h.get('agencyName') or h.get('agencyCode') or 'a federal agency'),
            'geo': 'national', 'availability': 'open' if h.get('oppStatus') == 'posted' else 'upcoming', 'deadline': iso(h.get('closeDate')), 'opened': iso(h.get('openDate')),
            'url': 'https://www.grants.gov/search-results-detail/%s' % oid, 'source_url': 'https://www.grants.gov/', 'source': 'grants.gov',
            'uses': tags(h.get('title', ''), USES), 'who': who or ['any']}))
    return out

def main():
    nav = json.load(open(os.path.join(DATA, 'navigator_fundings_tags.json')))
    atlas = from_atlas(nav); have = {p['id'].split(':', 1)[1] for p in atlas}
    curated = from_curated(); state = from_navigator(nav, have)
    names = {re.sub(r'\W+', ' ', p['name'].lower()).strip() for p in atlas + curated}
    state = [p for p in state if re.sub(r'\W+', ' ', p['name'].lower()).strip() not in names]
    log = []
    try:
        fed = from_grants_gov(); log.append({'source': 'grants.gov', 'ok': True, 'count': len(fed)})
    except Exception as e:
        fed = []; log.append({'source': 'grants.gov', 'ok': False, 'error': str(e)[:200]})
        try:   # keep last week's federal listings rather than dropping them
            fed = [{**p, 'name': tidy(html.unescape(p['name']))} for p in json.load(open(OUT))['programs'] if p.get('source') == 'grants.gov' and gg_keep(p.get('agency') or p.get('provider'), html.unescape(p.get('name', '')))]
        except Exception: pass
    progs = atlas + curated + state + fed
    today = datetime.date.today().isoformat()
    for p in progs:   # deadlines: dates go in 'deadline', wording in 'deadlineNote'
        d = p.get('deadline', '')
        if d and not iso_date(d): p['deadlineNote'] = d; p.pop('deadline')
        elif d: p['deadline'] = iso_date(d)
        p['uses'] = sorted(set('workforce' if u == 'hiring' else u for u in p.get('uses', [])))
        lo, hi = amounts(p.get('amount', '')) if p.get('amount') and not re.match(r'^(unknown|amount and terms unknown)', p.get('amount', ''), re.I) else (None, None)
        p.pop('amountMin', None); p.pop('amountMax', None)
        if hi: p['amountMax'] = int(hi)
        if lo and hi and lo < hi: p['amountMin'] = int(lo)
    for p in progs:   # a past deadline means closed, whatever the source said
        if p.get('deadline') and re.match(r'\d{4}-\d{2}-\d{2}', p['deadline']) and p['deadline'] < today and p.get('availability') in ('open', 'upcoming', 'rolling', 'unknown'): p['availability'] = 'closed'
    out = {'asOf': today, 'counts': {'total': len(progs), 'atlas': len(atlas), 'curated': len(curated), 'state': len(state), 'federal_live': len(fed),
           'open_or_rolling': sum(1 for p in progs if p.get('availability') in ('open', 'rolling'))}, 'log': log,
           'sources': {'atlas': 'Trenton Forward Atlas capital catalog (approved records)', 'curated': 'Added by Trenton Forward from official pages',
                       'state': 'Business.NJ.gov funding library (MIT License, New Jersey Innovation Authority)', 'grants.gov': 'Grants.gov live federal listings (refreshed weekly)'},
           'programs': progs}
    json.dump(out, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(json.dumps(out['counts'])); print(json.dumps(log))

if __name__ == '__main__':
    main()
