// Original procedural starter components in meters. Axis +Y up, exterior +Z.
import {packGlb} from "../../avatar.js";
import {sha256} from "./hash.js";
const B=(center,size,mat="mat_ext")=>({center,size,mat});
const definitions={
 wall_solid:{slot:"edge",health:100,boxes:[B([0,1.5,0],[2,3,.25])]},
 wall_window:{slot:"edge",health:75,boxes:[B([-.77,1.5,0],[.46,3,.25]),B([.77,1.5,0],[.46,3,.25]),B([0,.47,0],[1.08,.94,.25]),B([0,2.7,0],[1.08,.6,.25]),B([0,1.67,0],[1.08,1.46,.025],"mat_glass")]},
 wall_door:{slot:"edge",health:90,boxes:[B([-.78,1.5,0],[.44,3,.25]),B([.78,1.5,0],[.44,3,.25]),B([0,2.65,0],[1.12,.7,.25],"mat_trim")]},
 pillar_corner:{slot:"vertex",health:160,boxes:[B([0,1.5,0],[.35,3,.35],"mat_trim")]},
 floor_slab:{slot:"plane",health:120,boxes:[B([0,-.11,0],[2,.22,2],"mat_int")]},
 roof_panel:{slot:"plane",health:95,boxes:[B([0,.12,0],[2,.24,2],"mat_trim")]}
};
function subdivide(b){
 const a=b.size[1]>=b.size[2]?1:2,c=b.size[0]>=b.size[2]&&a!==0?0:(a===2?0:2);
 const out=[];for(let i=0;i<3;i++)for(let j=0;j<2;j++){
  const af=[0,.27,.61,1],cf=[0,.46,1],center=b.center.slice(),size=b.size.slice();
  for(const [axis,f,k] of [[a,af,i],[c,cf,j]]){center[axis]+=b.size[axis]*((f[k]+f[k+1])/2-.5);size[axis]*=(f[k+1]-f[k])}
  out.push({...b,center,size});
 }return out;
}
function stateBoxes(def,state){
 if(state==="intact")return def.boxes.map((b,i)=>({...b,id:"static_"+i,role:"static"}));
 if(state==="damaged"){
  // Remove discrete portions of masonry; keep openings and original placement.
  const blocks=def.boxes.flatMap(b=>b.mat==="mat_glass"?[]:subdivide(b));
  return blocks.filter((_,i)=>i!==blocks.length-1&&i!==Math.floor(blocks.length*.42)).map((b,i)=>({...b,id:"static_"+i,role:"static",size:b.size.map(x=>x*.982),mat:i%5===0?"mat_trim":b.mat}));
 }
 return def.boxes.flatMap(subdivide).map((b,i)=>({...b,id:(b.mat==="mat_glass"?"shard_":"chunk_")+i,role:b.mat==="mat_glass"?"shard":"chunk",size:b.size.map(x=>x*.975)}));
}
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
// CCW when viewed from outside. Independent face normals preserve crisp anime edges.
function boxData(size){
 const positions=[],ns=[];
 for(const n of normals){
  const axis=n.findIndex(x=>x!==0),u=(axis+1)%3,v=(axis+2)%3;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
    const p=[0,0,0];p[axis]=n[axis]*size[axis]/2;p[u]=a*size[u]/2;p[v]=b*size[v]/2;return p;
  });
  for(const idx of (n[axis]>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])){positions.push(...corners[idx]);ns.push(...n);}
 }
 return [new Float32Array(positions),new Float32Array(ns)];
}
export function makePieceGlb(name,state,boxes){
 const doc={asset:{version:"2.0",generator:"MAZAT procedural starter",extras:{mazat:{kind:"structure",piece:name,state,schemaVersion:1}}},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 const chunks=[],materials=new Map();let length=0;
 const add=(values,type,min,max)=>{
  const bytes=new Uint8Array(values.buffer);const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target:34962})-1;chunks.push(bytes);length+=bytes.length;
  return doc.accessors.push({bufferView:view,componentType:5126,count:values.length/3,type,...(min?{min,max}:{})})-1;
 };
 for(const b of boxes){
  if(!materials.has(b.mat)){const glass=b.mat==="mat_glass";materials.set(b.mat,doc.materials.push({name:b.mat,pbrMetallicRoughness:{baseColorFactor:[.65,.65,.65,glass?.34:1],metallicFactor:0,roughnessFactor:glass?.2:.85},...(glass?{alphaMode:"BLEND",doubleSided:true}:{})})-1)}
  const [p,n]=boxData(b.size),pos=add(p,"VEC3",b.size.map(x=>-x/2),b.size.map(x=>x/2)),normal=add(n,"VEC3");
  const mesh=doc.meshes.push({primitives:[{attributes:{POSITION:pos,NORMAL:normal},material:materials.get(b.mat)}]})-1;
  doc.scenes[0].nodes.push(doc.nodes.push({name:b.id,mesh,translation:b.center,extras:{mazat:{role:b.role,chunkId:b.id}}})-1);
 }return packGlb(doc,chunks,length);
}
export async function makeStarterLibrary(){
 const kit={cell:[2,3],thickness:.25,pieces:{}},files=new Map();
 for(const [name,def] of Object.entries(definitions)){
  const p={slot:def.slot,health:def.health,license:{author:"Original MAZAT starter generated for Doc",license:"CC0-1.0",source:"Procedural box geometry in starter.js"},states:{}};
  for(const state of ["intact","damaged","fractured"]){
   const boxes=stateBoxes(def,state),bytes=makePieceGlb(name,state,boxes),hash=await sha256(bytes),file=hash+".glb";
   files.set(file,bytes);
   const shapes=boxes.map(({id,center,size,mat})=>({id,center,size,material:mat}));
   p.states[state]={file,sha256:hash,bytes:bytes.length,colliders:state==="fractured"?[]:shapes.filter(b=>b.material!=="mat_glass"),chunks:state==="fractured"?shapes:[]};
  }
  kit.pieces[name]=p;
 }
 kit.revision=await sha256(new TextEncoder().encode(JSON.stringify(kit)));
 const index={version:1,kits:{starter_kit:kit}};
 files.set("index.json",new TextEncoder().encode(JSON.stringify(index,null,2)));
 return {index,files};
}
