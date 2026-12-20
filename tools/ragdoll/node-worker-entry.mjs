import {parentPort} from 'node:worker_threads';
import {handleJob} from '../../src/creatures/physics-workers/worker-jobs.js';
parentPort.on('message',data=>{const {message,transfer}=handleJob(data);parentPort.postMessage(message,transfer)});
