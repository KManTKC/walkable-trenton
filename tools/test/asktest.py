import os,sys
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
sys.path.insert(0,os.path.dirname(__file__))
import srv
from playwright.sync_api import sync_playwright
import sys
qs=["128 west state street","what's at 155 north broad","vacant lots on brod street","restaurants in trenton","who owns 128 W State St","how do i get a permit to open a restaurant","warehouses over 50000 sq ft for lease","properties near the train station","what is the tax rate","hello","show me something interesting","coffee shops","space for a restaurant","properties on hamiltn ave","155 n broad","vacant lots on zzzqq street","office buildings over 10,000 sq ft","who owns 155 north broad"]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':1280,'height':860});errs=[]
  pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/maps.nj.gov/**',lambda r:r.abort());pg.route('**/cdnjs.cloudflare.com/**',lambda r:r.abort())
  pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
  for q in qs:
    pg.evaluate("document.getElementById('newq').click()");pg.wait_for_timeout(120)
    pg.fill('#q',q);pg.keyboard.press('Enter');pg.wait_for_timeout(400)
    t=pg.locator('#col .a').last.inner_text() if pg.locator('#col .a').count() else '(no answer)'
    print('Q:',q,'\n   ',t.replace('\n',' | ')[:230])
  print('health',pg.evaluate("(async()=>{const r=await AtlasHealth();return [r.pass,r.changed,r.fail]})()"))
  print('errors',errs);b.close()
