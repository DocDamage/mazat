import * as T from 'three';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {PairedRider} from '../../src/creatures/paired.js';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
import {ATTACKS} from '../../src/creatures/mounted-combat/catalog.js';
import {mix} from '../../src/creatures/core.js';
const root=resolve(process.argv[2]??'creature-assets'),dt=1/60;
function avatar(){
 const scene=new T.Group(),bones={};for(const [name,parent,offset] of RIG_DATA){const b=new T.Bone();b.name=name;b.position.fromArray(offset);(parent?bones[parent]:scene).add(b);bones[name]=b}scene.updateMatrixWorld(true);
 return {scene,bones,humanoid:{getNormalizedBoneNode:k=>bones[k]??null},update(){}};
}
async function make(id,mode){
 const m=JSON.parse(await readFile(resolve(root,id,id+'.creature.json'))),r=new CreaturePreview(new T.Scene()),a=avatar();r.scene.add(a.scene);r.setModel(a);
 await r.load(await readFile(resolve(root,id,id+'.glb')),m);
 if(m.capabilities.mount){
  r.rider=new PairedRider({registry:r.registry,position:r.sockets.entryL.position});r.controlRider=true;
  assert.ok(r.mount('L'),id+' mount');for(let i=0;i<120;i++)r.advance(dt);assert.equal(r.rider.mode,'mounted');
 }
 if(mode==='flight'){Object.assign(r.controller.state,{mode:'flight',position:[0,20,0],speed:14,velocity:[0,0,14]});r.setInput({throttle:.6,pitch:0,turn:.05});r.advance(dt)}
 if(mode==='swim'){r.setWater(true,12);Object.assign(r.controller.state,{mode:'swim',position:[0,3,0],speed:2,velocity:[0,0,2]});r.setInput({throttle:.35,pitch:-.1});r.advance(dt)}
 r.controller.stamina=1;r.combat.cooldown=0;return r;
}
const runs=[
 ['horse','ground','swordSlash'],['horse','ground','biteAndSlash'],['horse','ground','kick'],
 ['dragon','flight','diveAndLance'],['dragon','flight','airClawAndSlash'],
 ['griffin','flight','airBiteAndBow'],['griffin','flight','airSlash'],
 ['riverdrake','swim','swimBiteAndThrust'],['riverdrake','swim','waterSlash'],
 ['dragon','swim','swimBiteAndHarpoon'],['wolf','ground','bite']
];
const report=[];
for(const [id,mode,name] of runs){
 const r=await make(id,mode);assert.ok(r.attack(name),id+' '+name+' unavailable');
 let phaseError=0,ikError=0,weaponTravel=0,last=null,blocked=0,activeSamples=0,seen=new Map(),projectile=null;
 for(let i=0;i<150&&r.combat.move;i++){
  r.advance(dt);const m=r.combat.move;if(!m)break;
  for(const actor of ['creature','rider']){
   const f=r.combat.frame(actor);if(!f)continue;
   if(actor==='creature'){phaseError=Math.max(phaseError,Math.abs(r.syncFrame.phase-f.phase),Math.abs(r.animation.actions[f.name].time/r.animation.actions[f.name].getClip().duration-f.phase))}
   else phaseError=Math.max(phaseError,Math.abs(r.riderFrame.phase-f.phase));
   const v=actor==='rider'?r.weaponSample:r.combatVolumes()[actor];
   if(actor==='rider'&&v){if(last)weaponTravel+=Math.hypot(...last.map((x,j)=>x-v.shape.b[j]));last=v.shape.b;if(v.blocked)blocked++}
   if(v&&f.track.active&&f.phase>=f.track.active[0]&&f.phase<=f.track.active[1]){
    activeSamples++;if(!v.blocked&&!seen.has(actor))seen.set(actor,mix(v.shape.a,v.shape.b,.75));
   }
  }
  for(const c of Object.values(r.ik??{}))if(c.weight>=.99)ikError=Math.max(ikError,c.error);
  if(!projectile&&r.combat.projectiles.items.length){const p=r.combat.projectiles.items[0];projectile=p.position.map((v,j)=>v+p.velocity[j]*.07)}
 }
 assert.ok(phaseError<1e-7,id+' '+name+' phase '+phaseError);assert.ok(ikError<.12,id+' '+name+' grip '+ikError);
 for(const t of ATTACKS[name].tracks)if(t.active)assert.ok(seen.has(t.actor),id+' '+name+' never clear '+t.actor);
 if(ATTACKS[name].tracks.some(t=>t.projectile))assert.ok(projectile,id+' '+name+' no projectile');
 r.clear();
 // Replay the same deterministic starting state with standalone stationary
 // targets placed on a previously measured swing path, not parented to weapon.
 const replay=await make(id,mode);
 for(const [actor,p] of seen){replay.addTarget(actor,p);const t=replay.targets.at(-1);t.health=200;t.radius=.20;t.halfHeight=.15}
 if(projectile){replay.addTarget('rider',projectile);const t=replay.targets.at(-1);t.radius=.55;t.halfHeight=.35}
 // Aim by default along the creature's forward axis in both passes.
 replay.aimTarget=null;replay.combatRig.aimAt(null);
 assert.ok(replay.attack(name));let hits=[];
 for(let i=0;i<180;i++){replay.advance(dt);hits.push(...replay.combat.lastHits)}
 const types=[...new Set(hits.map(h=>h.strike))];
 for(const t of ATTACKS[name].tracks)if(t.active||t.projectile)assert.ok(types.includes(t.name),id+' '+name+' did not hit '+t.name+' '+JSON.stringify(hits));
 const unique=new Set(hits.map(h=>h.attack+':'+h.strike+':'+h.target));assert.equal(unique.size,hits.length);
 report.push({id,mode,name,phaseError,ikError,weaponTravel,blocked,activeSamples,hits:hits.map(h=>({strike:h.strike,damage:h.damage,target:h.target,projectile:!!h.projectile}))});
 replay.clear();
}
console.log(JSON.stringify({runs:report},null,2));
