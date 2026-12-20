// Browser Worker and Node worker_threads use the same message protocol.
// The caller owns pool lifetime; no global singleton or automatic dependency.
export class PhysicsWorkerPool{
 constructor({size=4,createWorker,timeoutMs=10000}={}){
  if(!Number.isInteger(size)||size<1||size>16||typeof createWorker!=='function'||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw Error('Invalid physics worker pool');
  this.size=size;this.createWorker=createWorker;this.timeoutMs=timeoutMs;this.queue=[];this.serial=0;this.closed=false;this.slots=[];this.failure=null;
  try{for(let i=0;i<size;i++)this.slots.push(this.spawn(i))}catch(e){this.close();throw e}
 }
 spawn(index){
  const worker=this.createWorker(index),slot={index,worker,job:null,dead:false};
  const message=m=>this.receive(slot,m?.data??m),error=e=>this.fail(slot,e?.error??e);
  if(typeof worker.addEventListener==='function'){worker.addEventListener('message',message);worker.addEventListener('error',error);worker.addEventListener('messageerror',error)}
  else {worker.on('message',message);worker.on('error',error);worker.on('messageerror',error);worker.on('exit',code=>{if(!slot.dead&&!this.closed)this.fail(slot,Error('Worker exited '+code))})}
  return slot;
 }
 run(kind,payload,{transfer=[],affinity=null}={}){
  if(this.closed||!this.healthy)return Promise.reject(Error('Physics worker pool unavailable'));
  if(affinity!==null&&(!Number.isInteger(affinity)||affinity<0||affinity>=this.size))return Promise.reject(Error('Invalid worker affinity'));
  return new Promise((resolve,reject)=>{this.queue.push({id:++this.serial,kind,payload,transfer,affinity,resolve,reject});this.pump()});
 }
 pump(){
  if(this.closed)return;
  for(const slot of this.slots){
   if(slot.dead||slot.job)continue;
   const i=this.queue.findIndex(j=>j.affinity===null||j.affinity===slot.index);if(i<0)continue;
   const job=this.queue.splice(i,1)[0];slot.job=job;
   job.timer=setTimeout(()=>this.fail(slot,Error('Physics worker timeout')),this.timeoutMs);
   try{slot.worker.postMessage({id:job.id,kind:job.kind,payload:job.payload},job.transfer)}catch(e){this.fail(slot,e)}
  }
 }
 receive(slot,message){
  if(slot.dead||!slot.job||message?.id!==slot.job.id)return;
  const j=slot.job;clearTimeout(j.timer);slot.job=null;
  if(message.ok)j.resolve(message.result);else j.reject(Error(message.error??'Worker task failed'));
  this.pump();
 }
 fail(slot,error){
  if(slot.dead)return;
  this.failure=String(error?.message??error);
  slot.dead=true;if(slot.job){clearTimeout(slot.job.timer);slot.job.reject(Error(this.failure));slot.job=null}
  try{slot.worker.terminate()}catch{}
  // Fail all queued jobs; caller falls back to original precise local solver.
  for(const j of this.queue.splice(0))j.reject(Error('Worker pool interrupted'));
  // Keep other in-flight jobs independent. Do not retry after a transfer.
  this.pump();
 }
 get healthy(){return !this.closed&&this.slots.every(s=>!s.dead)}
 close(){
  if(this.closed)return;this.closed=true;
  for(const j of this.queue.splice(0))j.reject(Error('Worker pool closed'));
  for(const s of this.slots){s.dead=true;if(s.job){clearTimeout(s.job.timer);s.job.reject(Error('Worker pool closed'));s.job=null}try{s.worker.terminate()}catch{}}
 }
}
