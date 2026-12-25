"""Weekly check of the official sources behind Network and Workforce.

Nothing here publishes on its own. It compares the newest source data with what has been approved and
writes every difference to tools/data/directory_pending.json plus a checklist (directory_review_issue.md)
that Trenton Forward approves on GitHub. tools/apply_directory_approvals.py publishes only checked items.

Sources:
  NJ Eligible Training Provider List: the state's published file in github.com/newjersey/dol-mcnj-main
    (backend/data/standardized_etpl.csv). Mercer County programs whose program and provider are Approved.
  Overture Maps places (CDLA-Permissive-2.0): newest monthly release on the public S3 bucket, Trenton only.
Usage: python3 tools/refresh_directory.py --etpl PATH_TO_CSV --etpl-commit SHA [--overture-release 2026-12-17.0]
"""
import argparse, csv, json, re, sys, datetime, pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent; D=ROOT/'tools/data'
sys.path.insert(0,str(ROOT/'tools'))
from build_directory import CAT2G, inside, phone, load, excluded
today=datetime.date.today().isoformat()

def approved_state():
    a=load(D/'directory_approved.json') if (D/'directory_approved.json').exists() else {}
    for k in ('places_add','places_update','places_remove','programs_add','programs_remove','decided'):a.setdefault(k,{} if k!='decided' else [])
    return a

# ---------- Training programs (NJ ETPL) ----------
def etpl_rows(path):
    csv.field_size_limit(10**9);out={}
    for x in csv.DictReader(open(path,encoding='utf-8',errors='replace')):
        if x.get('county')!='Mercer':continue
        if x.get('statusname')!='Approved' or x.get('providerstatusname','Approved')!='Approved':continue
        pid='nj-etpl-'+str(x.get('programid','')).strip()
        num=lambda k:(lambda v:round(v) if v is not None else None)(_f(x.get(k)))
        out[pid]={'id':pid,'name':(x.get('standardized_name') or x.get('officialname') or '').strip().strip('"'),
          'provider_name':(x.get('name') or '').strip().strip('"'),'description':(x.get('standardized_description') or x.get('description') or '').strip().strip('"')[:600],
          'credentials':(x.get('credentialtype') or '').replace('CertificateOfCompletion','Certificate of completion'),'sector':'CIP '+re.sub(r'\D','',x.get('cipcode') or '')[:6],
          'eligibility':(x.get('prerequisites') or '').strip(),'geography':'Mercer County, New Jersey; '+(x.get('city') or '').strip(),
          'application_url':(x.get('website') or '').strip(),'provider_approval_expires':(x.get('certapprovalexp') or '').strip(),
          'cost':num('totalcost'),'hours':num('totalclockhours'),'funds':(x.get('wiaeligible')=='True'),
          'evening':x.get('eveningcourses')=='1','spanish':x.get('speakspanish')=='1','access':x.get('accessfordisabled')=='1'}
    return out
def _f(v):
    try:return float(v)
    except Exception:return None

# ---------- Businesses and offices (Overture Maps) ----------
def overture_rows(release):
    import duckdb
    con=duckdb.connect();con.execute("INSTALL httpfs;LOAD httpfs;SET s3_region='us-west-2';")
    src=f"read_parquet('s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*',hive_partitioning=1)"
    cols={r[0] for r in con.execute(f"DESCRIBE SELECT * FROM {src} LIMIT 1").fetchall()}
    cat="basic_category" if 'basic_category' in cols else "categories.primary"
    st="operating_status" if 'operating_status' in cols else "'open'"
    q=f"""SELECT id, names.primary AS name, {cat} AS category, addresses[1].freeform AS address,
          (bbox.ymin+bbox.ymax)/2 AS lat, (bbox.xmin+bbox.xmax)/2 AS lng, phones[1] AS phone, websites[1] AS website, confidence, {st} AS st
          FROM {src} WHERE bbox.xmin BETWEEN -74.83 AND -74.69 AND bbox.ymin BETWEEN 40.175 AND 40.265"""
    out={}
    for r in con.execute(q).fetchall():
        rid='overture-'+str(r[0]);out[rid]={'id':rid,'name':r[1] or '','category':r[2] or '','address':r[3] or '','lat':r[4],'lng':r[5],'phone':r[6] or '','website':r[7] or '','conf':r[8] or 0,'st':r[9] or 'open'}
    return out

