function photoScene(T,scene,buildings,roads){
 const loader=new T.TextureLoader()
 function load(name){let t=loader.load(name+'.jpg',()=>dirty=true,undefined,()=>hint('Image unavailable · Try reloading'));t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.wrapS=t.wrapT=T.RepeatWrapping;return t}
 let sky=load('sky');sky.mapping=T.EquirectangularReflectionMapping;scene.background=sky
 let state=load('11'),row=load('4')
 function panel(tex,left,right,a,b,topA,topB,baseA,baseB,yA,yB,u,v,offset=0){
  let g=new T.BufferGeometry(),p=[],uv=[],w=tex===state?332:327
  function vert(k,h,X,Y){
   let dx=right[0]-left[0],dz=right[1]-left[1],d=Math.hypot(dx,dz)
   p.push(left[0]+dx*k-dz*offset/d,h,left[1]+dz*k+dx*offset/d);uv.push(X/660,1-Y/w)
  }
  vert(0,0,a,baseA);vert(1,0,b,baseB);vert(1,yB,b,topB);vert(0,yA,a,topA)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex([0,1,2,0,2,3])
  let mesh=new T.Mesh(g,new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,color:tex===state?0xffffff:0xfffaf5}))
  mesh.userData.elevation=tex===state?"New Jersey State House":"West State historic row";scene.add(mesh)
 }
 function front(id,i,t,pts){
  let f=buildings[id][0],l=f[i],r=f[(i+1)%f.length]
  if(t===row)[l,r]=[r,l]
  function at(k){return l.map((x,j)=>x+(r[j]-x)*k)}
  for(let j=1;j<pts.length;j++){
   let [s,a,ya,ba,ha]=pts[j-1],[e,b,yb,bb,hb]=pts[j]
   panel(t,at(s),at(e),a,b,ya,yb,ba,bb,ha,hb,0,0,.065)
  }
 }
 // North elevation, split at the projected entry and wings.
 let edges=[[35,35,142,117,99,260,268],[37,142,213,99,95,268,271],[39,213,261,95,91,271,274],[43,407,457,92,97,274,272],[45,457,534,97,103,272,267],[47,534,622,103,126,267,260]]
 for(let [i,a,b,y,z,c,d] of edges)front(149,i,state,[[0,a,y,c,18],[1,b,z,d,18]])
 front(149,41,state,[[0,261,89,274,18.4],[.48,330,48,274,22.5],[1,407,89,274,18.4]])
 front(23,3,row,[[0,221,106,281,10.2],[.19,263,106,281,10.2],[.51,331,17,281,15.3],[.84,398,106,281,10.2],[1,433,106,281,10.2]])
 front(40,3,row,[[0,76,97,280,10],[.46,135,24,280,14],[1,196,97,280,10]])
 front(17,9,row,[[0,470,107,281,10],[1,586,107,281,10]])
 let mats={}
 function post(x,z,h,r,color){
  let m=mats[color]??=new T.MeshStandardMaterial({color,roughness:.65})
  let obj=new T.Mesh(new T.CylinderGeometry(r*.88,r,h,10),m);obj.position.set(x,h/2,z);scene.add(obj)
 }
 for(let j=-15;j<=15;j++){if(Math.abs(j)<2)continue;let x=19+j*2.25,z=-104+j*.79;post(x,z,.87,.135,0x202125);post(x,z,.16,.19,0x17191b)}
 for(let j of [-1,1]){
 let x=12+j*8,z=-86+j*2.8;post(x,z,5.1,.105,0x23292c);post(x,z,1,.24,0x222327)
 for(let i=-1;i<=1;i++){let o=new T.Mesh(new T.SphereGeometry(.235,12,10),new T.MeshBasicMaterial({color:0xfff3d6}));o.position.set(x+i*.42,5.18-Math.abs(i)*.32,z+i*.15);scene.add(o)}
 }
 let g=new T.SphereGeometry(5.8,32,20,0,Math.PI*2,0,Math.PI/2)
 let dome=new T.Mesh(g,new T.MeshStandardMaterial({color:0xe5af4e,metalness:.32,roughness:.38}));dome.position.set(-4,21,-41);dome.scale.y=1.35;scene.add(dome);post(-4,-41,21,6.5,0xc4b6a2);post(-4,-41,31,.55,0xd9a442)
 return load
}
