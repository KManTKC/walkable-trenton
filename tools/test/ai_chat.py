# Ask Atlas with Claude, end to end against a scripted stand-in for the Atlas app
import os,sys,json,subprocess,socket,time,atexit
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
def up():
  s=socket.socket()
  try:s.connect(('127.0.0.1',8098));s.close();return
  except Exception:pass
  p=subprocess.Popen(['python3','-m','http.server','8098'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);atexit.register(p.terminate);time.sleep(1)
up()
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':1280,'height':850});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/api.mapbox.com/**',lambda r:r.abort())
  pg.goto('http://127.0.0.1:8098/tools/test/ai_harness.html');f=None
  for _ in range(60):
    f=next((x for x in pg.frames if 'site/atlas' in x.url),None)
    if f:break
    time.sleep(.5)
  f.wait_for_function("typeof Ask!=='undefined'&&Ask.rows().length>0",timeout=30000);pg.wait_for_timeout(1500)
  r={}
  # Atlas answers an everyday question from its records with no call to Claude, and offers Ask Atlas for more
  f.evaluate("AtlasDebug.run('vacant lots on Perry St')");pg.wait_for_timeout(1500)
  r['local_first']=len(pg.evaluate("window.calls"))==0;r['ask_more_btn']=f.evaluate("!!document.querySelector('[data-aimore]')")
  f.evaluate("document.querySelector('[data-aimore]').click()")
  r['caret_mid_stream']=False
  for _ in range(40):
    pg.wait_for_timeout(100)
    if f.evaluate("!!document.querySelector('.aicaret')"):r['caret_mid_stream']=True;break
  pg.wait_for_timeout(3000)
  r['web_sources']=f.evaluate("(document.querySelector('.aiweb summary')||{}).innerText||''")
  r['web_step']=f.evaluate("[...document.querySelectorAll('.aisteps li, .aisum li')].some(li=>li.textContent.includes('Searching the web'))")
  r['answer']=f.evaluate("(document.querySelector('.aiwrap .aiout')||{}).innerHTML||''")[:160]
  r['table']=f.evaluate("!!document.querySelector('.aiwrap table')");r['link_safe']=f.evaluate("[...document.querySelectorAll('.aiwrap a')].every(a=>a.href.startsWith('https://')&&a.rel==='noopener')")
  r['actions']=f.evaluate("[...document.querySelectorAll('.aiact button')].length")
  f.evaluate("AtlasDebug.runAI('and the property details for 147 Perry St property')");pg.wait_for_timeout(2500)
  c=pg.evaluate("window.calls");r['calls']=len(c);r['followup_has_history']=any('Results shown' in json.dumps(x['messages']) for x in c[-2:])
  r['saved_turns']=f.evaluate("JSON.parse(localStorage.getItem('atlas.chats'))[0].turns.map(t=>t.type)")
  n=len(c);cid=f.evaluate("JSON.parse(localStorage.getItem('atlas.chats'))[0].id")
  f.evaluate(f"AtlasDebug.openChat('{cid}')");pg.wait_for_timeout(1500)
  r['replay_no_new_calls']=len(pg.evaluate("window.calls"))==n;r['replay_answers']=f.evaluate("document.querySelectorAll('.aiwrap .aiout p, .aiwrap .aiout li').length>0")
  # an open question that makes Atlas look up a lot must still fit the server's size limit and get an answer
  f.evaluate("AtlasDebug.runAI('What would you turn 120 N Warren St into, and what team would you bring together?')");pg.wait_for_timeout(9000)
  r['big_refused']=pg.evaluate("window.refused||0");r['big_answered']=f.evaluate("[...document.querySelectorAll('.aiwrap')].pop().innerText.includes('vacant lots')")
  r['big_max_kb']=max(len(json.dumps(x['messages']).encode())//1000 for x in pg.evaluate("window.calls"))
  pg.evaluate("window.delay=3000");f.evaluate("AtlasDebug.runAI('vacant lots on Perry St again')");pg.wait_for_timeout(300)
  r['stop_shown']=f.evaluate("document.getElementById('send').getAttribute('aria-label')");f.click('#send');pg.wait_for_timeout(3500)
  r['stopped']=f.evaluate("[...document.querySelectorAll('.aiwrap')].pop().innerText.includes('Stopped')");r['send_back']=f.evaluate("document.getElementById('send').getAttribute('aria-label')")
  r['sync_ops']=pg.evaluate('window.chatOps||[]')
  r['proj_pulled']=f.evaluate("!!JSON.parse(localStorage.getItem('atlas.projects')||'[]').find(p=>p.id==='premote')")
  r['photo_loaded']=f.evaluate("(JSON.parse(localStorage.getItem('atlas.projects')||'[]').find(p=>p.id==='premote')||{notes:[{}]}).notes[0].imgs?.[0]?.startsWith('data:image/jpeg')||false")
  f.evaluate("(()=>{const P=JSON.parse(localStorage.getItem('atlas.projects'));const p=P.find(x=>x.id==='premote');p.notes[0].imgs.push('data:image/jpeg;base64,/9j/AAAAnewphoto');p.updated=Date.now()+5000;localStorage.setItem('atlas.projects',JSON.stringify(P))})()")
  f.evaluate("AtlasDebug.newProject&&0");f.evaluate("(()=>{const p=JSON.parse(localStorage.getItem('atlas.projects'));return p.length})()")
  f.evaluate("window.dispatchEvent(new ErrorEvent('error',{message:'Test problem from harness',filename:'x.js',lineno:1}))");pg.wait_for_timeout(11500)
  f.evaluate("AtlasDebug.syncProjects()");pg.wait_for_timeout(1500)
  r['photo_ops']=pg.evaluate('window.photoOps||[]');r['proj_ops']=pg.evaluate("(window.projOps||[]).map(d=>d.op)");r['problems_sent']=pg.evaluate("(window.probOps||[]).flat().some(i=>i.message==='Test problem from harness')")
  # every question must pass the server's own rules (src/lib/atlas-claude.ts claudeTurnSchema)
  import re as _re
  def _valid(pl):
    if set(pl)-{'messages','tools','context','web','turn'}:return 'extra keys'
    if 'turn' in pl and not (isinstance(pl['turn'],str) and _re.match(r'^[A-Za-z0-9_.:-]{1,80}$',pl['turn'])):return 'turn %r'%pl['turn']
    if not isinstance(pl.get('context',''),str) or len(pl.get('context',''))>2000:return 'context'
    if not isinstance(pl.get('web',False),bool):return 'web'
    if not 1<=len(pl['messages'])<=40 or len(pl.get('tools',[]))>24:return 'counts'
    for t in pl.get('tools',[]):
      if set(t)-{'name','description','input_schema'} or not _re.match(r'^[a-z_]{2,40}$',t['name']) or len(t.get('description',''))>600 or t['input_schema'].get('type')!='object':return 'tool '+t['name']
    for m in pl['messages']:
      if set(m)-{'role','content'} or m['role'] not in ('user','assistant') or not m['content']:return 'message'
    return ''
  bad=[x for x in (_valid(c) for c in pg.evaluate('window.calls')) if x]
  r['server_rules']=bad[:3] or 'all pass'
  r['errs']=errs;print(json.dumps(r,indent=1))
  ok=r['local_first'] and r['ask_more_btn'] and r['big_refused']==0 and r['big_answered'] and r['big_max_kb']<200 and r['server_rules']=='all pass' and r['caret_mid_stream'] and r['web_sources'].startswith('1 web source') and r['web_step'] and 'save' in r['sync_ops'] and r['proj_pulled'] and r['photo_loaded'] and any(o.startswith('put:') for o in r['photo_ops']) and 'save' in r['proj_ops'] and 'list' in r['proj_ops'] and r['problems_sent'] and r['table'] and r['link_safe'] and r['actions']>=4 and r['followup_has_history'] and r['replay_no_new_calls'] and r['replay_answers'] and r['stop_shown']=='Stop' and r['stopped'] and r['send_back']=='Ask' and not errs
  print('AI CHAT OK' if ok else 'AI CHAT FAILED');b.close()
