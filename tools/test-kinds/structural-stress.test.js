import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import * as T from 'three';
import {evaluateStress,STRESS_MATERIALS} from '../../src/kinds/structure/advanced/stress-model.js';
import {ProgressiveStressRuntime} from '../../src/kinds/structure/advanced/stress-runtime.js';
import {StressCrackDisplay} from '../../src/kinds/structure/advanced/stress-cracks.js';
const sha='a'.repeat(64);
function fixture(){
 const manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:['a','b','roof','top'].map(pieceId=>({pieceId,maxHealth:100,state:'intact',translation:[0,0,0]}))};
 const profile={kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.5,nodes:[
  {id:'a',weight:1,capacity:10,foundation:true,supports:[],material:'stone'},
  {id:'b',weight:1,capacity:10,foundation:true,supports:[],material:'steel'},
  {id:'roof',weight:12,capacity:20,foundation:false,supports:[{id:'a',share:1},{id:'b',share:1}],material:'concrete'},
  {id:'top',weight:1,capacity:10,foundation:false,supports:[{id:'roof',share:1}],material:'glass'}
 ]};return {manifest,profile};
}
function nodeWorker(){
 const w=new Worker(new URL('./stress-worker-node.mjs',import.meta.url),{type:'module'}),adapter={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};
 w.on('message',data=>adapter.onmessage?.({data}));w.on('error',error=>adapter.onerror?.(error));return adapter;
}
const make=options=>{const {manifest,profile}=fixture();return new ProgressiveStressRuntime(manifest,profile,{workerFactory:nodeWorker,...options})};
test('material specific ratios, load redistribution, progressive unsupported layers and lateral/bending',()=>{
 const s=make();
 try{
  const a=evaluateStress(s.snapshot(.2,8));
  assert.ok(a.rows.get('a').load<a.rows.get('b').load);
  assert.ok(Math.abs(a.rows.get('a').load+a.rows.get('b').load-15)<1e-9);
  assert.equal(a.operations.length,0);
  const h=new Map(s.health);h.set('a',0);
  const b=evaluateStress(s.snapshot(.2,8,h));assert.equal(b.rows.get('b').load,14);assert.equal(b.operations[0].id,'b');
  h.set('b',0);
  const c=evaluateStress(s.snapshot(.2,8,h));assert.equal(c.rows.get('roof').reason,'unsupported');assert.equal(c.rows.get('top').reason,'unrooted');
  assert.equal(c.operations.length,1);
  h.set('roof',0);assert.equal(evaluateStress(s.snapshot(.2,8,h)).operations[0].id,'top');
  s.setLiveForces('roof',0,20,20);
  const f=evaluateStress(s.snapshot(.2,8));assert.ok(f.rows.get('roof').shear_ratio>1&&f.rows.get('roof').bending_ratio>1&&f.operations.length>0);
 }finally{s.dispose()}
});
test('real worker progressive stress, material damage, staged rejection, save and restore mid-collapse',async()=>{
 let commits=0,disposed=0,refuse=false;
 const s=make({prepareStates:async()=>({dispose(){disposed++}}),commitStates:()=>{commits++;return !refuse}});
 try{
  await s.submit({eventId:'hit',point:[1,0,0],operations:[{id:'a',amount:10},{id:'b',amount:10},{id:'top',amount:10}]});
  assert.equal(s.health.get('a'),90);assert.equal(s.health.get('b'),96);assert.equal(s.health.get('top'),81.5);
  assert.equal((await s.submit({eventId:'hit',operations:[{id:'a',amount:10}]})).duplicate,true);
  refuse=true;
  await assert.rejects(s.submit({eventId:'refuse',operations:[{id:'roof',amount:1000}]}),/Host rejected/);
  assert.equal(disposed,1);assert.equal(s.health.get('roof'),100);
  refuse=false;s.setLiveLoad('a',40);
  let prior=s.health.get('a'),partial=false;
  for(let i=0;i<40&&s.health.get('a')>0;i++){await s.tick(.2,0);const h=s.health.get('a');if(h>0&&h<prior)partial=true;prior=h}
  assert.ok(partial&&s.health.get('a')===0&&s.workerMs>0&&commits>0);
  const saved=JSON.parse(JSON.stringify(s.save()));const r=make();
  try{assert.equal(r.restore(saved),true);assert.deepEqual([...r.health],[...s.health]);assert.deepEqual([...r.loads],[...s.loads]);assert.equal(r.sequence,s.sequence)}finally{r.dispose()}
 }finally{s.dispose()}
});
test('cracks share buffer, no new triangles allocated, bounded overlay and repair cleanup',async()=>{
 const s=make(),display=new StressCrackDisplay(),g=new T.BoxGeometry(),m=new T.MeshBasicMaterial(),source=new T.Mesh(g,m);
 try{
  display.register('a',source);
  s.damage({eventId:'partial',operations:[{id:'a',amount:20}]});
  display.sync(s,new T.Vector3(),0);assert.equal(source.children.length,1);assert.equal(source.children[0].geometry,g);
  display.sync(s,new T.Vector3(100,0,100),3);assert.equal(source.children.length,0);
  display.sync(s,new T.Vector3(),0);assert.equal(source.children.length,1);
  s.repair({eventId:'repair',operations:[{id:'a',amount:100}]});display.sync(s,new T.Vector3(),0);assert.equal(source.children.length,0);
 }finally{display.dispose();s.dispose();g.dispose();m.dispose()}
});
import {createStressDebrisAdapter} from '../../src/kinds/structure/advanced/stress-debris-adapter.js';
import {AdaptiveDebris} from '../../src/kinds/structure/advanced/adaptive-debris.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
function fractureWorker(){
 const w=new Worker(new URL('./thread-fracture-worker.mjs',import.meta.url),{type:'module'}),adapter={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};
 w.on('message',data=>adapter.onmessage?.({data}));w.on('error',error=>adapter.onerror?.(error));return adapter;
}
test('stress bridge performs actual asynchronous mesh fracture, rolls back host refusal, repairs debris',async()=>{
 const root=new T.Scene(),mesh=new T.Mesh(new T.BoxGeometry(2,3,.25),new T.MeshBasicMaterial());root.add(mesh);
 const pool=new FracturePool({size:1,enableGpu:false,workerFactory:fractureWorker});
 const client=new LiveFractureClient({pool,maxLiveTriangles:12000});
 const debris=new AdaptiveDebris({root,client});let allow=false;
 const adapter=createStressDebrisAdapter({debris,resolveSource:()=>mesh,budget:1000,applyStates(changes){if(!allow)return false;for(const c of changes)mesh.visible=c.state!=='fractured';return true}});
 const s=make(adapter);
 try{
  const event={eventId:'exact',point:[.3,1,.125],normal:[0,0,1],impulse:[0,0,-100],operations:[{id:'a',amount:999}]};
  await assert.rejects(s.submit(event),/Host rejected/);assert.equal(s.health.get('a'),100);assert.equal(debris.records.size,0);assert.equal(client.liveTriangles,0);assert.ok(mesh.visible);
  allow=true;await s.submit(event);assert.equal(s.health.get('a'),0);assert.ok(debris.records.size>=2&&!mesh.visible);
  await s.submit({eventId:'repair',operations:[{id:'a',amount:999}]},{repair:true});
  assert.equal(debris.records.size,0);assert.equal(client.liveTriangles,0);assert.ok(mesh.visible);
 }finally{s.dispose();debris.dispose();client.dispose();pool.close();mesh.geometry.dispose();mesh.material.dispose()}
});
