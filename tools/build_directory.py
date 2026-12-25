"""Build Network and Workforce data for the Atlas from reviewed records.

Inputs (snapshots of approved records in the Atlas database, read-only exports):
  tools/data/lovable_business_locations.json  Overture Maps places (CDLA-Permissive-2.0), approved
  tools/data/lovable_workforce_programs.json  NJ Eligible Training Provider List programs, approved
  tools/data/lovable_capital_providers.json   Capital providers, approved
  tools/data/directory_curated.json           Trenton Forward's reviewed additions (official sources)
  site/atlas/capital.json                     the Capital catalog (funders and free help are derived from it)
Outputs: site/atlas/network.json, site/atlas/workforce.json
No person names are added: businesses and offices only.
"""
import json, re, datetime, collections, pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent
D=ROOT/'tools/data'; OUT=ROOT/'site/atlas'
today=datetime.date.today().isoformat()
load=lambda p:json.load(open(p))

GROUPS=[
 ('real_estate','Real estate','Brokers, property managers and real estate services',{'real_estate_service','housing_or_property_service'}),
 ('legal','Legal','Law firms and legal services',{'attorney_or_law_firm','legal_service'}),
 ('finance','Banks and finance','Banks, credit unions, insurance and financial services',{'bank_or_credit_union','financial_service'}),
 ('build','Builders and contractors','Construction, renovation and building trades',{'building_or_construction_service','home_service'}),
 ('design','Design and technical','Architects, designers, engineers and technical services',{'design_service','technical_service'}),
 ('pro','Professional services','Consultants, staffing and business services',{'professional_service','b2b_service','b2b_office_and_professional_service'}),
 ('gov','Government offices','City, County, State and court offices in Trenton',{'government_office','government_department','community_and_government','courthouse','education_office','civic_center'}),
 ('community','Community organizations','Nonprofits, civic groups, unions and community services',{'civic_organization','social_or_community_service','family_service','youth_organization','community_center','labor_union','food_bank'}),
 ('assoc','Trade and professional associations','Statewide associations, chambers and coalitions based in Trenton',set()),
 ('learn','Schools and training','Colleges and training schools',{'college_university','specialty_school','place_of_learning','educational_service','tutoring_service'}),
]
CAT2G={c:g for g,_,_,cs in GROUPS for c in cs}
NICE=lambda c:c.replace('_',' ').replace(' or ',' / ').capitalize()
# Trenton and its edges; keep good-confidence, open places only
_C=json.load(open(D/'trenton_cells.json'));_S=_C['step'];_CELLS=set(_C['cells'])
def inside(la,lo):
    """In Trenton: in or next to a grid cell that holds a Trenton parcel (about 150 m)."""
    i,j=round(la/_S),round(lo/_S)
    return any(f"{i+a}:{j+b}" in _CELLS for a in (-1,0,1) for b in (-1,0,1))
SKIP=re.compile(r'\b(garage|parking|cemetery|atm)\b',re.I)

def phone(p):
    d=re.sub(r'\D','',p or '')
    if len(d)==11 and d[0]=='1':d=d[1:]
    return f'({d[:3]}) {d[3:6]}-{d[6:]}' if len(d)==10 else ''

PERSON=re.compile(r"^(?:[A-Z][a-z'’.-]+\s){1,2}[A-Z][a-z'’.-]+(?:\s[A-Z]\.?)?$")
BIZ=re.compile(r"\b(llc|inc|corp|co|company|group|associates?|services?|law|firm|realty|agency|center|office|bank|insurance|tax|construction|roofing|plumbing|painting|landscap\w*|cleaning|solutions|partners|studio|design|architects?)\b",re.I)
COUNTER=re.compile(r"^(moneygram|western union|coinstar|vigo)\b|kiosk",re.I)
GOVNAME=re.compile(r"^(new jersey|nj|n\.j\.|state of|state|us|u\.s\.|united states|mercer county|city of trenton|trenton city|the city of trenton|trenton municipal)\b.*\b(department|dept|division|commission|office|authority|board|court|bureau|administration|agency|clerk|council on|courthouse|archives|house|capitol|parole|services? division)\b|\b(motor vehicle|social security administration|internal revenue|secret service|marshals?|district court|superior court|supreme court|tax court|city hall)\b",re.I)
ASSOC=re.compile(r"\b(association|assoc|society|council|coalition|league|alliance|federation|conference|chamber of commerce)\b",re.I)
NJISH=re.compile(r"\b(new jersey|nj)\b",re.I)
network_log=[]
def excluded(name):
    """Records the quality rules always leave out (see directory_overrides.json)."""
    ov=load(D/'directory_overrides.json');name=re.sub(r'&amp;?','&',name or '').strip()
    return name in ov['drop'] or bool(re.match(r'^honorable\b',name,re.I) or COUNTER.search(name) or re.search(r'funeral',name,re.I))
