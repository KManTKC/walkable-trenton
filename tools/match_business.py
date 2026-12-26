"""Links each business to the property it sits on, by address: same street (allowing renamed streets
and small spelling differences, never a different direction like E vs W) and a house number inside the
property's number range, within 250 m. A property listed with no house number is accepted only on the
same street and within 40 m. Anything else stays unlinked rather than risk the wrong building."""
import re, math, collections, difflib
SUF={'street':'st','avenue':'ave','road':'rd','boulevard':'blvd','blv':'blvd','place':'pl','drive':'dr','lane':'ln','court':'ct','terrace':'ter','alley':'aly','parkway':'pkwy','highway':'hwy','square':'sq','plaza':'plz','circle':'cir'}
DIR={'west':'w','east':'e','north':'n','south':'s'}
ALIAS=[(r'\bmrtn\b','martin'),(r'\bmartin king\b','martin luther king'),(r'\bmlk\b','martin luther king'),(r'\bjr\b',''),(r'\brev s howard woodson way\b','calhoun st'),(r'\brev\b','')]
def street(s):
    w=[DIR.get(x,SUF.get(x,x)) for x in re.findall(r"[a-z0-9']+",s.lower())]
    s=' '.join(w)
    for a,b in ALIAS:s=re.sub(a,b,s)
    return re.sub(r'\s+',' ',s).strip()
def norm(a):
    a=a.lower().replace('.',' ').replace(',',' ')
    a=re.sub(r'\s(#|suite|suit|ste|apt|unit|fl|floor|rm|room|bldg|\d+(st|nd|rd|th) fl)\b.*$','',a)
    a=re.sub(r'\s\d+(st|nd|rd|th)\s+fl.*$','',a)
    a=re.sub(r'\b(trenton|nj|new jersey|086\d\d)\b','',a)
    m=re.match(r'\s*(\d+)(?:\s*-\s*(\d+))?[a-z]?(?:-?\s*(?:1/2|rear|r))?\s+(.*)',a)
    if not m:return None,None,street(a)
    lo=int(m.group(1));h=m.group(2);hi=int(h) if h and lo<=int(h)<lo+200 else lo
    return lo,hi,street(m.group(3))
def dist(a,b,c,d):return math.hypot((a-c)*111000,(b-d)*85000)
idx=collections.defaultdict(list);streets=[];_sim={}
def index_props(rows):
    for r in rows:
        lo,hi,st=norm(r[1] or '');idx[st].append((lo,hi,r))
    streets[:]=list(idx)
def same_streets(st):
    if st in _sim:return _sim[st]
    out=[st] if st in idx else []
    suf=st.split()[-1] if st else ''
    for s2 in streets:
        d1=st.split()[0] if st.split() and st.split()[0] in 'nsew' else '';d2=s2.split()[0] if s2.split() and s2.split()[0] in 'nsew' else ''
        if d1 and d2 and d1!=d2:continue
        if s2!=st and s2.split()[-1:]==[suf] and difflib.SequenceMatcher(None,st,s2).ratio()>=.9:out.append(s2)
    _sim[st]=out;return out
def match(b):
    lo,hi,st=norm(b.get('a') or '')
    cand=[]
    for s2 in same_streets(st):
        for a,z,r in idx[s2]:
            if lo is not None and a is not None and not(z<lo or a>hi):cand.append((dist(b['lat'],b['lng'],r[4],r[5]),r,'address'))
    cand=[c for c in cand if c[0]<250]
    if cand:return min(cand,key=lambda x:x[0])
    # same street, the property has no house number (e.g. "Plum St"): accept if very close
    near=[(dist(b['lat'],b['lng'],r[4],r[5]),r,'street') for s2 in same_streets(st) for a,z,r in idx[s2] if a is None]
    near=[c for c in near if c[0]<40]
    return min(near,key=lambda x:x[0]) if near else None
