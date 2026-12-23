#!/usr/bin/env python3
"""Check whether Mercer County has published a newer "Breakdown of General Tax Rate", and read Trenton's rate from it.

Source: NJ Division of Taxation abstracts (the county site refuses automated requests, so it is not used).
Writes site/atlas/taxrate.json: {year, rate, source, checked, line}. The raw Trenton line is kept so a person can
confirm the number was read correctly. Atlas uses the newest year it finds; the previous value stays in the history list.
Needs pdftotext (poppler-utils).
"""
import json, re, os, sys, datetime, subprocess, tempfile, urllib.request, urllib.parse, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site/atlas/taxrate.json')
UA = {'User-Agent': 'Mozilla/5.0 (TrentonForwardAtlas data refresh)'}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
        return r.read()

def main():
    """Official source: NJ Division of Taxation, annual Abstract of Ratables for Mercer County (includes the
    breakdown of general tax rates). Tries this year, then earlier years, and uses the newest one published."""
    this = datetime.date.today().year
    old = json.load(open(OUT)) if os.path.exists(OUT) else {}
    found = None
    for year in range(this, this - 3, -1):
        for name in ('Mercer%d.pdf' % year, 'mercer%d.pdf' % year):
            url = 'https://www.nj.gov/treasury/taxation/pdf/lpt/ratables/' + name
            try:
                data = get(url)
                if data[:4] == b'%PDF': found = (year, url, data); break
            except Exception:
                pass
        if found: break
    if not found: raise SystemExit('No Mercer County abstract found for %d-%d' % (this - 2, this))
    year, url, data = found
    with tempfile.TemporaryDirectory() as d:
        pdf = os.path.join(d, 'r.pdf'); open(pdf, 'wb').write(data)
        text = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True, check=True).stdout
        ocr = False
        if not re.search(r'trenton', text, re.I):   # scanned PDF with no text layer: read it with OCR
            ocr = True
            subprocess.run(['pdftoppm', '-r', '300', '-gray', pdf, os.path.join(d, 'pg')], check=True)
            text = ''
            for img in sorted(f for f in os.listdir(d) if f.startswith('pg')):
                text += subprocess.run(['tesseract', os.path.join(d, img), '-', '--psm', '6'], capture_output=True, text=True).stdout + '\n'
    # the "breakdown of general tax rate" table lists component rates per district, then the total general rate
    lines = [re.sub(r'\s+', ' ', l).strip() for l in text.splitlines() if re.search(r'\bTrenton\b', l, re.I)]
    cand = []
    for l in lines:
        nums = [float(n) for n in re.findall(r'(?<![\d.])\d{1,2}\.\d{3}(?![\d])', l)]
        m = re.search(r'Trenton City\s+(\d{1,2}\.\d{3})\s+\d{2}\.\d{2}%', l)   # abstract: general tax rate, then equalization ratio
        if m: cand.insert(0, (l, float(m.group(1))))
        elif len(nums) >= 3: cand.append((l, max(nums)))
    if not cand:
        near = [re.sub(r'\s+', ' ', l) for l in text.splitlines() if re.search(r'renton|TRENTON|E 11|11 ', l)][:8]
        print('Lines that mention Trenton:', json.dumps(near)); print('Text length:', len(text), 'OCR:', ocr)
        print('Sample:', json.dumps(text[:600]))
        raise SystemExit('Trenton rate line not found in %s' % url)
    line, rate = cand[0]
    hist = old.get('history', [])
    if old.get('year') and old.get('year') != year: hist = [{k: old[k] for k in ('year', 'rate', 'source') if k in old}] + hist
    confirmed = old.get('year') == year and old.get('rate') == rate and old.get('confirmed', False)
    keep = {k: old[k] for k in ('confirmedBy', 'confirmedOn') if confirmed and k in old}
    out = {**keep, 'year': year, 'rate': rate, 'confirmed': bool(confirmed), 'readBy': 'OCR (scanned PDF): a person must confirm' if ocr else 'PDF text: a person must confirm',
           'current': old.get('current') or {'year': 2025, 'rate': 5.890, 'source': 'Mercer County 2025 Breakdown of General Tax Rate'}, 'source': url, 'publisher': 'NJ Division of Taxation, Abstract of Ratables (Mercer County)',
           'checked': datetime.date.today().isoformat(), 'line': line, 'otherTrentonLines': [c[0] for c in cand[1:4]], 'history': hist[:10]}
    json.dump(out, open(OUT, 'w'), indent=1)
    print(json.dumps({k: out[k] for k in ('year', 'rate', 'source', 'line')}))

if __name__ == '__main__':
    main()
