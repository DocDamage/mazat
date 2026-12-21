import {Box3,Vector3,Quaternion} from 'three';
const DENSITY={wood:620,glass:2500,stone:2350,concrete:2200,steel:7850};
const FRICTION={wood:.62,glass:.32,stone:.84,concrete:.84,steel:.48};
const BOUNCE={wood:.12,glass:.025,stone:.035,concrete:.035,steel:.08};
const STEP=1/60;
// Warm Rapier once while the first world is loading. Use a separate world to
// avoid touching gameplay physics, counters, or contact subscriptions. Browser
// tasks yield between passes even when animation frames are throttled.
async function warmSolver(R){
 const world=new R.World({x:0,y:-9.81,z:0}),events=new R.EventQueue(true);
 const yieldLoad=()=>typeof document==='undefined'?undefined:new Promise(resolve=>setTimeout(resolve,0));
 try{
  await yieldLoad();
  world.timestep=STEP;world.maxCcdSubsteps=2;
  const floor=R.ColliderDesc.trimesh(new Float32Array([-5,0,-5,5,0,-5,5,0,5,-5,0,5]),new Uint32Array([0,2,1,0,3,2]));
  world.createCollider(floor.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS));
  world.createCollider(R.ColliderDesc.cuboid(1,.1,1).setTranslation(-1,.1,0).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS));
  const points=new Float32Array([-.1,-.1,-.1,.1,-.1,-.1,.1,-.1,.1,-.1,-.1,.1,0,.1,0]);
  for(let i=0;i<10;i++){
   const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true).setTranslation((i-4.5)*.22,i<5?.32:.12,0).setLinvel(0,-12,0));
   world.createCollider(R.ColliderDesc.convexHull(points).setMass(1),body);
  }
  const observe=(a,b,started)=>{
   if(started)world.contactPair(world.getCollider(a),world.getCollider(b),m=>{
    if(m.numSolverContacts()){m.normal();m.solverContactPoint(0)}
   });
  };
  for(let i=0;i<4;i++){await yieldLoad();world.step(events);events.drainCollisionEvents(observe)}
 }finally{events.free();world.free()}
}
const SOLVER_ITERATIONS=[4,4,3,2],MAX_STEPS=[3,2,2,1];
let loading;
function engine(){return loading??=(async()=>{const {default:R}=await import('@dimforge/rapier3d-compat');await R.init();await warmSolver(R);return R})().catch(e=>{loading=null;throw e})}
const toArray=v=>[v.x,v.y,v.z];
function vertices(geometry,scale=new Vector3(1,1,1)){
 const a=geometry.getAttribute('position');if(!a||a.count<4||a.count>60000)throw Error('Collision vertex budget exceeded');
 const out=new Float32Array(a.count*3);for(let i=0;i<a.count;i++){out[i*3]=a.getX(i)*scale.x;out[i*3+1]=a.getY(i)*scale.y;out[i*3+2]=a.getZ(i)*scale.z}
 if(!out.every(Number.isFinite))throw Error('Nonfinite collision mesh');return out
}
// Triangle soups repeat the same corner once per incident face. Preserve
// exact floating-point coordinates and order. No rounding, welding tolerance
// or geometry simplification is used to accelerate the convex hull input.
function convexPoints(geometry,scratch){
 const points=vertices(geometry),count=points.length/3;
 if(count<8)return points;
 const size=2**Math.ceil(Math.log2(count*2)),mask=size-1;
 if(scratch.slots.length<size)scratch.slots=new Uint32Array(size);
 else scratch.slots.fill(0,0,size);
 const slots=scratch.slots,bits=new Uint32Array(points.buffer);
 let end=0;
 for(let i=0;i<points.length;i+=3){
  const h=Math.imul(bits[i],73856093)^Math.imul(bits[i+1],19349663)^Math.imul(bits[i+2],83492791);
  let at=(h^(h>>>16))&mask;
  for(let probes=0;;probes++){
   const prior=slots[at]-1;
   if(prior<0){
    slots[at]=end+1;
    points[end++]=points[i];points[end++]=points[i+1];points[end++]=points[i+2];break;
   }
   if(points[prior]===points[i]&&points[prior+1]===points[i+1]&&points[prior+2]===points[i+2])break;
   if(probes>32){
    // Fall back to untouched remaining points on pathological hash clusters.
    points.copyWithin(end,i);end+=points.length-i;
    return points.subarray(0,end);
   }
   at=(at+1)&mask;
  }
 }
 return end*2<points.length?points.slice(0,end):points.subarray(0,end);
}
// WASM-backed 60 Hz rigid bodies, continuous collision detection and real contact
// manifolds. Native Godot remains its own engine; shared gameplay event contract.
export class RigidPhysics {
 constructor({cap=48,onActor=()=>{}}={}){
  this.cap=cap;this.activeLimit=cap;this.onActor=onActor;this.active=new Map();this.free=[];this.colliders=new Map();this.handles=new Map();this.serial=0;this.staticRevision=0;this.pendingContacts=new Map();this.accumulator=0;this.closed=false;
  this.metrics={steps:0,contacts:0,droppedSteps:0,peak:0,bodiesCreated:0,bodiesReused:0};this.pos=new Vector3();this.rot=new Quaternion();this.scale=new Vector3();this.hulls=new WeakMap();this.scratch={slots:new Uint32Array(256)};this.kickVelocity=new Vector3();this.contactNormal=new Vector3();this.onCollision=this.onCollision.bind(this);this.ready=this.initialize();
 }
 async initialize(){
  const R=await engine();if(this.closed)return false;
  this.R=R;this.world=new R.World({x:0,y:-9.81,z:0});this.world.timestep=STEP;this.world.maxCcdSubsteps=2;this.events=new R.EventQueue(true);
  for(let i=0;i<this.cap;i++)this.free.push(this.makeBody());return true
 }
 makeBody(){
  const b=this.world.createRigidBody(this.R.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(.45).setLinearDamping(.04));
  b.setEnabled(false);this.metrics.bodiesCreated++;return b
 }
 setCollider(world,id,mesh,{actor=false,geometry=mesh.geometry}={}){
  const key=world+'/'+id;let row=this.colliders.get(key);mesh.updateWorldMatrix(true,false);mesh.matrixWorld.decompose(this.pos,this.rot,this.scale);
  const positionAttribute=geometry.getAttribute('position'),indexAttribute=geometry.index;
  const changed=!row||row.geometry!==geometry||row.positionAttribute!==positionAttribute||row.positionVersion!==positionAttribute.version||row.indexAttribute!==indexAttribute||row.indexVersion!==indexAttribute?.version||!row.scale.equals(this.scale)||row.actor!==actor;
  let shape;
  if(changed){
   if(actor)shape=new this.R.Capsule(.5,.25);
   else if(geometry===mesh.userData.wallCanonicalGeometry&&mesh.userData.wallCollisionSize?.every(v=>Number.isFinite(v)&&v>0)){const [x,y,z]=mesh.userData.wallCollisionSize;shape=new this.R.Cuboid(x*Math.abs(this.scale.x)/2,y*Math.abs(this.scale.y)/2,z*Math.abs(this.scale.z)/2)}
   else{const positions=vertices(geometry,this.scale),idx=geometry.index?new Uint32Array(geometry.index.array):Uint32Array.from({length:positions.length/3},(_,i)=>i);
    if(idx.length%3||idx.length>180000||idx.some(i=>i>=positions.length/3))throw Error('Invalid collision indices');
    shape=new this.R.TriMesh(positions,idx)}
  }
  if(!row){
   if(this.colliders.size>=(this.maxColliders??512))throw Error('Collider budget reached');
   // Only static targets and actors need collision events. Debris still
   // collide with each other and terrain, without generating unused JS events.
   const c=this.world.createCollider(new this.R.ColliderDesc(shape).setFriction(.84).setActiveEvents(this.R.ActiveEvents.COLLISION_EVENTS));
   row={key,world,id,collider:c,actor,box:new Box3(),scale:this.scale.clone(),geometry,position:new Vector3(Infinity,0,0),rotation:new Quaternion(0,0,0,0)};this.colliders.set(key,row);this.handles.set(c.handle,row)
  }else if(changed){row.collider.setShape(shape);row.geometry=geometry;row.scale.copy(this.scale);row.actor=actor}
  const moved=!row.position.equals(this.pos)||!row.rotation.equals(this.rot);
  if(moved){row.collider.setTranslation(this.pos);row.collider.setRotation(this.rot);row.position.copy(this.pos);row.rotation.copy(this.rot)}
  row.positionAttribute=positionAttribute;row.positionVersion=positionAttribute.version;row.indexAttribute=indexAttribute;row.indexVersion=indexAttribute?.version;
  const visibilityChanged=row.enabled!==mesh.visible;if(visibilityChanged){row.collider.setEnabled(mesh.visible);row.enabled=mesh.visible}row.mesh=mesh;
  if(!actor&&(changed||moved||visibilityChanged))this.staticRevision++;if(!changed&&!moved)return row;
  if(changed||!geometry.boundingBox)geometry.computeBoundingBox();row.box.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);return row
 }
 setTerrain(mesh){
  const geometry=mesh.geometry,positions=vertices(geometry),idx=new Uint32Array(geometry.index.array),shape=new this.R.TriMesh(positions,idx);
  if(!this.terrain)this.terrain=this.world.createCollider(this.R.ColliderDesc.trimesh(positions,idx).setFriction(.84));
  else this.terrain.setShape(shape);
  mesh.updateWorldMatrix(true,false);mesh.matrixWorld.decompose(this.pos,this.rot,this.scale);this.terrain.setTranslation(this.pos);this.terrain.setRotation(this.rot)
 }
 removeTerrain(){if(this.terrain){this.world.removeCollider(this.terrain,false);this.terrain=null}}
 removeCollider(world,id){const key=world+'/'+id,row=this.colliders.get(key);if(!row)return false;this.handles.delete(row.collider.handle);this.world.removeCollider(row.collider,false);this.colliders.delete(key);if(!row.actor)this.staticRevision++;return true}
 removeWorld(world){for(const [key,row] of this.colliders)if(row.world===world){this.handles.delete(row.collider.handle);this.world.removeCollider(row.collider,false);this.colliders.delete(key);if(!row.actor)this.staticRevision++}}
 refresh(){for(const row of this.colliders.values())this.setCollider(row.world,row.id,row.mesh,{actor:row.actor,geometry:row.geometry})}
 acquire({mesh,volume,position,quaternion,velocity,angular=new Vector3(),sleeping=false,fragment},world){
  if(!this.world||this.active.size>=this.activeLimit)return null;const geometry=mesh.geometry;
  const attr=geometry.getAttribute('position'),cached=this.hulls.get(geometry);
  const reuseHull=!!attr&&cached?.attr===attr&&cached.version===attr.version;
  let shape=reuseHull?cached.shape:null;
  if(!shape){const desc=this.R.ColliderDesc.convexHull(convexPoints(geometry,this.scratch));if(!desc)return null;shape=desc.shape}
  const reuse=this.free.length>0,body=this.free.pop()??this.makeBody();if(reuse)this.metrics.bodiesReused++;
  body.setEnabled(true);body.setTranslation(position,true);body.setRotation(quaternion,true);body.setLinvel(velocity,true);body.setAngvel(angular,true);
  const mass=Math.min(5000,Math.max(.05,volume*(DENSITY[fragment.material]??2350)));
  const desc=new this.R.ColliderDesc(shape).setMass(mass).setFriction(FRICTION[fragment.material]??.84).setRestitution(BOUNCE[fragment.material]??.035);
  let collider;
  try{collider=this.world.createCollider(desc,body)}
  catch(error){
   // Invalid hulls can be rejected inside WASM after a body reservation.
   // Return the slot to the pool before propagating the rejection.
   body.setEnabled(false);this.free.push(body);throw error;
  }
  if(!reuseHull)this.hulls.set(geometry,{attr,version:attr.version,shape});
  if(sleeping)body.sleep();
  const row={token:++this.serial,world,body,collider,fragment,mass,listeners:new Set(),position:position.clone(),quaternion:quaternion.clone(),velocity:velocity.clone(),angular:angular.clone(),preVelocity:velocity.clone(),sleeping:false};
  this.handles.set(collider.handle,row);this.active.set(row.token,row);this.metrics.peak=Math.max(this.metrics.peak,this.active.size);return row
 }
 adapter(world){return {acquire:args=>this.acquire(args,world),sample:b=>this.sample(b),release:b=>this.release(b)}}
 sample(row){if(this.active.get(row.token)!==row)return null;
  const b=row.body,sleeping=b.isSleeping();
  if(sleeping&&row.sleeping)return row;
  row.position.copy(b.translation());
  const q=b.rotation();row.quaternion.set(q.x,q.y,q.z,q.w);
  row.velocity.copy(b.linvel());row.angular.copy(b.angvel());row.sleeping=sleeping;return row}
 subscribe(row,fn){row.listeners.add(fn);return()=>row.listeners.delete(fn)}
 release(row){if(!this.active.delete(row.token))return;this.handles.delete(row.collider.handle);this.world.removeCollider(row.collider,false);row.body.setEnabled(false);row.body.setLinvel({x:0,y:0,z:0},false);row.body.setAngvel({x:0,y:0,z:0},false);row.listeners.clear();this.free.push(row.body)}
 bodyAdapter(){return {listActive:n=>[...this.active.values()].slice(0,n).map(r=>({token:r.token,point:toArray(r.body.translation())})),sample:t=>{const r=this.active.get(t);return r?toArray(r.body.translation()):null},kick:(t,v)=>{const r=this.active.get(t);if(!r)return false;const vel=r.body.linvel();r.body.setLinvel(this.kickVelocity.set(vel.x+v[0],vel.y+v[1],vel.z+v[2]).clampLength(0,25),true);return true}}}
 teleport(row,position,velocity){if(!this.active.has(row.token))return false;row.body.setTranslation(position,true);row.body.setLinvel(velocity,true);this.sample(row);return true}
 tick(dt,quality=0){
  if(!this.world||!Number.isFinite(dt)||dt<=0)return;if(!this.active.size){this.accumulator=0;this.pendingContacts.clear();return}
  this.metrics.droppedSteps+=Math.max(0,Math.floor((dt-.1)/STEP));this.accumulator+=Math.min(.1,dt);let count=0;const q=Math.max(0,Math.min(3,quality|0));if(this.quality!==q){this.quality=q;this.world.numSolverIterations=SOLVER_ITERATIONS[q];this.world.maxCcdSubsteps=q===3?1:2}
  while(this.accumulator>=STEP&&count<MAX_STEPS[q]){
   this.accumulator-=STEP;for(const r of this.active.values()){if(r.body.isSleeping())r.preVelocity.set(0,0,0);else r.preVelocity.copy(r.body.linvel())}
   this.world.step(this.events);this.metrics.steps++;count++;
   for(const [key,p] of this.pendingContacts){this.pendingContacts.delete(key);if(this.active.get(p.source.token)===p.source&&this.colliders.get(p.target.key)===p.target)this.contact(p.source,p.target,p.velocity)}

   this.events.drainCollisionEvents(this.onCollision);
  }
  if(this.accumulator>=STEP){this.metrics.droppedSteps+=Math.floor(this.accumulator/STEP);this.accumulator%=STEP}
 }
 onCollision(a,b,started){
  if(!started)return;
  const x=this.handles.get(a),y=this.handles.get(b);
  const source=x?.body&&y?.mesh?x:y?.body&&x?.mesh?y:null,target=source===x?y:x;
  if(source&&this.contact(source,target)===false&&this.pendingContacts.size<256){
   this.pendingContacts.set(source.token+'/'+target.key,{source,target,velocity:source.preVelocity.clone()});
  }
 }
 contact(source,target,velocity=source.preVelocity){
  if(source.world===target.world&&source.fragment.piece===target.id||!target.enabled||velocity.lengthSq()<1.2*1.2)return;
  let impulse=0,point=null,normal=null;
  this.world.contactPair(source.collider,target.collider,(m,flipped)=>{
   for(let i=0;i<m.numContacts();i++)impulse+=Math.max(0,m.contactImpulse(i));
   if(m.numSolverContacts()>0){
    point=toArray(m.solverContactPoint(0));normal=this.contactNormal.copy(m.normal()).multiplyScalar(flipped?1:-1);
    if(normal.dot(velocity)>0)normal.negate();
   }
  });
  // CCD may report contact start before the solver manifold is available.
  // Defer damage unless the engine supplies a real contact manifold.
  if(!point||!normal)return false;const speed=-velocity.dot(normal);if(speed<1.2)return;
  const event={begin:true,targetWorld:target.world,targetPiece:target.id,point,normal:normal.toArray(),relativeVelocity:velocity.toArray(),mass:source.mass,closingSpeed:speed,normalImpulse:impulse||source.mass*speed};
  if(target.actor)this.onActor(target.id,event);else for(const fn of source.listeners)fn(event);this.metrics.contacts++
 }
 dispose(){if(this.closed)return;this.closed=true;this.scratch.slots=new Uint32Array(0);this.hulls=new WeakMap();this.active.clear();this.pendingContacts.clear();this.free=[];this.handles.clear();this.colliders.clear();this.events?.free();this.world?.free();this.world=null}
}
