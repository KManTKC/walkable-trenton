# Native-app gate: on phones and iPads no screen may scroll or pan sideways (only deliberate carousels may).
import sys,os,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import srv;srv.up()
from playwright.sync_api import sync_playwright
JS=r"""()=>{const bad=[];const ok=e=>e.closest('.chips,.pltabs,.cr-sides,.jtabs,.tabs,.tr-toc,.lp-seg,.hscroll,.rail,.pj-board,.tr-tw,.cr-tw,canvas,.mapboxgl-map,#leaf,#ml,pre,table');
 for(const e of document.querySelectorAll('body *')){const s=getComputedStyle(e);if(!e.offsetParent&&s.position!=='fixed')continue;
  const r=e.getBoundingClientRect();if(!r.width)continue;
  if(/(auto|scroll)/.test(s.overflowX)&&e.scrollWidth>e.clientWidth+2&&!ok(e))bad.push('scrolls sideways: '+(e.id||e.className||e.tagName)+' '+e.scrollWidth+'>'+e.clientWidth);
  if(r.right>innerWidth+2&&s.position!=='fixed'&&!ok(e)&&!e.closest('[hidden]')){const p=e.parentElement;const ps=p&&getComputedStyle(p);if(!(ps&&/(hidden|clip)/.test(ps.overflowX)&&p.getBoundingClientRect().right<=innerWidth+2))bad.push('sticks out: '+(e.id||String(e.className).slice(0,40)||e.tagName)+' right='+Math.round(r.right))}}
 return [...new Set(bad)].slice(0,12)}"""
out=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for nm,vp in [('phone',{'width':390,'height':844}),('small phone',{'width':360,'height':740}),('ipad',{'width':820,'height':1180})]:
    pg=b.new_page(viewport=vp,is_mobile=True,has_touch=True);pg.route('**/maps.nj.gov/**',lambda r:r.abort())
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000)
    pg.evaluate("localStorage.setItem('atlas.chats',JSON.stringify([{id:'c1',title:'Happy to help you put a development team together for 120 North Warren Street downtown',at:Date.now(),turns:[{q:'x',type:'ai',text:'y'}]}]))");pg.reload();pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
    for v in ['home','browse','capital','corridors','projects','trust','workforce','places']:
      pg.evaluate(f"AtlasDebug.show('{v}')");pg.wait_for_timeout(700)
      for x in pg.evaluate(JS):out.append(f'{nm}/{v}: {x}')
    pg.evaluate("location.hash='#p/NJP-1111363021'");pg.wait_for_timeout(1500)
    for x in pg.evaluate(JS):out.append(f'{nm}/profile: {x}')
    pg.close()
  b.close()
print(json.dumps(out,indent=1));print('SIDEWAYS OK' if not out else 'SIDEWAYS FAILED')
