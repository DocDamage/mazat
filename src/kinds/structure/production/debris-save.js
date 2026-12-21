import * as T from 'three';
import {validLineage} from '../advanced/secondary-runtime.js';
import {volume,facesFrom} from '../advanced/live-cut.js';
const KINDS=new Set(['stone','concrete','wood','glass','steel']);
const finite=(a,n,max=1e4)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<=max);
function base64(array){
 const b=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);let raw='';
 for(let i=0;i<b.length;i+=16384)raw+=String.fromCharCode(...b.subarray(i,i+16384));
 return btoa(raw)
}
function decode(text,Type,max){
 if(typeof text!=='string'||text.length>Math.ceil(max*Type.BYTES_PER_ELEMENT/3)*4+4)throw Error('Debris buffer cap');
 const str=atob(text);if(str.length%Type.BYTES_PER_ELEMENT||str.length/Type.BYTES_PER_ELEMENT>max)throw Error('Debris buffer length');
 const bytes=Uint8Array.from(str,c=>c.charCodeAt(0));return new Type(bytes.buffer)
}
const cache=new WeakMap(),lowCache=new WeakMap();
const signature=g=>JSON.stringify(g.groups);
function encodeGeometry(g){const attrs=[g.attributes.position,g.attributes.normal,g.attributes.uv,g.index],v=attrs.map(a=>a.version),sig=signature(g),old=cache.get(g);if(old&&old.sig===sig&&attrs.every((a,i)=>a===old.attrs[i]&&v[i]===old.v[i]))return structuredClone(old.value);const value={p:base64(new Float32Array(g.attributes.position.array)),n:base64(new Float32Array(g.attributes.normal.array)),u:base64(new Float32Array(g.attributes.uv.array)),i:base64(new Uint32Array(g.index.array)),groups:g.groups.map(x=>({...x}))};cache.set(g,{attrs,v,sig,value});return structuredClone(value)}
function encodeLow(g){const sig=signature(g),old=lowCache.get(g);if(old&&old.index===g.index&&old.version===g.index.version&&old.sig===sig)return structuredClone(old.value);const value={i:base64(new Uint32Array(g.index.array)),groups:g.groups.map(x=>({...x}))};lowCache.set(g,{index:g.index,version:g.index.version,sig,value});return structuredClone(value)}
function indices(g,d,materials,max){
 const ix=decode(d.i,Uint32Array,max*3);const count=g.attributes.position.count;if(!ix.length||ix.length%3||ix.some(x=>x>=count))throw Error('Invalid debris indices');
 if(!Array.isArray(d.groups)||d.groups.length>64)throw Error('Invalid debris groups');
 let end=0;for(const x of d.groups){if(x.start!==end||!Number.isInteger(x.count)||x.count<=0||x.count%3||x.start+x.count>ix.length||!Number.isInteger(x.materialIndex)||x.materialIndex<0||x.materialIndex>=materials)throw Error('Invalid debris material group');end+=x.count;g.addGroup(x.start,x.count,x.materialIndex)}
 if(end!==ix.length)throw Error('Incomplete debris material groups');g.setIndex(new T.BufferAttribute(ix,1));return ix.length/3
}
function geometry(d,materials,max){
 const g=new T.BufferGeometry();
 try{
  const p=decode(d.p,Float32Array,max*9),n=decode(d.n,Float32Array,max*9),u=decode(d.u,Float32Array,max*6);
  if(p.length<12||p.length%3||n.length!==p.length||u.length!==p.length/3*2||![p,n,u].every(a=>a.every(Number.isFinite)))throw Error('Invalid debris attributes');
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3));g.setAttribute('uv',new T.BufferAttribute(u,2));const triangles=indices(g,d,materials,max);
  const solidVolume=Math.abs(volume(facesFrom(g)));if(!Number.isFinite(solidVolume)||solidVolume<1e-7)throw Error('Degenerate saved fragment');
  g.computeBoundingBox();g.computeBoundingSphere();return {g,triangles,solidVolume}
 }catch(e){g.dispose();throw e}
}
export function saveDebris(debris){
 return [...debris.groups].map(([id,group])=>{
  const rows=group.keys.map(k=>debris.records.get(k));
  return {id,kind:rows[0].kind,lineage:rows[0].lineage,fragments:rows.map(r=>{
   const s=r.body?debris.physics.sample(r.body):null,f=r.f,low=f.lodGeometry;
   return {geo:encodeGeometry(f.mesh.geometry),low:low?encodeLow(low):null,volume:f.volume,
    position:(s?.position??r.position).toArray(),rotation:(s?.quaternion??r.rotation).toArray(),velocity:(s?.velocity??r.velocity).toArray(),angular:(s?.angular??r.angular??new T.Vector3()).toArray(),moving:s?!s.sleeping:r.moving}
  })}
 })
}
export function restoreDebris(entry,rows){
 if(rows===undefined)return;if(!Array.isArray(rows)||rows.length>entry.debris.maxRecords)throw Error('Invalid debris archive');
 const debris=entry.debris,client=debris.client,admitted=[];
 try{
  for(const group of rows){
   if(!group||!KINDS.has(group.kind)||!validLineage(group.lineage)||entry.rt.health.get(group.id)!==0||debris.groups.has(group.id)||!Array.isArray(group.fragments)||group.fragments.length<2||group.fragments.length>16)throw Error('Invalid saved debris group');
   const source=entry.meshes.get(group.id),materials=[source.material].flat(),core=new T.MeshStandardMaterial({color:group.kind==='wood'?0x8f6942:group.kind==='glass'?0x9cbbb9:0x77716b,roughness:.92});materials.push(core);
   let triangles=0,accounted=false;const fragments=[];
   const result={fragments,triangles:0,dispose(){for(const f of fragments){f.mesh.geometry.dispose();f.lodGeometry?.dispose()}core.dispose();if(accounted){client.liveTriangles-=triangles;accounted=false}}};
   try{
    for(const row of group.fragments){
     if(!finite(row.position,3)||!finite(row.rotation,4,1.001)||Math.abs(Math.hypot(...row.rotation)-1)>.01||!finite(row.velocity,3,100)||!finite(row.angular,3,200)||typeof row.moving!=='boolean'||!Number.isFinite(row.volume)||row.volume<=0||row.volume>1e6)throw Error('Invalid saved debris motion');
     const {g,triangles:n,solidVolume}=geometry(row.geo,materials.length,1500);if(Math.abs(solidVolume/row.volume-1)>.01){g.dispose();throw Error('Saved fragment volume mismatch')}const mesh=new T.Mesh(g,materials);mesh.position.fromArray(row.position);mesh.quaternion.fromArray(row.rotation);
     const f={mesh,volume:row.volume,triangles:n,lodGeometry:null,lodTriangles:n};fragments.push(f);triangles+=n;
     if(row.low){const low=new T.BufferGeometry();f.lodGeometry=low;for(const [name,a] of Object.entries(g.attributes))low.setAttribute(name,a);f.lodTriangles=indices(low,row.low,materials.length,n);low.boundingBox=g.boundingBox;low.boundingSphere=g.boundingSphere}
     if(triangles>1500||client.liveTriangles+triangles>client.maxLiveTriangles)throw Error('Saved fracture triangle cap')
    }
    result.triangles=triangles;
    if(!debris.admit(group.id,result,{kind:group.kind,lineage:group.lineage}))throw Error('Saved debris rejected by budget');
    client.liveTriangles+=triangles;accounted=true;admitted.push(group.id);
    const keys=debris.groups.get(group.id).keys;
    keys.forEach((k,i)=>{const r=debris.records.get(k),row=group.fragments[i];r.velocity.fromArray(row.velocity);r.angular.fromArray(row.angular);r.moving=row.moving});
   }catch(e){if(!accounted)result.dispose();throw e}
  }
 }catch(e){for(const id of admitted)debris.remove(id);throw e}
}
