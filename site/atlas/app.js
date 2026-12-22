'use strict';
{
const $=id=>document.getElementById(id),F=Ask.F,BIT=Ask.BIT,esc=Ask.esc,money=Ask.money;
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let saved=store.get('atlas.saved',[]),recent=store.get('atlas.recent',[]),current=null,lastAnswer=null,ready=false,view='ask';
const SUGGEST=['Vacant City-owned lots on Broad Street','Office buildings over 10,000 sq ft','What’s at 226 W State St?','Commercial property near the train station','What’s for sale?','Grants for small manufacturers'];

function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2600)}

// ---------- views ----------
function show(v){
 view=v;for(const id of ['ask','map','walk'])$(id).hidden=id!==v;
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.view===v)));
 document.body.classList.remove('side-open');
 if(v==='map')initMap();
 if(v==='walk')initWalk();
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>show(b.dataset.view));
$('menu').onclick=()=>document.body.classList.add('side-open');$('scrim').onclick=()=>document.body.classList.remove('side-open');
$('newq').onclick=()=>{$('col').innerHTML='';$('col').append(hello);show('ask');$('q').focus()};
$('signin').onclick=()=>toast('Member sign-in connects when this moves into Atlas.');

// ---------- ask ----------
const hello=$('hello');
$('chips').innerHTML=SUGGEST.map(s=>'<button class="chip" type="button">'+esc(s)+'</button>').join('');
$('chips').onclick=e=>{const b=e.target.closest('.chip');if(b)run(b.textContent)};
const q=$('q');
q.oninput=()=>{q.style.height='auto';q.style.height=Math.min(q.scrollHeight,140)+'px';$('send').disabled=!q.value.trim()};
q.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('box').requestSubmit()}};
$('box').onsubmit=e=>{e.preventDefault();const t=q.value.trim();if(!t)return;q.value='';q.oninput();run(t)};

function run(text){
 show('ask');
 if(!ready){toast('Atlas data is still loading…');return}
 hello.remove();
 const a=Ask.ask(text);if(!a)return;lastAnswer=a;
 recent=[text,...recent.filter(x=>x!==text)].slice(0,8);store.set('atlas.recent',recent);renderLists();
 const col=$('col'),qa=document.createElement('div');
 qa.innerHTML='<div class="q"><span>'+esc(text)+'</span></div><div class="a">'+answerHTML(a)+'</div>';
 col.append(qa);
 qa.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>openProfile(Ask.byId(b.dataset.id)));
 qa.querySelector('[data-map]')?.addEventListener('click',()=>{plot(a);show('map')});
 qa.querySelector('[data-walk]')?.addEventListener('click',()=>{plot(a);goWalk(a.rows[0])});
 qa.querySelectorAll('[data-ask]').forEach(b=>b.onclick=()=>run(b.dataset.ask));
 qa.scrollIntoView({behavior:'smooth',block:'start'});
 if(a.kind==='property')openProfile(a.row);
 if(a.kind==='props'&&a.rows.length)plot(a);
}
function card(r){
 const s=Ask.size(r),tags=[Ask.has(r,BIT.listed)?'<span class="tag t-list">For sale</span>':'',Ask.has(r,BIT.city)?'<span class="tag t-city">City-owned</span>':'',Ask.has(r,BIT.uez)?'<span class="tag t-uez">UEZ</span>':'',Ask.has(r,BIT.hist)?'<span class="tag t-hist">Historic</span>':'',Ask.has(r,BIT.flood)?'<span class="tag t-flood">Flood zone</span>':''].join('');
 const right=r[F.ask]?'<strong>'+money(r[F.ask])+'</strong>asking':s?('<strong>'+(s.kind==='estimate'?'~':'')+s.v.toLocaleString('en-US')+' sq ft</strong>'+(s.kind==='estimate'?'estimated':'documented')):r[F.av]?'<strong>'+money(r[F.av])+'</strong>assessed':'';
 return '<button class="res" data-id="'+esc(r[F.id])+'"><b>'+esc(r[F.addr]||'Address not on record')+'</b><span class="num">'+right+'</span><small>'+tags+esc(Ask.typeOf(r))+(r[F.bldg]?' · '+esc(r[F.bldg]):'')+'</small></button>'
}
function answerHTML(a){
 if(a.kind==='none')return '<p class="lead">'+a.lead+'</p><div class="more">'+SUGGEST.slice(0,3).map(s=>'<button data-ask="'+esc(s)+'">'+esc(s)+'</button>').join('')+'</div>';
 if(a.kind==='property')return '<p class="lead">'+a.lead+' Its full profile is open.</p><div class="results">'+card(a.row)+'</div><div class="more"><button data-walk class="primary">See it in 3D</button></div>';
 if(a.kind==='programs')return '<p class="lead">'+a.lead+'</p><div class="results">'+a.programs.map(p=>'<div class="prog"><b>'+esc(p.n)+'</b><small>'+esc(p.by)+' · '+esc(p.ty)+'</small><div>'+esc(p.t)+'</div>'+(p.u?'<a href="'+esc(p.u)+'" target="_blank" rel="noopener">Program source ↗</a>':'')+'</div>').join('')+'</div><p class="src">'+esc(a.sources.join(' · '))+'</p>';
 const top=a.rows.slice(0,8).map(card).join('');
 return '<p class="lead">'+a.lead+'</p>'+(a.quality?'<p class="quality">'+esc(a.quality)+'</p>':'')+(top?'<div class="results">'+top+'</div>':'')
  +(a.total?'<div class="more"><button data-map class="primary">Show all '+a.total.toLocaleString('en-US')+' on the map</button><button data-walk>See them in 3D</button></div>':'')
  +'<p class="src">Sources: '+esc(a.sources.join(' · '))+'</p>'
}

