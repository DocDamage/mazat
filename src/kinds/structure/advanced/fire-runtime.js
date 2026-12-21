import {EffectsRuntime} from './effects-runtime.js';
import {ThermalModel,FIRE_LIMITS} from './thermal-model.js';
export class FireRuntime extends EffectsRuntime{
 constructor(manifest,profile,{fireVisuals=null,fireTickBudget=null,maxActiveHeat=128,...options}={}){
  super(manifest,profile,options);this.thermal=new ThermalModel(this.graph.nodes,this.kinds,{maxActive:maxActiveHeat});this.fireClock=0;this.fireVisuals=fireVisuals;this.fireTickBudget=fireTickBudget;this.unregisterHeat=fireTickBudget?.register(this);
 }
 exposeHeat(id,intensity=1){const ok=this.thermal.excite(id,intensity,this.health);if(ok)this.revision++;return ok}
 coolHeat(id,amount=1){const ok=this.thermal.cool(id,amount);if(ok)this.revision++;return ok}
 snapshot(dt,cap,health=this.health){
  const data=super.snapshot(dt,cap,health),thermal=this.thermal?.snapshot()??new Map();
  if(health!==this.health)for(const [id,h] of health)if(h===this.maximum.get(id)&&h>this.health.get(id))thermal.delete(id);
  return {...data,thermal};
 }
 plan(event,repair,internal){
  if(repair)for(const op of event.operations??[])if((this.thermal.states.get(op.id)?.heat??0)>.12)throw Error('Cool the member before repair');
  return super.plan(event,repair,internal);
 }
 commitStress(plan,staged=null){
  const result=super.commitStress(plan,staged);
  for(const id of plan.affected)if(this.health.get(id)<=0||(plan.context.repair&&this.health.get(id)>=this.maximum.get(id)))this.thermal.reset(id);
  this.updateFireVisuals();return result;
 }
 updateFireVisuals(){
  if(!this.fireVisuals)return;
  const rows=[];
  for(const id of this.thermal.active){
   const s=this.thermal.states.get(id);if(s.heat<.18)continue;
   try{const point=this.resolveEffectPoint?.(id);if(Array.isArray(point)&&point.length===3&&point.every(Number.isFinite))rows.push({id,point,heat:s.heat,burning:s.burning})}catch{this.effectErrors++}
   if(rows.length>=24)break;
  }
  try{this.fireVisuals.updateWorld(this.structureKey,rows)}catch{this.effectErrors++}
 }
 async tick(dt,quality=0){
  if(this.closed)return null;if(!Number.isFinite(dt)||dt<0)throw Error('Invalid dt');
  const q=Math.max(0,Math.min(3,quality|0));this.fireClock=this.thermal.active.size?Math.min(.6,this.fireClock+dt):0;
  if(!this.inFlight&&this.fireClock>=FIRE_LIMITS[q].interval&&(!this.fireTickBudget||this.fireTickBudget.admit(this.structureKey))){
   this.thermal.step(this.fireClock,this.health,q);this.fireClock=0;
   this.updateFireVisuals();
  }
  return await super.tick(dt,q);
 }
 save(){return {...super.save(),kind:'structure-runtime-fire-browser',thermal:this.thermal.save()}}
 restore(data){
  if(data?.kind!=='structure-runtime-fire-browser'||!data.health)throw Error('Invalid fire save');
  const candidate=new ThermalModel(this.graph.nodes,this.kinds,{maxActive:this.thermal.maxActive});candidate.restore(data.thermal,new Map(Object.entries(data.health)));
  const result=super.restore({...data,kind:'structure-runtime-secondary-browser'});this.thermal=candidate;this.updateFireVisuals();return result;
 }
 dispose(){this.unregisterHeat?.();this.fireVisuals?.removeWorld(this.structureKey);super.dispose()}
}
