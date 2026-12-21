import {UtilityNetwork} from './utility-network.js';
import {UtilityVisuals} from './utility-visuals.js';
import {FracturePool} from '../advanced/fracture-pool.js';
import {stepRegions,bindRegions,unsupported} from './architecture/region-runtime.js';
import {PassengerTransport} from './architecture/passenger-transport.js';
import {ArchitectureMechanisms} from './architecture/mechanisms.js';
import * as T from 'three';
import {ProductionRuntime} from './world.js';
import {buildInterior} from './interior.js';
import {buildInteriorKit} from './interior-kit.js';
import {LiveFractureClient} from '../advanced/live-fracture-client.js';
import {AdaptiveDebris} from '../advanced/adaptive-debris.js';
import {createStressDebrisAdapter} from '../advanced/stress-debris-adapter.js';
import {DeformationDisplay} from '../advanced/deformation-display.js';
import {DestructionFX} from '../advanced/destruction-fx.js';
import {FireVisuals} from '../advanced/fire-visuals.js';
import {ShockwaveDirector} from '../advanced/shockwave-director.js';
import {ShockwaveVisuals} from '../advanced/shockwave-visuals.js';
import {NavigationGrid} from './navigation.js';
import {RigidPhysics} from './rigid-physics.js';
import {saveDebris,restoreDebris} from './debris-save.js';
import {GameplayBindings} from './gameplay.js';
import {SecondaryDirector,withSecondaryContacts} from '../advanced/secondary-director.js';
import {FrameGovernor} from './render-budget.js';
import {performanceProfile,StageTimings,AdmissionBudget,browserYield} from './performance-profile.js';
// Isolated authoring sandbox; no mutation of avatar or source GLB.
export class ProductionSession {
 constructor(root,{client=null,deformationOptions={},runtimeOptions={},audio=null,profile='auto',yieldWork=typeof document!=='undefined'?browserYield:null}={}){
  this.profile=performanceProfile(profile);this.timings=new StageTimings();this.yieldWork=yieldWork;this.root=root;this.group=new T.Group();root.add(this.group);this.rooms=new Map();this.coldRooms=new Map();this.regionCap=4;this.pendingRooms=new Set();this.primaryRoom=null;this.closed=false;this.serial=0;this.governor=new FrameGovernor({minQuality:this.profile.minQuality});this.nav=new NavigationGrid(32,32);this.navScratch=new Uint8Array(32*32);
  this.client=client??new LiveFractureClient({workers:this.profile.workers,maxLiveTriangles:36000,uploadPerFrame:2,uploadBudgetMs:this.profile.uploadBudget});this.ownsClient=!client;this.client.pool.prewarm?.();
  this.secondary=new SecondaryDirector({maxGlobalPhysics:this.profile.physics,warmup:0});this.physics=new RigidPhysics({cap:this.profile.physics,onActor:(id,e)=>this.gameplay.actorContact(id,e)});this.gameplay=new GameplayBindings(this);this.deformationOptions=deformationOptions;this.runtimeOptions=runtimeOptions;
  this.effects=new DestructionFX({root:this.group,audio});this.fire=new FireVisuals(this.group);this.wave=new ShockwaveDirector({effects:this.effects,visuals:new ShockwaveVisuals(this.group),bodyAdapter:this.physics.bodyAdapter()});this.elapsed=0;this.error=null;this.roomCursor=0;this.motionCursor=0;this.lastMotionUpdates=0;
  this.network=new UtilityNetwork(this);this.utilityView=new UtilityVisuals(this);
 }
 prepareRegions(regions){
  this.network.configure(regions);
  if(!regions||regions.length<=4)return;
  if(regions.length>24)throw Error('Regional scene too large');
  this.regionCap=regions.length;
  // Only authored regional kits may reserve more static colliders. This
  // does not expand the dynamic body pool, workers or per-frame uploads.
  this.physics.maxColliders=Math.min(2352,96*regions.length+48);
  // Cap the entire building at two stress workers and one deformation worker.
  this.sharedStress=new FracturePool({size:Math.min(2,this.profile.workers),queueLimit:24,enableGpu:false,
   workerFactory:this.runtimeOptions.workerFactory??(()=>new Worker(new URL('../advanced/stress-worker.js',import.meta.url),{type:'module'}))});
  this.sharedDeform=new FracturePool({size:1,queueLimit:24,enableGpu:false,
   workerFactory:this.deformationOptions.workerFactory??(()=>new Worker(new URL('../advanced/deformation-worker.js',import.meta.url),{type:'module'}))});
 }
 async addAuthored(loader){
  this.prepareRegions(loader.regions);
  for(const {key} of loader.regions??[{key:'room_a'}])await this.addRoom(key,[0,0,0],await loader(key));
  bindRegions(this,loader.regions);
 }
 async addRoom(key,offset=[0,0,0],source=null){
  if(this.closed||typeof key!=='string'||!/^[\w-]{1,64}$/.test(key)||this.rooms.has(key)||this.pendingRooms.has(key)||this.rooms.size+this.pendingRooms.size+this.coldRooms.size-(this.coldRooms.has(key)?1:0)>=this.regionCap||!Array.isArray(offset)||offset.length!==3||!offset.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))throw Error('Invalid preview room');
  this.pendingRooms.add(key);const cleanup=[];try{return await this.buildRoom(key,offset,source,cleanup)}catch(error){if(this.rooms.has(key))this.removeRoom(key);else {for(const dispose of cleanup.reverse())try{dispose()}catch{}if(this.physics.world)this.physics.removeWorld(key);if(this.primaryRoom===key){this.primaryRoom=null;this.physics.removeTerrain()}}throw error}finally{this.pendingRooms.delete(key)}
 }
 async buildRoom(key,offset,source,cleanup){
  this.interiorKit??=buildInteriorKit();const [kit]=await Promise.all([source??this.interiorKit,this.physics.ready]);if(this.closed){kit.room?.dispose();throw Error('Preview closed')}
  const {manifest,profile}=kit,room=kit.room??buildInterior();cleanup.push(()=>{room.group.children.filter(o=>o.isLight).forEach(o=>o.removeFromParent());room.group.removeFromParent();room.dispose()});room.group.position.fromArray(offset);room.group.visible=false;this.group.add(room.group);room.group.updateMatrixWorld(true);
  const meshes=new Map(room.group.children.filter(m=>!m.userData.renderOnly).map(m=>[m.name,m])); const center=id=>meshes.get(id).getWorldPosition(new T.Vector3()).toArray();
  const physical=withSecondaryContacts(this.physics.adapter(key),this.secondary,{worldKey:key,subscribe:(b,fn)=>this.physics.subscribe(b,fn)});
  const debris=new AdaptiveDebris({root:this.group,client:this.client,maxRecords:256,maxResidentTriangles:18000,maxPhysics:32,physics:physical,floorY:-.24});cleanup.push(()=>debris.dispose());
  const display=new DeformationDisplay({...this.deformationOptions,sharedDeform:this.sharedDeform,applyCollision:(id,geometry)=>{const row=this.physics.colliders.get(key+'/'+id),mesh=meshes.get(id);if(!row||!mesh)return false;this.physics.setCollider(key,id,mesh,{geometry});this.navDirty=true;return true}});cleanup.push(()=>display.dispose());display.pool.prewarm?.();
  const admission=new AdmissionBudget({batch:this.regionCap>4?16:this.profile.stages,yieldWork:this.yieldWork});
  for(const [id,mesh] of meshes){if(this.closed)throw Error('Preview closed');mesh.userData.world=key;display.register(id,mesh);this.physics.setCollider(key,id,mesh);if(this.yieldWork)await admission.checkpoint()}
  if(this.closed)throw Error('Preview closed');
  const lamp=new T.PointLight(0xffddaa,8,5,2);lamp.position.set(0,2.7,0);if(!source)room.group.add(lamp);
  const restoreVisual=(changes)=>{for(const c of changes){const mesh=meshes.get(c.id);if(!mesh)return false;if(c.from==='fractured'&&c.state!=='fractured'){const box=new T.Box3().setFromObject(mesh);if([...this.gameplay.actors.values()].some(a=>box.intersectsBox(new T.Box3().setFromObject(a.mesh))))return false}}
   for(const c of changes){const mesh=meshes.get(c.id);mesh.visible=c.state!=='fractured';if(c.from==='fractured'&&mesh.visible)display.clear(c.id,true);this.physics.setCollider(key,c.id,mesh,{geometry:display.fractureSource(c.id).geometry})}
   this.navDirty=true;return true};
  const adapter=createStressDebrisAdapter({debris,resolveSource:id=>display.fractureSource(id),applyStates:restoreVisual,budget:1500});
  const services=source?[]:[{id:'supply',source:true,service:'power',piece:'floor',links:['lamp']},{id:'lamp',service:'power',piece:'ceiling',links:[]},{id:'water_supply',source:true,service:'water',piece:'floor',links:['tap']},{id:'tap',service:'water',piece:'back_sill',links:[]}];
  const rt=new ProductionRuntime(manifest,profile,{...this.runtimeOptions,sharedStress:this.sharedStress,...adapter,commitStates:(changes,context)=>context.restore?restoreVisual(changes):adapter.commitStates(changes,context),structureKey:key,resolveEffectPoint:center,effects:this.effects,fireVisuals:this.fire,services,onServices:changes=>{for(const c of changes)if(c.id==='lamp')lamp.visible=c.online}});
  cleanup.push(()=>rt.dispose());rt.worker.prewarm?.();const unregister=this.wave.register(rt,{resolvePoint:center});cleanup.push(unregister);const unregisterSecondary=this.secondary.register(rt,()=>this.governor.level);cleanup.push(unregisterSecondary);
  const terrain=new T.Mesh(rt.terrain.geometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:1}));cleanup.push(()=>{terrain.removeFromParent();terrain.geometry.dispose();terrain.material.dispose()});terrain.position.set(-16,-.25,-16);if(this.primaryRoom===null){this.primaryRoom=key;this.group.add(terrain);this.physics.setTerrain(terrain)}
  const mechanisms=new ArchitectureMechanisms(manifest.mechanisms,meshes);
  const entry={mechanisms,rt,room,meshes,display,debris,terrain,lamp,unregister,unregisterSecondary,offset:[...offset],authored:!!source,task:null,tickDebt:0};entry.transport=new PassengerTransport(this,key,entry);this.rooms.set(key,entry);room.group.visible=true;if(!source)this.gameplay.addRoom(key,entry);this.network.attach(key,entry,manifest);this.navDirty=true;return entry
 }
 async impact(key,id,point,normal,amount=70){
  const e=this.rooms.get(key);if(this.streaming||this.pendingRooms.size||!e||e.rt.inFlight||e.rt.health.get(id)<=0)return false;
  return e.rt.submit({eventId:'preview-'+(++this.serial),point,normal,impulse:normal.map(x=>-x*90),operations:[{id,amount}]})
 }
 async repair(key,id){const e=this.rooms.get(key);if(this.streaming||this.pendingRooms.size||!e||e.rt.inFlight)return false;return e.rt.submit({eventId:'preview-'+(++this.serial),operations:[{id,amount:e.rt.maximum.get(id)}]},{repair:true})}
 heat(key,id){if(this.streaming)return false;return this.rooms.get(key)?.rt.exposeHeat(id,1)}
 weather(rain,wind=[0,0]){if(this.streaming)return false;for(const e of this.rooms.values())e.rt.environment.weather({rain,wind})}
 waveAt(point){if(this.streaming)return false;return this.wave.submit({id:'preview-wave-'+(++this.serial),origin:point,radius:8,strength:.6,heat:.1},this.governor.level)}
 sculpt(key,x,z){if(this.streaming)return false;const e=this.rooms.get(key);if(!e||!e.terrain.parent)return false;const t=e.rt.terrain,n=t.sculpt(x,z,2,-.35,2);if(n){t.updateGeometry(e.terrain.geometry);this.physics.setTerrain(e.terrain)}return !!n}
 ground(x,z){for(const e of this.rooms.values()){if(!e.terrain.parent)continue;const t=e.rt.terrain,tx=x-e.terrain.position.x,tz=z-e.terrain.position.z;if(tx>=0&&tz>=0&&tx<=(t.size-1)*t.spacing&&tz<=(t.size-1)*t.spacing)return e.terrain.position.y+t.heightAt(tx,tz)}return -.24}
 hit(raycaster){const visible=[];for(const e of this.rooms.values())if(e.room.group.visible)for(const mesh of e.meshes.values())if(mesh.visible)visible.push(mesh);return raycaster.intersectObjects(visible,false)[0]??null}
 updateNavigation(){
  const next=this.navScratch;next.fill(0);const box=new T.Box3();
  for(const [key,e] of this.rooms)for(const [id,m] of e.meshes){if(!m.visible||id==='door'&&e.door?.angle>1.4||!m.userData.size||m.userData.size[1]<.6||id==='window')continue;
   const row=this.physics.colliders.get(key+'/'+id);if(row)box.copy(row.box);else box.setFromObject(m);
   if(box.min.y>1.8)continue;for(let z=Math.max(0,Math.floor(box.min.z+16));z<=Math.min(31,Math.floor(box.max.z+16));z++)for(let x=Math.max(0,Math.floor(box.min.x+16));x<=Math.min(31,Math.floor(box.max.x+16));x++)next[z*32+x]=1
  }this.nav.replace(next);this.navDirty=false
 }
 tick(dt,view){
  if(this.closed||this.streaming||this.pendingRooms.size||!Number.isFinite(dt)||dt<=0)return;
  const q=this.governor.sample(dt*1000),step=Math.min(.075,dt),clock=this.timings.clock;let stamp=clock();
  this.network.tick(step,q);this.utilityView.tick(step,q,view);this.timings.record('utilities',stamp);stamp=clock();
  this.trimDebris();this.distributePhysicsBudget(q);this.advanceMechanisms(step,q);stepRegions(this,step);
  if(this.navDirty)this.updateNavigation();this.gameplay.tick(step);this.secondary.tick(step);this.timings.record('gameplay',stamp);
  stamp=clock();this.physics.tick(step,q);this.timings.record('physics',stamp);
  stamp=clock();this.wave.tick(step,q);this.effects.tick(step,view,{frameMs:dt*1000,quality:q});this.fire.tick(step,view,{quality:q});this.timings.record('effects',stamp);
  stamp=clock();this.authority?.advance(step);this.timings.record('authority',stamp);stamp=clock();
  const entries=[...this.rooms.values()],transitionBudget={remaining:[4,3,2,1][q]},tasks={remaining:q===0?2:1},start=entries.length?this.roomCursor++%entries.length:0;
  for(let i=0;i<entries.length;i++){const e=entries[(i+start)%entries.length];
   if(e.debris.records.size||e.debris.dirty)e.debris.tick(step,view,{frameMs:dt*1000,forcedQuality:q,transitionBudget});
   e.room.updateLod?.(view,q,e.rt,e.display,step);
   e.tickDebt=Math.min(.25,e.tickDebt+step);if(entries.length>4&&!e.rt.sequence&&!e.rt.thermal.active.size&&!e.rt.loads.size&&e.tickDebt<.24)continue;if(tasks.remaining>0&&!e.task&&!e.rt.inFlight&&e.tickDebt>=1/30){tasks.remaining--;const elapsed=e.tickDebt;e.tickDebt=0;e.task=(async()=>{await e.rt.tick(elapsed,q);if(!this.closed)await e.display.tick(e.rt,elapsed,view,q)})().catch(error=>{if(!this.closed)this.error=error.message}).finally(()=>e.task=null)}
  }
  this.timings.record('destruction',stamp);
 }
 advanceMechanisms(dt,quality){
  const entries=[...this.rooms.values()].filter(e=>e.mechanisms.order.length);
  this.lastMotionUpdates=0;
  if(!entries.length)return 0;
  const start=this.motionCursor++%entries.length,cap=[16,12,12,10][quality];
  for(let i=0;i<entries.length;i++){
   const e=entries[(i+start)%entries.length];
   if(e.rt.inFlight||e.task)continue;
   e.transport.prepare();
   this.lastMotionUpdates+=e.mechanisms.tick(dt,e.rt.health,(id,pose)=>this.applyMechanism(e,id,pose),cap-this.lastMotionUpdates,e.transport);
  }
  return this.lastMotionUpdates;
 }
 // Leave room for simultaneous worker cuts during a chain reaction. Keep
 // only the best eight candidates in reusable storage, preferring settled
 // fragments. Retiring a debris group never heals its source module.
 trimDebris(){
  const c=this.client,pressure=c.liveTriangles+c.reservedTriangles;
  const limit=Math.min(36000,c.maxLiveTriangles??36000);
  const global=pressure>limit*.53,cap=pressure>limit*.73?8:3;
  let best=this.retirementQueue,used=0;
  for(const {debris:d} of this.rooms.values()){
   const local=d.resident>13200||d.records.size>200;
   if(!global&&!local)continue;
   best??=this.retirementQueue=Array.from({length:8},()=>({d:null,id:null,rank:0}));
   for(const [id,g] of d.groups){
    const first=d.records.get(g.keys[0]);if(!first)continue;
    const age=d.clock-first.birth;
    if(age<.10)continue;
    let settled=true;
    for(const key of g.keys)if(d.records.get(key)?.moving){settled=false;break}
    const rank=age+(local?16:0)+(settled?8:0)+g.result.triangles/400;
    if(used===cap&&rank<=best[used-1].rank)continue;
    let i=used<cap?used++:cap-1;
    const slot=best[i];
    while(i>0&&rank>best[i-1].rank){best[i]=best[i-1];i--}
    slot.d=d;slot.id=id;slot.rank=rank;best[i]=slot;
   }
  }
  for(let i=0;i<used;i++){
   const slot=best[i],d=slot.d;
   if((d.resident>13200||d.records.size>200||c.liveTriangles+c.reservedTriangles>limit*.51)
      &&d.remove(slot.id,false))this.retired=(this.retired??0)+1;
   slot.d=slot.id=null;
  }
 }
 distributePhysicsBudget(q){
  const cap=Math.max(1,Math.floor(this.profile.physics*[1,.75,.5,.25][q]));
  this.physics.activeLimit=cap;
  const active=[...this.rooms.values()].filter(e=>e.debris.records.size>0),count=Math.max(1,active.length);
  for(const [i,e] of active.entries()){
   const share=Math.min(32,Math.floor(cap/count)+(i<cap%count?1:0));
   if(e.debris.maxPhysics!==share){e.debris.maxPhysics=share;e.debris.dirty=true}
  }
  return cap;
 }
 stats(){let fragments=0,triangles=0,health=0;for(const e of this.rooms.values()){fragments+=e.debris.records.size;triangles+=e.debris.resident;for(const v of e.rt.health.values())health+=v}return {utilities:this.network.stats(),utilityDraws:this.utilityView.stats.draws,retiredDebrisGroups:this.retired??0,motionUpdates:this.lastMotionUpdates,rooms:this.rooms.size,inactive:this.coldRooms.size,riggedActors:[...this.gameplay.actors.values()].filter(a=>a.avatar).length,fragments,triangles,health:Math.round(health),waves:this.wave.stats.active,physical:this.physics.active.size,secondary:this.secondary.stats.committed,contacts:this.physics.metrics.contacts,droppedSteps:this.physics.metrics.droppedSteps,colliders:this.physics.colliders.size,frame:this.governor.timing,profile:this.profile.id,stages:this.timings.snapshot(),error:this.error}}
 settled(){return !(this.bridges?.some(unsupported)||this.streaming||this.physics.pendingContacts.size||this.pendingRooms.size||this.secondary.inFlight.size||this.secondary.buckets.size||[...this.secondary.watched.values()].some(r=>r.samples.size)||this.wave.waves.length||this.wave.inFlight.size||[...this.rooms.values()].some(e=>e.task||e.rt.inFlight))}
 applyMechanism(e,id,pose){const mesh=e.meshes.get(id);if(!mesh?.visible)return;mesh.position.copy(pose.position);mesh.quaternion.copy(pose.quaternion);mesh.updateMatrixWorld(true);const key=mesh.userData.world;this.physics.setCollider(key,id,mesh,{geometry:e.display.fractureSource(id).geometry});this.wave.refreshPiece(key,id);const b=this.physics.colliders.get(key+'/'+id)?.box;if(b){const foot=[Math.floor(b.min.x),Math.floor(b.max.x),Math.floor(b.min.z),Math.floor(b.max.z),b.min.y<1.8].join(',');if(mesh.userData.mechanismFoot!==foot){mesh.userData.mechanismFoot=foot;this.navDirty=true}}}
 roomState(id,e){return [id,e.offset,e.rt.save(),this.gameplay.save(e),e.authored,saveDebris(e.debris),e.mechanisms.save(),this.network.saveRoom(id)]}
 save(){if(!this.settled())throw Error('Wait for preview to settle');
  const actors=[...this.gameplay.actors].map(([id,a])=>a.ride?[id,a.mesh.position.toArray(),a.avatar?.save()??null,{...a.ride}]:a.avatar?[id,a.mesh.position.toArray(),a.avatar.save()]:[id,a.mesh.position.toArray()]);
  return {version:2,network:this.network.save(),serial:this.serial,actors,rooms:[...this.rooms].map(([id,e])=>this.roomState(id,e)),inactive:[...this.coldRooms.values()]}
 }
 async restoreRoom(row,sourceLoader=null){
  if(!Array.isArray(row)||row.length<5)throw Error('Invalid room archive');
  const [key,offset,state,gameplay,authored,fragments,motion]=row;
  if(authored&&!sourceLoader)throw Error('Open matching authored structure before restore');
  const e=await this.addRoom(key,offset,authored?await sourceLoader(key):null);
  try{e.rt.restore(state);restoreDebris(e,fragments);this.gameplay.restore(e,gameplay);this.network.restoreRoom(key,row[7]);e.mechanisms.restore(motion,(id,pose)=>this.applyMechanism(e,id,pose),e.rt.health);this.physics.refresh();this.wave.refresh(key);e.lamp.visible=e.rt.utilities.online.has('lamp');const old=e.terrain.geometry;e.terrain.geometry=e.rt.terrain.geometry();old.dispose();if(e.terrain.parent)this.physics.setTerrain(e.terrain);return e}catch(error){this.removeRoom(key);throw error}
 }
 removeRoom(key){const e=this.rooms.get(key);if(!e)return false;
  e.transport.release();this.rooms.delete(key);this.network.detach(key);e.unregister();e.unregisterSecondary();e.rt.dispose();e.display.dispose();e.debris.dispose();this.physics.removeWorld(key);this.gameplay.remove(e);e.room.group.children.filter(o=>o.isLight).forEach(o=>o.removeFromParent());e.room.group.removeFromParent();e.room.dispose();e.terrain.removeFromParent();e.terrain.geometry.dispose();e.terrain.material.dispose();this.navDirty=true;
  if(this.primaryRoom===key){this.primaryRoom=null;this.physics.removeTerrain()}return true
 }
 async unloadRoom(key,vault){if(key===this.primaryRoom||!this.rooms.has(key)||!this.settled())throw Error('Region is pinned, missing or busy');
  // Do not tick a captured region while durable storage is committing.
  this.streaming=true;try{const row=this.roomState(key,this.rooms.get(key));await vault.save(row);if(this.closed)return false;this.coldRooms.set(key,row);return this.removeRoom(key)}finally{this.streaming=false}
 }
 async reloadRoom(key,vault,sourceLoader=null){if(this.rooms.has(key)||!this.settled())throw Error('Region already loaded or busy');this.streaming=true;try{const row=this.coldRooms.get(key)??await vault.load();if(row?.[0]!==key)throw Error('No matching saved region');const e=await this.restoreRoom(row,sourceLoader);this.coldRooms.delete(key);this.network.restore();return e}finally{this.streaming=false}}
 async restore(data,sourceLoader=null,avatarLoader=null){
  if(!this.rooms.size&&!this.closed)this.prepareRegions(sourceLoader?.regions);
  if(this.rooms.size||this.closed||![1,2].includes(data?.version)||!Array.isArray(data.rooms)||data.rooms.length>this.regionCap||!Number.isSafeInteger(data.serial)||data.serial<0)throw Error('Invalid preview archive');
  try{const inactive=data.inactive??[];if(!Array.isArray(inactive)||inactive.length+data.rooms.length>this.regionCap)throw Error('Invalid inactive region archive');
   const keys=new Set();for(const row of [...data.rooms,...inactive]){if(!Array.isArray(row)||row.length<5||typeof row[0]!=='string'||!/^[\w-]{1,64}$/.test(row[0])||keys.has(row[0]))throw Error('Invalid archived room');keys.add(row[0])}
   for(const row of data.rooms)await this.restoreRoom(row,sourceLoader);for(const row of inactive)this.coldRooms.set(row[0],structuredClone(row));
   bindRegions(this,sourceLoader?.regions);this.network.restore(data.network);
   if(data.actors!==undefined){if(!Array.isArray(data.actors)||data.actors.length>8)throw Error('Invalid actors');for(const [id,position,ref,ride] of data.actors){let avatar=null;if(ref){if(!avatarLoader||typeof ref.asset!=='string'||!/^[a-f0-9]{64}$/.test(ref.asset))throw Error('Matching avatar asset is required');avatar=await avatarLoader(ref.asset);avatar.assetId=ref.asset}
    if(typeof id!=='string'||!this.gameplay.addActor(id,position,avatar)){avatar?.dispose();throw Error('Invalid actor')}
    if(ref)this.gameplay.actors.get(id).avatar.director.restoreInjuries(ref.injuries);
    if(ride!==undefined&&!this.rooms.get(ride?.world)?.transport.restore(id,ride))throw Error('Invalid passenger state')
   }}this.serial=data.serial;return true}catch(error){this.dispose();throw error}
 }
 dispose(){if(this.closed)return;this.closed=true;this.utilityView.dispose();this.bridges=null;this.sharedStress?.close();this.sharedDeform?.close();this.gameplay.dispose();for(const key of [...this.rooms.keys()])this.removeRoom(key);this.wave.dispose();this.secondary.dispose();this.physics.dispose();this.fire.dispose();this.effects.dispose();if(this.ownsClient)this.client.dispose();this.coldRooms.clear();this.group.removeFromParent();this.group.clear()}
}
