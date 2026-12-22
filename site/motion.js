function world(buildings,roads,names,buffer=.48,confine=true){
 const cells=new Map(),grid=n=>Math.floor(n/32),key=(x,z)=>grid(x)*1000+grid(z)
 for(const [poly] of buildings){
  const a=poly.map(v=>v[0]),b=poly.map(v=>v[1])
  for(let i=grid(Math.min(...a)-buffer);i<=grid(Math.max(...a)+buffer);i++)
   for(let j=grid(Math.min(...b)-buffer);j<=grid(Math.max(...b)+buffer);j++){
    let k=i*1000+j;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(poly)
   }
 }
 function project(x,z,[u,v],[w,y]){
  const dx=w-u,dz=y-v,t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)))
  let px=u+t*dx,pz=v+t*dz
  return {x:px,z:pz,d:Math.hypot(px-x,pz-z),angle:Math.atan2(dx,-dz)}
 }
 function clear(x,z){
  if(confine&&(x< -1080||x>710||z< -940||z>540))return false
  for(const p of cells.get(key(x,z))||[]){
   let inside=false
   for(let i=0,j=p.length-1;i<p.length;j=i++){
    let [a,b]=p[i],[c,d]=p[j]
    if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
    if(project(x,z,p[i],p[j]).d<buffer)return false
   }
   if(inside)return false
  }
  return true
 }
 const segments=[]
 roads.forEach(([p,t],i)=>{if(names[i]&&!/foot|path|motorway|steps|cycle/.test(t))for(let j=1;j<p.length;j++)segments.push([p[j-1],p[j],names[i]])})
 function nearest(x,z){
  let best={d:Infinity,name:'Trenton'}
  for(let [a,b,name] of segments){
   if(x<Math.min(a[0],b[0])-best.d||x>Math.max(a[0],b[0])+best.d||z<Math.min(a[1],b[1])-best.d||z>Math.max(a[1],b[1])+best.d)continue
   let q=project(x,z,a,b);if(q.d<best.d)best={...q,name}
  }
  return best
 }
 function spawn(row,p){
  let x=(row[5]+74.77)*85000,z=(40.22-row[4])*111100,q={d:Infinity}
  for(let i=1;i<p.length;i++){let v=project(x,z,p[i-1],p[i]);if(v.d<q.d)q=v}
  for(let d of [5.6,4,2,0,-2,-4,-5.6])for(let k of [0,3,-3,7,-7,12,-12,20,-20,35,-35]){
   const a=q.angle,u=q.x+d*Math.cos(a)+k*Math.sin(a),v=q.z+d*Math.sin(a)-k*Math.cos(a)
   if(clear(u,v))return {x:u,z:v,a}
  }
 }
 function step(pos,dx,dz){
  let n=Math.ceil(Math.hypot(dx,dz)/.24)||1
  for(let i=0;i<n;i++){
   let x=pos.x+dx/n,z=pos.z+dz/n
   if(clear(x,z)){pos.x=x;pos.z=z}
   else if(clear(x,pos.z))pos.x=x
   else if(clear(pos.x,z))pos.z=z
  }
 }
 return {clear,nearest,spawn,step}
}
