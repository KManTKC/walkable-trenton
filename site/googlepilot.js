'use strict';
const $=id=>document.getElementById(id), sites={
 city:{lat:40.224,lng:-74.764,range:2500,heading:330},
 state:{lat:40.221017,lng:-74.769741,range:290,heading:200},
 club:{lat:40.226423,lng:-74.780234,range:250,heading:130,id:'NJP-111130024'},
 mccc:{lat:40.221562,lng:-74.76381,range:260,heading:230,id:'NJP-11115037'},
 warren:{lat:40.2203,lng:-74.7659,range:250,heading:170},
 lafayette:{lat:40.218051,lng:-74.766904,range:320,heading:230,id:'NJP-11111062'}
};
let Shape3D=null,mark=null,markPin='',groundMode="RELATIVE_TO_GROUND",map, points=[], attempted=false, timer, ready=false, low=false, moving=false;
function say(t,error=false){$('status').textContent=t;$('status').classList.toggle('error',error);}
function tellAtlas(t){try{if(typeof EMBED!=='undefined'&&EMBED)parent.postMessage({type:'atlas:error',msg:String(t).slice(0,160)},location.origin)}catch(e){}}
function setupError(t){tellAtlas(t);$('setupStatus').textContent=t;$('setupStatus').classList.add('error');$('load').textContent='Reload to try again';$('load').disabled=false;$('load').type='button';$('load').onclick=()=>location.reload();}
function mapError(t){tellAtlas(t);exitWalk();clearTimeout(timer);say(t,true);ready=false;for(const id of ['fly','street','location','left','right','forward','backward','up','down'])$(id).disabled=true;}
function loadScript(key){
 return new Promise((resolve,reject)=>{
  let timeout=setTimeout(()=>reject(new Error('Map SDK timed out')),24000);
  window.gm_authFailure=()=>{clearTimeout(timeout);tellAtlas('Google rejected the key');reject(new Error('Google rejected the key'));if(map)mapError('Google rejected the key. Disconnect and check the demo key.');};
  window.atlasGoogleReady=()=>{clearTimeout(timeout);resolve();};
  const script=document.createElement('script');
  script.async=true;script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(key)+'&v=weekly&loading=async&callback=atlasGoogleReady';
  script.onerror=()=>{clearTimeout(timeout);reject(new Error('Google Maps could not load'));};
  document.head.append(script);
 });
}
$('start').addEventListener('submit',async e=>{
 e.preventDefault();if(attempted)return;
 const key=$('key').value.trim();
 if(key.length<20||key.length>200||!/^[A-Za-z0-9_-]+$/.test(key)){ $('setupStatus').textContent='Check that you copied the full Google Maps Demo Key.';return;}
 attempted=true;$('load').disabled=true;$('key').value='';$('key').disabled=true;$('setupStatus').textContent='Connecting to Google…';
 try{
  await loadScript(key);
  const {Map3DElement,AltitudeMode,Polygon3DElement}=await google.maps.importLibrary("maps3d"); groundMode=AltitudeMode?.RELATIVE_TO_GROUND||groundMode;Shape3D=Polygon3DElement||null;
  map=new Map3DElement({center:{lat:sites.city.lat,lng:sites.city.lng,altitude:25},range:sites.city.range,heading:sites.city.heading,tilt:52,mode:'SATELLITE',description:'Photorealistic 3D imagery of Trenton'});
  try{map.defaultUIHidden=true;map.defaultUIDisabled=true}catch(e){}
  try{map.gestureHandling='GREEDY'}catch(e){}
  try{map.bounds={south:40.15,west:-74.86,north:40.29,east:-74.66};map.maxAltitude=6000}catch(e){}   // keep the camera over Trenton   // one finger moves the map (no 'use two fingers' prompt)
  map.addEventListener('gmp-error',()=>mapError('Google could not initialize this 3D map. Check key eligibility, daily quota and browser compatibility.'));
  map.addEventListener('gmp-steadychange', ev=>{if(ev.isSteady&&ready&&!low){clearTimeout(timer);airHint();const c=map.center;if(c){refreshLayers(c.lat,c.lng);if(EMBED){try{parent.postMessage({type:'atlas:view',lat:c.lat,lng:c.lng,range:map.range},location.origin)}catch(e){}embedDraw()}}}});
  $('setup').hidden=true;$('live').hidden=false;document.body.classList.add('app');$('view').append(map);ready=true;
  timer=setTimeout(()=>say('Still loading? Try Fly or disconnect and check the demo quota. Imagery coverage may be incomplete.'),25000);
  takeEmbedKey();initWalk();
  fetch('points.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{points=data;Parcels.index(points);linkedStart();if(EMBED){try{parent.postMessage({type:'atlas:ready'},location.origin)}catch(e){}}if(pendingGoto)gotoRecord(pendingGoto);detail();nearby();if(photos.open)fillPhotoFact();}).catch(()=>say('Map connected; Atlas snapshot unavailable.',true));
 }catch(e){setupError('Unable to connect to the Google 3D SDK. Check your demo key and try again.');}
});
function detail(){
 if(!$('location').value)return;$('walkHere').hidden=true;$('atlas').hidden=false;let s=sites[$('location').value],row=points.find(p=>p[1]===s.id);$('detail').hidden=!row;
 if(row){lastRow=row;$('address').textContent=row[0];$('fact').textContent=Parcels.kind(row)+' · '+(row[9]?'$'+row[9].toLocaleString('en-US')+' assessed · ':'')+'Atlas snapshot';$('atlas').onclick=()=>{pause();openBrief(row)};}
}
const starts={state:[40.220985,-74.769757,291],club:[40.227056,-74.779693,123],mccc:[40.221542,-74.764289,177],warren:[40.220299,-74.765894,187],lafayette:[40.218597,-74.766685,287]};
let pos,heading,tilt,height,stick,look,keys={},x=0,y=0,velocity=0,frame,last,settle,walkId=0,dist=0,custom=false;
const pad=$('pad'),glass=$('glass'),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function release(){stick=null;x=y=0;velocity=0;pad.setAttribute('data-fast','no');$('knob').style.transform=''}
function pause(){release();look=null;keys={};cancelAnimationFrame(frame);frame=last=0}
let guards=null,nearAt=null,expanded=false;
function expand(value){
 expanded=value;document.body.classList.toggle('focus',value);
 $('expand').textContent=value?'Exit':'Expand'
}
$('expand').onclick=()=>expand(!expanded);
function showRow(row,label){
 $('detail').hidden=!row;if(!row)return;lastRow=row;$('atlas').hidden=false;
 $('address').textContent=row[0];
 $('fact').textContent=(label?label+' · ':'')+Parcels.kind(row)+' · '+(row[9]?'$'+row[9].toLocaleString('en-US')+' assessed · ':'')+'Atlas snapshot';
 $('atlas').onclick=()=>{pause();openBrief(row)}
}
// V13: pick the parcel the walker is facing (within 60 m, inside a 70° cone), else the nearest within 38 m.
// Highlight one parcel outline on the 3D map (our own drawing from public parcel data, never traced from Google).
// A multi-parcel site (an assemblage): every parcel outlined together.
let groupMarks=[];
function clearGroup(){groupMarks.forEach(m=>{try{m.remove()}catch(e){}});groupMarks=[]}
function highlightGroup(shapes){
 clearGroup();if(mark){mark.remove();mark=null}markPin='';if(!Shape3D||!map)return;
 for(const s of shapes){try{
  const ring=s.polys.reduce((a,p)=>p[0].length>a.length?p[0]:a,[]);
  const m=new Shape3D({altitudeMode:'CLAMP_TO_GROUND',fillColor:low?'rgba(255,212,0,0.12)':'rgba(255,190,0,0.45)',strokeColor:'#ffd400',strokeWidth:low?4:3,drawsOccludedSegments:false});
  m.outerCoordinates=ring.map(([lng,lat])=>({lat,lng}));map.append(m);groupMarks.push(m)}catch(e){}}
}
function highlight(parcel){
 if(!Shape3D||!map)return;if(groupMarks.length){clearGroup();markPin=''}
 const pin=parcel?(low?'w':'f')+parcel.pin:'';if(pin===markPin)return;markPin=pin;
 if(mark){mark.remove();mark=null}
 if(!parcel)return;
 try{
  const ring=parcel.polys.reduce((a,p)=>p[0].length>a.length?p[0]:a,[]);
  mark=new Shape3D(low?{altitudeMode:'CLAMP_TO_GROUND',fillColor:'rgba(255,212,0,0.10)',strokeColor:'#ffd400',strokeWidth:4,drawsOccludedSegments:false}:{altitudeMode:'CLAMP_TO_GROUND',fillColor:'rgba(255,190,0,0.55)',strokeColor:'#ffd400',strokeWidth:8,drawsOccludedSegments:true});
  mark.outerCoordinates=ring.map(([lng,lat])=>({lat,lng}));map.append(mark)
 }catch(e){mark=null}
}
// Walk mode: trace forward along the heading and take the first parcel that isn't the one underfoot.
function aimed(bearing=heading){
 if(!Parcels.ready())return null;
 Parcels.ensure(pos.lat,pos.lng);Footprints.ensure(pos.lat,pos.lng);
 const a=bearing*Math.PI/180,here=Parcels.at(pos.lat,pos.lng);
 for(let d=3;d<=60;d+=2){
  const lat=pos.lat+Math.cos(a)*d/111100,lng=pos.lng+Math.sin(a)*d/85000,p=Parcels.at(lat,lng);
  if(p===undefined)return null;
  if(p&&p.pin!==here?.pin){const r=Parcels.rows(p);if(r.length)return {row:r[0],label:'Facing',parcel:p};}
 }
 return null
}
function facing(bearing=heading){
 const hit=aimed(bearing);if(hit)return hit;
 const a=bearing*Math.PI/180,fx=Math.sin(a),fy=Math.cos(a);
 let ahead=null,aheadScore=Infinity,near=null,nearD=38;
 for(const r of points){
  const dy=(r[4]-pos.lat)*111100;if(Math.abs(dy)>62)continue;
  const dx=(r[5]-pos.lng)*85000,d=Math.hypot(dx,dy);if(d>62)continue;
  if(d<nearD){nearD=d;near=r}
  if(d<2||d>60)continue;
  const cos=(dx*fx+dy*fy)/d;if(cos<.82)continue;
  const score=d*(2-cos);if(score<aheadScore){aheadScore=score;ahead=r}
 }
 return ahead?{row:ahead,label:'Facing'}:near?{row:near,label:'Near'}:null
}
// Nearest spot outside the parcel at (lat,lng) – usually the street in front – and the heading back toward it.
function curb(lat,lng){
 const p=Parcels.at(lat,lng);if(!p)return {lat,lng,h:map?.heading||0};
 let best=null;
 for(let b=0;b<360;b+=15){
  const a=b*Math.PI/180;
  for(let d=4;d<=90;d+=3){
   const y=lat+Math.cos(a)*d/111100,x=lng+Math.sin(a)*d/85000,q=Parcels.at(y,x);
   if(q===undefined)break;
   if(q===null){if(!best||d<best.d)best={d,lat:y+Math.cos(a)*2/111100,lng:x+Math.sin(a)*2/85000,h:(b+180)%360};break}
  }
 }
 return best||{lat,lng,h:map?.heading||0}
}
// Show a chosen parcel (or a street) in the card. Walking only starts from the Walk here button.
function pick(p,lat,lng,go){
 const rows=Parcels.rows(p);$('location').value='';highlight(p||null);
 if(EMBED){if(rows.length)openBrief(rows[0]);else{try{parent.postMessage({type:'atlas:toast',text:p?'This parcel has no Atlas record yet.':'No property here (street or open space).'},location.origin)}catch(e){}}return}
 $('walkHere').hidden=!go;if(go)$('walkHere').onclick=go;
 if(rows.length){
  showRow(rows[0],'Selected');$('atlas').hidden=false;
  $('atlas').onclick=()=>{pause();openBrief(rows[0],go?{walk:()=>{$('sheet').close();go()}}:{})};
  say('Selected '+rows[0][0]+(go?' · Walk here to drop in at street level.':''));return
 }
 $('detail').hidden=false;$('atlas').hidden=true;
 $('address').textContent=p?'Parcel '+p.pin.replace(/^1111_/,'Block ').replace('_',' · Lot '):'Street or open space';
 $('fact').textContent=p?'No Atlas record for this parcel yet':'No parcel here';
 say(p?'This parcel has no Atlas record yet.':'No property here'+(go?' · Walk here to drop in.':'.'))
}
// Walk mode: a quick tap (not a drag) selects the property in that direction.
let tapAt=null;
function tapSelect(x){
 const b=glass.getBoundingClientRect(),aspect=b.width/b.height;
 const half=Math.atan(Math.tan(22.5*Math.PI/180)*aspect)*180/Math.PI;
 const hit=facing(heading+((x-b.left)/b.width-.5)*2*half);
 if(!hit){say('No property in that direction.');return}
 pinned=true;$('near').hidden=false;$('near').textContent='Selected '+hit.row[0];
 $('near').onclick=()=>{pause();openBrief(hit.row)};highlight(hit.parcel||null);$('walkHere').hidden=true;showRow(hit.row,'Selected');say('Selected '+hit.row[0]+' · move to resume following.')
}
let pinned=false;
function nearby(){
 if(!low||viewMode!=='street'||!points.length){$('near').hidden=true;return}
 if(pinned)return;
 if(nearAt&&Math.hypot((pos.lat-nearAt.lat)*111100,(pos.lng-nearAt.lng)*85000)<4&&Math.abs(((heading-nearAt.h)%360+540)%360-180)<12)return;
 nearAt={...pos,h:heading};if(!layerAt||Math.hypot((pos.lat-layerAt.lat)*111100,(pos.lng-layerAt.lng)*85000)>60)refreshLayers(pos.lat,pos.lng);
 const hit=facing(),row=hit?.row;highlight(hit?.parcel||null);
 $('near').hidden=!row;
 if(row){
  $('near').textContent=hit.label+' '+row[0];
  $('near').onclick=()=>{pause();openBrief(row)};
  $('walkHere').hidden=true;showRow(row,hit.label)
 }
}
function mode(on){
 nearAt=null;highlight(null);$('near').hidden=true;$('expand').hidden=!on;if(!on)expand(false);

 if(on)$('view').append($('nav'));else $('live').insertBefore($('nav'),$('detail'));low=on;document.body.classList.toggle('walk',on);glass.hidden=$('tools').hidden=!on;

}
function exitWalk(){
 autoArrival=false;
 ++walkId;clearTimeout(settle);pause();mode(false);
 if(moving){moving=false;map.stopCameraAnimation?.()}
}
function display(){
 nearby();
 heading=(heading%360+360)%360;
 $('bearing').textContent=['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8]+'  '+Math.round(heading)%360+'°';
 $('pano').href='https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+pos.lat.toFixed(6)+','+pos.lng.toFixed(6)+'&heading='+Math.round(heading)%360;
}
function ground(ms=650){
 if(!low||moving)return;
 moving=true;dist=0;const id=++walkId;
 say('Finding ground level…');
 function done(){
  map.removeEventListener('gmp-animationend',done);
  if(id!==walkId||!moving)return;
  clearTimeout(settle);
  const c=map.cameraPosition;
  if(!c||!Number.isFinite(c.altitude)||Math.hypot(c.lat-pos.lat,c.lng-pos.lng)>.0003){fail();return}
  moving=false;pos.altitude=c.altitude;display();if(autoArrival){autoArrival=false;openPhotos()}say(viewMode==='tour'?'Use ‹ and › to visit stops. Drag to look around.':'Push farther to go faster · drag to look · tap a building to select it.');wake()
 }
 function fail(){
  if(id!==walkId||!moving)return;
  exitWalk();viewMode='fly';renderMode();say('Could not reach street level here. Tap a street, then Walk here, to try again.',true)
 }
 map.addEventListener('gmp-animationend',done);
 settle=setTimeout(done,ms+2500);
 try{Promise.resolve(map.flyCameraTo({endCamera:{cameraPosition:{lat:pos.lat,lng:pos.lng,altitude:height},altitudeMode:groundMode,tilt,heading,range:12,roll:0},durationMillis:ms})).catch(fail)}catch(e){fail()}
}
function walk(lat,lng,h,free=false){
 if(!ready)return;
 exitWalk();clearTimeout(timer);custom=free;pos={lat,lng};Footprints.ensure(lat,lng);Parcels.ensure(lat,lng);heading=h;const guided=viewMode==='tour';tilt=guided?62:88;height=guided?22:6;
 if(guided){
  const s=sites[$('location').value];
  if(s?.id)heading=(Math.atan2((s.lng-lng)*85000,(s.lat-lat)*111100)*180/Math.PI+360)%360;
 }
 autoArrival=!!embedKey&&automatic;mode(true);renderMode();display();if(free){$('location').value='';$('detail').hidden=true}else detail();
 ground()
}
// Tour stops come from tour.json (editable list); the first stays first, the rest can shuffle each visit.
let route=['mccc','warren','lafayette','state','club'],captions=['MCCC · North Broad','Warren & State','Lafayette Street','State House','Former Trenton Club'];
try{const x=new XMLHttpRequest();x.open('GET','tour.json?'+new Date().toISOString().slice(0,10),false);x.send();
 if(x.status===200){const T=JSON.parse(x.responseText),S=(T.stops||[]).filter(s=>s.key&&s.lat&&s.lng);
  if(S.length){window.TOURINFO={};window.TOURNOTE=T.disclaimer||'';S.forEach(s=>{sites[s.key]={lat:s.lat,lng:s.lng,range:s.range||300,heading:s.heading||0,id:s.id};TOURINFO[s.key]=s});
   let order=S.slice(1);if(T.shuffle)for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
   order=[S[0],...order];route=order.map(s=>s.key);captions=order.map(s=>s.label||s.key);
   const sel=document.getElementById('location');if(sel)sel.innerHTML='<option value="city">Entire city</option>'+S.map(s=>'<option value="'+s.key+'">'+String(s.label||s.key).replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</option>').join('')}}}catch(e){}
const [modeHash,idHash]=(location.hash||'').slice(1).split('/');
const initial=modeHash==='present'?'tour':modeHash.startsWith('NJP-')?'fly':modeHash,recordId=modeHash.startsWith('NJP-')?modeHash:idHash;
let viewMode='overview',stop=0,focusPoint=null,interacted=false;
function renderMode(){
 for(const id of ['overview','fly','tour','street']){
  $(id).classList.toggle('gold',viewMode===id);$(id).setAttribute('aria-pressed',String(viewMode===id))
 }
 const guided=viewMode==='tour';
 $('route').hidden=!guided;pad.hidden=guided;if(!guided&&$('stopInfo')){$('stopInfo').hidden=true;if(groupMarks.length)clearGroup()}
 $('stage').textContent=(stop+1)+' / '+route.length+' · '+captions[stop];
}
function airHint(){if(viewMode==='tour')return;say(viewMode==='overview'?'Overview · choose a location or tap a building.':'Flyover · drag and pinch · tap a building to select it.')}
function anchor(key){
 const a=starts[key],s=sites[key];
 return a?{lat:a[0],lng:a[1],h:a[2]}:{lat:s.lat,lng:s.lng,h:s.heading}
}
function currentPoint(){
 if(low)return {...pos,h:heading};
 let c=map.center;
 if(!c)return focusPoint||anchor('state');
 if(focusPoint&&Math.hypot(c.lat-focusPoint.lat,c.lng-focusPoint.lng)<.00002)return {...focusPoint,h:viewMode==='overview'?focusPoint.h:map.heading};
 return {lat:c.lat,lng:c.lng,h:map.heading||0}
}
function change(next,target){
 if(!ready)return;
 interacted=true;
 let q=target||currentPoint();
 if(!target&&next===viewMode)return;
 if(next==='tour'){
  stop=route.indexOf($('location').value);
  if(stop<0)stop=$('location').value==='city'?0:route.reduce((best,k,i)=>{
   const d=a=>Math.hypot(starts[a][0]-q.lat,(starts[a][1]-q.lng)*.76);
   return d(k)<d(route[best])?i:best
  },0);
  visit(stop);return
 }
 if(!target&&next==='street'&&$('location').value==='city'&&Math.hypot(q.lat-sites.city.lat,q.lng-sites.city.lng)<.00002){
  $('location').value='state';q=anchor('state')
 }
 if(low&&next==='street'){
  viewMode=next;renderMode();nearby();say('Push farther to go faster · drag to look around.');return
 }
 viewMode=next;focusPoint=q;
 if(next==='street'){walk(q.lat,q.lng,q.h,!$('location').value);return}
 exitWalk();renderMode();clearTimeout(timer);if(!$('location').value)$('detail').hidden=true;
 const wide=next==='overview';
 map.heading=wide?0:q.h;map.tilt=wide?0:52;map.range=wide?3800:360;map.center={lat:q.lat,lng:q.lng,altitude:20};
 detail();airHint()
}
function visit(i){
 if(!ready)return;
 stop=(i+route.length)%route.length;
 const key=route[stop];$('location').value=key;viewMode='tour';focusPoint=anchor(key);
 pause();frameStop(key)
}
// Tour stops are framed from the air around the stop's property (the old street-height shot sat too close to facades).
let orbitFor='';
function frameStop(key){
 exitWalk();if(map.stopCameraAnimation)try{map.stopCameraAnimation()}catch(e){}
 renderMode();detail();
 const s=sites[key],cam={center:{lat:s.lat,lng:s.lng,altitude:25},range:s.range,tilt:60,heading:s.heading};
 $('walkHere').hidden=false;$('walkHere').onclick=()=>{$('walkHere').hidden=true;viewMode='street';walk(...starts[key])};
 say(presenting?captions[stop]:'Use ‹ and › to visit stops · tap a building for its profile.');
 {const info=(window.TOURINFO||{})[key],box=$('stopInfo');
  if(box){if(info&&info.concept){const e=t=>String(t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
    box.innerHTML='<b>'+e(info.label)+'</b><span class="si-z">'+e(info.zone)+' · '+e(info.status)+'</span><p>'+e(info.concept)+'. '+e(info.why)+'</p>'+(info.url?'<a href="'+e(info.url)+'" target="_blank" rel="noopener">Source: '+e(info.source)+' ↗</a>':'')+(window.TOURNOTE?'<small>'+e(window.TOURNOTE)+'</small>':'');box.hidden=false}else box.hidden=true}}
 {const info=(window.TOURINFO||{})[key],P=info&&info.parcels||[];
  Parcels.ensure(s.lat,s.lng).then(()=>{if(!(viewMode==='tour'&&route[stop]===key))return;
   const shapes=P.length?Parcels.find(P.map(x=>x.pin)):[];
   if(shapes.length){highlightGroup(shapes);
    const ac=shapes.reduce((t,x)=>t+Parcels.acres(x),0),box=$('stopInfo');if(EMBED)stopReport(key,ac);const _b=box,e=t=>String(t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;');
    if(box&&!box.hidden){const d=document.createElement('div');d.className='si-p';
     d.innerHTML='<b>'+(P.length>1?P.length+' parcels':'1 parcel')+' · about '+(ac<10?ac.toFixed(2):ac.toFixed(1))+' acres</b> (measured from the State parcel map)'+(shapes.length<P.length?' · '+(P.length-shapes.length)+' not drawn':'')+(P.length>1?'<span>'+P.map(x=>e(x.addr)).join(' · ')+'</span>':'')+(info.parcelNote?'<i>'+e(info.parcelNote)+'</i>':'');
     box.querySelector('.si-p')?.remove();box.insertBefore(d,box.querySelector('small'))}}
   else highlight(Parcels.at(s.lat,s.lng)||null)})}
 orbitFor=key;
 if(EMBED)stopReport(key,null);
 const orbit=()=>{map.removeEventListener('gmp-animationend',orbit);if(!presenting||orbitFor!==key||viewMode!=='tour')return;try{map.flyCameraAround({camera:cam,durationMillis:90000,repeatCount:1})}catch(e){}};
 if(presenting)map.addEventListener('gmp-animationend',orbit);
 try{map.flyCameraTo({endCamera:cam,durationMillis:2200})}catch(e){map.center=cam.center;map.range=cam.range;map.tilt=cam.tilt;map.heading=cam.heading}
}
function selectStart(){
 let key=$('location').value;
 if(key==='city'){change('overview',anchor('city'));focusPoint=null;return}
 if(key==='parcel'){change('fly',anchor(key));return}
 if(viewMode==='tour'){visit(route.indexOf(key));return}
 if(low){walk(...starts[key]);return}
 change(viewMode,anchor(key))
}
function linkedStart(){
 if(!ready||interacted||!recordId)return;
 const row=points.find(a=>a[1]===recordId);if(!row){say('Atlas record unavailable. Choose a starting point.');return}
 let key=route.find(k=>sites[k].id===recordId);
 if(!key){
  key='parcel';sites.parcel={lat:row[4],lng:row[5],heading:0,id:row[1]};
  const opt=document.createElement('option');opt.value=key;opt.textContent=row[0];$('location').append(opt)
 }
 $('location').value=key;
 change(key==='parcel'?'fly':initial==='walk'?'street':initial==='tour'?'tour':'fly',anchor(key))
}
function initWalk(){
 if(!EMBED&&(modeHash==='present'||presenting))present(true,false);
 fetch('city.json').then(r=>r.json()).then(([buildings])=>{guards=world(buildings,[],[],2.2,false)}).catch(()=>{guards=null});

 const opt=document.createElement('option');opt.value='';opt.textContent='Dropped point';opt.disabled=true;$('location').append(opt);
 map.addEventListener('gmp-click',async e=>{
  if(!ready||low||!e.position)return;interacted=true;
  const {lat,lng}=e.position,go=()=>{$('walkHere').hidden=true;viewMode='street';const q=curb(lat,lng);walk(q.lat,q.lng,q.h,true)};
  let p=Parcels.ready()?Parcels.at(lat,lng):null;
  if(p===undefined){say('Finding the property…');await Parcels.ensure(lat,lng);p=Parcels.at(lat,lng)}
  if(p===undefined){await Parcels.ensure(lat,lng);p=Parcels.at(lat,lng)}
  if(p===undefined){highlight(null);say('Property outlines did not load for this spot. Tap again in a moment.',true);return}
  pick(p,lat,lng,go)
 });
 $('location').value='city';renderMode();
 if(recordId){say('Finding Atlas property…');return}
 if(EMBED){viewMode='fly';renderMode();return}
 if(initial==='tour'||presenting){change('tour');return}
 if(initial==='walk'||initial==='fly'){
  $('location').value='state';change(initial==='walk'?'street':'fly',anchor('state'));return
 }
 change('overview',anchor('city'));focusPoint=null
}
$('location').onchange=selectStart;
for(const id of ['overview','fly','tour','street'])$(id).onclick=()=>change(id);
$('prev').onclick=()=>visit(stop-1);$('next').onclick=()=>visit(stop+1);
function apply(){
 map.heading=heading;map.tilt=tilt;map.cameraPosition={...pos};display()
}
function wake(){if(!frame&&low&&!moving)frame=requestAnimationFrame(tick)}
function travelSpeed(amount,level){
 const boost=clamp((level-3)/19,0,1);
 return (3*amount+11*amount*amount)*(1+1.6*boost)
}
function tick(t){
 frame=0;if(!low||moving)return;
 let dt=last?clamp((t-last)/1000,0,.12):.016;last=t;
 let f=y+(keys.w||0)-(keys.s||0),s=x+(keys.d||0)-(keys.a||0),turn=(keys.arrowright||0)-(keys.arrowleft||0);
 if(!f&&!s&&!turn){last=velocity=0;if(dist>12&&!look&&stick==null)ground(95);return}
 heading+=turn*80*dt;
 const amount=Math.hypot(f,s),goal=travelSpeed(Math.min(1,amount),height);
 velocity=goal<=velocity?goal:velocity+(goal-velocity)*(1-Math.exp(-dt*12));
 const a=heading*Math.PI/180,k=dt*velocity/(amount||1);
 const dx=(Math.sin(a)*f+Math.cos(a)*s)*k,dz=(Math.sin(a)*s-Math.cos(a)*f)*k;
 const u=(pos.lng+74.77)*85000,v=(40.22-pos.lat)*111100;
 let step={x:u,z:v};
 // Allow escaping if a dropped point already lies inside a footprint.
 if(height<12&&guards&&guards.clear(u,v))guards.step(step,dx,dz);
 else {step.x+=dx;step.z+=dz}
 // Citywide: don't walk into built lots (any parcel with an Atlas record that isn't vacant land); slide along their edge.
 if(height<12){
  const toLL=(x,z)=>[40.22-z/111100,x/85000-74.77],here=toLL(u,v),from=Parcels.at(...here),inBldg=Footprints.hit(...here,.3),nearWall=Footprints.hit(...here,1.2);
  // Prefer real building footprints; if they haven't loaded for this spot, fall back to built-lot parcels. Never trap someone already inside.
  const bad=(x,z)=>{const q=toLL(x,z),f=Footprints.hit(...q,nearWall?.3:1.2);if(f!==undefined)return inBldg?false:f;return builtLot(...q,from)};
  if(bad(step.x,step.z)){if(!bad(step.x,v))step.z=v;else if(!bad(u,step.z))step.x=u;else{step.x=u;step.z=v}}
 }
 pos.lat=40.22-step.z/111100;pos.lng=step.x/85000-74.77;
 dist+=Math.hypot(step.x-u,step.z-v);if(pinned&&dist>3){pinned=false;nearAt=null}apply();
 if(dist>(height>=12?150:52)&&(!look||dist>210))ground(85);else wake()
}
function steer(e){
 const b=pad.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2,r=Math.max(b.width*.30,Math.hypot(dx,dy));
 const magnitude=Math.hypot(dx,dy)/r;
 const gain=magnitude<=.085?0:(magnitude-.085)/(.915*magnitude);
 pad.setAttribute('data-fast',magnitude>.85?'yes':'no');
 x=dx/r*gain;y=-dy/r*gain;$('knob').style.transform='translate('+x*35+'px,'+(-y*35)+'px)';wake()
}
pad.onpointerdown=e=>{e.stopPropagation();if(stick!=null)return;stick=e.pointerId;pad.setPointerCapture(stick);steer(e)};
pad.onpointermove=e=>{if(stick===e.pointerId)steer(e)};
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(stick===e.pointerId)release()};
glass.onpointerdown=e=>{if(look||moving)return;look={id:e.pointerId,x:e.clientX,y:e.clientY};tapAt={x:e.clientX,y:e.clientY,t:performance.now()};glass.setPointerCapture(e.pointerId)};
glass.onpointermove=e=>{
 if(look?.id!==e.pointerId||moving)return;
 heading-=(e.clientX-look.x)*.26;tilt=clamp(tilt+(e.clientY-look.y)*.095,68,104);
 look.x=e.clientX;look.y=e.clientY;apply()
};
glass.onpointerup=glass.onpointercancel=glass.onlostpointercapture=e=>{if(look?.id===e.pointerId){look=null;if(e.type==='pointerup'&&tapAt&&Math.hypot(e.clientX-tapAt.x,e.clientY-tapAt.y)<8&&performance.now()-tapAt.t<350)tapSelect(e.clientX);tapAt=null;wake()}};
window.onblur=document.onvisibilitychange=pause;
window.onkeydown=e=>{let k=e.key.toLowerCase();if(presenting&&!$('sheet').open&&!$('photos').open){if(['arrowright',' ','pagedown'].includes(k)){e.preventDefault();visit(stop+1);return}if(['arrowleft','pageup'].includes(k)){e.preventDefault();visit(stop-1);return}}if(k==='escape'&&expanded)expand(false);if(!$('photos').open&&!$('sheet').open&&low&&viewMode==='street'&&['w','a','s','d','arrowleft','arrowright'].includes(k)&&e.target.tagName!=='SELECT'){e.preventDefault();keys[k]=1;wake()}};
window.onkeyup=e=>delete keys[e.key.toLowerCase()];
$('reset').onclick=()=>{if(low&&!moving){height=1.8;tilt=88;autoArrival=!!embedKey&&automatic;ground(240)}};
$('above').onclick=()=>{if(low&&!moving){height=22;tilt=62;ground(230)}};
for(const [id,[step,turn,rise]] of Object.entries({left:[0,-15,0],right:[0,15,0],forward:[1,0,0],backward:[-1,0,0],up:[0,0,1],down:[0,0,-1]})){
 $(id).onclick=()=>{
  if(!ready||moving)return;
  if(low){height=clamp(height+rise*1.5,1.8,32);ground(220);return}
  const c=map.cameraPosition;if(!c)return;
  let a=map.heading*Math.PI/180;if(turn)map.heading+=turn;
  map.cameraPosition={lat:c.lat+Math.cos(a)*step*25/111100,lng:c.lng+Math.sin(a)*step*25/85000,altitude:c.altitude+rise*15}
 }
}
$('closeLive').onclick=()=>location.reload();
// Connect automatically when the prototype has a configured key; the paste field stays as a fallback.
if(window.WT_CONFIG?.mapsKey&&$('start')){$('key').value=window.WT_CONFIG.mapsKey;$('start').requestSubmit()}

// ---- V13: presenter mode, map layers, share ----
let lastRow=null,presenting=false,wakeLock=null,layerAt=null,layerShapes=[];
const layers={city:false,vacant:false};
function present(on,start=true){
 presenting=on;document.body.classList.toggle('present',on);
 if(on){if(start&&ready)change('tour');try{navigator.wakeLock?.request('screen').then(l=>wakeLock=l).catch(()=>{})}catch(e){}}
 else{try{wakeLock?.release()}catch(e){}wakeLock=null}
}
$('present').onclick=()=>present(true);$('exitPresent').onclick=()=>present(false);
async function refreshLayers(lat,lng){
 for(const m of layerShapes)m.remove();layerShapes=[];layerAt=null;
 if(!Shape3D||!map||(!layers.city&&!layers.vacant))return;
 layerAt={lat,lng};await Parcels.ensure(lat,lng);
 if(!layerAt||layerAt.lat!==lat||layerAt.lng!==lng)return;
 let n=0;
 for(const p of Parcels.near(lat,lng,low?250:450)){
  const rows=Parcels.rows(p);if(!rows.length)continue;
  const city=layers.city&&rows.some(r=>Parcels.cityOwned(r[1])),vacant=layers.vacant&&rows.some(r=>r[8]==='Vacant land');
  if(!city&&!vacant)continue;
  try{
   const ring=p.polys.reduce((a,q)=>q[0].length>a.length?q[0]:a,[]);
   const m=new Shape3D({altitudeMode:'CLAMP_TO_GROUND',fillColor:city?'rgba(58,160,255,0.30)':'rgba(255,107,80,0.30)',strokeColor:city?'#5aa9ff':'#ff8a70',strokeWidth:low?2:4,drawsOccludedSegments:!low});
   m.outerCoordinates=ring.map(([x,y])=>({lat:y,lng:x}));map.append(m);layerShapes.push(m)
  }catch(e){}
  if(++n>=120)break
 }
 say((layers.city?'City-owned ':'')+(layers.city&&layers.vacant?'and ':'')+(layers.vacant?'vacant ':'')+'parcels shown nearby: '+n+'.')
}
function layerToggle(name,id){
 layers[name]=!layers[name];$(id).setAttribute('aria-pressed',String(layers[name]));
 const c=low?pos:map?.center;if(c)refreshLayers(c.lat,c.lng)
}
$('layerCity').onclick=()=>layerToggle('city','layerCity');$('layerVacant').onclick=()=>layerToggle('vacant','layerVacant');
$('share').onclick=async()=>{
 const base=location.origin+location.pathname,url=lastRow?base+'#'+(low?'walk/':'')+lastRow[1]:base,title=lastRow?lastRow[0]+' · Walkable Trenton':'Walkable Trenton';
 try{if(navigator.share){await navigator.share({title,url});return}}catch(e){if(e?.name==='AbortError')return}
 try{await navigator.clipboard.writeText(url);say('Link copied: '+url)}catch(e){say('Share this link: '+url)}
};
if(!window.WT_CONFIG?.mapsKey)$('closeLive').hidden=false;

function builtLot(lat,lng,from){
 const p=Parcels.at(lat,lng);if(!p||p===from||(from&&p.pin===from.pin))return false;
 const rows=Parcels.rows(p);return rows.length>0&&!rows.every(r=>r[8]==='Vacant land')
}

// ---- Embedded in the Atlas app: fly to a property the app asks for ----
let pendingGoto=null;
function gotoRecord(id){
 if(!ready||!points.length){pendingGoto=id;return}
 pendingGoto=null;const row=points.find(r=>r[1]===id);
 try{parent.postMessage({type:'atlas:arrived',id},location.origin)}catch(e){}
 if(!row){say('That property is not in the 3D snapshot yet.',true);return}
 interacted=true;$('location').value='';
 change('fly',{lat:row[4],lng:row[5],h:map.heading||0});
 Parcels.ensure(row[4],row[5]).then(()=>{
  const p=Parcels.at(row[4],row[5])||null,go=()=>{$('walkHere').hidden=true;viewMode='street';const q=curb(row[4],row[5]);walk(q.lat,q.lng,q.h,true)};
  if(p&&Parcels.rows(p).length)pick(p,row[4],row[5],go);else{highlight(p);showRow(row,'Selected');$('walkHere').hidden=false;$('walkHere').onclick=go}
 })
}
addEventListener('message',e=>{if(e.origin!==location.origin||e.data?.type!=='atlas:goto')return;gotoRecord(e.data.id)});

// ---- Inside the Atlas app: Atlas draws the controls; this page draws the city, layers and tour framing ----
function stopReport(key,acres){try{parent.postMessage({type:'atlas:stop',key,i:stop,total:route.length,acres},location.origin)}catch(e){}}
let embedHits=[],embedShapes=[];
async function embedDraw(){
 if(!EMBED||!map||!Shape3D)return;
 for(const m of embedShapes)try{m.remove()}catch(e){}embedShapes=[];
 if(!embedHits.length)return;const c=map.center;if(!c)return;
 await Parcels.ensure(c.lat,c.lng);const seen=new Set();
 for(const [lat,lng,color] of embedHits){
  const p=Parcels.at(lat,lng);if(!p||seen.has(p.pin))continue;seen.add(p.pin);
  try{const ring=p.polys.reduce((a,q)=>q[0].length>a.length?q[0]:a,[]);
   const m=new Shape3D({altitudeMode:'CLAMP_TO_GROUND',fillColor:color+'99',strokeColor:color,strokeWidth:3,drawsOccludedSegments:true});
   m.outerCoordinates=ring.map(([x,y])=>({lat:y,lng:x}));map.append(m);embedShapes.push(m)}catch(e){}
 }
}
if(EMBED)addEventListener('message',e=>{
 if(e.origin!==location.origin||!e.data)return;const d=e.data;
 if(d.type==='atlas:layers3d'){embedHits=d.hits||[];embedDraw();return}
 if(d.type!=='atlas:cmd'||!ready)return;
 const fly=(cam,ms=1800)=>{try{map.flyCameraTo({endCamera:cam,durationMillis:ms})}catch(err){Object.assign(map,cam)}};
 if(d.cmd==='tour'){visit(0);return}
 if(d.cmd==='next'){visit(stop+1);return}
 if(d.cmd==='prev'){visit(stop-1);return}
 if(d.cmd==='endtour'){orbitFor='';if(typeof clearGroup==='function')clearGroup();viewMode='fly';renderMode();return}
 if(d.cmd==='city'){exitWalk();viewMode='fly';renderMode();if(typeof clearGroup==='function')clearGroup();fly({center:{lat:sites.city.lat,lng:sites.city.lng,altitude:25},range:sites.city.range,heading:sites.city.heading,tilt:55});return}
 if(d.cmd==='flat'||d.cmd==='tilt'){const c=map.center;if(c)fly({center:c,range:map.range,heading:d.cmd==='flat'?0:(map.heading||0),tilt:d.cmd==='flat'?0:60},900)}
});
