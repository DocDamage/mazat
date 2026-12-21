import {FireRuntime} from './fire-runtime.js';
export class ExplosionRuntime extends FireRuntime{
 constructor(manifest,profile,options={}){super(manifest,profile,options);this.waveAdmission=false}
 plan(event,repair,internal){
  if(event.eventId?.startsWith('wave:')&&(!this.waveAdmission||repair||internal))throw Error('Reserved game shockwave event');
  if(event.waveHeat!==undefined&&!this.waveAdmission)throw Error('Reserved heat field');
  const plan=super.plan(event,repair,internal);
  if(plan&&this.waveAdmission)plan.context.waveHeat=Math.min(1,Math.max(0,event.waveHeat??0));
  return plan;
 }
 commitStress(plan,staged=null){
  const result=super.commitStress(plan,staged);
  if(plan.context.waveHeat>0)for(const id of plan.affected)if(this.health.get(id)>0)this.exposeHeat(id,plan.context.waveHeat);
  this.updateFireVisuals();return result;
 }
 save(){
  if(this.waveDirector&&(this.waveDirector.waves.length||this.waveDirector.inFlight.size))throw Error("Wait for regional shockwave");
  return super.save();
 }
 async submitWave(eventId,id,point,row,heat){
  if(this.waveAdmission||this.inFlight||!eventId.startsWith('wave:')||!this.maximum.has(id)||this.health.get(id)<=0)throw Error('Wave admission refused');
  this.waveAdmission=true;
  try{return await super.submit({eventId,point,normal:row.normal,impulse:row.normal.map(x=>x*row.amount*125),operations:[{id,amount:this.maximum.get(id)*row.amount*2.25}],waveHeat:heat*row.amount})}
  finally{this.waveAdmission=false}
 }
}
