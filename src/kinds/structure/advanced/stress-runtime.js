import {StructuralRuntime} from './runtime.js';
import {STRESS_MATERIALS,inferStressMaterial,evaluateStress} from './stress-model.js';
import {FracturePool} from './fracture-pool.js';
const ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const finite3=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
const assert=(v,message)=>{if(!v)throw Error(message)};
const TICKS=[.18,.24,.32,.45],BATCH=[8,6,4,2];
export class ProgressiveStressRuntime extends StructuralRuntime{
 constructor(manifest,profile,{commitStates,prepareStates=null,sharedStress=null,workerFactory=()=>new Worker(new URL('./stress-worker.js',import.meta.url),{type:'module'}),workerTimeout=5000}={}){
  super(manifest,profile,{commitStates});
  this.prepareStates=prepareStates;this.kinds=new Map();this.maximum=new Map();this.loads=new Map();this.points=new Map();this.rows=new Map();
  for(const id of this.graph.order){
   const p=this.graph.records.get(id),n=this.graph.nodes.get(id);
   const kind=n.material??inferStressMaterial(p.piece??'');
   assert(Object.hasOwn(STRESS_MATERIALS,kind),'Invalid stress material');
   for(const key of ['shearCapacity','bendingCapacity'])if(n[key]!==undefined)assert(Number.isFinite(n[key])&&n[key]>0&&n[key]<=1e6,'Invalid capacity');
   this.kinds.set(id,kind);this.maximum.set(id,p.maxHealth);this.points.set(id,[...(p.translation??[0,0,0])]);
  }
  this.ownsWorker=!sharedStress;this.worker=sharedStress??new FracturePool({size:1,queueLimit:1,enableGpu:false,workerFactory,timeoutMs:workerTimeout});
  this.clock=0;this.revision=0;this.inFlight=false;this.closed=false;this.workerMs=0;
 }
 setLiveLoad(id,amount){
  const old=this.loads.get(id)??{shear:0,bending:0};
  this.setLiveForces(id,amount,old.shear,old.bending);
 }
 setLiveForces(id,weight,shear,bending){
  assert(this.maximum.has(id)&&[weight,shear,bending].every(v=>Number.isFinite(v)&&v>=0&&v<=1e6),'Invalid gameplay load');
  const old=this.loads.get(id);
  if(old?.weight===weight&&old.shear===shear&&old.bending===bending)return;
  if(weight===0&&shear===0&&bending===0)this.loads.delete(id);else this.loads.set(id,{weight,shear,bending});
  this.revision++;
 }
 snapshot(dt,cap,health=this.health){
  return {order:this.graph.order,nodes:this.graph.nodes,maximum:this.maximum,kinds:this.kinds,health:new Map(health),extra:new Map(this.loads),dt,cap};
 }
 plan(event,repair,internal){
  const {eventId,operations,point=[0,0,0],normal=[0,1,0],impulse=[0,0,0]}=event;
  assert(ID.test(eventId)&&typeof eventId==='string'&&(internal||!eventId.startsWith('stress:'))&&Array.isArray(operations)&&operations.length>0&&operations.length<=128&&finite3(point)&&finite3(normal)&&Math.hypot(...normal)>1e-8&&finite3(impulse),'Invalid stress event');
  if(this.events.has(eventId))return null;
  const next=new Map(this.health),affected=new Set(),collapsed=[];
  for(const op of operations){
   const {id,amount}=op;assert(this.maximum.has(id)&&!affected.has(id)&&Number.isFinite(amount)&&amount>0&&amount<=1e6,'Invalid damage operation');
   affected.add(id);const h=next.get(id),factor=internal||repair?1:STRESS_MATERIALS[this.kinds.get(id)].impact;
   next.set(id,Math.max(0,Math.min(this.maximum.get(id),h+amount*factor*(repair?1:-1))));
   if(internal&&h>0&&next.get(id)===0)collapsed.push({id,reason:op.reason});
  }
  if(repair){
   const {rows}=evaluateStress(this.snapshot(0,0,next));
   for(const id of affected)if(next.get(id)>0)assert(rows.get(id).rooted&&rows.get(id).ratio<=1,'Repaired member unstable');
  }
  return {next,affected,changes:this.changes(next),context:{eventId,point:[...point],normal:[...normal],impulse:[...impulse],repair,internal,collapsed,kinds:this.kinds},sequence:this.sequence,revision:this.revision};
 }
 // Existing sync API for simple host. For real asynchronous fracture use
 // submit(), with prepareStates returning a staged disposable result.
 transact(event,{repair=false}={}){
  assert(!this.inFlight&&!this.prepareStates,'Use async submit for staged native/browser geometry');
  const plan=this.plan(event,repair,false);
  return plan?this.commitStress(plan):{duplicate:true,sequence:this.sequence,changes:[],collapsed:[]};
 }
 commitStress(plan,staged=null){
  assert(plan.sequence===this.sequence&&plan.revision===this.revision&&!this.closed,'Stale stress transaction');
  this.commit(plan.next,plan.changes,{...plan.context,staged});
  const {eventId,repair,internal,point,collapsed}=plan.context;
  if(!internal&&!repair)for(const id of plan.affected)this.points.set(id,[...point]);
  if(repair)for(const id of plan.affected)if(this.health.get(id)===this.maximum.get(id))this.points.set(id,[...(this.graph.records.get(id).translation??[0,0,0])]);
  this.events.set(eventId,++this.sequence);if(this.events.size>4096)this.events.delete(this.events.keys().next().value);
  return {duplicate:false,sequence:this.sequence,changes:plan.changes,collapsed};
 }
 async execute(plan){
  if(!plan)return {duplicate:true,sequence:this.sequence,changes:[],collapsed:[]};
  let staged=null,accepted=false;
  try{
   if(plan.changes.length&&this.prepareStates){
    staged=await this.prepareStates(plan.changes,plan.context);
    assert(staged!==null&&staged!==false,'Geometry preparation refused');
   }
   const result=this.commitStress(plan,staged);accepted=true;return result;
  }finally{if(!accepted)staged?.dispose?.()}
 }
 async submit(event,{repair=false}={}){
  assert(!this.inFlight&&!this.closed,'Stress transaction pending');
  this.inFlight=true;
  try{return await this.execute(this.plan(event,repair,false))}finally{this.inFlight=false}
 }
 // Call once per render tick; never accumulate missed stress ticks.
 async tick(dt,quality=0){
  if(this.closed)return null;
  assert(Number.isFinite(dt)&&dt>=0,'Invalid dt');
  quality=Math.max(0,Math.min(3,Math.trunc(quality)||0));
  this.clock+=dt;if(this.inFlight||this.clock<TICKS[quality])return null;
  this.clock=0;this.inFlight=true;
  const seq=this.sequence,rev=this.revision;
  try{
   const r=await this.worker.submit(this.snapshot(TICKS[quality],BATCH[quality]),[]).promise;
   if(!r||this.closed||seq!==this.sequence||rev!==this.revision)return null;
   this.rows=r.rows;this.workerMs=r.workerMs;this.lastStressResult=r;
   return r.operations.length?await this.execute(this.plan({eventId:'stress:'+(seq+1),operations:r.operations},false,true)):null;
  }finally{this.inFlight=false}
 }
 report(){return {sequence:this.sequence,rows:this.rows,workerMs:this.workerMs,points:this.points}}
 save(){
  assert(!this.inFlight,'Wait for stress transaction');
  return {...super.save(),kind:'structure-runtime-stress-browser',materials:[...this.kinds],loads:[...this.loads],points:[...this.points].map(([id,p])=>[id,[...p]])};
 }
 restore(data){
  assert(!this.inFlight&&this.sequence===0&&data?.kind==='structure-runtime-stress-browser'&&data.version===1&&data.kitRevision===this.manifest.kitRevision&&data.manifestSha256===this.manifest.current.sha256&&JSON.stringify(data.supportProfile)===JSON.stringify(this.graph.profile)&&JSON.stringify(data.materials)===JSON.stringify([...this.kinds]),'Wrong stress save');
  assert(Number.isSafeInteger(data.sequence)&&data.sequence>=0&&data.health&&Object.keys(data.health).length===this.health.size&&Array.isArray(data.events)&&data.events.length<=4096&&Array.isArray(data.loads)&&Array.isArray(data.points),'Invalid stress save');
  const next=new Map(),events=new Map(),loads=new Map(),points=new Map();let prior=0;
  for(const [id,max] of this.maximum){const h=data.health[id];assert(Number.isFinite(h)&&h>=0&&h<=max,'Invalid health');next.set(id,h)}
  for(const row of data.events){assert(Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&ID.test(row[0])&&!events.has(row[0])&&Number.isSafeInteger(row[1])&&row[1]>prior&&row[1]<=data.sequence,'Invalid ledger');events.set(row[0],row[1]);prior=row[1]}
  for(const [id,load] of data.loads){assert(this.maximum.has(id)&&!loads.has(id)&&load&&Object.keys(load).length===3&&[load.weight,load.shear,load.bending].every(v=>Number.isFinite(v)&&v>=0&&v<=1e6),'Invalid load');loads.set(id,load)}
  for(const [id,point] of data.points){assert(this.maximum.has(id)&&!points.has(id)&&finite3(point),'Invalid point');points.set(id,[...point])}
  assert(points.size===this.maximum.size,'Missing crack point');
  this.commit(next,this.changes(next),{restore:true});
  this.events=events;this.sequence=data.sequence;this.loads=loads;this.points=points;return true;
 }
 dispose(){this.closed=true;if(this.ownsWorker)this.worker.close()}
}
