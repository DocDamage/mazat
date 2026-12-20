import {packField,packPoints,unpackPoints} from './equipment-codec.js';
import {solveEquipmentLocal} from '../collision/runtime.js';
// Layer order remains sequential within each avatar; avatars can be
// dispatched in parallel. No geometry, skeleton, source or renderer crosses
// the worker boundary. Unsupported/custom worlds stay on main thread.
export class EquipmentDispatcher{
 constructor(pool){this.pool=pool;this.gpu=null;this.gpuArmor=null;this.useWorkers=true;this.stats={jobs:0,local:0,failures:0};this.fields=new WeakMap()}
 beginFrame(){this.fields=new WeakMap()}
 async solve(job){
  if(this.gpuArmor&&job.r==='armor')return this.gpuArmor.solve(job);
  const local=()=>{this.stats.local++;return solveEquipmentLocal(job)};
  if(!this.useWorkers||!this.pool?.healthy)return local();
  try{
   const fields=job.contacts.map(f=>{let p=this.fields.get(f);if(!p){p=packField(f);this.fields.set(f,p)}return p});
   const base=packPoints(job.base),previous=job.state.points?packPoints(job.state.points):null,oldBase=job.state.base?packPoints(job.state.base):null;
   const transfer=[base.buffer];if(previous)transfer.push(previous.buffer);if(oldBase)transfer.push(oldBase.buffer);
   this.stats.jobs++;
   const result=await this.pool.run('equipment',{r:job.r,base,previous,oldBase,fields,contactCount:fields.length,profile:job.profile,topo:job.topo,pin:job.pin,dt:job.dt,water:job.water,audit:job.audit},{transfer});
   const invalidAudit=job.audit!==false&&['moved','residual','maxDepth','maxStretch'].some(k=>!Number.isFinite(result?.[k])||result[k]<0);
   if(!result||result.points?.length!==job.base.length*3||!result.points.every(Number.isFinite)||invalidAudit)throw Error('Invalid equipment worker result');
   result.points=unpackPoints(result.points);
   if(job.r!=='armor'){job.state.points=result.points.map(p=>p.clone());job.state.base=job.base.map(p=>p.clone())}
   return result;
  }catch{this.stats.failures++;return local()}
 }
}
