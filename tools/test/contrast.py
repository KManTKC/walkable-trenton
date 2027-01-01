import os,sys
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
sys.path.insert(0,os.path.dirname(__file__))
import srv
from playwright.sync_api import sync_playwright
import json,sys
AUD=r"""(label)=>{
 const lum=c=>{const m=c.match(/[\d.]+/g);if(!m)return null;const [r,g,b,a]=m.map(Number);return {r,g,b,a:a===undefined?1:a}};
 const L=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
 const blend=(top,bot)=>({r:top.r*top.a+bot.r*(1-top.a),g:top.g*top.a+bot.g*(1-top.a),b:top.b*top.a+bot.b*(1-top.a),a:1});
 const bgOf=e=>{const stack=[];let n=e;while(n&&n.nodeType===1){const cs=getComputedStyle(n);if(cs.backgroundImage&&cs.backgroundImage!=='none'&&!/gradient/.test(cs.backgroundImage))return null;const c=lum(cs.backgroundColor);if(c&&c.a>0){stack.push(c);if(c.a>=1)break}n=n.parentElement}
  let base=stack.length&&stack[stack.length-1].a>=1?stack.pop():lum(getComputedStyle(document.body).backgroundColor);for(let i=stack.length-1;i>=0;i--)base=blend(stack[i],base);return base};
 const out=[];const seen=new Set();
 document.querySelectorAll('body *').forEach(e=>{if(!e.childNodes.length)return;const txt=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();if(!txt)return;
  const r=e.getBoundingClientRect();if(r.width<1||r.height<1)return;const cs=getComputedStyle(e);if(cs.visibility==='hidden'||+cs.opacity===0)return;
  let p=e,op=1;while(p&&p.nodeType===1){op*=+getComputedStyle(p).opacity;if(getComputedStyle(p).display==='none')return;p=p.parentElement}
  const fg=lum(cs.color);if(!fg)return;const bg=bgOf(e);if(!bg)return;const f=blend({...fg,a:fg.a*op},bg);
  const l1=L(f),l2=L(bg),ratio=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
  const big=parseFloat(cs.fontSize)>=18.6||(parseFloat(cs.fontSize)>=14&&+cs.fontWeight>=700);const need=big?3:4.5;
  if(ratio<need){const id=(e.id?'#'+e.id:'')+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).join('.'):'');const k=e.tagName+id+cs.color+'|'+ratio.toFixed(1);
   if(!seen.has(k)){seen.add(k);out.push({where:label,el:e.tagName.toLowerCase()+id,parent:(e.parentElement.className||e.parentElement.id||'').toString().slice(0,30),text:txt.slice(0,40),color:cs.color,ratio:+ratio.toFixed(2),need})}}});
 return out}"""
res=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for scheme in ['light','dark']:
    pg=b.new_page(viewport={'width':1280,'height':900},color_scheme=scheme);pg.route('**/maps.nj.gov/**',lambda r:r.abort());pg.route('**/cdnjs.cloudflare.com/**',lambda r:r.abort())
    pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
    A=lambda l:res.extend(pg.evaluate(AUD,scheme+':'+l))
    A('home')
    def ask(q,label,wait=900):
      pg.evaluate("document.getElementById('newq').click()");pg.fill('#q',q);pg.keyboard.press('Enter');pg.wait_for_timeout(wait);pg.keyboard.press('Escape');pg.wait_for_timeout(200);A(label)
    ask('State Street corridor','corridor');ask('vacant lots on broad street','props');ask('compare 155 N Broad St and 128 W State St','compare',1500)
    ask('funding to open a bakery','bizfund',1200);ask('find funding','guide');ask('corridor scorecard','streets');ask('what is the tax rate','fact')
    pg.evaluate("document.getElementById('newq').click()");pg.fill('#q','128 W State St');pg.keyboard.press('Enter');pg.wait_for_timeout(1500);A('profile')
    pg.keyboard.press('Escape')
    for v in ['capital','explore','projects','map']:
      pg.evaluate(f"document.querySelector('[data-view={v}]')&&document.querySelector('[data-view={v}]').click()");pg.wait_for_timeout(900);A(v)
    for v in ['network','workforce']:
      pg.evaluate(f"AtlasDebug.show?AtlasDebug.show('{v}'):0");pg.wait_for_timeout(1500);A(v)
    ask('find a real estate lawyer','netask',1500);ask('CNA training','wfask',1500)
    pg.evaluate("document.querySelector('[data-view=capital]').click()");pg.wait_for_timeout(800)
    c=pg.locator('[data-capcard]:visible')
    if c.count():c.first.click(position={'x':20,'y':20});pg.wait_for_timeout(600);A('program sheet');pg.evaluate("document.getElementById('capSheet').hidden=true")
    pg.evaluate("document.getElementById('newProject').click()");pg.wait_for_timeout(300);A('new project dialog');pg.evaluate("document.getElementById('pjBlank').click()");pg.wait_for_timeout(400);A('project overview');pg.evaluate("document.querySelector('.pj-tabs [data-tab=notes]').click()");pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('.nb-quick [data-q=prop]').click()");pg.fill('#nbPickQ','128 W State');pg.wait_for_timeout(400);A('picker');pg.evaluate("document.querySelector('#nbPickList button').click()");pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('.nb-quick [data-q=prog]').click()");pg.wait_for_timeout(500);pg.evaluate("document.querySelector('#nbPickList button').click()");pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('.nb-quick [data-q=person]').click()");pg.fill('#ppl_name','Jordan Lee');pg.fill('#ppl_org','Example CDFI');pg.fill('#ppl_email','j@example.org');A('person dialog');pg.evaluate("document.querySelector('#pplDlg .primary').click()");pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('.nb-quick [data-q=note]').click()");pg.fill('.ne-title','Site visit');pg.fill('.ne-body','Roof looks new');pg.evaluate("document.querySelector('.ne-todo').click()");pg.wait_for_timeout(200);A('note editor');pg.evaluate("document.querySelector('.ne-done').click()");pg.wait_for_timeout(200)
    for q in ['Catch me up','What capital fits these properties?','Who owns it?']:
      pg.fill('#nbAskQ',q);pg.keyboard.press('Enter');pg.wait_for_timeout(1200)
    A('project full')
    pg.evaluate("document.querySelector('[data-view=map]').click()");pg.wait_for_timeout(500);pg.evaluate("document.querySelector('#dockPill').click()");pg.wait_for_timeout(500);A('dock')
    pg.close()
  b.close()
for r in sorted(res,key=lambda r:r['ratio']):print(json.dumps(r,ensure_ascii=False))
print('TOTAL',len(res))
