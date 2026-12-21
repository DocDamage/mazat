import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {DestructionFX} from '../../src/kinds/structure/advanced/destruction-fx.js';
import {DestructionAudio} from '../../src/kinds/structure/advanced/destruction-audio.js';
import {FX_MATERIALS,FX_LIMITS,channels} from '../../src/kinds/structure/advanced/destruction-fx-profile.js';
import {synthImpact,MATERIAL_AUDIO} from '../../src/kinds/structure/advanced/impact-audio-bank.js';
import {EffectsRuntime} from '../../src/kinds/structure/advanced/effects-runtime.js';
import {SecondaryDirector} from '../../src/kinds/structure/advanced/secondary-director.js';
const sha='a'.repeat(64),manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:'solid',piece:'steel_beam',maxHealth:120,state:'intact',translation:[0,0,0]}]};
const profile={kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.5,nodes:[{id:'solid',weight:1,capacity:10,foundation:true,supports:[],material:'steel'}]};
const factory=()=>{const w=new Worker(new URL('./stress-worker-node.mjs',import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
const packet=(i,kind='concrete',extra={})=>({world:'test',piece:String(i),kind,damage:1,broken:true,internal:false,point:[0,1,0],normal:[0,1,0],...extra});
test('material-specific profiles and 15 deterministic bounded original PCM variations',()=>{
 for(const kind of Object.keys(FX_MATERIALS)){
  assert.ok(channels(packet(0,kind)).length>=2);
  for(let v=0;v<3;v++){
   const a=synthImpact(kind,v);assert.ok(a.length>10000&&a.every(Number.isFinite)&&Math.max(...a)<=.781&&Math.min(...a)>=-.781);
   assert.ok(a.some(x=>Math.abs(x)>.25));assert.ok(a[0]===0);assert.ok(Math.abs(a.at(-1))<.01);
   assert.notDeepEqual(a,synthImpact(kind,(v+1)%3));
  }
 }
 assert.ok(channels(packet(0,'steel')).some(c=>c[0]==='sparks'));
 assert.ok(!channels(packet(0,'steel',{internal:true})).some(c=>c[0]==='sparks'));
 assert.ok(channels(packet(0,'concrete')).some(c=>c[0]==='smoke'));
 assert.ok(!channels(packet(0,'wood')).some(c=>c[0]==='smoke'));
});
test('actual Three GPU buffer creation, bounded burst pressure, dedup and distance culling',()=>{
 const scene=new T.Scene(),fx=new DestructionFX({root:scene}),view=new T.Vector3(0,2,4);
 try{
  for(let i=0;i<120;i++)fx.submit(packet(i));
  assert.equal(fx.stats.queued,64);assert.equal(fx.stats.dropped,56);
  fx.submit(packet(0));assert.equal(fx.stats.merged,1);
  for(let i=0;i<80;i++){
   fx.tick(.016,view,{quality:3,frameMs:40});
   assert.ok(fx.stats.particles<=FX_LIMITS[3].particles&&fx.stats.emitters<=FX_LIMITS[3].emitters);
  }
  assert.equal(fx.stats.queued,0);assert.ok(fx.stats.peakParticles>0);
  const g=fx.particles.g;assert.equal(g.attributes.position.count,768);assert.ok(g.attributes.motion.array.some(x=>x>0));
  for(let i=0;i<250;i++)fx.tick(.016,view,{quality:3});
  assert.equal(fx.stats.particles,0);assert.equal(fx.particles.mesh.visible,false);
  fx.submit(packet('far','steel',{point:[1000,0,0]}));fx.tick(.016,view,{quality:3});assert.equal(fx.stats.particles,0);
 }finally{fx.dispose();assert.equal(scene.children.length,0)}
});
test('committed primary and secondary damage only, no duplicate, failed or repair FX',async()=>{
 const rows=[],sink={submit:r=>rows.push(r)},d=new SecondaryDirector(),a=new EffectsRuntime(manifest,profile,{structureKey:'a',workerFactory:factory,commitStates:()=>true,effects:sink}),b=new EffectsRuntime(manifest,profile,{structureKey:'b',workerFactory:factory,commitStates:()=>true,effects:sink});
 d.register(a);d.register(b);
 const hit={eventId:'direct',point:[1,2,3],normal:[0,0,1],impulse:[0,0,-4],operations:[{id:'solid',amount:50}]};
 try{
  await a.submit(hit);assert.equal(rows.length,1);assert.deepEqual(rows[0].point,[1,2,3]);assert.equal(rows[0].kind,'steel');
  await a.submit(hit);assert.equal(rows.length,1);
  // Real V15 event route from a host-provided contact packet.
  let emit;d.watch({}, {world:'a',piece:'solid',token:'frag',material:'stone',lineage:a.lineages.get('solid')},(_body,cb)=>{emit=cb;return ()=>{}});
  d.tick(.1);emit({begin:true,targetWorld:'b',targetPiece:'solid',point:[4,5,6],normal:[0,1,0],relativeVelocity:[0,-5,0],closingSpeed:5,normalImpulse:500,mass:270});
  d.tick(.1);await Promise.allSettled([...d.inFlight.values()]);assert.equal(rows.length,2);assert.deepEqual(rows[1].point,[4,5,6]);assert.ok(b.health.get('solid')<120);
  await a.submit({...hit,eventId:'repair',operations:[{id:'solid',amount:999}]},{repair:true});assert.equal(rows.length,2);
  await assert.rejects(a.submit({...hit,eventId:'bad',operations:[{id:'no',amount:2}]}));assert.equal(rows.length,2);
 }finally{d.dispose();a.dispose();b.dispose()}
});
test('WebAudio bank preparation, bounded spatial voice reuse and cleanup using host fixture',()=>{
 const param=()=>({value:0,setValueAtTime(v){this.value=v}});
 const node=()=>({connect(){},disconnect(){}});
 const sources=[];
 const ctx={state:'running',currentTime:0,destination:node(),createGain:()=>({...node(),gain:param()}),createPanner:()=>({...node(),positionX:param(),positionY:param(),positionZ:param()}),createBuffer:(c,n,r)=>({length:n,sampleRate:r,copyToChannel(a){assert.equal(a.length,n)}}),createBufferSource:()=>{const s={...node(),playbackRate:param(),start(){},stop(){}};sources.push(s);return s}};
 const audio=new DestructionAudio(ctx,{maxVoices:3});
 audio.prepare();assert.equal(audio.bank.size,Object.keys(MATERIAL_AUDIO).length);
 for(let i=0;i<3;i++)assert.ok(audio.play(packet(i,'steel'),3));
 assert.equal(audio.active,3);assert.equal(audio.play(packet(4),3),false);
 sources[0].onended();assert.equal(audio.active,2);assert.ok(audio.play(packet(5,'glass'),3));audio.dispose();assert.equal(audio.active,0);
});
