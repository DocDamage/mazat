import {handleJob} from './worker-jobs.js';
self.addEventListener('message',({data})=>{const {message,transfer}=handleJob(data);self.postMessage(message,transfer)});
