import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import * as T from 'three';
import {SecondaryDirector,withSecondaryContacts} from '../../src/kinds/structure/advanced/secondary-director.js';
import {SecondaryRuntime} from '../../src/kinds/structure/advanced/secondary-runtime.js';
import {secondaryDamage} from '../../src/kinds/structure/advanced/secondary-impact-model.js';
import {createStressDebrisAdapter} from '../../src/kinds/structure/advanced/stress-debris-adapter.js';
import {AdaptiveDebris} from '../../src/kinds/structure/advanced/adaptive-debris.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
const sha='a'.repeat(64);
const manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:'solid',piece:'stone_block',maxHealth:120,state:'intact',translation:[0,0,0]}]};
const profile=material=>({kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.5,nodes:[{id:'solid',weight:1,capacity:10,foundation:true,supports:[],material}]});
const factory=file=>()=>{const w=new Worker(new URL(file,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
const stressFactory=factory('./stress-worker-node.mjs'),fractureFactory=factory('./thread-fracture-worker.mjs');
const packet=(targetWorld,overrides={})=>({begin:true,targetWorld,targetPiece:'solid',point:[0,0,1],normal:[0,0,1],relativeVelocity:[0,0,-5],closingSpeed:5,normalImpulse:10000,mass:5000,...overrides});
const primary={eventId:'starter',point:[0,0,1],normal:[0,0,1],impulse:[0,0,0],operations:[{id:'solid',amount:999}]};
const wait=async d=>{await Promise.allSettled([...d.inFlight.values()]);await new Promise(r=>setImmediate(r))};
function host(){
 const callbacks=new Map(),active=new Set();
 return {callbacks,active,physics:{acquire(input){const b={input};active.add(b);return b},sample(b){return b.input},release(b){active.delete(b)}},subscribe(b,cb){callbacks.set(b,cb);return ()=>callbacks.delete(b)}};
}
test('secondary router filters rest, merges contacts, deforms steel, persists lineage and enforces depth/physics caps',async()=>{
 assert.equal(secondaryDamage(500,.1,9000,'steel',120),0);
 assert.ok(secondaryDamage(500,5,1200,'steel',120)>secondaryDamage(500,5,1200,'wood',120));
 const d=new SecondaryDirector({maxDepth:1,maxGlobalPhysics:2,queueCap:2}),h=host(),worlds=[];
 const world=(structureKey,material='stone')=>{const w=new SecondaryRuntime(manifest,profile(material),{structureKey,workerFactory:stressFactory,commitStates:()=>true});d.register(w);worlds.push(w);return w};
 const source=world('source'),steel=world('steel','steel'),other=world('other');
 const physics=withSecondaryContacts(h.physics,d,{worldKey:'source',subscribe:h.subscribe});
 const acquire=(token,lineage)=>physics.acquire({fragment:{piece:'solid',token,material:'stone',lineage}});
 try{
  await source.submit(primary);const lineage=source.lineages.get('solid');
  const a=acquire('a',lineage),b=acquire('b',lineage);
  assert.ok(a&&b);assert.equal(acquire('c',lineage),null);
  const ca=h.callbacks.get(a),cb=h.callbacks.get(b);
  d.tick(.1);ca(packet('steel',{closingSpeed:.1}));ca(packet('steel',{mass:270,normalImpulse:500}));cb(packet('steel',{mass:270,normalImpulse:500}));d.tick(.1);await wait(d);
  assert.ok(steel.health.get('solid')<120&&steel.health.get('solid')>0);
  assert.ok(steel.deformations.get('solid').plastic>0);
  assert.equal(steel.lineages.get('solid').depth,1);assert.equal(d.stats.merged,1);
  const hp=steel.health.get('solid');ca(packet('steel'));d.tick(.1);await wait(d);assert.equal(steel.health.get('solid'),hp);
  physics.release(a);assert.ok(!h.callbacks.has(a));
  const blocked=acquire('depth',steel.lineages.get('solid'));assert.ok(blocked&&!h.callbacks.has(blocked));
  assert.equal(d.stats.depthBlocked,1);assert.equal(other.health.get('solid'),120);
  const save=JSON.parse(JSON.stringify(steel.save())),fresh=new SecondaryRuntime(manifest,profile('steel'),{structureKey:'steel',workerFactory:stressFactory,commitStates:()=>true});
  try{fresh.restore(save);assert.deepEqual([...fresh.lineages],[...steel.lineages]);assert.deepEqual([...fresh.deformations],[...steel.deformations])}finally{fresh.dispose()}
  await assert.rejects(other.submit({...primary,eventId:'secondary:forged'}),/Reserved/);
  physics.release(b);physics.release(blocked);assert.equal(d.stats.physical,0);
 }finally{d.dispose();for(const w of worlds)w.dispose()}
});
test('actual browser fracture workers generate descendant geometry from host contact packets',async()=>{
 const d=new SecondaryDirector({maxGlobalPhysics:12}),h=host(),pool=new FracturePool({size:1,enableGpu:false,workerFactory:fractureFactory}),worlds=[];
 function world(key,y){
  const scene=new T.Scene(),geometry=new T.BoxGeometry(2,2,2),material=new T.MeshStandardMaterial(),mesh=new T.Mesh(geometry,material);mesh.position.y=y;scene.add(mesh);
  const client=new LiveFractureClient({pool,maxLiveTriangles:12000});
  const physics=withSecondaryContacts(h.physics,d,{worldKey:key,subscribe:h.subscribe});
  const debris=new AdaptiveDebris({root:scene,client,physics});
  const bridge=createStressDebrisAdapter({debris,resolveSource:()=>mesh,applyStates(changes){for(const c of changes)mesh.visible=c.state!=='fractured';return true}});
  const runtime=new SecondaryRuntime(manifest,profile('stone'),{...bridge,structureKey:key,workerFactory:stressFactory});
  d.register(runtime,()=>debris.policy.level);
  const w={runtime,mesh,debris,client,geometry,material};worlds.push(w);return w;
 }
 const a=world('a',5),b=world('b',0);
 try{
  await a.runtime.submit({...primary,point:[0,5,1]});
  for(let i=0;i<10;i++)a.debris.tick(.016,new T.Vector3(0,5,4),{forcedQuality:0});
  assert.ok(h.callbacks.size>0&&a.debris.records.size>1&&!a.mesh.visible);
  d.tick(.1);for(const cb of h.callbacks.values())cb(packet('b'));
  d.tick(.1);await wait(d);
  assert.equal(b.runtime.health.get('solid'),0);
  assert.ok(!b.mesh.visible&&b.debris.records.size>1);
  assert.ok([...b.debris.records.values()].every(r=>r.lineage.depth===1&&r.lineage.root===a.runtime.lineages.get('solid').root));
  assert.ok(d.stats.committed===1&&d.stats.peakPhysical<=12);
 }finally{for(const w of worlds){w.runtime.dispose();w.debris.dispose();w.client.dispose();w.geometry.dispose();w.material.dispose()}d.dispose();pool.close()}
});
