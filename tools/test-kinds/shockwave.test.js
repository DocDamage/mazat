import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {ShockIndex,validWave,waveSample} from '../../src/kinds/structure/advanced/shockwave-model.js';
import {ShockwaveDirector} from '../../src/kinds/structure/advanced/shockwave-director.js';
import {ShockwaveVisuals} from '../../src/kinds/structure/advanced/shockwave-visuals.js';
import {ExplosionRuntime} from '../../src/kinds/structure/advanced/explosion-runtime.js';
import {synthShockwave} from '../../src/kinds/structure/advanced/shockwave-audio.js';
const sha='a'.repeat(64);
const manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:'solid',piece:'block',maxHealth:120,state:'intact',translation:[0,0,0]}]};
const profile=material=>({kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.55,nodes:[{id:'solid',material,foundation:true,weight:1,capacity:10,supports:[]}]});
const factory=()=>{const w=new Worker(new URL('./stress-worker-node.mjs',import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
const e={id:'test',origin:[0,1,0],radius:8,strength:1,heat:1};
test('bounded fictional radius, stable nearest index and range exclusion',()=>{
 assert.ok(validWave(e));assert.ok(!validWave({...e,radius:100})&&!validWave({...e,strength:Infinity}));
 assert.ok(waveSample(e.origin,[1,1,0],e.radius,e.strength).amount>waveSample(e.origin,[3,1,0],e.radius,e.strength).amount);
 assert.equal(waveSample(e.origin,[20,1,0],e.radius,e.strength),null);
 const idx=new ShockIndex();idx.register('a',Array.from({length:1000},(_,i)=>['id'+i,[i%64-32,1,Math.floor(i/64)]]));
 idx.register('b',[['near',[0,1,0]],['far',[50,1,0]]]);const rows=idx.query(e,12);
 assert.ok(rows.length<=12&&rows.every(r=>r.distance<e.radius));assert.ok(rows.some(r=>r.world==='b'&&r.id==='near'));
 idx.remove('b');assert.ok(!idx.query(e,48).some(r=>r.world==='b'));
});
test('shared shockwave routes distinct worlds, preserves real damage/thermal/deformation transactions and body hook',async()=>{
 const results=[],scene=new T.Scene(),vfx=new ShockwaveVisuals(scene),kicks=[];
 const director=new ShockwaveDirector({visuals:vfx,bodyAdapter:{listActive:()=>[{token:'live',point:[1,1,0]},{token:'recycled',point:[2,1,0]}],sample:token=>token==='live'?[1,1,0]:null,kick:(token,dv)=>{kicks.push({token,dv});return true}}});
 const worlds=[];
 for(const [key,material,x] of [['center','stone',0],['steel','steel',-3],['wood','wood',2],['far','stone',20]]){
  const runtime=new ExplosionRuntime(manifest,profile(material),{structureKey:key,workerFactory:factory,commitStates:changes=>{results.push(...changes);return true},resolveEffectPoint:()=>[x,1,0]});
  director.register(runtime,{resolvePoint:()=>[x,1,0],surfacePoint:()=>[x,1,0]});worlds.push(runtime);
 }
 const [center,steel,wood,far]=worlds;
 try{
  assert.ok(director.submit(e));assert.ok(!director.submit(e));assert.throws(()=>steel.save(),/Wait for regional shockwave/);
  director.tick(.01,0);await Promise.allSettled([...director.inFlight.values()]);
  assert.equal(center.health.get('solid'),0);assert.equal(steel.health.get('solid'),120);
  director.tick(.2,0);await Promise.allSettled([...director.inFlight.values()]);await Promise.resolve();
  assert.ok(steel.health.get('solid')<120&&wood.health.get('solid')<120);assert.equal(far.health.get('solid'),120);
  assert.ok(steel.deformations.get('solid').plastic>0&&steel.thermal.states.get('solid').heat>0&&wood.thermal.states.get('solid').heat>0);
  await wood.tick(.2,0);assert.ok(wood.thermal.states.get('solid')?.burning,'heated combustible starts V17 game fire');
  assert.equal(kicks.length,1);assert.equal(kicks[0].token,'live');assert.ok(kicks[0].dv[0]>0);
  assert.equal(vfx.bursts,1);assert.ok(results.some(c=>c.state==='fractured'));
  await assert.rejects(steel.submit({eventId:'wave:forged',point:[0,0,0],normal:[1,0,0],operations:[{id:'solid',amount:1}]}),/Reserved/);
  console.log('WAVE_BROWSER',director.stats,worlds.map(w=>[w.structureKey,w.health.get('solid')]));
 }finally{director.dispose();for(const w of worlds)w.dispose()}
});
test('mass event/target/visual admission caps and expiry, no extra physics objects',async()=>{
 const scene=new T.Scene(),visuals=new ShockwaveVisuals(scene),d=new ShockwaveDirector({visuals});
 const hp=new Map(Array.from({length:104},(_,i)=>['p'+i,100]));
 const fake={structureKey:'many',maximum:hp,health:hp,inFlight:false,resolveEffectPoint:id=>[Number(id.slice(1))%10,1,0],submitWave:async()=>({ok:true})};
 d.register(fake);
 for(let i=0;i<30;i++)d.submit({...e,id:'storm'+i},3);
 assert.equal(d.waves.length,8);assert.ok(d.stats.peakTargets<=12&&d.stats.dropped>=22&&visuals.peak<=2);
 for(let i=0;i<180;i++){
  const prev=d.stats.dispatched;d.tick(.02,3);await Promise.allSettled([...d.inFlight.values()]);await Promise.resolve();
  assert.ok(d.stats.dispatched-prev<=1);
 }
 assert.equal(d.waves.length,0);d.dispose();assert.equal(scene.children.length,0);
});
test('three original synthesized wave Foley variants have finite non-silent PCM',()=>{
 const a=synthShockwave(0),b=synthShockwave(1),c=synthShockwave(2);
 for(const x of [a,b,c])assert.ok(x.length>28000&&x.every(Number.isFinite)&&Math.max(...x)>.25&&Math.max(...x)<=.801);
 assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);
});
