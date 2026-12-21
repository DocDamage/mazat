import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {closed,facesFrom,volume} from '../advanced/live-cut.js';
import {validateSupport} from '../advanced/support-graph.js';
import {readStatic} from '../glb.js';
import {sha256} from '../hash.js';
const disposeMaterial=m=>{for(const x of Object.values(m))if(x?.isTexture)x.dispose();m.dispose()};
export function prepareAuthoredRoom(manifest,profile,scene){
 const graph=validateSupport(manifest,profile);if(graph.order.length>96)throw Error('Live authored preview limited to 96 modules');
 const group=new T.Group(),materials=new Set(),sourceMaterials=new Set(),sourceGeometry=new Set();let total=0;scene.updateMatrixWorld(true);
 const roots=new Map();scene.traverse(o=>{const id=o.userData?.mazat?.pieceId;if(id&&graph.records.has(id)){if(roots.has(id))throw Error('Duplicate piece root '+id);roots.set(id,o)}if(o.isMesh){sourceGeometry.add(o.geometry);for(const m of [o.material].flat())sourceMaterials.add(m)}});
 const dispose=()=>{for(const m of group.children)m.geometry.dispose();for(const m of materials)disposeMaterial(m);group.clear()};
 try{
  for(const id of graph.order){
   const root=roots.get(id),record=graph.records.get(id);if(!root||record.state==='fractured')throw Error('Use an intact or damaged closed module for '+id);
   const inverse=root.matrixWorld.clone().invert(),parts=[],mats=[];
   try{
    root.traverse(o=>{if(!o.isMesh)return;if(o.isSkinnedMesh||o.isInstancedMesh||Array.isArray(o.material)||o.morphTargetInfluences?.length)throw Error('Static single-material primitives required: '+id);
     const old=o.geometry,g=old.index?old.toNonIndexed():old.clone();parts.push(g);
     for(const name of Object.keys(g.attributes))if(!['position','normal','uv'].includes(name))g.deleteAttribute(name);
     if(!g.getAttribute('normal'))g.computeVertexNormals();if(!g.getAttribute('uv'))g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
     total+=g.attributes.position.count/3;if(total>20000)throw Error('Authored preview total triangle budget');
     g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));g.clearGroups();mats.push(o.material);materials.add(o.material)
    });
    const n=parts.reduce((a,g)=>a+g.attributes.position.count/3,0);
    if(!n||n>1200)throw Error('Module triangle budget exceeded: '+id);
    const geo=mergeGeometries(parts,true);if(!geo)throw Error('Incompatible mesh primitives: '+id);
    try{
     const f=facesFrom(geo);if(!closed(f)||Math.abs(volume(f))<1e-6)throw Error('Module must be sealed, consistently wound and nonzero volume: '+id);
     geo.computeBoundingBox();geo.computeBoundingSphere();const mesh=new T.Mesh(geo,mats);mesh.name=id;mesh.position.fromArray(record.translation);mesh.quaternion.fromArray(record.rotation);
     mesh.userData={id,size:geo.boundingBox.getSize(new T.Vector3()).toArray()};group.add(mesh)
    }catch(e){geo.dispose();throw e}
   }finally{for(const g of parts)g.dispose()}
  }
  return {group,triangleCount:total,dispose}
 }catch(e){dispose();throw e}
 finally{for(const g of sourceGeometry)g.dispose();for(const m of sourceMaterials)if(!materials.has(m))disposeMaterial(m)}
}
export async function loadAuthoredRoom(manifest,profile,bytes){
 readStatic(bytes);if(await sha256(bytes)!==manifest.current.sha256)throw Error('Authored GLB hash mismatch');
 const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 return {manifest,profile,room:prepareAuthoredRoom(manifest,profile,gltf.scene)}
}

// Explicit single-solid import, no inferred structural support relationships.
export async function loadStandaloneMesh(bytes,gameMaterial='stone'){
 if(!(bytes instanceof Uint8Array)||bytes.length>8e6)throw Error('Standalone GLB exceeds 8 MB');
 readStatic(bytes,{allowAnyMaterial:true});
 const sha=await sha256(bytes),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const box=new T.Box3().setFromObject(gltf.scene),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
 if(![...size,...center].every(Number.isFinite)||size.length()>32){gltf.scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of [o.material].flat())disposeMaterial(m)}});throw Error('Apply scale and keep the closed asset within 32 meters')}
 const id='custom_solid',translation=[-center.x,-box.min.y,-center.z];
 gltf.scene.userData.mazat={pieceId:id};
 const manifest={version:1,kind:'structure',name:'Imported closed solid',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:id,piece:'solid',state:'intact',maxHealth:100,translation,rotation:[0,0,0,1]}]};
 const profile={version:1,kind:'structure-support',kitRevision:sha,manifestSha256:sha,damagedCapacity:.55,nodes:[{id,material:gameMaterial,foundation:true,weight:1,capacity:10,supports:[]}]};
 return {manifest,profile,room:prepareAuthoredRoom(manifest,profile,gltf.scene)}
}
