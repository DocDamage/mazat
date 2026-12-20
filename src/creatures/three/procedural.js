import * as T from 'three';
import {finite} from '../core.js';
// Authored local-axis calibration is mandatory. No assumptions about bone axis conventions.
// Each channel: {bone: unique name, axis: local unit vector, amplitude: radians, phase: cycles}.
export function bakeProceduralClip(root,{name,duration,channels,fps=30,loop=true}){
 finite(duration,.05,60);finite(fps,10,120);
 if(!name||!Array.isArray(channels)||!channels.length)throw Error('Missing clip channels');
 const count=Math.ceil(duration*fps)+1,times=Float32Array.from({length:count},(_,i)=>i/(count-1)*duration);
 const nodes=new Map();
 root.traverse(n=>{if(n.isBone){const list=nodes.get(n.name)??[];list.push(n);nodes.set(n.name,list)}});
 const grouped=new Map();
 for(const c of channels){
   if(nodes.get(c.bone)?.length!==1)throw Error('Missing or ambiguous bone '+c.bone);
   const axis=new T.Vector3().fromArray(c.axis);if(!Number.isFinite(axis.length())||axis.length()<1e-6)throw Error('Invalid calibrated axis');axis.normalize();
   finite(c.amplitude,-Math.PI,Math.PI);finite(c.phase??0);finite(c.bias??0,-Math.PI,Math.PI);
   if(c.harmonic!==undefined){finite(c.harmonic,1,8);if(!Number.isInteger(c.harmonic))throw Error('Integer harmonic required')}
   const list=grouped.get(c.bone)??[];list.push({...c,axis});grouped.set(c.bone,list);
 }
 const tracks=[];
 for(const [bone,list] of grouped){
   const rest=nodes.get(bone)[0].quaternion.clone(),values=new Float32Array(count*4);let previous=null;
   times.forEach((time,i)=>{
     const u=i/(count-1),q=rest.clone();
     for(const c of list){
       const p=(c.harmonic??1)*u+(c.phase??0);
       const envelope=loop?1:Math.sin(Math.PI*u)**2;
       const angle=(c.bias??0)+Math.sin(Math.PI*2*p)*c.amplitude*envelope;
       q.multiply(new T.Quaternion().setFromAxisAngle(c.axis,angle)).normalize();
     }
     if(previous&&q.dot(previous)<0)q.set(-q.x,-q.y,-q.z,-q.w);
     q.toArray(values,i*4);previous=q;
   });
   tracks.push(new T.QuaternionKeyframeTrack(bone+'.quaternion',times,values));
 }
 return new T.AnimationClip(name,duration,tracks);
}
// Generate reusable motion passes. Input calibration supplies the actual named bones and axes.
export function makeMotionSpecs(calibration){
 const channels=(entries)=>entries.map(([role,amp,phase=0,bias=0,harmonic=1])=>{
   const b=calibration[role];if(!b)throw Error('Missing calibration role '+role);
   return {bone:b.bone,axis:b.axis,amplitude:amp,phase,bias,harmonic};
 });
 const gait=(name,duration,amp,phase)=>({name,duration,channels:channels([
   ['foreL',amp,0],['foreR',amp,phase[0]],['hindL',amp,phase[1]],['hindR',amp,phase[2]],
   ['foreLowerL',amp*.5,.25],['foreLowerR',amp*.5,phase[0]+.25],['hindLowerL',amp*.5,phase[1]+.25],['hindLowerR',amp*.5,phase[2]+.25],
   ['spine',amp*.1,0,0,2],['neck',amp*.13,.25]
 ])});
 return {
   ground:()=>[gait('walk',1.1,.4,[.5,.75,.25]),gait('trot',.72,.59,[.5,.5,0]),gait('gallop',.55,.84,[.12,.55,.67])],
   winged:()=>[
     {name:'flap',duration:1.1,channels:channels([['wingL',.65,0],['wingR',-.65,0],['wingElbowL',.25,.16],['wingElbowR',-.25,.16],['tail',.12,.25]])},
     {name:'glide',duration:2,channels:channels([['wingL',.06,0],['wingR',-.06,0],['tail',.1,.25]])}
   ],
   aquatic:()=>[
     {name:'surfaceSwim',duration:1.3,channels:channels([['tail',.28,0],['spine',.12,.25],['finL',.27,.25],['finR',-.27,.25]])},
     {name:'submergedSwim',duration:.85,channels:channels([['tail',.48,0],['spine',.18,.25],['finL',.38,.25],['finR',-.38,.25]])}
   ]
 };
}
