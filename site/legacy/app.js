const $=s=>document.getElementById(s),T=window.THREE;
const stop=(name,id,x,z,fact,step)=>({name,id,x,z,fact,step});
const routes=[
[stop('New Jersey State House',null,0,-90,'125 West State Street · Capitol complex','Explore the historic buildings across the street.'),
stop('130 West State Street','NJP-1111350424',59.56,-146.51,'Block 3504 · Lot 24','Check the assessment and permitted use in Atlas.'),
stop('134 West State Street','NJP-1111350426',53.15,-148.86,'Block 3504 · Lot 26','Compare the historic façade with its current condition.'),
stop('204 West State Street','NJP-111137074',-228.14,-251.27,'Built in the 1870s · NJ Historic Trust','Review the preservation plan and district requirements.'),
stop('226 West State Street','NJP-1111370713',-328.67,-264.7,'3,784 sq ft · 2026 tax list','Verify usable office space and current condition.'),
stop('Former Trenton Club','NJP-111130024',-869.91,-713.65,'479 West State Street · 7,845 sq ft · 2026 tax list','Confirm current use and access before planning a visit.')],
[stop('James Kerney Campus','NJP-11115037',526.15,-173.56,'102–120 North Broad · 21,456 sq ft on this tax record','Verify which campus buildings and training programs occupy this parcel.')],
[stop('North Warren Street',null,375,-230,'Downtown Trenton','Walk south across State Street and continue to Lafayette.'),
stop('Former Lafayette Yard hotel','NJP-11111062',263.14,216.58,'1 West Lafayette · 161,266 sq ft · 2026 tax list','Verify current use and redevelopment status.'),
stop('War Memorial',null,152,178,'1 Memorial Drive · Patriots Theater','Review the relationship between the venue and the former hotel.')]];
const gallery=[[4,1,'Kenneth C. Zirkel · 2024'],[11,0,'Niagara · 2012'],[7,0,'Famartin · 2014'],[10,2,'Bmzuckerman · 1987']];
let mode=0,r=0,k=1,gi=0,offset=50,dist=0,yaw=0,pitch=.05,auto=false,paths,buildings,roads,renderer,scene,camera,pressed={},drag,ready=false;
let rise=1,concept,preview=false; const current=()=>routes[r][k],len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function popup(html){auto=false;$('copy').innerHTML=html;$('dialog').showModal()}
function links(s){let lat=40.22-s.z/111100,lon=-74.77+s.x/85000;return '<h2>'+s.name+'</h2><p>'+s.fact+'</p>'+(s.id?'<small>Atlas · '+s.id+'</small>':'<small>Orientation landmark</small>')+'<p><b>Next step</b><br>'+s.step+'</p>'+(s.id?'<a target="_blank" rel="noopener" href="https://id-preview--d6d47a77-b234-4790-a829-e07bdf2908b4.lovable.app/properties/'+s.id+'">Atlas profile · sign-in required</a> ':'')+'<a target="_blank" rel="noopener" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+lat+'%2C'+lon+'">Google Street View</a><p>Google selects the nearest available panorama. Confirm the building and capture date.</p>'}
$('open').onclick=$('pin').onclick=()=>popup(current().row?brief(current().row):links(current()));
$('about').onclick=()=>popup('<h2>Walkable Trenton</h2><p>Street centerlines and building outlines © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors · ODbL</a> <a href="../city.json" download>Map extract</a></p><p>Travel follows street centerlines. The model uses estimated heights, colors, windows and road widths. It excludes some complex footprints. For exploration only.</p><p>Atlas property references and tax-list facts are snapshots. Pin locations are approximate. No live account data is read.</p><p>Resized photographs via Wikimedia Commons. Each retains its original license.</p>'+gallery.map(([n,i,a])=>'<a target="_blank" href="'+sources[n]+'">'+a+'</a> <a target="_blank" href="https://creativecommons.org/licenses/'+(n===11?'by-sa/3.0':n===7?'by-sa/4.0':'by/4.0')+'/">'+(n===11?'CC BY-SA 3.0':n===7?'CC BY-SA 4.0':'CC BY 4.0')+'</a><br>').join('')+'<p><a href="license" target="_blank">Three.js · MIT</a></p>');
function update(){
lastView='';let s=current();$('roam').href=s.row?.[12]?'roam.html#'+s.id:'roam.html';$('roam').textContent=s.row?.[12]?'Free roam':'Roam downtown';$('future').hidden=lite||s.row?.[8]!=='Vacant land';if(preview&&concept?.userData.id!==s.id)hideConcept();$('title').textContent=s.name;$('info').textContent=mode?s.fact:gallery[gi][2]+' · Drag to pan';
$('readout').textContent=mode?'ATLAS  /  '+(mode===1?'STREET LEVEL':'OVERHEAD'):'WEST STATE  /  '+(gi+1)+' OF 4';
$('tip').textContent=mode?'Drag to look around · Estimated architecture · © OpenStreetMap contributors':'Archival photography · Choose Walk to enter the 3D street';
$('open').textContent=s.id?'Property details':'Landmark';
$('photo').hidden=!!mode;$('map').hidden=$('walkbar').hidden=!mode;
$('pin').hidden=true;['photos','walk','air'].forEach((id,i)=>$(id).classList.toggle('on',mode===i));
$('next').textContent=mode?(routes[r].length===1?'Forward':'Next stop'):'Next photo';$('prev').textContent=mode?(routes[r].length===1?'Back':'Previous'):'Back';
if(!mode){offset=50;$('photo').src=pics[gallery[gi][0]];$('photo').alt=s.name;$('photo').style.objectPosition='50% 50%'}
}
function point(d){let p=paths[r],i=1;while(i<p.length-1&&p[i][2]<d)i++;let a=p[i-1],b=p[i],t=clamp((d-a[2])/(b[2]-a[2]||1),0,1);return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]}
function heading(){let a=point(dist-4),b=point(dist+4);return Math.atan2(b[0]-a[0],a[1]-b[1])}
function focus(){let s=current();dist=s.d<18?Math.min(paths[r].at(-1)[2],s.d+15):s.d-18;let [x,z]=point(dist);yaw=Math.atan2(s.x-x,z-s.z)-heading();pitch=.09;auto=false}
function switchTo(i,reset=true){
if(i&&!ready){$('notice').textContent='3D is unavailable here. Try Safari with WebGL enabled.';return}
if(i&&!renderer&&!lite){try{startGPU()}catch(e){fallback()}}mode=i;auto=false;if(!i){location.href='archive.html';return}else{if(reset)focus();$('notice').textContent=preview?'Concept only · No approvals or site fit implied':'';$('progress').max=paths[r].at(-1)[2]}update()}
$('walk').onclick=()=>switchTo(1,!mode);$('air').onclick=()=>switchTo(2,!mode);$('photos').onclick=()=>switchTo(0);
$('road').onchange=e=>{if(!ready){e.target.selectedIndex=r;return}r=e.target.selectedIndex;k=0;switchTo(mode||1)};
function step(n){if(!mode){gi=(gi+n+4)%4;switchTo(0)}else{let count=routes[r].length;if(count===1){dist=clamp(dist+n*60,0,+$('progress').max);yaw=0;auto=false}else{k=(k+n+count)%count;focus();update()}}}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('progress').oninput=e=>{scrub=true;dist=+e.target.value;auto=false;yaw=0};
$('face').onclick=()=>{yaw=0;pitch=.04};$('go').onclick=()=>{auto=!auto;if(auto){yaw=0;pitch=.03;if(dist>=+$('progress').max)dist=0}};
$('map').onclick=()=>$('map').classList.toggle('large');
for(let el of [$('photo'),$('scene')]){
el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch,offset]};
el.onpointermove=e=>{if(!drag)return;let dx=e.clientX-drag[0];if(!mode){offset=clamp(drag[4]-dx/innerWidth*85,0,100);el.style.objectPosition=offset+'% 50%'}else{yaw=drag[2]-dx*.006;pitch=clamp(drag[3]+(e.clientY-drag[1])*.004,-.7,1)}};
el.onpointerup=el.onpointercancel=()=>drag=null}
onkeydown=e=>{if(!mode||$('dialog').open||e.target.tagName==='SELECT')return;pressed[e.key.toLowerCase()]=1};onkeyup=e=>delete pressed[e.key.toLowerCase()];onblur=()=>{pressed={};auto=false};
const sources={"4":"https://commons.wikimedia.org/wiki/File%3A130_West_State_Street_in_Trenton%2C_New_Jersey.jpg","7":"https://commons.wikimedia.org/wiki/File%3A2014-12-27_15_54_11_Panorama_of_the_front_of_the_New_Jersey_State_House_on_West_State_Street_in_Trenton%2C_New_Jersey.JPG","10":"https://commons.wikimedia.org/wiki/File%3ARichardsonian_Romanesque_-_Trenton%2C_NJ_-_134_West_State_Street_%282%29.jpg","11":"https://commons.wikimedia.org/wiki/File%3ANew_Jersey_State_House_north_panorama.jpg"};
function init(data){
[buildings,roads,paths]=data;
paths.forEach((p,i)=>{let d=0;p.forEach((q,j)=>{if(j)d+=len(q,p[j-1]);q.push(d)});routes[i].forEach(s=>{let best=1e6;for(let j=0;j<d;j++){let old=r;r=i;let v=len([s.x,s.z],point(j));r=old;if(v<best){best=v;s.d=j}}})});
}
let lastView='';let scrub=false,last=0;
function frame(t){requestAnimationFrame(frame);let dt=Math.min(.08,(t-last)/1000);last=t;if(!mode||$('dialog').open)return;if(lite&&t-lastDraw<40)return;lastDraw=t;
let max=+$('progress').max;dist=clamp(dist+dt*((auto?3:0)+(pressed.w||pressed.arrowup?5:0)-(pressed.s||pressed.arrowdown?5:0)),0,max);if(dist>=max)auto=false;
yaw+=dt*((pressed.arrowright||pressed.d?1:0)-(pressed.arrowleft||pressed.a?1:0))*1.5;
$('go').textContent=auto?'Pause':'Start walk';$('progress').value=dist;
let [x,z]=point(dist),a=heading()+yaw;
let key=[x,z,a,pitch,mode,k,r,preview,innerWidth,innerHeight,$('map').className,lite,auto].join(':')
if(!scrub&&key===lastView&&Math.abs(rise-Number(mode===2))<.002)return
lastView=key
let nearest=routes[r].reduce((j,s,i)=>Math.abs(s.d-dist)<Math.abs(routes[r][j].d-dist)?i:j,k);
if((auto||pressed.w||pressed.s||pressed.arrowup||pressed.arrowdown||scrub)&&nearest!==k&&Math.abs(routes[r][nearest].d-dist)<Math.abs(current().d-dist)-4){k=nearest;update()}
scrub=false;let s=current();$('readout').textContent=(mode===1?'WALK':'OVERHEAD')+'  /  '+Math.round(Math.abs(s.d-dist))+' m along route · Model';
rise+=(Number(mode===2)-rise)*Math.min(1,dt*6);if(lite)simple(x,z,a);else {camera.position.set(x,1.75+rise*98,z);camera.rotation.order='YXZ';camera.rotation.set(pitch*(1-rise)-1.19*rise,-a,0);camera.updateMatrixWorld();scene.children.forEach(o=>{if(o.isMesh){let g=o.geometry;if(!g.boundingSphere)g.computeBoundingSphere();o.visible=g.boundingSphere.distanceToPoint(camera.position)<(mode===1?245:340)}});renderer.render(scene,camera);
let v=new T.Vector3(s.x,mode===1?4:12,s.z).project(camera),pin=$('pin');pin.hidden=v.z>1||v.z<0||Math.abs(v.x)>.96||Math.abs(v.y)>.54||Math.abs(s.d-dist)>90;
if(!pin.hidden){pin.textContent=s.name;pin.style.left=clamp((v.x+1)*innerWidth/2,108,innerWidth-108)+'px';pin.style.top=clamp((1-v.y)*innerHeight/2,165,innerHeight-240)+'px'}
}let m=$('map').getContext('2d');m.clearRect(0,0,500,500);m.save();m.translate(250,250);m.rotate(-a);let scale=$('map').classList.contains('large')?.63:1.65;m.scale(scale,scale);m.translate(-x,-z);
function path(p){m.beginPath();p.forEach(([x,z],i)=>i?m.lineTo(x,z):m.moveTo(x,z))}
m.fillStyle='#496179';for(let [p] of buildings)if(len(p[0],[x,z])<390/scale){path(p);m.fill()}
m.strokeStyle='#edc278';m.lineWidth=6/scale;path(paths[r]);m.stroke();m.fillStyle='#ffda8e';for(let q of routes[r]){m.beginPath();m.arc(q.x,q.z,10/scale,0,7);m.fill()}m.restore();m.fillStyle='white';path([[250,220],[228,275],[250,265],[272,275]]);m.fill()}
let lastDraw=0,lite=false;
function fallback(){
 if(lite)return;
 lite=true;ready=true;
 let old=$('scene'),el=document.createElement('canvas');el.id='scene';
 for(let key of ['onpointerdown','onpointermove','onpointerup','onpointercancel'])el[key]=old[key];
 old.replaceWith(el);
 onresize=()=>{el.width=innerWidth;el.height=innerHeight};onresize();
 $('notice').textContent='Lightweight view active';
}
function hideConcept(){preview=false;if(concept)concept.visible=false;$('future').classList.remove('on');$('notice').textContent=''}
$('future').onclick=()=>{
 if(preview)return hideConcept()
 if(!scene||lite||current().row?.[8]!=='Vacant land')return
 switchTo(2,true);preview=true
 if(!concept){concept=new T.Group();scene.add(concept)
 for(let i=0;i<5;i++){let m=new T.Mesh(new T.BoxGeometry(14,3.2,18),new T.MeshBasicMaterial({color:0x19e6d1,transparent:true,opacity:.52}));m.position.y=1.75+3.5*i;concept.add(m);m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry),new T.LineBasicMaterial({color:0xffffff})))}}
 concept.visible=true;concept.userData.id=current().id;concept.position.set(current().x,0,current().z);$('future').classList.add('on');$('notice').textContent='Concept only · 5 floors · Site fit and approvals unverified'
}
function selectAt(i){k=i;focus();update()}
$('near').onclick=()=>{
 let [x,z]=point(dist)
 popup('<h2>Along this street</h2><p>Choose a property to face it.</p><div id=list></div>')
 routes[r].map((s,i)=>[s,i,Math.round(Math.hypot(s.x-x,s.z-z))]).sort((a,b)=>a[2]-b[2]).slice(0,14).forEach(([s,i,d])=>{let b=document.createElement('button');b.textContent=s.name+' · '+d+' m';b.onclick=()=>{$('dialog').close();selectAt(i)};$('list').append(b,document.createElement('br'))})
}
$('photos').onclick=()=>location.href='archive.html'
$('back').onclick=e=>{if(current()?.id)e.currentTarget.href='city.html#'+encodeURIComponent(current().id)}
async function launch(){
 $('notice').textContent='Loading the street model…'
 let [data,rows]=await Promise.all(['city','stops'].map(x=>fetch(x+'.json').then(r=>r.json())))
 ;[buildings,roads,paths]=data
 let selected=decodeURIComponent(location.hash.slice(1))||'NJP-1111370713'
 routes.length=0
 paths.forEach((p,i)=>{routes.push([]);let d=0;p.forEach((q,j)=>{if(j)d+=len(q,p[j-1]);q[2]=d})})
 for(let row of rows){
 let s=stop(row[0],row[1],(row[5]+74.77)*85000,(40.22-row[4])*111100,facts(row),'');s.row=row
 let p=paths[row[7]],best=Infinity
 for(let j=1;j<p.length;j++){let [x,z,d]=p[j-1],u=p[j][0]-x,v=p[j][1]-z,t=clamp(((s.x-x)*u+(s.z-z)*v)/(u*u+v*v||1),0,1),l=Math.hypot(x+u*t-s.x,z+v*t-s.z);if(l<best){best=l;s.d=d+t*(p[j][2]-d)}}
 routes[row[7]].push(s)}
 $('road').replaceChildren()
 routes.forEach((g,i)=>{if(!g.length)return;g.sort((a,b)=>a.d-b.d);let m=g.findIndex(s=>s.id===selected);if(m>=0){r=i;k=m}
 let o=document.createElement('option');o.value=i;o.textContent=(['West State','North Broad','Warren & Lafayette'][i]||g[0].name.replace(/^\S+ /,''))+' · '+g.length;$('road').append(o)})
 $('road').value=r;$('road').onchange=e=>{r=+e.target.value;k=0;switchTo(mode||1)}
 ready=true;$('scene').addEventListener('webglcontextlost',fallback);switchTo(2);requestAnimationFrame(frame)
}
launch().catch(e=>{$('notice').textContent='Could not load the model. Use City map to return.';console.error(e)})
