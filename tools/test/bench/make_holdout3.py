# Third held-out set: written after the universal search was added, run once, never used for tuning.
import json,os
H=os.path.dirname(os.path.abspath(__file__));Q=[]
def add(cat,qs,ok,bad=None):
    for q in qs:Q.append({'cat':cat,'q':q,'ok':ok if isinstance(ok,list) else [ok],'bad':bad or []})
add('address',['137-139 east state street trenton','whats the deal with 551 s broad'],r'137-139 E State|551 S Broad')
add('fact',['how old is the building at 20 s montgomery','price 137-139 e state st sold for','acreage of 551 s broad st','is 1 w state st owned by the city','zoning district for 20 s montgomery st'],r'\d{4}|\$|acre|sq ft|City|zon|Downtown|district')
add('find',['vacant land in the enterprise zone','properties for sale in south trenton','industrial buildings for lease','lots owned by the city on clinton ave','homes over 100 years old','big buildings for sale'],r'vacant|sale|lease|industrial|City|Clinton|19\d\d|built|sq ft|properties|buildings')
add('places',['chinese food','a bakery','where can i print something','shoe stores','bike shop','tattoo shops','a florist','furniture stores','car wash','thrift stores','veterinarian','plumbers'],r'restaurant|food|bak|print|shoe|apparel|bike|bicycle|tattoo|beauty|flor|furniture|car wash|auto|thrift|discount|vet|animal|pet|plumb|home service|shop|store|Places')
add('funding',['grants for youth programs','help for small landlords to fix rentals','loans for food trucks','green energy grants for nonprofits','funding for a tech startup','money for job training at my company'],r'program|youth|landlord|rental|repair|food|energy|nonprofit|tech|start|training|hir')
add('jobs',['medical billing classes','forklift training','become a pharmacy tech','jobs for people with a record','career help for adults'],r'Billing|forklift|warehouse|training|Pharmacy|job|record|One-Stop|career|Bonding')
add('howto',['how do i open a daycare at home','how do i register my business','how do i get a liquor license','do i need a permit to paint my house','how do i buy a foreclosed house'],r'license|register|Division of Revenue|permit|City|sheriff|step|Children and Families|ABC|Alcoholic')
add('explain',['what is an abatement','what’s a deed restriction','what does c-ms zoning mean','what is the trenton downtown association'],r'abatement|tax|deed|restrict|Main Street|C-MS|Downtown Association|district')
add('stats',['how many buildings were built before 1950','how many vacant lots are city owned','total number of restaurants in trenton'],r'\d')
add('atlas',['how does atlas work','who can use atlas'],r'Atlas|free|member|address')
add('typos',['buisness grants','rstaurants near state st','hamilton avenu vacant lots'],r'program|grant|restaurant|Hamilton|vacant')
GLOBAL_BAD=[r'doesn’t list any',r'I can answer questions about Trenton properties',r'you typed “',r'couldn’t find a street called',r'doesn’t track which businesses']
json.dump({'global_bad':GLOBAL_BAD,'questions':Q},open(os.path.join(H,'holdout3_bench.json'),'w'),indent=0,ensure_ascii=False)
print(len(Q))
