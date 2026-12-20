import {RagdollSolver} from '../ragdoll/solver.js';
import {packActors,unpackActors,packState,commitStates,validateStates,stateBuffer,decodeStateBuffer,staticRigSignature} from './rig-codec.js';
import {snapshotWorkerWorld} from './world-registry.js';
import {selectPhysicsIslands,actorEnvelope,separated,emptyBounds,extendBounds,orderCompare} from './physics-lod.js';
const sum=a=>a.reduce((x,y)=>x+y,0);let solverSerial=0;
export class ThreadedRagdollSolver extends RagdollSolver{
 constructor({pool,padding=.25,links=()=>[],gpu=null,...settings}={}){
  super(settings);this.pool=pool;this.gpu=gpu;this.padding=padding;this.links=links;this.busy=false;this.fault=null;
  this.rigCache=Array.from({length:pool?.size??0},()=>new Map());this.rigSerial=0;this.rigNamespace=++solverSerial;this.stats={rigCacheHits:0,substeps:0,parallel:0,kinematic:0,replays:0,localFallbacks:0,maxIslands:0,workerMs:0};
 }
 step(dt,world,actors){if(this.busy)throw Error('Concurrent physical step');return super.step(dt,world,actors)}
 async stepAsync(dt,world,actors){
  if(this.busy)throw Error('Concurrent physical step');
  if(!Number.isFinite(dt)||dt<=0||dt>.1)throw Error('Invalid ragdoll timestep');
  const originals=actors.flatMap(a=>a.bodies);
  if(originals.length>this.maxBodies||new Set(originals.map(b=>b.id)).size!==originals.length)throw Error('Invalid ragdoll body budget or duplicate IDs');
  let snapshot;
  try{const data=snapshotWorkerWorld(world);snapshot=data?JSON.stringify(data):null}catch{snapshot=null}
  if(!snapshot||!this.pool?.healthy||this.fault){this.stats.localFallbacks++;return super.step(dt,world,actors)}
  this.busy=true;
  const startTime=this.time,t0=performance.now();
  try{
   // No live physics object changes until the complete tick and world revision
   // have been verified. Timeout, worker crash or invalid result can replay.
   const all=packActors(actors),copies=unpackActors(all),bodyList=copies.flatMap(a=>a.bodies),hits=[],h=dt/this.substeps;
   let time=startTime;const groupMetadata=new Map(),ignore=[...new Set(all.flatMap(a=>a.ignore))];
   for(let s=0;s<this.substeps;s++){
    const candidatePairs=this.gpu?.healthy&&this.gpu.mode!=='off'&&(this.gpu.mode==='force'||copies.length>=this.gpu.minActors)
     ?await this.gpu.pairs(copies.map(a=>actorEnvelope(a,h,this.padding))):null;
    const islands=selectPhysicsIslands(copies,h,{padding:this.padding,links:this.links(),candidatePairs});
    this.stats.substeps++;this.stats.maxIslands=Math.max(this.stats.maxIslands,islands.length);
    const task=async(indices,track)=>{
     const group=indices.map(i=>all[i]);
     if(group.length)group[0]={...group[0],ignore};
     if(group.every(a=>a.bodies.every(b=>b.kinematic))){
      const bodies=group.flatMap(a=>a.bodies),envelope=emptyBounds();for(const b of bodies)extendBounds(envelope,b.p,b.half+b.radius);
      this.stats.kinematic++;
      return {states:bodies.map(b=>({id:b.id,p:b.p,q:b.q,v:b.v,w:b.w,oldP:b.oldP,oldQ:b.oldQ,support:b.support})),indices:bodies.map(b=>b.workerOrder),mass:bodies.map(()=>0),energyBefore:bodies.map(()=>0),energyAfter:bodies.map(()=>0),work:[],ordered:[],envelope,kinematic:true};
     }
     const identity=indices.join(','),slot=(indices[0]??0)%this.pool.size,cache=this.rigCache[slot],members=group.flatMap(a=>a.bodies),ids=members.map(b=>b.id);
     let metadata=groupMetadata.get(identity);
     if(!metadata){metadata={signature:staticRigSignature(group),identity:JSON.stringify(group.map(a=>a.actor))};groupMetadata.set(identity,metadata)}
     let entry=cache.get(metadata.identity);
     const cached=entry?.signature===metadata.signature;
     if(!cached)entry={key:'rig-'+this.rigNamespace+'-'+(++this.rigSerial),signature:metadata.signature};
     else this.stats.rigCacheHits++;
     const submit=send=>{
      const state=stateBuffer(members.map(b=>bodyList[b.workerOrder]));
      return this.pool.run('rig',{key:entry.key,setup:send?group:null,state,track,world:snapshot,time,h,iterations:this.iterations,maxBodies:this.maxBodies},{affinity:slot,transfer:[state.buffer]});
     };
     let output=await submit(!cached);if(output?.missing)output=await submit(true);
     if(!output||output.missing)throw Error('Worker rigid topology cache failure');
     cache.delete(metadata.identity);cache.set(metadata.identity,entry);if(cache.size>16)cache.delete(cache.keys().next().value);
     output.states=decodeStateBuffer(ids,output.packed);delete output.packed;return output;
    };
    if(islands.length>1)this.stats.parallel++;
    let outputs=await Promise.all(islands.map(g=>task(g.indices,islands.length>1)));
    for(const o of outputs)if(!Array.isArray(o.envelope)||o.envelope.length!==6||!o.envelope.every(Number.isFinite))throw Error('Invalid solver envelope');
    if(!separated(outputs)){
     this.stats.replays++;outputs=[await task(all.map((_,i)=>i),false)];
    }
    const states=outputs.flatMap(o=>o.states),before=new Float64Array(bodyList.length),after=new Float64Array(bodyList.length),mass=new Float64Array(bodyList.length),seen=new Set();
    validateStates(bodyList,states);
    for(const o of outputs)for(let i=0;i<o.indices.length;i++){
     const index=o.indices[i];
     if(!Number.isInteger(index)||index<0||index>=bodyList.length||seen.has(index)||o.states[i]?.id!==bodyList[index].id)throw Error('Invalid island body order');
     seen.add(index);
     const values=[o.energyBefore[i],o.energyAfter[i],o.mass[i]];
     if(values.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid island energies');
     [before[index],after[index],mass[index]]=values;
    }
    if(seen.size!==bodyList.length)throw Error('Incomplete island results');
    const work=outputs.flatMap(o=>o.work).sort((a,b)=>orderCompare(a.order,b.order)).map(x=>x.value);
    if(work.some(x=>!Number.isFinite(x)||x<0))throw Error('Invalid contact energy');
    const final=sum(after),ceiling=sum(before)*1.08+sum(mass)*.025+sum(work),factor=final>ceiling&&final>1e-8?Math.sqrt(ceiling/final):1;
    commitStates(bodyList,states);
    for(const b of bodyList)if(!b.kinematic){b.v.multiplyScalar(factor).clampLength(0,55);b.w.multiplyScalar(factor).clampLength(0,24)}
    const events=outputs.flatMap(o=>o.ordered).sort((a,b)=>orderCompare(a.order,b.order)).map(x=>x.event);
    if(events.some(e=>!Number.isFinite(e.speed)||!Number.isFinite(e.impulse)||!Number.isFinite(e.time)||!originals.some(b=>b.id===e.body&&b.actor===e.actor)))throw Error('Invalid worker impact');
    hits.push(...events);time+=h;
   }
   if(JSON.stringify(snapshotWorkerWorld(world))!==snapshot){this.stats.localFallbacks++;return super.step(dt,world,actors)}
   commitStates(originals,bodyList.map(packState));this.time=time;return hits;
  }catch(e){
   this.fault=String(e.message??e);this.stats.localFallbacks++;
   this.time=startTime;return super.step(dt,world,actors);
  }finally{this.busy=false;this.stats.workerMs+=performance.now()-t0}
 }
}
