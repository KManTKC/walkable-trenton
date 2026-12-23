'use strict';
// Parcel outlines for selection. Shapes come live from New Jersey's public parcel service (NJGIN, same source as Atlas),
// loaded in small tiles near the camera and kept in memory for the session. Matched to the Atlas snapshot by parcel number.
const Parcels=(()=>{
 const T=.003,LIMIT={w:-74.83,s:40.17,e:-74.70,n:40.27},cache=new Map(),pending=new Map();
 const NJGIN='https://maps.nj.gov/arcgis/rest/services/Framework/Cadastral/MapServer/0/query';
 let byPin=new Map(),city=new Set(),failures=0;
 // owners.json sits beside this script, whichever page loads it
 fetch(new URL('owners.json',(document.currentScript&&document.currentScript.src)||location.href)).then(r=>r.ok?r.json():null).then(d=>{if(d)city=new Set(d.cityOwned)}).catch(()=>{});
 function index(points){byPin=new Map();for(const r of points){const k='1111_'+r[2]+'_'+r[3];let a=byPin.get(k);if(!a)byPin.set(k,a=[]);a.push(r)}}
 const key=(i,j)=>i+':'+j,tile=(lat,lng)=>[Math.floor(lng/T),Math.floor(lat/T)];
 function query(w,s,e,n){
  const u=new URL(NJGIN),p=u.searchParams;
  p.set('where',"MUN_NAME = 'TRENTON CITY' AND COUNTY = 'MERCER'");p.set('geometry',[w,s,e,n].join(','));
  p.set('geometryType','esriGeometryEnvelope');p.set('inSR','4326');p.set('spatialRel','esriSpatialRelIntersects');
  p.set('outFields','PAMS_PIN');p.set('returnGeometry','true');p.set('outSR','4326');p.set('geometryPrecision','6');
  p.set('resultRecordCount','1000');p.set('f','geojson');return u.href
 }
 function shape(f){
  const g=f.geometry,pin=f.properties?.PAMS_PIN;if(!g||!pin)return null;
  const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:null;if(!polys)return null;
  let w=180,s=90,e=-180,n=-90;for(const [x,y] of polys.flat(2)){if(x<w)w=x;if(x>e)e=x;if(y<s)s=y;if(y>n)n=y}
  return {pin,polys,box:[w,s,e,n]}
 }
 async function get(url){const r=await fetch(url);if(!r.ok)throw Error(r.status);const d=await r.json();if(!Array.isArray(d.features))throw Error('bad');return d.features}
 function load(i,j){
  const k=key(i,j);if(cache.has(k))return Promise.resolve();if(pending.has(k))return pending.get(k);
  const w=i*T,s=j*T,e=w+T,n=s+T;if(e<LIMIT.w||w>LIMIT.e||n<LIMIT.s||s>LIMIT.n){cache.set(k,[]);return Promise.resolve()}
  const job=get(query(w,s,e,n)).catch(()=>get('/api/parcels?bbox='+[w,s,e,n].map(v=>v.toFixed(4)).join(',')))
   .then(fs=>{cache.set(k,fs.map(shape).filter(Boolean));failures=0})
   .catch(()=>{failures++}).finally(()=>pending.delete(k));
  pending.set(k,job);return job
 }
 function ensure(lat,lng){const [i,j]=tile(lat,lng),jobs=[];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)jobs.push(load(i+a,j+b));return Promise.all(jobs)}
 function inside(x,y,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [a,b]=ring[i],[d,e]=ring[j];if((b>y)!=(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c}
 function contains(p,x,y){if(x<p.box[0]||x>p.box[2]||y<p.box[1]||y>p.box[3])return false;return p.polys.some(([outer,...holes])=>inside(x,y,outer)&&!holes.some(h=>inside(x,y,h)))}
 // undefined = shapes for this spot not loaded yet; null = no parcel here (usually a street)
 function at(lat,lng){
  const list=cache.get(key(...tile(lat,lng)));if(!list)return undefined;
  for(const p of list)if(contains(p,lng,lat))return p;return null
 }
 const rows=p=>p?byPin.get(p.pin)||[]:[];
 function kind(r){const c=city.has(r[1]);return r[8]==='Public property'&&c?'City-owned property':c?r[8]+' · City-owned':r[8]}
 const ready=()=>failures<6;
 // parcels already loaded near a point, nearest first (for map layers)
 function near(lat,lng,r){
  const [i,j]=tile(lat,lng),out=[];
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const p of cache.get(key(i+a,j+b))||[]){
   const d=Math.hypot(((p.box[1]+p.box[3])/2-lat)*111100,((p.box[0]+p.box[2])/2-lng)*85000);if(d<=r)out.push([d,p])}
  return out.sort((x,y)=>x[0]-y[0]).map(x=>x[1])
 }
 // shapes for a list of parcel numbers among the tiles already loaded (for multi-parcel sites)
 function find(pins){const want=new Set(pins),out=new Map();for(const list of cache.values())for(const s of list)if(want.has(s.pin)&&!out.has(s.pin))out.set(s.pin,s);return [...out.values()]}
 // area of a shape in acres (outer rings minus holes, local flat projection)
 function acres(s){const lat0=(s.box[1]+s.box[3])/2,kx=111320*Math.cos(lat0*Math.PI/180),ky=110540;
  const ring=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]*kx)*(r[i][1]*ky)-(r[i][0]*kx)*(r[j][1]*ky);return Math.abs(a)/2};
  return s.polys.reduce((t,[o,...h])=>t+ring(o)-h.reduce((x,y)=>x+ring(y),0),0)/4046.86}
 return {index,ensure,at,rows,kind,ready,near,find,acres,cityOwned:id=>city.has(id)}
})();
