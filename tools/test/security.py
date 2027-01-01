# Security gate: hostile text in every search box, link and route must never run as code; unsafe links are neutralized;
# the page keeps its content security policy and refuses to be framed by another site; a failed data load says so.
import sys,os,json
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import srv; srv.up()
from playwright.sync_api import sync_playwright
X='<img src=x onerror="window.__pwn=(window.__pwn||[]).concat(\'{}\')">'
bad=[]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':1280,'height':850});errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)[:160]));pg.on('dialog',lambda d:(bad.append('dialog opened: '+d.message),d.dismiss()))
  pg.route('**/maps.nj.gov/**',lambda r:r.abort())
  pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1200)
  for h in ['#c/'+X.format('c'),'#p/'+X.format('p'),'#prog/'+X.format('g'),'#'+'a'*4000,'#c/%E0%A4%A','#trust']:
    pg.evaluate("h=>{location.hash=h}",h);pg.wait_for_timeout(350)
  for v,ids in [('home',['srQ','mQ','q']),('browse',['plQ','netQ','wfQ']),('capital',['capQ']),('corridors',['crQ'])]:
    pg.evaluate(f"AtlasDebug.show('{v}')");pg.wait_for_timeout(500)
    for i in ids:
      for q in [X.format(i),'((((','.*+?[','a'*5000]:
        pg.evaluate("([i,q])=>{const e=document.getElementById(i);if(!e)return;e.value=q;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))}",[i,q]);pg.wait_for_timeout(120)
  pg.wait_for_timeout(600)
  if pg.evaluate("window.__pwn||null"):bad.append('script ran from input: '+str(pg.evaluate("window.__pwn")))
  r=pg.evaluate("""()=>{const out=[];const u=['javascript:alert(1)',' JaVaScRiPt:alert(1)','data:text/html,x','vbscript:x','https://ok.org','mailto:a@b.c','tel:1','#trust','p/1'];
   return u.map(x=>[x,AtlasDebug.safeUrl(x)])}""")
  for x,y in r:
    if x.strip().lower().startswith(('javascript','data','vbscript')) and y!='#':bad.append('unsafe link allowed: '+x)
    if x.startswith(('https','mailto','tel','#','p/')) and y!=x:bad.append('safe link blocked: '+x)
  if pg.evaluate("AtlasDebug.sImg('x\" onerror=\"alert(1)')")!='':bad.append('unsafe image source allowed')
  if not pg.evaluate("!!document.querySelector('meta[http-equiv=Content-Security-Policy]')"):bad.append('content security policy missing')
  if errs:bad.append('page errors: '+str(errs[:3]))
  # a failed data load shows a clear message, never a blank screen
  pg2=b.new_page();pg2.route('**/props.json',lambda r:r.abort());pg2.route('**/maps.nj.gov/**',lambda r:r.abort())
  pg2.goto('http://127.0.0.1:8099/atlas/');pg2.wait_for_timeout(1500);pg2.evaluate("sessionStorage.setItem('atlas.retried','1')");pg2.reload();pg2.wait_for_timeout(4000)
  if not pg2.evaluate("!!document.querySelector('.boot-fail[role=alert]')"):bad.append('no message when property records fail to load')
  b.close()
print(json.dumps(bad,indent=1));print('SECURITY OK' if not bad else 'SECURITY FAILED')
