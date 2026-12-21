import * as T from 'three';
import {DebrisBudget} from './debris-budget.js';
const DENSITY={wood:620,glass:2500,stone:2350,concrete:2200,steel:7850};
const COLOR={stone:0x77716b,concrete:0x92908d,wood:0x8f6942,glass:0x9cbbb9,steel:0x879099};
const box=new T.BoxGeometry(1,1,1);
class VisualPool{
 constructor(max=128){this.max=max;this.free=[];this.created=0;this.reused=0}
 acquire(){
  if(this.free.length){this.reused++;return this.free.pop()}
  this.created++;return new T.Mesh();
 }
 release(m){m.removeFromParent();m.geometry=null;m.material=null;m.position.set(0,0,0);m.quaternion.identity();m.scale.set(1,1,1);m.castShadow=false;m.receiveShadow=false;if(this.free.length<this.max)this.free.push(m)}
}
// root must have identity world transform. Host physics adapter is optional:
// acquire({mesh,volume,position,quaternion,velocity}) => body or null;
// sample(body) => {position,quaternion,velocity}; release(body) returns it to
// the host's rigid body pool. Without adapter all debris are visual-only.
export class AdaptiveDebris{
 constructor({root,client=null,physics=null,maxRecords=2048,maxResidentTriangles=100000,maxPhysics=64,floorY=0,prewarm=32}={}){
  if(!root?.isObject3D||!Number.isInteger(maxRecords)||maxRecords<1||maxRecords>4096||!Number.isInteger(maxPhysics)||maxPhysics<0||!Number.isInteger(maxResidentTriangles)||maxResidentTriangles<12)throw Error('Invalid debris config');
  this.root=root;this.client=client;this.physics=physics;this.maxRecords=maxRecords;this.maxResidentTriangles=maxResidentTriangles;this.maxPhysics=maxPhysics;this.floorY=floorY;
  this.policy=new DebrisBudget();this.pool=new VisualPool();this.records=new Map();this.groups=new Map();this.bins=new Map();this.resident=0;this.active=0;this.mid=0;this.clock=0;this.last=0;this.dirty=true;this.binsDirty=true;this.matrix=new T.Matrix4();this.binPosition=new T.Vector3();this.binWrites=0;this.rankCalls=0;this.targets=[];this.cursor=0;this.lastView=new T.Vector3(Infinity,Infinity,Infinity);this.lastQuality=-1;this.rankSkipped=0;this.rankCandidates=0;
  for(let i=0;i<Math.min(prewarm,128);i++){this.pool.created++;this.pool.free.push(new T.Mesh())}
  for(const [kind,color] of Object.entries(COLOR)){
   const material=new T.MeshStandardMaterial({color,roughness:.9});
   const mesh=new T.InstancedMesh(box,material,512);mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   this.root.add(mesh);this.bins.set(kind,mesh);
  }
 }
 // Use before making a real ray-hit fracture request.
 async cut(mesh,hit,options={}){
  if(!this.client)return null;
  const l=this.policy.limits;
  return this.client.cut(mesh,hit,{...options,count:Math.min(options.count??5,l.shards),lod:true});
 }
 // Ownership of result transfers only on success. Caller commits authoritative
 // source removal and structural health after this method returns true.
 admit(id,result,{kind='stone',impulse=new T.Vector3(),lineage=null}={}){
  if(this.groups.has(id)||!result?.fragments?.length||!Number.isFinite(result.triangles)||result.triangles<1||this.records.size+result.fragments.length>this.maxRecords||this.resident+result.triangles>this.maxResidentTriangles)return false;
  kind=this.bins.has(kind)?kind:'stone';
  const records=[];
  for(const [i,f] of result.fragments.entries()){
   const g=f.mesh.geometry;
   if(!g.boundingBox)g.computeBoundingBox();
   const size=g.boundingBox.getSize(new T.Vector3()).max(new T.Vector3(.001,.001,.001));
   const center=g.boundingBox.getCenter(new T.Vector3());
   records.push({key:id+'/'+i,group:id,f,kind,lineage:lineage?{...lineage}:null,size,center,position:f.mesh.position.clone(),rotation:f.mesh.quaternion.clone(),velocity:impulse.clone().multiplyScalar(1/Math.max(1,f.volume*DENSITY[kind]*result.fragments.length)).clampLength(0,12),angular:new T.Vector3(),moving:true,tier:2,target:2,node:null,body:null,lastSwitch:-Infinity,virtualAge:0,birth:this.clock});
  }
  for(const r of records)this.records.set(r.key,r);
  this.groups.set(id,{result,keys:records.map(r=>r.key)});this.resident+=result.triangles;this.dirty=true;this.binsDirty=true;return true;
 }
 releaseNode(r){
  if(r.body){
   const s=this.physics.sample(r.body);if(s){r.position.copy(s.position);r.rotation.copy(s.quaternion);r.velocity.copy(s.velocity);if(s.angular)r.angular.copy(s.angular);if(typeof s.sleeping==='boolean')r.moving=!s.sleeping}
   this.physics.release(r.body);r.body=null;this.active--;
  }
  if(r.node){this.pool.release(r.node);r.node=null}
  if(r.tier===1)this.mid--;
 }
 remove(id,refresh=true){
  const group=this.groups.get(id);if(!group)return false;
  for(const key of group.keys){const r=this.records.get(key);this.releaseNode(r);this.records.delete(key)}
  this.resident-=group.result.triangles;group.result.dispose();this.groups.delete(id);this.dirty=true;this.binsDirty=true;if(refresh)this.refreshBins();return true;
 }
 change(r,tier,limits,shadow){
  if(r.tier===tier)return;
  if(tier===0&&this.physics&&this.active>=Math.min(limits.physics,this.maxPhysics))tier=1;
  if(tier===1&&this.mid>=limits.mid)tier=2;
  if(tier<r.tier&&this.clock-r.lastSwitch<.35)return;
  this.releaseNode(r);
  if(tier<2){
   const node=this.pool.acquire();
   node.geometry=tier===1?r.f.lodGeometry??r.f.mesh.geometry:r.f.mesh.geometry;node.material=r.f.mesh.material;
   node.position.copy(r.position);node.quaternion.copy(r.rotation);node.castShadow=tier===0&&shadow;
   this.root.add(node);r.node=node;
   if(tier===0&&this.physics){
    r.body=this.physics.acquire({mesh:node,volume:r.f.volume,position:r.position.clone(),quaternion:r.rotation.clone(),velocity:r.velocity.clone(),angular:r.angular.clone(),sleeping:!r.moving,fragment:{piece:r.group,token:(r.lineage?.root??"")+"/"+r.key,material:r.kind,lineage:r.lineage}});
    if(r.body)this.active++;
    else{tier=1;node.geometry=r.f.lodGeometry??r.f.mesh.geometry;node.castShadow=false}
   }
   if(tier===1)this.mid++;
  }
  r.tier=tier;r.lastSwitch=this.clock;
 }
 recalc(view,l,dt){
  this.rankCalls++;const ranked=[],down=[],up=[];const far2=l.distant*l.distant;
  for(const r of this.records.values()){
   if(!r.body&&r.moving){
    const elapsed=Math.min(dt,Math.max(0,this.clock-r.birth));r.virtualAge+=elapsed;r.velocity.y-=9.81*elapsed;r.position.addScaledVector(r.velocity,elapsed);
    if(r.position.y<this.floorY+r.size.y*.5){r.position.y=this.floorY+r.size.y*.5;r.velocity.set(0,0,0);r.moving=false}
    if(r.virtualAge>3){r.velocity.set(0,0,0);r.moving=false}
   }
   if(r.node){r.node.position.copy(r.position);r.node.quaternion.copy(r.rotation)}
   const d=view.distanceToSquared(r.position);if(d>far2){r.target=3;if(r.tier!==3)down.push({key:r.key,t:3,shadow:false});continue}ranked.push({r,d,score:d*(r.tier===0?.49:r.tier===1?.8836:1)});
  }
  ranked.sort((a,b)=>a.score-b.score||a.r.key.localeCompare(b.r.key));
  this.rankCandidates=ranked.length;let high=0,mid=0,far=0;
  for(const {r,d} of ranked){
   let t=3;
   const highLimit=this.physics?Math.min(l.high,l.physics,this.maxPhysics):l.high;
   if(d<=(l.near*(r.tier===0?1.12:1))**2&&high<highLimit){t=0;high++}
   else if(d<=(l.medium*(r.tier===1?1.12:1))**2&&mid<l.mid){t=1;mid++}
   else if(d<=l.distant**2&&far<l.far){t=2;far++}
   r.target=t;
   const job={key:r.key,t,shadow:t===0&&high<=l.shadows};
   if(t>r.tier)down.push(job);else if(t<r.tier)up.push(job);else if(t===0&&r.node)r.node.castShadow=job.shadow;
  }
  down.sort((a,b)=>this.records.get(a.key).tier-this.records.get(b.key).tier);this.targets=down.concat(up);this.cursor=0;
 }
 refreshBins(){
  const count=Object.fromEntries([...this.bins.keys()].map(k=>[k,0])),matrix=this.matrix,p=this.binPosition;let total=0,triangles=0,visible=0;
  for(const r of this.records.values()){
   if(r.tier===0){visible++;triangles+=r.f.triangles}
   else if(r.tier===1){visible++;triangles+=r.f.lodTriangles??r.f.triangles}
   else if(r.tier===2&&total<this.policy.limits.far){
    p.copy(r.center).applyQuaternion(r.rotation).add(r.position);matrix.compose(p,r.rotation,r.size);
    const m=this.bins.get(r.kind),slot=count[r.kind]++,a=m.instanceMatrix.array,off=slot*16;
    let changed=false;for(let i=0;i<16;i++)if(Math.fround(matrix.elements[i])!==a[off+i]){changed=true;break}
    if(changed){m.setMatrixAt(slot,matrix);const ranges=m.instanceMatrix.updateRanges,lo=Math.min(off,ranges[0]?.start??off),hi=Math.max(off+16,ranges[0]?ranges[0].start+ranges[0].count:off+16);m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(lo,hi-lo);this.binWrites++}total++;visible++;triangles+=12;
   }
  }
  for(const [k,m] of this.bins){m.count=count[k];if(m.instanceMatrix.updateRanges.length)m.instanceMatrix.needsUpdate=true}
  this.stats={quality:this.policy.level,logical:this.records.size,physical:this.active,visible,visibleTriangles:triangles,residentTriangles:this.resident,poolCreated:this.pool.created,poolReused:this.pool.reused,far:total,rankCalls:this.rankCalls,rankSkipped:this.rankSkipped,rankCandidates:this.rankCandidates,binWrites:this.binWrites};
 }
 tick(dt,view,{frameMs=dt*1000,backlog=0,forcedQuality=null,transitionBudget=null}={}){
  this.clock+=dt;
  if(!this.records.size&&!this.dirty)return;
  for(const r of this.records.values())if(r.body){const s=this.physics.sample(r.body);if(s){r.position.copy(s.position);r.rotation.copy(s.quaternion);r.velocity.copy(s.velocity);if(s.angular)r.angular.copy(s.angular);if(typeof s.sleeping==='boolean')r.moving=!s.sleeping;r.node?.position.copy(r.position);r.node?.quaternion.copy(r.rotation)}}
  if(forcedQuality!==null)this.policy.level=Math.max(0,Math.min(3,Math.trunc(forcedQuality)));
  else this.policy.observe(frameMs,{backlog,active:this.active});
  const l=this.policy.limits;
  if(this.client){this.client.pool.setConcurrency(l.workers);this.client.uploadPerFrame=l.uploads}
  let refresh=false;
  const changedView=!view.equals(this.lastView)||this.lastQuality!==this.policy.level;
  let unsettled=this.cursor<this.targets.length;if(!unsettled)for(const r of this.records.values())if(r.moving||r.target!==r.tier){unsettled=true;break}
  if(!this.dirty&&!changedView&&!unsettled&&this.clock-this.last>=.15){this.rankSkipped++;this.last=this.clock}
  if(this.dirty&&(this.last===0||this.clock-this.last>=.075)||(changedView||unsettled)&&this.clock-this.last>=.15){
   const elapsed=Math.min(.25,this.clock-this.last);this.last=this.clock;this.dirty=false;this.lastView.copy(view);this.lastQuality=this.policy.level;
   this.recalc(view,l,elapsed);refresh=true;
  }
  let count=0,cheap=0;
  while(this.cursor<this.targets.length&&count<l.changes&&cheap<32){
   const t=this.targets[this.cursor],r=this.records.get(t.key);if(!r){this.cursor++;continue}
   const light=r.tier>=2&&t.t>=2;if(!light&&transitionBudget&&transitionBudget.remaining<=0)break;this.cursor++;this.change(r,t.t,l,t.shadow);if(light)cheap++;else{count++;if(transitionBudget)transitionBudget.remaining--}
  }
  if(refresh||count||cheap||this.binsDirty){this.refreshBins();this.binsDirty=false}
 }
 dispose(){for(const id of [...this.groups.keys()])this.remove(id,false);for(const m of this.bins.values()){m.removeFromParent();m.material.dispose();m.dispose()}this.bins.clear()}
}
