// Bounded persistent worker pool. One slot is GPU-capable, other slots use CPU.
// A hung job retires its worker; GPU loss never blocks the main thread.
export class FracturePool{
 constructor({size=Math.min(4,Math.max(1,(globalThis.navigator?.hardwareConcurrency??4)-2)),queueLimit=16,timeoutMs=5000,enableGpu=true,gpuMinimum=2048,workerFactory=null}={}){
  if(!Number.isInteger(size)||size<1||size>8||!Number.isInteger(queueLimit)||queueLimit<1||queueLimit>64||!Number.isFinite(timeoutMs)||timeoutMs<100||!Number.isInteger(gpuMinimum)||gpuMinimum<1)throw Error('Invalid fracture pool limits');
  this.concurrency=size;this.slots=Array.from({length:size},(_,i)=>({i,worker:null,task:null}));this.queue=[];this.next=0;this.closed=false;this.queueLimit=queueLimit;this.timeoutMs=timeoutMs;this.enableGpu=enableGpu;this.gpuMinimum=gpuMinimum;this.nativeWorker=!workerFactory;this.factory=workerFactory??(()=>new Worker(new URL('./fracture-worker.js',import.meta.url),{type:'module'}));
 }
 submit(job,transfer){
  if(this.closed||this.queue.length>=this.queueLimit)return {promise:Promise.resolve(null),cancel(){}};
  let task;const promise=new Promise((resolve,reject)=>{task={id:++this.next,job,transfer,resolve,reject};this.queue.push(task)});
  this.pump();return {promise,cancel:()=>this.cancel(task)};
 }
 create(slot){
  slot.worker=this.factory();
  slot.worker.onmessage=({data})=>{if(slot.task?.id===data.id)this.finish(slot,data.error?Error(data.error):null,data.result,false)};
  slot.worker.onerror=e=>this.finish(slot,Error(e.message??'worker error'),null,true);
  if(this.nativeWorker&&this.enableGpu&&slot.i===0)slot.worker.postMessage({warmGpu:true,gpuMinimum:this.gpuMinimum});
 }
 prewarm(){
  if(this.closed)return 0;let active=0;for(const slot of this.slots){if(slot.i>=this.concurrency)break;try{if(!slot.worker)this.create(slot);active++}catch{slot.worker=null}}return active
 }
 pump(){
  if(this.closed)return;
  for(const slot of this.slots){
   if(slot.i>=this.concurrency||slot.task||!this.queue.length)continue;
   const task=this.queue.shift();slot.task=task;
   try{
    if(!slot.worker)this.create(slot);
    slot.timer=setTimeout(()=>this.finish(slot,Error('Fracture worker deadline'),null,true),this.timeoutMs);
    slot.worker.postMessage({id:task.id,job:task.job,binary:true,gpu:this.enableGpu&&slot.i===0,gpuMinimum:this.gpuMinimum},task.transfer);
   }catch(e){this.finish(slot,e,null,true)}
  }
 }
 finish(slot,error,value,retire){
  clearTimeout(slot.timer);const task=slot.task;slot.task=null;
  if(retire){slot.worker?.terminate();slot.worker=null}
  if(task)error?task.reject(error):task.resolve(value??null);
  this.pump();
 }
 cancel(task){
  const i=this.queue.indexOf(task);
  if(i>=0){this.queue.splice(i,1);task.resolve(null);return}
  const slot=this.slots.find(s=>s.task===task);
  if(slot)this.finish(slot,null,null,true);
 }
 setConcurrency(n){if(!Number.isInteger(n)||n<1)throw Error("Invalid concurrency");const next=Math.min(n,this.slots.length);if(next===this.concurrency)return;this.concurrency=next;this.pump()}
 close(){
  this.closed=true;
  for(const task of this.queue.splice(0))task.resolve(null);
  for(const slot of this.slots)this.finish(slot,null,null,true);
 }
}
