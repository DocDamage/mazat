import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import * as T from 'three';
import {blankDeformation,advanceDeformation,capacityFactor} from '../../src/kinds/structure/advanced/deformation-model.js';
import {deformGeometry} from '../../src/kinds/structure/advanced/deformation-geometry.js';
import {DeformationRuntime} from '../../src/kinds/structure/advanced/deformation-runtime.js';
import {DeformationDisplay} from '../../src/kinds/structure/advanced/deformation-display.js';
import {facesFrom,closed} from '../../src/kinds/structure/advanced/live-cut.js';
import {createStressDebrisAdapter} from '../../src/kinds/structure/advanced/stress-debris-adapter.js';
import {AdaptiveDebris} from '../../src/kinds/structure/advanced/adaptive-debris.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
const sha='a'.repeat(64);
const manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:'steel',piece:'steel_I_beam',maxHealth:120,state:'intact',translation:[0,0,0]}]};
const profile={kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.5,nodes:[{id:'steel',weight:1,capacity:10,foundation:true,supports:[],material:'steel'}]};
function factory(file){return ()=>{
 const w=new Worker(new URL(file,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};
 w.on('message',data=>a.onmessage?.({data}));w.on('error',error=>a.onerror?.(error));return a;
}}
const stressFactory=factory('./stress-worker-node.mjs'),deformFactory=factory('./deformation-worker-node.mjs'),fractureFactory=factory('./thread-fracture-worker.mjs');
test('steel yields, recovers elastically, retains plastic buckle and loses capacity',()=>{
 const load={ratio:.93,axial_ratio:.8,bending_ratio:.46,shear_ratio:.08};
 let steel=blankDeformation(),stone=blankDeformation();
 for(let i=0;i<35;i++){steel=advanceDeformation(steel,'steel',load,.3,.18);stone=advanceDeformation(stone,'stone',load,.3,.18)}
 assert.ok(steel.plastic>stone.plastic&&steel.buckle>stone.buckle&&steel.tear>.03&&capacityFactor(steel)<1);
 const permanent=steel.plastic;
 for(let i=0;i<12;i++)steel=advanceDeformation(steel,'steel',{},0,.18);
 assert.equal(steel.elastic,0);assert.equal(steel.plastic,permanent);
});
test('low-poly beam has bounded indexed deformation and open seam, closed physical source',()=>{
 const source=new T.BoxGeometry(.5,4,.5),state={...blankDeformation(),elastic:.1,plastic:.4,buckle:.2,crush:.1,tear:.4};
 const result=deformGeometry(source,state,{budget:256});
 try{
  assert.ok(result.triangles>12&&result.triangles<=256&&result.visual.index&&closed(facesFrom(result.closed))&&!closed(facesFrom(result.visual)));
  assert.ok(result.visual.boundingBox.max.x>.25);assert.ok(result.closed.boundingBox.max.y<2);
  const tiny=deformGeometry(source,state,{budget:12});
  assert.equal(tiny.triangles,12);tiny.visual.dispose();tiny.closed.dispose();
 }finally{source.dispose();result.visual.dispose();result.closed.dispose()}
});
test('real stress and geometry workers, collision refusal, deformed source fracture and persistent state',async()=>{
 const scene=new T.Scene(),original=new T.BoxGeometry(.5,4,.5),mat=new T.MeshStandardMaterial({metalness:.8}),source=new T.Mesh(original,mat);scene.add(source);
 const fp=new FracturePool({size:1,enableGpu:false,workerFactory:fractureFactory});
 const client=new LiveFractureClient({pool:fp,maxLiveTriangles:12000});
 const debris=new AdaptiveDebris({root:scene,client});let accept=false,collisionUpdates=0;
 const display=new DeformationDisplay({workerFactory:deformFactory,applyCollision(id,g){if(!accept)return false;assert.ok(closed(facesFrom(g)));collisionUpdates++;return true}});
 display.register('steel',source);
 const adapter=createStressDebrisAdapter({debris,resolveSource:id=>display.fractureSource(id),applyStates(changes){for(const c of changes)source.visible=c.state!=='fractured';return true},budget:2000});
 const runtime=new DeformationRuntime(manifest,profile,{...adapter,workerFactory:stressFactory});
 try{
  runtime.setLiveForces('steel',7,.5,2.5);
  for(let i=0;i<25;i++)await runtime.tick(.18,0);
  assert.ok(runtime.deformations.get('steel').plastic>.1&&runtime.deformations.get('steel').tear>.03&&runtime.health.get('steel')>0);
  assert.equal(await display.tick(runtime,.2,new T.Vector3(),0),false);assert.equal(source.geometry,original);
  accept=true;assert.equal(await display.tick(runtime,.2,new T.Vector3(),0),true);
  assert.ok(display.resident<=16000&&source.geometry!==original&&collisionUpdates>0);
  assert.ok(closed(facesFrom(display.fractureSource('steel').geometry))&&!closed(facesFrom(source.geometry)));
  runtime.setLiveForces('steel',0,0,0);
  const saved=JSON.parse(JSON.stringify(runtime.save())),fresh=new DeformationRuntime(manifest,profile,{workerFactory:stressFactory});
  try{fresh.restore(saved);assert.deepEqual([...fresh.deformations],[...runtime.deformations])}finally{fresh.dispose()}
  await runtime.submit({eventId:'fracture',point:[.45,0,0],normal:[1,0,0],impulse:[100,0,0],operations:[{id:'steel',amount:999}]});
  assert.ok(runtime.health.get('steel')===0&&debris.records.size>=2&&!source.visible);
  // Real host replaces collider during fracture; clear retained render buffers on demotion.
  await display.tick(runtime,.2,new T.Vector3(),0);
  assert.equal(display.active.size,0);
 }finally{runtime.dispose();display.dispose();debris.dispose();client.dispose();fp.close();original.dispose();mat.dispose()}
});
