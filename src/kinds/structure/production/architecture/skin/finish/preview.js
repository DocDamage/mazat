import * as T from 'three';
import {atlas} from './atlas.js';
// A visual child follows its owner through pivots. It is never a hit target.
export function attachFinish(room,finish){
 if(!finish)return;
 const byId=new Map(room.group.children.filter(m=>m.isMesh).map(m=>[m.name,m]));
 if(finish.items.some(i=>!byId.has(i.row.id)))throw Error('Unmapped finish owner');
 const {data,size}=atlas();
 const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
 texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=true;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.needsUpdate=true;
 const band=new T.DataTexture(new Uint8Array([89,138,217,255]),4,1,T.RedFormat);
 band.needsUpdate=true;
 const mat=new T.MeshToonMaterial({map:texture,gradientMap:band,vertexColors:true});
 const mounted=[];
 for(const {row,xyz,normal,uv,rgb,indices} of finish.items){
  const geo=new T.BufferGeometry();
  for(const [name,values,k] of [['position',xyz,3],['normal',normal,3],['uv',uv,2],['color',rgb,3]])
   geo.setAttribute(name,new T.Float32BufferAttribute(values,k));
  geo.setIndex(indices);geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,mat),host=byId.get(row.id);
  mesh.name='finish_'+row.id;mesh.userData.renderOnly=true;mesh.raycast=()=>{};
  mesh.castShadow=true;mesh.receiveShadow=true;
  host.add(mesh);mounted.push({host,mesh});
 }
 const old=room.updateLod,release=room.dispose,point=new T.Vector3();
 room.updateLod=(view,quality,runtime,display,dt)=>{
  old(view,quality,runtime,display,dt);
  const distance=[18,15,12,9][quality]??9;
  for(const {host,mesh} of mounted){
   const id=host.name,t=distance+(mesh.visible?1:-1);
   mesh.visible=host.visible&&host.geometry===host.userData.wallCanonicalGeometry&&
    runtime.health.has(id)&&runtime.health.get(id)===runtime.maximum.get(id)&&
    !display.active.has(id)&&host.getWorldPosition(point).distanceToSquared(view)<t*t;
  }
 };
 room.dispose=()=>{
  for(const {mesh} of mounted){mesh.removeFromParent();mesh.geometry.dispose()}
  texture.dispose();band.dispose();mat.dispose();room.updateLod=old;release();
 };
}
