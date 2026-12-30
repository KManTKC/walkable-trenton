# No button may sit on top of another, and no sideways-scrolling row may start part-way through, on any device.
import sys,os,json
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import srv; srv.up()
from playwright.sync_api import sync_playwright
stub=open(H+'/fake-mapbox.js').read();cfg=open(H+'/../../site/atlas/config.js').read()+"\nwindow.ATLAS_CONFIG.mapboxToken='pk.test';"
JS=r"""(()=>{const vis=e=>{const r=e.getBoundingClientRect();if(r.width<4||r.height<4)return null;const s=getComputedStyle(e);if(s.visibility==='hidden'||+s.opacity===0)return null;if(e.closest('[hidden]'))return null;
 // keep only the part you can see: clip by every panel that hides what scrolls past its edges
 let L=r.left,T=r.top,R=r.right,B=r.bottom;for(let n=e.parentElement;n&&n!==document.documentElement;n=n.parentElement){const cs=getComputedStyle(n);if(cs.overflowX!=='visible'||cs.overflowY!=='visible'){const q=n.getBoundingClientRect();L=Math.max(L,q.left);T=Math.max(T,q.top);R=Math.min(R,q.right);B=Math.min(B,q.bottom)}}
 if(R-L<4||B-T<4)return null;return {left:L,top:T,right:R,bottom:B}};
 const sel='.view:not([hidden]) button, .view:not([hidden]) .mapboxgl-ctrl-group, .view:not([hidden]) .cp-base, #dockPill, #pnav button, #top button, #side button';
 const els=[...document.querySelectorAll(sel)].map(e=>[e,vis(e)]).filter(x=>x[1]&&x[1].bottom>0&&x[1].top<innerHeight&&x[1].right>0&&x[1].left<innerWidth);
 const name=e=>(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/)[0]:'')+(e.textContent||'').trim().slice(0,14);
 // floating = fixed or absolutely placed (map buttons, the Ask Atlas button, bottom bars); a list scrolling under a bar is normal
 const floats=e=>{for(let n=e;n&&n!==document.body&&!n.classList.contains('view')&&n.id!=='app'&&n.tagName!=='MAIN';n=n.parentElement){const p=getComputedStyle(n).position;if(p==='fixed'||p==='absolute'||p==='sticky')return n}return null};
 const out=[];for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const [a,ra]=els[i],[b,rb]=els[j];if(a.contains(b)||b.contains(a))continue;
  const fa=floats(a),fb=floats(b);const ca=a.closest('.mapboxgl-ctrl'),cb=b.closest('.mapboxgl-ctrl');if(ca&&ca===cb)continue;
  if(!!fa!==!!fb)continue;
  const w=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left),h=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top);
  if(w>4&&h>4){// only a problem if one is actually drawn over the other at the overlap
   const x=(Math.max(ra.left,rb.left)+Math.min(ra.right,rb.right))/2,y=(Math.max(ra.top,rb.top)+Math.min(ra.bottom,rb.bottom))/2;out.push(name(a)+' / '+name(b))}}
 for(const row of document.querySelectorAll('.view:not([hidden]) *')){const s=getComputedStyle(row);if(!/(auto|scroll)/.test(s.overflowX)||row.scrollWidth<=row.clientWidth+2)continue;const f=row.firstElementChild;if(!f)continue;
  if(f.getBoundingClientRect().left<row.getBoundingClientRect().left-2&&row.scrollLeft===0)out.push('row starts cut off: '+name(row))}
 return out})()"""
bad=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for name,vp,mob in [('computer',{'width':1280,'height':800},False),('small computer',{'width':1024,'height':700},False),('ipad',{'width':810,'height':1080},True),('ipad with mouse',{'width':810,'height':1080},False),('phone',{'width':390,'height':844},True)]:
    pg=b.new_context(viewport=vp,is_mobile=mob,has_touch=mob).new_page()
    pg.route('**/api.mapbox.com/**',lambda r:r.abort());pg.route('**/maps.nj.gov/**',lambda r:r.abort())
    pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
    pg.route('**/atlas/config.js*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=cfg))
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(700)
    for v in ['ask','map','capital','workforce','places','explore']:
      pg.evaluate("v=>AtlasDebug.show(v)",v);pg.wait_for_timeout(900)
      for o in pg.evaluate(JS):bad.append(f'{name} · {v}: {o}')
    pg.close()
  # the map search's Ask Atlas row must be readable, light and dark
  for scheme in ['light','dark']:
    pg=b.new_context(viewport={'width':1280,'height':800},color_scheme=scheme).new_page()
    pg.route('**/api.mapbox.com/**',lambda r:r.abort());pg.route('**/maps.nj.gov/**',lambda r:r.abort())
    pg.route('**/mapbox-gl.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body=stub))
    pg.route('**/atlas/config.js*',lambda r:r.fulfill(status=200,content_type='application/javascript',body=cfg))
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000)
    pg.evaluate("AtlasDebug.show('map')");pg.wait_for_timeout(800);pg.click('#mQ');pg.keyboard.type('warehouses');pg.wait_for_timeout(600)
    ratio=pg.evaluate("""(()=>{const el=document.querySelector('#mSug .ask');if(!el)return 0;const rgb=c=>c.match(/[\d.]+/g).slice(0,3).map(Number);
     const lum=c=>{const v=rgb(c).map(x=>{x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
     let n=el,bg='rgba(0, 0, 0, 0)';while(n&&/rgba\(0, 0, 0, 0\)|transparent/.test(bg)){bg=getComputedStyle(n).backgroundColor;n=n.parentElement}
     const a=lum(getComputedStyle(el).color),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})()""")
    if ratio<4.5:bad.append(f'map search Ask Atlas row hard to read in {scheme} (contrast {ratio:.1f})')
    pg.close()
  b.close()
print(json.dumps(bad,indent=0));print('NO OVERLAP OK' if not bad else 'NO OVERLAP FAILED')
