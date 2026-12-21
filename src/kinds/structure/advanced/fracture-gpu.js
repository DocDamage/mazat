import {ComputeDevice,deadline} from '../../../creatures/gpu/device.js';
export const FRACTURE_SIDE_WGSL=`
struct Params { origin:vec4f, normal:vec4f, count:u32, a:u32, b:u32, c:u32 }
@group(0) @binding(0) var<storage,read> points:array<vec4f>;
@group(0) @binding(1) var<storage,read> params:Params;
@group(0) @binding(2) var<storage,read_write> sides:array<i32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=params.count){return;}
 let a=points[3u*i].xyz;let b=points[3u*i+1u].xyz;let c=points[3u*i+2u].xyz;
 let o=params.origin.xyz;let n=params.normal.xyz;
 let d=vec3f(dot(a-o,n),dot(b-o,n),dot(c-o,n));
 let guard=0.0001+0.000008*(length(a)+length(b)+length(c)+length(o));
 var side=0;
 if(min(d.x,min(d.y,d.z))>guard){side=1;}
 if(max(d.x,max(d.y,d.z)) < -guard){side=-1;}
 sides[i]=side;
}`;
class ClassifierDevice extends ComputeDevice{
 async init(){
  const module=this.device.createShaderModule({code:FRACTURE_SIDE_WGSL});
  const info=await deadline(module.getCompilationInfo(),this.timeoutMs);
  if(info.messages.some(m=>m.type==='error'))throw Error('fracture shader compilation failed');
  this.pipelines.set('fracture-sides',await deadline(this.device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}}),this.timeoutMs));
 }
 static async open(gpu){
  if(!gpu)return null;let device;
  try{
   const adapter=await deadline(gpu.requestAdapter({powerPreference:'high-performance'}),600);
   if(!adapter)return null;
   const pending=adapter.requestDevice();
   try{device=await deadline(pending,600)}catch(e){pending.then(d=>d.destroy(),()=>{});throw e}
   const compute=new ClassifierDevice(device,{timeoutMs:600,dispatchTimeoutMs:200});
   await compute.init();return compute.healthy?compute:null;
  }catch{device?.destroy();return null}
 }
}
export function encodeClassification({faces,origin,normal}){
 const points=new Float32Array(faces.length*12),params=new Float32Array(12);
 let at=0;
 for(const {v} of faces)for(const {p} of v){points[at++]=p.x;points[at++]=p.y;points[at++]=p.z;at++}
 params.set([origin.x,origin.y,origin.z,0,normal.x,normal.y,normal.z,0]);
 new Uint32Array(params.buffer)[8]=faces.length;
 return [points,params];
}
// Conservative GPU whole-side filter. Ambiguous faces always go to exact CPU clipping.
export class FractureGpu{
 constructor({minimum=2048,gpu=globalThis.navigator?.gpu,compute=null}={}){
  this.minimum=minimum;this.gpu=gpu;this.compute=compute;this.attempted=!!compute;this.opening=null;this.closed=false;this.stats={dispatches:0,classified:0,fallbacks:0};
 }
 async warmup(){
  if(this.closed)return null;if(!this.attempted){this.attempted=true;this.opening=ClassifierDevice.open(this.gpu).then(c=>{if(this.closed){c?.close();return null}this.compute=c;return c})}
  return this.opening??this.compute
 }
 async classify(input){
  if(input.faces.length<this.minimum)return null;
  await this.warmup();
  if(!this.compute?.healthy){this.stats.fallbacks++;return null}
  try{
   const result=await this.compute.run('fracture-sides',encodeClassification(input),input.faces.length*4,input.faces.length,Int32Array);
   if(result.length!==input.faces.length||result.some(v=>v!==-1&&v!==0&&v!==1))throw Error('invalid fracture side mask');
   this.stats.dispatches++;this.stats.classified+=result.reduce((n,v)=>n+(v!==0),0);
   return result;
  }catch{this.compute.close();this.stats.fallbacks++;return null}
 }
 close(){this.closed=true;this.compute?.close()}
}
