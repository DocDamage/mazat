import * as T from 'three';
import {V,Q,clamp,worldPose,setWorldPosition,setWorldRotation,angularVelocity,capsuleNear} from './math.js';
import {HUMANOID,CREATURE,DEFAULT_MASS,profile} from './rig-spec.js';
import {RigidCapsule} from './body.js';
import {Joint} from './joints.js';
import {pairKey} from './solver.js';
import {fitSkin} from './fit.js';
import {SkinClearance} from './skin-clearance.js';
import {StrainCorrective} from './strain.js';
const findParent=(node,nodes)=>{for(let p=node.parent;p;p=p.parent)if(nodes.has(p))return nodes.get(p);return null};
const localToBody=(offset,q)=>offset.clone().applyQuaternion(q.clone().invert());
function uniformScale(node){
 const s=node.getWorldScale(V()),m=Math.max(s.x,s.y,s.z);return Math.min(s.x,s.y,s.z)>0&&m/Math.min(s.x,s.y,s.z)<1.035;
}
// Only actual existing bones are driven: no replacement skin, weights,
// translations, scale or new humanoid bone hierarchy.
export class RigBinding{
 constructor({actor,root,bones,specs,mass,size,overrides={},kind}){
  this.actor=actor;this.root=root;this.kind=kind;this.mass=mass;this.size=size;this.entries=[];this.active=false;this.bodies=[];this.joints=[];this.ignore=new Set();this.previous=null;this.issues=[];
  root.updateWorldMatrix(true,true);
  const byNode=new Map();
  for(const def of specs){const node=bones[def.name];if(!node)continue;
   if(!uniformScale(node)){this.issues.push(def.name+': nonuniform or mirrored bone scale');continue}
   const spec=profile(def,overrides[def.name]),entry={spec,node,child:bones[spec.child],rest:worldPose(node).q,neutral:node.quaternion.clone()};
   byNode.set(node,entry);this.entries.push(entry);
  }
  if(this.entries.length<5||this.entries[0].spec.name!==(kind==='rider'?'hips':'Body'))throw Error('Incomplete ragdoll rig '+actor);
  if(this.issues.length)throw Error('Unsafe rig '+actor+': '+this.issues.join('; '));
  for(const e of this.entries)e.parent=findParent(e.node,byNode);
  // Parent-first even with arbitrary rig loading order.
  const depth=e=>e.parent?1+depth(e.parent):0;this.entries.sort((a,b)=>depth(a)-depth(b));
  for(const e of this.entries)e.restRel=e.parent?e.parent.rest.clone().invert().multiply(e.rest):Q();
  this.top=this.entries[0];this.original=this.poseSnapshot();this.radiusFactors=new Map();this.supports=new Map();this.coverage=[];this.skinClearance=new SkinClearance(this);this.strain=new StrainCorrective(this);this.observe(0);
 }
 static rider(rig,options={}){
  if(!rig?.bones?.hips)return null;
  const size=Math.max(.5,rig.standHeight*1.8),mass=options.mass??DEFAULT_MASS.rider;
  const result=new RigBinding({actor:options.actor??'rider',kind:'rider',root:rig.root,bones:rig.bones,specs:HUMANOID,mass,size,overrides:options.overrides});
  result.equipment=rig.equipment;result.humanoid=rig.model?.humanoid;result.rawNodes=Object.fromEntries(Object.keys(rig.bones).map(n=>[n,rig.model?.humanoid?.getRawBoneNode?.(n)??rig.bones[n]]));
  if(options.fitSkin!==false)result.refit();return result;
 }
 static creature(asset,options={}){
  const bones={};asset.root.traverse(o=>{if(o.isBone)bones[o.name]=o});
  if(!bones.Body)return null;
  const size=asset.manifest.authoring?.height??Math.max(.7,asset.manifest.config.radius*2.8);
  const result=new RigBinding({actor:options.actor??'creature',kind:'creature',root:asset.root,bones,specs:CREATURE,mass:options.mass??DEFAULT_MASS[asset.manifest.id]??180,size:size*asset.root.getWorldScale(V()).x,overrides:options.overrides});
  result.membrane=asset.manifest.id==='dragon'||asset.manifest.authoring?.wingType==='membrane';
  if(options.fitSkin!==false)result.refit();return result;
 }
 refit(){
  if(this.active)return false;
  this.skinClearance.previous.clear();this.radiusFactors=new Map();this.supports=new Map();const fitted=fitSkin(this,this.rawNodes);this.radiusFactors=fitted.factors;this.supports=fitted.supports;this.coverage=fitted.coverage;this.previous=null;this.observe(0);return true;
 }
 poseSnapshot(){
  return {p:this.root.getWorldPosition(V()),q:this.root.getWorldQuaternion(Q()),bones:new Map(this.entries.map(e=>[e.spec.name,e.node.quaternion.clone()]))};
 }
 setPose(pose){
  setWorldRotation(this.root,pose.q);setWorldPosition(this.root,pose.p);
  for(const e of this.entries){const q=pose.bones.get(e.spec.name);if(q)e.node.quaternion.copy(q).normalize()}
  this.root.updateWorldMatrix(true,true);
 }
 shapes(){
  this.root.updateWorldMatrix(true,true);const total=this.entries.reduce((n,e)=>n+e.spec.mass,0);
  // Adapt to existing humanoid body height and the uniformly fitted mount scale.
  const scale=this.root.getWorldScale(V()).x;
  if(this.baseScale===undefined)this.baseScale=scale;
  const size=this.size*scale/this.baseScale;
  return this.entries.map(e=>{
   const {p,q}=worldPose(e.node),child=e.child?.getWorldPosition(V()),d=child?child.clone().sub(p):V();
   let length=d.length(),axis;
   if(length<.015){
    const parent=e.parent?.node.getWorldPosition(V());axis=parent?p.clone().sub(parent).normalize():V(0,1,0);
    length=size*(e.spec.group==='head'?.12:.07);
    if(axis.lengthSq()<.1)axis=V(0,1,0);
   }else axis=d.divideScalar(length);
   let r=length*e.spec.radius;
   if(this.kind==='rider'){
    if(['torso','pelvis'].includes(e.spec.group))r=Math.max(r,size*.078);
    if(e.spec.group==='head')r=size*.062;
    if(e.spec.name==='neck')r=Math.max(r,size*.028);
   }else if(e.spec.group==='torso')r=Math.max(r,size*.17);
   r=clamp(r*(this.radiusFactors?.get(e.spec.name)??1),size*.018,size*.28);
   const center=p.clone().addScaledVector(axis,length*.5),localAxis=localToBody(axis,q),offset=localToBody(center.clone().sub(p),q);
   const half=Math.max(0,length*.5-r*.72),support=this.supports?.get(e.spec.name);
   const supportPoints=support?.points.map(p=>p.clone().multiplyScalar(scale/(support.scale??this.baseScale)))??[];
   return {supportPoints,pointRadius:Math.max(.006,size*.007),id:this.actor+':'+e.spec.name,actor:this.actor,region:e.spec.group,p:center,q,axis:localAxis,half,radius:r,mass:this.mass*e.spec.mass/total,origin:p,offset,e};
  });
 }
 gearShapes(){
  const out=[];const items=this.equipment?.items;
  if(!items)return out;
  for(const [side,item] of items){
   if(!item.mesh.visible||!item.socket)continue;
   const hand=this.entries.find(e=>e.spec.name===side+'Hand');if(!hand)continue;
   const scale=item.socket.getWorldScale(V()).x,origin=item.socket.getWorldPosition(V()),q=item.socket.getWorldQuaternion(Q()),axis=V(0,1,0);
   const low=item.low*scale,high=item.high*scale,length=Math.max(.035,high-low);
   const radius=clamp(item.radial*scale,.025,item.info.id==='shield'?.45:.13);
   const p=origin.clone().addScaledVector(axis.clone().applyQuaternion(q),(high+low)*.5);
   const e={spec:{name:'gear-'+side,group:'heldGear',swing:1.5,twist:1.5},parent:hand,gear:true};
   out.push({e,id:this.actor+':gear-'+side,actor:this.actor,region:'heldGear',p,q,axis,half:Math.max(0,length*.5-radius*.6),radius,mass:clamp(length*2.5,.35,5),origin:hand.node.getWorldPosition(V()),offset:V()});
  }return out;
 }
 observe(dt){
  if(this.active)return;
  const shapes=[...this.shapes(),...this.gearShapes()],old=this.previous;
  // Animation scrubbing, model loading and teleport must not become a physical
  // launch impulse. Preserve valid carrier momentum separately on activation.
  const previousTop=old?.[0],currentTop=shapes[0],rootJump=previousTop&&(previousTop.p.distanceTo(currentTop.p)>Math.max(.45,this.size*.3)||previousTop.q.angleTo(currentTop.q)>1.2);
  const sample=dt>1e-5&&!rootJump;this.priorShapes=sample?old:null;this.offsets=new Map();
  const rootVelocity=sample&&previousTop?currentTop.p.clone().sub(previousTop.p).divideScalar(dt).clampLength(0,55):V();
  this.bodies=shapes.map((s,i)=>{
   const b=new RigidCapsule({...s,kinematic:true});this.offsets.set(s.e.spec.name,s.offset);
   const prev=old?.find(x=>x.id===s.id);if(prev&&sample){
    const diff=s.p.clone().sub(prev.p).sub(rootVelocity.clone().multiplyScalar(dt)),angle=prev.q.angleTo(s.q);
    if(diff.length()>Math.max(.18,this.size*.25)||angle>.9)b.v.copy(rootVelocity);
    else{b.v.copy(s.p).sub(prev.p).divideScalar(dt).clampLength(0,55);b.w.copy(angularVelocity(prev.q,s.q,dt)).clampLength(0,24)}
   }
   return b;
  });
  this.previous=shapes.map(s=>({id:s.id,p:s.p.clone(),q:s.q.clone(),radius:s.radius,axis:s.axis.clone(),half:s.half}));this.sampleVelocity=this.bodies.map(b=>({id:b.id,v:b.v.clone(),w:b.w.clone()}));
 }
 activate({velocity=null,impulse=[0,0,0],region=null}={}){
  if(this.active)return false;this.skinClearance.previous.clear();this.strain.prepare();const shapes=[...this.shapes(),...this.gearShapes()],sample=this.sampleVelocity??[];
  this.bodies=shapes.map((s,i)=>{
   const b=new RigidCapsule(s),prior=sample.find(x=>x.id===s.id),v=prior?.v??V(),w=prior?.w??V();
   // Explicit carrier velocity replaces sampled root velocity; keep differential
   // animated limb velocity, avoiding double-applying launch momentum.
   b.v.copy(velocity?V(...velocity).add(v.clone().sub(sample[0]?.v??V())):v).clampLength(0,45);
   b.w.copy(w);if(region==null||s.e.spec.group===region)b.v.add(V(...impulse)).clampLength(0,55);
   return b;
  });
  this.offsets=new Map(shapes.map(s=>[s.e.spec.name,s.offset]));
  const map=new Map(shapes.map((s,i)=>[s.e,this.bodies[i]]));this.joints=[];this.ignore=new Set();
  for(const s of shapes)if(s.e.parent){
   const a=map.get(s.e.parent),b=map.get(s.e);const spec=s.e.spec,rest=s.e.gear?a.q.clone().invert().multiply(b.q):s.e.restRel;
   const membrane=this.kind==='creature'&&this.membrane&&spec.name.startsWith('Wing');
   const j=new Joint(a,b,s.origin,membrane?a.q.clone().invert().multiply(b.q):rest,membrane?{...spec,swing:Math.min(spec.swing,spec.name.endsWith('Shoulder')?20:7),twist:Math.min(spec.twist,6)}:spec);
   this.joints.push(j);this.ignore.add(pairKey(a,b));
  }
  // Adjacent and initially overlapping neighboring anatomical capsules must
  // not explode on activation. Nonadjacent limbs retain self-collision.
  for(let i=0;i<shapes.length;i++)for(let j=i+1;j<shapes.length;j++){
   const a=this.bodies[i],b=this.bodies[j],ac=a.capsule(),bc=b.capsule(),sameBranch=shapes[i].e.parent===shapes[j].e.parent||shapes[j].e.parent?.parent===shapes[i].e||shapes[i].e.parent?.parent===shapes[j].e;
   if(sameBranch||capsuleNear(ac.a,ac.b,bc.a,bc.b).distance<ac.r+bc.r-.005)this.ignore.add(pairKey(a,b));
  }
  this.active=true;return true;
 }
 apply(world=null){
  if(!this.active)return;
  const first=this.bodies[0],origin=first.p.clone().sub(this.offsets.get(this.top.spec.name).clone().applyQuaternion(first.q));
  setWorldPosition(this.root,this.root.getWorldPosition(V()).add(origin.clone().sub(this.top.node.getWorldPosition(V()))),false);
  for(let i=0;i<this.entries.length;i++)setWorldRotation(this.entries[i].node,this.bodies[i].q,false);
  this.root.updateWorldMatrix(true,true);
  if(world){this.strain.apply();this.skinClearance.apply(world,{physical:true,poseVertices:this.strain.poseVertices});}
  // No child translation/scale is written. Residual physical joint separation
  // is diagnostic; visual FK always keeps original bone lengths.
 }
 anchor(){return this.top.node.getWorldPosition(V())}
 metrics(){
  const maxJoint=Math.max(0,...this.joints.map(j=>j.error()));
  const maxVisual=!this.active?0:Math.max(0,...this.entries.map((e,i)=>{
   const body=this.bodies[i],origin=body.p.clone().sub(this.offsets.get(e.spec.name).clone().applyQuaternion(body.q));return origin.distanceTo(e.node.getWorldPosition(V()));
  }));
  return {maxJoint,maxVisual,maxSpeed:Math.max(0,...this.bodies.map(b=>b.v.length())),maxAngular:Math.max(0,...this.bodies.map(b=>b.w.length())),support:this.bodies.some(b=>b.support)||(this.active&&this.skinClearance.last.samples>0&&this.skinClearance.last.minClearance<.012),bodies:this.bodies.length,skinClearance:this.skinClearance.last,strain:this.strain.report};
 }
 deactivate({keepCorrectives=false}={}){if(!keepCorrectives)this.strain.dispose();this.active=false;this.joints=[];this.ignore.clear();this.previous=null;this.observe(0)}
 reset(){this.setPose(this.original);this.deactivate()}
}
