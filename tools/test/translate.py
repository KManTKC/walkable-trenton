# Picking Spanish or Kreyòl must translate the whole platform, and switching back must restore English exactly.
import sys,os,json
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import srv; srv.up()
from playwright.sync_api import sync_playwright
stub=open(H+'/fake-mapbox.js').read();cfg=open(H+'/../../site/atlas/config.js').read()+"\nwindow.ATLAS_CONFIG.mapboxToken='pk.test';"
# English phrases that must NOT be visible once a language is picked (one or more per screen)
MUST_GO={'ask':['What are you trying to get done in Trenton?','Find a property'],'capital':['Capital and incentives','What is the money for?'],
 'workforce':['Learn a skill or find a job'],'places':['Every business and organization in Trenton.'],'explore':['Every tool in Atlas.'],
 'profile':['Zoning and planning','Get the deal done','Key facts','Sources and dates'],'map':['Map layers','Vacant land']}
bad=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for lang in ['es','ht']:
    for vp,mob in [({'width':1280,'height':860},False),({'width':390,'height':844},True)]:
      pg=b.new_context(viewport=vp,is_mobile=mob,has_touch=mob).new_page();errs=[]
      pg.on('pageerror',lambda e:errs.append(str(e)))
      pg.route('**/api.mapbox.com/**',lambda r:r.abort());pg.route('**/maps.nj.gov/**',lambda r:r.abort())
      pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
      pg.route('**/atlas/config.js*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=cfg))
      pg.add_init_script("localStorage.setItem('atlas.lang','%s')"%lang)
      pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
      dev='phone' if mob else 'computer'
      def check(where):
        txt=pg.evaluate("document.body.innerText")
        for s in MUST_GO[where]:
          if s in txt:bad.append(f'{lang}/{dev}: still English on {where}: "{s}"')
      check('ask')
      for v in ['capital','workforce','places','explore']:
        pg.evaluate("v=>AtlasDebug.show(v)",v);pg.wait_for_timeout(900);check(v)
      pg.evaluate("AtlasDebug.profile(Ask.rows()[100][0])");pg.wait_for_timeout(1200)
      pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)");pg.wait_for_timeout(300);check('profile')
      pg.keyboard.press('Escape');pg.evaluate("AtlasDebug.show('map')");pg.wait_for_timeout(700);pg.click('#mLayers');pg.wait_for_timeout(400);check('map')
      # back to English: everything restored
      pg.keyboard.press('Escape');pg.evaluate("AtlasDebug.show('capital')");pg.wait_for_timeout(400);pg.evaluate("ATLANG.set('en')");pg.wait_for_timeout(700)
      txt=pg.evaluate("document.body.innerText")
      for s in ['Capital and incentives','What is the money for?']:
        if s not in txt:bad.append(f'{lang}/{dev}: English not restored: "{s}"')
      if errs:bad.append(f'{lang}/{dev}: errors {errs[:2]}')
      pg.close()
  b.close()
print(json.dumps(bad,indent=0,ensure_ascii=False));print('TRANSLATION OK' if not bad else 'TRANSLATION FAILED')