// ---------- profile ----------
function fact(label,value,note,cls=''){return '<div class="fact '+cls+'"><span>'+label+'</span><b>'+value+'</b>'+(note?'<small>'+note+'</small>':'')+'</div>'}
function openProfile(r){
 if(!r)return;current=r;
 const s=Ask.size(r),tax=Ask.tax(r),type=Ask.typeOf(r),isSaved=saved.includes(r[F.id]);
 const owner=Ask.has(r,BIT.city)?'City of Trenton':/^Public|school/i.test(type)?'Public owner':'Private owner';
 const sizeVal=r[F.sqft]?r[F.sqft].toLocaleString('en-US')+' sq ft<span class="badge b-ver">DOCUMENTED</span>':(r[F.lo]&&r[F.hi])?r[F.lo].toLocaleString('en-US')+'–'+r[F.hi].toLocaleString('en-US')+' sq ft<span class="badge b-est">ESTIMATE</span>':'Not on record<span class="badge b-unk">UNKNOWN</span>';
 const sizeNote=r[F.sqft]?esc(Ask_srcName(r[F.src])):(r[F.lo]?'Atlas estimate from building code and lot; verify before relying on it.':'No documented building size yet.');
 const incentives=[Ask.has(r,BIT.uez)?'Urban Enterprise Zone':'',Ask.has(r,BIT.hist)?'Historic district':'',Ask.has(r,BIT.flood)?'Flood zone':''].filter(Boolean);
 const sv='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+r[F.lat]+'%2C'+r[F.lng];
 $('pcrumb').textContent=type;
 $('pbody').innerHTML='<div class="eyebrow">'+esc(type)+(Ask.has(r,BIT.listed)?' · FOR SALE':'')+'</div><h2>'+esc(r[F.addr]||'Address not on record')+'</h2>'
  +'<p class="sub">'+esc(r[F.bldg]||'Building not described in the tax list')+(r[F.year]?' · built about '+r[F.year]:'')+'</p>'
  +'<div class="actions"><button class="primary" id="pWalk">Walk here in 3D</button><button id="pSave" aria-pressed="'+isSaved+'">'+(isSaved?'Saved':'Save')+'</button><button id="pShare">Share</button><a href="'+sv+'" target="_blank" rel="noopener">Street View ↗</a></div>'
  +'<div class="facts">'
  +(r[F.ask]?fact('Asking price',money(r[F.ask]),'Reported listing in Atlas','wide'):'')
  +fact('Building size',sizeVal,sizeNote,'wide')
  +fact('Assessed value',money(r[F.av]),r[F.land]!=null?'Land '+money(r[F.land])+' · building '+money(r[F.impr]):'')
  +fact('Estimated tax',tax?money(tax)+'/yr':Ask.exempt(r)?'Exempt':'—',tax?'2025 Trenton rate 5.890 × assessment':Ask.exempt(r)?'Tax-exempt class':'')
  +fact('Ownership',owner,Ask.has(r,BIT.city)?'Atlas City-ownership records':'Owner names are not shown')
  +fact('Block and lot',esc(r[F.block]||'—')+' · '+esc(r[F.lot]||'—'),esc(r[F.id]))
  +fact('Location incentives',incentives.length?esc(incentives.join(', ')):'None found',incentives.length?'Confirm eligibility with each program':'Checked: UEZ, historic districts, flood zones','wide')
  +'</div>'
  +'<div class="psec"><h3>What to check next</h3><ul>'+nextSteps(r).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>'
  +'<div class="psec"><h3>Sources</h3><ul>'+sources(r).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>'
  +'<div class="member"><b>Members see more.</b> Save to a project, request an introduction, add documents and notes, and see verified contacts. These connect when this moves into Atlas.</div>';
 $('pWalk').onclick=()=>goWalk(r);
 $('pSave').onclick=()=>{const id=r[F.id];saved=saved.includes(id)?saved.filter(x=>x!==id):[id,...saved].slice(0,50);store.set('atlas.saved',saved);renderLists();openProfile(r);toast(saved.includes(id)?'Saved':'Removed from saved')};
 $('pShare').onclick=()=>share(r);
 $('profile').classList.add('open');$('profile').setAttribute('aria-hidden','false');
 selectOnMap(r);
 try{history.replaceState(null,'','#p/'+encodeURIComponent(r[F.id]))}catch(e){}
}
const Ask_srcName=i=>['Atlas record','NJ SR1A sale record','NJ MOD-IV 2026 tax list'][i]||'Atlas record';
function nextSteps(r){
 const t=Ask.typeOf(r),out=[];
 if(Ask.has(r,BIT.city))out.push('Ask the City about disposition, current use and any redevelopment plans.');
 if(Ask.isVacant(r))out.push('Check zoning, setbacks and site conditions before sketching a project.');
 if(!r[F.sqft])out.push('Confirm usable building area; Atlas does not yet have a documented size.');
 if(Ask.has(r,BIT.uez))out.push('Ask the Trenton UEZ office which zone benefits apply.');
 if(Ask.has(r,BIT.hist))out.push('Historic district: confirm review requirements before exterior changes.');
 if(Ask.has(r,BIT.flood))out.push('Flood zone: check elevation and insurance requirements.');
 if(!out.length)out.push('Verify current use and permitted uses with the City.');
 return out.slice(0,4)
}
function sources(r){
 const s=['Trenton Forward Atlas, records as of Dec 22, 2026','NJ MOD-IV 2026 tax list: assessment, class, building code, year built'];
 if(r[F.src]===1)s.push('NJ SR1A sale record: documented building size');
 if(r[F.lo]&&!r[F.sqft])s.push('Atlas building-size estimate (range, not a measurement)');
 if(Ask.has(r,BIT.city))s.push('Atlas City-ownership records');
 s.push('NJ DCA Urban Enterprise Zone map; NJDEP historic districts; FEMA flood zones');
 if(Ask.has(r,BIT.listed))s.push('Reported listing, as published in Atlas');
 return s
}
$('pclose').onclick=closeProfile;
function closeProfile(){$('profile').classList.remove('open');$('profile').setAttribute('aria-hidden','true');current=null;try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}}
async function share(r){
 const url=location.origin+location.pathname+location.search+'#p/'+encodeURIComponent(r[F.id]),title=r[F.addr]+' · Atlas';
 try{if(navigator.share){await navigator.share({title,url});return}}catch(e){if(e?.name==='AbortError')return}
 try{await navigator.clipboard.writeText(url);toast('Link copied')}catch(e){toast(url)}
}

