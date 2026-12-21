import {SecondaryRuntime} from './secondary-runtime.js';
export class EffectsRuntime extends SecondaryRuntime{
 constructor(manifest,profile,{effects=null,resolveEffectPoint=null,...options}={}){
  super(manifest,profile,options);this.effects=effects;this.resolveEffectPoint=resolveEffectPoint;this.effectErrors=0;
 }
 commitStress(plan,staged=null){
  const rows=[];
  if(this.effects&&!plan.context.repair)for(const id of plan.affected){
   const damage=Math.max(0,this.health.get(id)-plan.next.get(id))/this.maximum.get(id);
   if(damage>.005){
    const internal=plan.context.internal,local=internal||plan.affected.size>1;
    // Host resolver must return world coordinates. Do not misplace internal
    // or area effects at single-ray point when this resolver is unavailable.
    try{
     const point=local?this.resolveEffectPoint?.(id):plan.context.point;
     if(Array.isArray(point)&&point.length===3&&point.every(Number.isFinite))rows.push({world:this.structureKey,piece:id,kind:this.kinds.get(id),damage,point:[...point],normal:internal?[0,1,0]:[...plan.context.normal],broken:plan.next.get(id)<=0,internal});
    }catch{this.effectErrors++}
   }
  }
  const result=super.commitStress(plan,staged);
  for(const row of rows)try{this.effects.submit(row)}catch{this.effectErrors++}
  return result;
 }
}
