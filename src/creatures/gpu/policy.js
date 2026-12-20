import {BackendPolicy} from '../physics-workers/backend-policy.js';
// Reuse paired timing windows, but keep GPU policy separate from workers.
export class GpuPolicy{
 constructor(mode='auto'){if(!['auto','off','force'].includes(mode))throw Error('Invalid GPU mode');this.mode=mode;this.policy=new BackendPolicy({mode:mode==='force'?'workers':mode==='off'?'local':'auto'})}
 choose(key,eligible){return this.policy.choose(key,{eligible})==='workers'}
 observe(key,used,ms){this.policy.observe(key,used?'workers':'local',ms)}
 status(){const s=this.policy.status();return {...s,backend:s.backend==='workers'?'gpu':'cpu',gpuP95:s.workerP95}}
}
