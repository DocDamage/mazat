import {evaluateStress} from './stress-model.js';
import {advanceDeformation,magnitude} from './deformation-model.js';
import {thermalDeform} from './thermal-model.js';
export function runStressJob(data){
 const start=performance.now();
 const result=evaluateStress(data);
 if(data.deformations){
  const next=new Map(data.deformations);
  for(const [id,row] of result.rows){
   const state=next.get(id);if(row.ratio<.15&&magnitude(state)<.001&&!data.thermal?.has(id))continue;
   let d=advanceDeformation(state,data.kinds.get(id),row,1-data.health.get(id)/data.maximum.get(id),data.dt,data.resting?.get(id));
   if(data.thermal?.has(id))d=thermalDeform(d,data.thermal.get(id),data.kinds.get(id),data.dt);next.set(id,d);
  }
  result.deformations=next;
 }
 return {...result,workerMs:performance.now()-start};
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data})=>{
  try{self.postMessage({id:data.id,result:runStressJob(data.job)})}
  catch(error){self.postMessage({id:data.id,error:String(error)})}
 };
}
