// Test stand-in for Mapbox GL: records what each map source would draw, so the map pipeline can be checked without the real library.
(function(){
window.__drawn={markers:0,src:{},maps:0};
const bounds={getWest:()=>-74.82,getEast:()=>-74.70,getSouth:()=>40.18,getNorth:()=>40.26,contains:()=>true};
class Evented{constructor(){this._h={}}on(ev,a,b){const fn=b||a;(this._h[ev]=this._h[ev]||[]).push(fn);return this}fire(ev,x){(this._h[ev]||[]).forEach(f=>f(x||{}))}}
class Map extends Evented{
 constructor(o){super();this.o=o;this.src={};this.lay={};window.__drawn.maps++;this._c=document.createElement('canvas');setTimeout(()=>{this.fire('style.load');this.fire('load')},30)}
 addControl(c){if(c&&c.onAdd){const box=document.getElementById(this.o.container);let w=box.querySelector('.fake-br');if(!w){w=document.createElement('div');w.className='fake-br mapboxgl-ctrl-bottom-right';w.style.cssText='position:absolute;right:10px;bottom:30px;z-index:5;display:flex;flex-direction:column;align-items:flex-end';box.appendChild(w)}w.appendChild(c.onAdd(this))}return this}
 getBearing(){return this._b||0}getPitch(){return this._p||0}getMaxPitch(){return 85}addSource(id,spec){const m=this;this.src[id]={spec,setData(d){m._rec(id,d)}};if(spec.data)this._rec(id,spec.data)}
 _rec(id,d){window.__drawn.src[id]=(d.features||[]).length;if(this.o.container==='leaf')window.__drawn.markers=window.__drawn.src.layer||0}
 getSource(id){return this.src[id]}addLayer(l){this.lay[l.id]=l}getLayer(id){return this.lay[id]}getStyle(){return {layers:[{id:'label',type:'symbol'}]}}
 queryRenderedFeatures(){return []}getBounds(){return bounds}getZoom(){return 15.5}getCenter(){return {lat:40.22,lng:-74.76}}
 fitBounds(){}flyTo(){}easeTo(o){if(o.bearing!=null)this._b=o.bearing;if(o.pitch!=null)this._p=o.pitch;window.__drawn.cam=[Math.round(this._b||0),Math.round(this._p||0)];this.fire('rotate')}jumpTo(o){if(o&&o.bearing!=null)this._b=o.bearing;if(o&&o.pitch!=null)this._p=o.pitch;window.__drawn.cam=[Math.round(this._b||0),Math.round(this._p||0)]}panBy(d){window.__drawn.pan=(window.__drawn.pan||0)+1}resize(){}setLayoutProperty(){}setPaintProperty(){}setFilter(){}getCanvas(){return this._c}
 setStyle(){this.src={};this.lay={};setTimeout(()=>this.fire('style.load'),30)}remove(){}
}
class LngLatBounds{constructor(){this.n=0}extend(){this.n++;return this}}
window.mapboxgl={Map,LngLatBounds,NavigationControl:class{},AttributionControl:class{},GeolocateControl:class{constructor(o){window.__drawn.geo=o}},accessToken:''};
})();
