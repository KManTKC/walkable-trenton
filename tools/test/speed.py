# Atlas must stay fast. Fails if opening a tool, answering, or opening a property gets slower than its budget.
# Computer at full speed, and a phone with the processor slowed 4x (an older phone). Budgets are about 3x today's times.
import sys,os,time,json
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import srv; srv.up()
from playwright.sync_api import sync_playwright
stub=open(H+'/fake-mapbox.js').read();cfg=open(H+'/../../site/atlas/config.js').read()+"\nwindow.ATLAS_CONFIG.mapboxToken='pk.test';"
BUDGET={'computer':{'load':2.0,'tool':150,'answer':200,'property':250,'freeze':200,'layer':150},'phone':{'load':4.0,'tool':400,'answer':400,'property':600,'freeze':600,'layer':400}}
bad=[];report={}
with sync_playwright() as p:
  b=p.chromium.launch()
  for name,vp,mob,cpu in [('computer',{'width':1280,'height':800},False,1),('phone',{'width':390,'height':844},True,4)]:
    for lang in ['en','es']:
      ctx=b.new_context(viewport=vp,is_mobile=mob,has_touch=mob);pg=ctx.new_page()
      ctx.new_cdp_session(pg).send('Emulation.setCPUThrottlingRate',{'rate':cpu})
      pg.route('**/api.mapbox.com/**',lambda r:r.abort());pg.route('**/maps.nj.gov/**',lambda r:r.abort())
      pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
      pg.route('**/atlas/config.js*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=cfg))
      pg.add_init_script("localStorage.setItem('atlas.lang','%s');window.__lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__lt.push([e.startTime,e.duration]))).observe({type:'longtask',buffered:true})"%lang)
      t0=time.time();pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=60000);load=round(time.time()-t0,2)
      t_ready=pg.evaluate('performance.now()');pg.wait_for_timeout(4000)
      B=BUDGET[name];r={'load':load}
      # the longest freeze in the first 4 seconds after Atlas is ready: how long a tap could wait
      fr=max([d for st,d in pg.evaluate('window.__lt') if st>=t_ready-50]+[0]);r['freeze']=round(fr)
      if fr>B['freeze']:bad.append(f'{name}/{lang}: a tap could wait {round(fr)}ms right after opening (budget {B["freeze"]}ms)')
      if load>B['load']:bad.append(f'{name}/{lang}: opening took {load}s (budget {B["load"]}s)')
      T="async js=>{const t=performance.now();await eval(js);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return Math.round(performance.now()-t)}"
      for v in ['capital','workforce','places','explore','map','ask']:
        pg.evaluate("v=>AtlasDebug.show(v)",v);pg.wait_for_timeout(300);pg.evaluate("AtlasDebug.show('ask')");pg.wait_for_timeout(200)  # first open loads its data; time the second
        ms=pg.evaluate(T,"AtlasDebug.show('%s')"%v);r[v]=ms
        if ms>B['tool']:bad.append(f'{name}/{lang}: opening {v} took {ms}ms (budget {B["tool"]}ms)')
      ms=pg.evaluate(T,"AtlasDebug.run('vacant lots on Broad St')");r['answer']=ms
      if ms>B['answer']:bad.append(f'{name}/{lang}: answering took {ms}ms (budget {B["answer"]}ms)')
      ms=pg.evaluate(T,"AtlasDebug.profile(Ask.rows()[100][0])");r['property']=ms
      if ms>B['property']:bad.append(f'{name}/{lang}: opening a property took {ms}ms (budget {B["property"]}ms)')
      ms=pg.evaluate(T,"AtlasLayers.set(['oz','redev'],true)");r['layer']=ms
      if ms>B['layer']:bad.append(f'{name}/{lang}: switching map layers took {ms}ms (budget {B["layer"]}ms)')
      report[f'{name}/{lang}']=r;ctx.close()
  b.close()
print(json.dumps(report));print(json.dumps(bad));print('SPEED OK' if not bad else 'SPEED FAILED')
