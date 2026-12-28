import os,sys
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
sys.path.insert(0,os.path.dirname(__file__))
import os,sys,subprocess,time,json
from playwright.sync_api import sync_playwright
import srv
stub=open(ROOT+'/tools/test/fake-mapbox.js').read();out=os.path.join(ROOT,'tools','test','out');os.makedirs(out,exist_ok=True)
def run(name,vp,mobile):
  with sync_playwright() as p:
    b=p.chromium.launch();ctx=b.new_context(viewport=vp,device_scale_factor=1,is_mobile=mobile,has_touch=mobile,color_scheme='dark');pg=ctx.new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/maps.nj.gov/**',lambda r:r.abort());pg.route('**/api.mapbox.com/**',lambda r:r.abort())
    pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
    pg.route('**/mapbox-gl.css',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
    pg.route('**/atlas/config.js*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=open(ROOT+'/site/atlas/config.js').read()+"\nwindow.ATLAS_CONFIG.mapboxToken='pk.test';"))
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("typeof Ask!==\"undefined\"&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
    r={}
    r['focused_on_open']=pg.evaluate("document.activeElement&&document.activeElement.id")
    pg.screenshot(path=f'{out}/{name}-1home.png')
    # same button toggles
    pg.click('#scope');r['scope_open']=pg.evaluate("!document.getElementById('menuBox').hidden");pg.click('#scope');pg.wait_for_timeout(200);r['scope_closed']=pg.evaluate("document.getElementById('menuBox').hidden")
    pg.evaluate("AtlasDebug.show('map')");pg.wait_for_timeout(1500)
    r['zoom_buttons']=pg.evaluate("!!document.querySelector('.mapboxgl-ctrl-zoom-in')");r['stick']=pg.evaluate("!!document.querySelector('.campad .cp-base')")
    bb=pg.evaluate("(()=>{const b=document.querySelector('.campad .cp-base').getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2]})()")
    pg.mouse.move(*bb);pg.mouse.down();pg.mouse.move(bb[0]+25,bb[1]-10,steps=4);pg.wait_for_timeout(300);pg.mouse.up();r['stick_panned']=pg.evaluate("__drawn.pan||0")
    rid=pg.evaluate("Ask.byId('NJP-111139012')?'NJP-111139012':Ask.rows()[100][0]")
    pg.evaluate(f"AtlasDebug&&0;openProfile(Ask.byId('{rid}'))") if False else pg.evaluate(f"document.dispatchEvent(new Event('x'));window.__op=Ask.byId('{rid}')")
    pg.evaluate("AtlasDebug.profile(__op[0]);AtlasDebug.sel(__op[0])");pg.wait_for_timeout(1200)
    r['profile_half']=pg.evaluate("document.getElementById('profile').className");r['profile_top']=pg.evaluate("Math.round(document.getElementById('profile').getBoundingClientRect().top)")
    pg.screenshot(path=f'{out}/{name}-2profile.png')
    pg.evaluate("document.getElementById('pbody').scrollTop=60");pg.wait_for_timeout(500);r['after_scroll']=pg.evaluate("document.getElementById('profile').className")
    pg.evaluate("document.getElementById('pclose').click()");pg.wait_for_timeout(400)
    pg.click('#mAsm');pg.wait_for_timeout(300)
    ids=pg.evaluate("Ask.rows().filter(x=>x[2]==='3901').slice(0,3).map(x=>x[0])")
    for i in ids: pg.evaluate(f"AtlasDebug.profile('{i}')")
    r['profile_open_while_asm']=pg.evaluate("document.getElementById('profile').classList.contains('open')")
    r['asm_h']=pg.evaluate("Math.round(document.getElementById('asmBar').getBoundingClientRect().height)")
    pg.wait_for_timeout(600);r['asm']=pg.evaluate("[AtlasDebug.asmState().ids.length,document.getElementById('asmBar').hidden,document.getElementById('asmBar').innerText.slice(0,200)]")
    pg.screenshot(path=f'{out}/{name}-3asm.png')
    pg.click('#mAsm');r['asm_mode_off']=pg.evaluate("AtlasDebug.asmState().on")
    r['errs']=errs;print(name,json.dumps(r,indent=0));b.close()
run('phone',{'width':390,'height':844},True)
run('ipadp',{'width':820,'height':1180},True)
run('desk',{'width':1440,'height':900},False)
