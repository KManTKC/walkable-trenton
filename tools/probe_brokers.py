#!/usr/bin/env python3
"""One-off: learn how each broker page is built (link patterns, CSS class names, one card's text) so the
listings collector can parse it. Writes data/broker-probe.txt. No page content is stored beyond short samples."""
import re, json, urllib.request, collections, html
UA={'User-Agent':'TrentonForwardAtlas/1.0 (listings check; contact kdokyi@trentonforward.org)'}
PAGES=['https://segal-labate.com/listings/','https://segal-labate.com/listings/?wplpage=2',
       'https://www.fennelly.com/all-properties/','https://pott.managebuilding.com/Resident/public/rentals',
       'https://pott.managebuilding.com/robots.txt','https://segal-labate.com/wp-json/','https://www.fennelly.com/wp-json/wp/v2/types']
out=[]
for u in PAGES:
    try:
        b=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read().decode('utf-8','replace')
    except Exception as e:
        out.append('### %s\nERROR %s\n'%(u,e)); continue
    links=sorted(set(re.findall(r'href="([^"]+)"',b)))
    cls=collections.Counter(c for m in re.findall(r'class="([^"]+)"',b) for c in m.split())
    out.append('### %s  (%d bytes)\nlinks(%d): %s\ntop classes: %s\n'%(u,len(b),len(links),json.dumps([l for l in links if re.search(r'propert|listing|rental|/\d{3,}',l)][:60]),json.dumps(cls.most_common(70))))
    if u.endswith('robots.txt') or 'wp-json' in u: out.append(b[:1500]+'\n')
    else:
        i=b.find('itemprop'); j=b.find('wpl_prp')
        for k,name in ((i,'itemprop'),(j,'wpl_prp')):
            if k>0: out.append('sample near %s: %s\n'%(name,re.sub(r'\s+',' ',b[k-300:k+1500])))
        m=re.search(r'(?s)<(div|article|li)[^>]*class="[^"]*(property|listing|rental|unit)[^"]*"[^>]*>.{0,1800}',b)
        if m: out.append('card sample: %s\n'%re.sub(r'\s+',' ',m.group(0)))
open('data/broker-probe.txt','w').write('\n'.join(out))
print('probe written')
