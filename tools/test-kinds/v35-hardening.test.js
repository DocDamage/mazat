import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {performanceProfile,StageTimings,AdmissionBudget} from '../../src/kinds/structure/production/performance-profile.js';
import {FrameGovernor} from '../../src/kinds/structure/production/render-budget.js';
import {RigidPhysics} from '../../src/kinds/structure/production/rigid-physics.js';
import {AdaptiveDebris} from '../../src/kinds/structure/advanced/adaptive-debris.js';
import {FractureGpu} from '../../src/kinds/structure/advanced/fracture-gpu.js';
test('hardware profile constrains quality recovery and bounds initial resource admission',async()=>{
 const p=performanceProfile('integrated'),g=new FrameGovernor({minQuality:p.minQuality});assert.equal(p.physics,32);
 for(let i=0;i<500;i++)g.sample(8);assert.equal(g.level,1);assert.throws(()=>performanceProfile('constructor'));
 let now=0,yields=0;const b=new AdmissionBudget({batch:3,ms:2,clock:()=>now,yieldWork:async()=>yields++});
 await b.checkpoint();await b.checkpoint();assert.equal(yields,0);await b.checkpoint();assert.equal(yields,1);now=3;await b.checkpoint();assert.equal(yields,2);
});
test('stage profiler reports CPU stage peaks and over-budget counts without changing policy',()=>{
 let now=0;const p=new StageTimings(()=>now);now=4;p.record('physics',0);now=5;p.record('physics',4);
 assert.deepEqual(p.snapshot().physics,{last:1,peak:4,average:3.7,over:1,samples:2});
});
test('static collider geometry mutation increments revision and refreshes bounds',async()=>{
 const p=new RigidPhysics({cap:1});await p.ready;const m=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial());
 try{const a=p.setCollider('a','wall',m),rev=p.staticRevision;p.setCollider('a','wall',m);assert.equal(p.staticRevision,rev);
  const pos=m.geometry.attributes.position;for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)*3);pos.needsUpdate=true;
  p.setCollider('a','wall',m);assert.equal(a.box.max.x,1.5);assert.equal(p.staticRevision,rev+1);
 }finally{p.dispose();m.geometry.dispose();m.material.dispose()}
});
test('stationary far debris skips repeated ranks and preserves authoritative triangles',()=>{
 const root=new T.Group(),f=new AdaptiveDebris({root,maxRecords:32,maxPhysics:0,prewarm:0}),g=new T.BoxGeometry(1,1,1),mat=new T.MeshBasicMaterial(),m=new T.Mesh(g,mat);m.position.set(1000,0,0);
 try{assert.ok(f.admit('piece',{triangles:12,fragments:[{mesh:m,volume:1,triangles:12}],dispose(){g.dispose();mat.dispose()}}));for(let i=0;i<240;i++)f.tick(1/60,new T.Vector3(),{forcedQuality:0});
 assert.equal(f.rankCandidates,0);assert.ok(f.rankSkipped>0);assert.equal(f.resident,12);assert.equal(f.records.size,1);assert.equal(f.stats.visibleTriangles,0);
 }finally{f.dispose()}
});
test('GPU warmup unavailable is coalesced and safely falls back',async()=>{
 let calls=0;const gpu=new FractureGpu({minimum:1,gpu:{requestAdapter:async()=>{calls++;return null}}});await Promise.all([gpu.warmup(),gpu.warmup()]);assert.equal(calls,1);assert.equal(await gpu.classify({faces:[{}]}),null);gpu.close();assert.equal(await gpu.warmup(),null);
});
