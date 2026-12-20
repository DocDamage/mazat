import {CrowdPhysics} from './crowd.js';
import {ThreadedRagdollSolver} from '../physics-workers/threaded-solver.js';
import {StrainDispatcher} from '../physics-workers/strain-dispatcher.js';
import {BackendPolicy} from '../physics-workers/backend-policy.js';
import {EquipmentDispatcher} from '../physics-workers/equipment-dispatcher.js';
const p95=a=>a.length?[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:0;
// Explicit opt-in to async scene hosting. Original synchronous CrowdPhysics
// remains available; use exactly one director per scene.
export class ThreadedCrowdPhysics extends CrowdPhysics{
 constructor({pool=null,islandPadding=.25,links=()=>[],backend='auto',gpu=null,beforeTick=null,...options}={}){
  super(options);this.pool=pool;this.gpu=gpu;this.busy=false;this.phase='idle';this.mutations=[];this.beforeTick=beforeTick;
  this.director.solver=new ThreadedRagdollSolver({pool,gpu,padding:islandPadding,links,maxBodies:this.maxBodies});
  this.dispatcher=new StrainDispatcher(pool);this.policy=new BackendPolicy({mode:backend});this.equipmentPolicy=new BackendPolicy({mode:backend});this.equipment=new EquipmentDispatcher(pool);
 }
 requireIdle(){if(this.busy)throw Error('Crowd tick in flight; queue mutation for next tick')}
 add(...args){this.requireIdle();return super.add(...args)}
 remove(...args){this.requireIdle();return super.remove(...args)}
 clear(){this.requireIdle();this.mutations.length=0;return super.clear()}
 setWorld(world){this.requireIdle();return super.setWorld(world)}
 impact(...args){if(this.busy&&this.phase!=='animate')throw Error('Queue impact for next tick');return super.impact(...args)}
 deform(...args){this.requireIdle();return super.deform(...args)}
 advance(dt){this.requireIdle();return super.advance(dt)}
 enqueue(callback){if(typeof callback!=='function')throw Error('Invalid crowd mutation');this.mutations.push(callback)}
 async advanceAsync(dt){
  this.requireIdle();if(!Number.isFinite(dt)||dt<0)throw Error('Invalid frame delta');
  const start=this.clock();let steps=0;this.fixed.acc+=dt;this.busy=true;
  try{
   // Keep simulation-time debt instead of silently skipping any physical tick.
   // Limit catch-up work per call; observable backlog is a release gate.
   while(this.fixed.acc+1e-10>=this.fixed.h&&steps<this.fixed.max){
    this.phase='mutation';this.busy=false;
    try{for(const mutate of this.mutations.splice(0)){const result=mutate(this);if(result?.then)throw Error('Crowd mutations must be synchronous')}}finally{this.busy=true}
    this.phase='animate';
    const finishTick=this.beforeTick?.(this.fixed.h);
    for(const [id,a] of this.actors)if(!this.director.blocking(id)){a.animate?.(this.fixed.h);if(a.observe)this.director.observe(id,this.fixed.h,this.world)}
    this.phase='solve';
    const active=[...this.director.actors.values()].filter(a=>a.binding.active),dynamic=active.reduce((n,a)=>n+a.binding.bodies.length,0);
    const key=active.length+':'+Math.ceil(dynamic/32)+':'+Math.ceil(this.reserved/32);
    const eligible=!!this.pool?.healthy&&!this.director.solver.fault&&(this.policy.mode==='workers'||active.length>1);
    const backend=this.policy.choose(key,{eligible}),t0=this.clock();
    const skinVertices=active.reduce((n,a)=>n+(a.binding.strain?.entries??[]).reduce((s,e)=>s+e.map.length,0),0);
    const gpuKey=backend+':'+key+':'+Math.ceil(skinVertices/4096);
    const useGpu=!!this.gpu?.skinPolicy.choose(gpuKey,this.gpu.healthy&&skinVertices>0&&(this.gpu.mode==='force'||skinVertices>=2048));
    if(backend==='workers'||useGpu)await this.director.stepAsync(this.fixed.h,this.world,this.dispatcher,{useAsyncSolver:backend==='workers',useWorkers:backend==='workers',gpu:useGpu?this.gpu.skin:null});
    else this.director.step(this.fixed.h,this.world);
    const elapsed=this.clock()-t0;
    if(!useGpu)this.policy.observe(key,backend,elapsed);
    this.gpu?.skinPolicy.observe(gpuKey,useGpu,elapsed);
    this.phase='visual';for(const [id,a] of this.actors)if(!a.binding.active)this.director.applyVisual(id);
    finishTick?.();
    this.fixed.acc=Math.max(0,this.fixed.acc-this.fixed.h);steps++;
   }
  }finally{this.busy=false;this.phase='idle'}
  const ms=this.clock()-start;this.samples.push(ms);if(this.samples.length>120)this.samples.shift();
  return {steps,physicsMs:ms,p95Ms:p95(this.samples),overBudget:ms>this.cpuTargetMs,backlogSeconds:this.fixed.acc,behind:this.fixed.acc>=this.fixed.h,droppedSeconds:this.fixed.dropped};
 }
 // Called after all host VRM.update / liveSculpt / tissue animation.
 async deformAllAsync(dt,optionsByActor={}){
  this.requireIdle();if(!Number.isFinite(dt)||dt<0)throw Error('Invalid deformation delta');
  const list=[...this.actors].filter(([,a])=>a.collision),key=String(list.length),start=this.clock();
  const backend=this.equipmentPolicy.choose(key,{eligible:!!this.pool?.healthy&&(this.equipmentPolicy.mode==='workers'||list.length>1)});
  const gpuKey=backend+':'+key;
  const useGpu=!!this.gpu?.gearPolicy.choose(gpuKey,this.gpu.healthy&&list.length>0&&(this.gpu.mode==='force'||list.length>=2));
  if(backend==='local'&&!useGpu){
   const result=Object.fromEntries(list.map(([id])=>[id,super.deform(id,dt,optionsByActor[id])]));this.equipmentPolicy.observe(key,backend,this.clock()-start);this.gpu?.gearPolicy.observe(gpuKey,false,this.clock()-start);return result;
  }
  this.busy=true;this.phase='equipment';this.equipment.beginFrame();this.equipment.gpu=useGpu?this.gpu.skin:null;this.equipment.gpuArmor=useGpu?this.gpu.armor:null;this.equipment.useWorkers=backend==='workers';
  try{
   const result=await Promise.allSettled(list.map(async([id,a])=>{
    const options=optionsByActor[id]??{},root=options.mountRoot===undefined?a.mountRoot:options.mountRoot;
    if(root)a.collision.captureCreature(root);else{a.collision.creature=null;a.collision.creatureRoot=null}
    return [id,await a.collision.stepAsync(a.model,dt,{creatureRoot:root,weaponShape:options.weaponShape??null,water:!!options.water},this.equipment)];
   }));
   const failure=result.find(x=>x.status==="rejected");if(failure)throw failure.reason;return Object.fromEntries(result.map(x=>x.value));
  }finally{this.busy=false;this.phase='idle';this.equipment.gpu=null;this.equipment.gpuArmor=null;const elapsed=this.clock()-start;if(!useGpu)this.equipmentPolicy.observe(key,backend,elapsed);this.gpu?.gearPolicy.observe(gpuKey,useGpu,elapsed)}
 }
 status(){return {...super.status(),backendPolicy:this.policy.status(),equipmentPolicy:this.equipmentPolicy.status(),workerHealthy:!!this.pool?.healthy,workerFault:this.director.solver.fault??this.pool?.failure??null,workerStats:{...this.director.solver.stats},strainWorkers:{...this.dispatcher.stats},equipmentWorkers:{...this.equipment.stats},gpu:this.gpu?.status()??null,tickInFlight:this.busy,backlogSeconds:this.fixed.acc}}
 dispose(){this.requireIdle();this.clear();this.pool?.close();this.gpu?.close()}
}
