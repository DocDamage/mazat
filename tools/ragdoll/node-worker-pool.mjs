import {Worker} from 'node:worker_threads';
import {availableParallelism} from 'node:os';
import {PhysicsWorkerPool} from '../../src/creatures/physics-workers/pool.js';
export function createNodePhysicsPool({size=Math.max(1,Math.min(6,availableParallelism()-1)),timeoutMs=10000}={}){
 return new PhysicsWorkerPool({size,timeoutMs,createWorker:()=>new Worker(new URL('./node-worker-entry.mjs',import.meta.url),{type:'module'})});
}
