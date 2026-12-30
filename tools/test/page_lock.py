# The page itself must never move: answers scroll only their panel, and anything that does move the page is put back.
# Runs on computer, iPad and phone sizes; also forces the page to move (as Safari can) and checks it snaps back.
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import srv; srv.up()
from playwright.sync_api import sync_playwright
stub=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fake-mapbox.js')).read()
POS="(()=>{const r=document.scrollingElement;return [r.scrollTop,r.scrollLeft,document.body.scrollTop,document.getElementById('app').getBoundingClientRect().top|0]})()"
bad=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for name,vp,mob in [('computer',{'width':1091,'height':720},False),('ipad',{'width':1024,'height':1366},True),('phone',{'width':390,'height':844},True)]:
    pg=b.new_context(viewport=vp,is_mobile=mob,has_touch=mob).new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/api.mapbox.com/**',lambda r:r.abort())
    pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(600)
    for q in ['Find a property','vacant lots on broad street','narrow it down to three organizations where I should start','What’s at 155 N Broad St?']:
      pg.evaluate("t=>AtlasDebug.run(t)",q);pg.wait_for_timeout(1300)
      pos=pg.evaluate(POS)
      if any(pos):bad.append((name,'after question',q[:30],pos))
    # force the page to move the way Safari does, with a taller page, then make sure it is put back
    pg.evaluate("document.body.blur&&document.activeElement&&document.activeElement.blur();const d=document.createElement('div');d.id='tallTest';d.style.height='400px';document.body.append(d);document.scrollingElement.scrollTop=200;window.dispatchEvent(new Event('scroll'))")
    pg.wait_for_timeout(300)
    pos=pg.evaluate(POS)
    if any(pos):bad.append((name,'forced move not undone',pos))
    pg.evaluate("document.getElementById('tallTest').remove()")
    for v in ['capital','workforce','places','explore','ask']:
      pg.evaluate("v=>AtlasDebug.show(v)",v);pg.wait_for_timeout(500)
      pos=pg.evaluate(POS)
      if any(pos):bad.append((name,'view',v,pos))
    if errs:bad.append((name,'errors',errs[:2]))
    pg.close()
  b.close()
print(json.dumps(bad))
print('PAGE LOCK OK' if not bad else 'PAGE LOCK FAILED')
