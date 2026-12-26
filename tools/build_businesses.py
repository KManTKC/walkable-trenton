"""Builds site/atlas/businesses.json: every approved business location in Trenton, for the map.

Source: tools/data/lovable_business_locations_all.json, a read-only export of the Atlas
business_locations table (approved, open, with coordinates). Those records come from
Overture Maps places (CDLA-Permissive-2.0).

Rules: inside Trenton's city limits; no ATMs, money counters, kiosks or judges;
nothing the directory review found outside Trenton, unnamed or residential; and no listing that is just a person's name
(it could point to someone's home). Writes tools/data/businesses_review.md.
"""
import json, re, pathlib, collections
import build_directory as bd
import match_business as mb

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'tools/data'; OUT = ROOT / 'site/atlas'

# Map groups, in the order shown on the map panel. First match wins.
GROUPS = [
    ('food', 'Food and drink', r'restaurant|eatery|bar$|^bar|pub|coffee|cafe|bakery|fast_food|food_truck|dessert|ice_cream|juice|caterer|winery|brewery|deli'),
    ('shop', 'Shops', r'store|shop|dealer|market|boutique|retail|florist|pharmacy|jewelry|gallery'),
    ('care', 'Personal and home services', r'beauty|salon|barber|nail|spa|laundry|home_service|automotive|auto_|car_wash|repair|cleaning|pet|tailor|wedding|event|photograph|moving|storage|locksmith'),
    ('health', 'Health care', r'health|medical|dental|clinic|hospital|diagnostic|doctor|physician|therap|wellness|outpatient|senior_living|nursing|counsel|optometr|chiropract|pharmac'),
    ('pro', 'Professional and finance', r'financial|bank|credit_union|insurance|legal|attorney|law|real_estate|housing|professional|b2b|technical|design|media|corporate|consult|account|tax|business'),
    ('faith', 'Places of worship', r'worship|religious|church|mosque|synagogue|temple'),
    ('community', 'Community organizations', r'social|civic|family|youth|community_center|community_service|food_bank|labor_union|nonprofit|charity|shelter'),
    ('gov', 'Government', r'government|courthouse|court|post_office|police|fire_station|library|civic_center|community_and_government|embassy'),
    ('learn', 'Schools and learning', r'school|college|universit|preschool|learning|education|tutor|daycare|child_care'),
    ('fun', 'Arts, recreation and lodging', r'museum|theat|arts|music|gym|sport|fitness|park|recreation|lodging|hotel|motel|club|venue|entertainment'),
    ('industry', 'Industry and logistics', r'manufactur|supplier|distributor|shipping|delivery|warehouse|logistic|wholesale|construction|contractor|industrial'),
]
GRX = [(k, l, re.compile(rx)) for k, l, rx in GROUPS]
def group(cat):
    for k, l, rx in GRX:
        if rx.search(cat or ''): return k
    return 'other'

PEOPLE = set(json.load(open(D / 'businesses_people.json'))['names'])
TITLE = re.compile(r"^dr\.?\s|,?\s(md|m\.d\.|dds|dmd|esq|cpa|lcsw|phd|d\.o\.)\.?$", re.I)

_OV = json.load(open(D / 'directory_overrides.json'))['drop']
# From the Network drop list, only the reasons that also apply to a map of businesses.
MAPDROP = {n for n, why in _OV.items() if re.search(r"person|outside|new york|residen|no usable name|closed|hotspot", why, re.I)}
def map_excluded(name):
    return (name in MAPDROP or bool(re.match(r'^honorable\b', name, re.I)) or bool(bd.COUNTER.search(name))
            or bool(re.search(r'\batm\b|parking (facility|lot|garage)', name, re.I)))

def main():
    rows = json.load(open(D / 'lovable_business_locations_all.json'))['rows']
    mb.index_props(json.load(open(OUT / 'props.json'))['rows'])
    out, drop, seen = [], collections.defaultdict(list), {}
    for r in rows:
        name = re.sub(r'&amp;?', '&', (r.get('name') or '')).strip()
        la, lo = r.get('latitude'), r.get('longitude')
        if not name or la is None: drop['no name or location'].append(name); continue
        if not bd.inside(la, lo): drop['outside Trenton'].append(name); continue
        if map_excluded(name): drop['quality rules (ATMs, kiosks, judges, no usable name, outside Trenton, residences)'].append(name); continue
        if name in PEOPLE or TITLE.search(name): drop['just a person’s name'].append(name); continue
        key = bd.norm(name) + '|' + bd.norm(r.get('address') or '')
        if key in seen: drop['duplicate'].append(name); continue
        seen[key] = 1
        rec = {'n': name, 'a': (r.get('address') or '').strip(), 'lat': round(la, 6), 'lng': round(lo, 6),
               'g': group(r.get('category')), 'c': bd.NICE(r.get('category') or 'business')}
        p = bd.phone(r.get('phone'))
        if p: rec['ph'] = p
        m = mb.match(rec)
        if m: rec['p'] = m[1][0]
        w = (r.get('website') or '').strip()
        if w.startswith('http'): rec['w'] = w
        out.append(rec)
    out.sort(key=lambda x: (x['g'], x['n'].lower()))
    cnt = collections.Counter(x['g'] for x in out)
    groups = [{'key': k, 'label': l, 'n': cnt.get(k, 0)} for k, l, _ in GROUPS] + [{'key': 'other', 'label': 'Other', 'n': cnt.get('other', 0)}]
    json.dump({'asOf': '2026-11-28', 'note': 'Business locations from Overture Maps places (CDLA-Permissive-2.0), approved in Atlas.',
               'groups': [g for g in groups if g['n']], 'places': out}, open(OUT / 'businesses.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    with open(D / 'businesses_review.md', 'w') as f:
        f.write(f'# Businesses on the map\n\n{len(out)} shown of {len(rows)} approved records. {sum(1 for x in out if "p" in x)} are linked to the property they sit on.\n\n')
        for g in groups: f.write(f"- {g['label']}: {g['n']}\n")
        for why, names in drop.items():
            f.write(f'\n## Left out: {why} ({len(names)})\n\n' + ''.join(f'- {n}\n' for n in sorted(names)))
    linked = sum(1 for x in out if 'p' in x)
    print(len(out), 'linked to a property:', linked, dict(cnt), {k: len(v) for k, v in drop.items()})

if __name__ == '__main__':
    main()
