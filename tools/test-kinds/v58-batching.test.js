import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Raycaster,Box3} from 'three';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {loadWallPreview} from '../../src/kinds/structure/production/wall-preview.js';
import {tallSections} from '../../src/kinds/structure/production/architecture/tall-building.js';

const stats=room=>{
 const visible=room.group.children.filter(m=>m.visible && m.layers.mask===1);
 return {
   calls:visible.reduce((n,m)=>n+m.geometry.groups.length,0),
   vertices:visible.reduce((n,m)=>n+(m.userData.renderOnly?m.geometry.drawRange.count:m.geometry.attributes.position.count),0)
 };
};

test('V58 tall floors batch all LODs, preserving moving leaves, glass, PBR colors and canonical pick solids',async()=>{
 const config=selection('tower');
 const floor=tallSections(config,{floors:20})[9];
 const kit=await buildArchitectureKit(config,{legacy:false,sectionRows:floor.rows});
 const {room}=await loadWallPreview(kit);
 const moving=new Set(kit.manifest.mechanisms.map(m=>m.id));
 const maximum=new Map(kit.manifest.pieces.map(p=>[p.pieceId,p.maxHealth]));
 const rt={maximum,health:new Map(maximum)},display={active:new Map()};
 const meshes=room.group.children.filter(m=>!m.userData.renderOnly);
 const batches=room.group.children.filter(m=>m.userData.renderOnly);
 const original=meshes.map(o=>o.geometry);
 let disposed=0;
 for(const b of batches)b.geometry.addEventListener('dispose',()=>disposed++);
 try{
  assert.equal(batches.length,3);
  room.group.position.set(12,0,-10);
  room.group.updateMatrixWorld(true);
  const before=stats(room);
  const at=new Box3().setFromObject(room.group).getCenter(new Vector3());
  let previous=Infinity;
  for(const [index,distance] of [1,34,75].entries()){
   room.updateLod(at.clone().add(new Vector3(0,0,distance)),0,rt,display,.25);
   const visible=batches.filter(m=>m.visible),after=stats(room);
   assert.deepEqual(visible.map(m=>m.name),['architecture_region_lod'+index]);
   assert.ok(after.calls<before.calls/3);
   assert.ok(after.vertices<=previous);
   if(!index)assert.equal(after.vertices,before.vertices);
   previous=after.vertices;
   for(const [i,mesh] of meshes.entries()){
    const separate=moving.has(mesh.name)||mesh.material.some(m=>m.transparent);
    assert.equal(mesh.layers.mask,separate?1:2,mesh.name);
    assert.equal(mesh.geometry,original[i]);
    assert.equal(mesh.children.length,0);
   }
   const geom=visible[0].geometry;
   assert.equal(geom.groups.reduce((n,g)=>n+g.count,0),geom.drawRange.count);
   assert.equal(new Set(geom.index.array.subarray(0,geom.drawRange.count)).size,geom.drawRange.count);
   assert.ok(geom.attributes.color.count===geom.attributes.position.count);
   assert.ok(visible[0].material.every(m=>m.vertexColors&&!m.transparent));
  }
  const solid=meshes.find(m=>m.layers.mask===2),atSolid=solid.getWorldPosition(new Vector3());
  const ray=new Raycaster(atSolid.clone().add(new Vector3(0,10,0)),new Vector3(0,-1,0));
  ray.layers.enable(1);
  assert.ok(ray.intersectObject(solid,false).length>0);
  assert.equal(ray.intersectObjects(batches,false).length,0);
 }finally{room.dispose()}
 assert.equal(disposed,3);
});

test('V58 damage, fracture, deformation and repair update merged membership before the next LOD sweep',async()=>{
 const kit=await buildArchitectureKit(selection('house'),{legacy:false});
 const {room}=await loadWallPreview(kit);
 try{
  const maximum=new Map(kit.manifest.pieces.map(p=>[p.pieceId,p.maxHealth]));
  const rt={maximum,health:new Map(maximum)},display={active:new Map()};
  const view=new Vector3(0,2,1);
  const tick=()=>room.updateLod(view,0,rt,display,.002);
  room.group.updateMatrixWorld(true);
  const original=stats(room);tick();
  const batched=stats(room);
  const solid=room.group.children.find(m=>m.layers.mask===2);
  const count=solid.geometry.attributes.position.count;
  const active=room.group.children.find(m=>m.userData.renderOnly&&m.visible);
  const version=active.geometry.index.version;
  tick();assert.equal(active.geometry.index.version,version);
  assert.equal(batched.vertices,original.vertices);
  rt.health.set(solid.name,rt.maximum.get(solid.name)-1);tick();
  assert.equal(solid.layers.mask,1);
  assert.equal(stats(room).vertices,original.vertices);
  assert.ok(active.geometry.index.version>version);
  solid.visible=false;rt.health.set(solid.name,0);tick();
  assert.equal(stats(room).vertices,original.vertices-count);
  solid.visible=true;rt.health.set(solid.name,rt.maximum.get(solid.name));display.active.set(solid.name,{});tick();
  assert.equal(solid.layers.mask,1);assert.equal(stats(room).vertices,original.vertices);
  display.active.clear();tick();assert.equal(solid.layers.mask,2);
  assert.deepEqual(stats(room),batched);
 }finally{room.dispose()}
});
