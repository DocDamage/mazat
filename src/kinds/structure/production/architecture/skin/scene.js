import {Matrix4,Quaternion,Vector3} from 'three';
import {readGlb} from '../../../static-container.js';
import {sha256} from '../../../hash.js';

export const LIMIT=64*1024*1024;
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
const finite=(a,k)=>Array.isArray(a)&&a.length===k&&a.every(Number.isFinite);
function local(n){
 if(n.matrix!==undefined){
  check(finite(n.matrix,16)&&!('translation' in n||'scale' in n||'rotation' in n),'Invalid matrix');
  return new Matrix4().fromArray(n.matrix);
 }
 const t=n.translation??[0,0,0],q=n.rotation??[0,0,0,1],s=n.scale??[1,1,1];
 check(finite(t,3)&&finite(q,4)&&finite(s,3)&&Math.abs(Math.hypot(...q)-1)<.0001,'Invalid TRS');
 return new Matrix4().compose(new Vector3(...t),new Quaternion(...q).normalize(),new Vector3(...s));
}
// Read only triangle positions and indices. No image loads or network requests.
export async function readScene(bytes){
 check(bytes instanceof Uint8Array&&bytes.length>=28&&bytes.length<=LIMIT,'Expected GLB up to 64 MiB');
 const {doc:d,binary:b}=readGlb(bytes);
 const length=d.buffers[0].byteLength;
 check(d.asset?.version==='2.0'&&nonnegative(length)&&length<=b.length&&b.length-length<4,'GLB length or version');
 check(!d.skins?.length&&!d.animations?.length&&!d.extensionsRequired?.length,'Bake animation, skin or compressed extensions first');
 check(!(d.images??[]).some(x=>x.uri!==undefined),'Embed external images first');
 const data=new DataView(b.buffer,b.byteOffset,length);
 function access(id,pos){
  const a=d.accessors?.[id],v=d.bufferViews?.[a?.bufferView];
  check(nonnegative(id)&&v?.buffer===0&&!a.sparse&&!a.normalized&&!v.extensions,'Unsupported accessor');
  const width=pos?12:({5121:1,5123:2,5125:4})[a.componentType];
  check(pos?a.type==='VEC3'&&a.componentType===5126:a.type==='SCALAR'&&width,'Invalid triangle stream');
  const stride=v.byteStride??width,base=v.byteOffset??0,offset=a.byteOffset??0;
  check([stride,base,offset,v.byteLength,a.count].every(nonnegative)&&stride>=width&&stride<=252&&
   a.count>0&&base+v.byteLength<=length&&offset+(a.count-1)*stride+width<=v.byteLength,'Accessor bounds');
  return {count:a.count,get(i){
   check(nonnegative(i)&&i<a.count,'Triangle index out of bounds');
   const k=base+offset+i*stride;
   return pos?new Vector3(data.getFloat32(k,true),data.getFloat32(k+4,true),data.getFloat32(k+8,true)):
    width===1?data.getUint8(k):width===2?data.getUint16(k,true):data.getUint32(k,true);
  }};
 }
 const nodes=[],triangles=[],seen=new Set(),primitives=[];
 function visit(id,parent,path){
  const n=d.nodes?.[id];
  check(nonnegative(id)&&n&&!seen.has(id)&&seen.size<10000&&path.length<96,'Invalid or repeated node');
  check(n.skin===undefined&&!n.weights&&!n.extensions?.EXT_mesh_gpu_instancing,'Bake instanced, rigged or morphed geometry first');
  seen.add(id);
  const world=parent.clone().multiply(local(n)),det=world.determinant();
  check(Number.isFinite(det)&&Math.abs(det)>1e-10,'Singular transform');
  const here=[...path,id];
  nodes.push({path:here,name:n.name??'',world:world.toArray(),mirrored:det<0});
  if(n.mesh!==undefined){
   const mesh=d.meshes?.[n.mesh];
   check(nonnegative(n.mesh)&&mesh?.primitives?.length&&!mesh.weights,'Invalid or morphed mesh');
   for(const p of mesh.primitives){
    check((p.mode??4)===4&&!p.targets&&!p.extensions?.KHR_draco_mesh_compression,'Triangulate and bake mesh');
    const xyz=access(p.attributes.POSITION,true),idx=p.indices===undefined?null:access(p.indices,false);
    const count=idx?.count??xyz.count;
    check(count%3===0&&triangles.length+count/3<=200000,'Maximum 200k input triangles per job');
    const start=triangles.length;
    for(let i=0;i<count;i+=3){
     const points=[i,i+1,i+2].map(j=>xyz.get(idx?idx.get(j):j).applyMatrix4(world));
     check(points.every(p=>p.toArray().every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)),'Nonfinite or excessive coordinates');
     if(det<0)points.reverse();
     triangles.push(points);
    }
    primitives.push({node:id,mesh:n.mesh,start,count:count/3,material:p.material??null,uv:p.attributes.TEXCOORD_0??null});
   }
  }
  for(const c of n.children??[])visit(c,world,here);
 }
 for(const root of d.scenes?.[d.scene??0]?.nodes??[])visit(root,new Matrix4(),[]);
 check(triangles.length,'No triangles in active scene');
 return {triangles,source:{sha256:await sha256(bytes),units:'m',up:'Y',nodes,primitives,
  materials:d.materials??[],textures:d.textures??[],images:d.images??[]}};
}
