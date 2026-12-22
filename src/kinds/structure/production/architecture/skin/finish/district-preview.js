import * as T from 'three';
import {pigment} from './district.js';

// A two-metre repeat on the dominant world plane. Geometry stays immutable.
// Only the original meshes are coated. The renderer owns far proxies.
export function districtPreview(room,meta){
 const previous=new Map(),materials=new Map(),textures=new Map();
 function convert(source,key){
  if(!source?.isMeshStandardMaterial||source.transparent||source.map||source.normalMap||
   source.alphaMap||source.roughnessMap||source.metalnessMap||source.emissiveMap)return source;
  const tag=source.uuid+key;
  if(materials.has(tag))return materials.get(tag);
  if(!textures.has(key)){
   const {data,size}=pigment(key);
   const map=new T.DataTexture(data,size,size,T.RGBAFormat);
   map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
   map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
   map.needsUpdate=true;textures.set(key,map);
  }
  const mat=source.clone();
  mat.map=textures.get(key);
  mat.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
    vec3 dp=(modelMatrix*vec4(position,1.0)).xyz;
    vec3 dn=abs(mat3(modelMatrix)*normal);
    vMapUv=0.5*((dn.y>=dn.x&&dn.y>=dn.z)?dp.xz:((dn.x>dn.z)?dp.zy:dp.xy));`);
  };
  mat.customProgramCacheKey=()=> 'MAZAT-district-1';
  materials.set(tag,mat);return mat;
 }
 for(const mesh of room.group.children){
  const key=meta.pieces[mesh.name];
  if(!mesh.isMesh||!key||mesh.userData.renderOnly)continue;
  previous.set(mesh,mesh.material);
  const coat=m=>convert(m,key);
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(coat):coat(mesh.material);
 }
 const release=room.dispose;
 room.dispose=()=>{
  for(const [mesh,material] of previous)mesh.material=material;
  for(const m of materials.values())m.dispose();
  for(const t of textures.values())t.dispose();
  release();
 };
}
