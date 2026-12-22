import {Vector3} from 'three';
import {loadAuthoredRoom} from '../../../authored-room.js';
import {surfaceGLB} from './surface.js';
import {pigment} from './district.js';

// A separate visual export. Never use this flattened, textured file as a
// simulation manifest or as a replacement for the user's source.
export async function reviewGLB(source){
 const items=[],names=[];
 for(const {id,kit:k} of source.sections??[{id:'main',kit:source}]){
  if(!k.district)throw Error('Choose the regional surface finish first');
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  try{
   room.group.updateMatrixWorld(true);
   for(const obj of room.group.children){
    const name=k.district.pieces[obj.name];
    if(!names.includes(name))names.push(name);
    const row={id:id+'_'+obj.name,center:obj.position.toArray(),rotation:obj.quaternion.toArray()};
    const {position,normal}=obj.geometry.attributes;
    const rgb=[],xyz=[],indices=[],uv=[],normals=[];
    const p=new Vector3(),n=new Vector3();
    for(const group of obj.geometry.groups){
     const m=obj.material[group.materialIndex];
     for(let j=group.start;j<group.start+group.count;j++){
      p.fromBufferAttribute(position,j);n.fromBufferAttribute(normal,j).normalize();
      xyz.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
      p.applyMatrix4(obj.matrixWorld);n.transformDirection(obj.matrixWorld);
      const x=Math.abs(n.x),y=Math.abs(n.y),z=Math.abs(n.z);
      if(y>=x&&y>=z)uv.push(p.x/2,p.z/2);
      else uv.push((x>z?p.z:p.x)/2,p.y/2);
      rgb.push(m.color.r,m.color.g,m.color.b);indices.push(indices.length);
     }
    }
    if(!indices.length||indices.length!==position.count)throw Error('Incomplete surface '+row.id);
    items.push({row,xyz,normal:normals,rgb,indices,uv,material:names.indexOf(name)});
   }
  }finally{room.dispose()}
 }
 return surfaceGLB(items,names.map(key=>[key,pigment(key).png]));
}
