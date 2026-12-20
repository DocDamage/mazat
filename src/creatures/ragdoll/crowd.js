// One scene, one authoritative 60 Hz clock/solver. Never simulate each mount
// in a separate director if bodies must collide across actor boundaries.
import {FixedStep} from '../core.js';
import {PhysicsDirector} from './director.js';
import {RagdollSolver} from './solver.js';
import {CollisionRuntime} from '../collision/runtime.js';
const p95=a=>a.length?[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0;
export class CrowdPhysics{
 constructor({world,maxBodies=512,cpuTargetMs=8,eventHandlers={},clock=()=>performance.now()}={}){
  if(!world?.groundHeight||!Number.isInteger(maxBodies)||maxBodies<1||!Number.isFinite(cpuTargetMs)||cpuTargetMs<=0)throw Error('Invalid crowd configuration');
  this.world=world;this.maxBodies=maxBodies;this.cpuTargetMs=cpuTargetMs;this.clock=clock;
  this.director=new PhysicsDirector({...eventHandlers,solver:new RagdollSolver({maxBodies})});
  this.fixed=new FixedStep(1/60,8);this.actors=new Map();this.samples=[];this.reserved=0;
 }
 add(binding,{model=null,mountRoot=null,animate=null,observe=true,canSwim=true,asset=null,collisionOptions={},collisionRuntime=null}={}){
  const id=binding?.actor;
  if(typeof id!=='string'||!id.length||id.includes('|')||this.actors.has(id)||binding.active)throw Error('Invalid or duplicate crowd actor');
  // Allow for both independently equipped hands, even after registration.
  const reserve=Math.max(binding.bodies.length,binding.entries.length+(binding.kind==='rider'?2:0));
  if(this.reserved+reserve>this.maxBodies)throw Error('Crowd body budget: registration refused before mutation');
  if(animate!==null&&typeof animate!=='function')throw Error('Invalid animation callback');
  const collision=model?(collisionRuntime??new CollisionRuntime({...collisionOptions,strictTiming:true})):null;
  if(collision)collision.world=this.world;
  this.director.bind(id,binding,{canSwim,asset});this.actors.set(id,{binding,model,mountRoot,animate,observe,collision,reserve});this.reserved+=reserve;
  return id;
 }
 remove(id){const a=this.actors.get(id);if(!a)return false;a.collision?.clear();this.director.clear(id);this.actors.delete(id);this.reserved-=a.reserve;return true}
 clear(){for(const id of [...this.actors.keys()])this.remove(id);this.fixed.reset();this.samples.length=0}
 setWorld(world){if(!world?.groundHeight)throw Error('Invalid crowd world');this.world=world;for(const a of this.actors.values()){if(a.collision){a.collision.world=world;a.collision.creatureRoot=null}a.binding.skinClearance.previous.clear()}}
 impact(id,event){return this.director.impact(id,event)}
 // Caller updates regular locomotion, paired mount clocks and combat inside
 // animate(h), never overwriting bones owned by an active ragdoll/recovery.
 advance(dt){
  const start=this.clock();let steps=0;
  this.fixed.advance(dt,h=>{
   steps++;
   for(const [id,a] of this.actors)if(!this.director.blocking(id)){a.animate?.(h);if(a.observe)this.director.observe(id,h,this.world)}
   this.director.step(h,this.world);
   for(const [id,a] of this.actors)if(!a.binding.active)this.director.applyVisual(id);
  });
  const ms=this.clock()-start;this.samples.push(ms);if(this.samples.length>120)this.samples.shift();
  return {steps,physicsMs:ms,p95Ms:p95(this.samples),overBudget:ms>this.cpuTargetMs,droppedSeconds:this.fixed.dropped};
 }
 // Run once per render AFTER host VRM.update, tissue and wardrobe animation.
 // Caller supplies current paired mount root; no expensive duplicate per-step
 // garment solve. External animation must not overwrite physics-owned bones.
 deform(id,dt,{mountRoot,weaponShape=null,water=false}={}){
  const a=this.actors.get(id);if(!a?.collision)return null;
  const root=mountRoot===undefined?a.mountRoot:mountRoot;
  if(root)a.collision.captureCreature(root);else{a.collision.creature=null;a.collision.creatureRoot=null}
  return a.collision.step(a.model,dt,{creatureRoot:root,weaponShape,water});
 }
 status(){return {actors:this.actors.size,reservedBodies:this.reserved,maxBodies:this.maxBodies,cpuTargetMs:this.cpuTargetMs,p95PhysicsMs:p95(this.samples),overBudget:p95(this.samples)>this.cpuTargetMs,droppedSeconds:this.fixed.dropped,physics:this.director.report()}}
}
