import {packGlb} from '../static-container.js';
import {linearColor} from '../glb.js';
// Indexed closed grid. Front/back and edge grids share identical positions;
// UV discontinuities use separate vertices, without introducing open edges.
const slots=['mat_ext','mat_int','mat_trim','mat_glass'];
const spacing=(n,joint=0)=>{const a=[0];for(let i=1;i<n;i++){if(joint)a.push((i-joint)/n,(i+joint)/n);else a.push(i/n)}a.push(1);return a};
function patternGrid(pattern,lod,w,h){
 if(lod===2||pattern==='plain'||pattern==='glass')return {xs:[0,1],ys:[0,1],color:()=>pattern==='glass'?3:pattern==='plain'?2:0,rib:0};
 const scale=lod===0?1:.45;
 if(pattern==='brick'||pattern==='brick_alt'||pattern==='stone'){
  const nx=Math.max(2,Math.min(8,Math.round(w*(pattern==='stone'?2:3)*scale))),ny=Math.max(2,Math.min(6,Math.round(h*(pattern==='stone'?1.8:2.7)*scale)));
  const xs=spacing(nx,.075),ys=spacing(ny,.07);
  return {xs,ys,rib:0,color:(u,v)=>{
   const x=u*nx,y=v*ny,row=Math.floor(y),nearest=Math.round(x);
   const mortar=Math.abs(y-Math.round(y))<.075||(Math.abs(x-nearest)<.08&&((nearest+row)%2===0||pattern==='brick_alt'&&row%3===0));
   return mortar?2:((Math.floor((x+row%2)/2)+row*3)%5===0?1:0);
  }};
 }
 const vertical=pattern==='vertical'||pattern==='rib',horizontal=pattern==='horizontal',n=Math.max(2,Math.min(12,Math.round((vertical?w:h)*4*scale)));
 if(vertical||horizontal){
  const axis=spacing(n,pattern==='rib'?0:.075);
  return {xs:vertical?axis:[0,.5,1],ys:horizontal?axis:[0,.5,1],rib:pattern==='rib'?.009:0,
   color:(u,v)=>{const t=(vertical?u:v)*n;return pattern==='rib'?(Math.floor(t)%2?1:0):Math.abs(t-Math.round(t))<.08?2:Math.floor(t)%3===1?1:0}};
 }
 return {xs:spacing(lod?2:Math.max(2,Math.min(4,Math.ceil(w))),.025),ys:spacing(lod?2:Math.max(2,Math.min(3,Math.ceil(h))),.025),rib:0,
  color:(u,v)=>{const nx=lod?2:Math.max(2,Math.min(4,Math.ceil(w))),ny=lod?2:Math.max(2,Math.min(3,Math.ceil(h)));
   return Math.abs(u*nx-Math.round(u*nx))<.028||Math.abs(v*ny-Math.round(v*ny))<.028?2:Math.floor(u*nx+v*ny)%3===1?1:0}};
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export function wallMesh(row,palette,{lod=0,state='intact',name=row.id}={}){
 const [w,h,d]=row.size,pattern=row.pattern,grid=patternGrid(pattern,lod,w,h),{xs,ys}=grid;
 const groups=slots.map(()=>({p:[],n:[],uv:[],ix:[],lookup:new Map()}));
 const pos=(u,v,z)=>[(u-.5)*w,(v-.5)*h,z*d*.5+(grid.rib?grid.rib*Math.cos(Math.PI*xs.indexOf(u)):0)];
 const uv=(p,axis)=>axis===2?[p[0]/w+.5,p[1]/h+.5]:axis===1?[p[0]/w+.5,p[2]/d+.5]:[p[2]/d+.5,p[1]/h+.5];
 function quad(points,slot,axis,reverse=false){
  if(reverse)points=[points[0],points[3],points[2],points[1]];
  const n=cross(sub(points[1],points[0]),sub(points[2],points[0])),len=Math.hypot(...n),normal=n.map(v=>v/len),g=groups[slot];
  const idx=points.map(p=>{const t=uv(p,axis),k=[...p,...normal,...t].map(v=>Math.round(v*1e7)).join(',');if(!g.lookup.has(k)){g.lookup.set(k,g.p.length/3);g.p.push(...p);g.n.push(...normal);g.uv.push(...t)}return g.lookup.get(k)});
  g.ix.push(idx[0],idx[1],idx[2],idx[0],idx[2],idx[3]);
 }
 for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++){
  const a=xs[i],b=xs[i+1],c=ys[j],e=ys[j+1],slot=grid.color((a+b)/2,(c+e)/2);
  for(const z of [-1,1])quad([pos(a,c,z),pos(b,c,z),pos(b,e,z),pos(a,e,z)],slot,2,z<0);
 }
 const edge=pattern==='glass'?3:pattern==='plain'?2:0;
 for(let i=0;i<xs.length-1;i++)for(const y of [0,1]){
  const a=xs[i],b=xs[i+1];quad([pos(a,y,-1),pos(b,y,-1),pos(b,y,1),pos(a,y,1)],edge,1,y===1);
 }
 for(let j=0;j<ys.length-1;j++)for(const x of [0,1]){
  const a=ys[j],b=ys[j+1];quad([pos(x,a,-1),pos(x,a,1),pos(x,b,1),pos(x,b,-1)],edge,0,x===1);
 }
 const doc={asset:{version:'2.0',generator:'MAZAT wall geometry',extras:{mazat:{kind:'structure',piece:name,state,schemaVersion:1}}},scene:0,scenes:[{nodes:[0]}],nodes:[{name:row.id,mesh:0}],meshes:[{primitives:[]}],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 const chunks=[];let length=0,triangles=0;
 function accessor(arr,type,num,semantic){
  const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad}
  const b=new Uint8Array(arr.buffer),target=semantic==='INDEX'?34963:34962;
  const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:b.length,target})-1;length+=b.length;chunks.push(b);
  const a={bufferView:view,componentType:arr instanceof Uint16Array?5123:5126,count:arr.length/num,type};
  if(semantic==='POSITION'){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){a.min[i%3]=Math.min(a.min[i%3],arr[i]);a.max[i%3]=Math.max(a.max[i%3],arr[i])}}
  return doc.accessors.push(a)-1;
 }
 for(const [slot,g] of groups.entries())if(g.ix.length){
  const glass=slot===3,metal=row.material==='steel',color=linearColor(palette[slots[slot]]);
  const factor=state==='damaged'?.76:1;
  const mat=doc.materials.push({name:slots[slot],pbrMetallicRoughness:{baseColorFactor:[...color.map(v=>v*factor),glass?.32:1],metallicFactor:metal?.72:0,roughnessFactor:glass?.16:metal?.38:.86},...(glass?{alphaMode:'BLEND',doubleSided:true}:{})})-1;
  const attributes={POSITION:accessor(new Float32Array(g.p),'VEC3',3,'POSITION'),NORMAL:accessor(new Float32Array(g.n),'VEC3',3),TEXCOORD_0:accessor(new Float32Array(g.uv),'VEC2',2)};
  const indices=accessor(new Uint16Array(g.ix),'SCALAR',1,'INDEX');doc.meshes[0].primitives.push({attributes,indices,material:mat});triangles+=g.ix.length/3;
 }
 const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad}
 return {bytes:packGlb(doc,chunks,length),triangles,bounds:[w,h,d+grid.rib*2]};
}