// ---------- side lists ----------
function renderLists(){
 const sl=saved.map(id=>Ask.byId(id)).filter(Boolean);
 $('savedList').innerHTML=sl.length?sl.map(r=>'<li><button data-sid="'+esc(r[F.id])+'">'+esc(r[F.addr])+'</button></li>').join(''):'<li class="empty">Properties you save appear here.</li>';
 $('recentList').innerHTML=recent.length?recent.map(t=>'<li><button data-rq="'+esc(t)+'">'+esc(t)+'</button></li>').join(''):'<li class="empty">Your questions appear here.</li>';
 $('savedList').querySelectorAll('[data-sid]').forEach(b=>b.onclick=()=>{openProfile(Ask.byId(b.dataset.sid));document.body.classList.remove('side-open')});
 $('recentList').querySelectorAll('[data-rq]').forEach(b=>b.onclick=()=>run(b.dataset.rq));
}

// ---------- map ----------
let map=null,resLayer=null,layerLayer=null,selLayer=null,parcelLayer=null,plotted=null;
const layerState={city:false,vacant:false};
function initMap(){
 if(map){setTimeout(()=>map.invalidateSize(),50);return}
 if(!window.L){$('mapCount').textContent='Map library could not load.';return}
 map=L.map('leaf',{zoomControl:false,preferCanvas:true}).setView([40.2206,-74.7640],14);
 L.control.zoom({position:'bottomright'}).addTo(map);
 L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{maxZoom:20,subdomains:'abcd',attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · © <a href="https://carto.com/attributions">CARTO</a> · Parcels: NJGIN'}).addTo(map);
 resLayer=L.layerGroup().addTo(map);layerLayer=L.layerGroup().addTo(map);selLayer=L.layerGroup().addTo(map);
 map.on('click',async e=>{
  const {lat,lng}=e.latlng;await Parcels.ensure(lat,lng);const p=Parcels.at(lat,lng),rs=Parcels.rows(p);
  if(rs&&rs.length){openProfile(rs[0]);return}
  let best=null,bd=35;for(const r of Ask.rows()){const d=Ask.dist(r[F.lat],r[F.lng],lat,lng);if(d<bd){bd=d;best=r}}
  if(best)openProfile(best);else toast(p===null?'No property here (street or open space).':'Nothing on record at that spot.')
 });
 map.on('moveend',drawLayers);
 if(plotted)drawPlot();setTimeout(()=>map.invalidateSize(),50);
}
function plot(a){plotted=a;if(map)drawPlot()}
function drawPlot(){
 resLayer.clearLayers();const list=(plotted?.rows||[]).slice(0,3000);
 for(const r of list)L.circleMarker([r[F.lat],r[F.lng]],{radius:6,color:'#8a6420',weight:1.5,fillColor:'#d8a652',fillOpacity:.9}).on('click',ev=>{L.DomEvent.stopPropagation(ev);openProfile(r)}).addTo(resLayer);
 $('mapCount').innerHTML=plotted?('<b>'+(plotted.total||list.length).toLocaleString('en-US')+'</b> '+esc(plotted.title||'results')+(plotted.total>3000?' (first 3,000 shown)':'')):'Tap any spot for its profile.';
 if(list.length){const b=L.latLngBounds(list.map(r=>[r[F.lat],r[F.lng]]));map.fitBounds(b.pad(.15),{maxZoom:17})}
}
function drawLayers(){
 if(!map)return;layerLayer.clearLayers();if(!layerState.city&&!layerState.vacant)return;
 const b=map.getBounds();let n=0;
 for(const r of Ask.rows()){
  if(!b.contains([r[F.lat],r[F.lng]]))continue;
  const c=layerState.city&&Ask.has(r,BIT.city),v=layerState.vacant&&Ask.isVacant(r);if(!c&&!v)continue;
  L.circleMarker([r[F.lat],r[F.lng]],{radius:5,weight:1,color:c?'#1d4f8a':'#9a3d2f',fillColor:c?'#2f6fb5':'#c4553f',fillOpacity:.75}).on('click',ev=>{L.DomEvent.stopPropagation(ev);openProfile(r)}).addTo(layerLayer);
  if(++n>=2500)break
 }
}
function toggle(name,id){layerState[name]=!layerState[name];$(id).setAttribute('aria-pressed',String(layerState[name]));drawLayers()}
$('mCity').onclick=()=>toggle('city','mCity');$('mVacant').onclick=()=>toggle('vacant','mVacant');
async function selectOnMap(r){
 if(!map)return;selLayer.clearLayers();
 L.circleMarker([r[F.lat],r[F.lng]],{radius:9,color:'#0c1630',weight:3,fillColor:'#d8a652',fillOpacity:1}).addTo(selLayer);
 await Parcels.ensure(r[F.lat],r[F.lng]);const p=Parcels.at(r[F.lat],r[F.lng]);
 if(p&&current===r)L.geoJSON({type:'MultiPolygon',coordinates:p.polys},{style:{color:'#d8a652',weight:3,fillColor:'#d8a652',fillOpacity:.25}}).addTo(selLayer);
 if(view==='map')map.panTo([r[F.lat],r[F.lng]])
}

// ---------- walk (3D, the Walkable Trenton viewer) ----------
let walkLoaded=false,pendingGoto=null;
function initWalk(){if(walkLoaded)return;walkLoaded=true;$('wt').src='../index.html?embed=1&b=10'}
function goWalk(r){show('walk');if(!r)return;pendingGoto=r[F.id];send()}
function send(){if(!pendingGoto)return;try{$('wt').contentWindow.postMessage({type:'atlas:goto',id:pendingGoto},location.origin)}catch(e){}}
addEventListener('message',e=>{
 if(e.origin!==location.origin||!e.data)return;
 if(e.data.type==='atlas:ready'){send()}
 if(e.data.type==='atlas:arrived'){pendingGoto=null}
 if(e.data.type==='atlas:open'){const r=Ask.byId(e.data.id);if(r)openProfile(r);else toast('That property is not in the Atlas records loaded here.')}
});

// ---------- start ----------
renderLists();
Ask.load().then(info=>{
 ready=true;Parcels.index(Ask.rows());
 $('dataNote').textContent=info.count.toLocaleString('en-US')+' Trenton properties from Atlas public records, as of Dec 22, 2026. Owner names are never shown.';
 const h=decodeURIComponent(location.hash.slice(1));
 if(h.startsWith('p/'))openProfile(Ask.byId(h.slice(2)));
 else if(h==='walk')show('walk');else if(h==='map')show('map');
}).catch(()=>{$('dataNote').textContent='Atlas data could not load. Reload to try again.'});
}
