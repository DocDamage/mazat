import test from 'node:test';
import assert from 'node:assert/strict';
import {capsule,sphere,closestSegments,sweepCapsules} from '../../src/creatures/mounted-combat/geometry.js';
import {ATTACKS,WEAPONS} from '../../src/creatures/mounted-combat/catalog.js';
import {MountedCombat} from '../../src/creatures/mounted-combat/engine.js';
import {ProjectileSystem} from '../../src/creatures/mounted-combat/projectiles.js';
import {resolveDamage} from '../../src/creatures/mounted-combat/damage.js';
import {RIDER_CLIPS} from '../../src/creatures/rider/clips.js';
import {arena} from '../../src/creatures/world.js';
import {chooseMountScale,scaledSockets,scaledManifest} from '../../src/creatures/three/body-fit.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {riderFixture} from './rider-fixture.js';
const P=[0,2,0],Q=[1,2,0],shape=sphere(P,.12);
const target=(id='target',position=P,extra={})=>({id,position:[...position],previous:[...position],radius:.12,health:100,team:'enemy',...extra});
const volume={shape,origin:P,direction:[1,0,0],velocity:[0,0,0]};
const context=(mode='ground',overrides={})=>({mode,mounted:true,transitioning:false,maneuver:false,stamina:1,clips:Object.fromEntries(Object.values(ATTACKS).flatMap(m=>m.tracks.filter(t=>t.actor==='creature').map(t=>[t.clip,{}]))),sockets:Object.fromEntries(['mouth','clawR','tailTip','hindFootR'].map(k=>[k,{position:P}])),weaponAvailable:()=>true,medium:mode==='swim'?'wet':'dry',owner:'player',team:'player',consume(){},...overrides});
function run(engine,c,targets,world=arena(),volumes={rider:volume,creature:volume},count=150){
 const hits=[];for(let i=0;i<count;i++){engine.begin(1/60,c);hits.push(...engine.finish(1/60,c,volumes,targets,world))}return hits;
}
test('all 36 actions use valid named clips, active windows, durations and weapons',()=>{
 assert.equal(Object.keys(ATTACKS).length,36);
 for(const [name,m] of Object.entries(ATTACKS)){assert.ok(m.duration>0&&m.cost>0);for(const t of m.tracks){
  assert.ok(t.at+t.duration<=m.duration+1e-8);
  if(t.actor==='rider'){assert.ok(WEAPONS[t.weapon]&&RIDER_CLIPS[t.clip],name)}
  if(t.active)assert.ok(t.active[0]>=0&&t.active[1]<=1&&t.active[1]>t.active[0]);
 }}
});
test('continuous sweep catches high-speed blade and moving capsule with exact interval clipping',()=>{
 const a=capsule([-12,2,0],[-12,3,0],.02),b=capsule([12,2,0],[12,3,0],.02);
 const c=sphere([0,2.5,0],.02);
 const hit=sweepCapsules(a,b,c,c);assert.ok(hit&&Math.abs(hit.t-.5)<.005);
 assert.equal(sweepCapsules(a,b,c,c,{from:0,to:.3}),null);
 assert.ok(sweepCapsules(c,c,sphere([-12,2.5,0],.02),sphere([12,2.5,0],.02)));
});
test('swept capsule detects rotation through target and rejects spatial-only or near misses',()=>{
 const a=capsule([0,0,0],[3,0,0],.04),b=capsule([0,0,0],[0,0,3],.04),c=sphere([1,0,1],.04);
 assert.ok(sweepCapsules(a,b,c,c));assert.equal(sweepCapsules(a,b,sphere([1,.2,1],.04),sphere([1,.2,1],.04)),null);
 assert.equal(sweepCapsules(sphere([0,0,0],.1),sphere([4,0,0],.1),sphere([1,0,0],.1),sphere([5,0,0],.1)),null);
});
test('degenerate segments and parallel segments remain finite',()=>{
 assert.equal(closestSegments(P,P,Q,Q).distance,1);
 assert.equal(closestSegments([0,0,0],[3,0,0],[0,1,0],[3,1,0]).distance,1);
});
test('early and late crossing do not hit outside weapon active window',()=>{
 const e=new MountedCombat(),c=context(),t=target();assert.ok(e.start('swordSlash',c));
 const away={...volume,shape:sphere([30,2,0],.03)};
 for(let i=0;i<10;i++){e.begin(1/60,c);e.finish(1/60,c,{rider:volume},[t],arena())}
 assert.equal(t.health,100);run(e,c,[t],arena(),{rider:away},130);assert.equal(t.health,100);
});
test('one damage per strike, excludes friendly, defeated and invulnerable targets',()=>{
 const e=new MountedCombat(),c=context(),t=target(),friends=[target('friend',P,{team:'player'}),target('dead',P,{health:0}),target('immune',P,{invulnerable:true})];
 assert.ok(e.start('swordSlash',c));const hits=run(e,c,[t,...friends]);assert.equal(hits.length,1);assert.equal(t.health,76);assert.equal(friends[0].health,100);
});
test('pair clocks synchronize both actors with offsets, combo hits once per actor',()=>{
 const e=new MountedCombat(),c=context(),t=target();assert.ok(e.start('biteAndSlash',c));const hits=[];
 for(let i=0;i<120;i++){e.begin(1/60,c);if(e.move){const ct=e.frame('creature'),rt=e.frame('rider');if(ct&&rt){assert.ok(Math.abs(ct.phase-Math.min(1,e.move.time/ct.track.duration))<1e-8);assert.ok(Math.abs(rt.phase-Math.min(1,(e.move.time-rt.track.at)/rt.track.duration))<1e-8)}}hits.push(...e.finish(1/60,c,{rider:volume,creature:volume},[t],arena()))}
 assert.deepEqual(hits.map(h=>h.strike).sort(),['creature','rider']);assert.equal(t.health,56);
});
test('water combos, air combos, and wrong-medium rejection',()=>{
 for(const [name,mode,world] of [['diveAndLance','flight',arena()],['swimBiteAndThrust','swim',arena({water:5})]]){
  const e=new MountedCombat(),c=context(mode),t=target();assert.ok(e.start(name,c));assert.equal(run(e,c,[t],world).length,2);
 }
 const e=new MountedCombat(),c=context('ground'),t=target();assert.ok(e.start('swordSlash',c));assert.equal(run(e,c,[t],arena({water:5})).length,0);
});
test('attack gating rejects no rider, missing clip, unsupported mode, transition, low stamina',()=>{
 const e=new MountedCombat();
 assert.equal(e.start('swordSlash',context('ground',{mounted:false})),false);
 assert.equal(e.start('biteAndSlash',context('ground',{clips:{}})),false);
 assert.equal(e.start('waterThrust',context()),false);
 assert.equal(e.start('bite',context('ground',{transitioning:true})),false);
 assert.equal(e.start('bite',context('ground',{stamina:.01})),false);
 assert.equal(e.start('airBow',context('flight',{medium:'wet'})),false);
 assert.ok(e.start('bite',context('ground',{mounted:false})));
});
test('mode changes cancel before any active hit; buffered chain consumes only on start',()=>{
 const e=new MountedCombat(),spent=[],c=context('ground',{consume:v=>spent.push(v)}),t=target();assert.ok(e.start('swordSlash',c));
 for(let i=0;i<35;i++){e.begin(1/60,c);e.finish(1/60,c,{rider:volume},[t],arena())}
 assert.ok(e.request('swordBackslash',c));assert.equal(spent.length,1);
 run(e,c,[t],arena(),{rider:volume},90);assert.equal(spent.length,2);
 const f=new MountedCombat(),x=target();assert.ok(f.start('swordSlash',c));f.begin(.1,context('flight'));assert.equal(f.move,null);assert.equal(run(f,c,[x]).length,0);
});
test('world obstacle blocks actual weapon-to-contact segment',()=>{
 const e=new MountedCombat(),c=context(),t=target('x',[1,2,0]),v={...volume,shape:capsule(P,[1.5,2,0],.06)};
 assert.ok(e.start('swordSlash',c));assert.equal(run(e,c,[t],arena({obstacles:[{center:[.45,2,0],radius:.25}]}),{rider:v}).length,0);
});
test('ranged release spawns exactly one projectile, moving target and world collision respected',()=>{
 const e=new MountedCombat(),c=context(),t=target('x',[3,1.95,0],{radius:.3});assert.ok(e.start('bowShot',c));
 const hits=run(e,c,[t],arena(),{rider:volume},120);assert.equal(hits.length,1);assert.equal(t.health,75);assert.equal(e.drain().filter(x=>x.type==='release').length,1);
 const p=new ProjectileSystem();p.spawn({kind:'arrow',position:P,direction:[1,0,0],damage:20,team:'player'});const wall=arena({obstacles:[{center:[1,2,0],radius:.4}]});const other=target('w',[2,2,0],{radius:.3});
 for(let i=0;i<15;i++)p.step(1/60,[other],wall);assert.equal(other.health,100);assert.equal(p.items.length,0);
});
test('water bolt drag and waterline termination, no dry/wet leakage',()=>{
 const p=new ProjectileSystem(),world=arena({water:5});const t=target('wet',[2,2,0],{radius:.4});
 p.spawn({kind:'bolt',position:P,direction:[1,0,0],damage:27,team:'player'});
 let hits=[];for(let i=0;i<30;i++)hits.push(...p.step(1/60,[t],world));assert.equal(hits.length,1);assert.equal(t.health,73);
 p.spawn({kind:'arrow',position:[0,6,0],direction:[0,-1,0],damage:20,team:'player'});const below=target('below',[0,4,0],{radius:.2});for(let i=0;i<30;i++)p.step(1/60,[below],world);assert.equal(below.health,100);
});
test('directional block, parry, armor and stagger resolve once with actual damage',()=>{
 const t=target('t',P,{guard:true,parry:true,forward:[1,0,0],armor:.2});
 const base={damage:30,team:'player',source:Q};assert.equal(resolveDamage(t,base).damage,0);
 t.parry=false;assert.equal(resolveDamage(t,base).damage,6);
 assert.equal(resolveDamage(t,{...base,source:[-1,2,0],stagger:.4}).damage,24);assert.equal(t.stagger,.4);
});
test('mount fit searches uniform scale without changing avatar geometry or original sockets',()=>{
 const rig=new VrmRiderPose(riderFixture(.65)),sock=(position)=>({position,rotation:[0,0,0,1],velocity:[0,0,0]});
 const sockets={seat:sock([0,1.7,0]),gripL:sock([.25,1.84,.4]),gripR:sock([-.25,1.84,.4]),footL:sock([.4,1.02,.05]),footR:sock([-.4,1.02,.05])};
 const before=structuredClone(sockets),root=rig.root.scale.clone();const choice=chooseMountScale(rig,sockets,[0,0,0],1);
 assert.ok(choice.ok);assert.ok(rig.fit(scaledSockets(sockets,[0,0,0],choice.scale)).ok);assert.deepEqual(sockets,before);assert.ok(root.equals(rig.root.scale));
});
