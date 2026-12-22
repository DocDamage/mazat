import {Vector3,Color,Quaternion} from 'three';
import {corners,atlas} from './atlas.js';
import {packGlb} from '../../../../static-container.js';

// One visual-only primitive per owner, expressed in the owner's rest space.
export function surface(row,flip=false){
 const xyz=[],rgb=[],normal=[],uv=[],indices=[];
 const pos=p=>flip?[-p[0],p[1],-p[2]]:p;
 function face(a,b,c,d,colour,slot='grain',tint=1){
  const v=[a,b,c,d].map(pos);
  const n=new Vector3().subVectors(new Vector3(...v[1]),new Vector3(...v[0]))
   .cross(new Vector3().subVectors(new Vector3(...v[2]),new Vector3(...v[0])));
  if(!(n.lengthSq()>1e-16)||!v.flat().every(Number.isFinite))throw Error('Degenerate detail '+row.id);
  n.normalize();
  const color=new Color(colour).multiplyScalar(tint).toArray().map(x=>Math.min(1,x));
  const i=xyz.length/3;
  for(const point of v){xyz.push(...point);normal.push(...n.toArray());rgb.push(...color)}
  indices.push(i,i+1,i+2,i,i+2,i+3);uv.push(...corners(slot));
 }
 function box(x,y,z,w,h,d,c,slot='grain',angle=0){
  if(!(Math.min(w,h,d)>0))throw Error('Invalid detail dimensions '+row.id);
  const s=Math.sin(angle),t=Math.cos(angle);
  const p=(i,j,k)=>[x+(w*i*t-h*j*s)*.5,y+(w*i*s+h*j*t)*.5,z+k*d*.5];
  const a=p(-1,-1,1),b=p(1,-1,1),r=p(1,1,1),e=p(-1,1,1);
  const f=p(-1,-1,-1),g=p(1,-1,-1),h1=p(1,1,-1),j=p(-1,1,-1);
  face(a,b,r,e,c,slot);face(g,f,j,h1,c,slot);
  face(f,a,e,j,c,slot,.9);face(b,g,h1,r,c,slot,.9);
  face(e,r,h1,j,c,slot,1.05);face(f,g,b,a,c,slot,.71);
 }
 function bar(x1,y1,x2,y2,z,t,d,c,slot='grain'){
  box((x1+x2)/2,(y1+y2)/2,z,Math.hypot(x2-x1,y2-y1),t,d,c,slot,Math.atan2(y2-y1,x2-x1));
 }
 return {xyz,normal,uv,rgb,indices,row,face,bar,box};
}
export function outward(row,center){
 const f=new Vector3(0,0,1).applyQuaternion(new Quaternion(...row.rotation));
 return new Vector3(...row.center).sub(new Vector3(...center)).dot(f)<0;
}
export function surfaceGLB(items,patterns=null){
 const {png}=atlas(),parts=[];
 const doc={asset:{version:'2.0',generator:'MAZAT painted-v1'},scene:0,scenes:[{nodes:[]}],
  nodes:[],meshes:[],materials:[{name:'MAZAT painted surfaces',pbrMetallicRoughness:{
   baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.87}}],
  textures:[{source:0}],images:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
 let offset=0;
 function store(bytes,target){
  const size=bytes.byteLength,pad=(4-size%4)%4;
  const index=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:size,...(target?{target}:{})})-1;
  parts.push(new Uint8Array(bytes.buffer,bytes.byteOffset,size),new Uint8Array(pad));
  offset+=size+pad;
  return index;
 }
 if(patterns){
  doc.asset.generator='MAZAT world review';
  doc.materials=[];doc.textures=[];
  for(const [i,[name,image]] of patterns.entries()){
   doc.images.push({name,bufferView:store(image),mimeType:'image/png'});
   doc.textures.push({source:i});
   doc.materials.push({name,pbrMetallicRoughness:{baseColorTexture:{index:i},metallicFactor:name==='metal'?.55:0,roughnessFactor:name==='glass'?.21:.87}});
  }
 }else doc.images.push({name:'Grain_Shingles_Masonry_Lime',bufferView:store(png),mimeType:'image/png'});
 function acc(data,width,bounds=false){
  const index=width===1,b=index?new Uint32Array(data):new Float32Array(data);
  const a={bufferView:store(b,index?34963:34962),componentType:index?5125:5126,
   count:b.length/width,type:index?'SCALAR':'VEC'+width};
  if(bounds){
   a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(x=>-x);
   for(let i=0;i<b.length;i++){
    const k=i%3;a.min[k]=Math.min(a.min[k],b[i]);a.max[k]=Math.max(a.max[k],b[i]);
   }
  }
  return doc.accessors.push(a)-1;
 }
 for(const {row,xyz,normal,uv,rgb,indices,material=0} of items){
  const name='finish_'+row.id;
  const attributes={POSITION:acc(xyz,3,true),NORMAL:acc(normal,3),TEXCOORD_0:acc(uv,2),COLOR_0:acc(rgb,3)};
  const mesh=doc.meshes.push({name,primitives:[{attributes,material:0,indices:acc(indices,1)}]})-1;
  doc.scenes[0].nodes.push(doc.nodes.push({name,mesh,translation:row.center,rotation:row.rotation})-1);
 }
 return packGlb(doc,parts,offset);
}
