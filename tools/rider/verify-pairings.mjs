import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {PairedRider} from '../../src/creatures/paired.js';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
import {RIDER_CLIPS} from '../../src/creatures/rider/clips.js';
import {sampleRiderClip} from '../../src/creatures/rider/sample.js';
import {rotate} from '../../src/creatures/quaternion.js';
import {airborneExit} from '../../src/creatures/rider/pairing.js';
const root=resolve(process.argv[2]??'creature-assets'),riderRoot=resolve(process.argv[3]??'rider-assets');
const dt=1/60, results=[];
function avatar(){
 const scene=new T.Group(),bones={};
 for(const [name,parent,offset] of RIG_DATA){const b=new T.Bone();b.name=name;b.position.fromArray(offset);(parent?bones[parent]:scene).add(b);bones[name]=b}
 scene.updateMatrixWorld(true);return {scene,bones,humanoid:{getNormalizedBoneNode:k=>bones[k]??null},update(){}};
}
function prepare(r,key,velocity=[0,0,0]){
 r.resetRider();r.rider=new PairedRider({registry:r.registry,position:r.sockets[key].position});
 r.rider.velocity=velocity;r.controlRider=true;
}
function transfer(r,kind,side){
 let ticks=0,phaseError=0,fullError=0,minimumPlannedWeight=1,events=[];
 while(['mounting','catch','dismounting'].includes(r.rider.mode)&&ticks++<180){
   const oldMode=r.rider.mode;r.advance(dt);r.pose();events.push(...r.events.slice(-3));
   phaseError=Math.max(phaseError,Math.abs(r.riderFrame.phase-r.syncFrame.phase),Math.abs(r.animation.actions[r.syncFrame.name].time/r.animation.actions[r.syncFrame.name].getClip().duration-r.syncFrame.phase));
   for(const c of Object.values(r.ik??{})){if(c.weight>=.99)fullError=Math.max(fullError,c.error);if(c.planned>=.99)minimumPlannedWeight=Math.min(minimumPlannedWeight,c.weight)}
 }
 assert.ok(ticks>0&&ticks<180);assert.equal(r.rider.mode,kind.startsWith('mount')?'mounted':'free',kind+' '+side+' '+r.rider.mode);
 assert.ok(phaseError<1e-7,kind+' phase '+phaseError);assert.ok(fullError<.065,kind+' error '+fullError);
 return {kind,side,ticks,phaseError,fullError,minimumPlannedWeight};
}
function seated(r,seconds,input){
 r.setInput(input);let max=0,hip=0;
 for(let i=0;i<seconds*60;i++){r.advance(dt);r.pose();for(const c of Object.values(r.ik??{}))if(c.planned>=.99)max=Math.max(max,c.error);hip=Math.max(hip,r.model.bones.hips.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3().fromArray(r.sockets.seat.position)));}
 assert.equal(r.rider.mode,'mounted');assert.ok(hip<1e-6);assert.ok(max<.065,'mounted error '+max);return {max,hip,clip:r.syncFrame.name};
}
for(const id of ['horse','dragon','griffin','riverdrake','wolf']){
 const m=JSON.parse(await readFile(resolve(root,id,id+'.creature.json'))),r=new CreaturePreview(new T.Scene()),a=avatar();r.scene.add(a.scene);r.setModel(a);
 await r.load(await readFile(resolve(root,id,id+'.glb')),m);
 if(!m.capabilities.mount){assert.equal(r.mount(),false);results.push({id,petOnly:true});r.clear();continue}
 const out={id,transfers:[],mounted:[]};results.push(out);
 for(const side of ['L','R']){
   prepare(r,'entry'+side);assert.ok(r.mount(side),JSON.stringify(r.status()));
   out.transfers.push(transfer(r,'mountGround',side));
   out.mounted.push(seated(r,1,{throttle:0,turn:0,run:false}),seated(r,1,{throttle:1,run:false}),seated(r,1,{throttle:1,run:true}));
   r.setInput({throttle:0,turn:0,run:false});for(let i=0;i<180;i++)r.advance(dt);
   assert.ok(r.dismount(),JSON.stringify(r.status()));out.transfers.push(transfer(r,'dismountGround',side));
 }
 if(!m.capabilities.flight){
   for(const side of ['L','R']){
     r.controller.state.mode='fall';r.controller.state.position=[0,20,0];r.controller.state.speed=2;r.controller.state.velocity=[0,0,2];r.setInput({throttle:0,pitch:0,turn:0});r.sync(0);
     prepare(r,'catch'+side,r.sockets['catch'+side].velocity);assert.ok(r.mount(side));assert.equal(r.rider.mode,'catch');
     out.transfers.push(transfer(r,'mountAirFall',side));assert.ok(r.dismount());out.transfers.push(transfer(r,'dismountAirFall',side));
   }
 }
 if(m.capabilities.flight){
   for(const side of ['L','R']){
     r.controller.state.mode='flight';r.controller.state.position=[0,20,0];r.controller.state.speed=8;r.controller.state.velocity=[0,0,8];r.setInput({throttle:.6,pitch:0,turn:0});r.advance(dt);
     prepare(r,'catch'+side,r.sockets['catch'+side].velocity);assert.ok(r.mount(side));assert.equal(r.rider.mode,'catch');
     out.transfers.push(transfer(r,'mountAir',side));out.mounted.push(seated(r,1,{throttle:.6,turn:.4,pitch:0}));
     r.command('maneuver',side==='L'?'rollLeft':'rollRight');r.advance(dt);
     out.mounted.push(seated(r,1,{throttle:.6,turn:0,pitch:0}));assert.ok(r.dismount());
     out.transfers.push(transfer(r,'dismountAir',side));
     const expected=airborneExit(r.sockets,side,r.previousSockets,dt);
     const impulse=rotate(r.sockets.seat.rotation,[side==='L'?2.1:-2.1,1.6,-.5]);
     const error=Math.hypot(...r.rider.velocity.map((v,i)=>v-expected.velocity[i]-impulse[i]));
     assert.ok(error<1e-6,'release velocity '+error);out.transfers.at(-1).releaseVelocityError=error;
   }
 }
 if(m.capabilities.swim){
   r.setWater(true);r.controller.state.mode='swim';r.controller.state.position=[0,2.3,0];r.controller.state.speed=0;r.controller.state.velocity=[0,0,0];r.setInput({throttle:0,turn:0,pitch:0});r.sync(0);
   for(const side of ['L','R']){
     prepare(r,'entry'+side);assert.ok(r.mount(side),JSON.stringify(r.status()));
     out.transfers.push(transfer(r,'mountWater',side));out.mounted.push(seated(r,1,{throttle:0,turn:0,pitch:0}));assert.ok(r.dismount());out.transfers.push(transfer(r,'dismountWater',side));
   }
 }
 // Isolate every creature clip with a matching ride/brace pose; compare
 // actual animated socket transforms at five phases, including endpoints.
 out.audition={clipCount:0,samples:0,maxError:0};
 for(const k of Object.keys(r.asset.clips)){
   const cap=k[0].toUpperCase()+k.slice(1),name=['brace'+cap,'ride'+cap].find(n=>RIDER_CLIPS[n]);if(!name)continue;
   out.audition.clipCount++;
   const action=r.animation.actions[k];
   r.animation.mixer.stopAllAction();action.reset().play();action.paused=true;
   for(const phase of [0,.25,.5,.75,1]){
     action.time=phase*action.getClip().duration;r.animation.mixer.update(0);r.asset.root.updateWorldMatrix(true,true);
     const sockets=r.sampler.sample(0),frame=sampleRiderClip(name,phase);
     const report=r.riderPose.apply({...sockets.seat,mode:'mounted'},sockets,{name:k,phase},'L',frame);
     for(const c of Object.values(report))if(c.planned>=.99)out.audition.maxError=Math.max(out.audition.maxError,c.error);
     out.audition.samples++;
   }
 }
 assert.ok(out.audition.maxError<.065,id+' isolated pose error '+out.audition.maxError);
 r.clear();
}
const bytes=await readFile(resolve(riderRoot,'rider-reference.glb'));
const actual=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const names=new Set(actual.animations.map(a=>a.name.replace(/^Rider_/,'')));
assert.equal(actual.animations.length,Object.keys(RIDER_CLIPS).length);
for(const [name,c] of Object.entries(RIDER_CLIPS)){
 assert.ok(names.has(name),name);const clip=actual.animations.find(a=>a.name==='Rider_'+name||a.name===name);assert.ok(clip.validate(),name);
 assert.ok(Math.abs(clip.duration-c.duration)<.07,name+' duration '+clip.duration);
 assert.ok(clip.tracks.some(t=>t.name.endsWith('.quaternion')&&t.values.some((v,i)=>i>=4&&Math.abs(v-t.values[i%4])>.001)),name+' no motion');
}
console.log(JSON.stringify({riderGlbClips:names.size,results},null,2));
