const $=id=>document.getElementById(id),T=window.THREE,clamp=(a,b,c)=>Math.max(b,Math.min(c,a)),len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
let buildings,roads,paths,scene,camera,renderer,ready=false,mode=1,pitch=.055,air=0,mapWorld,origin,pos,rows,focusRow,near=[],lite=false,dirty=true,last=0,travel=0,keys={},stick=[0,0],look,pointer,spawnId,locked=false
const pad=$('pad'),dialog=$('dialog')
function release(){pointer=null;stick=[0,0];$('stick').style.transform=''}
function pause(){release();keys={};look=null}
onblur=pause;document.onvisibilitychange=pause
function hint(t,ms=2500){clearTimeout(hint.timer);$('hint').textContent=t;$('hint').hidden=false;hint.timer=setTimeout(()=>$('hint').hidden=true,ms)}
function joystick(e){
 if(e.pointerId!==pointer)return
 let b=pad.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,z=e.clientY-b.top-b.height/2,l=Math.max(33,Math.hypot(x,z))
 stick=[x/l,z/l];$('stick').style.transform='translate('+33*stick[0]+'px,'+33*stick[1]+'px)'
}
pad.onpointerdown=e=>{pointer=e.pointerId;pad.setPointerCapture(pointer);joystick(e)}
pad.onpointermove=joystick;pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=release
function bind(){
 let c=$('scene')
 c.onpointerdown=e=>{look=[e.pointerId,e.clientX,e.clientY,pos.a,pitch];c.setPointerCapture(e.pointerId)}
 c.onpointermove=e=>{if(look?.[0]!==e.pointerId)return;pos.a=look[3]+(look[1]-e.clientX)*.006;if(mode===1)pitch=clamp(look[4]+(e.clientY-look[2])*.004,-.78,1.05);dirty=true}
 c.onpointerup=c.onpointercancel=()=>look=null
}
onkeydown=e=>{if(dialog.open)return;let k=e.key.toLowerCase();if(k.startsWith('arrow'))e.preventDefault();keys[k]=true}
onkeyup=e=>delete keys[e.key.toLowerCase()]
$('close').onclick=()=>dialog.close()
function show(html){pause();$('content').innerHTML=html;if(!dialog.open)dialog.showModal()}
$('card').onclick=()=>show(brief(focusRow))
$('near').onclick=()=>{
 if(!ready)return
 show('<h2>Nearby properties</h2><p>Approximate distances to Atlas points. Select a record without moving.</p><div id=list></div>')
 for(let v of near.slice(0,15)){let b=document.createElement('button');b.textContent=v.row[0]+' · '+Math.round(v.d)+' m';b.onclick=()=>show(brief(v.row));$('list').append(b)}
}
$('map').onclick=()=>{$('map').classList.toggle('large');dirty=true}
$('fly').onclick=()=>{mode=3-mode;$('fly').textContent=mode===2?'Street level':'Fly up';dirty=true}
$('reset').onclick=()=>{if(!origin)return;pause();pos={...origin};pitch=.055;travel=0;locked=!!spawnId;dirty=true}
function nearby(){
 near=[]
 for(let row of rows){
  let x=row.x-pos.x,z=row.z-pos.z,d=Math.hypot(x,z)
  if(d>220)continue
  let dot=(Math.sin(pos.a)*x-Math.cos(pos.a)*z)/(d||1)
  near.push({row,d,score:d+24*(1-dot)})
 }
 near.sort((a,b)=>a.d-b.d)
 let best=locked?rows.find(a=>a[1]===spawnId):near.reduce((a,b)=>!a||a.score>b.score?b:a,null)?.row
 focusRow=best;$('card').disabled=!best
 if(!best){$('addr').textContent='No property in range';$('desc').textContent='Return toward the mapped streets';return}
 $('addr').textContent=best[0];$('desc').textContent=Math.round(Math.hypot(best.x-pos.x,best.z-pos.z))+' m · '+(best[8]||'Atlas record')
 $('back').href='city.html#'+best[1];$('tour').href='walk.html#'+best[1]
}
function minimap(){
 let c=$('map').getContext('2d'),scale=$('map').classList.contains('large')?.85:1.85
 c.fillStyle='#0e273c';c.fillRect(0,0,360,360);c.save();c.translate(180,180);c.rotate(-pos.a);c.scale(scale,scale);c.translate(-pos.x,-pos.z)
 function trace(p){c.beginPath();for(let [x,z] of p)c.lineTo(x,z)}
 c.strokeStyle='#627b8c'
 for(let [p,t] of roads){c.lineWidth=/foot|path|cycle|steps/.test(t)?1.4:6;trace(p);c.stroke()}
 c.fillStyle='#304e64';for(let [p] of buildings){if(Math.hypot(p[0][0]-pos.x,p[0][1]-pos.z)>350/scale+75)continue;trace(p);c.fill()}
 for(let {row} of near){c.fillStyle=row===focusRow?'#ffda88':'#c7e3ed';c.beginPath();c.arc(row.x,row.z,(row===focusRow?12:3)/scale,0,7);c.fill()}
 c.restore();c.fillStyle='#fff';trace([[180,154],[164,201],[180,194],[196,201]]);c.fill()
}
function frame(t){
 requestAnimationFrame(frame);let dt=Math.min(.18,(t-last)/1000);last=t;if(dialog.open)return
 let dx=stick[0]+Number(!!keys.d)-Number(!!keys.a),f=-stick[1]+Number(!!(keys.w||keys.arrowup))-Number(!!(keys.s||keys.arrowdown))
 let turn=Number(!!keys.arrowright)-Number(!!keys.arrowleft)
 if(turn){pos.a+=turn*dt*1.65;dirty=true}
 if(dx||f){
  let speed=dt*(mode===2?17:keys.shift?9:4.8)/Math.max(1,Math.hypot(dx,f)),sn=Math.sin(pos.a),cs=Math.cos(pos.a),x=pos.x,z=pos.z
  mapWorld.step(pos,(dx*cs+f*sn)*speed,(dx*sn-f*cs)*speed)
  let moved=Math.hypot(x-pos.x,z-pos.z);if(moved<.001)hint('Model boundary or building · Turn or step sideways',1100)
  travel+=moved;if(travel>1)locked=false;dirty=true
 }
 let target=mode-1
 if(Math.abs(target-air)>.002){air+=(target-air)*Math.min(1,dt*7);dirty=true}else air=target
 if(!dirty)return;dirty=false
 if(locked&&Math.abs(pos.a-origin.a)>.22)locked=false
 nearby()
 const street=mapWorld.nearest(pos.x,pos.z)
 $('street').textContent=street.d<22?street.name:'Near '+street.name
 $('heading').textContent=['N','NE','E','SE','S','SW','W','NW'][(Math.round(pos.a*4/Math.PI)%8+8)%8]+'  ·  '+Math.round(travel)+' m explored'
 if(lite)simple(pos.x,pos.z,pos.a)
 else{
  camera.position.set(pos.x,1.74+air*92,pos.z);camera.rotation.order='YXZ';camera.rotation.set(pitch*(1-air)-1.32*air,-pos.a,0);camera.updateMatrixWorld()
  for(let o of scene.children)if(o.isMesh){let g=o.geometry;if(!g.boundingSphere)g.computeBoundingSphere();o.visible=g.boundingSphere.distanceToPoint(camera.position)<270}
  renderer.render(scene,camera)
 }
 minimap()
}
function fallback(){
 if(lite)return;lite=true
 let el=document.createElement('canvas');el.id='scene';$('scene').replaceWith(el);bind()
 onresize=()=>{el.width=innerWidth;el.height=innerHeight;dirty=true};onresize()
}
async function init(){
 let [data,names,points]=await Promise.all(['city','names','stops'].map(n=>fetch(n+'.json').then(r=>r.json())))
 ;[buildings,roads,paths]=data;rows=points
 for(let v of rows){v.x=(v[5]+74.77)*85000;v.z=(40.22-v[4])*111100}
 mapWorld=world(buildings,roads,names)
 let row=rows.find(a=>a[1]===location.hash.slice(1))
 if(row){origin=mapWorld.spawn(row,paths[row[7]]);if(!origin){location.replace('walk.html#'+row[1]);return}spawnId=row[1];locked=true}
 else origin={x:349.01,z:-33.44,a:-1.45}
 pos={...origin}
 try{startGPU();bind();$('scene').addEventListener('webglcontextlost',fallback)}catch(e){fallback()}
 addEventListener('resize',()=>dirty=true);ready=true;requestAnimationFrame(frame)
 hint(matchMedia('(pointer:fine)').matches?'WASD to move · Drag to look · Shift to speed up':'Move with the gold stick · Drag to look',6200)
}
init().catch(()=>{$('street').textContent='Could not load the model';hint('Return to City map and retry')})
