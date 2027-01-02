'use strict';var DV=0;
// Atlas "Ask": turns a plain question into filters over Atlas records and writes the answer from the data.
// No AI. Every number in an answer is counted from the records; anything unknown is said plainly.
const Ask=(()=>{
 const F={id:0,addr:1,block:2,lot:3,lat:4,lng:5,zip:6,type:7,av:8,year:9,bldg:10,stories:11,sqft:12,src:13,lo:14,hi:15,flags:16,ask:17,land:18,impr:19};
 const BIT={city:1,uez:2,hist:4,flood:8,listed:16};
 let layersTried=false,layersReady=Promise.resolve(null),SW=new Map(),RY=null,RSRC='';let D=null,rows=[],types=[],programs=[],addrIndex=[];const yearNote={},sales={},sizeNote={},hist={},lotAc={},floodZone={},cityFrom={},reviewed={};let floodAsOf=null,cityList=null,reviewedAsOf=null,reviewedReady=Promise.resolve(0);let taxAsOf=null,salesAsOf=null,LY=null;
 const EXEMPT=/^(Public property|Public school property|Other school property|Church and charitable property|Other exempt property|Cemeteries and graveyards)$/;
 const ABBR={street:'st',avenue:'ave',av:'ave',boulevard:'blvd',road:'rd',place:'pl',drive:'dr',lane:'ln',court:'ct',terrace:'ter',parkway:'pkwy',north:'n',south:'s',east:'e',west:'w',martin:'mrtn',luther:'luther'};
 const norm=s=>(s||'').toLowerCase().replace(/[.,#']/g,' ').replace(/\s+/g,' ').trim().split(' ').map(w=>ABBR[w]||w).join(' ');
 const LAND={'train station':[40.2178,-74.7546,650],'transit center':[40.2178,-74.7546,650],'state house':[40.2206,-74.7699,450],'downtown':[40.2196,-74.7660,700],'war memorial':[40.2187,-74.7695,400],'mercer county community college':[40.2216,-74.7638,350],'mccc':[40.2216,-74.7638,350],'waterfront':[40.2128,-74.7676,700],'river':[40.2128,-74.7676,700],'trenton makes bridge':[40.2069,-74.7637,500],'cadwalader park':[40.2280,-74.7880,500]};

 // Reviewed facts approved by Trenton Forward in Admin: they fill gaps Atlas's own public records leave, and never replace a value Atlas already has
function applyReviewed(rv){if(!rv||!rv.facts)return 0;reviewedAsOf=rv.asOf||null;const byId=new Map(rows.map(r=>[r[F.id],r]));let n=0;
   for(const [id,f] of Object.entries(rv.facts)){const r=byId.get(id);if(!r||!f)continue;const got=[];
    DV++;const sq=f.squareFootage&&+f.squareFootage.value;if(sq>0&&!r[F.sqft]&&!(sizeNote[id]&&sizeNote[id].state==='not-building')){r[F.sqft]=sq;r[F.src]=3;r[F.lo]=null;r[F.hi]=null;got.push('building size')}
    const yb=f.yearBuilt&&+f.yearBuilt.value;if(yb>1700&&yb<=new Date().getFullYear()&&!r[F.year]){r[F.year]=yb;got.push('year built')}
    const ac=f.lotAcres&&+f.lotAcres.value;if(ac>0&&!lotAc[id]){lotAc[id]=ac;got.push('lot size')}
    const bd=f.buildingDescription&&f.buildingDescription.value;if(bd&&typeof bd==='string'&&!r[F.bldg]){r[F.bldg]=bd;got.push('building description')}
    if(f.cityOwned&&f.cityOwned.value===true&&!(r[F.flags]&BIT.city)){r[F.flags]|=BIT.city;DV++;cityFrom[id]='reviewed';got.push('City ownership')}
    const se=f.sizeEstimate;if(se&&se.low>0&&se.high>=se.low&&!r[F.sqft]){r[F.lo]=Math.round(se.low);r[F.hi]=Math.round(se.high);got.push('size estimate')}
    if(got.length){n++;reviewed[id]={fields:got,at:Object.values(f).map(x=>x&&x.reviewedAt).filter(Boolean).sort().pop()||null}}}
  return n}
async function load(){
  const day=new Date().toISOString().slice(0,10),opt=u=>fetch(u).then(r=>r.ok?r.json():null).catch(()=>null);
  const [p,g,tl,sl,fl,cl]=await Promise.all([fetch('props.json').then(r=>r.json()),fetch('programs.json?v=2').then(r=>r.json()).catch(()=>[]),fetch('taxlist.json?'+new Date().toISOString().slice(0,10)).then(r=>r.ok?r.json():null).catch(()=>null),fetch('sales.json?'+new Date().toISOString().slice(0,10)).then(r=>r.ok?r.json():null).catch(()=>null),opt('flood.json?'+day),opt('citylist.json?'+day)]);
  D=p;rows=p.rows;types=p.types;programs=g;
  // Map layers (zoning, redevelopment, permits…) are the largest file: Atlas answers without them, and they arrive in the background
  // one retry on a weak connection, so a dropped download doesn't leave zoning and planning empty
  const getLY=()=>fetch('layers.json?'+new Date().toISOString().slice(0,10)).then(r=>r.ok?r.json():null).catch(()=>null);
  // reviewed facts come after first paint, so a large file never slows opening Atlas
  reviewedReady=location.pathname.startsWith('/site/')?fetch('/api/public/atlas-reviewed.json?'+Math.floor(Date.now()/6e5)).then(r=>r.ok?r.json():null).catch(()=>null).then(rv=>applyReviewed(rv)):Promise.resolve(0);
  layersReady=getLY().then(ly=>ly||new Promise(res=>setTimeout(res,4000)).then(getLY)).then(ly=>{LY=ly||null;layersTried=true;return LY});
  // Tax-list fields from the State's parcels layer: building size from the description, and the last recorded sale
  if(tl&&tl.byId){taxAsOf=tl.asOf;rows.forEach(r=>{const t=tl.byId[r[F.id]];if(!t)return;const [sq,sd,sp,ac]=t;if(ac>0)lotAc[r[F.id]]=ac;
   if(sd)sales[r[F.id]]={date:sd,price:sp};
   if(sq>0){if(!r[F.sqft]){DV++;r[F.sqft]=sq;r[F.src]=2;sizeNote[r[F.id]]={state:'added'}}else if(r[F.src]===2&&Math.abs(r[F.sqft]-sq)>Math.max(5,sq*0.01)){sizeNote[r[F.id]]={state:'updated',from:r[F.sqft]};r[F.sqft]=sq}}})}
  // FEMA flood zones (via NJDEP), matched to each property's point by the weekly refresh
  if(fl&&fl.byId){floodAsOf=fl.asOf;rows.forEach(r=>{const z=fl.byId[r[F.id]];if(z){floodZone[r[F.id]]=z;if(!/^0\.2/.test(z))r[F.flags]|=BIT.flood}})}
  // The City's own list of City-owned properties: reviewed matches the tax list does not show as City-owned
  if(cl&&cl.ids){cityList=cl;DV++;const S=new Set(cl.ids);rows.forEach(r=>{if(S.has(r[F.id])&&!(r[F.flags]&BIT.city)){r[F.flags]|=BIT.city;cityFrom[r[F.id]]='list'}})}
  // No building described means no building size: a bare "9228 SF" on an empty lot is land area, or a building that is gone.
  // The number stays on record as an area note, never as floor area (Blueprint: parcel area is not gross building area).
  rows.forEach(r=>{if(r[F.sqft]&&/^No building/i.test(r[F.bldg]||'')){sizeNote[r[F.id]]={state:'not-building',area:r[F.sqft],from:r[F.src]};r[F.sqft]=null;r[F.src]=0;r[F.lo]=null;r[F.hi]=null}});
  // (applyCorrections is declared below and hoisted)
  // Year built: impossible values (before 1700, after this year) and the placeholder 1700 are not shown as fact.
  // Approved corrections in corrections.json replace them, always keeping the original value.
  const YR=new Date().getFullYear(),byIdx=new Map(rows.map(r=>[r[F.id],r]));
  rows.forEach(r=>{const y=r[F.year];if(!y)return;if(y<1800||y>YR){yearNote[r[F.id]]={raw:y,state:'unconfirmed'};r[F.year]=null}});
  try{const c=await fetch('corrections.json?v=3').then(r=>r.json());applyCorrections(c.corrections||[])}catch(e){}
  // Every recorded sale since 2020 (state SR1A files) and living space from those sales
  if(sl&&sl.byId){salesAsOf=sl.asOf;Object.assign(hist,sl.byId);const LS=(sl.livingSpace||{}).byId||{};
   rows.forEach(r=>{const l=LS[r[F.id]];if(l&&l[0]>=300&&!r[F.sqft]){r[F.sqft]=l[0];r[F.src]=1;sizeNote[r[F.id]]={state:'living',date:l[2]}}})}
  IDXR=null;
  return {count:rows.length,asOf:p.asOf}
 }
 const typeOf=r=>types[r[F.type]]||'Unknown';
 const has=(r,b)=>(r[F.flags]&b)===b;
 // ---------- historic designations (NJ Historic Preservation Office) ----------
 // byId: atlasId -> ['d3','p17'] pointing at districts / individual property records. Statuses come straight from NJDEP.
 let H=null,HM=new Map();
 const designated=x=>!/^IDENTIFIED/.test(x.s||'')||!!x.loc;
 function setHistoric(h){DV++;
  // accept both the short schema and NJDEP's long field names
  const norm=x=>x.s!==undefined?x:{n:(x.NAME||'').trim(),s:x.STATUS||'',nr:x.NRDATE,sr:x.SRDATE,doe:x.DOEDATE,shpo:x.SHPODATE,loc:x.LOCALDATE,hd:x.HD_NAME,c:x.n};
  h={...h,districts:(h.districts||[]).map(norm),properties:(h.properties||[]).map(norm)};
  H=h;HM=new Map();const idx=new Map(rows.map(r=>[r[F.id],r]));
  for(const [id,refs] of Object.entries(h.byId||{})){
   const recs=refs.map(k=>{const key=Array.isArray(k)?k[0]:k[0],i=Array.isArray(k)?k[1]:+k.slice(1);const x=(key==='d'?h.districts:h.properties)[i];return x&&{...x,kind:key}}).filter(Boolean);
   HM.set(id,recs);const r=idx.get(id);if(r&&recs.some(designated))r[F.flags]|=BIT.hist
  }
  return HM.size
 }
 const histInfo=id=>HM.get(id)||[];
 // ---------- public layers: zoning, redevelopment, Opportunity Zones, tracts, contaminated sites, permits ----------
 const L=id=>(LY&&LY.byId&&LY.byId[id])||{};
 const ZONES=[['downtown','DT'],['dt','DT'],['transit','TOD'],['tod','TOD'],['main street','C-MS'],['c-ms','C-MS'],['corridor commercial','C-CC'],['c-cc','C-CC'],['mixed-use flex','C-MX'],['c-mx','C-MX'],
  ['riverfront','R-MX'],['r-mx','R-MX'],['industrial mixed','I-MU'],['i-mu','I-MU'],['light industrial','I-L'],['i-l','I-L'],['general industrial','I-G'],['i-g','I-G'],['industrial','I-'],['institutional','INST'],
  ['open space','OS-R'],['high density residential','RH'],['medium density residential','RM'],['low density','RL'],['residential','R'],['mixed-use transition','MU-T'],['mixed use','MU'],['mixed-use','MU'],['commercial','C-']];
 // a real sale: the State counted it as usable, or it has a price over $100
 const realSales=id=>(hist[id]||[]).filter(x=>x[0]&&(x[2]||x[1]>100)).map(x=>({date:x[0],price:x[1],usable:!!x[2],code:x[3]}));
 const soldBetween=(r,a,b)=>{const L=realSales(r[F.id]);const ls=sales[r[F.id]];if(!L.length&&ls&&ls.price>100)L.push(ls);return L.some(x=>x.date>=a&&(!b||x.date<=b))};
 function comps(r,n=5){
  if(!r[F.lat])return [];const t=typeOf(r),since=new Date(Date.now()-3*365*864e5).toISOString().slice(0,10),out=[];
  rows.forEach(x=>{if(x===r||!x[F.lat]||typeOf(x)!==t)return;const d=dist(r[F.lat],r[F.lng],x[F.lat],x[F.lng]);if(d>600)return;
   const s=realSales(x[F.id]).find(y=>y.usable&&y.price>1000&&y.date>=since);if(s)out.push({row:x,sale:s,d})});
  return out.sort((a,b)=>a.d-b.d).slice(0,n)
 }
 // ---------- broker listings (collected weekly from brokers' own pages) ----------
 let LM=new Map();
 function setListings(L){DV++;
  LM=new Map();const idx=new Map(rows.map(r=>[r[F.id],r]));
  // The weekly broker check is the one source of truth for what's on the market: an older "for sale" mark from the
  // first build is cleared unless a broker still lists the property this week
  if((L.listings||[]).length)rows.forEach(r=>{if(r[F.flags]&BIT.listed){r[F.flags]&=~BIT.listed;r[F.ask]=null}});
  (L.listings||[]).forEach(l=>{if(!l.id)return;(LM.get(l.id)||LM.set(l.id,[]).get(l.id)).push(l);const r=idx.get(l.id);if(r&&l.active&&/^(For sale|Business for sale)$/.test(l.status)){r[F.flags]|=BIT.listed;if(l.price>0)r[F.ask]=l.price}});
  return LM.size
 }
 const listingsFor=id=>LM.get(id)||[];
 const isLease=r=>listingsFor(r[F.id]).some(l=>l.active&&l.status==='For lease');

 const isRegister=r=>histInfo(r[F.id]).some(x=>/NHL|LISTED/.test(x.s||'')||x.nr||x.sr);
 const isLocal=r=>histInfo(r[F.id]).some(x=>/LOCALLY/.test(x.s||'')||x.loc);
 const isIndiv=r=>histInfo(r[F.id]).some(x=>/_INDV$/.test(x.s||'')&&designated(x));

 const size=r=>r[F.sqft]?{v:r[F.sqft],kind:'documented'}:(r[F.lo]&&r[F.hi])?{v:Math.round((r[F.lo]+r[F.hi])/2),kind:'estimate'}:null;
 const exempt=r=>EXEMPT.test(typeOf(r));
 // vacant = recorded as vacant land, or no building on record (many City-owned lots are classed as public property)
 const isVacant=r=>/Vacant land|Development land/.test(typeOf(r))||r[F.bldg]==='No building on record';
 let RATE=5.890;const setRate=(v,y,src)=>{RATE=v;if(y)RY=y;if(src)RSRC=src};const rate=()=>RATE;
 const tax=r=>(!exempt(r)&&r[F.av]>0)?Math.round(r[F.av]*RATE/100):null;
 const money=n=>n==null?'—':'$'+Math.round(n).toLocaleString('en-US');
 const dist=(a,b,c,d)=>Math.hypot((a-c)*111100,(b-d)*85000);

 // ---- understanding the question ----
 const TYPES=[
  [/\b(vacant|empty lots?|undeveloped|land)\b/,t=>/Vacant land|Development land/.test(t),'vacant lots'],
  [/\b(offices?)\b/,t=>/Office|Commercial/.test(t),'office and commercial properties'],
  [/\b(retail|stores?|shops?|storefronts?|restaurants?)\b/,t=>/Retail|Shopping|Commercial/.test(t),'retail and commercial properties'],
  [/\b(commercial)\b/,t=>/Commercial|Office|Retail|Shopping|Mixed-use|Automotive/.test(t),'commercial properties'],
  [/\b(industrial|warehouses?|manufactur\w*|factor(y|ies)|flex|logistics)\b/,t=>/Industrial/.test(t),'industrial properties'],
  [/\b(apartments?|multi-?family|housing)\b/,t=>/Apartment|Multifamily/.test(t),'apartment and multifamily buildings'],
  [/\b(mixed[- ]use)\b/,t=>/Mixed-use|mixed-use/.test(t),'mixed-use properties'],
  [/\b(homes?|houses?|residential)\b/,t=>t==='Residential','residential properties'],
  [/\b(church(es)?|charit\w*)\b/,t=>/Church/.test(t),'church and charitable properties'],
  [/\b(schools?)\b/,t=>/school/i.test(t),'school properties'],
  [/\b(public|government|state[- ]owned)\b/,t=>/^Public property$/.test(t),'public properties']
 ];
 const PROGRAM_WORDS=/\b(grants?|loans?|tax credits?|financing|funding|funds?|programs?|incentives?|money|capital)\b/;
 function parseNum(n,k){let v=parseFloat(String(n).replace(/,/g,''));if(k)v*=1000;return v}

 function understand(text){
  const t=' '+text.toLowerCase().replace(/[’']/g,"'")+' ',f={labels:[],quals:[]};
  // a specific address?
  const am=t.match(/(?:^\s*|\b(?:at|is|about|of|for)\s+)(\d+[a-z]?(?:-\d+)?)\s+((?:[nsew]\.?\s+)?[a-z][a-z .']+?(?:\s(?:st|street|ave|avenue|blvd|boulevard|rd|road|pl|place|dr|drive|ln|lane|ct|court|ter|terrace|way|alley|aly))\b)/);
  if(am&&!/\b(sq|square|sf|feet|ft|k)\b/.test(am[2].split(' ')[0]))f.address=am[1]+' '+am[2];
  // landmark names ("State House", "War Memorial") must not be read as property types ("house" is not a home here)
  const tt=Object.keys(LAND).reduce((x,n)=>x.split(n).join(' '),t);
  for(const [re,test,label] of TYPES)if(re.test(tt)){if(label==='vacant lots')f.vacant=true;else f.type=test;f.typeLabel=label;break}
  if(/\bcity[- ]?owned|owned by the city|city property|city's\b/.test(t)){f.city=true;f.quals.push('owned by the City')}
  if(/\b(uez|enterprise zone)\b/.test(t)){f.uez=true;f.quals.push('in the Urban Enterprise Zone')}
  {const y=new Date().getFullYear();let m;
   if((m=t.match(/\bsold (?:since|after) (\d{4})\b/))){f.soldFrom=m[1]+'-01-01';f.quals.push('sold since '+m[1])}
   else if((m=t.match(/\bsold in (\d{4})\b/))){f.soldFrom=m[1]+'-01-01';f.soldTo=m[1]+'-12-31';f.quals.push('sold in '+m[1])}
   else if(/\b(recently sold|sold recently|sold (in )?(the )?(last|past) (year|12 months))\b/.test(t)){const d=new Date(Date.now()-365*864e5).toISOString().slice(0,10);f.soldFrom=d;f.quals.push('sold in the last 12 months')}}
  {let m;
   if(/\bopportunity zones?\b|\b(oz|qoz)\b/.test(t)&&!PROGRAM_WORDS.test(t)){const y27=/\b(2027|new|newly)\b/.test(t),y18=/\b(2018|old|original|expir\w*|ending)\b/.test(t);
    f.oz=y27&&!y18?'2027':y18&&!y27?'2018':true;f.quals.push(f.oz==='2027'?'in an Opportunity Zone on the 2027 list':f.oz==='2018'?'in an Opportunity Zone on the 2018 list':'in an Opportunity Zone (2018 or 2027 list)')}
   if((m=t.match(/\bzon(?:ed|ing)\s+(?:for\s+|as\s+)?([a-z\- ]{2,30}?)(?=\s+(?:on|in|near|with|over|under|and|that|for)\b|$)/))){const z=ZONES.find(([k])=>m[1].trim().startsWith(k));if(z){f.zone=z[1];f.quals.push('zoned '+m[1].trim())}}
   if(/\bredevelopment (area|zone|plan)s?\b|\bin (a )?redevelopment\b/.test(t)){f.redev=true;f.quals.push('in a redevelopment area')}
   if(/\b(known )?contaminated\b|\bcontamination\b/.test(t)&&!PROGRAM_WORDS.test(t)){f.kcs=true;f.quals.push('with a known contaminated site on the property (NJDEP)')}
   if((m=t.match(/\bpermits? (?:since|after|in) (\d{4})\b/))){f.permitFrom=m[1]+'-01-01';f.quals.push('with permits since '+m[1])}
   else if(/\b(recent|active) (construction|permits?|building permits?)\b/.test(t)){f.permitFrom=new Date(Date.now()-2*365*864e5).toISOString().slice(0,10);f.quals.push('with permits in the last 2 years')}}
  if(/\bfor (lease|rent)\b|\bto (lease|rent)\b|\bleasing\b|\bfor-lease\b/.test(t)){f.lease=true;f.quals.push('for lease on a broker’s site')}
  if(/\b(national|state|nj|new jersey)\s+register\b|\bon the register\b|\bregister[- ]listed\b|\blisted historic\b/.test(t)&&!PROGRAM_WORDS.test(t)){f.register=true;f.quals.push('listed on the National or NJ Register')}
  else if(/\blocal(ly)?\s+(designated\s+)?historic|\blocal landmark/.test(t)&&!PROGRAM_WORDS.test(t)){f.localHist=true;f.quals.push('in a locally designated historic district or landmark')}
  else if(/\bindividually (listed|eligible|designated)\b/.test(t)&&!PROGRAM_WORDS.test(t)){f.indiv=true;f.quals.push('individually listed or eligible as historic')}
  else if(/\bhistoric\b/.test(t)&&!PROGRAM_WORDS.test(t)){f.hist=true;f.quals.push('historic (designated, listed or eligible)')}
  if(/\bflood\b/.test(t)){if(/\b(not|outside|out of|no)\b[^.]*flood/.test(t)){f.noFlood=true;f.quals.push('outside a flood zone')}else{f.flood=true;f.quals.push('in a flood zone')}}
  if(/\b(not|isn't|aren't|no longer|never|un)[- ]?(for sale|for lease|listed|on the market|available)\b/.test(t)){f.notListed=true;f.quals.push('not listed for sale')}
  else if(/\bfor sale\b/.test(t)||(!f.lease&&/\b(listed|on the market|available)\b/.test(t))){f.listed=true;f.quals.push('listed for sale')}
  let m=t.match(/\b(?:over|more than|at least|above|bigger than|larger than|minimum(?: of)?|min)\s*\$?([\d,.]+)\s*(k)?\s*(?:sq\.?\s*f(?:ee)?t|square\s*f(?:ee|oo)t|sf)\b/);
  if(m){f.min=parseNum(m[1],m[2]);f.quals.push('over '+f.min.toLocaleString('en-US')+' sq ft')}
  m=t.match(/\b(?:under|less than|below|smaller than|at most|max(?:imum)?(?: of)?)\s*\$?([\d,.]+)\s*(k)?\s*(?:sq\.?\s*f(?:ee)?t|square\s*f(?:ee|oo)t|sf)\b/);
  if(m){f.max=parseNum(m[1],m[2]);f.quals.push('under '+f.max.toLocaleString('en-US')+' sq ft')}
  m=t.match(/\b([\d,.]+)\s*(k)?\+?\s*(?:sq\.?\s*f(?:ee)?t|square\s*f(?:ee|oo)t|sf)\s*(?:or more|and up|plus)\b/);
  if(m&&!f.min){f.min=parseNum(m[1],m[2]);f.quals.push('over '+f.min.toLocaleString('en-US')+' sq ft')}
  // ranges: "between 2,000 and 10,000 sq ft", "2000-10000 sq ft", "2k to 10k sf"
  m=t.match(/\b(?:between\s+)?([\d,.]+)\s*(k)?\s*(?:sq\.?\s*f(?:ee)?t|square\s*f(?:ee|oo)t|sf)?\s*(?:and|to|-|–)\s*([\d,.]+)\s*(k)?\s*(?:sq\.?\s*f(?:ee)?t|square\s*f(?:ee|oo)t|sf)\b/);
  if(m){const a=parseNum(m[1],m[2]),b=parseNum(m[3],m[4]);if(a>0&&b>a){f.quals=f.quals.filter(q=>!/sq ft$/.test(q));f.min=a;f.max=b;f.quals.push(a.toLocaleString('en-US')+'–'+b.toLocaleString('en-US')+' sq ft')}}
  m=t.match(/\b(?:assessed|valued?|worth)\s*(?:at\s*)?(?:over|above|more than|at least)\s*\$?([\d,.]+)\s*(k|m)?\b/)||t.match(/\b(?:over|above|more than)\s*\$([\d,.]+)\s*(k|m)?\b/);
  if(m){f.avMin=parseFloat(m[1].replace(/,/g,''))*(m[2]==='k'?1e3:m[2]==='m'?1e6:1);f.quals.push('assessed over '+money(f.avMin))}
  m=t.match(/\bbuilt\s+(?:between\s+)?(\d{4})\s*(?:and|to|-|–)\s*(\d{4})\b/);
  if(m&&+m[2]>+m[1]){f.yearFrom=+m[1];f.yearTo=+m[2];f.quals.push('built '+m[1]+'–'+m[2])}
  else if((m=t.match(/\bbuilt\s+in\s+the\s+(\d{3})0s\b/))){f.yearFrom=+(m[1]+'0');f.yearTo=f.yearFrom+9;f.quals.push('built in the '+m[1]+'0s')}
  m=t.match(/\b(?:assessed|valued?|worth|priced?)\s*(?:at\s*)?(?:under|below|less than)\s*\$?([\d,.]+)\s*(k|m)?\b/)||t.match(/\b(?:under|below|less than)\s*\$([\d,.]+)\s*(k|m)?\b/);
  if(m){let v=parseFloat(m[1].replace(/,/g,''))*(m[2]==='k'?1e3:m[2]==='m'?1e6:1);f.avMax=v;f.quals.push('assessed under '+money(v))}
  m=t.match(/\bbuilt\s+(before|prior to|after|since)\s+(\d{4})\b/);
  if(m){if(/before|prior/.test(m[1])){f.yearMax=+m[2];f.quals.push('built before '+m[2])}else{f.yearMin=+m[2];f.quals.push('built after '+m[2])}}
  m=t.match(/\b(086\d\d)\b/);if(m){f.zip=m[1];f.quals.push('in '+m[1])}
  for(const [name,[la,ln,r]] of Object.entries(LAND))if(t.replace(/\bzon(?:ed|ing)\s+(?:for\s+|as\s+)?\S+/g,' ').includes(name)){f.near={lat:la,lng:ln,r,name};f.quals.push('near the '+name.replace(/^(mccc|downtown|waterfront)$/,w=>({mccc:'MCCC campus',downtown:'downtown core',waterfront:'waterfront'})[w]));break}
  m=t.replace(/\b(?:on|in)\s+the\s+(?:national|state|nj|new jersey)?\s*register\b/g,' ').match(/\b(?:on|along|off)\s+((?:[nsew]\.?\s+)?[a-z][a-z.' ]*?)(?:\s+(?:st|street|ave|avenue|blvd|boulevard|rd|road|pl|place|dr|drive|ln|lane|way))?(?=\s+(?:with|over|under|that|which|in|and|for|built|before|after|assessed|near|owned|listed|available|zoned|or|largest|biggest|cheapest|oldest|newest|sorted|only|city|vacant|commercial|retail|office|industrial)\b|\s*[?.,!]|\s*$)/);
  if(m&&!f.address){const s=norm(m[1]).replace(/\b(the|a)\b/g,'').trim();if(s&&!/^(sale|lease|the market|market)$/.test(s)){f.street=s;f.quals.push('on '+titleStreet(m[0].replace(/^\s*(on|along|off)\s+/,'')))}}
  if(/\b(largest|biggest|most space)\b/.test(t))f.sort='size';
  else if(/\b(cheapest|least expensive|lowest (?:value|assessment))\b/.test(t))f.sort='low';
  else if(/\b(most valuable|highest (?:value|assessment)|priciest)\b/.test(t))f.sort='high';
  else if(/\b(oldest)\b/.test(t))f.sort='old';
  else if(/\b(newest)\b/.test(t))f.sort='new';
  f.programs=PROGRAM_WORDS.test(t);
  f.any=!!(f.avMin||f.yearFrom||f.yearTo||f.own||(f.uses&&f.uses.length)||f.oz||f.zone||f.redev||f.kcs||f.permitFrom||f.soldFrom||f.lease||f.register||f.localHist||f.indiv||f.notListed||f.vacant||f.type||f.city||f.uez||f.hist||f.flood||f.noFlood||f.listed||f.min||f.max||f.avMax||f.yearMax||f.yearMin||f.zip||f.near||f.street);
  return f
 }
 const titleStreet=s=>s.trim().replace(/\b\w/g,c=>c.toUpperCase());

 function findAddress(q){
  const n=norm(q),m=n.match(/^(\d+)(?:[a-z])?(?:-(\d+))?\s+(.*)$/);if(!m)return [];
  const num=+m[1],st=m[3].split(' ').filter(w=>w&&w!=='trenton'&&w!=='nj');
  const out=[];
  ix();addrIndex.forEach((a,i)=>{if(!(num>=a.lo&&num<=a.hi))return;const words=a.street.split(' ');if(st.every(w=>words.includes(w)))out.push([a.lo===num?0:1,i])});
  out.sort((x,y)=>x[0]-y[0]);
  // one exact number match beats ranges that merely include the number (155 N Broad St, not 152-162 N Broad St)
  const exact=out.filter(x=>x[0]===0&&!/^TFP-/.test(rows[x[1]][F.id]));
  let hits=(exact.length===1?exact:out).map(x=>rows[x[1]]);
  // an Atlas listing record (TFP-) at the same address as a tax parcel is shown on the parcel's profile, not as a second result
  const parcels=hits.filter(r=>!/^TFP-/.test(r[F.id]));
  if(parcels.length)hits=hits.filter(r=>!/^TFP-/.test(r[F.id])||!parcels.some(p=>p[F.addr].toLowerCase()===r[F.addr].toLowerCase()));
  return hits.slice(0,6)
 }
 function linkedListing(r){if(/^TFP-/.test(r[F.id]))return null;return rows.find(x=>/^TFP-/.test(x[F.id])&&x[F.addr].toLowerCase()===r[F.addr].toLowerCase())||null}
 function matches(r,f){
  if(f.type&&!f.type(typeOf(r)))return false;
 if(f.vacant&&!isVacant(r))return false;
  if(f.city&&!has(r,BIT.city))return false;
  if(f.uez&&!has(r,BIT.uez))return false;
  if(f.hist&&!has(r,BIT.hist))return false;
  if(f.soldFrom&&!soldBetween(r,f.soldFrom,f.soldTo))return false;
  if(f.oz||f.zone||f.redev||f.kcs||f.permitFrom){const l=L(r[F.id]);
   if(f.oz===true&&!(l.oz||l.oz2))return false;if(f.oz==='2027'&&!l.oz2)return false;if(f.oz==='2018'&&!l.oz)return false;
   if(f.zone&&!(l.z||'').toUpperCase().startsWith(f.zone))return false;
   if(f.redev&&!l.rd)return false;
   if(f.kcs&&!(l.ks&&l.ks.length))return false;
   if(f.permitFrom&&!(l.pm||[]).some(p=>p[0]>=f.permitFrom))return false}
  if(f.lease&&!isLease(r))return false;
  if(f.register&&!isRegister(r))return false;if(f.localHist&&!isLocal(r))return false;if(f.indiv&&!isIndiv(r))return false;
  if(f.flood&&!has(r,BIT.flood))return false;
  if(f.noFlood&&has(r,BIT.flood))return false;
  if(f.listed&&!has(r,BIT.listed))return false;
 if(f.notListed&&has(r,BIT.listed))return false;
  if(f.min||f.max){const s=size(r);if(!s)return false;if(f.min&&s.v<f.min)return false;if(f.max&&s.v>f.max)return false}
  if(f.avMax&&!(r[F.av]>0&&r[F.av]<=f.avMax))return false;
  if(f.avMin&&!(r[F.av]>=f.avMin))return false;
  if(f.yearFrom&&!(r[F.year]>=f.yearFrom))return false;
  if(f.yearTo&&!(r[F.year]&&r[F.year]<=f.yearTo))return false;
  if(f.uses&&f.uses.length&&!f.uses.some(u=>USE[u]&&USE[u].test(r)))return false;
  if(f.own&&OWN[f.own]&&!OWN[f.own].test(r))return false;
  if(f.yearMax&&!(r[F.year]&&r[F.year]<f.yearMax))return false;
  if(f.yearMin&&!(r[F.year]&&r[F.year]>f.yearMin))return false;
  if(f.zip&&r[F.zip]!==f.zip)return false;
  if(f.near&&dist(r[F.lat],r[F.lng],f.near.lat,f.near.lng)>f.near.r)return false;
  if(f.streetKey){if(!streetMatch(r[F.id],f.streetKey))return false}
  else if(f.street){ix();const i=RIDX.get(r);const words=(addrIndex[i]||{street:''}).street;if(!(' '+words+' ').includes(' '+f.street+' '))return false}
  return true
 }
 function order(list,f){
  const s=r=>size(r)?.v||0;
  if(f.sort==='size')return list.sort((a,b)=>s(b)-s(a));
  if(f.sort==='low')return list.sort((a,b)=>(a[F.av]||9e12)-(b[F.av]||9e12));
  if(f.sort==='high')return list.sort((a,b)=>(b[F.av]||0)-(a[F.av]||0));
  if(f.sort==='old')return list.sort((a,b)=>(a[F.year]||9999)-(b[F.year]||9999));
  if(f.sort==='new')return list.sort((a,b)=>(b[F.year]||0)-(a[F.year]||0));
  // a sales question: most recent sale first
  if(f.soldFrom){const last=r=>{const L=realSales(r[F.id]);const ls=sales[r[F.id]];let d='';for(const x of L)if(x.date>d&&x.date>=f.soldFrom&&(!f.soldTo||x.date<=f.soldTo))d=x.date;if(!d&&ls&&ls.date)d=ls.date;return d};return list.sort((a,b)=>last(b)<last(a)?-1:last(b)>last(a)?1:0)}
  // default: listed first, then City-owned, then documented size, then size
  const score=r=>(has(r,BIT.listed)?4e9:0)+(has(r,BIT.city)?2e9:0)+(r[F.sqft]?1e9:0)+s(r);
  return list.sort((a,b)=>score(b)-score(a))
 }
 function programsFor(t){
  const words={brownfield:['bif','bag'],contamina:['bif','bag'],historic:['hprp'],rehab:['hprp','aspire'],housing:['ahsi','fip','aspire'],affordable:['ahsi'],home:['fip'],energy:['cpace'],solar:['cpace'],resilien:['cpace'],buy:['msasg'],purchas:['msasg'],acqui:['msasg'],'small business':['msasg','uez'],business:['msasg','uez','cpace'],develop:['aspire','hprp'],gap:['aspire'],uez:['uez'],'enterprise zone':['uez'],manufactur:['cpace','msasg','uez']};
  const pick=new Set();for(const [w,ids] of Object.entries(words))if(t.toLowerCase().includes(w))ids.forEach(i=>pick.add(i));
  const list=pick.size?programs.filter(p=>pick.has(p.id)):programs;
  return list
 }
 const SRC={tax:'Public tax records, 2026 tax year',sr1a:'Public sale records (documented building size)',city:'Atlas City-ownership records',uez:'State Urban Enterprise Zone map',hist:'Historic designations',flood:'Flood maps',est:'Atlas building-size estimates (shown as ranges)',atlas:'Trenton Forward Atlas, records as of Dec 22, 2026'};

 // ---------- everyday wording: typos in street names, addresses without "St", and questions Atlas answers with a fixed reply ----------
 function lev(a,b){if(Math.abs(a.length-b.length)>2)return 9;const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
 // the closest real street word for a word Atlas does not know ("brod" -> "broad"); null if none is close or the word is already real
 function fixWord(w){ix();if(!w||SW.has(w)||w.length<4||/^\d/.test(w))return null;const lim=w.length<=5?1:2;let best=null,bd=9,bn=0;
  for(const [k,n] of SW){if(k.length<3)continue;const d=lev(w,k);if(d<bd||(d===bd&&n>bn)){best=k;bd=d;bn=n}}return bd<=lim?best:null}
 function fixStreet(st){const ws=st.split(' ');let changed=false;const out=ws.map(w=>{const x=fixWord(w);if(x){changed=true;return x}return w});return changed?out.join(' '):null}
 const streetKnown=st=>(ix(),addrIndex).some(a=>(' '+a.street+' ').includes(' '+st+' '));
 const STOP=new Set(['trenton','nj','new','jersey','please','in','the','a','building','property','lot','now','today']);
 // "155 north broad", "128 w state" — a number and a street with no St / Ave
 function looseAddress(t){
  const m=norm(t).match(/(?:^|\b(?:at|is|about|of|for|owns|on)\s)(\d+[a-z]?(?:-\d+)?)\s+([a-z][a-z ]*)/);if(!m)return null;
  let ws=m[2].split(' ').filter(Boolean);const cut=ws.findIndex(w=>STOP.has(w)||/^(sq|square|sf|feet|ft|stories|story|years?|acres?|units?|k)$/.test(w));if(cut===0)return null;if(cut>0)ws=ws.slice(0,cut);
  for(let k=Math.min(ws.length,4);k>=1;k--){const part=ws.slice(0,k);if(part.every(w=>/^[nsew]$/.test(w)))continue;
   let hits=findAddress(m[1]+' '+part.join(' '));if(hits.length)return {hits,typed:m[1]+' '+part.join(' ')};
   const fx=fixStreet(part.join(' '));if(fx){hits=findAddress(m[1]+' '+fx);if(hits.length)return {hits,typed:m[1]+' '+part.join(' '),fixed:m[1]+' '+fx}}}
  return null
 }
 const SUGG=['Vacant City-owned lots on Broad Street','Office buildings over 10,000 sq ft','What’s for sale?'];
 const BUSINESS=/\b(restaurants?|caf[eé]s?|coffee(?: shops?)?|bars?|pubs?|salons?|barbers?|barbershops?|grocer(?:y|ies)|supermarkets?|pharmac(?:y|ies)|daycares?|gyms?|hotels?|banks?|bakery|bakeries|businesses|companies|employers?)\b/;
 const FOR_SPACE=/\b(space|spaces|room|site|sites|for (?:a|an|my)|to (?:open|start|run)|open(?:ing)? (?:a|an|my)|start(?:ing)? (?:a|an|my)|storefronts?|buildings?|propert(?:y|ies)|lease|rent|sale|vacant|zoned|permit\w*|license\w*)\b/;
 function ownerLead(r){const a='<b>'+esc(r[F.addr])+'</b>';
  if(has(r,BIT.city))return 'The City of Trenton owns '+a+', according to Atlas City-ownership records.';
  if(exempt(r))return a+' is classed as <b>'+esc(typeOf(r).toLowerCase())+'</b> in the tax list. Atlas does not show owner names.';
  return a+' is privately owned. Atlas does not show owner names. Deeds are public records at the Mercer County Clerk’s office.'}
 function everyday(t){
  const l=t.toLowerCase().replace(/[’']/g,"'").replace(/[?!.]+$/,'').trim();
  if(/^(hi|hello|hey|hiya|yo|good (morning|afternoon|evening)|greetings)( there| atlas)?$/.test(l))
   return {kind:'reply',lead:'Hi. Ask me about any Trenton property, street or goal, in your own words. A few to try:',chips:SUGG};
  if(/^(thanks|thank you|thx|ty|great|perfect|ok|okay|cool)( (so much|atlas))?$/.test(l))return {kind:'reply',lead:'You’re welcome. Ask another question whenever you’re ready.',chips:[]};
  if(/\b(something interesting|surprise me|where (do|should|can) i (start|begin)|what can (you|atlas|i) (do|ask)|how does (this|atlas) work|get(ting)? started)\b|^help( me)?$/.test(l))
   return {kind:'reply',lead:'A good place to start is the tour of 25 sites that matter for Trenton’s future, from downtown to the neighborhoods. Or ask one of these:',chips:SUGG,tour:true};
  if(/\b(tax rate|mill rate|rate of tax|tax levy)\b/.test(l)&&!/\d/.test(l))
   return {kind:'reply',lead:'Trenton’s '+(RY||'')+' general tax rate is <b>'+RATE.toFixed(3)+' per $100</b> of assessed value. A property assessed at $100,000 owes about <b>'+money(100000*RATE/100)+'</b> a year, before any exemptions or abatements.',chips:['What’s at 155 N Broad St?'],sources:[RSRC||'NJ Division of Taxation, Abstract of Ratables (Mercer County)']};
  if(/\b(who owns|who is the owner|who's the owner|owner of|owners of|owned by who|who bought)\b/.test(l)){
   const f=understand(t);let hits=f.address?findAddress(f.address):[];if(!hits.length){const la=looseAddress(t.replace(/\b(who owns|who is the owner of|who's the owner of|owners? of)\b/i,' at '));if(la)hits=la.hits}
   if(hits.length===1)return {kind:'reply',row:hits[0],lead:ownerLead(hits[0]),chips:[],sources:[SRC.atlas,SRC.tax]};
   return {kind:'reply',lead:'Atlas does not show owner names. It can tell you whether a property is owned by the City, another public body or a private owner. Ask with an address, for example “Who owns 155 N Broad St?”',chips:['City-owned properties on Broad Street']}}
  if(BUSINESS.test(l)&&!FOR_SPACE.test(l)&&!/\b(grants?|loans?|programs?|funding|incentives?)\b/.test(l)){
   const w=l.match(BUSINESS)[0];
   return {kind:'reply',lead:'Atlas doesn’t track which businesses operate in Trenton yet, so it can’t list '+esc(w)+'. Public records describe the property, not the business inside it. If you’re looking for space for one, try these:',chips:['Retail space for lease','Storefronts for sale in the Urban Enterprise Zone','Open a business']}}
  return null
 }

 // ---------- streets: one clean list from the tax list's spellings ("Mrtn King Jr Blv", "Rose St-middle A") ----------
 const SUF={st:'st',street:'st',ave:'ave',av:'ave',avenue:'ave',blvd:'blvd',blv:'blvd',bl:'blvd',boulevard:'blvd',rd:'rd',road:'rd',pl:'pl',place:'pl',dr:'dr',drive:'dr',ln:'ln',lane:'ln',ct:'ct',court:'ct',ter:'ter',terr:'ter',terrace:'ter',way:'way',aly:'aly',al:'aly',alley:'aly',pkwy:'pkwy',parkway:'pkwy',sq:'sq',square:'sq',cir:'cir',circle:'cir',row:'row',hwy:'hwy',highway:'hwy'};
 const SUFNAME={st:'St',ave:'Ave',blvd:'Blvd',rd:'Rd',pl:'Pl',dr:'Dr',ln:'Ln',ct:'Ct',ter:'Ter',way:'Way',aly:'Alley',pkwy:'Pkwy',sq:'Sq',cir:'Cir',row:'Row',hwy:'Hwy'};
 const SOFT=new Set(['luther','jr','junior','dr']);
 function streetKey(addr){
  let a=(addr||'').toLowerCase().replace(/[.,#']/g,' ').trim();
  const m=a.match(/^[\d\-\/a-z]*\d[\da-z\-\/]*\s+(.+)$/);if(m)a=m[1];else if(/\d/.test(a.split(/\s+/)[0]))return '';
  a=a.replace(/-.*$/,'').replace(/\s+(rear|r|front|unit.*|bldg.*|lot.*)$/,'').trim();
  let w=a.split(/\s+/).filter(Boolean),dir='';if(w.length>2&&/^(n|s|e|w|north|south|east|west)$/.test(w[0])){dir=w[0][0];w=w.slice(1)}
  w=w.map(x=>x==='martin'||x==='mlk'?'mrtn':x==='king'?'king':x);
  while(w.length>2&&/^([a-z]|ext|extension)$/.test(w[w.length-1]))w.pop();
  const last=w[w.length-1];if(w.length>1&&SUF[last])w[w.length-1]=SUF[last];
  if(w.length<2&&SUF[w[0]])return '';
  return (dir?dir+' ':'')+w.join(' ')
 }
 let STREETS=[],SK=new Map(),IDXR=null,RIDX=new Map();
 // address and street indexes: built the first time something needs them, or in spare time after Atlas opens
 // Built in slices: per-row work (the slow part) runs a slice at a time in spare time; anything that needs it sooner finishes the rest at once.
 let IXP=0,IXROWS=null,IXM=null;
 function ixStep(budget){if(IXROWS!==rows){IXROWS=rows;IXP=0;IXM=new Map();RIDX=new Map();addrIndex=new Array(rows.length);SK=new Map();SW=new Map()}
  const end=Math.min(rows.length,IXP+budget);
  for(;IXP<end;IXP++){const r=rows[IXP];RIDX.set(r,IXP);const n=norm(r[F.addr]),m=n.match(/^(\d+)(?:[a-z])?(?:-(\d+))?\s+(.*)$/);
   const a=m?{lo:+m[1],hi:+(m[2]||m[1]),street:m[3]}:{lo:NaN,hi:NaN,street:n};addrIndex[IXP]=a;
   a.street.split(' ').forEach(w=>{if(w.length>1&&!/^\d/.test(w))SW.set(w,(SW.get(w)||0)+1)});
   const k=streetKey(r[F.addr]);if(k){SK.set(r[F.id],k);IXM.set(k,(IXM.get(k)||0)+1)}}
  if(IXP>=rows.length){finishStreets(IXM);IDXR=rows;return true}return false}
 function ix(){if(IDXR===rows)return;ixStep(Infinity)}
 function warmIx(){if(IDXR===rows)return Promise.resolve();return new Promise(res=>{const go=()=>{if(IDXR===rows||ixStep(1500))return res();setTimeout(go,0)};go()})}

 const DIRN={n:'North',s:'South',e:'East',w:'West'},dirOf=k=>/^[nsew] /.test(k)?k[0]:'',baseOf=k=>k.replace(/^[nsew] /,'');
 // a street key with * covers every side of a street ("*state st" = East and West State St)
 const streetMatch=(id,key)=>{ix();const k=SK.get(id);if(!k)return false;return key[0]==='*'?baseOf(k)===key.slice(1):k===key};
 function finishStreets(m){
  const nice=k=>{const d=dirOf(k),b=baseOf(k);return (d?DIRN[d]+' ':'')+b.split(' ').map((x,i,a)=>i===a.length-1&&SUFNAME[x]?SUFNAME[x]:x==='mrtn'?'Martin Luther':x==='jr'?'Jr':x.charAt(0).toUpperCase()+x.slice(1)).join(' ')};
  const sides=[...m].map(([key,n])=>({key,n,name:nice(key),dir:dirOf(key),base:baseOf(key)}));
  const byBase=new Map();sides.forEach(x=>{(byBase.get(x.base)||byBase.set(x.base,[]).get(x.base)).push(x)});
  const combined=[...byBase].filter(([b,L])=>L.length>1&&L.some(x=>x.dir)).map(([b,L])=>{const ds=L.filter(x=>x.dir).map(x=>DIRN[x.dir]).sort();
   return {key:'*'+b,base:b,n:L.reduce((t,x)=>t+x.n,0),combined:true,parts:L.sort((a,c)=>c.n-a.n).map(x=>x.key),name:nice(b),plain:nice(b),sides:ds.join(' and ')+(L.some(x=>!x.dir)?' and unmarked':'')}});
  STREETS=[...sides,...combined].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name))}
 // streets matching typed words, best first ("broad" -> Broad St; "hamilton ave" -> Hamilton Ave; "mlk" -> Martin Luther King Jr Blvd)
 function findStreets(text){
  let w=(text||'').toLowerCase().replace(/[.,#']/g,' ').split(/\s+/).filter(Boolean).map(x=>x==='martin'||x==='mlk'?'mrtn':x),dir='';
  if(w.length>1&&/^(n|s|e|w|north|south|east|west)$/.test(w[0])){dir=w[0][0];w=w.slice(1)}
  let suf=null;if(w.length>1&&SUF[w[w.length-1]]){suf=SUF[w[w.length-1]];w=w.slice(0,-1)}
  w=w.filter(x=>!SOFT.has(x)&&!(w.length>1&&SUF[x]&&x!=='parkway'&&x!=='way'&&x!=='row'));if(!w.length)return [];
  const core=k=>{const t=baseOf(k.replace(/^\*/,'')).split(' ');return SUFNAME[t[t.length-1]]&&t.length>1?{w:t.slice(0,-1).filter(x=>!SOFT.has(x)),s:t[t.length-1]}:{w:t.filter(x=>!SOFT.has(x)),s:null}};
  const hit=ws=>(ix(),STREETS).filter(x=>{const c=core(x.key);return ws.every(y=>c.w.includes(y))&&(!suf||c.s===suf)&&(dir?x.dir===dir:true)});
  let out=hit(w);
  if(!out.length){const fx=w.map(x=>fixWord(x)||x);if(fx.join(' ')!==w.join(' '))out=hit(fx).map(x=>({...x,fixed:true}))}
  // a whole-name match beats a partial one ("state" -> State St before State House Plz)
  return out.sort((a,b)=>{const ea=core(a.key).w.length===w.length?1:0,eb=core(b.key).w.length===w.length?1:0;return eb-ea||(b.combined?1:0)-(a.combined?1:0)||b.n-a.n})
 }

 // ---------- refine: one plain filter object ("spec") that typed questions and the Refine panels both edit ----------
 const USE={
  residential:{label:'Homes and apartments',noun:'homes and apartments',test:r=>/^Residential$|Apartment|Multifamily/.test(typeOf(r))},
  commercial:{label:'Commercial, office and retail',noun:'commercial properties',test:r=>/Commercial|Office|Retail|Shopping|Automotive|Mixed/.test(typeOf(r))},
  industrial:{label:'Industrial and rail',noun:'industrial properties',test:r=>/Industrial|Railroad/.test(typeOf(r))},
  vacant:{label:'Vacant land',noun:'vacant lots',test:r=>isVacant(r)},
  public:{label:'Public property',noun:'public properties',test:r=>/^Public property$|Public school/.test(typeOf(r))},
  institutional:{label:'Churches, schools and nonprofits',noun:'church, school and nonprofit properties',test:r=>/Church|charitable|Other school|Other exempt|Cemeter|Institutional/.test(typeOf(r))}};
 const OWN={
  city:{label:'City of Trenton',test:r=>has(r,BIT.city)},
  public:{label:'Other public owners',test:r=>!has(r,BIT.city)&&/^Public property$|Public school/.test(typeOf(r))},
  exempt:{label:'Churches and nonprofits',test:r=>/Church|charitable|Other school|Other exempt|Cemeter/.test(typeOf(r))},
  private:{label:'Private owners',test:r=>!has(r,BIT.city)&&!exempt(r)}};
 const LABEL2USE={'vacant lots':'vacant','office and commercial properties':'commercial','retail and commercial properties':'commercial','commercial properties':'commercial','industrial properties':'industrial','apartment and multifamily buildings':'residential','residential properties':'residential','church and charitable properties':'institutional','school properties':'institutional','public properties':'public'};
 const SORTS={size:'size, largest first',small:'size, smallest first',low:'assessed value, lowest first',high:'assessed value, highest first',old:'year built, oldest first',new:'year built, newest first'};
 const PLAIN=['city','uez','hist','soldFrom','soldTo','oz','zone','redev','kcs','permitFrom','lease','register','localHist','indiv','flood','noFlood','listed','notListed','min','max','avMin','avMax','yearMin','yearMax','yearFrom','yearTo','zip','near','street','streetKey','streetName','sort','own','uses'];
 function specOf(f){const s={};PLAIN.forEach(k=>{if(f[k]!==undefined&&f[k]!==null&&f[k]!==false&&!(Array.isArray(f[k])&&!f[k].length))s[k]=Array.isArray(f[k])?[...f[k]]:f[k]});
  if(f.vacant)s.uses=[...new Set([...(s.uses||[]),'vacant'])];else if(f.typeLabel&&LABEL2USE[f.typeLabel])s.uses=[...new Set([...(s.uses||[]),LABEL2USE[f.typeLabel]])];
  if(s.city){s.own='city';delete s.city}
  if(s.yearMin){s.yearFrom=s.yearMin+1;delete s.yearMin}if(s.yearMax){s.yearTo=s.yearMax-1;delete s.yearMax}
  if(s.street&&!s.streetName)s.streetName=titleStreet(s.street);return s}
 const num=n=>Math.round(n).toLocaleString('en-US');
 const range=(a,b,u,pre)=>a&&b?(pre||'')+num(a)+'–'+num(b)+u:a?'over '+(pre||'')+num(a)+u:'under '+(pre||'')+num(b)+u;
 // each active filter as a short pill: [key, text]
 function pillsOf(s){const P=[];
  if(s.streetKey||s.street)P.push(['street','on '+(s.streetName||titleStreet(s.street||''))]);
  if(s.near)P.push(['near','near the '+s.near.name]);
  if(s.uses&&s.uses.length)P.push(['uses',s.uses.map(u=>USE[u]?USE[u].label:u).join(' or ')]);
  if(s.min||s.max)P.push(['size',range(s.min,s.max,' sq ft')]);
  if(s.avMin||s.avMax)P.push(['value','assessed '+range(s.avMin,s.avMax,'','$')]);
  if(s.yearFrom||s.yearTo)P.push(['year',s.yearFrom&&s.yearTo?'built '+s.yearFrom+'–'+s.yearTo:s.yearFrom?'built '+s.yearFrom+' or later':'built '+s.yearTo+' or earlier']);
  if(s.own)P.push(['own',{city:'owned by the City',public:'owned by other public bodies',exempt:'owned by churches and nonprofits',private:'privately owned'}[s.own]||s.own]);
  if(s.listed)P.push(['listed','for sale']);if(s.notListed)P.push(['notListed','not for sale']);if(s.lease)P.push(['lease','for lease']);
  if(s.soldFrom)P.push(['sold',s.soldTo?'sold '+s.soldFrom.slice(0,4)+(s.soldTo.slice(0,4)!==s.soldFrom.slice(0,4)?'–'+s.soldTo.slice(0,4):''):'sold since '+s.soldFrom.slice(0,7).replace(/-01$/,'')]);
  if(s.permitFrom)P.push(['permits','permits since '+s.permitFrom.slice(0,4)]);
  if(s.hist)P.push(['hist','historic']);if(s.register)P.push(['register','on the National or NJ Register']);if(s.localHist)P.push(['localHist','local historic district']);if(s.indiv)P.push(['indiv','individually listed historic']);
  if(s.kcs)P.push(['kcs','known contaminated site']);if(s.flood)P.push(['flood','in a flood zone']);if(s.noFlood)P.push(['noFlood','outside flood zones']);
  if(s.uez)P.push(['uez','Urban Enterprise Zone']);if(s.oz)P.push(['oz',s.oz==='2027'?'Opportunity Zone (2027 list)':s.oz==='2018'?'Opportunity Zone (2018 list)':'Opportunity Zone']);if(s.redev)P.push(['redev','redevelopment area']);
  if(s.zone)P.push(['zone','zoned '+s.zone]);if(s.zip)P.push(['zip','ZIP '+s.zip]);
  if(s.sort)P.push(['sort','sorted by '+SORTS[s.sort]]);
  return P}
 const PILLKEYS={street:['street','streetKey','streetName'],near:['near'],uses:['uses'],size:['min','max'],value:['avMin','avMax'],year:['yearFrom','yearTo'],own:['own'],sold:['soldFrom','soldTo'],permits:['permitFrom']};
 function dropPill(s,key){const t={...s};(PILLKEYS[key]||[key]).forEach(k=>delete t[k]);return t}
 function filterSpec(s){const f={...s,quals:[]};if(s.sort==='small')f.sort='size';return f}
 const CNT=new Map();let CNTOF=null,CNTLY=null,CNTDV=-1;function countSpec(s){if(CNTOF!==rows||CNTLY!==LY||CNTDV!==DV){CNT.clear();CNTOF=rows;CNTLY=LY;CNTDV=DV}const k=JSON.stringify(s);if(CNT.has(k))return CNT.get(k);const f=filterSpec(s);let n=0;for(const r of rows)if(matches(r,f))n++;CNT.set(k,n);return n}
 function runSpec(s){const f=filterSpec(s);let list=order(rows.filter(r=>matches(r,f)),f);if(s.sort==='small')list=list.filter(r=>size(r)).reverse();
  const n=list.length,one=s.uses&&s.uses.length===1&&USE[s.uses[0]];
  const PH={uez:'in the Urban Enterprise Zone',oz:'in an Opportunity Zone',redev:'in a redevelopment area',hist:'that are historic',kcs:'with a known contaminated site',listed:'listed for sale',lease:'for lease',notListed:'not for sale',flood:'in a flood zone',noFlood:'outside flood zones'};
  const pills=pillsOf(s).filter(([k])=>k!=='uses'&&k!=='sort').map(([k,t])=>PH[k]||(k==='zip'?'in '+t:t));
  const noun=one?one.noun:(n===1?'property':'properties');
  let lead=n?'<b>'+n.toLocaleString('en-US')+' '+noun+'</b>'+(pills.length?' '+esc(pills.join(', ')):'')+(s.streetKey||s.street||pills.some(x=>/^in /.test(x))?'.':' in Trenton.'):'No '+noun+(pills.length?' '+esc(pills.join(', ')):'')+' in Atlas records. Try loosening one of the filters below.';
  if(s.uses&&s.uses.length>1)lead+=' Uses: '+esc(s.uses.map(u=>USE[u].label.toLowerCase()).join(', '))+'.';
  if(s.sort&&n)lead+=' Sorted by '+SORTS[s.sort]+'.';
  const doc=list.filter(r=>r[F.sqft]).length,est=list.filter(r=>!r[F.sqft]&&r[F.lo]).length;
  const quality=n?((s.min||s.max||s.sort==='size'||s.sort==='small')?'Size: '+doc+' documented, '+est+' from Atlas estimates. Properties with no size on record are left out.':'Building size: '+doc.toLocaleString('en-US')+' documented, '+est.toLocaleString('en-US')+' estimated, '+(n-doc-est).toLocaleString('en-US')+' not on record.'):'';
  const sources=[SRC.atlas,SRC.tax];if(s.own==='city')sources.push(SRC.city);if(s.uez)sources.push(SRC.uez);if(s.hist||s.register||s.localHist||s.indiv)sources.push(SRC.hist);if(s.flood||s.noFlood)sources.push(SRC.flood);if(s.min||s.max||s.sort==='size')sources.push(SRC.sr1a,SRC.est);
  return {kind:'props',rows:list,total:n,lead,quality,sources,spec:s,title:(noun.charAt(0).toUpperCase()+noun.slice(1))+(pills.length?' '+pills.join(', '):'')}}
 const zoneList=()=>{const seen=new Map();ZONES.forEach(([a,c])=>{if(!seen.has(c)&&!/^[a-z]{1,3}$|^[a-z]-/.test(a))seen.set(c,a)});ZONES.forEach(([a,c])=>{if(!seen.has(c))seen.set(c,a)});return [...seen].map(([code,a])=>({code,name:a.replace(/\b\w/g,x=>x.toUpperCase())}))};


 // several tax records at one address: say exactly what they are, never collapse them into one property
 function sameAddress(hits){if(hits.length<2)return null;const a=hits[0][F.addr].toLowerCase();if(!hits.every(r=>r[F.addr].toLowerCase()===a))return null;
  const all=rows.filter(r=>r[F.addr].toLowerCase()===a&&!/^TFP-/.test(r[F.id])).sort((x,y)=>String(x[F.lot]).localeCompare(String(y[F.lot]),'en',{numeric:true}));
  if(all.length<2)return null;
  const built=all.filter(r=>!/^No building/i.test(r[F.bldg]||'')),empty=all.filter(r=>/^No building/i.test(r[F.bldg]||''));
  const blocks=new Set(all.map(r=>r[F.block])),bases=new Set(all.map(r=>String(r[F.lot]).split('.')[0]));
  const subdivided=blocks.size===1&&bases.size===1&&all.every(r=>String(r[F.lot]).includes('.'));
  const main=[...all].sort((x,y)=>(y[F.av]||0)-(x[F.av]||0))[0];
  const docs=built.filter(r=>r[F.sqft]),sizeAll=built.length&&docs.length===built.length?docs.reduce((t,r)=>t+r[F.sqft],0):null;
  return {main,records:all,built,empty,count:all.length,subdivided,block:[...blocks].join(', '),lots:all.map(r=>r[F.lot]),
   totalAssessed:all.reduce((t,r)=>t+(r[F.av]||0),0),documentedUnits:docs.length,documentedTotal:docs.reduce((t,r)=>t+r[F.sqft],0),buildingSize:sizeAll}}
 const span=(a,b)=>a===b?money(a):money(a)+'–'+money(b);
 function groupLead(g){const B=g.built,vals=B.map(r=>r[F.av]||0).filter(Boolean),yrs=[...new Set(B.map(r=>r[F.year]).filter(Boolean))],kinds=[...new Set(B.map(r=>(r[F.bldg]||'').toLowerCase()))];
  let t='<b>'+esc(g.records[0][F.addr])+' is '+g.count+' separate tax records</b>, not one property: Block '+esc(g.block)+', lots '+esc(g.lots[0])+'–'+esc(g.lots[g.lots.length-1])+(g.subdivided?' (one lot subdivided)':'')+'. ';
  if(B.length)t+=B.length+(B.length===1?' has a building':' are '+(kinds.length===1?esc(kinds[0])+' ':'')+'units')+(yrs.length===1?' built in '+yrs[0]:'')+(vals.length?', assessed '+span(Math.min(...vals),Math.max(...vals))+' each ('+money(g.totalAssessed)+' together)':'')+'. ';
  if(g.empty.length)t+=g.empty.map(r=>'Lot '+esc(r[F.lot])).join(', ')+(g.empty.length===1?' has':' have')+' no building'+(g.empty.every(r=>!r[F.av])?' and no assessed value, most likely shared land':'')+'. ';
  t+=g.documentedUnits===B.length&&B.length?'Building size: '+g.documentedTotal.toLocaleString('en-US')+' sq ft across the units.':g.documentedUnits?'Building size is documented for '+g.documentedUnits+' of '+B.length+' units only, so there is no total for the building.':'No building size is on record for the units.';
  return t}

 function ask(text){
  const t=text.trim().replace(/\b(\d+)\s*(?:to|through|thru|–|—)\s*(\d+)\b/gi,'$1-$2');if(!t)return null;
  {const e=everyday(t);if(e)return e}
  // a typed street address may end with the city, state and ZIP: those describe the address, not a ZIP search
  if(/^(what'?s at |where is |show me )?\d+[a-z]?(-\d+)?\s+[a-z]/i.test(t)){const t2=t.replace(/[\s,]+(trenton)?[\s,]*(n\.?j\.?|new jersey)?[\s,]*(086\d\d)(-\d{4})?[\s,]*(usa|united states)?\.?\s*$/i,'');if(t2!==t&&t2.trim())return ask(t2)}
  if(/^(show( me)?\s+)?(all|every)( of)?( the)? (properties|parcels|lots|buildings)( in trenton)?$|^(all|every) (trenton )?propert(y|ies)$/i.test(t))return runSpec({});
  const f=understand(t);
  if(f.address&&!f.any){
   let hits=findAddress(f.address),fixed='';
   if(!hits.length){const n=norm(f.address),m=n.match(/^(\S+)\s+(.*)$/),fx=m&&fixStreet(m[2]);if(fx){hits=findAddress(m[1]+' '+fx);if(hits.length)fixed=f.address}}
   {const g=sameAddress(hits);if(g)return {kind:'building',row:g.main,group:g,lead:groupLead(g),sources:[SRC.tax]}}
   if(hits.length===1)return {kind:'property',row:hits[0],lead:'Here is <b>'+esc(hits[0][F.addr])+'</b>.'+(fixed?' (You typed “'+esc(fixed)+'”.)':''),sources:[SRC.atlas]};
   if(hits.length===1)return {kind:'property',row:hits[0],lead:'Here is <b>'+esc(hits[0][F.addr])+'</b>.',sources:[SRC.atlas]};
   if(hits.length>1)return {kind:'props',rows:hits,total:hits.length,lead:'I found <b>'+hits.length+' records</b> at or around '+esc(titleStreet(f.address))+'. Pick one:',quality:'',sources:[SRC.atlas]};
   return {kind:'none',lead:'I could not find '+esc(titleStreet(f.address))+' in Atlas records. Check the number and street, or ask about the street, for example "properties on '+esc(titleStreet(f.address.replace(/^\S+\s+/,'')))+'".'}
  }
  if(f.programs&&!/\b(propert(y|ies)|lots?|buildings?|sites?|parcels?|homes?|houses?)\b/.test(t.toLowerCase())){
   const list=programsFor(t);
   return {kind:'programs',programs:list,lead:'Here are <b>'+list.length+' funding programs</b> Atlas tracks that may fit. Eligibility is set by each program, so confirm with the source.',sources:['Program pages linked on each card']}
  }
  if(!f.any){
   // an address written without St / Ave ("155 north broad")
   {const la=looseAddress(t);if(la){const h=la.hits;const g=sameAddress(h);if(g)return {kind:'building',row:g.main,group:g,lead:groupLead(g),sources:[SRC.tax]};if(h.length===1)return {kind:'property',row:h[0],lead:'Here is <b>'+esc(h[0][F.addr])+'</b>.'+(la.fixed?' (You typed “'+esc(la.typed)+'”.)':''),sources:[SRC.atlas]};
    return {kind:'props',rows:h,total:h.length,lead:'I found <b>'+h.length+' records</b> at or around '+esc(titleStreet(la.fixed||la.typed))+'. Pick one:',quality:'',sources:[SRC.atlas]}}}
   // last try: a bare street name
   const s=norm(t).replace(/\b(the|properties|property|buildings?|on|in|trenton|nj|what|is|are|show|me|find)\b/g,'').trim();
   if(s.length>2&&!streetKnown(s)){const fx=fixStreet(s);if(fx&&streetKnown(fx)){const ff={street:fx,quals:['on '+titleStreet(fx)],any:true,labels:[],fixed:s};const list=rows.filter(r=>matches(r,ff));if(list.length)return {...answer(order(list,ff),ff),canonical:'properties on '+fx}}}
   if(s.length>2){const ff={street:s,quals:['on '+titleStreet(s)],any:true,labels:[]};const list=rows.filter(r=>matches(r,ff));if(list.length)return {...answer(order(list,ff),ff),canonical:'properties on '+s}}
   return {kind:'none',lead:'I can answer questions about Trenton properties from Atlas records: kinds of property, streets, size, City ownership, the Urban Enterprise Zone, historic districts, flood zones, listings, assessed value and year built. I could not match that question yet.'}
  }
  if(f.street&&!streetKnown(f.street)){const fs=findStreets(f.street);
   if(fs.length){f.streetKey=fs[0].key;if(fs[0].fixed)f.fixed=f.street;f.street=fs[0].name.toLowerCase();f.quals=f.quals.map(q=>q.startsWith('on ')?'on '+fs[0].name:q);return answer(order(rows.filter(r=>matches(r,f)),f),f)}
   const fx=fixStreet(f.street);
   if(fx&&streetKnown(fx)){f.fixed=f.street;f.quals=f.quals.map(q=>q.startsWith('on ')?'on '+titleStreet(fx):q);f.street=fx}
   else return {kind:'none',lead:'I couldn’t find a street called “'+esc(titleStreet(f.street))+'” in Trenton. Check the spelling, or ask about a nearby street.'}}
  return answer(order(rows.filter(r=>matches(r,f)),f),f)
 }
 function answer(list,f){
  const n=list.length,label=f.typeLabel||(n===1?'property':'properties');
  const quals=f.quals.join(', ');
  let lead=n?('<b>'+n.toLocaleString('en-US')+' '+label+'</b>'+(quals?' '+esc(quals):'')+' in Trenton.'):('No '+label+(quals?' '+esc(quals):'')+' in Atlas records.');
  if(f.fixed)lead='Showing <b>'+esc(titleStreet(f.street))+'</b> (you typed “'+esc(f.fixed)+'”). '+lead;
  if(f.sort&&n)lead+=' Sorted by '+({size:'size, largest first',low:'assessed value, lowest first',high:'assessed value, highest first',old:'year built, oldest first',new:'year built, newest first'})[f.sort]+'.';
  const doc=list.filter(r=>r[F.sqft]).length,est=list.filter(r=>!r[F.sqft]&&r[F.lo]).length;
  let quality='';
  if(n)quality=(f.min||f.max)
   ?('Size: '+doc+' documented, '+est+' from Atlas estimates. Properties with no size on record are left out.')
   :('Building size: '+doc.toLocaleString('en-US')+' documented, '+est.toLocaleString('en-US')+' estimated, '+(n-doc-est).toLocaleString('en-US')+' not on record.');
  const sources=[SRC.atlas,SRC.tax];
  if(f.city)sources.push(SRC.city);if(f.uez)sources.push(SRC.uez);if(f.hist||f.register||f.localHist||f.indiv)sources.push(SRC.hist);if(f.flood||f.noFlood)sources.push(SRC.flood);if(f.min||f.max||f.sort==='size')sources.push(SRC.sr1a,SRC.est);
  return {kind:'props',spec:specOf(f),rows:list,total:n,lead,quality,sources,title:(label.charAt(0).toUpperCase()+label.slice(1))+(quals?' '+quals:'')}
 }
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 let IDX=null,IDXOF=null;function byId(id){if(IDXOF!==rows){IDX=new Map();for(const r of rows)IDX.set(r[F.id],r);IDXOF=rows}return IDX.get(id)}
 const needsLayers=t=>{if(LY||layersTried)return false;const f=understand(t);return !!(f.oz||f.zone||f.redev||f.kcs||f.permitFrom)};

 // Approved corrections: year built, building size, stories and lot size. The original value is always kept; a pending one only notes the proposal.
 const lotNote={};
 function applyCorrections(list,local){const by=new Map(rows.map(r=>[r[F.id],r]));let n=0;
  for(const x of list||[]){const r=by.get(x.id);if(!r||x.to==null||x.to==='')continue;const who=x.approvedBy||'Trenton Forward';
   if(x.field==='year'){if(x.approved){r[F.year]=+x.to;yearNote[x.id]={raw:x.from,state:'corrected',to:+x.to,by:who,local:!!local};n++}else if(yearNote[x.id])yearNote[x.id].proposed=x.to}
   else if(!x.approved)continue;
   else if(x.field==='sqft'){r[F.sqft]=+x.to;r[F.src]=3;r[F.lo]=null;r[F.hi]=null;sizeNote[x.id]={state:'corrected',from:x.from,by:who,source:x.source||'',local:!!local};n++}
   else if(x.field==='stories'){r[F.stories]=+x.to;n++}
   else if(x.field==='acres'){lotAc[x.id]=+x.to;lotNote[x.id]={by:who,source:x.source||'',from:x.from,local:!!local};n++}
   if(x.approved){const rv=reviewed[x.id]||(reviewed[x.id]={fields:[],at:null});const lbl={year:'year built',sqft:'building size',stories:'stories',acres:'lot size'}[x.field]||x.field;if(!rv.fields.includes(lbl))rv.fields.push(lbl);rv.at=x.approvedOn||rv.at}}
  return n}
 return {applyCorrections:(l,loc)=>applyCorrections(l,loc),lotNote:id=>lotNote[id]||null,sameAddress,findAddress,looseAddress,fixStreet,specOf,runSpec,countSpec,pillsOf,dropPill,USE,OWN,SORTS,zoneList,landmarks:()=>Object.entries(LAND).map(([n,v])=>({name:n,lat:v[0],lng:v[1],r:v[2]})),zips:()=>[...new Set(rows.map(r=>r[F.zip]).filter(z=>/^086/.test(z)))].sort(),streetMatch,streetInfo:k=>STREETS.find(x=>x.key===k)||null,streets:()=>(ix(),STREETS),warm:()=>warmIx(),dv:()=>DV,streetCount:()=>IDXR===rows?STREETS.length:null,streetKey:id=>SK.get(id)||'',findStreets,layersReady:()=>layersReady,layersFailed:()=>layersTried&&!LY,needsLayers,soldSince:(r,d)=>soldBetween(r,d),layer:L,layers:()=>LY,history:id=>hist[id]||[],comps,salesAsOf:()=>salesAsOf,linkedListing,sale:id=>sales[id],sizeNote:id=>sizeNote[id],taxAsOf:()=>taxAsOf,setListings,listingsFor,isLease,setRate,rate,setHistoric,histInfo,isRegister,isLocal,isIndiv,yearNote:id=>yearNote[id],lotAcres:id=>lotAc[id]||null,floodZone:id=>floodZone[id]||null,floodAsOf:()=>floodAsOf,cityFrom:id=>cityFrom[id]||null,cityList:()=>cityList,reviewed:id=>reviewed[id]||null,
  reviewedReady:()=>reviewedReady,reviewedAsOf:()=>reviewedAsOf,load,ask,byId,isVacant,understand,F,BIT,typeOf,has,size,tax,money,esc,exempt,rows:()=>rows,SRC,dist}
})();
