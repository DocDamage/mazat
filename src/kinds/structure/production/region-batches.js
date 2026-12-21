import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage,
  Matrix3, Mesh, Vector3
} from 'three';

// The production importer gives each solid its own nonindexed geometry,
// with one non-overlapping range per material. Opaque colors can therefore
// be transferred to vertices without quantizing them or sharing normals.
function opaque(mesh){
  return !mesh.geometry.index && mesh.geometry.groups.length>0 &&
    Array.isArray(mesh.material) && mesh.material.every(m=>
      m.isMeshStandardMaterial && !m.transparent && m.opacity===1 &&
      !m.map && !m.normalMap && !m.alphaMap && !m.vertexColors &&
      !m.roughnessMap && !m.metalnessMap && !m.emissiveMap);
}
function makeBatch(members,level){
  const materials=[],buckets=new Map(),point=new Vector3(),normal=new Matrix3();
  let length=0;
  // Preserve all physical/sidedness differences. The authored meshes use a
  // small set of these shader states even when every tint is different.
  for(const member of members){
    const {geometry,material}=member.lods[level];
    for(const group of geometry.groups){
      const m=material[group.materialIndex];
      const key=[m.roughness,m.metalness,m.side,m.flatShading,m.emissive.getHex(),m.emissiveIntensity].join('/');
      if(!buckets.has(key)){
        const copy=m.clone();
        copy.vertexColors=true;
        copy.color.setRGB(1,1,1);
        materials.push(copy);
        buckets.set(key,[]);
      }
      buckets.get(key).push({member,geometry,group,color:m.color});
      length+=group.count;
    }
  }
  const geometry=new BufferGeometry();
  const positions=new BufferAttribute(new Float32Array(length*3),3);
  const normals=new BufferAttribute(new Float32Array(length*3),3);
  const colors=new BufferAttribute(new Float32Array(length*3),3);
  const Index=length<65535?Uint16Array:Uint32Array;
  const indices=new BufferAttribute(new Index(length),1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('normal',normals);
  geometry.setAttribute('color',colors);
  geometry.setIndex(indices);
  let cursor=0;
  for(const group of buckets.values())for(const item of group){
    const {position:pos,normal:n}=item.geometry.attributes;
    const matrix=item.member.mesh.matrix;
    normal.getNormalMatrix(matrix);
    item.start=cursor;
    item.count=item.group.count;
    for(let j=item.group.start;j<item.group.start+item.count;j++){
      point.fromBufferAttribute(pos,j).applyMatrix4(matrix).toArray(positions.array,cursor*3);
      point.fromBufferAttribute(n,j).applyNormalMatrix(normal).toArray(normals.array,cursor*3);
      item.color.toArray(colors.array,cursor*3);
      cursor++;
    }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const object=new Mesh(geometry,materials);
  object.name='architecture_region_lod'+level;
  object.userData.renderOnly=true;
  object.visible=false;
  object.raycast=()=>{};
  object.matrixAutoUpdate=false;
  let applied=-1;
  function refresh(revision){
    if(applied===revision)return;
    // A damage transaction only touches the active LOD's index buffer.
    // Other LODs refresh on demand. The immutable vertex buffers stay on GPU.
    applied=revision;
    geometry.clearGroups();
    let index=0,slot=0;
    for(const group of buckets.values()){
      const offset=index;
      for(const {member,start,count} of group){
        if(!member.merged)continue;
        for(let i=0;i<count;i++)indices.array[index++]=start+i;
      }
      if(index>offset)geometry.addGroup(offset,index-offset,slot);
      slot++;
    }
    geometry.setDrawRange(0,index);
    indices.clearUpdateRanges();
    if(index)indices.addUpdateRange(0,index);
    indices.needsUpdate=true;
  }
  return {object,refresh,dispose(){
    object.removeFromParent();
    geometry.dispose();
    for(const m of materials)m.dispose();
  }};
}

// One distance band per floor avoids cross-fading hundreds of solids when
// circling the tower. Transparent surfaces and articulated pieces stay separate.
export function createRegionBatches(group,proxies,manifest){
  const moving=new Set((manifest.mechanisms??[]).map(m=>m.id));
  const members=[];
  for(const [mesh,row] of proxies){
    const lods=[mesh,...row.items];
    if(moving.has(mesh.name)||lods.length!==3||!lods.every(opaque))continue;
    mesh.updateMatrix();
    members.push({mesh,lods,merged:false,base:mesh.matrix.clone()});
  }
  if(members.length<12)return null;
  const batches=[];
  try{
    for(let i=0;i<3;i++)batches.push(makeBatch(members,i));
  }catch(error){for(const batch of batches)batch.dispose();throw error}
  const bounds=batches[0].object.geometry.boundingBox;
  const center=bounds.getCenter(new Vector3()),worldCenter=new Vector3();
  const extent=bounds.getSize(new Vector3()).length()*.25;
  for(const batch of batches)group.add(batch.object);
  let level=0,elapsed=.2,revision=0;
  const near=[18,15,12,9],far=[42,35,29,23];
  function update(view,quality,runtime,display,dt){
    elapsed+=dt;
    const prev=level;
    if(elapsed>=.18){
      group.updateWorldMatrix(true,false);
      worldCenter.copy(center).applyMatrix4(group.matrixWorld);
      const distance=worldCenter.distanceTo(view)-extent;
      const a=near[quality]+(level===0?1:-1), b=far[quality]+(level===2?-2:2);
      level=distance>b?2:distance>a?1:0;
      elapsed=0;
    }
    let changed=false;
    for(let i=0;i<members.length;i++){
      const member=members[i],m=member.mesh;
      const eligible=m.visible && m.geometry===m.userData.wallCanonicalGeometry &&
        runtime.health.get(m.name)===runtime.maximum.get(m.name) &&
        !display.active.has(m.name) && member.base.equals(m.matrix);
      if(eligible===member.merged)continue;
      member.merged=eligible;
      // Layer 1 remains available to the editor's raycaster. Gameplay
      // colliders and the fracture worker always use the canonical solid.
      m.layers.set(eligible?1:0);
      changed=true;
    }
    if(changed)revision++;
    if(prev!==level)batches[prev].object.visible=false;
    const current=batches[level];
    current.refresh(revision);
    current.object.visible=current.object.geometry.drawRange.count>0;
  }
  return {update,dispose(){
    for(const batch of batches)batch.dispose();
    for(const member of members)member.mesh.layers.set(0);
  }};
}
