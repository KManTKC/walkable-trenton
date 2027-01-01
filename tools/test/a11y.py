# Accessibility gate (WCAG 2.2 AA basics): every control has a name, every image has alt text, every field a label,
# no duplicate ids, a visible keyboard focus, and tap targets at least 24px.
import sys,os,json;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import srv;srv.up()
from playwright.sync_api import sync_playwright
JS=r"""()=>{
const vis=e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&!e.closest('[hidden],[aria-hidden=true]')};
const name=e=>(e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')&&document.getElementById(e.getAttribute('aria-labelledby'))?.textContent||e.textContent||e.title||e.getAttribute('alt')||'').trim();
const out={noname:[],noalt:[],nolabel:[],dupid:[],small:[],nofocus:[]};
document.querySelectorAll('button,a[href],[role=button],[role=tab],[role=menuitem]').forEach(e=>{if(!vis(e))return;
 if(!name(e)&&!e.querySelector('img[alt]:not([alt=""])'))out.noname.push(e.outerHTML.slice(0,140));
 const r=e.getBoundingClientRect();if((r.width<24||r.height<24)&&!e.closest('p,li>p,.lead,td,small'))out.small.push((e.id||e.className||e.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' '+name(e).slice(0,30))});
document.querySelectorAll('img').forEach(e=>{if(vis(e)&&!e.hasAttribute('alt'))out.noalt.push(e.outerHTML.slice(0,120))});
document.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(e=>{if(!vis(e))return;const l=e.labels&&e.labels.length||e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.title;if(!l)out.nolabel.push((e.id||'')+' '+(e.placeholder||'').slice(0,40)+' '+e.outerHTML.slice(0,80))});
const ids={};document.querySelectorAll('[id]').forEach(e=>{ids[e.id]=(ids[e.id]||0)+1});out.dupid=Object.entries(ids).filter(([k,v])=>v>1).map(([k,v])=>k+'×'+v);
out.lang=document.documentElement.lang;out.h1=[...document.querySelectorAll('h1')].filter(vis).length;
return out}"""
res={}
with sync_playwright() as p:
  b=p.chromium.launch()
  for nm,vp,mob in [('desk',{'width':1440,'height':900},False),('phone',{'width':390,'height':844},True)]:
    pg=b.new_page(viewport=vp,is_mobile=mob,has_touch=mob);pg.route('**/maps.nj.gov/**',lambda r:r.abort())
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(2000)
    for v in ['home','explore','capital','corridors','projects','browse','workforce','places']:
      try:pg.evaluate(f"AtlasDebug.show('{v}')");pg.wait_for_timeout(900)
      except Exception as e:res[f'{nm}/{v}']=str(e)[:100];continue
      res[f'{nm}/{v}']=pg.evaluate(JS)
    # profile
    pg.evaluate("location.hash='#p/NJP-1111363021'");pg.wait_for_timeout(1500);res[f'{nm}/profile']=pg.evaluate(JS)
    # keyboard: tab through home and check focus ring visible
    pg.evaluate("location.hash='';AtlasDebug.show('home')");pg.keyboard.press('Escape');pg.wait_for_timeout(500)
    bad=[]
    for i in range(25):
      pg.keyboard.press('Tab');r=pg.evaluate("(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e);return [e.id||e.className||e.tagName,s.outlineStyle,s.outlineWidth,s.boxShadow.slice(0,30)]})()")
      if r and r[1]=='none' and r[3]=='none':bad.append(r[0])
    res[f'{nm}/focus-invisible']=bad
    pg.close()
  b.close()
bad=[]
for k,v in res.items():
  if isinstance(v,dict):
    for kk in ['noname','noalt','nolabel','dupid','small']:
      if v[kk]:bad.append(f'{k} {kk}: {v[kk][:3]}')
  elif isinstance(v,list) and v:bad.append(f'{k}: {v[:5]}')
  elif isinstance(v,str):bad.append(f'{k}: {v}')
print(json.dumps(bad,indent=1));print('A11Y OK' if not bad else 'A11Y FAILED')
