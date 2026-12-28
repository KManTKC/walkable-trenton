import os,sys
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
sys.path.insert(0,os.path.dirname(__file__))
import os,sys,json
from playwright.sync_api import sync_playwright
import srv
stub=open(ROOT+'/tools/test/fake-mapbox.js').read();out=os.path.join(ROOT,'tools','test','out')
def run(name,vp,mobile):
  with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_context(viewport=vp,is_mobile=mobile,has_touch=mobile,color_scheme='dark').new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/maps.nj.gov/**',lambda r:r.abort());pg.route('**/api.mapbox.com/**',lambda r:r.abort())
    pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
    pg.route('**/mapbox-gl.css',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
    pg.route('**/atlas/config.js*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=open(ROOT+'/site/atlas/config.js').read()+"\nwindow.ATLAS_CONFIG.mapboxToken='pk.test';"))
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("typeof Ask!=='undefined'&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
    pg.evaluate("AtlasDebug.show('map')");pg.wait_for_timeout(800);r={}
    r['topNew_visible']=pg.evaluate("getComputedStyle(document.getElementById('topNew')).visibility+'/'+getComputedStyle(document.querySelector('.top')).display")
    r['mChat']=pg.evaluate("getComputedStyle(document.getElementById('mChat')).display")
    if 'visible/' in r['topNew_visible'] and 'none' not in r['topNew_visible']: pg.click('#topNew')
    else: pg.evaluate("document.getElementById('dockPill').click()")
    pg.wait_for_timeout(500);r['docked']=pg.evaluate("AtlasDebug.docked()");r['title']=pg.evaluate("document.getElementById('dockTitle').textContent")
    pg.screenshot(path=f'{out}/{name}-d1.png')
    pg.evaluate("AtlasDebug.run('vacant lots on Perry St')");pg.wait_for_timeout(1200)
    r['steps']=pg.evaluate("[...document.querySelectorAll('#dock .mapsteps')].map(x=>x.innerText.slice(0,160))");r['res']=pg.evaluate("__drawn.src.res")
    pg.screenshot(path=f'{out}/{name}-d2.png')
    pg.evaluate("AtlasDebug.run('Assemble these as one site')");pg.wait_for_timeout(1000);r['asm']=pg.evaluate("AtlasDebug.asmState().ids.length")
    pg.evaluate("AtlasDebug.run('show it in 3D')");pg.wait_for_timeout(600);r['view']=pg.evaluate("AtlasDebug.view()")
    pg.screenshot(path=f'{out}/{name}-d3.png')
    pg.click('#topNew') if mobile else pg.evaluate("document.getElementById('dockMin').click()")
    pg.wait_for_timeout(300);r['closed']=not pg.evaluate("AtlasDebug.docked()")
    r['errs']=errs;print(name,json.dumps(r));b.close()
run('phone',{'width':390,'height':844},True);run('ipadp',{'width':820,'height':1180},True);run('desk',{'width':1440,'height':900},False)
