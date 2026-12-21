import {BufferAttribute,BufferGeometry,CylinderGeometry,IcosahedronGeometry,Vector3} from 'three';
import {linearColor} from '../../glb.js';
import {packGlb} from '../../static-container.js';
import {wallMesh} from '../wall-mesh.js';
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
export function prismGeometry(points,w,h,d){
 if(!Array.isArray(points)||points.length<3||points.length>12||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>w/2+1e-4||Math.abs(p[1])>d/2+1e-4))throw Error('Invalid prism outline');
 let area=0;for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1]}
 const ring=area<0?points:points.slice().reverse();
 for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length];if((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>1e-9)throw Error('Prism outline must be convex')}
 if(Math.abs(area)<1e-4)throw Error('Prism outline has no area');
 const top=ring.map(([x,z])=>[x,h/2,z]),bottom=ring.map(([x,z])=>[x,-h/2,z]),faces=[top,bottom.slice().reverse()];
 for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;faces.push([bottom[i],bottom[j],top[j],top[i]])}
 const centre=[0,0,0].map((_,k)=>top.reduce((a,p)=>a+p[k],0)/top.length);centre[1]=0;
 const pos=[],nor=[],uv=[],idx=[];
 for(let f of faces){
  const e1=f[1].map((v,i)=>v-f[0][i]),e2=f[2].map((v,i)=>v-f[0][i]);
  let n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
  const mid=[0,1,2].map(k=>f.reduce((a,p)=>a+p[k],0)/f.length);
  if(n.reduce((a,v,k)=>a+v*(mid[k]-centre[k]),0)<0){f=f.slice().reverse();n=n.map(v=>-v)}
  const len=Math.hypot(...n)||1,base=pos.length/3,flat=Math.abs(n[1])>.5?[0,2]:Math.abs(n[0])>Math.abs(n[2])?[2,1]:[0,1];
  for(const p of f){pos.push(...p);nor.push(...n.map(v=>v/len));uv.push(p[flat[0]]+.5,p[flat[1]]+.5)}
  for(let i=1;i<f.length-1;i++)idx.push(base,base+i,base+i+1);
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
// Closed polygon column with actual circular-ish cross-section; box modules use
// tested wall grid. No runtime fracture is precomputed.
export function architectureMesh(row,palette,lod=0,state='intact'){
 const shape=row.shape??'box';
 if(shape==='box')return wallMesh({...row,id:'module'},palette,{lod,state,name:'module'});
 const [w,h,d]=row.size,taper=shape==='taper';
 let g;
 if(taper)g=taperGeometry(w,h,d,row.taper??0,row.apex??0);
 else if(shape==='cone'){g=new CylinderGeometry(0,.5,h,[10,7,5][lod],1,false);g.scale(w,1,d)}
 else if(shape==='blob')g=blobGeometry(w,h,d,lod);
 else if(shape==='prism')g=prismGeometry(row.points,w,h,d);
 else if(shape==='round'){g=new CylinderGeometry(.5,.5,h,[12,8,6][lod],1,false);g.scale(w,1,d)}
 else throw Error('Unknown module shape');
 const slot=shape==='round'?'mat_trim':'mat_ext';
 const doc={asset:{version:'2.0',generator:'MAZAT architecture CC0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'module',mesh:0}],meshes:[{primitives:[]}],materials:[{name:slot,pbrMetallicRoughness:{baseColorFactor:[...linearColor(palette[slot]).map(v=>v*(state==='damaged'?.76:1)),1],metallicFactor:row.material==='steel'?.75:0,roughnessFactor:.65}}],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 const chunks=[];let length=0;
 function append(arr,type,size,target){const data=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target})-1;chunks.push(data);length+=data.length;const a={bufferView:v,componentType:arr instanceof Uint16Array?5123:5126,count:arr.length/size,type};if(type==='VEC3'&&v===0){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){a.min[i%3]=Math.min(a.min[i%3],arr[i]);a.max[i%3]=Math.max(a.max[i%3],arr[i])}}return doc.accessors.push(a)-1}
 const attributes={POSITION:append(g.attributes.position.array,'VEC3',3,34962),NORMAL:append(g.attributes.normal.array,'VEC3',3,34962),TEXCOORD_0:append(g.attributes.uv.array,'VEC2',2,34962)},indices=append(g.index.array,'SCALAR',1,34963),triangles=g.index.count/3;
 const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad}doc.meshes[0].primitives.push({attributes,indices,material:0});g.dispose();return {bytes:packGlb(doc,chunks,length),triangles,bounds:row.size.slice()};
}
