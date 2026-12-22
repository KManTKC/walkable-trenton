'use strict';
let embedKey='',automatic=false,autoArrival=false,photoPoint,photoIndex=-1,photoRow,photoSerial=0;
const photos=$('photos');
function takeEmbedKey(){
 const key=$('embedInput').value.trim();$('embedInput').value='';
 if(key){embedKey=key;automatic=$('autoInput').checked}
}
$('embedInput').pattern='[A-Za-z0-9_-]{20,200}';
function tourPoint(i){
 const name=route[i],q=anchor(name),site=sites[name];
 if(site.id)q.h=Math.atan2((site.lng-q.lng)*85000,(site.lat-q.lat)*111100)*180/Math.PI;
 return q
}
function photoURL(q,embed){
 const url=new URL(embed?'https://www.google.com/maps/embed/v1/streetview':'https://www.google.com/maps/@');
 const coords=q.lat.toFixed(6)+','+q.lng.toFixed(6);
 const params=embed?{key:embedKey,location:coords,pitch:0,fov:90}:{api:1,map_action:'pano',viewpoint:coords};
 for(const [k,v] of Object.entries({...params,heading:((Math.round(q.h)||0)%360+360)%360}))url.searchParams.set(k,v);
 return url.href
}
function fillPhotoFact(){
 const site=photoIndex>=0?sites[route[photoIndex]]:null;
 photoRow=site?.id?points.find(r=>r[1]===site.id):null;
 if(!photoRow){
  let best=38;
  for(const row of points){
   const d=Math.hypot((row[4]-photoPoint.lat)*111100,(row[5]-photoPoint.lng)*85000);
   if(d<best){best=d;photoRow=row}
  }
 }
 $('recordLine').hidden=!photoRow;
 if(photoRow)$('photoFact').textContent=(site?.id===photoRow[1]?'Stop · ':'Near entry · ')+photoRow[0]+' · '+photoRow[8]
}
function showPhoto(){
 const serial=++photoSerial;
 $('viewer').replaceChildren();
 $('place').textContent=photoIndex>=0?captions[photoIndex]:'Street View · Trenton';
 $('count').textContent=(photoIndex+1)+' of '+route.length;
 $('pRoute').hidden=photoIndex<0;
 $('pReturn').hidden=!ready;
 $('outside').href=$('pano').href=photoURL(photoPoint,false);
 $('noEmbed').hidden=!!embedKey;
 $('viewer').hidden=$('embedActions').hidden=$('wide').hidden=!embedKey;
 $('automatic').checked=automatic;
 $('automatic').parentElement.hidden=!ready;
 $('leave').textContent=ready?'Back to 3D':'Close';
 $('err').textContent='';$('entry').value='';
 fillPhotoFact();
 if(!points.length&&!ready)fetch('points.json').then(r=>r.json()).then(data=>{if(serial===photoSerial&&photos.open){points=data;fillPhotoFact()}}).catch(()=>{});
 if(embedKey){
  const frame=document.createElement('iframe');
  frame.title='Google Street View · '+$('place').textContent;
  frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.src=photoURL(photoPoint,true);
  $('viewer').append(frame)
 }
}
function openPhotos(preview=false){
 if(!preview&&(!ready||!low))return;
 pause();
 photoIndex=preview?0:viewMode==='tour'?stop:-1;
 photoPoint=preview?tourPoint(0):currentPoint();
 if(!photos.open)photos.showModal();
 showPhoto()
}
function advance(delta){
 photoIndex=(photoIndex+delta+route.length)%route.length;
 photoPoint=tourPoint(photoIndex);
 if(ready){visit(photoIndex);autoArrival=false}
 showPhoto()
}
function immersive(on){photos.classList.toggle('immersive',on);$('wide').textContent=on?'Controls':'Expand'}
$('wide').onclick=()=>immersive(!photos.classList.contains('immersive'));
$('previewStops').onclick=()=>{if($('embedInput').checkValidity())takeEmbedKey();openPhotos(true)};
$('photo').onclick=()=>openPhotos();
$('prior').onclick=()=>advance(-1);$('after').onclick=()=>advance(1);
$('leave').onclick=()=>photos.close();
$('returnFly').onclick=()=>{photos.close();change('fly',photoPoint)};
photos.onclose=()=>{++photoSerial;immersive(false);$('viewer').replaceChildren();$('entry').value='';pause()};
$('automatic').onchange=()=>automatic=$('automatic').checked;
$('forget').onclick=()=>{embedKey='';automatic=false;immersive(false);showPhoto()};
$('connect').onsubmit=e=>{
 e.preventDefault();const key=$('entry').value.trim();$('entry').value='';
 if(!/^[A-Za-z0-9_-]{20,200}$/.test(key)){$('err').textContent='Check your Maps Embed API key.';return}
 embedKey=key;automatic=true;showPhoto()
};
$('photoBrief').onclick=()=>{if(photoRow){$('content').innerHTML=brief(photoRow);$('sheet').showModal()}};
