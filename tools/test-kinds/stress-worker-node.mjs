import {parentPort} from 'node:worker_threads';
import {runStressJob} from '../../src/kinds/structure/advanced/stress-worker.js';
parentPort.on('message',({id,job})=>{
 try{parentPort.postMessage({id,result:runStressJob(job)})}
 catch(error){parentPort.postMessage({id,error:String(error)})}
});
