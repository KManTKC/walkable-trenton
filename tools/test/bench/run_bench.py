# Runs the search benchmark against Atlas with the AI switched off and prints the score by category.
import sys,os,json,re
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,os.path.dirname(H))
import srv;srv.up()
from playwright.sync_api import sync_playwright
B=json.load(open(os.path.join(H,os.environ.get('BENCH','search_bench.json'))));G=[re.compile(x) for x in B['global_bad']]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page();pg.route('**/maps.nj.gov/**',lambda r:r.abort())
  pg.goto('http://127.0.0.1:8099/atlas/');pg.wait_for_function("window.AtlasDebug&&Ask.rows().length>0",timeout=30000)
  pg.evaluate("AtlasDebug.prepLocal()");pg.wait_for_timeout(1500)
  R=pg.evaluate("Q=>Q.map(x=>{try{return AtlasDebug.localAnswer(x.q)}catch(e){return {kind:'ERROR',text:String(e).slice(0,200)}}})",B['questions'])
  b.close()
from collections import defaultdict
score=defaultdict(lambda:[0,0]);fails=[];wrong=0
for x,r in zip(B['questions'],R):
  t=r.get('text','');k=r.get('kind')
  gb=[g.pattern for g in G if g.search(t)]
  okm=any(re.search(o,t,re.I) for o in x['ok']);bad=[b for b in x['bad'] if re.search(b,t,re.I)]
  good=k not in('none','null','ERROR') and okm and not bad and not gb
  if not good and k not in('none','null','ERROR') and (bad or gb or not okm):wrong+=1
  score[x['cat']][0]+=good;score[x['cat']][1]+=1
  if not good:fails.append((x['cat'],x['q'],k,t[:150]))
tot=sum(v[0] for v in score.values());n=sum(v[1] for v in score.values())
out={'total':tot,'n':n,'pct':round(100*tot/n,1),'wrong':wrong,'by':{k:f'{v[0]}/{v[1]}' for k,v in sorted(score.items())}}
json.dump({'summary':out,'fails':fails},open(os.path.join(H,'last_run.json'),'w'),indent=1,ensure_ascii=False)
print(json.dumps(out))
if '-v' in sys.argv:
  for f in fails:print(f[0].ljust(8),'|',f[1].ljust(42),'|',str(f[2]).ljust(8),'|',f[3])
target=float(os.environ.get('BENCH_MIN','0'))
print('SEARCH OK' if out['pct']>=target else 'SEARCH BELOW TARGET')
if '-s' in sys.argv:
  import random;random.seed(7)
  for x,r in random.sample(list(zip(B['questions'],R)),45):print(x['q'].ljust(42),'|',r.get('kind'),'|',r.get('text','')[:170])
