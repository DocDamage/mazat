import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {StructuralRuntime} from '../../src/kinds/structure/advanced/runtime.js';
import {validateSupport,collapse,initialHealth} from '../../src/kinds/structure/advanced/support-graph.js';
import {makeArchitectureLibrary} from '../../src/kinds/structure/advanced/architecture-mesh.js';
import {readStatic} from '../../src/kinds/structure/glb.js';
import {validateProject,validateIndex,blank,STATES} from '../../src/kinds/structure/schema.js';
import {buildStructureKit} from '../../src/kinds/structure/build.js';
import {withStructures} from '../../src/kinds/structure/physics-world.js';
import {arena} from '../../src/creatures/world.js';
import {sha256} from '../../src/kinds/structure/hash.js';
import {StructureInstanceBatches} from '../../src/kinds/structure/advanced/instance-batches.js';
const revision='a'.repeat(64),hash='b'.repeat(64);
function fixture(){
 const manifest={version:1,kind:'structure',kitRevision:revision,current:{sha256:hash},damagedAt:.5,pieces:['left','right','roof','top'].map(pieceId=>({pieceId,maxHealth:100,state:'intact'}))};
 const profile={kind:'structure-support',version:1,kitRevision:revision,manifestSha256:hash,damagedCapacity:.5,nodes:[
  {id:'left',weight:2,capacity:12,foundation:true,supports:[]},{id:'right',weight:2,capacity:12,foundation:true,supports:[]},
  {id:'roof',weight:8,capacity:20,foundation:false,supports:[{id:'left',share:1},{id:'right',share:1}]},
  {id:'top',weight:4,capacity:10,foundation:false,supports:[{id:'roof',share:1}]}
 ]};return {manifest,profile};
}
const event=(eventId,operations)=>({eventId,operations});
test('support graph distributes load; rejects cycles, unknown edges and wrong manifest hash',()=>{
 const {manifest,profile}=fixture(),g=validateSupport(manifest,profile),result=collapse(g,initialHealth(g,.5),.5);
 assert.deepEqual(result.loads,{left:8,right:8,roof:12,top:4});assert.equal(result.broken.length,0);
 for(const edit of [p=>p.manifestSha256=revision,p=>p.nodes[0].supports=[{id:'top',share:1}],p=>{p.nodes[0].foundation=false;p.nodes[0].supports=[{id:'top',share:1}]},p=>p.nodes[2].supports[0].id='unknown']){
  const copy=structuredClone(profile);edit(copy);assert.throws(()=>validateSupport(manifest,copy))
 }
});
test('deterministic overload cascade, single batch event, duplicate suppression and coherent repair',()=>{
 const {manifest,profile}=fixture(),commits=[],r=new StructuralRuntime(manifest,profile,{commitStates:(c)=>{commits.push(c);return true}});
 const e=event('hit1',[{id:'left',amount:100}]),out=r.damage(e);
 assert.equal(r.state('left'),'fractured');assert.equal(r.state('right'),'fractured');assert.equal(r.state('roof'),'fractured');assert.equal(r.state('top'),'fractured');
 assert.deepEqual(out.collapsed.map(x=>[x.id,x.reason]),[['right','overload'],['roof','unsupported'],['top','unsupported']]);
 assert.equal(commits.length,1);assert.equal(r.damage(e).duplicate,true);assert.equal(commits.length,1);
 const saved=r.save();assert.throws(()=>r.repair(event('bad-repair',[{id:'roof',amount:100}])),/stable/);assert.deepEqual(r.save(),saved);
 r.repair(event('repair1',manifest.pieces.map(p=>({id:p.pieceId,amount:100}))));assert.equal(r.state('top'),'intact');
 r.restore(saved);assert.equal(r.state('top'),'fractured');assert.equal(r.damage(e).duplicate,true);
});
test('host refuses mutation atomically; invalid event and source profile changes cannot load',()=>{
 const {manifest,profile}=fixture(),r=new StructuralRuntime(manifest,profile,{commitStates:()=>false}),before=r.save();
 assert.throws(()=>r.damage(event('reject',[{id:'left',amount:100}])),/Host rejected/);assert.deepEqual(r.save(),before);
 assert.throws(()=>r.damage(event('invalid',[{id:'left',amount:Infinity}])),/operation/);
 const data=structuredClone(before);data.supportProfile.nodes[0].capacity=99;assert.throws(()=>r.restore(data),/revision/);
});
test('damaged capacity affects support; repeated stable damage changes health without rebuilding',()=>{
 const {manifest,profile}=fixture();profile.nodes[0].capacity=20;profile.nodes[1].capacity=20;
 const calls=[],r=new StructuralRuntime(manifest,profile,{commitStates:(c)=>{calls.push(c);return true}});
 r.damage(event('one',[{id:'left',amount:10}]));assert.equal(calls.length,0);assert.equal(r.health.get('left'),90);
 r.damage(event('two',[{id:'left',amount:40}]));assert.equal(r.state('left'),'damaged');assert.equal(calls.length,1);
});
test('large support DAG validates without recursion and rejects malicious cycle',()=>{
 const count=1500,manifest={version:1,kind:'structure',kitRevision:revision,current:{sha256:hash},damagedAt:.5,pieces:Array.from({length:count},(_,i)=>({pieceId:'p'+i,maxHealth:100,state:'intact'}))};
 const profile={kind:'structure-support',version:1,kitRevision:revision,manifestSha256:hash,damagedCapacity:.5,nodes:manifest.pieces.map((p,i)=>({id:p.pieceId,weight:1,capacity:2000,foundation:i===0,supports:i?[{id:'p'+(i-1),share:1}]:[]}))};
 const r=new StructuralRuntime(manifest,profile);assert.equal(r.report().loads.p0,1500);
 profile.nodes[0].foundation=false;profile.nodes[0].supports=[{id:'p1499',share:1}];assert.throws(()=>validateSupport(manifest,profile),/Cyclic/);
});
test('architectural kit includes 13 pieces and 39 valid UV-equipped GLBs with exact hashes',async()=>{
 const {index,files}=await makeArchitectureLibrary();validateIndex(index);const k=index.kits.architectural_kit;
 assert.equal(Object.keys(k.pieces).length,13);assert.equal(files.size,40);
 for(const p of Object.values(k.pieces))for(const state of STATES){const spec=p.states[state],bytes=files.get(spec.file),{doc}=readStatic(bytes);
  assert.equal(await sha256(bytes),spec.sha256);assert.ok(doc.meshes.every(m=>m.primitives.every(pr=>pr.attributes.TEXCOORD_0!==undefined)));
  assert.equal(p.license.license,'CC0-1.0');assert.ok(spec.chunks.length<=64&&spec.colliders.length<=64);
  for(const b of [...spec.colliders,...spec.chunks])assert.ok(doc.nodes.some(n=>n.name===b.id));
 }
});
test('architectural door/arch openings and atomic world collider state revision',async()=>{
 const {index,files}=await makeArchitectureLibrary(),p=blank(index,'architectural_kit');p.pieces=[{id:'door',piece:'framed_door',cell:[0,0,0],facing:0,state:'intact'},{id:'arch',piece:'stepped_arch',cell:[1,0,0],facing:0,state:'intact'}];
 validateProject(p,index);const {manifest}=await buildStructureKit(p,index,async name=>files.get(name)),w=withStructures(arena({floor:-10}),manifest);
 assert.equal(w.ragdollSweep([1,1,-2],[1,1,2],.15),null);assert.equal(w.ragdollSweep([3,1,-2],[3,1,2],.15),null);
 assert.ok(w.ragdollSweep([.12,1,-2],[.12,1,2],.05));assert.throws(()=>w.setStructureStates([['door','fractured'],['unknown','fractured']]));
 assert.ok(w.ragdollSweep([.12,1,-2],[.12,1,2],.05));w.setStructureStates([['door','fractured'],['arch','fractured']]);assert.equal(w.ragdollSweep([.12,1,-2],[.12,1,2],.05),null);
});
test('instancing preserves exact transforms, original meshes and transparent geometry',()=>{
 const root=new T.Group(),g=new T.BoxGeometry(),m=new T.MeshStandardMaterial(),transparent=new T.MeshStandardMaterial({transparent:true}),meshes=[];
 for(let i=0;i<4;i++){const mesh=new T.Mesh(g,m);mesh.position.set(i,1,2);root.add(mesh);meshes.push(mesh)}
 const glass=new T.Mesh(g,transparent);root.add(glass);
 const b=new StructureInstanceBatches(root),report=b.build();assert.equal(report.meshes,4);assert.equal(report.batches,1);assert.equal(glass.visible,true);
 const batch=b.group.children[0],matrix=new T.Matrix4();batch.getMatrixAt(2,matrix);assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(meshes[2].position)<1e-7);
 assert.equal(b.source({object:batch,instanceId:2}),meshes[2]);b.clear();assert.ok(meshes.every(x=>x.visible));g.dispose();m.dispose();transparent.dispose();
});
