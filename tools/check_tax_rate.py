#!/usr/bin/env python3
"""Check whether Mercer County has published a newer "Breakdown of General Tax Rate", and read Trenton's rate from it.

Source: Mercer County Board of Taxation, https://www.mercercounty.org/government/board-of-taxation/tax-rates
Writes site/atlas/taxrate.json: {year, rate, source, checked, line}. The raw Trenton line is kept so a person can
confirm the number was read correctly. Atlas uses the newest year it finds; the previous value stays in the history list.
Needs pdftotext (poppler-utils).
"""
import json, re, os, sys, datetime, subprocess, tempfile, urllib.request, urllib.parse, html

PAGE = 'https://www.mercercounty.org/government/board-of-taxation/tax-rates'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site/atlas/taxrate.json')
UA = {'User-Agent': 'Mozilla/5.0 (TrentonForwardAtlas data refresh)'}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
        return r.read()

def main():
    page = get(PAGE).decode('utf-8', 'replace')
    links = []
    for href, text in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', page, flags=re.S | re.I):
        t = html.unescape(re.sub('<[^>]+>', '', text)).strip()
        m = re.match(r'(\d{4})\s+Breakdown of General Tax Rate', t, re.I)
        if m: links.append((int(m.group(1)), urllib.parse.urljoin(PAGE, html.unescape(href))))
    if not links: raise SystemExit('No "Breakdown of General Tax Rate" links found on the county page')
    year, url = max(links)
    old = json.load(open(OUT)) if os.path.exists(OUT) else {}
    with tempfile.TemporaryDirectory() as d:
        pdf = os.path.join(d, 'r.pdf'); open(pdf, 'wb').write(get(url))
        text = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True, check=True).stdout
    lines = [l for l in text.splitlines() if re.search(r'\bTrenton\b', l, re.I)]
    if not lines: raise SystemExit('Trenton not found in the %d breakdown' % year)
    line = re.sub(r'\s+', ' ', lines[0]).strip()
    nums = re.findall(r'\d+\.\d{3}', line)   # tax-rate columns are written with three decimals
    # The breakdown lists component rates, then the total general tax rate. The total is the largest rate on the line.
    rate = max(float(n) for n in nums) if nums else None
    hist = old.get('history', [])
    if old.get('year') and old.get('year') != year: hist = [{k: old[k] for k in ('year', 'rate', 'source') if k in old}] + hist
    out = {'year': year, 'rate': rate, 'source': url, 'page': PAGE, 'checked': datetime.date.today().isoformat(),
           'line': line, 'allYearsFound': sorted({y for y, _ in links}), 'history': hist[:10]}
    json.dump(out, open(OUT, 'w'), indent=1)
    print(json.dumps({k: out[k] for k in ('year', 'rate', 'line')}))

if __name__ == '__main__':
    main()
