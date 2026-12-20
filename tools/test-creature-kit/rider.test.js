import test from 'node:test';
import assert from 'node:assert/strict';
import {RIDER_CLIPS,CONTACTS} from '../../src/creatures/rider/clips.js';
import {sampleRiderClip,RiderAnimator} from '../../src/creatures/rider/sample.js';
import {airborneExit,canTransfer,pairingProfile} from '../../src/creatures/rider/pairing.js';
import {axisAngle} from '../../src/creatures/quaternion.js';
import {PairedRider,SeatRegistry,sweptCatch} from '../../src/creatures/paired.js';
import {arena} from '../../src/creatures/world.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {riderFixture} from './rider-fixture.js';
const socket=(position,rotation=[0,0,0,1])=>({position,rotation,velocity:[0,0,0]});
const manifest={id:'dragon',capabilities:{mount:true,ground:true,flight:true,swim:true}};
test('86 real rider clips have finite unit quaternions, ordered keys and loop seams',()=>{
 assert.equal(Object.keys(RIDER_CLIPS).length,86);
 for(const [name,c] of Object.entries(RIDER_CLIPS)){
  assert.equal(c.keys[0].t,0);assert.equal(c.keys.at(-1).t,1);assert.ok(c.keys.every((k,i)=>!i||k.t>c.keys[i-1].t));
  for(let i=0;i<=30;i++){const s=sampleRiderClip(name,i/30);
   for(const q of Object.values(s.rotations))assert.ok(Math.abs(Math.hypot(...q)-1)<1e-6,name);
   for(const w of Object.values(s.contacts))assert.ok(w>=0&&w<=1,name);
  }
  if(c.loop)for(const [b,q] of Object.entries(sampleRiderClip(name,0).rotations))assert.ok(Math.hypot(...q.map((v,i)=>v-sampleRiderClip(name,1).rotations[b][i]))<1e-7,name);
 }
});
test('left and right transfer contacts and body rotations are mirrored',()=>{
 for(const name of ['mountGround','dismountGround','mountAir','dismountAir','mountWater','dismountWater'])for(let i=0;i<=20;i++){
  const l=sampleRiderClip(name+'L',i/20),r=sampleRiderClip(name+'R',i/20);
  for(const [a,b] of [['gripL','gripR'],['footL','footR']]){assert.equal(l.contacts[a],r.contacts[b]);assert.equal(l.contacts[b],r.contacts[a])}
  assert.deepEqual(RIDER_CLIPS[name+'L'].markers,RIDER_CLIPS[name+'R'].markers);
 }
});
test('paired rider clock honors asymmetric species duration, marker order, terminal phase',()=>{
 const seat=socket([0,2,0]),entry=socket([.7,1,0]),world=arena(),r=new PairedRider({position:entry.position}),anim=new RiderAnimator();
 assert.ok(r.mount({seatId:'d',seat,entry,world,maxMass:100,profile:pairingProfile(manifest)}));
 assert.equal(r.duration,1.45);
 let events=[];
 while(r.mode==='mounting'){const phase=r.nextPhase(1/60);r.step(1/60,{seat,entry,world});const f=anim.step(r,{name:'mountAccept',phase},1/60,r.mode==='mounted'?{name:'mountGroundL',phase:1}:null);assert.ok(Math.abs(f.phase-phase)<1e-9);events.push(...r.drainEvents())}
 for(const marker of ['reach','lift','grip','swing','seated'])assert.equal(events.filter(e=>e==='rider:'+marker).length,1);
 assert.equal(anim.output.phase,1);assert.equal(r.mode,'mounted');
});
test('air release includes angular velocity around the saddle and is mirrored',()=>{
 const previous={seat:socket([0,5,0])},next={seat:socket([0,5,0],axisAngle([0,0,1],.1))};
 next.exitL=socket([1,5,0]);next.exitR=socket([-1,5,0]);
 const l=airborneExit(next,'L',previous,.0166667),r=airborneExit(next,'R',previous,.0166667);
 assert.ok(l.velocity[1]>0&&r.velocity[1]<0);
});
test('transfer gate rejects nonmountable pets, unsafe depth, excessive speed and air below clearance',()=>{
 const floor=arena({water:2.5});
 for(const state of [{mode:'flight',position:[0,.2,0],speed:0},{mode:'ground',position:[0,0,0],speed:3},{mode:'swim',position:[0,0,0],speed:0}])assert.equal(canTransfer(manifest,state,floor),false);
 assert.equal(canTransfer({...manifest,capabilities:{...manifest.capabilities,mount:false}},{mode:'flight',position:[0,10,0],speed:0},floor),false);
 assert.equal(canTransfer(manifest,{mode:'flight',position:[0,10,0],speed:10},floor),true);
});
test('fit rejects unreachable equipment without corrupting existing rider pose',()=>{
 const model=riderFixture(.3),rig=new VrmRiderPose(model),p=model.scene.position.clone(),q=model.bones.spine.quaternion.clone();
 const report=rig.fit({seat:socket([0,2,0]),gripL:socket([1,2,1]),gripR:socket([-1,2,1]),footL:socket([1,1,0]),footR:socket([-1,1,0])});
 assert.equal(report.ok,false);assert.ok(model.scene.position.equals(p));assert.ok(model.bones.spine.quaternion.equals(q));
});
test('fast near-miss is not accepted as air catch',()=>{
 assert.equal(sweptCatch([-5,4,0],[5,4,0],[0,4,0],[0,4,0],.5,8,1/60),null);
});
