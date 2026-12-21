import {secondaryDamage} from './secondary-impact-model.js';
import {validLineage} from './secondary-runtime.js';
const finite3=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite);
const normalize=v=>{const l=Math.hypot(...v);return l>1e-8?v.map(x=>x/l):null};
export class SecondaryDirector{
 constructor({maxDepth=4,monitorCap=128,queueCap=128,perRootCap=48,maxGlobalPhysics=96,warmup=.035}={}){
  if(![maxDepth,monitorCap,queueCap,perRootCap,maxGlobalPhysics].every(Number.isInteger)||maxDepth<1||maxDepth>8||monitorCap<1||monitorCap>256||queueCap<1||queueCap>256||perRootCap<1||perRootCap>128||maxGlobalPhysics<1||maxGlobalPhysics>128)throw Error('Invalid secondary limits');
  if(!Number.isFinite(warmup)||warmup<0||warmup>.1)throw Error('Invalid contact warmup');
  Object.assign(this,{maxDepth,monitorCap,queueCap,perRootCap,maxGlobalPhysics,warmup});
  this.physical=new Map();this.level=0;this.peakPhysical=0;
  this.worlds=new Map();this.watched=new Map();this.buckets=new Map();this.recent=new Map();this.roots=new Map();this.inFlight=new Map();
  this.clock=0;this.elapsed=0;this.serial=0;this.nonce=(Date.now().toString(36)+Math.random().toString(36).slice(2,10));
  this.counts={samples:0,accepted:0,merged:0,dropped:0,committed:0,rejected:0,depthBlocked:0,peakQueue:0,peakMonitored:0};
 }
 register(runtime,quality=()=>0){
  if(this.worlds.size>=64||this.worlds.has(runtime.structureKey))throw Error('Duplicate structure key');
  this.worlds.set(runtime.structureKey,{runtime,quality});return ()=>this.unregister(runtime.structureKey);
 }
 unregister(key){
  this.worlds.delete(key);
  for(const [k,r] of this.buckets)if(r.world===key)this.buckets.delete(k);
  for(const [body,row] of this.watched)if(row.info.world===key)this.unwatch(body);
 }
 get physicsLimit(){return Math.min(this.maxGlobalPhysics,[96,64,40,24][this.level])}
 canAcquire(){return this.physical.size<this.physicsLimit}
 markAcquired(body,world){this.physical.set(body,world);this.peakPhysical=Math.max(this.peakPhysical,this.physical.size)}
 markReleased(body){this.physical.delete(body)}
 // Engine adapter supplies contact-begin packets. The listener only buffers
 // one strongest sample per target pair; no physics or geometry work here.
 watch(body,info,subscribe){
  if(this.watched.size>=this.monitorCap||!validLineage(info.lineage)||info.lineage.depth>=this.maxDepth||this.watched.has(body)){
   if(info.lineage?.depth>=this.maxDepth)this.counts.depthBlocked++;return false;
  }
  const row={info:{...info,lineage:{...info.lineage}},samples:new Map(),unsubscribe:null,warmUntil:this.clock+this.warmup};
  this.watched.set(body,row);
  try{row.unsubscribe=subscribe(body,contact=>{
   if(this.watched.get(body)!==row||!contact||contact.begin!==true||this.clock<row.warmUntil||typeof contact.targetWorld!=="string"||typeof contact.targetPiece!=="string"||!finite3(contact.point)||!finite3(contact.normal)||!finite3(contact.relativeVelocity))return;
   const key=contact.targetWorld+'/'+contact.targetPiece;
   const speed=contact.closingSpeed;
   if(!Number.isFinite(speed)||speed<1.2)return;
   const sample={...contact,point:[...contact.point],normal:[...contact.normal],relativeVelocity:[...contact.relativeVelocity]};
   if(row.samples.has(key)){if(speed>row.samples.get(key).closingSpeed)row.samples.set(key,sample)}
   else if(row.samples.size<4)row.samples.set(key,sample);
  })}catch(error){this.watched.delete(body);throw error}
  this.counts.peakMonitored=Math.max(this.counts.peakMonitored,this.watched.size);return true;
 }
 unwatch(body){
  const row=this.watched.get(body);if(!row)return;
  this.watched.delete(body);if(typeof row.unsubscribe==='function')row.unsubscribe();
  for(const sample of row.samples.values())this.ingest(row.info,sample);
  row.samples.clear();
 }
 ingest(source,c){
  this.counts.samples++;
  const entry=this.worlds.get(c.targetWorld),runtime=entry?.runtime;
  if(!runtime||!this.worlds.has(source.world)||runtime.health.get(c.targetPiece)<=0||!runtime.maximum.has(c.targetPiece)||source.world===c.targetWorld&&source.piece===c.targetPiece||!finite3(c.point)||!finite3(c.normal)||!finite3(c.relativeVelocity))return;
  const normal=normalize(c.normal),velocity=normalize(c.relativeVelocity);if(!normal||!velocity)return;
  if(source.lineage.depth>=this.maxDepth){this.counts.depthBlocked++;return}
  const pair=source.world+'/'+source.token+'|'+c.targetWorld+'/'+c.targetPiece;
  if(this.recent.has(pair)&&this.clock-this.recent.get(pair)<.65)return;
  const damage=secondaryDamage(c.mass,c.closingSpeed,c.normalImpulse,source.material,runtime.maximum.get(c.targetPiece));
  if(!damage)return;
  if(this.recent.size>=2048&&!this.recent.has(pair)){this.counts.dropped++;return}
  this.recent.set(pair,this.clock);
  const key=c.targetWorld+'/'+c.targetPiece,old=this.buckets.get(key),epoch=runtime.pieceEpochs.get(c.targetPiece);
  const dot=normal.reduce((n,x,i)=>n+x*velocity[i],0);
  const row={world:c.targetWorld,id:c.targetPiece,epoch,damage,strongest:damage,point:[...c.point],normal:dot>0?normal.map(x=>-x):normal,velocity,impulse:Math.min(c.normalImpulse,c.mass*c.closingSpeed*1.5),lineage:{root:source.lineage.root,depth:source.lineage.depth+1},stamp:this.clock};
  if(old&&old.epoch===epoch){
   const total=Math.min(old.damage+damage,runtime.maximum.get(c.targetPiece)*2);
   if(damage>old.strongest){row.damage=total;this.buckets.set(key,row)}else{old.damage=total;old.stamp=this.clock}
   this.counts.merged++;return;
  }
  if(old)this.buckets.delete(key);
  if(this.buckets.size>=this.queueCap){this.counts.dropped++;return}
  this.buckets.set(key,row);this.counts.accepted++;this.counts.peakQueue=Math.max(this.counts.peakQueue,this.buckets.size);
 }
 tick(dt){
  if(!Number.isFinite(dt)||dt<0)return;
  this.clock+=dt;this.elapsed+=dt;
  const level=[...this.worlds.values()].reduce((q,x)=>Math.max(q,Math.max(0,Math.min(3,x.quality()|0))),0);
  this.level=level;let polls=[64,40,24,12][level];
  // Map insertion order is rotated for bounded fairness.
  for(const [body,row] of [...this.watched]){
   if(polls--<=0)break;
   this.watched.delete(body);this.watched.set(body,row);
   for(const sample of row.samples.values())this.ingest(row.info,sample);row.samples.clear();
  }
  if(this.elapsed<[.10,.14,.20,.32][level])return;
  this.elapsed=0;let quota=[8,5,3,1][level];
  for(const [key,row] of this.buckets)if(this.clock-row.stamp>4){this.buckets.delete(key);this.counts.dropped++}
  const ranked=[...this.buckets].sort((a,b)=>b[1].damage-a[1].damage||a[0].localeCompare(b[0]));
  for(const [key,row] of ranked){
   if(quota<=0)break;
   const runtime=this.worlds.get(row.world)?.runtime;
   if(!runtime||runtime.pieceEpochs.get(row.id)!==row.epoch||runtime.health.get(row.id)<=0){this.buckets.delete(key);this.counts.dropped++;continue}
   if(runtime.inFlight||this.inFlight.has(row.world))continue;
   const root=this.roots.get(row.lineage.root)??{count:0,stamp:this.clock};
   if(root.count>=this.perRootCap||this.roots.size>=256&&!this.roots.has(row.lineage.root)){this.buckets.delete(key);this.counts.dropped++;continue}
   const eventId='secondary:'+this.nonce+':'+(++this.serial),push=Math.min(1200,Math.max(row.impulse,row.damage*3));
   this.buckets.delete(key);quota--;root.count++;root.stamp=this.clock;this.roots.set(row.lineage.root,root);
   const task=runtime.submitSecondary({eventId,point:row.point,normal:row.normal,impulse:row.velocity.map(x=>x*push),operations:[{id:row.id,amount:row.damage}]},row.lineage);
   this.inFlight.set(row.world,task);
   void task.then(()=>this.counts.committed++,()=>this.counts.rejected++).finally(()=>{if(this.inFlight.get(row.world)===task)this.inFlight.delete(row.world)});
  }
  for(const [k,t] of this.recent)if(this.clock-t>2)this.recent.delete(k);
  for(const [k,v] of this.roots)if(this.clock-v.stamp>30)this.roots.delete(k);
 }
 get stats(){return {...this.counts,queued:this.buckets.size,monitored:this.watched.size,inFlight:this.inFlight.size,physical:this.physical.size,peakPhysical:this.peakPhysical,physicsLimit:this.physicsLimit}}
 dispose(){for(const body of this.watched.keys())this.unwatch(body);this.worlds.clear();this.buckets.clear();this.recent.clear();this.roots.clear()}
}
// Plug into the existing V12 physics adapter; no duplicate simulation engine.
export function withSecondaryContacts(physics,director,{worldKey,subscribe}){
 if(!physics||typeof physics.acquire!=='function'||typeof physics.release!=='function'||typeof physics.sample!=='function'||typeof subscribe!=='function')throw Error('Existing contact-capable physics adapter required');
 return {
  acquire(input){
   if(!director.canAcquire())return null;
   const body=physics.acquire(input);
   if(body)director.markAcquired(body,worldKey);
   if(body&&input.fragment?.lineage){
    try{director.watch(body,{world:worldKey,piece:input.fragment.piece,token:input.fragment.token,material:input.fragment.material,lineage:input.fragment.lineage},subscribe)}
    catch(error){director.markReleased(body);physics.release(body);throw error}
   }
   return body;
  },
  sample:body=>physics.sample(body),
  release(body){director.unwatch(body);director.markReleased(body);physics.release(body)}
 };
}
