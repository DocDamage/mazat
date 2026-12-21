import {deformGeometry} from './deformation-geometry.js';
import {decodeGeometry,encodeGeometry,transferGeometry} from './fracture-transport.js';
export function runDeformationJob(job){
 const start=performance.now(),source=decodeGeometry(job.geometry);
 try{
  const r=deformGeometry(source,job.state,{budget:job.budget});
  if(!r)return {result:null,transfer:[]};
  const closed=encodeGeometry(r.closed),visual=encodeGeometry(r.visual);
  const result={closed,visual,triangles:r.triangles,closedTriangles:r.closedTriangles,workerMs:performance.now()-start};
  r.closed.dispose();r.visual.dispose();
  return {result,transfer:[...transferGeometry(closed),...transferGeometry(visual)]};
 }finally{source.dispose()}
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data})=>{try{const r=runDeformationJob(data.job);self.postMessage({id:data.id,result:r.result},r.transfer)}catch(e){self.postMessage({id:data.id,error:String(e)})}};
}
