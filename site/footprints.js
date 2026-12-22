'use strict';
// Building footprints for walking collision, citywide. OpenStreetMap buildings (ODbL, credited in the footer),
// fetched from the public Overpass API in small tiles near the walker and kept in memory for the session.
const Footprints=(()=>{
 const T=.003,cache=new Map(),pending=new Map(),servers=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
 let failures=0;
 const key=(i,j)=>i+':'+j,tile=(lat,lng)=>[Math.floor(lng/T),Math.floor(lat/T)];
 async function get(url,q){
  const r=await fetch(url,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)});
  if(!r.ok)throw Error(r.status);const d=await r.json();if(!Array.isArray(d.elements))throw Error('bad');return d.elements
 }
 function shape(e){
  const g=e.geometry;if(e.type!=='way'||!Array.isArray(g)||g.length<4)return null;
  const ring=g.map(p=>[p.lon,p.lat]);let w=180,s=90,ea=-180,n=-90;
  for(const [x,y] of ring){if(x<w)w=x;if(x>ea)ea=x;if(y<s)s=y;if(y>n)n=y}
  return {ring,box:[w,s,ea,n]}
 }
 function load(i,j){
  const k=key(i,j);if(cache.has(k))return Promise.resolve();if(pending.has(k))return pending.get(k);
  const w=i*T,s=j*T,e=w+T,n=s+T,q='[out:json][timeout:25];way["building"]('+[s,w,n,e].map(v=>v.toFixed(5)).join(',')+');out geom;';
  const job=get(servers[0],q).catch(()=>get(servers[1],q))
   .then(es=>{cache.set(k,es.map(shape).filter(Boolean));failures=0}).catch(()=>{failures++}).finally(()=>pending.delete(k));
  pending.set(k,job);return job
 }
 function ensure(lat,lng){const [i,j]=tile(lat,lng),jobs=[];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)jobs.push(load(i+a,j+b));return Promise.all(jobs)}
 // true = inside a building or within `buffer` metres of its wall; false = clear; undefined = not loaded here yet
 function hit(lat,lng,buffer=1.2){
  const list=cache.get(key(...tile(lat,lng)));if(!list)return undefined;
  const bx=buffer/85000,by=buffer/111100;
  for(const f of list){
   if(lng<f.box[0]-bx||lng>f.box[2]+bx||lat<f.box[1]-by||lat>f.box[3]+by)continue;
   const r=f.ring;let c=false;
   for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [a,b]=r[i],[d,e]=r[j];
    if((b>lat)!=(e>lat)&&lng<(d-a)*(lat-b)/(e-b)+a)c=!c;
    // distance to this wall segment, in metres
    const ax=(a-lng)*85000,ay=(b-lat)*111100,dx=(d-a)*85000,dy=(e-b)*111100,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
    if(Math.hypot(ax+t*dx,ay+t*dy)<buffer)return true
   }
   if(c)return true
  }
  return false
 }
 return {ensure,hit,ready:()=>failures<6}
})();
