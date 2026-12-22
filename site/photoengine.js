function startGPU(){renderer=new T.WebGLRenderer({canvas:$('scene'),antialias:true});scene=new T.Scene();camera=new T.PerspectiveCamera(66,1,.12,480);scene.background=new T.Color(0xabcfe3);scene.fog=new T.FogExp2(0xcfe0e6,.004);
scene.add(new T.HemisphereLight(0xfff3dc,0xb6c6d7,1.9));let sun=new T.DirectionalLight(0xffe5bc,2);sun.position.set(-60,90,40);scene.add(sun);
let load=photoScene(T,scene,buildings,roads);let bins=new Map();let verts=[],cols=[],uv=[],colors={};
function tri(a,b,c,col,u=[0,0],v=[0,0],w=[0,0]){let rgb=colors[col]||(colors[col]=new T.Color(col).toArray());let key=Math.floor(a[0]/100)+","+Math.floor(a[2]/100);if(!bins.has(key))bins.set(key,[[],[],[]]);[verts,cols,uv]=bins.get(key);verts.push(...a,...b,...c);cols.push(...rgb,...rgb,...rgb);uv.push(...u,...v,...w)}
function quad(a,b,c,d,col,w=0,h=0){tri(a,b,c,col,[0,0],[w,0],[w,h]);tri(a,c,d,col,[0,0],[w,h],[0,h])}
function flush(tex){let mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:tex||null});for(let [verts,cols,uv] of bins.values()){let geo=new T.BufferGeometry();for(let [id,arr,size] of [['position',verts,3],['color',cols,3],['uv',uv,2]])geo.setAttribute(id,new T.Float32BufferAttribute(arr,size));geo.computeVertexNormals();scene.add(new T.Mesh(geo,mat))}bins.clear()}
quad([-2400,-.1,-2500],[-2400,-.1,1400],[1500,-.1,1400],[1500,-.1,-2500],0x97af8b);
function strip(a,b,width,y,col){let d=len(a,b);if(!d)return;let x=(b[1]-a[1])*width/d,z=(a[0]-b[0])*width/d;quad([a[0]+x,y,a[1]+z],[b[0]+x,y,b[1]+z],[b[0]-x,y,b[1]-z],[a[0]-x,y,a[1]-z],col,d/4,width/2)}
flush();for(let layer=0;layer<3;layer++){for(let [p,t] of roads){let foot=/path|steps|foot|cycle|pedestrian/.test(t),w=foot?1:t==='service'?2.6:5.3;for(let i=1;i<p.length;i++){let a=p[i-1],b=p[i];if(layer===0){strip(a,b,w+2,0,0xf7f7f7);if(foot)strip(a,b,w,.016,0xeeeeee)}if(layer===1&&!foot)strip(a,b,w,.04,0xb4b4b4);if(layer===2&&w>4)strip(a,b,.055,.06,0xe1b972)}}flush(layer===0?load('slab'):layer===1?load('road'):null)}
for(let b of buildings){let [p,h,f,n]=b;let area=Math.abs(p.reduce((v,[x,z],i)=>v+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0))/2;
b[4]=parseFloat(h)||parseFloat(f)*3.4||(n?18:area<65?4:area<210?9:area<750?12:16);
b[4]=({149:17.9,23:10,40:9.9,17:9.9})[buildings.indexOf(b)]||b[4];let shape=p.map(([x,z])=>new T.Vector2(x,z));for(let face of T.ShapeUtils.triangulateShape(shape,[])){let v=face.map(i=>[p[i][0],b[4],p[i][1]]);if((v[1][2]-v[0][2])*(v[2][0]-v[0][0])<(v[1][0]-v[0][0])*(v[2][2]-v[0][2]))v.reverse();tri(...v,0xa19c94)}}
flush();
let tex=document.createElement('canvas');tex.width=256;tex.height=256;let ctx=tex.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);ctx.fillStyle='#00000012';for(let i=0;i<256;i+=9)ctx.fillRect(0,i,256,1);ctx.fillStyle='#0004';ctx.fillRect(57,38,148,190);ctx.fillStyle='#f6e7ca';ctx.fillRect(52,34,144,187);let grad=ctx.createLinearGradient(0,40,0,210);grad.addColorStop(0,'#9cbacc');grad.addColorStop(1,'#334e68');ctx.fillStyle=grad;ctx.fillRect(61,43,126,167);ctx.fillStyle='#e7dfcf';ctx.fillRect(121,43,5,167);ctx.fillRect(61,111,126,6);ctx.fillRect(43,213,163,10);ctx.fillRect(0,0,256,6);let texture=new T.CanvasTexture(tex);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
buildings.forEach(([p,_,f,n,h],j)=>{let color=n?0xffedd4:[0xc28b73,0xd8b19c,0xc19c85,0xf3dcca,0xb77866,0xd9bf9a][j%6];p.forEach(([x,z],i)=>{if((j===149&&i>=35&&i%2===1)||(j===23||j===40)&&i===3||j===17&&i===9)return;let [u,v]=p[(i+1)%p.length];quad([x,0,z],[u,0,v],[u,h,v],[x,h,z],color,Math.max(1,Math.round(Math.hypot(u-x,v-z)/3.3)),Math.round(h/3.3))})});flush(texture);
function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio,1.35,Math.sqrt(540000/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}resize();onresize=resize;ready=true;}
function simple(x,z,a){
 let el=$('scene'),c=el.getContext('2d'),w=el.width,h=el.height;
 let sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#73accf');sky.addColorStop(.5,'#e9eee9');sky.addColorStop(.501,'#9caa94');sky.addColorStop(1,'#4f6358');c.fillStyle=mode===2?'#899f87':sky;c.fillRect(0,0,w,h);
 let sn=Math.sin(a),cs=Math.cos(a),f=Math.min(h,w*1.1),mid=h*.5+pitch*f;
 function view([u,v]){return [(u-x)*cs+(v-z)*sn,(u-x)*sn-(v-z)*cs]}
 function project([u,d],y){return mode===2?[w/2+u*3,h/2-d*3]:[w/2+u*f/d,mid+(1.75-y)*f/d]}
 function draw(pts,col){c.beginPath();pts.forEach(([u,v])=>c.lineTo(u,v));c.closePath();c.fillStyle=col;c.fill()}
 function clip(b,e){if(b[1]<.2&&e[1]<.2)return false;if(b[1]<.2||e[1]<.2){let [l,r]=b[1]<.2?[b,e]:[e,b];l[0]+=(r[0]-l[0])*(.2-l[1])/(r[1]-l[1]);l[1]=.2}return true}
 for(let [p] of roads)for(let i=1;i<p.length;i++){
 let b=view(p[i-1]),e=view(p[i]);if(mode===1&&!clip(b,e))continue;
 let dx=e[0]-b[0],dy=e[1]-b[1],l=Math.hypot(dx,dy)||1;
 for(let size of [6,4.6,.08]){
 let q=(p,s)=>project([p[0]+s*dy/l*size,Math.max(mode===1?.1:-5000,p[1]-s*dx/l*size)],0);
 draw([q(b,1),q(e,1),q(e,-1),q(b,-1)],size===6?'#ddcfb6':size>1?'#676e73':'#f0c266')}
 }
 let walls=[];
 buildings.forEach(([p,ht,fl,n,H],j)=>{
 if(Math.hypot(p[0][0]-x,p[0][1]-z)>350)return;
 let v=p.map(view);if(mode===2){draw(v.map(q=>project(q,0)),'#e0cfb6');return}
 v.forEach((q,i)=>{let b=q.slice(),e=v[(i+1)%v.length].slice();if(!clip(b,e))return;
 walls.push([(b[1]+e[1])/2,b,e,H||parseFloat(ht)||parseFloat(fl)*3.4||10,j])})});
 for(let [d,b,e,y,j] of walls.sort((a,b)=>b[0]-a[0])){
 function rect(b,e,l,u,col){draw([project(b,l),project(e,l),project(e,u),project(b,u)],col)}
 rect(b,e,0,y,['#bd8770','#ebd7bc','#9d6757','#c4a68a'][j%4]);rect(b,e,y-.3,y,'#efe4cf');
 if(d>85)continue;
 let count=Math.min(40,Math.floor(len(b,e)/3)),q=t=>[b[0]+(e[0]-b[0])*t/count,b[1]+(e[1]-b[1])*t/count];
 for(let i=0;i<count;i++)for(let l=.8;l+2<y;l+=3.3)rect(q(i+.22),q(i+.78),l,l+1.9,'#415868')
 }
 if($('pin'))$('pin').hidden=true
}