def norm(n):return re.sub(r'[^a-z0-9]','',n.lower())
def build_network(cap,cur):
    rows=load(D/'lovable_business_locations.json')['rows']; places=[]; seen=set(); ov=load(D/'directory_overrides.json'); log=[]
    A=load(D/'directory_approved.json') if (D/'directory_approved.json').exists() else {}
    rows=[r for r in rows if r['id'] not in A.get('places_remove',{})]+[dict(r,st=r.get('st') or 'open') for k,r in A.get('places_add',{}).items() if k not in A.get('places_remove',{})]
    rows=[dict(r,**A.get('places_update',{}).get(r['id'],{})) for r in rows]
    for r in rows:
        g=CAT2G.get(r['category']); 
        if not g: continue
        try: la,lo,cf=float(r['lat']),float(r['lng']),float(r['conf'] or 0)
        except Exception: continue
        if cf<0.6 or not inside(la,lo) or r.get('st')!='open' or SKIP.search(r['name']): continue
        name=re.sub(r'&amp;?','&',r['name']).strip();rec={'id':r['id'],'name':name,'category':r['category'],'address':r.get('address') or ''}
        if name in ov['drop']: log.append(('drop',rec,ov['drop'][name]));continue
        if re.match(r'^honorable\b',name,re.I): log.append(('drop',rec,'an individual judge’s name'));continue
        if COUNTER.search(name): log.append(('drop',rec,'a money-transfer counter or kiosk inside another store'));continue
        if re.search(r'funeral',name,re.I): log.append(('drop',rec,'a funeral home, outside Network’s purpose'));continue
        if name in ov['rename']: log.append(('rename',rec,'clearer official name: '+ov['rename'][name]));name=ov['rename'][name]
        if name in ov['move']: ng,why=ov['move'][name];log.append(('move',rec,'moved to '+ng+': '+why));g=ng
        elif g!='gov' and GOVNAME.search(name) and not ASSOC.search(name): log.append(('move',rec,'moved to gov: a public office'));g='gov'
        elif g in ('community','pro','finance','legal','build','design') and ASSOC.search(name) and NJISH.search(name): log.append(('move',rec,'moved to assoc: a statewide association'));g='assoc'
        k=(norm(name),g,(r.get('address') or '').lower()[:10]);k2=(norm(name),g,phone(r.get('phone')))
        if k in seen or (k2[2] and k2 in seen): log.append(('merge',rec,'duplicate of another record with the same name and address or phone'));continue
        core=re.sub(r'\b(the|llc|inc|lp|pc|p ?c|pa|co|corp|company|associates?)\b','',name.lower());core=re.sub(r'[^a-z0-9]','',core)
        near=next((q for q in places if q['g']==g and q.get('_core')==core and abs(q['lat']-la)<0.0004 and abs(q['lng']-lo)<0.0005),None)
        if near: log.append(('merge',rec,'same business as '+near['n']+' at nearly the same spot'));continue
        seen.add(k);seen.add(k2)
        places.append({'id':r['id'],'n':name,'g':g,'c':NICE(r['category']),'a':(r.get('address') or '').strip(),'lat':round(la,6),'lng':round(lo,6),'ph':phone(r.get('phone')),'w':r.get('website') or '','_core':core})
    for q in places: q.pop('_core',None)
    places.sort(key=lambda x:(x['g'],x['n'].lower()))
    # funders and free help come from the Capital catalog, so they always match it
    P=cap['programs']; prov=collections.defaultdict(list)
    for p in P:
        if p.get('source')=='grants.gov': continue
        for name in re.split(r'\s+·\s+',p.get('provider') or ''):
            name=re.sub(r'^NJ ','New Jersey ',name.strip())
            if name: prov[name].append(p)
    funders=[];helpers=[]
    for name,L in prov.items():
        ta=[p for p in L if p.get('kind') in ('technical_assistance','ta','help','advice') or 'help' in (p.get('kind') or '')]
        lv=collections.Counter(p.get('level') for p in L).most_common(1)[0][0]
        geo=collections.Counter(p.get('geo') for p in L).most_common(1)[0][0]
        url=next((p.get('url') for p in L if p.get('url')),'')
        e={'n':name,'level':lv,'geo':geo,'progs':[p['id'] for p in L][:12],'count':len(L),'url':url}
        if ta: helpers.append(dict(e,progs=[p['id'] for p in ta][:12],count=len(ta)))
        if len(ta)<len(L): funders.append(dict(e,progs=[p['id'] for p in L if p not in ta][:12],count=len(L)-len(ta)))
    for r in load(D/'lovable_capital_providers.json')['rows']:
        if not any(f['n'].lower()==r['name'].lower() for f in funders):
            funders.append({'n':r['name'],'level':'lender' if r['provider_type']=='cdfi' else 'state' if 'New Jersey' in r['name'] else 'federal','geo':'statewide','progs':[],'count':0,'url':r['official_source_url'],'sum':r['summary']})
    rank={'trenton':0,'county':1,'statewide':2,'regional':3,'national':4}
    for L in (funders,helpers): L.sort(key=lambda x:(rank.get(x['geo'],5),-x['count'],x['n']))
    network_log[:]=log
    return {'asOf':today,'note':'Businesses and offices only; no personal names. Places from Overture Maps (Meta, BrightQuery and others), CDLA-Permissive-2.0, reviewed in the Atlas database. Funders and free help come from the Atlas Capital catalog.',
            'groups':[{'key':g,'label':l,'desc':d} for g,l,d,_ in GROUPS],'offices':cur.get('offices',[]),'funders':funders,'helpers':helpers,'places':places}

