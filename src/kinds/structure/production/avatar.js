import {AnimationMixer,Box3,Vector3,Quaternion} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RigBinding} from '../../../creatures/ragdoll/binding.js';
import {RagdollSolver} from '../../../creatures/ragdoll/solver.js';
import {PhysicsDirector} from '../../../creatures/ragdoll/director.js';
// Owns only the imported avatar; the source MAZAT editor avatar is never mutated.
export class AvatarReaction{
 constructor({id,rig,clips=[],world,assetId=null,dispose=()=>{}}){
  this.id=id;this.root=rig.root;this.world=world;this.release=dispose;this.assetId=assetId;this.model=rig.model;this.footOffset=rig.footOffset??0;this.skinClock=0;
  this.binding=RigBinding.rider(rig,{actor:id,fitSkin:false});if(!this.binding)throw Error('Humanoid rig missing');
  // Detailed avatar mesh skinning remains on the renderer; sample CPU
  // corrective projection sparingly for low-vertex rigs. Physical joints
  // and exact static-mesh contacts are never disabled.
  const apply=this.binding.apply.bind(this.binding),detailed=(rig.skinVertices??0)>8000;
  if(detailed)this.binding.strain.maxVertices=0;
  this.binding.apply=world=>{if(world&&!detailed&&this.skinClock>=.1){this.skinClock=0;apply(world)}else apply(null)};
  this.director=new PhysicsDirector({solver:new RagdollSolver({iterations:8,substeps:2,maxBodies:32})});this.director.bind(id,this.binding);this.mixer=new AnimationMixer(this.root);this.actions=new Map();
  for(const clip of clips){const key=clip.name.toLowerCase();if(/idle|stand/.test(key)&&!this.actions.has('idle'))this.actions.set('idle',this.mixer.clipAction(clip));if(/walk|locomotion/.test(key)&&!this.actions.has('walk'))this.actions.set('walk',this.mixer.clipAction(clip))}
  this.rest=new Map(Object.entries(rig.bones).map(([k,b])=>[k,b.quaternion.clone()]));this.bones=rig.bones;this.phase=0;this.q=new Quaternion();this.axis=new Vector3(1,0,0);
 }
 react(event){const n=event.normal;this.director.impact(this.id,{type:'object',speed:event.strength*10,normal:n,force:event.animation==='ragdoll',impulse:n.map(x=>-x*event.strength*1.5)})}
 get blocked(){return this.director.blocking(this.id)}
 tick(dt,position,moving){
  const wasBlocked=this.blocked;this.skinClock+=dt;
  if(!wasBlocked){
   this.root.position.set(position.x,position.y-.75-this.footOffset,position.z);
   const next=this.actions.get(moving?'walk':'idle');
   if(next!==this.action){this.action?.stop();next?.reset().play();this.action=next}
   if(next)this.mixer.update(dt);else{
    // Real existing skeletal joints, with conservative bind-relative gait if
    // the exported avatar has no embedded locomotion animation.
    this.phase+=dt*7;for(const [name,b] of Object.entries(this.bones)){b.quaternion.copy(this.rest.get(name));if(moving&&/UpperLeg|UpperArm/.test(name)){const sign=name.startsWith('left')?1:-1;this.q.setFromAxisAngle(this.axis,Math.sin(this.phase)*sign*(name.includes('Leg')?.32:-.19));b.quaternion.multiply(this.q)}}
   }
   this.director.observe(this.id,dt,this.world);
  }
  if(dt>0)this.director.step(Math.min(dt,1/30),this.world);
  if(!this.binding.active)this.director.applyVisual(this.id);this.model?.update?.(Math.min(dt,1/30));
  if(wasBlocked||this.blocked)position.set(this.root.position.x,this.root.position.y+.75+this.footOffset,this.root.position.z)
 }
 save(){if(!this.assetId||this.blocked)throw Error('Wait for rigged actor recovery and store the original asset before saving');return {asset:this.assetId,injuries:this.director.serialize()}}
 dispose(){if(this.closed)return;this.closed=true;this.director.clearAll();this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);this.root.removeFromParent();this.release()}
}
export function validateAvatarContainer(bytes){
 if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<20||bytes.byteLength>64_000_000)throw Error('Invalid avatar byte length');
 const v=new DataView(bytes),jsonLength=v.getUint32(12,true);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength||v.getUint32(16,true)!==0x4e4f534a||jsonLength>12_000_000||jsonLength>bytes.byteLength-20)throw Error('Require a self-contained GLB/VRM 2 container');
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,jsonLength)));
 if((json.buffers??[]).some(b=>b.uri)||(json.images??[]).some(i=>i.uri))throw Error('External avatar resources are not allowed');
 if((json.images??[]).length>64)throw Error('Avatar texture count exceeded');
 let triangles=0,vertices=0;for(const mesh of json.meshes??[])for(const p of mesh.primitives??[]){const count=json.accessors?.[p.attributes?.POSITION]?.count??0,indices=p.indices===undefined?count:json.accessors?.[p.indices]?.count??0;if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(indices)||indices<0)throw Error('Invalid avatar mesh counts');vertices+=count;triangles+=indices/3}
 if(vertices>200000||triangles>120000)throw Error('Avatar mesh budget exceeded');
 if((json.nodes??[]).length>2048||(json.skins??[]).length>32||(json.animations??[]).length>256)throw Error('Avatar rig resource budget');
 return json
}
export async function loadHumanoidAvatar(bytes){
 const json=validateAvatarContainer(bytes),loader=new GLTFLoader();let utils;
 if(json.extensions?.VRMC_vrm||json.extensions?.VRM){const plugin=await import('@pixiv/three-vrm');utils=plugin.VRMUtils;loader.register(parser=>new plugin.VRMLoaderPlugin(parser))}
 const gltf=await loader.parseAsync(bytes,''),root=gltf.scene,bones={},geometries=new Set(),materials=new Set(),textures=new Set();let triangles=0,skinned=0,skinVertices=0;
 const model=gltf.userData.vrm;if(model)utils.rotateVRM0(model);
 let released=false;const release=()=>{if(released)return;released=true;for(const g of geometries)g.dispose();for(const t of textures)t.dispose();for(const m of materials)m.dispose()};
 try{
  root.traverse(o=>{if(o.isBone)bones[o.name]=o;if(o.isMesh){geometries.add(o.geometry);triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;for(const m of [o.material].flat()){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v)}if(o.isSkinnedMesh){skinned++;skinVertices+=o.geometry.attributes.position.count}}});
  const ext=gltf.parser.json.extensions,modern=ext?.VRMC_vrm?.humanoid?.humanBones,legacy=ext?.VRM?.humanoid?.humanBones;
  for(const [name,info] of Object.entries(modern??{}))bones[name]=await gltf.parser.getDependency('node',info.node);
  for(const info of legacy??[])bones[info.bone]=await gltf.parser.getDependency('node',info.node);
  if(model){for(const name of Object.keys(model.humanoid.humanBones)){const b=model.humanoid.getNormalizedBoneNode(name);if(b)bones[name]=b}model.update(0)}
  const box=new Box3().setFromObject(root),height=box.max.y-box.min.y;
  if(!skinned||triangles>120000||!Number.isFinite(height)||height<.6||height>3||!bones.hips)throw Error('Require a skinned humanoid, meters scale and at most 120k triangles');
  return {rig:{root,bones,standHeight:height/1.8,skinVertices,footOffset:box.min.y-root.position.y,model},clips:gltf.animations,dispose:release}
 }catch(e){release();throw e}
}
