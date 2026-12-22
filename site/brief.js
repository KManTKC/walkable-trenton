'use strict';
// Atlas property brief, shown inside Walkable Trenton. No owner names; no link into the signed-in Atlas app.
function safe(t){let p=document.createElement('span');p.textContent=t==null?'':String(t);return p.innerHTML}
const panorama=a=>'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='+a[4]+'%2C'+a[5]
const kindOf=a=>typeof Parcels!=='undefined'?Parcels.kind(a):a[8]
function facts(a){return [kindOf(a),a[9]?'$'+a[9].toLocaleString('en-US')+' assessed':''].filter(Boolean).join(' · ')}
function nextStep(a){
 return ({'NJP-1111370713':'Confirm usable office area and current condition before planning a visit.','NJP-11115037':'Confirm which training programs meet at this campus.','NJP-11111062':'Check current use and redevelopment plans with the city.','NJP-111130024':'Verify current use and access before arranging a tour.'})[a[1]]
  ||(typeof Parcels!=='undefined'&&Parcels.cityOwned(a[1])?'City-owned: ask the City about disposition, current use and any redevelopment plans.'
  :a[8]==='Vacant land'?'Check current site conditions, zoning and setbacks before sketching a project.':'Verify the current use and permitted uses with the city.')
}
function brief(a,opts={}){
 return '<small>ATLAS &nbsp; / &nbsp; PROPERTY BRIEF</small><h2>'+safe(a[0])+'</h2><p>'+safe(facts(a))+'</p><p>Block '+safe(a[2])+' · Lot '+safe(a[3])+'<br>'+safe(a[1])+'</p><p><b>Next step</b><br>'+safe(nextStep(a))+'</p>'
  +(opts.walk?'<button type="button" class="gold" id="walkHere">Walk here</button> ':'')
  +'<a target="_blank" rel="noreferrer" href="'+panorama(a)+'">Street View ↗</a>'
  +'<p style="font-size:12px">Atlas · public-record snapshot (Nov 26, 2026; City ownership Dec 21, 2026). Assessment is not a market price. Members can open the full Atlas profile. Google opens the nearest available panorama, which may face another building.</p>'
}
// Inside the Atlas app (embedded), a tap opens the full Atlas profile in the parent instead of this small brief.
const EMBED=new URLSearchParams(location.search).get('embed')==='1'&&window.parent!==window;
if(EMBED)document.documentElement.classList.add('embed');
function openBrief(a,opts={}){
 if(EMBED){try{parent.postMessage({type:'atlas:open',id:a[1]},location.origin)}catch(e){}return}
 $('content').innerHTML=brief(a,opts);
 if(opts.walk)$('walkHere').onclick=opts.walk;
 $('sheet').showModal()
}
