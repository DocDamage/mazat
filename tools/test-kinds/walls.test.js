import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {wallSelections,wallPlan,WALL_FAMILIES} from '../../src/kinds/structure/production/wall-catalog.js';
import {buildWallKit} from '../../src/kinds/structure/production/wall-kit.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {loadWallPreview} from '../../src/kinds/structure/production/wall-preview.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';
import {STRESS_MATERIALS} from '../../src/kinds/structure/advanced/stress-model.js';
import {RigidPhysics} from '../../src/kinds/structure/production/rigid-physics.js';
import {material} from '../../src/kinds/structure/production/materials.js';
import {sha256} from '../../src/kinds/structure/hash.js';
const selections=[...wallSelections()];
test('complete 216-variant wall library: closed geometry, dimensions, support, and triangle budgets',async()=>{
 assert.equal(selections.length,216);assert.equal(new Set(selections.map(s=>s.id)).size,216);
 let modules=0,max=0;
 for(const s of selections){
  const k=await buildWallKit(s,{legacy:false});assert.ok(k.triangles[0]>=k.triangles[1]&&k.triangles[1]>=k.triangles[2]);assert.ok(k.triangles[0]<=5000);
  assert.equal(await sha256(k.files.get('current.glb')),k.manifest.current.sha256);
  const result=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  try{assert.equal(result.room.triangleCount,k.triangles[0]);assert.equal(result.room.group.children.length,k.asset.modules.length);modules+=k.asset.modules.length;max=Math.max(max,k.triangles[0]);
   const box=new T.Box3().setFromObject(result.room.group),size=box.getSize(new T.Vector3());assert.ok(Math.abs(size.x-s.width)<.0001&&Math.abs(size.y-s.height)<.0001,s.id);
   if(s.form!=='solid'){
    const ray=new T.Raycaster(new T.Vector3(0,s.form==='doorway'?1: s.height*.52,2),new T.Vector3(0,0,-1));result.room.group.updateMatrixWorld(true);assert.equal(ray.intersectObjects(result.room.group.children,false).length,0,s.id+' opening');
   }
  }finally{result.room.dispose()}
 }
 console.log('Verified wall modules:',modules,'max assembly triangles:',max);
});
test('impact-point fracture checks all wall modules for bounded, volume-conserving geometry',async()=>{
 let count=0;
 for(const s of selections){
   const k=await buildWallKit(s,{legacy:false,lods:false}),{room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
   try{for(const mesh of room.group.children){
    const p=k.profile.nodes.find(n=>n.id===mesh.name),kind=p.material,b=mesh.geometry.boundingBox,size=b.getSize(new T.Vector3());
    const hit=new T.Vector3(size.x*.13,size.y*.11,b.max.z),r=fractureGeometry(mesh.geometry,{hit,normal:new T.Vector3(0,0,1),kind,count:STRESS_MATERIALS[kind].shards,budget:1500,seed:42});
    assert.ok(r?.fragments.length>=2,s.id+'/'+mesh.name+' fracture');assert.ok(r.triangles<=1500);assert.ok(r.fragments.every(f=>f.volume>0));assert.ok(Math.abs(r.fragments.reduce((sum,f)=>sum+f.volume,0)/r.volume-1)<.002);r.fragments.forEach(f=>f.geometry.dispose());count++;
   }}finally{room.dispose()}
 }
 assert.equal(count,927);console.log('Impact-fractured wall modules:',count);
});
test('wall render LOD changes without replacing collision or fracture source; damage restores near geometry',async()=>{
 const k=await buildWallKit(selections.find(s=>s.family==='brick'&&s.size==='standard'&&s.form==='solid'));
 const {room}=await loadWallPreview(k),physics=new RigidPhysics({cap:1});await physics.ready;
 try{
  const mesh=room.group.children[0],g=mesh.geometry,id=mesh.name;
  const health=new Map(k.manifest.pieces.map(p=>[p.pieceId,p.maxHealth])),maximum=new Map(health),rt={health,maximum},display={active:new Map()};
  const row=physics.setCollider('wall',id,mesh);assert.equal(row.geometry,g);assert.equal(row.collider.shapeType(),physics.R.ShapeType.Cuboid);
  room.updateLod(new T.Vector3(0,1,100),3,rt,display,.2);assert.equal(mesh.layers.mask,2);assert.equal(mesh.children[1].visible,true);assert.equal(mesh.geometry,g);
  const ray=new T.Raycaster(new T.Vector3(mesh.position.x,mesh.position.y,10),new T.Vector3(0,0,-1));ray.layers.enable(1);room.group.updateMatrixWorld(true);assert.ok(ray.intersectObject(mesh,false).length);
  health.set(id,maximum.get(id)-1);room.updateLod(new T.Vector3(0,1,100),3,rt,display,.2);assert.equal(mesh.layers.mask,1);assert.equal(mesh.children.some(o=>o.visible),false);
  const replacement=new T.BoxGeometry(1,1,1);try{physics.setCollider('wall',id,mesh,{geometry:replacement});assert.equal(row.collider.shapeType(),physics.R.ShapeType.TriMesh)}finally{replacement.dispose()}
 }finally{physics.dispose();room.dispose()}
});
test('wall materials preserve material-specific solver mappings and reinforcement is stronger in gameplay',()=>{
 assert.equal(material('drywall').solver,'stone');
 assert.equal(material('steel').solver,'steel');
 assert.equal(material('reinforced_concrete').solver,'concrete');
 assert.ok(WALL_FAMILIES.reinforced_concrete.health>WALL_FAMILIES.concrete.health);
 assert.ok(WALL_FAMILIES.glass.health<WALL_FAMILIES.brick.health);
 for(const s of selections){const rows=wallPlan(s);assert.ok(rows.every(r=>r.fireLinks.length<=12));assert.ok(rows.every(r=>r.size.every(n=>n>0)))}
});
