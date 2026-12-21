import {parentPort} from 'node:worker_threads';
import {runBinaryJob} from '../../src/kinds/structure/advanced/fracture-worker.js';
parentPort.on('message',async data=>{
 try{const {result,transfer}=await runBinaryJob(data.job);parentPort.postMessage({id:data.id,result},transfer)}
 catch(e){parentPort.postMessage({id:data.id,error:String(e.message)})}
});
