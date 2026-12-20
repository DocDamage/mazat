import {add,sub,mul} from '../core.js';
// Preview-only uniform mount fitting. Never changes avatar mesh, skeleton,
// skin weights, sculpt settings or exported VRM data.
export function scaledSockets(sockets,root,ratio){
 return Object.fromEntries(Object.entries(sockets).map(([k,s])=>[k,{...s,position:add(root,mul(sub(s.position,root),ratio)),velocity:mul(s.velocity??[0,0,0],ratio)}]));
}
export function chooseMountScale(riderPose,sockets,root,current=1){
 if(!riderPose||!sockets?.seat)return null;
 const preferred=Math.max(.52,Math.min(1.35,riderPose.standHeight/.95));
 const candidates=[current,preferred,1,...Array.from({length:18},(_,i)=>.48+i*.05)]
  .filter(x=>x>=.48&&x<=1.35).sort((a,b)=>Math.abs(a-current)-Math.abs(b-current));
 let last=null;
 for(const scale of [...new Set(candidates)]){
  const report=riderPose.fit(scaledSockets(sockets,root,scale/current));last=report;
  if(report.ok)return {ok:true,scale,report};
 }
 return {ok:false,report:last,reason:'No reach-safe uniform mount scale for this avatar; author an alternative saddle profile.'};
}
export function scaledManifest(source,scale){
 const m=structuredClone(source);for(const key of ['walkSpeed','runSpeed','flightSpeed','swimSpeed','acceleration','radius','stallSpeed','takeoffSpeed'])m.config[key]*=scale;
 for(const gait of Object.values(m.gaits??{}))gait.cycleDistance*=scale;
 return m;
}
