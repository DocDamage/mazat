import {packGlb} from '../static-container.js';
import {sha256} from '../hash.js';
import {architecture} from './architecture-pieces.js';
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
// UVs, crisp face normals, actual bounded meshes, no Lambert/VRM extensions.
export function architectureGlb(name,state,parts){
 const doc={asset:{version:'2.0',generator:'MAZAT architecture generator',extras:{mazat:{kind:'structure',piece:name,state,schemaVersion:1}}},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 let length=0;const chunks=[],materials=new Map();
 function accessor(array,type,components,semantic){
  const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);let padding=(4-length%4)%4;if(padding){chunks.push(new Uint8Array(padding));length+=padding}
  const v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target:34962})-1;chunks.push(bytes);length+=bytes.length;
  const a={bufferView:v,componentType:5126,count:array.length/components,type};
  if(semantic==='POSITION'){a.min=Array(components).fill(Infinity);a.max=Array(components).fill(-Infinity);for(let i=0;i<array.length;i++){const j=i%components;a.min[j]=Math.min(a.min[j],array[i]);a.max[j]=Math.max(a.max[j],array[i])}}
  return doc.accessors.push(a)-1;
 }
 function material(name){
  if(!materials.has(name)){const glass=name==='mat_glass';materials.set(name,doc.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[.65,.65,.65,glass?.30:1],metallicFactor:0,roughnessFactor:glass?.18:.80},...(glass?{alphaMode:'BLEND',doubleSided:true}:{})})-1)}
  return materials.get(name);
 }
 for(const b of parts){
  const groups=new Map();
  for(const n of normals){
   const axis=n.findIndex(x=>x!==0),u=(axis+1)%3,v=(axis+2)%3,mat=b.exterior&&axis===2&&n[2]===-1?'mat_int':b.mat;
   if(b.faceOnly!==undefined&&(axis!==b.faceOnly||n[axis]<0))continue;
   const g=groups.get(mat)??{pos:[],norm:[],uv:[]};groups.set(mat,g);
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
   for(const j of n[axis]>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]){
    const [x,y]=corners[j],p=[0,0,0];p[axis]=n[axis]*b.size[axis]/2;p[u]=x*b.size[u]/2;p[v]=y*b.size[v]/2;
    g.pos.push(...p);g.norm.push(...n);g.uv.push((x+1)/2,(y+1)/2);
   }
  }
  const primitives=[...groups].map(([mat,g])=>({attributes:{POSITION:accessor(new Float32Array(g.pos),'VEC3',3,'POSITION'),NORMAL:accessor(new Float32Array(g.norm),'VEC3',3),TEXCOORD_0:accessor(new Float32Array(g.uv),'VEC2',2)},material:material(mat)}));
  const mesh=doc.meshes.push({primitives})-1;
  doc.scenes[0].nodes.push(doc.nodes.push({name:b.id,mesh,translation:b.center,extras:{mazat:{role:b.role,chunkId:b.id}}})-1);
 }
 doc.buffers[0].byteLength=length;return packGlb(doc,chunks,length);
}
function split(b){
 const axes=[0,1,2].sort((a,c)=>b.size[c]-b.size[a]),axis=axes[0],other=axes[1],out=[];
 // Thick solids split in 2x2; thin poles/panes split lengthwise. Bounded,
 // irregular deterministic rectangular cut; not physically exact fracture.
 const cuts=b.size[axis]>.7&&b.size[other]>.5?[[0,.43,1],[0,.56,1]]:[[0,.19,.47,.76,1],[0,1]];
 for(let i=0;i<cuts[0].length-1;i++)for(let j=0;j<cuts[1].length-1;j++){
  const c=b.center.slice(),s=b.size.slice();
  for(const [a,k,f] of [[axis,i,cuts[0]],[other,j,cuts[1]]]){c[a]+=b.size[a]*((f[k]+f[k+1])/2-.5);s[a]*=f[k+1]-f[k]}
  out.push({...b,center:c,size:s.map(x=>Math.max(x*.984,x-.004))});
 }return out;
}
function stateParts(def,state){
 const indexed=(parts,fractured)=>parts.map((b,i)=>({...b,id:(fractured?(b.mat==='mat_glass'?'shard_':'chunk_'):b.decor?'detail_':'solid_')+String(i).padStart(2,'0'),role:fractured?(b.mat==='mat_glass'?'shard':'chunk'):b.decor?'detail':'static'}));
 if(state==='intact')return indexed(def.boxes,false);
 const bits=def.boxes.filter(b=>!b.decor).flatMap(split);
 if(state==='fractured')return indexed(bits,true);
 const solid=bits.filter(b=>b.mat!=='mat_glass');
 return indexed(solid.filter((b,i)=>i!==Math.floor(solid.length*.37)&&i!==solid.length-1),false);
}
export async function makeArchitectureLibrary(){
 const kit={cell:[2,3],thickness:.25,pieces:{}},files=new Map();
 for(const [name,def] of Object.entries(architecture)){
  const p={slot:def.slot,health:def.health,license:{author:'Original MAZAT architecture generated for Doc',license:'CC0-1.0',source:'Procedural geometry architecture-pieces.js + architecture-mesh.js'},states:{}};
  for(const state of ['intact','damaged','fractured']){
   const parts=stateParts(def,state),bytes=architectureGlb(name,state,parts),sha=await sha256(bytes),file=sha+'.glb';
   const shape=b=>({id:b.id,center:b.center,size:b.size,material:b.mat});
   const colliders=state==='fractured'?[]:parts.filter(b=>!b.decor&&b.mat!=='mat_glass').map(shape),chunks=state==='fractured'?parts.map(shape):[];
   if(colliders.length>64||chunks.length>64)throw Error('Piece collision/chunk budget '+name);
   files.set(file,bytes);p.states[state]={file,sha256:sha,bytes:bytes.length,colliders,chunks};
  }kit.pieces[name]=p;
 }
 kit.revision=await sha256(new TextEncoder().encode(JSON.stringify(kit)));
 const index={version:1,kits:{architectural_kit:kit}};
 files.set('index.json',new TextEncoder().encode(JSON.stringify(index,null,2)));return {index,files};
}
