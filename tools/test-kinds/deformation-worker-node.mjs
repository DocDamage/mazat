import {parentPort} from 'node:worker_threads';
import {runDeformationJob} from '../../src/kinds/structure/advanced/deformation-worker.js';
parentPort.on('message',({id,job})=>{
 try{const r=runDeformationJob(job);parentPort.postMessage({id,result:r.result},r.transfer)}
 catch(error){parentPort.postMessage({id,error:String(error)})}
});
