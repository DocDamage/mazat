import {createBrowserPhysicsPool} from '../physics-workers/browser-pool.js';
import {ThreadedCrowdPhysics} from '../ragdoll/threaded-crowd.js';
import {GpuAcceleration} from './runtime.js';
import {CrowdFrameProfiler} from './frame-profiler.js';
// Drop-in factory for the documented ThreadedCrowdPhysics host integration.
// Await initialization before registering actors, and retain a single crowd
// owner. No new dependency, WebGPU renderer migration or project assets.
export async function createAcceleratedCrowd({workers,backend='auto',gpuMode='auto',gpuOptions={},profileOptions={},...options}={}){
 if(!['auto','off','force'].includes(gpuMode))throw Error('Invalid GPU mode');
 const pool=workers===0?null:createBrowserPhysicsPool(workers===undefined?{}:{size:workers});let gpu=null,gpuUnavailableReason=null;
 try{
  if(gpuMode!=='off')gpu=await GpuAcceleration.create({...gpuOptions,mode:gpuMode,onUnavailable:reason=>{
   gpuUnavailableReason=reason;gpuOptions.onUnavailable?.(reason);
  }});
  const crowd=new ThreadedCrowdPhysics({...options,pool,gpu,backend});
  return {crowd,profiler:new CrowdFrameProfiler(profileOptions),gpuAvailable:!!gpu,gpuUnavailableReason,dispose:()=>crowd.dispose()};
 }catch(e){pool?.close();gpu?.close();throw e}
}
