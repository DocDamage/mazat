import * as T from 'three';
import {createRegionBatches} from './region-batches.js';
import {loadAuthoredRoom} from './authored-room.js';
// Canonical meshes are immutable LOD0 sources for collision, raycasts and cutting.
// Architecture-only repeated distant meshes share GPU instanced render batches.
export async function loadWallPreview(kit){
 const {manifest,profile,files,asset}=kit,near=await loadAuthoredRoom(manifest,profile,files.get('current.glb'));
 const lods=[],proxies=new Map(),batches=[],point=new T.Vector3(),stats=new Map(asset.modules.map(m=>[m.id,m])),disposeNear=near.room.dispose;
 try{
  for(const entry of manifest.lods.slice(1)){
   const variant={...manifest,current:entry},support={...profile,manifestSha256:entry.sha256};
   lods.push(await loadAuthoredRoom(variant,support,files.get(entry.path)));
  }
  const candidate=manifest.architecture&&lods.length===2&&near.room.group.children.length>=45;
  const lodMaps=lods.map(l=>new Map(l.room.group.children.map(m=>[m.name,m])));
  for(const mesh of near.room.group.children){
   const stat=stats.get(mesh.name);if(!stat)throw Error('Missing module metadata');
   mesh.userData.wallCanonicalGeometry=mesh.geometry;if(stat.collider!=='mesh')mesh.userData.wallCollisionSize=stat.collision.slice();
   const items=lodMaps.map(map=>{
    const other=map.get(mesh.name);if(!other?.isMesh)throw Error('Missing matching LOD');
    if(candidate)return other;
    const proxy=new T.Mesh(other.geometry,other.material);proxy.name='wall_render_lod';proxy.visible=false;mesh.add(proxy);return proxy;
   });
   proxies.set(mesh,{items,level:0,batches:[]});
  }
  const merged=candidate?createRegionBatches(near.room.group,proxies,manifest):null;
  if(candidate&&!merged)for(const [mesh,row] of proxies)row.items=row.items.map(other=>{
   const proxy=new T.Mesh(other.geometry,other.material);
   proxy.name='wall_render_lod';proxy.visible=false;mesh.add(proxy);return proxy;
  });
  if(!merged&&manifest.architecture&&lods.length===2){
   const groups=new Map(),moving=new Set((manifest.mechanisms??[]).map(m=>m.id));
   for(const [mesh,row] of proxies){if(moving.has(mesh.name))continue;const key=manifest.assets[mesh.name]?.states.intact.sha256;if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push([mesh,row])}
   for(const members of groups.values())if(members.length>1){
    for(const i of [0,1]){
     const source=members[0][1].items[i],object=new T.InstancedMesh(source.geometry,source.material,members.length);
     object.name='architecture_render_batch_'+batches.length;object.userData.renderOnly=true;object.count=0;object.visible=false;object.instanceMatrix.setUsage(T.DynamicDrawUsage);
     const batch={object,members,level:i+1,dirty:true};batches.push(batch);for(const [,row] of members)row.batches[i]=batch;near.room.group.add(object);
    }
   }
  }
  function change(mesh,row,level){
   if(level===row.level)return;
   if(row.level&&row.batches[row.level-1])row.batches[row.level-1].dirty=true;
   row.level=level;mesh.layers.set(level?1:0);
   for(const [i,p] of row.items.entries())p.visible=level===i+1&&!row.batches[i];
   if(level&&row.batches[level-1])row.batches[level-1].dirty=true;
  }
  function flush(){
   for(const b of batches)if(b.dirty){let count=0;for(const [mesh,row] of b.members)if(row.level===b.level&&mesh.visible){mesh.updateMatrix();b.object.setMatrixAt(count++,mesh.matrix)}
    b.object.count=count;b.object.visible=count>0;if(count){b.object.instanceMatrix.needsUpdate=true;b.object.computeBoundingSphere()}b.dirty=false;
   }
  }
  let elapsed=.2;
  near.room.updateLod=merged?.update??((view,quality,runtime,display,dt)=>{
   elapsed+=dt;
   // Damage/deformation must never leave a ghost in a GPU batch between distance sweeps.
   for(const [mesh,row] of proxies)if(row.level&&(!mesh.visible||runtime.health.get(mesh.name)!==runtime.maximum.get(mesh.name)||display.active.has(mesh.name)))change(mesh,row,0);
   if(elapsed<.18){flush();return}elapsed=0;
   const nearDistance=[18,15,12,9][quality],farDistance=[42,35,29,23][quality];
   for(const [mesh,row] of proxies){
    const intact=runtime.health.get(mesh.name)===runtime.maximum.get(mesh.name)&&!display.active.has(mesh.name),d=mesh.getWorldPosition(point).distanceToSquared(view);
    let level=0;if(intact&&mesh.visible&&row.items.length===2){const n=nearDistance+(row.level===0?1:-1),f=farDistance+(row.level===2?-2:2);level=d>f*f?2:d>n*n?1:0}change(mesh,row,level);
   }
   flush();
  });
  near.room.dispose=()=>{merged?.dispose();for(const b of batches){b.object.removeFromParent();b.object.dispose()}for(const [mesh,row] of proxies){if(!merged)for(const p of row.items)mesh.remove(p);mesh.layers.set(0);delete mesh.userData.wallCanonicalGeometry;delete mesh.userData.wallCollisionSize}for(const l of lods)l.room.dispose();disposeNear()};
  return near;
 }catch(e){for(const b of batches){b.object.removeFromParent();b.object.dispose()}for(const l of lods)l.room.dispose();disposeNear();throw e}
}
