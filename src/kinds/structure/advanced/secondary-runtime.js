import {DeformationRuntime} from './deformation-runtime.js';
const KEY=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/,ROOT=/^[A-Za-z0-9_.:-]{1,220}$/;
export const validLineage=x=>x&&typeof x.root==='string'&&ROOT.test(x.root)&&Number.isInteger(x.depth)&&x.depth>=0&&x.depth<=8;
export class SecondaryRuntime extends DeformationRuntime{
 constructor(manifest,profile,{structureKey,...options}={}){
  super(manifest,profile,options);
  if(typeof structureKey!=='string'||!KEY.test(structureKey))throw Error('Stable structure key required');
  this.structureKey=structureKey;this.lineages=new Map();this.pieceEpochs=new Map(this.graph.order.map(id=>[id,0]));this.secondaryAdmission=false;
 }
 primary(id){return {root:this.structureKey+':'+id,depth:0}}
 plan(event,repair,internal){
  const secondary=event._secondary;
  if((secondary||event.eventId?.startsWith('secondary:'))&&(!this.secondaryAdmission||repair||!validLineage(secondary)||secondary.depth<1))throw Error('Reserved secondary event');
  const plan=super.plan(event,repair,internal);
  if(!plan)return null;
  const next=new Map();
  if(!repair)for(const id of plan.affected){
   let value=this.primary(plan.context.eventId);
   if(secondary)value=secondary;
   else if(internal){
    value=this.lineages.get(id)??value;
    if(!this.lineages.has(id))for(const e of this.graph.nodes.get(id).supports)if(this.health.get(e.id)<=0&&this.lineages.has(e.id)){value=this.lineages.get(e.id);break}
   }
   next.set(id,{...value});
  }
  plan.context.lineages=next;
  return plan;
 }
 commitStress(plan,staged=null){
  const result=super.commitStress(plan,staged);
  for(const c of plan.changes)this.pieceEpochs.set(c.id,this.pieceEpochs.get(c.id)+1);
  for(const [id,lineage] of plan.context.lineages)this.lineages.set(id,{...lineage});
  if(plan.context.repair)for(const id of plan.affected){
   this.pieceEpochs.set(id,this.pieceEpochs.get(id)+1);
   if(this.health.get(id)>=this.maximum.get(id))this.lineages.delete(id);
  }
  return result;
 }
 async submitSecondary(event,lineage){
  if(!validLineage(lineage)||lineage.depth<1||!event.eventId?.startsWith('secondary:')||this.inFlight)throw Error('Invalid secondary admission');
  this.secondaryAdmission=true;
  try{return await super.submit({...event,_secondary:{...lineage}})}finally{this.secondaryAdmission=false}
 }
 save(){
  return {...super.save(),kind:'structure-runtime-secondary-browser',structureKey:this.structureKey,lineages:structuredClone([...this.lineages]),pieceEpochs:[...this.pieceEpochs]};
 }
 restore(data){
  if(data?.kind!=='structure-runtime-secondary-browser'||data.structureKey!==this.structureKey||!Array.isArray(data.lineages)||!Array.isArray(data.pieceEpochs)||data.pieceEpochs.length!==this.pieceEpochs.size)throw Error('Invalid secondary save');
  const l=new Map(),e=new Map();
  for(const [id,v] of data.lineages){if(!this.maximum.has(id)||l.has(id)||!validLineage(v))throw Error('Invalid lineage');l.set(id,{...v})}
  for(const [id,v] of data.pieceEpochs){if(!this.maximum.has(id)||e.has(id)||!Number.isSafeInteger(v)||v<0)throw Error('Invalid epoch');e.set(id,v)}
  const result=super.restore({...data,kind:'structure-runtime-deformation-browser'});this.lineages=l;this.pieceEpochs=e;return result;
 }
}