CIP=[('health','Health care',r'^51'),('tech','Computers and technology',r'^(11|1512|1511)'),('trades','Construction and skilled trades',r'^(46|47|48|49|15|14)'),('business','Business and office',r'^52'),('education','Teaching and child care',r'^(13|19)'),('service','Food, personal and public service',r'^(12|43|44)'),('creative','Arts, media and design',r'^(50|09|10)'),('fitness','Fitness and recreation',r'^31')]
TECHNAME=re.compile(r'\b(computer|network\w*|database|digital literacy|cyber\w*|software|coding|IC-3)\b',re.I)
def field(sector,name=''):
    if TECHNAME.search(name):return 'tech'
    m=re.search(r'(\d{6})',sector or '');c=m.group(1) if m else ''
    for k,l,rx in CIP:
        if re.match(rx,c):return k
    return 'other'
def build_workforce(cap,cur):
    rows=load(D/'lovable_workforce_programs.json')['rows'];progs=[]
    A=load(D/'directory_approved.json') if (D/'directory_approved.json').exists() else {}
    rows=[r for r in rows if r['id'] not in A.get('programs_remove',{})]+[r for k,r in A.get('programs_add',{}).items() if k not in A.get('programs_remove',{})]
    X=(load(D/'etpl_details.json') if (D/'etpl_details.json').exists() else {}).get('programs',{})
    for r in rows:
        x=X.get(r['id'],{});exp=(x.get('provider_approval_expires') or r.get('provider_approval_expires') or '')[:10]
        nm=r['name'].strip();nm=nm.title().replace(' And ',' and ').replace(' Of ',' of ').replace(' For ',' for ') if nm.isupper() else nm
        progs.append({'id':r['id'],'n':nm,'prov':re.sub(r'-West Windsor Campus-Non-Credit Certifications$',' (West Windsor)',re.sub(r'\s+-\s+(PCS|DVRS|APPRENTICESHIP|Credit Programs|Certificate Programs \(Non-Credit\)|Non-Credit Certifications|GAINS Apprenticeship)$','',r['provider_name'])).strip(),
          'f':field(r.get('sector'),r['name']),'cred':r.get('credentials') or '','elig':r.get('eligibility') or '','where':(r.get('geography') or '').split(';')[-1].strip(),
          'desc':(r.get('description') or '')[:280],'url':r.get('application_url') or '','exp':exp,'expired':bool(exp and exp<today),
          **{k:v for k,v in (('cost',x.get('cost', r.get('cost'))),('hours',x.get('hours', r.get('hours'))),('funds',x.get('funds', r.get('funds'))),('evening',x.get('evening')),('spanish',x.get('spanish'))) if v not in (None,False,'')}})
    progs.sort(key=lambda x:(x['f'],x['n'].lower()))
    hire=[p['id'] for p in cap['programs'] if 'workforce' in (p.get('uses') or []) and p.get('source')!='grants.gov']
    return {'asOf':today,'note':'Training programs come from New Jersey’s Eligible Training Provider List (NJ Department of Labor), reviewed in the Atlas database. Enrollment dates are not in the state list: check with each provider.',
            'fields':[{'key':k,'label':l} for k,l,_ in CIP]+[{'key':'other','label':'Other fields'}],'services':cur.get('workforce',[]),'hire':hire,'programs':progs}

if __name__=='__main__':
    cap=load(OUT/'capital.json');cur=load(D/'directory_curated.json')
    n=build_network(cap,cur);w=build_workforce(cap,cur)
    json.dump(n,open(OUT/'network.json','w'),ensure_ascii=False,separators=(',',':'))
    L=['# Network data review','',f'Built {today} from the approved database snapshot. These changes apply to what Atlas shows; the database records are unchanged. Each line is a proposed correction to make (or unapprove) in the database.','']
    for kind in ('drop','move','rename','merge'):
        R=[x for x in network_log if x[0]==kind]
        if not R:continue
        L+=[f'## {kind.capitalize()} ({len(R)})','','| Record | Category in database | Address | Why |','|---|---|---|---|']
        L+=[f"| {x[1]['name']} | {x[1]['category']} | {x[1]['address']} | {x[2]} |" for x in sorted(R,key=lambda y:y[1]['name'].lower())]+['']
    open(D/'directory_review.md','w').write('\n'.join(L))
    json.dump(w,open(OUT/'workforce.json','w'),ensure_ascii=False,separators=(',',':'))
    print('network places',len(n['places']),collections.Counter(p['g'] for p in n['places']),'funders',len(n['funders']),'helpers',len(n['helpers']))
    print('workforce programs',len(w['programs']),collections.Counter(p['f'] for p in w['programs']),'expired',sum(p['expired'] for p in w['programs']),'hire',len(w['hire']))
