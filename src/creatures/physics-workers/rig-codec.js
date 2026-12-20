import {RigidCapsule} from '../ragdoll/body.js';
import {Joint} from '../ragdoll/joints.js';
import {V,Q} from '../ragdoll/math.js';
const vector=x=>V().fromArray(x),quat=x=>Q().fromArray(x);
const fields=['p','q','v','w','oldP','oldQ'];
const finite=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
export function packState(b){return {id:b.id,p:b.p.toArray(),q:b.q.toArray(),v:b.v.toArray(),w:b.w.toArray(),oldP:b.oldP.toArray(),oldQ:b.oldQ.toArray(),support:!!b.support}}
export function packActors(actors){
 let order=0;
 return actors.map(a=>({actor:a.actor??a.bodies[0]?.actor,active:!!a.active,ignore:[...a.ignore],
  bodies:a.bodies.map(b=>({...packState(b),actor:b.actor,region:b.region,axis:b.axis.toArray(),half:b.half,radius:b.radius,mass:b.mass,kinematic:b.kinematic,invMass:b.invMass,invInertia:b.invInertia,pointRadius:b.pointRadius,contactExtent:b.contactExtent,supportPoints:b.supportPoints.map(p=>p.toArray()),workerOrder:order++})),
  joints:a.joints.map(j=>({a:j.a.id,b:j.b.id,localA:j.localA.toArray(),localB:j.localB.toArray(),rest:j.rest.toArray(),inverseRest:j.inverseRest.toArray(),spec:structuredClone(j.spec),axis:j.axis.toArray(),swing:j.swing,twist:j.twist,hingeAxis:j.hingeAxis?.toArray()??null}))
 }));
}
export function unpackActors(packed){
 const bodies=new Map(),result=packed.map(a=>({...a,ignore:new Set(a.ignore),bodies:a.bodies.map(x=>{
  // Avoid constructor normalization/re-fitting: the wire state is the exact current rigid rig.
  const b=Object.assign(Object.create(RigidCapsule.prototype),x,{axis:vector(x.axis),supportPoints:x.supportPoints.map(vector)});
  for(const k of fields)b[k]=(k==='q'||k==='oldQ'?quat:vector)(x[k]);
  if(bodies.has(b.id))throw Error('duplicate worker body ID');bodies.set(b.id,b);return b;
 })}));
 for(const a of result)a.joints=a.joints.map(x=>{
  const b=bodies.get(x.b),aa=bodies.get(x.a);if(!b||!aa)throw Error('worker joint endpoint missing');
  return Object.assign(Object.create(Joint.prototype),x,{a:aa,b,localA:vector(x.localA),localB:vector(x.localB),rest:quat(x.rest),inverseRest:quat(x.inverseRest),axis:vector(x.axis),hingeAxis:x.hingeAxis?vector(x.hingeAxis):null});
 });
 return result;
}
export function validateStates(bodies,states){
 if(states.length!==bodies.length)throw Error('Worker body count mismatch');
 const map=new Map(states.map(s=>[s.id,s]));if(map.size!==states.length)throw Error('Worker duplicate result');
 for(const b of bodies){
  const s=map.get(b.id);if(!s||typeof s.support!=='boolean'||fields.some(k=>!finite(s[k],k==='q'||k==='oldQ'?4:3)))throw Error('Invalid worker state '+b.id);
  for(const k of ['q','oldQ'])if(Math.abs(s[k].reduce((sum,x)=>sum+x*x,0)-1)>1e-4)throw Error('Invalid worker quaternion');
 }return map;
}
export function commitStates(bodies,states){
 const map=validateStates(bodies,states);
 for(const b of bodies){const s=map.get(b.id);for(const k of fields)b[k].fromArray(s[k]);b.support=s.support}
}
// 21 doubles per body; keep static support points, joint frames and shapes
// cached in the assigned worker. Per-tick states transfer in one buffer.
export const STATE_WIDTH=21;
export function stateBuffer(bodies){
 const out=new Float64Array(bodies.length*STATE_WIDTH);
 for(let i=0;i<bodies.length;i++){const b=bodies[i],k=i*STATE_WIDTH;b.p.toArray(out,k);b.q.toArray(out,k+3);b.v.toArray(out,k+7);b.w.toArray(out,k+10);b.oldP.toArray(out,k+13);b.oldQ.toArray(out,k+16);out[k+20]=b.support?1:0}
 return out;
}
export function decodeStateBuffer(ids,buf){
 if(!(buf instanceof Float64Array)||buf.length!==ids.length*STATE_WIDTH||!buf.every(Number.isFinite))throw Error('Invalid packed rigid state');
 return ids.map((id,i)=>{const k=i*STATE_WIDTH;return {id,p:Array.from(buf.subarray(k,k+3)),q:Array.from(buf.subarray(k+3,k+7)),v:Array.from(buf.subarray(k+7,k+10)),w:Array.from(buf.subarray(k+10,k+13)),oldP:Array.from(buf.subarray(k+13,k+16)),oldQ:Array.from(buf.subarray(k+16,k+20)),support:buf[k+20]===1}});
}
export function staticRigSignature(actors){
 return JSON.stringify(actors.map(a=>({...a,bodies:a.bodies.map(({p,q,v,w,oldP,oldQ,support,...staticBody})=>staticBody)})));
}
