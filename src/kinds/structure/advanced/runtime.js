import {validateSupport,initialHealth,collapse,stateFor} from './support-graph.js';
const ID=/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const LEDGER=4096;
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite3=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
export class StructuralRuntime{
 constructor(manifest,profile,{commitStates=()=>true}={}){
  this.manifest=structuredClone(manifest);this.graph=validateSupport(this.manifest,profile);
  this.health=initialHealth(this.graph,manifest.damagedAt);this.events=new Map();this.sequence=0;this.busy=false;this.commitStates=commitStates;
  const baseline=collapse(this.graph,new Map(this.health),manifest.damagedAt);
  fail(!baseline.broken.length,'Authored starting structure is unsupported/overloaded; fix profile or start states');
 }
 state(id,h=this.health){const record=this.graph.records.get(id);if(!record)throw Error('Unknown instance');return stateFor(h.get(id),record.maxHealth,this.manifest.damagedAt)}
 changes(next){return this.graph.order.filter(id=>this.state(id)!==this.state(id,next)).map(id=>({id,from:this.state(id),state:this.state(id,next),health:next.get(id)}))}
 commit(next,changes,context){
  fail(!this.busy,'Concurrent structure transaction');this.busy=true;
  try{
   // Adapter must install all changes atomically or refuse without mutation.
   if(changes.length){const result=this.commitStates(changes,context);fail(result===true,'Host rejected structure state transaction')}
   this.health=next;
  }finally{this.busy=false}
 }
 transact({eventId,operations,point=[0,0,0],impulse=[0,0,0]},{repair=false}={}){
  fail(!this.busy,'Concurrent structure transaction');
  fail(typeof eventId==='string'&&ID.test(eventId)&&Array.isArray(operations)&&operations.length>0&&operations.length<=2000&&finite3(point)&&finite3(impulse),'Invalid structure event');
  if(this.events.has(eventId))return {duplicate:true,sequence:this.sequence,changes:[],collapsed:[]};
  const next=new Map(this.health),targets=new Set();
  for(const {id,amount} of operations){
   fail(this.graph.records.has(id)&&!targets.has(id)&&Number.isFinite(amount)&&amount>0&&amount<=1e6,'Invalid or duplicate operation');
   targets.add(id);const max=this.graph.records.get(id).maxHealth;
   next.set(id,Math.min(max,Math.max(0,next.get(id)+(repair?amount:-amount))));
  }
  const result=collapse(this.graph,next,this.manifest.damagedAt);
  // A repair may not collapse unrelated components or report a repair that
  // immediately fails. Restore all needed supporting pieces in one event.
  if(repair)fail(result.broken.length===0,'Repair does not produce a stable structure');
  const changes=this.changes(next),context={eventId,repair,point:[...point],impulse:[...impulse],collapsed:result.broken};
  this.commit(next,changes,context);
  this.events.set(eventId,++this.sequence);if(this.events.size>LEDGER)this.events.delete(this.events.keys().next().value);
  return {duplicate:false,sequence:this.sequence,changes,collapsed:result.broken,loads:result.loads};
 }
 // Input is in building coordinates. MAZAT modular pieces rotate about Y.
 impact({eventId,point,impulse=[0,0,0],radius,damage}){
  fail(typeof eventId==='string'&&ID.test(eventId)&&finite3(point)&&finite3(impulse)&&
   Number.isFinite(radius)&&radius>0&&radius<=1e6&&Number.isFinite(damage)&&damage>0&&damage<=1e6,'Invalid impact');
  if(this.events.has(eventId))return {duplicate:true,sequence:this.sequence,changes:[],collapsed:[]};
  const operations=[];
  for(const p of this.manifest.pieces){
   const state=this.state(p.pieceId);
   if(state==='fractured')continue;
   const [x,y,z]=point.map((v,i)=>v-p.translation[i]);
   const [,q,,w]=p.rotation,c=1-2*q*q,s=2*q*w;
   const local=[c*x-s*z,y,s*x+c*z];
   let d=radius;
   for(const b of this.manifest.assets[p.piece].states[state].colliders){
    d=Math.min(d,Math.hypot(...local.map((v,i)=>Math.max(0,Math.abs(v-b.center[i])-.5*b.size[i]))));
   }
   if(d<radius)operations.push({id:p.pieceId,amount:damage*(1-d/radius)**2});
  }
  return operations.length?this.damage({eventId,point,impulse,operations}):
   {miss:true,sequence:this.sequence,changes:[],collapsed:[]};
 }
 damage(event){return this.transact(event)}
 repair(event){return this.transact(event,{repair:true})}
 save(){
  return {version:1,kind:'structure-runtime',kitRevision:this.manifest.kitRevision,manifestSha256:this.manifest.current.sha256,
   supportProfile:structuredClone(this.graph.profile),sequence:this.sequence,health:Object.fromEntries(this.health),events:[...this.events]};
 }
 restore(data){
  fail(!this.busy&&data?.version===1&&data.kind==='structure-runtime'&&data.kitRevision===this.manifest.kitRevision&&data.manifestSha256===this.manifest.current.sha256&&JSON.stringify(data.supportProfile)===JSON.stringify(this.graph.profile),'Wrong runtime/support revision');
  fail(Number.isSafeInteger(data.sequence)&&data.sequence>=0&&data.health&&Object.keys(data.health).length===this.health.size&&Array.isArray(data.events)&&data.events.length<=LEDGER,'Invalid save');
  const next=new Map();for(const [id,p] of this.graph.records){const h=data.health[id];fail(Number.isFinite(h)&&h>=0&&h<=p.maxHealth,'Invalid saved health');next.set(id,h)}
  let prior=0;const events=new Map();for(const row of data.events){fail(Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&ID.test(row[0])&&!events.has(row[0])&&Number.isSafeInteger(row[1])&&row[1]>prior&&row[1]<=data.sequence,'Invalid event ledger');events.set(row[0],row[1]);prior=row[1]}
  const stable=collapse(this.graph,new Map(next),this.manifest.damagedAt);fail(!stable.broken.length,'Saved structure is unstable');
  this.commit(next,this.changes(next),{restore:true,point:[0,0,0],impulse:[0,0,0],collapsed:[]});this.events=events;this.sequence=data.sequence;return true;
 }
 report(){const r=collapse(this.graph,new Map(this.health),this.manifest.damagedAt);return {sequence:this.sequence,loads:r.loads,pieces:this.graph.order.map(id=>({id,health:this.health.get(id),state:this.state(id)}))}}
}
