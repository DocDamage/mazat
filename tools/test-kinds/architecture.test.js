import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {selections,materialLibrary,selection,GROUPS,BUILDINGS} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit,compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {loadWallPreview} from '../../src/kinds/structure/production/wall-preview.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';
import {validateSupport,initialHealth,collapse} from '../../src/kinds/structure/advanced/support-graph.js';
import {STRESS_MATERIALS} from '../../src/kinds/structure/advanced/stress-model.js';
import {RigidPhysics} from '../../src/kinds/structure/production/rigid-physics.js';
const all=[...selections()];
test('construction library contains distinct IDs, required categories, material presets and building types',()=>{
 assert.equal(new Set(all.map(s=>s.id)).size,all.length);assert.ok(all.length>1800);
 assert.equal(all.filter(s=>s.category==='buildings').length,Object.keys(BUILDINGS).length*9);assert.equal(materialLibrary().length,252);
 for(const material of materialLibrary())assert.ok(Object.values(material.palette).every(c=>/^#[0-9a-f]{6}$/i.test(c)));
});
test('all unique component types at all sizes and every building type are loadable closed solids and live-fracturable',async()=>{
 const samples=all.filter(s=>s.style==='modern'||s.category==='buildings'),tested=new Set();let count=0,skips=0;
 for(const s of samples){
  const k=await buildArchitectureKit(s,{legacy:false}),{room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  try{
   assert.equal(room.triangleCount,k.triangles[0]);for(const n of k.profile.nodes){assert.ok(n.fireLinks.length<=12);for(const id of n.fireLinks)assert.ok(k.profile.nodes.find(x=>x.id===id).fireLinks.includes(n.id))}assert.ok(k.triangles[0]>=k.triangles[1]&&k.triangles[1]>=k.triangles[2]);assert.ok(k.rows.length<=96);
   for(const mesh of room.group.children){
    const r=k.rows.find(r=>r.id===mesh.name),kind=k.profile.nodes.find(n=>n.id===mesh.name).material,key=JSON.stringify([r.size,r.shape,r.pattern,kind]);
    if(tested.has(key)){skips++;continue}tested.add(key);
    const b=mesh.geometry.boundingBox,size=b.getSize(new T.Vector3()),hit=b.getCenter(new T.Vector3());
    // Largest surface normal avoids grazing thin decorative strips.
    const axis=size.toArray().indexOf(Math.min(...size.toArray())),normal=new T.Vector3().setComponent(axis,1);hit.setComponent(axis,b.max.getComponent(axis));
    const result=fractureGeometry(mesh.geometry,{hit,normal,kind,count:STRESS_MATERIALS[kind].shards,budget:1500,seed:42});
    assert.ok(result?.fragments.length>=2,s.id+'/'+mesh.name+' '+size.toArray());assert.ok(result.triangles<=1500);assert.ok(Math.abs(result.fragments.reduce((z,f)=>z+f.volume,0)/result.volume-1)<.002);result.fragments.forEach(f=>f.geometry.dispose());count++;
   }
  }finally{room.dispose()}
 }
 console.log('Unique geometry/material fracture cases:',count,'reused modules:',skips);
});
test('building has actual entry, intact support graph and collapse when foundation is lost',async()=>{
 const k=await buildArchitectureKit(selection('house','modern','standard'),{legacy:false});
 const graph=validateSupport(k.manifest,k.profile),health=initialHealth(graph,.5);assert.equal(collapse(graph,new Map(health),.5).broken.length,0);health.set('foundation',0);assert.ok(collapse(graph,health,.5).broken.length>10);
 const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));try{room.group.updateMatrixWorld(true);const ray=new T.Raycaster(new T.Vector3(0,1.2,8),new T.Vector3(0,0,-1),0,5);assert.equal(ray.intersectObjects(room.group.children,false).length,0)}finally{room.dispose()}
});
test('city block is four separate supported lots with an open street',async()=>{
 const k=await buildArchitectureKit(selection('city_block','modern'),{legacy:false});assert.equal(k.rows.filter(r=>/^lot[0-3]_foundation$/.test(r.id)).length,4);
 const graph=validateSupport(k.manifest,k.profile),hp=initialHealth(graph,.5);hp.set('lot0_foundation',0);const result=collapse(graph,hp,.5);assert.ok(result.broken.length>5&&result.broken.every(x=>x.id.startsWith('lot0_')));
});
test('composition preserves support identifiers and validates budget, position and rotation',async()=>{
 const a={type:'slab',style:'modern',size:'standard',position:[0,0,0],rotation:0},b={type:'column',style:'classical',size:'standard',position:[0,.22,0],rotation:90};
 const rows=compositionRows([a,b]);assert.ok(rows.find(r=>r.id==='p1_plinth').supports.includes('p0_slab'));
 const k=await buildArchitectureKit(selection('slab'),{legacy:false,composition:[a,b]});assert.equal(k.manifest.pieces.length,4);assert.throws(()=>compositionRows([{...a,position:[NaN,0,0]}]));assert.throws(()=>compositionRows([{...a,rotation:45}]));
});
test('round collision is real surface mesh; box and render-only LOD preserve canonical geometry',async()=>{
 const k=await buildArchitectureKit(selection('column'),{legacy:false}),{room}=await loadWallPreview(k),physics=new RigidPhysics({cap:1});await physics.ready;
 try{const mesh=room.group.getObjectByName('shaft'),box=room.group.getObjectByName('plinth'),g=mesh.geometry;assert.equal(physics.setCollider('arch','shaft',mesh).collider.shapeType(),physics.R.ShapeType.TriMesh);assert.equal(physics.setCollider('arch','plinth',box).collider.shapeType(),physics.R.ShapeType.Cuboid);const health=new Map(k.manifest.pieces.map(p=>[p.pieceId,p.maxHealth])),maximum=new Map(health);room.updateLod(new T.Vector3(0,0,100),3,{health,maximum},{active:new Map()},.2);assert.equal(mesh.layers.mask,2);assert.equal(mesh.geometry,g)}finally{physics.dispose();room.dispose()}
});
test('distant identical modules use GPU instance batches; damage removes a proxy immediately',async()=>{
 const k=await buildArchitectureKit(selection('floor'),{legacy:false}),{room}=await loadWallPreview(k);try{const health=new Map(k.manifest.pieces.map(p=>[p.pieceId,p.maxHealth])),maximum=new Map(health),rt={health,maximum},display={active:new Map()},far=new T.Vector3(0,0,100);
  const batches=room.group.children.filter(m=>m.userData.renderOnly);assert.equal(batches.length,2);room.updateLod(far,3,rt,display,.2);const active=batches.find(b=>b.visible);assert.equal(active.count,4);const mesh=room.group.getObjectByName('panel0'),geometry=mesh.geometry;health.set(mesh.name,maximum.get(mesh.name)-1);room.updateLod(far,3,rt,display,.01);assert.equal(active.count,3);assert.equal(mesh.layers.mask,1);assert.equal(mesh.geometry,geometry);
 }finally{room.dispose()}
});
test('real production worker impact and shockwave affect distinct architecture worlds',async()=>{
 const {Worker}=await import('node:worker_threads'),{ProductionSession}=await import('../../src/kinds/structure/production/session.js'),{FracturePool}=await import('../../src/kinds/structure/advanced/fracture-pool.js'),{LiveFractureClient}=await import('../../src/kinds/structure/advanced/live-fracture-client.js');
 const worker=name=>()=>{const w=new Worker(new URL(name,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
 const pool=new FracturePool({size:2,enableGpu:false,workerFactory:worker('./thread-fracture-worker.mjs')}),client=new LiveFractureClient({pool,uploadPerFrame:16}),scene=new T.Scene(),session=new ProductionSession(scene,{client,runtimeOptions:{workerFactory:worker('./stress-worker-node.mjs')},deformationOptions:{workerFactory:worker('./deformation-worker-node.mjs')}});
 try{
  const kit=await buildArchitectureKit(selection('floor'),{legacy:false}),a=await session.addRoom('a',[-2,0,0],await loadWallPreview(kit)),b=await session.addRoom('b',[2,0,0],await loadWallPreview(kit));assert.equal(a.meshes.size,4);assert.equal(b.meshes.size,4);
  const m=a.meshes.get('panel0');await session.impact('a',m.name,m.getWorldPosition(new T.Vector3()).toArray(),[0,1,0],999);assert.equal(a.rt.health.get(m.name),0);assert.ok(a.debris.records.size>=2);
  assert.ok(session.waveAt([0,.1,0]));for(let i=0;i<30&&session.wave.waves.length;i++){session.wave.tick(.06,0);await Promise.all([...session.wave.inFlight.values()])}
  assert.ok([...a.rt.health].some(([id,h])=>id!==m.name&&h<a.rt.maximum.get(id)));assert.ok([...b.rt.health].some(([id,h])=>h<b.rt.maximum.get(id)));assert.ok(session.wave.stats.committed>=2);
 }finally{session.dispose();client.dispose();pool.close()}
 assert.equal(scene.children.length,0);
});

test('global adaptive physics cap is distributed across active buildings, not multiplied by room count',async()=>{
 const {ProductionSession}=await import('../../src/kinds/structure/production/session.js');
 const fake={profile:{physics:48},physics:{},rooms:new Map(Array.from({length:4},(_,i)=>['r'+i,{debris:{records:new Map([['id',1]]),maxPhysics:32}}]))};
 assert.equal(ProductionSession.prototype.distributePhysicsBudget.call(fake,3),12);assert.equal(fake.physics.activeLimit,12);
 assert.ok([...fake.rooms.values()].every(r=>r.debris.maxPhysics===3&&r.debris.dirty));
 assert.equal(ProductionSession.prototype.distributePhysicsBudget.call(fake,0),48);assert.ok([...fake.rooms.values()].every(r=>r.debris.maxPhysics===12));
});
