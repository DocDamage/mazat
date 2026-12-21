import {BOX_PAIRS_WGSL,INVERSE_SKIN_WGSL,CONTACT_FLAGS_WGSL} from './shaders.js';
const U={MAP_READ:1,COPY_SRC:4,COPY_DST:8,STORAGE:128};
const MAX_BYTES=64*1024*1024;
export async function deadline(promise,ms,reason='GPU deadline exceeded'){
 let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(reason)),ms)})])}finally{clearTimeout(timer)}
}
// Independent WebGPU compute device; works beside the existing WebGL
// renderer, without changing the renderer, assets, or requiring float64.
export class ComputeDevice{
 static async create({gpu=globalThis.navigator?.gpu,powerPreference='high-performance',timeoutMs=3000,dispatchTimeoutMs=250,onUnavailable=()=>{}}={}){
  if(!gpu){onUnavailable('WebGPU is unavailable');return null}let device=null;
  try{
   const adapter=await deadline(gpu.requestAdapter({powerPreference}),timeoutMs);
   if(!adapter){onUnavailable('WebGPU returned no compatible adapter');return null}
   const pending=adapter.requestDevice();
   try{device=await deadline(pending,timeoutMs)}catch(e){pending.then(d=>d.destroy(),()=>{});throw e}
   const info=adapter.info;
   const adapterInfo={vendor:info?.vendor,architecture:info?.architecture,device:info?.device,
    description:info?.description,fallback:info?.isFallbackAdapter};
   const compute=new ComputeDevice(device,{timeoutMs,dispatchTimeoutMs,adapterInfo});
   await compute.init();
   if(!compute.healthy){onUnavailable(compute.reason);return null}
   return compute;
  }catch(error){device?.destroy();onUnavailable(String(error?.message??error));return null}
 }
 constructor(device,{timeoutMs=3000,dispatchTimeoutMs=250,adapterInfo=''}={}){
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0||!Number.isFinite(dispatchTimeoutMs)||dispatchTimeoutMs<=0)throw Error('Invalid GPU timeout');
  this.device=device;this.timeoutMs=timeoutMs;this.dispatchTimeoutMs=dispatchTimeoutMs;this.adapterInfo=adapterInfo;this.healthy=true;this.reason=null;this.tail=Promise.resolve();this.pipelines=new Map();this.slots=new Map();this.bindGroups=new Map();
  this.stats={dispatches:0,bytesUploaded:0,bytesRead:0,failures:0,ms:0,bufferAllocations:0,bindGroupAllocations:0};
  device.lost?.then(info=>this.disable('Device lost: '+info.message),()=>this.disable('Device lost'));
  device.addEventListener?.('uncapturederror',e=>this.disable(String(e.error?.message??'Uncaptured GPU error')));
 }
 async init(){
  for(const [key,code] of [['pairs',BOX_PAIRS_WGSL],['inverse',INVERSE_SKIN_WGSL],['contact-flags',CONTACT_FLAGS_WGSL]]){
   const module=this.device.createShaderModule({code});
   const info=await deadline(module.getCompilationInfo(),this.timeoutMs);
   if(info.messages.some(m=>m.type==='error'))throw Error(info.messages.map(m=>m.message).join('\n'));
   this.pipelines.set(key,await deadline(this.device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}}),this.timeoutMs));
  }
 }
 disable(reason='GPU disposed'){
  if(!this.healthy)return;this.healthy=false;this.reason=reason;
  for(const b of this.slots.values())b.buffer.destroy();this.slots.clear();this.bindGroups.clear();this.device.destroy();
 }
 close(){this.disable()}
 buffer(key,size,usage){
  const old=this.slots.get(key);
  if(old&&old.size>=size)return old.buffer;
  if(old){old.buffer.destroy();this.bindGroups.clear()}
  const max=Math.min(MAX_BYTES,Number(this.device.limits.maxBufferSize));
  const capacity=Math.min(max,Math.max(size,256,2**Math.ceil(Math.log2(size))));
  if(size>capacity)throw Error('GPU buffer budget exceeded');
  const buffer=this.device.createBuffer({size:capacity,usage});this.slots.set(key,{buffer,size:capacity});this.stats.bufferAllocations++;return buffer;
 }
 run(name,inputs,outputBytes,count,Type){
  const task=()=>this.dispatch(name,inputs,outputBytes,count,Type);
  const p=this.tail.then(task);this.tail=p.catch(()=>{});return p;
 }
 async dispatch(name,inputs,outputBytes,count,Type){
  if(!this.healthy)throw Error(this.reason??'GPU unavailable');
  const d=this.device,pipeline=this.pipelines.get(name),start=performance.now();
  if(!pipeline||!Number.isInteger(count)||count<1||Math.ceil(count/64)>d.limits.maxComputeWorkgroupsPerDimension)throw Error('GPU dispatch size unsupported');
  const sizes=[...inputs.map(a=>a.byteLength),outputBytes];
  if(sizes.some(s=>s<4||s%4||s>Math.min(d.limits.maxStorageBufferBindingSize,MAX_BYTES)))throw Error('GPU binding size unsupported');
  let scoped=false,read;
  try{
   d.pushErrorScope('validation');scoped=true;
   const src=inputs.map((a,i)=>{const b=this.buffer(name+':in'+i,a.byteLength,U.STORAGE|U.COPY_DST);d.queue.writeBuffer(b,0,a);return b});
   const output=this.buffer(name+':out',outputBytes,U.STORAGE|U.COPY_SRC|U.COPY_DST);
   if(name==='pairs')d.queue.writeBuffer(output,0,new Uint32Array(1));
   read=this.buffer(name+':map',outputBytes,U.MAP_READ|U.COPY_DST);
   const entries=[...src,output].map((buffer,binding)=>({binding,resource:{buffer,size:sizes[binding]}}));
   let cached=this.bindGroups.get(name);
   if(!cached||cached.sizes.some((s,i)=>s!==sizes[i])||cached.sizes.length!==sizes.length||cached.buffers.some((b,i)=>b!==entries[i].resource.buffer)){
    cached={sizes,buffers:entries.map(e=>e.resource.buffer),group:d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries})};this.bindGroups.set(name,cached);this.stats.bindGroupAllocations++
   }
   const group=cached.group;
   const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(count/64));pass.end();
   enc.copyBufferToBuffer(output,0,read,0,outputBytes);d.queue.submit([enc.finish()]);
   const scope=d.popErrorScope();scoped=false;
   const err=await deadline(scope,this.dispatchTimeoutMs);if(err)throw Error(err.message);
   await deadline(read.mapAsync(1,0,outputBytes),this.dispatchTimeoutMs);
   if(!this.healthy)throw Error('GPU lost during dispatch');
   const result=new Type(read.getMappedRange(0,outputBytes).slice(0));read.unmap();
   this.stats.dispatches++;this.stats.bytesUploaded+=sizes.slice(0,-1).reduce((a,b)=>a+b,0);this.stats.bytesRead+=outputBytes;return result;
  }catch(e){
   if(scoped)d.popErrorScope().catch(()=>{});
   if(read?.mapState==='mapped')read.unmap();
   this.stats.failures++;this.disable(String(e.message??e));throw e;
  }finally{this.stats.ms+=performance.now()-start}
 }
}
