// Test stand-in for Leaflet: records draw calls so the layer pipeline can be checked without the real library.
(function(){const ch=o=>new Proxy(o,{get:(t,k)=>k in t?t[k]:(()=>proxy)}),proxy=ch({});
window.__drawn={markers:0,geo:0};
const bounds={pad:()=>bounds,contains:()=>true,getWest:()=>-75,getEast:()=>-74,getSouth:()=>40,getNorth:()=>41};
function group(){const g=ch({n:0,addTo(){return g},clearLayers(){window.__drawn.markers-=g.n;g.n=0;return g},bringToBack(){return g}});return g}
function layer(){const l=ch({addTo(){return l},on(){return l},bringToBack(){return l},getContainer(){return document.createElement('div')},setUrl(){return l}});return l}
let current=null;
window.L={map(){const m=ch({setView(){return m},on(){return m},getBounds:()=>bounds,getZoom:()=>15,getCenter:()=>({lat:40.22,lng:-74.76}),hasLayer:()=>false,removeLayer(){return m},invalidateSize(){},fitBounds(){},panTo(){},flyTo(){}});return m},
 control:{zoom:()=>layer()},tileLayer:()=>layer(),TileLayer:{extend:()=>function(){return layer()}},layerGroup:()=>{const g=group();return g},
 circleMarker(){const mk=ch({on(){return mk},addTo(g){window.__drawn.markers++;if(g)g.n=(g.n||0)+1;return mk}});return mk},
 geoJSON(){const x=ch({addTo(){window.__drawn.geo++;return x}});return x},latLngBounds:()=>ch({pad:()=>bounds}),DomEvent:{stopPropagation(){}}};})();
