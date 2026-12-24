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
 ('learn','Schools and training','Colleges and training schools',{'college_university','specialty_school','place_of_learning','educational_service','tutoring_service'}),
]
CAT2G={c:g for g,_,_,cs in GROUPS for c in cs}
NICE=lambda c:c.replace('_',' ').replace(' or ',' / ').capitalize()
# Trenton and its edges; keep good-confidence, open places only
inside=lambda la,lo:40.175<=la<=40.265 and -74.83<=lo<=-74.69
SKIP=re.compile(r'\b(garage|parking|cemetery|atm)\b',re.I)

def phone(p):
    d=re.sub(r'\D','',p or '')
    if len(d)==11 and d[0]=='1':d=d[1:]
    return f'({d[:3]}) {d[3:6]}-{d[6:]}' if len(d)==10 else ''

def build_network(cap,cur):
    rows=load(D/'lovable_business_locations.json')['rows']; places=[]; seen=set()
    for r in rows:
        g=CAT2G.get(r['category']); 
        if not g: continue
        try: la,lo,cf=float(r['lat']),float(r['lng']),float(r['conf'] or 0)
        except Exception: continue
        if cf<0.6 or not inside(la,lo) or r.get('st')!='open' or SKIP.search(r['name']): continue
        k=(r['name'].lower().strip(),(r.get('address') or '').lower()[:12])
        if k in seen: continue
        seen.add(k)
        places.append({'id':r['id'],'n':r['name'].strip(),'g':g,'c':NICE(r['category']),'a':(r.get('address') or '').strip(),'lat':round(la,6),'lng':round(lo,6),'ph':phone(r.get('phone')),'w':r.get('website') or ''})
    places.sort(key=lambda x:(x['g'],x['n'].lower()))
    # funders and free help come from the Capital catalog, so they always match it
    P=cap['programs']; prov=collections.defaultdict(list)
    for p in P:
        if p.get('source')=='grants.gov': continue
        for name in re.split(r'\s+·\s+',p.get('provider') or ''):
            name=name.strip()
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
    return {'asOf':today,'note':'Businesses and offices only; no personal names. Places from Overture Maps (Meta, BrightQuery and others), CDLA-Permissive-2.0, reviewed in the Atlas database. Funders and free help come from the Atlas Capital catalog.',
            'groups':[{'key':g,'label':l,'desc':d} for g,l,d,_ in GROUPS],'offices':cur.get('offices',[]),'funders':funders,'helpers':helpers,'places':places}

CIP=[('health','Health care',r'^5[01]'),('trades','Construction and skilled trades',r'^(46|47|48|49|15)'),('tech','Computers and technology',r'^11'),('business','Business and office',r'^52'),('education','Teaching and child care',r'^(13|19)'),('service','Food, personal and public service',r'^(12|43|44)')]
def field(sector):
    m=re.search(r'(\d{6})',sector or '');c=m.group(1) if m else ''
    for k,l,rx in CIP:
        if re.match(rx,c):return k
    return 'other'
def build_workforce(cap,cur):
    rows=load(D/'lovable_workforce_programs.json')['rows'];progs=[]
    for r in rows:
        exp=(r.get('provider_approval_expires') or '')[:10]
        progs.append({'id':r['id'],'n':r['name'],'prov':re.sub(r'\s+-\s+(PCS|DVRS|APPRENTICESHIP|Credit Programs|Certificate Programs \(Non-Credit\)|Non-Credit Certifications)$','',r['provider_name']).strip(),
          'f':field(r.get('sector')),'cred':r.get('credentials') or '','elig':r.get('eligibility') or '','where':(r.get('geography') or '').split(';')[-1].strip(),
          'desc':(r.get('description') or '')[:280],'url':r.get('application_url') or '','exp':exp,'expired':bool(exp and exp<today)})
    progs.sort(key=lambda x:(x['f'],x['n'].lower()))
    hire=[p['id'] for p in cap['programs'] if 'workforce' in (p.get('uses') or []) and p.get('source')!='grants.gov']
    return {'asOf':today,'note':'Training programs come from New Jersey’s Eligible Training Provider List (NJ Department of Labor), reviewed in the Atlas database. Enrollment dates are not in the state list: check with each provider.',
            'fields':[{'key':k,'label':l} for k,l,_ in CIP]+[{'key':'other','label':'Other fields'}],'services':cur.get('workforce',[]),'hire':hire,'programs':progs}

if __name__=='__main__':
    cap=load(OUT/'capital.json');cur=load(D/'directory_curated.json')
    n=build_network(cap,cur);w=build_workforce(cap,cur)
    json.dump(n,open(OUT/'network.json','w'),ensure_ascii=False,separators=(',',':'))
    json.dump(w,open(OUT/'workforce.json','w'),ensure_ascii=False,separators=(',',':'))
    print('network places',len(n['places']),collections.Counter(p['g'] for p in n['places']),'funders',len(n['funders']),'helpers',len(n['helpers']))
    print('workforce programs',len(w['programs']),collections.Counter(p['f'] for p in w['programs']),'expired',sum(p['expired'] for p in w['programs']),'hire',len(w['hire']))
