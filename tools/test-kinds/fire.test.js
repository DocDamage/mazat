import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import * as T from 'three';
import {ThermalModel,FIRE_MATERIALS,thermalFactor,thermalDeform,thermalDamage,freshThermal} from '../../src/kinds/structure/advanced/thermal-model.js';
import {FireRuntime} from '../../src/kinds/structure/advanced/fire-runtime.js';
import {FireTickBudget} from '../../src/kinds/structure/advanced/fire-tick-budget.js';
import {FireVisuals} from '../../src/kinds/structure/advanced/fire-visuals.js';
import {blankDeformation} from '../../src/kinds/structure/advanced/deformation-model.js';
const sha='a'.repeat(64),keys=['steel','wood','stone'];
const manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:keys.map((id,i)=>({pieceId:id,piece:id,maxHealth:120,state:'intact',translation:[0,i*2,0]}))};
const profile={kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.55,nodes:keys.map((id,i)=>({id,material:id,foundation:i===0,weight:2,capacity:[9,12,8][i],supports:i?[{id:keys[i-1],share:1}]:[]}))};
const factory=()=>{const w=new Worker(new URL('./stress-worker-node.mjs',import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
const make=opts=>new FireRuntime(manifest,profile,{structureKey:'test',workerFactory:factory,commitStates:()=>true,...opts});
test('normalized material responses, cooling preserves wear, steel deforms without fuel',()=>{
 const nodes=new Map(profile.nodes.map(n=>[n.id,n])),kinds=new Map(keys.map(k=>[k,k])),hp=new Map(keys.map(k=>[k,120])),heat=new ThermalModel(nodes,kinds);
 assert.ok(heat.excite('wood',1,hp));
 for(let i=0;i<12;i++)heat.step(.2,hp);
 assert.ok(heat.states.get('wood').burning);const steel=heat.states.get('steel');
 assert.ok(steel.heat>.2&&!steel.burning&&steel.fuel===0&&thermalFactor(steel,'steel')<.8);
 assert.ok(thermalDeform(blankDeformation(),steel,'steel',.2).buckle>0);
 assert.ok(thermalDamage(heat.states.get('wood'),'wood')>thermalDamage(steel,'steel'));
 const wear=steel.wear;heat.cool('steel',1);assert.equal(heat.states.get('steel').wear,wear);
 const save=heat.save(),fresh=new ThermalModel(nodes,kinds);fresh.restore(save,hp);assert.deepEqual(fresh.save(),save);
 assert.throws(()=>fresh.restore([['steel',{heat:1,fuel:1,wear:0,burning:true}]],hp));
 for(const [kind,m] of Object.entries(FIRE_MATERIALS))assert.equal(freshThermal(kind).fuel,m.fuel);
});
test('bounded thermal work and no propagation to unlinked cells',()=>{
 const ids=Array.from({length:2000},(_,i)=>'p'+i),nodes=new Map(ids.map(id=>[id,{supports:[]}]));
 const kinds=new Map(ids.map(id=>[id,'wood'])),hp=new Map(ids.map(id=>[id,120]));
 const heat=new ThermalModel(nodes,kinds);
 for(const id of ids)heat.excite(id,1,hp);
 assert.equal(heat.active.size,128);assert.equal(heat.metrics.dropped,1872);
 for(let i=0;i<20;i++)heat.step(.6,hp,3);
 assert.ok(heat.metrics.peakActive<=128);assert.equal(heat.metrics.transfers,0);assert.ok(!heat.states.has('p1000'));
});
test('real stress worker produces heat-induced deformation and support collapse, with save restore and repair guard',async()=>{
 let visualRows=[];const a=make({fireVisuals:{updateWorld:(_k,rows)=>visualRows=rows,removeWorld(){}},resolveEffectPoint:()=>[0,1,0]}),saveWorld=make();
 try{
  assert.ok(a.exposeHeat('wood',1));const saved=JSON.parse(JSON.stringify(a.save()));assert.ok(saveWorld.restore(saved));assert.deepEqual(saveWorld.thermal.save(),a.thermal.save());
  await assert.rejects(a.submit({eventId:'hotRepair',operations:[{id:'wood',amount:1}]},{repair:true}),/Cool/);
  let steelHeat=0,warp=0,woodBurn=false,failures=0;
  for(let i=0;i<100;i++){
   const r=await a.tick(.2,0);failures+=(r?.changes??[]).filter(c=>c.state==='fractured').length;
   steelHeat=Math.max(steelHeat,a.thermal.states.get('steel')?.heat??0);warp=Math.max(warp,a.deformations.get('steel').buckle);woodBurn ||= a.thermal.states.get('wood')?.burning??false;
   assert.ok(!a.thermal.states.get('steel')?.burning);
   if(a.health.get('wood')===0&&a.health.get('stone')===0)break;
  }
  assert.ok(woodBurn&&steelHeat>.1&&warp>.01);assert.equal(a.health.get('wood'),0);assert.equal(a.health.get('stone'),0);assert.ok(failures>=2);assert.ok(!visualRows.some(r=>r.id==="wood"||r.id==="stone"));
  console.log('FIRE_BROWSER',{steelHeat,warp,failures,health:Object.fromEntries(a.health)});
 }finally{a.dispose();saveWorld.dispose()}
});
test('shared Three GPU point fire pool has bounded camera-dependent visual admissions',()=>{
 const scene=new T.Scene(),fx=new FireVisuals(scene);
 try{
  const rows=Array.from({length:24},(_,i)=>({id:String(i),point:[0,i%3,0],heat:1,burning:true}));
  for(let i=0;i<80;i++)fx.updateWorld('w'+i,rows);
  for(let i=0;i<30;i++){fx.tick(.2,new T.Vector3(),{quality:3});assert.ok(fx.stats.active<=3&&fx.stats.particles<=120)}
  assert.equal(fx.worlds.size,64);assert.ok(fx.stats.particles>0);assert.equal(fx.pool.g.attributes.position.count,480);
  fx.tick(.2,new T.Vector3(1000,0,0),{quality:3});assert.equal(fx.stats.active,0);
 }finally{fx.dispose();assert.equal(scene.children.length,0)}
});

test('region scheduler rotates active worlds under pressure and never exceeds per-frame cap',()=>{
 const budget=new FireTickBudget(),seen=new Set();
 for(let i=0;i<16;i++)budget.register({structureKey:'w'+i,thermal:{active:new Set(['hot'])}});
 for(let frame=0;frame<16;frame++){
  budget.beginFrame(3);let count=0;
  for(let i=0;i<16;i++)if(budget.admit('w'+i)){count++;seen.add('w'+i)}
  assert.equal(count,1);
 }
 assert.equal(seen.size,16);
});
test('explicit authored non-support fire links propagate only to known connected game pieces',()=>{
 const nodes=new Map([['a',{supports:[],fireLinks:['b']}],['b',{supports:[]}],['c',{supports:[]}]]);
 const kinds=new Map([['a','wood'],['b','wood'],['c','wood']]),hp=new Map([['a',100],['b',100],['c',100]]);
 const m=new ThermalModel(nodes,kinds);m.excite('a',1,hp);
 for(let i=0;i<10;i++)m.step(.2,hp);
 assert.ok(m.states.get('b').burning);assert.ok(!m.states.has('c'));
 assert.throws(()=>new ThermalModel(new Map([['a',{supports:[],fireLinks:['no']}]]),new Map([['a','wood']])),/Invalid fire link/);
});
