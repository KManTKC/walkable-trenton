"""Publish the items Trenton Forward checked in the weekly review issue.
Reads the issue body (file path as the argument), moves each checked item from directory_pending.json into
directory_approved.json, rebuilds Network and Workforce, and rewrites the issue without the published items.
"""
import json, re, sys, datetime, pathlib, subprocess
ROOT=pathlib.Path(__file__).resolve().parent.parent; D=ROOT/'tools/data'
sys.path.insert(0,str(ROOT/'tools'))
from refresh_directory import approved_state, issue_body
body=open(sys.argv[1]).read()
checked=set(re.findall(r'^\s*-\s*\[[xX]\][^\n]*<!--k:([^>]+?)-->',body,re.M))
alls=set(re.findall(r'^\s*-\s*\[[xX]\][^\n]*<!--all:([^>]+?)-->',body,re.M))
P=json.load(open(D/'directory_pending.json'));A=approved_state();now=datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
done=[];left=[]
for i in P['items']:
    k=i['key'];pre=':'.join(k.split(':')[:2])
    if k not in checked and pre not in alls:left.append(i);continue
    r=i['record']
    if pre=='wf:new':A['programs_add'][r['id']]=r
    elif pre=='wf:gone':A['programs_remove'][r['id']]='No longer approved in the state training list (approved '+now[:10]+')'
    elif pre=='ov:new':A['places_add'][r['id']]=r
    elif pre=='ov:chg':A['places_update'].setdefault(r['id'],{}).update(r['update'])
    elif pre=='ov:gone':A['places_remove'][r['id']]='Closed, moved or gone from the map data (approved '+now[:10]+')'
    A['decided'].append(k);done.append(i)
if not done:print('nothing checked');sys.exit(0)
A['log']=A.get('log',[])+[{'at':now,'published':len(done)}]
json.dump(A,open(D/'directory_approved.json','w'),ensure_ascii=False,indent=0)
P['items']=left;json.dump(P,open(D/'directory_pending.json','w'),ensure_ascii=False,indent=0)
total=sum(x['published'] for x in A['log'])
open(D/'directory_review_issue.md','w').write(issue_body(P,left,done=f'{total} item(s), latest {now[:16].replace("T"," ")} UTC'))
subprocess.run([sys.executable,str(ROOT/'tools/build_directory.py')],check=True)
print('published',len(done),'left',len(left))
