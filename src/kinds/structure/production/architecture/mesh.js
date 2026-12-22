import {BufferAttribute,BufferGeometry,CylinderGeometry,IcosahedronGeometry,Vector3} from 'three';
import {linearColor} from '../../glb.js';
import {packGlb} from '../../static-container.js';
import {wallMesh} from '../wall-mesh.js';
import {formMesh} from './form-mesh.js';
import {partsMesh} from './surfaces/parts-mesh.js';
import {layUV} from './surfaces/finish.js';
import {SURFACES,factor} from './surfaces/library.js';
// A closed prism whose cross-section narrows towards the top: a triangle when
// taper is 0 (gable ends, hip faces), a trapezoid otherwise (gambrel and
// mansard faces). apex shifts the top edge sideways as a fraction of the width.
export function taperGeometry(w,h,d,taper=0,apex=0){
 if(![w,h,d,taper,apex].every(Number.isFinite)||taper<0||taper>=1||Math.abs(apex)>.5||Math.abs(apex)+taper/2>.5+1e-9)throw Error('Invalid tapered module');
 const top=taper*w/2,ax=apex*w,cap=taper>0?[[-w/2,-h/2],[w/2,-h/2],[ax+top,h/2],[ax-top,h/2]]:[[-w/2,-h/2],[w/2,-h/2],[ax,h/2]];
 const ring=z=>cap.map(([x,y])=>[x,y,z]),front=ring(d/2),back=ring(-d/2),faces=[front,back.slice().reverse()];
 for(let i=0;i<cap.length;i++){const j=(i+1)%cap.length;faces.push([back[i],back[j],front[j],front[i]])}
 const centre=[cap.reduce((a,p)=>a+p[0],0)/cap.length,cap.reduce((a,p)=>a+p[1],0)/cap.length,0];
 const pos=[],nor=[],uv=[],idx=[];
 for(let f of faces){
  const e1=f[1].map((v,i)=>v-f[0][i]),e2=f[2].map((v,i)=>v-f[0][i]);
  let n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
  const mid=[0,1,2].map(k=>f.reduce((a,p)=>a+p[k],0)/f.length);
  if(n.reduce((a,v,k)=>a+v*(mid[k]-centre[k]),0)<0){f=f.slice().reverse();n=n.map(v=>-v)}
  const len=Math.hypot(...n)||1,base=pos.length/3,flat=Math.abs(n[2])>Math.abs(n[0])?[0,1]:[2,1];
  for(const p of f){pos.push(...p);nor.push(...n.map(v=>v/len));uv.push(p[flat[0]]+.5,p[flat[1]]+.5)}
  for(let i=1;i<f.length-1;i++)idx.push(base,base+i,base+i+1);
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(nor),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
 g.setIndex(new BufferAttribute(new Uint16Array(idx),1));
 return g;
}
// Flat slab with any convex outline (x,z points in the module's own frame),
// extruded over the module height. Roads, paths and paving use it so strips
// meet at mitred bends without overlaps or gaps.
// lift (optional) raises each outline point's column by its own amount, so a
// slab can follow a slope while keeping its thickness: h = thickness + max lift.
export function prismGeometry(points,w,h,d,lift=null){
 if(!Array.isArray(points)||points.length<3||points.length>12||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>w/2+1e-4||Math.abs(p[1])>d/2+1e-4))throw Error('Invalid prism outline');
 if(lift!==null&&(!Array.isArray(lift)||lift.length!==points.length||lift.some(v=>!Number.isFinite(v)||v<-1e-6||v>=h-.005)))throw Error('Invalid prism lift');
 const up=lift?Math.max(...lift):0,thick=h-up;
 let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1]}
 const order=area<0?points.map((_,i)=>i):points.map((_,i)=>points.length-1-i),ring=order.map(i=>points[i]),rise=order.map(i=>lift?lift[i]:0);
 for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length];if((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>1e-9)throw Error('Prism outline must be convex')}
 if(Math.abs(area)<1e-4)throw Error('Prism outline has no area');
 const top=ring.map(([x,z],i)=>[x,-h/2+rise[i]+thick,z]),bottom=ring.map(([x,z],i)=>[x,-h/2+rise[i],z]),faces=[top,bottom.slice().reverse()];
 for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;faces.push([bottom[i],bottom[j],top[j],top[i]])}
 const centre=[0,0,0].map((_,k)=>top.reduce((a,p)=>a+p[k],0)/top.length);centre[1]=0;
 const pos=[],nor=[],uv=[],idx=[];
 for(let f of faces){
  const e1=f[1].map((v,i)=>v-f[0][i]),e2=f[2].map((v,i)=>v-f[0][i]);
  let n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
  const mid=[0,1,2].map(k=>f.reduce((a,p)=>a+p[k],0)/f.length);
  // Top faces point up and bottom faces down even when a steep lift drops the
  // top below the centre; walls face away from the middle.
  const side=f===faces[0]?n[1]:f===faces[1]?-n[1]:n[0]*(mid[0]-centre[0])+n[2]*(mid[2]-centre[2]);
  if(side<0){f=f.slice().reverse();n=n.map(v=>-v)}
  const len=Math.hypot(...n)||1,base=pos.length/3,flat=Math.abs(n[1])>.5?[0,2]:Math.abs(n[0])>Math.abs(n[2])?[2,1]:[0,1];
  for(const p of f){pos.push(...p);nor.push(...n.map(v=>v/len));uv.push(p[flat[0]]+.5,p[flat[1]]+.5)}
  for(let i=1;i<f.length-1;i++)idx.push(base,base+i,base+i+1);
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(nor),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
 g.setIndex(new BufferAttribute(new Uint16Array(idx),1));
 return g;
}
// Closed ground tile: a smooth height grid on top, skirt walls that follow its
// edges down to a flat base, and a base fanned to every edge vertex so the solid
// stays sealed. heights holds (cells+1)^2 values relative to the module centre.
// Coarser LODs sample every 2nd and 4th grid line.
export function heightfieldGeometry(heights,cells,w,h,d,lod=0){
 if(!Number.isInteger(cells)||cells<4||cells>16||cells%4||!Array.isArray(heights)&&!ArrayBuffer.isView(heights)||heights.length!==(cells+1)**2||![...heights].every(v=>Number.isFinite(v)&&v<=h/2+1e-4&&v>=-h/2+.1))throw Error('Invalid heightfield');
 const step=[1,2,4][lod]??1,m=cells/step,n=m+1,at=(i,j)=>heights[(j*step)*(cells+1)+i*step],X=i=>-w/2+w*i/m,Z=j=>-d/2+d*j/m,base=-h/2;
 const pos=[],nor=[],uv=[],idx=[];
 // Top: shared vertices with smooth normals from neighbouring heights.
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const y=at(i,j),dx=(at(Math.min(m,i+1),j)-at(Math.max(0,i-1),j))/(X(Math.min(m,i+1))-X(Math.max(0,i-1))),dz=(at(i,Math.min(m,j+1))-at(i,Math.max(0,j-1)))/(Z(Math.min(m,j+1))-Z(Math.max(0,j-1)));
  const l=Math.hypot(dx,1,dz);pos.push(X(i),y,Z(j));nor.push(-dx/l,1/l,-dz/l);uv.push(X(i)/4,Z(j)/4);
 }
 for(let j=0;j<m;j++)for(let i=0;i<m;i++){const k=j*n+i;idx.push(k,k+n,k+1,k+1,k+n,k+n+1)}
 const flat=(quad,normal)=>{const b=pos.length/3;for(const p of quad){pos.push(...p);nor.push(...normal);uv.push((p[0]+p[2])/4,p[1]/4)}idx.push(b,b+1,b+2,b,b+2,b+3)};
 // Skirts, wound outward: walk each edge so the outside is on the right.
 const edges=[[i=>[X(i),Z(0),at(i,0)],[0,0,-1]],[i=>[X(m-i),Z(m),at(m-i,m)],[0,0,1]],[i=>[X(0),Z(m-i),at(0,m-i)],[-1,0,0]],[i=>[X(m),Z(i),at(m,i)],[1,0,0]]];
 const ring=[];
 for(const [p,normal] of edges)for(let i=0;i<m;i++){
  const [x0,z0,y0]=p(i),[x1,z1,y1]=p(i+1);
  const q=[[x0,base,z0],[x1,base,z1],[x1,y1,z1],[x0,y0,z0]],e1=[x1-x0,0,z1-z0],e2=[0,1,0],c=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
  flat(c[0]*normal[0]+c[2]*normal[2]>0?q:q.slice().reverse(),normal);
 }
 // Base: a fan from the centre to every boundary vertex, facing down.
 for(let i=0;i<=m;i++)ring.push([X(i),Z(0)]);for(let j=1;j<=m;j++)ring.push([X(m),Z(j)]);for(let i=m-1;i>=0;i--)ring.push([X(i),Z(m)]);for(let j=m-1;j>0;j--)ring.push([X(0),Z(j)]);
 const c0=pos.length/3;pos.push(0,base,0);nor.push(0,-1,0);uv.push(0,0);
 for(const [x,z] of ring){pos.push(x,base,z);nor.push(0,-1,0);uv.push(x/4,z/4)}
 for(let i=0;i<ring.length;i++){const a=c0+1+i,b=c0+1+(i+1)%ring.length;idx.push(c0,a,b)}
 // Orient every triangle outward from the tile's middle; the top is always up.
 const P=k=>[pos[k*3],pos[k*3+1],pos[k*3+2]],topCount=m*m*6;
 for(let t=0;t<idx.length;t+=3){
  const [a,b,c]=[P(idx[t]),P(idx[t+1]),P(idx[t+2])],e1=b.map((v,i)=>v-a[i]),e2=c.map((v,i)=>v-a[i]),nx=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
  const mid=[0,1,2].map(k=>(a[k]+b[k]+c[k])/3),outward=t<topCount?nx[1]>0:t>=idx.length-ring.length*3?nx[1]<0:nx[0]*mid[0]+nx[2]*mid[2]>0;
  if(!outward)[idx[t+1],idx[t+2]]=[idx[t+2],idx[t+1]];
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(new Float32Array(pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(nor),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
 g.setIndex(new BufferAttribute(new Uint16Array(idx),1));
 return g;
}
// Faceted closed crown or bush: a low-poly icosphere stretched to the module
// size. Flat facets suit the stylised look and keep every LOD a sealed solid.
export function blobGeometry(w,h,d,lod=0){
 // Small pieces (flowers, fruit) read the same with the coarse mesh.
 const src=new IcosahedronGeometry(.5,lod<2&&Math.max(w,h,d)>=.45?1:0);src.scale(w,h,d);
 const pos=src.attributes.position,n=pos.count,nor=new Float32Array(n*3),a=new Vector3(),b=new Vector3(),c=new Vector3();
 for(let i=0;i<n;i+=3){
  a.fromBufferAttribute(pos,i);b.fromBufferAttribute(pos,i+1);c.fromBufferAttribute(pos,i+2);
  const f=c.clone().sub(b).cross(a.clone().sub(b)).normalize();
  for(let k=0;k<3;k++)f.toArray(nor,(i+k)*3);
 }
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(new Float32Array(pos.array),3));g.setAttribute('normal',new BufferAttribute(nor,3));
 g.setAttribute('uv',new BufferAttribute(new Float32Array(src.attributes.uv.array),2));
 g.setIndex(new BufferAttribute(Uint16Array.from({length:n},(_,i)=>i),1));src.dispose();
 return g;
}
// A module that wears painted surfaces. Patterns come from the pictures, so
// walls and roof planes are plain solids with texture coordinates in metres.
function finished(row,palette,lod,state){
 const [w,h,d]=row.size,shape=row.shape??'box',names=['mat_ext','mat_int','mat_trim'];let m;
 if(shape==='form'){const f=row.form;m=f.kind==='parts'?partsMesh(row.size,f,lod):formMesh(row.size,f.kind==='courses'&&!f.round?{...f,n:1,lap:.004,even:true}:f,lod)}
 else if(shape==='box')m=partsMesh(row.size,{parts:[{p:'prism',pts:[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],z:[-d/2,d/2]}]});
 else{
  let g;
  if(shape==='taper')g=taperGeometry(w,h,d,row.taper??0,row.apex??0);
  else if(shape==='cone'){g=new CylinderGeometry(0,.5,h,[14,8,5][lod],1,false);g.scale(w,1,d)}
  else if(shape==='round'){g=new CylinderGeometry(.5,.5,h,[14,8,6][lod],1,false);g.scale(w,1,d)}
  else if(shape==='blob')g=blobGeometry(w,h,d,lod);
  else throw Error('No painted surface for '+shape);
  m={pos:[...g.attributes.position.array],nor:[...g.attributes.normal.array],slots:[[...g.index.array],[],[]]};g.dispose();
 }
 const doc={asset:{version:'2.0',generator:'MAZAT architecture CC0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'module',mesh:0}],meshes:[{primitives:[]}],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 const chunks=[];let length=0,triangles=0;
 const append=(arr,type,num,target,box)=>{const data=new Uint8Array(arr.buffer),v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target})-1;chunks.push(data);length+=data.length;const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad}
  const a={bufferView:v,componentType:arr instanceof Uint16Array?5123:5126,count:arr.length/num,type};if(box){a.min=[0,1,2].map(k=>Math.min(...arr.filter((_,i)=>i%3===k)));a.max=[0,1,2].map(k=>Math.max(...arr.filter((_,i)=>i%3===k)))}return doc.accessors.push(a)-1};
 // Slots that wear the same surface and colour become one primitive.
 const groups=new Map();
 for(const [i,list] of m.slots.entries())if(list.length){
  const slot=names[i],surface=typeof row.finish==='string'?row.finish:row.finish[slot]??row.finish.mat_ext,name=typeof row.finish==='string'&&shape!=='form'?'mat_ext':slot,k=surface+'/'+palette[name];
  if(!groups.has(k))groups.set(k,{surface,name,list:[]});groups.get(k).list.push(...list);
 }
 for(const {surface,name,list} of groups.values()){
  const uv=layUV(m.pos,m.nor,list,surface,row),ids=[...uv.keys()],to=new Map(ids.map((k,i)=>[k,i])),pick=a=>new Float32Array(ids.flatMap(k=>[a[k*3],a[k*3+1],a[k*3+2]]));
  const attributes={POSITION:append(pick(m.pos),'VEC3',3,34962,true),NORMAL:append(pick(m.nor),'VEC3',3,34962),TEXCOORD_0:append(new Float32Array(ids.flatMap(k=>uv.get(k))),'VEC2',2,34962)};
  const s=SURFACES[surface],tint=factor(surface,linearColor(palette[name])).map(v=>v*(state==='damaged'?.76:1));
  const material=doc.materials.push({name,extras:{surface},pbrMetallicRoughness:{baseColorFactor:[...tint,1],metallicFactor:surface==='iron'?.6:0,roughnessFactor:s.rough},...(s.glow?{emissiveFactor:[1,.62,.2]}:{})})-1;
  doc.meshes[0].primitives.push({attributes,indices:append(new Uint16Array(list.map(k=>to.get(k))),'SCALAR',1,34963),material});triangles+=list.length/3;
 }
 return {bytes:packGlb(doc,chunks,length),triangles,bounds:row.size.slice()};
}
// Closed polygon column with actual circular-ish cross-section; box modules use
// tested wall grid. No runtime fracture is precomputed.
export function architectureMesh(row,palette,lod=0,state='intact'){
 const shape=row.shape??'box';
 if(row.finish)return finished(row,palette,lod,state);
 if(shape==='box')return wallMesh({...row,id:'module'},palette,{lod,state,name:'module'});
 const [w,h,d]=row.size,taper=shape==='taper';
 let g,parts=null;
 if(shape==='form'){
  const m=formMesh(row.size,row.form,lod);g=new BufferGeometry();
  for(const [name,list,n] of [['position',m.pos,3],['normal',m.nor,3],['uv',m.uv,2]])g.setAttribute(name,new BufferAttribute(new Float32Array(list),n));
  g.setIndex(new BufferAttribute(new Uint16Array(m.slots.flat()),1));parts=m.slots;
 }else if(taper)g=taperGeometry(w,h,d,row.taper??0,row.apex??0);
 else if(shape==='cone'){g=new CylinderGeometry(0,.5,h,[10,7,5][lod],1,false);g.scale(w,1,d)}
 else if(shape==='blob')g=blobGeometry(w,h,d,lod);
 else if(shape==='prism')g=prismGeometry(row.points,w,h,d,row.lift??null);
 else if(shape==='heightfield')g=heightfieldGeometry(row.heights,row.cells,w,h,d,lod);
 else if(shape==='round'){g=new CylinderGeometry(.5,.5,h,[12,8,6][lod],1,false);g.scale(w,1,d)}
 else throw Error('Unknown module shape');
 const slot=shape==='round'?'mat_trim':'mat_ext';
 const doc={asset:{version:'2.0',generator:'MAZAT architecture CC0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'module',mesh:0}],meshes:[{primitives:[]}],materials:[{name:slot,pbrMetallicRoughness:{baseColorFactor:[...linearColor(palette[slot]).map(v=>v*(state==='damaged'?.76:1)),1],metallicFactor:row.material==='steel'?.75:0,roughnessFactor:.65}}],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 const chunks=[];let length=0;
 function append(arr,type,size,target){const data=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target})-1;chunks.push(data);length+=data.length;const a={bufferView:v,componentType:arr instanceof Uint16Array?5123:5126,count:arr.length/size,type};if(type==='VEC3'&&v===0){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){a.min[i%3]=Math.min(a.min[i%3],arr[i]);a.max[i%3]=Math.max(a.max[i%3],arr[i])}}return doc.accessors.push(a)-1}
 const attributes={POSITION:append(g.attributes.position.array,'VEC3',3,34962),NORMAL:append(g.attributes.normal.array,'VEC3',3,34962),TEXCOORD_0:append(g.attributes.uv.array,'VEC2',2,34962)},indices=append(g.index.array,'SCALAR',1,34963),triangles=g.index.count/3;
 const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad}doc.meshes[0].primitives.push({attributes,indices,material:0});
 if(parts){
  // One shared index buffer, one colour slot per span of it.
  const all=doc.accessors[indices],base=doc.materials[0],used=parts.map((p,i)=>({i,count:p.length})).filter(p=>p.count),names=['mat_ext','mat_int','mat_trim'];let at=0;
  doc.accessors.splice(indices,1);doc.meshes[0].primitives=[];doc.materials=[];
  for(const {i,count} of used){
   const material=doc.materials.push({...base,name:names[i],pbrMetallicRoughness:{...base.pbrMetallicRoughness,baseColorFactor:[...linearColor(palette[names[i]]).map(v=>v*(state==='damaged'?.76:1)),1]}})-1;
   doc.meshes[0].primitives.push({attributes,indices:doc.accessors.push({...all,byteOffset:at*2,count})-1,material});at+=count;
  }
 }
 g.dispose();return {bytes:packGlb(doc,chunks,length),triangles,bounds:row.size.slice()};
}
