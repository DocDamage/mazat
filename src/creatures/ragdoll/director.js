import {V,Q,clamp,finiteVec} from './math.js';
import {RagdollSolver} from './solver.js';
import {InjuryLedger,classifyImpact} from './injury.js';
import {GetUp} from './recovery.js';
export class PhysicsDirector{
 constructor({onEvent=()=>{},onRecovered=()=>{},onFall=()=>{},solver=new RagdollSolver()}={}){
  this.actors=new Map();this.issues={};this.solver=solver;this.onEvent=onEvent;this.onRecovered=onRecovered;this.onFall=onFall;
 }
 bind(id,binding,{canSwim=true,asset=null}={}){
  this.clear(id);if(!binding)return false;
  this.actors.set(id,{id,binding,state:'animated',ledger:new InjuryLedger(),age:0,quiet:0,brace:0,canSwim,asset,ids:new Set(),restTime:0});delete this.issues[id];return true;
 }
 fail(id,error){this.issues[id]=String(error?.message??error)}
 clear(id){const a=this.actors.get(id);if(a){this.removeReaction(a);if(a.state!=='animated')a.binding.reset();this.actors.delete(id)}delete this.issues[id]}
 clearAll(){for(const id of [...this.actors.keys()])this.clear(id)}
 blocking(id){const a=this.actors.get(id);return !!a&&a.state!=='animated'}
 observe(id,dt,world=null){
  const a=this.actors.get(id);if(!a||a.state!=='animated')return;
  a.binding.observe(dt);
  // Animation clips are kinematic until a physically relevant core collision.
  // Not footfall, hand contact or a scripted pose dipping below the floor.
  if(!world?.ragdollSweep||dt<=0||!a.binding.priorShapes)return;
  for(let i=0;i<a.binding.bodies.length;i++){
   const b=a.binding.bodies[i],old=a.binding.priorShapes.find(x=>x.id===b.id);
   if(!old||!['torso','pelvis','head','neck'].includes(b.region)||b.v.length()<5)continue;
   const hit=world.ragdollSweep(old.p.toArray(),b.p.toArray(),b.radius);
   if(!hit||hit.material==='ground')continue;
   const normal=V(...hit.normal),speed=Math.max(0,-b.v.dot(normal));
   if(speed>=6.5){this.impact(id,{type:hit.material??'wall',speed,velocity:b.v.toArray(),normal:hit.normal});break}
  }
 }
 serialize(){return {version:1,actors:Object.fromEntries([...this.actors].map(([id,a])=>[id,{health:a.ledger.health,regions:{...a.ledger.regions}}]))}}
 restoreInjuries(data){
  if(data?.version!==1||typeof data.actors!=='object')throw Error('Bad injury save');
  // Validate all entries before changing state; physics poses are transient,
  // game loads use a known clear spawn rather than stale ragdoll transforms.
  for(const [id,v] of Object.entries(data.actors)){
   if(!Number.isFinite(v.health)||v.health<0||v.health>100||!v.regions||Object.values(v.regions).some(n=>!Number.isFinite(n)||n<0||n>1))throw Error('Bad injury save '+id);
  }
  for(const [id,v] of Object.entries(data.actors)){const a=this.actors.get(id);if(a){a.ledger.health=v.health;a.ledger.regions={...v.regions};a.ledger.last.clear()}}
 }
 setHealth(id,health){const a=this.actors.get(id);if(a&&Number.isFinite(health))a.ledger.health=clamp(health,0,100)}
 heal(id,amount=1){const a=this.actors.get(id);if(!a)return false;a.ledger.heal(amount);return true}
 impairment(id){return this.actors.get(id)?.ledger.impairments()??{speed:1,steering:1,flight:1,noFlight:false,noMount:false,noAttack:false,recoveryTime:1.1}}
 impact(id,event={}){
  const a=this.actors.get(id);if(!a)return false;
  if(event.id!=null){if(a.ids.has(event.id))return false;a.ids.add(event.id);if(a.ids.size>256)a.ids.delete(a.ids.values().next().value)}
  const decision=event.force?'ragdoll':classifyImpact(event);
  if(decision==='none')return false;
  if(decision==='brace'&&a.state==='animated'){
   a.brace=.24;a.braceNormal=V(...(event.normal??[0,1,0]));this.onEvent({actor:id,type:'brace'});return true;
  }
  if(decision!=='ragdoll')return false;
  // Capture current pose incl. previous animation's per-bone momentum.
  const velocity=event.velocity??null,impulse=event.impulse??[0,0,0];
  for(const x of [velocity,impulse])if(x&&(!Array.isArray(x)||x.length!==3||!x.every(Number.isFinite)))throw Error('Invalid ragdoll launch vector');
  if(a.binding.active){
   if(a.state==='incapacitated')return false;
   for(const b of a.binding.bodies)if(!event.region||b.region===event.region)b.v.add(V(...impulse)).clampLength(0,55);
   a.state='falling';a.quiet=0;a.age=0;return true;
  }
  this.removeReaction(a);a.binding.activate({velocity,impulse,region:event.region??null});a.state='falling';a.age=0;a.quiet=0;a.restTime=0;a.recovery=null;
  this.onFall({actor:id,reason:event.type??'fall',velocity:a.binding.bodies[0].v.toArray()});
  this.onEvent({actor:id,type:'ragdoll',reason:event.type??'fall'});return true;
 }
 removeReaction(a){
  if(a.applied){const {bone,after,before}=a.applied;if(Math.abs(bone.quaternion.dot(after))>.999999)bone.quaternion.copy(before);a.applied=null}
 }
 applyVisual(id){
  const a=this.actors.get(id);if(!a)return;
  if(a.binding.active){a.binding.apply();return}
  if(a.state==='gettingUp'){a.binding.setPose(a.recovery.last);return}
  // Short reflex brace is additive to whatever existing clip is playing.
  this.removeReaction(a);
  if(a.handoff&&a.state==='animated'){
   const f=1-a.handoff.remaining/.28;
   for(const e of a.binding.entries){const start=a.handoff.bones.get(e.spec.name);if(!start)continue;
    const old=a.handoff.applied.get(e.spec.name),target=old&&Math.abs(e.node.quaternion.dot(old.after))>.999999?old.target.clone():e.node.quaternion.clone();
    e.node.quaternion.copy(start).slerp(target,f).normalize();a.handoff.applied.set(e.spec.name,{target,after:e.node.quaternion.clone()});
   }a.binding.root.updateWorldMatrix(true,true);
  }
  if(a.state==='animated'&&(a.brace>0||a.ledger.impairments().speed<.99)){
   const target=a.binding.entries.find(e=>e.spec.name===(a.binding.kind==='rider'?'chest':'Chest'))?.node;if(!target)return;
   const before=target.quaternion.clone(),f=Math.sin(Math.PI*clamp(a.brace/.24,0,1))*.16+(1-a.ledger.impairments().speed)*.12;
   const normal=a.braceNormal??V(0,1,0),axis=V(1,0,-normal.x*.6).normalize();
   target.quaternion.multiply(Q().setFromAxisAngle(axis,f)).normalize();a.applied={bone:target,before,after:target.quaternion.clone()};target.updateWorldMatrix(false,true);
  }
 }
 requestRecovery(id,world,{force=false}={}){
  const a=this.actors.get(id);if(!a||!a.binding.active||a.ledger.health<=0||a.state==='incapacitated')return false;
  const m=a.binding.metrics(),p=a.binding.bodies[0].p,w=world.waterHeight?.(p.toArray()),water=w!=null&&p.y<w+.1;
  if(water&&!a.canSwim)return false;
  if(!m.support&&!water||(!force&&a.quiet<.38)||m.maxSpeed>4)return false;
  a.recovery=new GetUp(a.binding,world,{asset:a.asset,water,delay:a.ledger.impairments().recoveryTime-1.1});a.binding.deactivate({keepCorrectives:true});a.state='gettingUp';a.age=0;
  this.onEvent({actor:id,type:'gettingUp',clip:a.recovery.name});return true;
 }
 beginStep(dt){
  this.solver.time+=0;
  for(const a of this.actors.values()){a.brace=Math.max(0,a.brace-dt);if(a.handoff){a.handoff.remaining=Math.max(0,a.handoff.remaining-dt);if(a.handoff.remaining===0)a.handoff=null}}
  return [...this.actors.values()].filter(a=>a.binding.active);
 }
 handleHits(hits){
    // Highest same-region impact in this tick only.
    const strongest=new Map();for(const h of hits){const k=h.actor+':'+h.region+':'+h.material;if(!strongest.has(k)||strongest.get(k).speed<h.speed)strongest.set(k,h)}
    for(const e of strongest.values()){
     const a=this.actors.get(e.actor);
     if(e.kinematic&&e.speed>=6.5&&a?.state==='animated')this.impact(e.actor,{type:'actor',speed:e.speed,impulse:e.push??[0,0,0],region:e.region});
     const inj=a?.ledger.impact({...e,actorMass:a.binding.mass,bodyMass:a.binding.bodies.find(b=>b.id===e.body)?.mass});if(inj)this.onEvent({actor:e.actor,type:'injury',...inj});
    }
 }
 stepFailure(active,e){
  for(const a of active){this.fail(a.id,e);a.binding.reset();a.state='animated';this.onEvent({actor:a.id,type:'physicsError',message:e.message});this.onRecovered({actor:a.id,position:a.binding.root.getWorldPosition(V()).toArray(),anchor:a.binding.anchor().toArray(),rotation:a.binding.root.getWorldQuaternion(Q()).toArray(),water:false,error:true})}
 }
 step(dt,world){
  if(this.stepping)throw Error('Concurrent director step');
  const active=this.beginStep(dt);
  if(active.length){
   try{this.handleHits(this.solver.step(dt,world,[...this.actors.values()].map(a=>a.binding)))}
   catch(e){this.stepFailure(active,e);return}
  }else this.solver.time+=dt;
  this.finishStep(dt,world);
 }
 async stepAsync(dt,world,strainDispatcher=null,{useAsyncSolver=true,gpu=null,useWorkers=true}={}){
  if(this.stepping)throw Error('Concurrent director step');this.stepping=true;
  try{
   const active=this.beginStep(dt);
   if(active.length){
    try{
     const bindings=[...this.actors.values()].map(a=>a.binding);
     const hits=useAsyncSolver&&this.solver.stepAsync?await this.solver.stepAsync(dt,world,bindings):this.solver.step(dt,world,bindings);
     this.handleHits(hits);
    }catch(e){this.stepFailure(active,e);return}
   }else this.solver.time+=dt;
   if(!strainDispatcher){this.finishStep(dt,world);return}
   // Complete FK/capture on the main thread, project independent meshes in
   // parallel, then commit every result on the main thread before rendering.
   const jobs=[];
   for(const a of this.actors.values())if(a.binding.active){
    const b=a.binding;b.apply();
    jobs.push({b,pending:strainDispatcher.solveBinding(b.strain,{gpu,useWorkers})});
   }
   const completions=await Promise.allSettled(jobs.map(j=>j.pending));
   const failure=completions.find(x=>x.status==="rejected");if(failure)throw failure.reason;const results=completions.map(x=>x.value);
   const commits=await Promise.allSettled(results.map(commit=>Promise.resolve().then(commit)));
   const commitFailure=commits.find(x=>x.status==='rejected');if(commitFailure)throw commitFailure.reason;
   for(let i=0;i<jobs.length;i++){
    const {b}=jobs[i];
    b.skinClearance.apply(world,{physical:true,poseVertices:b.strain.poseVertices});
   }
   this.finishStep(dt,world,true);
  }finally{this.stepping=false}
 }
 finishStep(dt,world,posesApplied=false){
  for(const a of this.actors.values()){
   if(a.binding.active){
    a.age+=dt;if(!posesApplied)a.binding.apply(world);const m=a.binding.metrics(),p=a.binding.bodies[0].p,w=world.waterHeight?.(p.toArray());
    const wet=w!=null&&p.y<w+.15;
    const mass=a.binding.bodies.reduce((n,b)=>n+b.mass,0),mean=a.binding.bodies.reduce((n,b)=>n+b.v.length()*b.mass,0)/mass,spin=a.binding.bodies.reduce((n,b)=>n+b.w.length()*b.mass,0)/mass;
    const supported=m.support||(wet&&a.canSwim);
    if(supported&&mean<1.15&&spin<3.2){a.quiet+=dt;for(const b of a.binding.bodies){b.v.multiplyScalar(.84);b.w.multiplyScalar(.78)}}
    else a.quiet=Math.max(0,a.quiet-dt*2);
    if(a.ledger.health<=0){a.state='incapacitated';continue}
    if(a.quiet>.38){a.state='settled';a.restTime+=dt}
    else{a.state='falling';a.restTime=0}
    if(a.state==='settled'&&a.restTime>.32&&a.age>a.ledger.impairments().recoveryTime)this.requestRecovery(a.id,world);
   }else if(a.state==='gettingUp'){
    if(a.recovery.step(dt,world)){
     const b=a.binding,water=a.recovery.water;a.handoff={remaining:.28,bones:b.poseSnapshot().bones,applied:new Map()};a.state='animated';a.recovery=null;b.deactivate();
     const {p,q}=b.poseSnapshot();this.onRecovered({actor:a.id,position:p.toArray(),anchor:b.anchor().toArray(),rotation:q.toArray(),water});
     this.onEvent({actor:a.id,type:'recovered',water});
    }else if(a.recovery.blocked){
     a.recovery=null;a.binding.activate({velocity:[0,0,0]});a.state='falling';a.quiet=0;a.age=0;this.onEvent({actor:a.id,type:'recoveryBlocked'});
    }else a.binding.observe(dt);
   }
  }
 }
 report(){return {issues:{...this.issues},actors:Object.fromEntries([...this.actors].map(([id,a])=>[id,{state:a.state,age:a.age,quiet:a.quiet,injury:a.ledger.report(),...a.binding.metrics(),fitCoverage:a.binding.coverage,recovery:a.recovery?.name??null}]))}}
}
