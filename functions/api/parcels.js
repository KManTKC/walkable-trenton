// Cloudflare Pages Function: same-origin pass-through to New Jersey's public parcel service (NJGIN),
// used only if the browser cannot call NJGIN directly. Accepts nothing but a small box inside Trenton.
const NJGIN='https://maps.nj.gov/arcgis/rest/services/Framework/Cadastral/MapServer/0/query';
export async function onRequestGet({request}){
 const b=(new URL(request.url).searchParams.get('bbox')||'').split(',').map(Number);
 const [w,s,e,n]=b,ok=b.length===4&&b.every(Number.isFinite)&&w>=-74.84&&e<=-74.69&&s>=40.16&&n<=40.28&&e>w&&n>s&&e-w<=.01&&n-s<=.01;
 if(!ok)return new Response('Bad box',{status:400});
 const u=new URL(NJGIN),p=u.searchParams;
 p.set('where',"MUN_NAME = 'TRENTON CITY' AND COUNTY = 'MERCER'");p.set('geometry',[w,s,e,n].join(','));
 p.set('geometryType','esriGeometryEnvelope');p.set('inSR','4326');p.set('spatialRel','esriSpatialRelIntersects');
 p.set('outFields','PAMS_PIN');p.set('returnGeometry','true');p.set('outSR','4326');p.set('geometryPrecision','6');
 p.set('resultRecordCount','1000');p.set('f','geojson');
 const r=await fetch(u.href,{cf:{cacheTtl:86400,cacheEverything:true}});
 return new Response(r.body,{status:r.status,headers:{'content-type':'application/geo+json','cache-control':'public, max-age=86400'}});
}
