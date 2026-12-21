// Optional bounded rendered-frame capture. No allocations while sampling.
export function recommendProfile({renderer='',cores=0,memory=0}={}){
 const name=String(renderer).toLowerCase();
 if(/swiftshader|llvmpipe|software|basic render/.test(name))return 'conservative';
 if(/iris|uhd graphics|intel.*graphics|integrated|vega [0-9]/.test(name))return 'integrated';
 if(/geforce|rtx|radeon rx|arc a[357]/.test(name)&&cores>=6)return 'desktop';
 return cores>0&&cores<=4||memory>0&&memory<=4?'conservative':'auto'
}
export function browserHardware(renderer,navigator=globalThis.navigator){
 const gl=renderer?.getContext?.();let name='',vendor='';
 try{const ext=gl?.getExtension('WEBGL_debug_renderer_info');if(ext){name=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);vendor=gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)}else if(gl){name=gl.getParameter(gl.RENDERER);vendor=gl.getParameter(gl.VENDOR)}}catch{}
 const result={renderer:name,vendor,cores:navigator?.hardwareConcurrency??0,memory:navigator?.deviceMemory??0,webgl2:!!renderer?.capabilities?.isWebGL2,webgpu:!!navigator?.gpu};
 return {...result,recommended:recommendProfile(result)}
}
export class FrameCapture{
 constructor(max=36000,clock=()=>performance.now()){if(!Number.isInteger(max)||max<1||max>36000)throw Error('Invalid frame capture cap');this.frames=new Float64Array(max);this.clock=clock;this.active=false;this.count=0}
 start(){this.count=0;this.started=this.clock();this.active=true}
 sample(dt){if(!this.active||!Number.isFinite(dt)||dt<=0)return;this.frames[this.count++]=dt*1000;if(this.count===this.frames.length)this.active=false}
 stop(metadata={}){this.active=false;const v=Array.from(this.frames.subarray(0,this.count)).sort((a,b)=>a-b),pct=q=>v[Math.max(0,Math.ceil(v.length*q)-1)]??null,sum=v.reduce((s,x)=>s+x,0);
 return {version:1,scope:'Rendered frame intervals; CPU stage metrics are synchronous, not GPU timings',frames:v.length,elapsedMs:this.clock()-this.started,meanMs:v.length?sum/v.length:null,fps:sum?1000*v.length/sum:null,p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1),overBudget:v.filter(x=>x>1000/60).length,...metadata}}
}
export async function probeCompute(gpu=globalThis.navigator?.gpu,timeoutMs=2500){
 if(!gpu)return {available:false,reason:'WebGPU unavailable; CPU fallback retained'};
 let device,buffer,read,timer,expired=false;
 const deadline=p=>Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error('GPU probe deadline'))},timeoutMs)})]).finally(()=>clearTimeout(timer));
 try{
  const adapter=await deadline(gpu.requestAdapter());if(!adapter)return {available:false,reason:'No compatible GPU adapter'};
  const pending=adapter.requestDevice();pending.then(d=>{if(expired)d.destroy()},()=>{});device=await deadline(pending);
  const module=device.createShaderModule({code:'@group(0) @binding(0) var<storage,read_write> values: array<u32>; @compute @workgroup_size(1) fn main(){ values[0]=42u; }'});
  const pipeline=await deadline(device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}}));
  buffer=device.createBuffer({size:4,usage:128|4});read=device.createBuffer({size:4,usage:1|8});
  const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]});
  const enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(1);pass.end();enc.copyBufferToBuffer(buffer,0,read,0,4);device.queue.submit([enc.finish()]);
  await deadline(read.mapAsync(1));const value=new Uint32Array(read.getMappedRange())[0];read.unmap();if(value!==42)throw Error('GPU readback mismatch');
  return {available:true,verifiedReadback:true,adapter:adapter.info?.description??adapter.info?.device??'',fallback:adapter.info?.isFallbackAdapter??null,scope:'Minimal compute dispatch/readback, not fracture or FPS certification'}
 }catch(e){return {available:false,reason:String(e.message??e)}}finally{clearTimeout(timer);buffer?.destroy();read?.destroy();device?.destroy()}
}
