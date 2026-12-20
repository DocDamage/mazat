import * as T from 'three';
import {V,Q,clamp,yawQuaternion,up} from './math.js';
import {sampleRecovery,RECOVERY_CLIPS} from './recovery-clips.js';
const smooth=t=>clamp(t,0,1)**2*(3-2*clamp(t,0,1));
export function recoverySide(binding){
 const torso=binding.bodies.find(b=>b.region==='torso')??binding.bodies[0],entry=binding.entries.find(e=>binding.actor+':'+e.spec.name===torso.id);
 // Compare actual torso orientation to its original model frame, not global
 // Euler values (creature Blender bone axes differ from VRM axes).
 const delta=torso.q.clone().multiply(entry.rest.clone().invert());
 const front=V(0,0,1).applyQuaternion(delta),side=V(1,0,0).applyQuaternion(delta);
 if(Math.abs(front.y)>.55)return front.y>0?'getUpSupine':'getUpProne';
 if(Math.abs(side.y)>.45)return side.y>0?'getUpLeft':'getUpRight';
 return 'getUpProne';
}
function clipRotations(asset,name,phase,binding){
 const clip=asset?.clips?.[name]?.clip;if(!clip)return new Map(binding.entries.map(e=>[e.spec.name,e.neutral.clone()]));
 const out=new Map(binding.entries.map(e=>[e.spec.name,e.neutral.clone()]));
 for(const t of clip.tracks){
  const {nodeName,propertyName}=T.PropertyBinding.parseTrackName(t.name);
  if(propertyName!=='quaternion'||!out.has(nodeName))continue;
  const x=t.createInterpolant().evaluate(clip.duration*phase);out.set(nodeName,Q().fromArray(x).normalize());
 }return out;
}
export class GetUp{
 constructor(binding,world,{asset=null,water=false,delay=0}={}){
  this.binding=binding;this.start=binding.poseSnapshot();this.asset=asset;this.water=water;this.elapsed=0;this.name=water?'recoverSwim':recoverySide(binding);
  this.duration=(binding.kind==='rider'?RECOVERY_CLIPS[this.name].duration:2.4)+delay;
  const top=binding.bodies[0],forward=V(0,0,1).applyQuaternion(top.q.clone().multiply(binding.top.rest.clone().invert()));
  this.yaw=yawQuaternion(forward);
  const anchor=binding.anchor();this.goal=V(anchor.x,world.groundHeight(anchor.toArray()),anchor.z);
  if(water)this.goal.y=(world.waterHeight(anchor.toArray())??this.goal.y)-binding.size*.36;
  // Root path stays close to the downed body. Blocked corridors do not
  // teleport the entity into a clear spot.
  this.goal.x=clamp(this.goal.x,this.start.p.x-binding.size*.45,this.start.p.x+binding.size*.45);
  this.goal.z=clamp(this.goal.z,this.start.p.z-binding.size*.45,this.start.p.z+binding.size*.45);
  this.last=this.start;this.done=false;this.blocked=false;
 }
 step(dt,world){
  this.elapsed+=dt;const t=clamp(this.elapsed/this.duration,0,1),blend=smooth(t/.28),b=this.binding;
  let desired;
  if(b.kind==='rider')desired=sampleRecovery(this.name,t);
  else{
   const first=clipRotations(this.asset,this.water?'submergedIdle':'land',.35,b),
    stand=clipRotations(this.asset,this.water?'surfaceIdle':'idle',0,b),w=smooth((t-.3)/.7);
   desired=new Map([...first].map(([k,q])=>[k,q.clone().slerp(stand.get(k)??q,w)]));
  }
  const pose={p:this.start.p.clone().lerp(this.goal,smooth(t)),q:this.start.q.clone().slerp(this.yaw,smooth(t)),bones:new Map()};
  for(const [k,q] of this.start.bones)pose.bones.set(k,q.clone().slerp(desired.get(k)??q,blend).normalize());
  b.setPose(pose);
  // Ground-aware root lift for the transitioning capsule envelope; never
  // change bone lengths. Skip floor lift while swimming near the surface.
  if(!this.water&&b.skinClearance.measure(world).samples===0){
   let lift=0;for(const s of b.shapes()){
    const d=s.axis.clone().applyQuaternion(s.q).multiplyScalar(s.half);
    for(const p of [s.p.clone().add(d),s.p.clone().sub(d)])lift=Math.max(lift,world.groundHeight(p.toArray())+s.radius-p.y-.012);
    for(const v of s.supportPoints??[]){const p=v.clone().applyQuaternion(s.q).add(s.p);lift=Math.max(lift,world.groundHeight(p.toArray())+s.pointRadius-p.y-.008)}
   }
   if(lift>0){pose.p.y+=Math.min(lift,b.size*.7);b.setPose(pose)}
  }
  b.strain.apply(Math.min(1,(1-t)*5));
  const exactLift=b.skinClearance.apply(world,{poseVertices:b.strain.poseVertices});if(exactLift>0)pose.p.y+=exactLift;
  if(world.clear&&!world.clear(this.last.p.toArray(),pose.p.toArray(),Math.max(.1,b.size*.12))){
   b.setPose(this.last);b.strain.apply();this.blocked=true;return false;
  }
  // Test the actual candidate capsule samples, not just the root corridor.
  if(world.ragdollContacts){
   for(const s of b.shapes()){
    const d=s.axis.clone().applyQuaternion(s.q).multiplyScalar(s.half);
    for(const p of [s.p,s.p.clone().add(d),s.p.clone().sub(d)]){
     if(world.ragdollContacts(p.toArray(),s.radius).some(c=>c.material!=='ground'&&c.depth>.025)){
      b.setPose(this.last);b.strain.apply();this.blocked=true;return false;
     }
    }
   }
  }
  this.last=pose;this.done=t===1;return this.done;
 }
}
