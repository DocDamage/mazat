import * as T from 'three';
import {ProgressiveStressRuntime} from './stress-runtime.js';
import {evaluateStress} from './stress-model.js';
import {blankDeformation,validDeformation,impactDeformation} from './deformation-model.js';
export class DeformationRuntime extends ProgressiveStressRuntime{
 constructor(manifest,profile,options={}){
  super(manifest,profile,options);
  this.localDirection=options.localDirection??((id,impulse)=>{
   const q=this.graph.records.get(id).rotation??[0,0,0,1];
   return new T.Vector3(...impulse).applyQuaternion(new T.Quaternion(...q).invert()).toArray();
  });
  this.deformations=new Map(this.graph.order.map(id=>[id,blankDeformation()]));
  // Load ratio of every member in the sound, unloaded structure.
  this.resting=new Map([...evaluateStress(super.snapshot(0,0,this.maximum)).rows].map(([id,r])=>[id,r.ratio]));
 }
 commitStress(plan,staged=null){
  const prior=new Map(this.health),result=super.commitStress(plan,staged);
  for(const id of plan.affected){
   if(plan.context.repair){if(this.health.get(id)===this.maximum.get(id))this.deformations.set(id,blankDeformation())}
   else if(!plan.context.internal){
    const amount=Math.max(0,prior.get(id)-this.health.get(id))/this.maximum.get(id);
    this.deformations.set(id,impactDeformation(this.deformations.get(id),this.kinds.get(id),amount,this.localDirection(id,plan.context.impulse)));
   }
  }
  return result;
 }
 snapshot(dt,cap,health=this.health){
  const d=this.deformations?new Map(this.deformations):undefined;
  if(d&&health!==this.health)for(const [id,h] of health)if(h===this.maximum.get(id)&&this.health.get(id)<h)d.set(id,blankDeformation());
  return {...super.snapshot(dt,cap,health),deformations:d,resting:this.resting};
 }
 async tick(dt,quality=0){
  const previous=this.rows,result=await super.tick(dt,quality);
  if(previous!==this.rows&&this.lastStressResult?.deformations)this.deformations=this.lastStressResult.deformations;
  return result;
 }
 save(){return {...super.save(),kind:'structure-runtime-deformation-browser',deformations:structuredClone([...this.deformations]),restingYield:1}}
 restore(data){
  if(data?.kind!=='structure-runtime-deformation-browser'||!Array.isArray(data.deformations)||data.deformations.length!==this.deformations.size)throw Error('Invalid deformation save');
  const d=new Map();for(const [id,state] of data.deformations){if(!this.deformations.has(id)||d.has(id)||!validDeformation(state))throw Error('Invalid deformation state');d.set(id,structuredClone(state))}
  const result=super.restore({...data,kind:'structure-runtime-stress-browser'});
  // Older saves hold bending that members took from their own resting load. Hits
  // always cost health and heat leaves a thermal state, so a member with neither
  // was only ever bent by load. A real overload bends it again.
  if(!data.restingYield){const heated=new Map(data.thermal??[]);for(const id of d.keys())if(this.health.get(id)>=this.maximum.get(id)&&!heated.has(id))d.set(id,blankDeformation())}
  this.deformations=d;return result;
 }
}
