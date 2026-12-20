import * as T from 'three';
import {SurfaceField,visible,worldVertices} from './surface.js';
import {role,PROFILES} from './roles.js';
import {SkinCorrection,isRigid} from './skin.js';
import {heldGrip} from './grip-contact.js';
import {auditFlexible,topology,pins,solveFlexible,solveRigid} from './solver.js';
const v=()=>new T.Vector3();
const triCount=m=>(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
export class CapsuleField{
 constructor(shape,name='weapon'){this.a=new T.Vector3(...shape.a);this.b=new T.Vector3(...shape.b);this.r=shape.r;this.name=name}
 contact(p,previous,margin){
  const d=this.b.clone().sub(this.a),len=d.lengthSq(),u=len?Math.min(1,Math.max(0,p.clone().sub(this.a).dot(d)/len)):0;
  const c=this.a.clone().addScaledVector(d,u),normal=p.clone().sub(c),distance=normal.length();
  if(distance>=this.r+margin)return null;
  if(distance<1e-8){normal.copy(previous??p).sub(c);if(normal.lengthSq()<1e-8)normal.set(1,0,0)}normal.normalize();
  return {target:c.addScaledVector(normal,this.r+margin),name:this.name};
 }
}
export class WorldContactField{
 constructor(world){this.world=world;this.name='environment'}
 contact(p,previous,margin){
  const w=this.world;if(!w?.ragdollContacts)return null;
  let best=null;
  const list=w.ragdollContacts(p.toArray(),margin);
  for(const c of list){if(c.depth>0&&(!best||c.depth>best.depth))best=c}
  // Swept contact catches a fast-moving garment crossing a thin structure
  // even if its endpoint is already outside on the opposite side.
  if(previous&&w.ragdollSweep){
   const hit=w.ragdollSweep(previous.toArray(),p.toArray(),margin);
   if(hit&&hit.t<1&&hit.material==='structure'){
    const n=new T.Vector3(...hit.normal),target=new T.Vector3(...hit.center),depth=target.clone().sub(p).dot(n);
    if(depth>0&&(!best||depth>best.depth))return {target:p.clone().addScaledVector(n,depth+.001),name:'environment'};
   }
  }
  if(!best)return null;
  return {target:p.clone().addScaledVector(new T.Vector3(...best.normal).normalize(),best.depth+.001),name:'environment'};
 }
 capsuleDepth(shape){
  if(!this.world?.ragdollContacts||!shape)return 0;
  const a=new T.Vector3(...shape.a),b=new T.Vector3(...shape.b),n=Math.max(1,Math.min(24,Math.ceil(a.distanceTo(b)/Math.max(shape.r,.025))));
  let depth=0;for(let i=0;i<=n;i++)for(const c of this.world.ragdollContacts(a.clone().lerp(b,i/n).toArray(),shape.r))depth=Math.max(depth,c.depth);
  return depth;
 }
}
// Vertices more than 2 mm under the skin.
const buried=(points,body)=>points.reduce((n,p)=>n+(body.contact(p,null,0)?.target.distanceTo(p)>.002?1:0),0);
export const solveEquipmentLocal=job=>job.r==='armor'?solveRigid(job.base,job.contacts,job.profile):solveFlexible(job.base,job.state,job.contacts,job.profile,job.topo,job.pin,job.dt,{water:job.water,audit:job.audit});
export class CollisionRuntime{
 constructor({maxVertices=65536,maxTriangles=192000,maxMilliseconds=12,strictTiming=false,fitted=false}={}){
  // Clothes that are already fitted to the skin they are worn on. They react
  // only to what they touch outside the body, and never sink into it.
  this.fitted=!!fitted;
  // Fitted clothes that could not be freed, such as under a seated rider. They
  // keep their shape until that contact ends instead of being solved every frame.
  this.stuck=new WeakSet();
  this.budget={maxVertices,maxTriangles,maxMilliseconds};this.strictTiming=!!strictTiming;this.entries=new Map();this.fields=new Map();this.enabled=true;this.report={};this.creature=null;
 }
 setEnabled(value){this.enabled=!!value;if(!this.enabled)this.clear()}
 clear(){this.stuck=new WeakSet();for(const e of this.entries.values())e.correction.dispose();this.entries.clear();this.fields.clear();this.creature=null;this.creatureRoot=null;this.creatureIssue=null;this.armorField=null;this.report={}}
 // Capture the real animated mount surface after the creature animation/IK.
 // Reuse per fixed pose across all wrist candidates and render projection.
 cachedField(meshes,name,outward){
  const k=name+':'+meshes.map(m=>m.uuid+'/'+m.geometry.uuid).join(',');
  let cached=this.fields.get(k);
  if(!cached){cached=SurfaceField.fromMeshes(meshes,{name,outward});this.fields.set(k,cached)}
  else cached.refresh();
  return cached;
 }
 captureCreature(root){
  this.creature=null;this.creatureRoot=root;this.creatureIssue=null;if(!this.enabled||!root)return;
  root.updateWorldMatrix(true,true);root.updateMatrixWorld(true);let meshes=[],proxies=[];
  root.traverse(o=>{if(!o.isMesh||!o.geometry?.attributes.position)return;const tag=o.userData?.mazatCollision??o.parent?.userData?.mazatCollision;if(tag?.colliderOnly){o.visible=false;proxies.push(o)}else if(visible(o))meshes.push(o)});
  if(proxies.length)meshes=proxies;
  const count=meshes.reduce((n,m)=>n+triCount(m),0);
  if(count>this.budget.maxTriangles){this.creatureIssue='creature triangle budget exceeded';return}
  this.creature=this.cachedField(meshes,'creature',true);
 }
 captureArmor(model,hand){
  this.armorField=null;if(!this.enabled||!model?.scene)return;
  model.humanoid?.update?.();model.scene.updateMatrixWorld(true);const meshes=[];
  model.scene.traverse(m=>{
   if(!m.isMesh||role(m)!=='armor'||!visible(m))return;
   // Allow intended handle/gauntlet contact when author tags gripping hand.
   if(m.userData?.mazatCollision?.gripHand===hand)return;
   this.entries.get(m)?.correction.reset();meshes.push(m);
  });
  if(meshes.length&&meshes.reduce((a,m)=>a+triCount(m),0)<=this.budget.maxTriangles)this.armorField=this.cachedField(meshes,'rigid armor strike barrier',false);
 }
 weaponDepth(shape){return (this.creature?.capsuleDepth(shape)??0)+(this.armorField?.capsuleDepth(shape)??0)+(this.world?new WorldContactField(this.world).capsuleDepth(shape):0)}
 sweepWeapon(old,shape){return this.creature?.sweepDepth(old,shape)??0}
 step(model,dt,options={}){
  if(this.pending)throw Error('Concurrent equipment deformation');
  const gen=this.steps(model,dt,options);let x=gen.next();while(!x.done){const j=x.value;x=gen.next(j.write?j.correction.write(j.base,j.solved):solveEquipmentLocal(j))}return x.value;
 }
 async stepAsync(model,dt,options={},dispatcher){
  if(this.pending)throw Error('Concurrent equipment deformation');
  if(!dispatcher||!this.strictTiming)return this.step(model,dt,options);
  this.pending=true;const gen=this.steps(model,dt,options);
  try{let x=gen.next();while(!x.done){const j=x.value;x=gen.next(j.write?(dispatcher.gpu?.healthy?await dispatcher.gpu.write(j.correction,j.base,j.solved):j.correction.write(j.base,j.solved)):await dispatcher.solve(j))}return x.value}
  finally{this.pending=false;gen.return()}
 }
 *steps(model,dt,{creatureRoot=null,weaponShape=null,water=false}={}){
  if(!this.enabled||!model?.scene){this.clear();return this.report}
  const start=performance.now(),report={meshes:[],issues:[],vertices:0,residual:0,maxDepth:0,ms:0};
  // Refresh the ancestor chain, then traverse once through SkinnedMesh's
  // updateMatrixWorld override to refresh attached bind matrices.
  model.scene.parent?.updateWorldMatrix(true,false);model.scene.updateMatrixWorld(true);
  const groups={body:[],cloth:[],hair:[],armor:[],weapon:[],mixed:[]};
  model.scene.traverse(m=>{if(!m.isMesh||!m.geometry?.attributes.position||(!visible(m)&&!(m.userData?.mazatCollision??m.parent?.userData?.mazatCollision)?.colliderOnly))return;const r=role(m);if((m.userData?.mazatCollision??m.parent?.userData?.mazatCollision)?.colliderOnly)m.visible=false;if(groups[r])groups[r].push(m)});
  for(const [m,e] of this.entries)if(![...groups.cloth,...groups.hair,...groups.armor].includes(m)||m.geometry!==e.correction.geometry){e.correction.dispose();this.entries.delete(m)}
  for(const m of groups.mixed)report.issues.push(m.name+': split mixed material primitive or set explicit role');
  for(const e of this.entries.values())e.correction.reset();
  const live=new Set(Object.values(groups).flat());if(creatureRoot)creatureRoot.traverse(o=>live.add(o));
  for(const [key,field] of this.fields)for(const mesh of field.meshItems.keys()){
   if(!live.has(mesh)||!key.includes(mesh.geometry.uuid)){this.fields.delete(key);break}
  }
  let usedTriangles=0;
  const field=(meshes,name,outward)=>{
   const count=meshes.reduce((n,m)=>n+triCount(m),0);
   if(!count)return null;
   if(usedTriangles+count>this.budget.maxTriangles){report.issues.push(name+': triangle budget exceeded');return null}
   usedTriangles+=count;return this.cachedField(meshes,name,outward);
  };
  if(creatureRoot&&this.creatureRoot!==creatureRoot)this.captureCreature(creatureRoot);
  if(this.creatureIssue)report.issues.push(this.creatureIssue);
  if(this.creature)usedTriangles+=this.creature.count;
  if(this.fitted){
   const outside=[this.creature,weaponShape?new CapsuleField(weaponShape):null].filter(Boolean),structures=!!this.world?.setStructureState;
   const touching=m=>(outside.length||structures)&&worldVertices(m).some(p=>outside.some(f=>f.contact(p,null,0))||structures&&this.world.ragdollContacts(p.toArray(),0).some(c=>c.material==='structure'));
   for(const r of ['armor','cloth','hair'])groups[r]=groups[r].filter(m=>{if(touching(m))return !this.stuck.has(m);this.stuck.delete(m);return false});
   for(const [m,e] of this.entries)if(!['armor','cloth','hair'].some(r=>groups[r].includes(m))){e.correction.dispose();this.entries.delete(m)}
   if(!groups.armor.length&&!groups.cloth.length&&!groups.hair.length&&!(this.strictTiming&&groups.weapon.length)){report.ms=performance.now()-start;this.report=report;return report}
  }
  const body=field(groups.body,'avatar skin',true),weapon=field(groups.weapon,'held equipment',false);
  if(!body)report.issues.push('visible skin missing or over budget; hidden/trimmed body requires a fitted collision proxy');
  const bodyHeight=body?.root?.bounds.getSize(v()).y??1.7,scale=T.MathUtils.clamp(bodyHeight/1.7,.55,1.4);
  const solids=[this.fitted?null:body,this.creature,weapon,weaponShape?new CapsuleField(weaponShape):null,this.world?new WorldContactField(this.world):null].filter(Boolean);
  // Plates first, clothing second, hair last. For each role, only previous
  // layers act as obstacles; authored layer tags can order same-role shells.
  for(const r of ['armor','cloth','hair']){
   const meshes=groups[r].sort((a,b)=>(a.userData?.mazatCollision?.layer??0)-(b.userData?.mazatCollision?.layer??0));
   const layerFields=[];
   for(const m of meshes){
    const n=m.geometry.attributes.position.count,profile={...PROFILES[r]};profile.margin*=scale;profile.limit*=scale;if(profile.self)profile.self*=scale;
    const config=m.userData?.mazatCollision??{};
    if(Number.isFinite(config.margin))profile.margin=T.MathUtils.clamp(config.margin,.001,.025);
    if(Number.isFinite(config.limit))profile.limit=T.MathUtils.clamp(config.limit,.005,.15);
    if(report.vertices+n>this.budget.maxVertices||(!this.strictTiming&&performance.now()-start>this.budget.maxMilliseconds*4)){report.issues.push(m.name+': solver budget exceeded; base pose retained');continue}
    if(r==='armor'&&!isRigid(m)){report.issues.push(m.name+': multi-bone plate needs segmented rigid weights; not warped');continue}
    let e=this.entries.get(m);
    if(!e){e={correction:new SkinCorrection(m),state:{}};e.topo=topology(m.geometry);e.pin=pins(m);this.entries.set(m,e)}
    const base=e.correction.read(e.base);e.base=base;const contacts=[...solids,...layerFields];
    if(this.fitted)e.state={};
    let result=yield {r,base,state:e.state,contacts,profile,topo:e.topo,pin:e.pin,dt,water,audit:r==='armor'};
    const kept=this.fitted&&body&&buried(result.points,body)>buried(base,body)+n*.01;
    if(kept){result={...result,points:base};this.stuck.add(m)}
    const {auditedWorld,...info}=yield {write:true,correction:e.correction,base,solved:result.points};
    let final=result;
    if(r!=='armor'){
     const output=auditedWorld??(e.output=worldVertices(m,e.output));
     final=auditFlexible(output,base,contacts,profile,e.topo);
     // Build the next swept segment from the geometry we actually rendered.
     e.state.points=output.map(p=>p.clone());
    }
    report.vertices+=n;report.residual+=final.residual;report.maxDepth=Math.max(report.maxDepth,final.maxDepth);
    report.meshes.push({name:m.name,role:r,vertices:n,moved:final.moved,residual:final.residual,maxDepth:final.maxDepth,maxStretch:final.maxStretch,...(kept?{kept}:{}),...info});
    if(info.unsupported||info.singular)report.issues.push(m.name+': skin inverse unsupported or singular');
    if(final.maxStretch>1.25)report.issues.push(m.name+': edge stretch exceeds 25%; revise pins, weights or pose');
    // The actually corrected mesh becomes an obstacle for later outer layers.
    const layer=field([m],r+':'+m.name,false);if(layer)layerFields.push(layer);
   }solids.push(...layerFields);
  }
  // Audit rigid equipment without deforming it; the playback/mounted wrist
  // solver must resolve grip-safe poses. These vertices are not damage targets.
  for(const m of groups.weapon){
   let hits=0;const obstacles=[body,this.creature].filter(Boolean);
   const grip=heldGrip(m,model);
   const n=m.geometry.attributes.position.count,step=Math.max(1,Math.ceil(n/1500));
   for(let i=0;i<n;i+=step){const p=m.getVertexPosition(i,v()).applyMatrix4(m.matrixWorld);
    // Hand contact is intentional; report only near-surface penetrations, not
    // any approach within a broad hand capsule.
    for(const f of obstacles){
     const q=f.nearest(p,.025);
     if(!q||f===body&&grip?.handle[i]&&grip.isHand(q.triangle))continue;
     if(q.normal.dot(p.clone().sub(q.point))<-.006)hits++;
    }}
   if(hits)report.issues.push(m.name+': '+hits+' sampled equipment/skin contacts');
  }
  report.ms=performance.now()-start;if(report.ms>this.budget.maxMilliseconds)report.issues.push('frame collision CPU target exceeded');
  this.report=report;return report;
 }
}
