import {Box3,Vector3,Quaternion} from 'three';
// Bounded fixed-step game collision adapter. Closed fragments use conservative
// box proxies; Godot uses convex hulls. No broad-phase allocation per body.
const MASS={wood:620,glass:2500,stone:2350,concrete:2200,steel:7850};
const BOUNCE={wood:.12,glass:.025,stone:.035,concrete:.035,steel:.08};
const AXES=['x','y','z'],EPS=.0001,STEP=1/60;
function rayBox(p,d,box,h){
 let enter=0,exit=1,axis='',sign=0;
 for(const a of AXES){
  const lo=box.min[a]-h[a],hi=box.max[a]+h[a],v=d[a];
  if(Math.abs(v)<1e-9){if(p[a]<lo||p[a]>hi)return null;continue}
  let t1=(lo-p[a])/v,t2=(hi-p[a])/v;
  if(t1>t2)[t1,t2]=[t2,t1];
  if(t1>=enter){enter=t1;axis=a;sign=-Math.sign(v)}
  exit=Math.min(exit,t2);if(enter>exit)return null
 }
 return axis&&enter>=0&&enter<=1?{t:enter,axis,sign}:null
}
export class PreviewPhysics {
 constructor({cap=64,ground=()=>-.24,onActor=()=>{}}={}){
  this.cap=cap;this.ground=ground;this.onActor=onActor;this.active=new Map();this.free=[];this.colliders=new Map();this.serial=0;this.accumulator=0;this.clock=0;this.metrics={steps:0,contacts:0,checks:0,droppedSteps:0,peak:0};
  this.delta=new Vector3();this.point=new Vector3();this.normal=new Vector3();this.oldVelocity=new Vector3();
  this.q=new Quaternion();this.spinAxis=new Vector3(0,0,1);
 }
 setCollider(world,id,mesh,{actor=false}={}){
  const key=world+'/'+id;let row=this.colliders.get(key);
  if(!row){if(this.colliders.size>=512)throw Error('Collider budget reached');row={key,world,id,box:new Box3(),actor};this.colliders.set(key,row)}
  row.mesh=mesh;row.actor=actor;row.box.setFromObject(mesh);row.enabled=mesh.visible;return row
 }
 removeWorld(world){for(const [key,row] of this.colliders)if(row.world===world)this.colliders.delete(key)}
 refresh(){for(const row of this.colliders.values()){row.enabled=row.mesh.visible;if(row.enabled)row.box.setFromObject(row.mesh)}}
 acquire({mesh,volume,position,quaternion,velocity,fragment}){
  if(this.active.size>=this.cap)return null;
  const g=mesh.geometry;g.computeBoundingBox();const row=this.free.pop()??{position:new Vector3(),quaternion:new Quaternion(),velocity:new Vector3(),half:new Vector3(),center:new Vector3(),angular:new Vector3(),listeners:new Set()};
  row.token=++this.serial;row.fragment=fragment;row.position.copy(position);row.quaternion.copy(quaternion);row.velocity.copy(velocity);g.boundingBox.getSize(row.half).multiplyScalar(.5).max(new Vector3(.01,.01,.01));g.boundingBox.getCenter(row.center);
  row.kind=fragment.material;row.mass=Math.min(5000,Math.max(.05,volume*(MASS[row.kind]??2350)));row.angular.set(.7,0,.4).multiplyScalar(Math.min(4,velocity.length()*.15));row.sleeping=false;row.slow=0;row.lastKey='';row.contactTime=-1;row.age=0;row.offset=row.center.clone().applyQuaternion(quaternion);
  // Source lineage is used by the shared director; source world is supplied by adapter.
  this.active.set(row.token,row);this.metrics.peak=Math.max(this.metrics.peak,this.active.size);return row
 }
 sample(body){return body}
 subscribe(body,fn){body.listeners.add(fn);return()=>body.listeners.delete(fn)}
 release(body){if(!this.active.delete(body.token))return;body.listeners.clear();body.fragment=null;this.free.push(body)}
 adapter(world){return {acquire:input=>{const b=this.acquire(input);if(b)b.world=world;return b},sample:b=>this.sample(b),release:b=>this.release(b)}}
 listActive(cap){return [...this.active.values()].slice(0,cap).map(b=>({token:b.token,point:b.position.toArray()}))}
 kick(token,velocity){const b=this.active.get(token);if(!b)return false;b.velocity.add(new Vector3(...velocity)).clampLength(0,25);b.sleeping=false;b.slow=0;return true}
 // The shockwave adapter uses generation tokens rather than pool objects.
 bodyAdapter(){return {listActive:n=>this.listActive(n),sample:t=>this.active.get(t)?.position.toArray(),kick:(t,v)=>this.kick(t,v)}}
 tick(dt,quality=0){
  if(!Number.isFinite(dt)||dt<=0)return;this.accumulator+=Math.min(.1,dt);let count=0;
  while(this.accumulator>=STEP&&count<3){this.accumulator-=STEP;this.step(STEP,quality);count++}
  if(this.accumulator>=STEP){this.metrics.droppedSteps+=Math.floor(this.accumulator/STEP);this.accumulator%=STEP}
 }
 step(dt,quality){
  this.clock+=dt;this.metrics.steps++;
  for(const b of this.active.values()){
   if(b.sleeping)continue;b.age+=dt;b.velocity.y-=9.81*dt;
   const d=this.delta.copy(b.velocity).multiplyScalar(dt),p=this.point.copy(b.position).add(b.offset);
   let best=null,target=null;
   for(const row of this.colliders.values()){
    if(!row.enabled||row.world===b.world&&row.id===b.fragment.piece)continue;
    this.metrics.checks++;const hit=rayBox(p,d,row.box,b.half);
    if(hit&&(!best||hit.t<best.t)){best=hit;target=row}
   }
   if(best){
    const n=this.normal.set(0,0,0);n[best.axis]=best.sign;
    const speed=-b.velocity.dot(n);b.position.addScaledVector(d,Math.max(0,best.t-EPS));b.position.addScaledVector(n,.002);
    if(speed>0){
     this.oldVelocity.copy(b.velocity);b.velocity.addScaledVector(n,speed*(1+(BOUNCE[b.kind]??.035))).multiplyScalar(.82);
     if(speed>=1.2&&(target.key!==b.lastKey||this.clock-b.contactTime>.65)){
      const point=p.addScaledVector(d,best.t).addScaledVector(n,-b.half[best.axis]);
      const event={begin:true,targetWorld:target.world,targetPiece:target.id,point:point.toArray(),normal:n.toArray(),relativeVelocity:this.oldVelocity.toArray(),mass:b.mass,closingSpeed:speed,normalImpulse:b.mass*speed};
      if(target.actor)this.onActor(target.id,event);else for(const fn of b.listeners)fn(event);
      this.metrics.contacts++;b.lastKey=target.key;b.contactTime=this.clock
     }
    }
   }else b.position.add(d);
   const floor=this.ground(b.position.x+b.offset.x,b.position.z+b.offset.z)+b.half.y-b.offset.y;
   if(b.position.y<floor){b.position.y=floor;b.velocity.y=Math.max(0,-b.velocity.y*(BOUNCE[b.kind]??.035));b.velocity.x*=.82;b.velocity.z*=.82}
   if(b.velocity.lengthSq()<.012){b.slow+=dt;if(b.slow>.28){b.sleeping=true;b.velocity.set(0,0,0)}}else b.slow=0;
   // Spin the visual proxy only; the collision box stays conservative in the
   // original orientation, avoiding per-step convex hull rebuilds.
   if(!b.sleeping&&quality<3){this.q.setFromAxisAngle(this.spinAxis,dt*b.angular.z);b.quaternion.multiply(this.q).normalize();b.angular.multiplyScalar(.98)}
  }
 }
 dispose(){for(const b of [...this.active.values()])this.release(b);this.free=[];this.colliders.clear()}
}
