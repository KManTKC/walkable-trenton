#!/usr/bin/env python3
"""Regression check: layers must draw in every view (flat map dots, 3D model colours, 3D photo parcels).
Run from the repo root:  python3 tools/test/check_layers.py   (needs: pip install playwright && playwright install chromium)
Serves site/ locally, swaps Mapbox GL for a recording stand-in, and fails if any view would draw nothing or crash."""
import os, subprocess, sys, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8099'], cwd=os.path.join(ROOT, 'site'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); stub = open(os.path.join(ROOT, 'tools/test/fake-mapbox.js')).read(); bad = []
try:
    with sync_playwright() as p:
        pg = p.chromium.launch().new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/maps.nj.gov/**', lambda r: r.abort())
        pg.route('**/mapbox-gl.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=stub))
        pg.route('**/mapbox-gl.css', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        # The public repo has no Mapbox key (GitHub blocks it); give the stand-in a placeholder so the map starts
        pg.route('**/config.js*', lambda r: r.fulfill(status=200, content_type='application/javascript', body=open(os.path.join(ROOT, 'site/atlas/config.js')).read() + "\nwindow.ATLAS_CONFIG.mapboxToken='pk.test';"))
        pg.goto('http://127.0.0.1:8099/atlas/'); pg.wait_for_timeout(4000)
        res = pg.evaluate('AtlasHealth()')
        bad += [f"{x['id']}: {x['why']}" for x in res['results'] if x['status'] == 'fail']
        pg.evaluate("document.querySelector('nav [data-view=map]').click()"); pg.wait_for_timeout(1500)
        for keys, every in [(['city', 'vacant'], False), (['city', 'vacant', 'redev'], True), (['sale'], True)]:
            hits = pg.evaluate('([k,a])=>AtlasLayers.set(k,a).hits', [keys, every]); drawn = pg.evaluate('__drawn.markers')
            if drawn != hits: bad.append(f'map drew {drawn} of {hits} for {keys}')
        bad += errs
finally:
    srv.terminate()
print('\n'.join(bad) if bad else 'All views draw layers correctly.'); sys.exit(1 if bad else 0)