FIELDS=('name','category','address','phone','website')
def same(a,b,k):
    if k=='phone':return phone(a.get(k))==phone(b.get(k))
    return (a.get(k) or '').strip().lower()==(b.get(k) or '').strip().lower()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--etpl');ap.add_argument('--etpl-commit',default='');ap.add_argument('--overture-release',default='')
    a=ap.parse_args();A=approved_state();decided=set(A['decided']);items=[];meta={'asOf':today}
    if a.etpl:
        new=etpl_rows(a.etpl);meta['etplCommit']=a.etpl_commit
        base={r['id']:r for r in load(D/'lovable_workforce_programs.json')['rows']};base.update(A['programs_add'])
        for k in A['programs_remove']:base.pop(k,None)
        # details for approved programs from the same state record (cost, hours, funding, approval dates)
        enrich={pid:{k:new[pid][k] for k in ('cost','hours','funds','evening','spanish','access','provider_approval_expires')} for pid in base if pid in new}
        json.dump({'asOf':today,'etplCommit':a.etpl_commit,'programs':enrich},open(D/'etpl_details.json','w'),indent=0)
        for pid,r in new.items():
            if pid not in base and 'wf:new:'+pid not in decided:
                items.append({'key':'wf:new:'+pid,'group':'New training programs the state approved','title':r['name'],'detail':r['provider_name']+' · '+r['geography'].split(';')[-1].strip(),'record':r})
        for pid,r in base.items():
            if pid not in new and 'wf:gone:'+pid not in decided:
                items.append({'key':'wf:gone:'+pid,'group':'Training programs no longer approved in the state list','title':r.get('name',''),'detail':(r.get('provider_name') or '')+' · remove from Atlas','record':{'id':pid}})
    if a.overture_release:
        meta['overtureRelease']=a.overture_release
        cur=overture_rows(a.overture_release)
        base={r['id']:r for r in load(D/'lovable_business_locations.json')['rows'] if CAT2G.get(r['category'])}
        base.update(A['places_add'])
        for k in A['places_remove']:base.pop(k,None)
        for k,u in A['places_update'].items():
            if k in base:base[k]=dict(base[k],**u)
        for rid,r in cur.items():
            if excluded(r['name']):continue
            if not CAT2G.get(r['category']) or float(r['conf'] or 0)<0.6 or r['st']!='open' or not inside(float(r['lat']),float(r['lng'])):continue
            if rid not in base:
                if 'ov:new:'+rid not in decided:items.append({'key':'ov:new:'+rid,'group':'New businesses and offices in Trenton','title':r['name'],'detail':' · '.join(x for x in (r['category'].replace('_',' '),r['address'],phone(r['phone'])) if x),'record':r})
            else:
                b=base[rid];ch={k:r[k] for k in FIELDS if (r.get(k) or '').strip() and not same(r,b,k)}  # a blank in the new data is not a change
                key='ov:chg:'+rid+':'+'|'.join(f'{k}={ch[k]}' for k in sorted(ch))
                if ch and key not in decided:items.append({'key':key,'group':'Changed details for businesses already in Atlas','title':b.get('name',''),'detail':'; '.join(f"{k}: {b.get(k) or '—'} → {v or '—'}" for k,v in ch.items()),'record':{'id':rid,'update':ch}})
        for rid,b in base.items():
            if excluded(b.get('name')):continue
            r=cur.get(rid)
            if (r is None or r['st']!='open') and 'ov:gone:'+rid not in decided:
                items.append({'key':'ov:gone:'+rid,'group':'Businesses that may have closed or moved','title':b.get('name',''),'detail':(b.get('address') or '')+(' · marked '+r['st']+' in the new map data' if r else ' · no longer in the map data'),'record':{'id':rid}})
    json.dump(dict(meta,items=items),open(D/'directory_pending.json','w'),ensure_ascii=False,indent=0)
    open(D/'directory_review_issue.md','w').write(issue_body(meta,items))
    print('pending',len(items),{g:sum(1 for i in items if i['group']==g) for g in {i['group'] for i in items}})

def issue_body(meta,items,done=None):
    L=['Atlas checked its sources for Network and Workforce. **Nothing below is published until you check its box.** Checked items go live in the Atlas within a few minutes; the Lovable app picks them up at its next daily sync and shows them after you publish there.','',
       f"Sources: NJ training list version `{(meta.get('etplCommit') or '—')[:7]}` · Overture Maps release `{meta.get('overtureRelease') or '—'}` · checked {meta['asOf']}",'']
    groups=[]
    for i in items:
        if i['group'] not in groups:groups.append(i['group'])
    for g in groups:
        G=[i for i in items if i['group']==g];pre=G[0]['key'].split(':')[0]+':'+G[0]['key'].split(':')[1]
        L+=[f'### {g} ({len(G)})','',f'- [ ] **Approve all {len(G)} in this section** <!--all:{pre}-->']
        L+=[f"- [ ] {_md(i['title'])} — {_md(i['detail'])} <!--k:{i['key']}-->" for i in G[:120]]
        if len(G)>120:L.append(f'- …and {len(G)-120} more (use “Approve all”, or they stay here for next week)')
        L.append('')
    if not items:L.append('Nothing new this week.')
    if done:L+=['---',f'Published so far: {done}']
    return '\n'.join(L)
def _md(s):return re.sub(r'[\[\]<>|`*_]','',str(s or ''))[:160]
if __name__=='__main__':main()
