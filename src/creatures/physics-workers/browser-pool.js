import {PhysicsWorkerPool} from './pool.js';
// Works with the native Vite worker loader. No SharedArrayBuffer, COOP/COEP,
// Blob worker, CDN or additional package required.
export function createBrowserPhysicsPool({size=Math.max(1,Math.min(6,(globalThis.navigator?.hardwareConcurrency??4)-2)),timeoutMs=10000}={}){
 if(typeof Worker==='undefined')return null;
 try{return new PhysicsWorkerPool({size,timeoutMs,createWorker:()=>new Worker(new URL('./browser-entry.js',import.meta.url),{type:'module'})})}catch{return null}
}
