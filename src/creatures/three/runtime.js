import * as T from 'three';
import {PhysicsDirector} from '../ragdoll/director.js';
import {RigBinding} from '../ragdoll/binding.js';
import {CollisionRuntime} from '../collision/runtime.js';
import {MountedCombat} from '../mounted-combat/engine.js';
import {mediumAt,resolveDamage} from '../mounted-combat/damage.js';
import {CombatRig,extendCombatSockets,creatureVolume} from './combat-rig.js';
import {chooseMountScale,scaledManifest} from './body-fit.js';
import {PetBrain} from '../pet.js';
import {FixedStep,add,sub,len,finite,vec} from '../core.js';
import {CreatureController} from '../controller.js';
import {PairedRider,SeatRegistry,sweptCatch} from '../paired.js';
import {arena} from '../world.js';
import {MixedStructureScene} from '../../kinds/structure/mixed-scene.js';
import {withStructures} from '../../kinds/structure/physics-world.js';
import {loadCreature} from './asset.js';
import {CreatureAnimator,SocketSampler} from './animation.js';
import {CreatureFootIK} from './feet.js';
import {VrmRiderPose} from './ik.js';
import {RiderAnimator,transitionName} from '../rider/sample.js';
import {pairingProfile,canTransfer,isAir,airborneExit} from '../rider/pairing.js';
import {MANEUVERS} from '../flight-maneuvers.js';
export class CreaturePreview{
 constructor(scene,{physicsFactory=handlers=>new PhysicsDirector(handlers),world=arena({bounds:100}),strictTiming=false,actorId=id=>id,spawn=[2,0,0]}={}){
   this.scene=scene;this.collision=new CollisionRuntime({strictTiming,fitted:true});this.physics=physicsFactory({
     onEvent:e=>{if(e.type==='injury')this.health[e.actor]=e.health;this.events.push(e.actor+':'+e.type+(e.region?' '+e.region:''))},
     onFall:e=>this.onPhysicalFall(e),onRecovered:e=>this.onPhysicalRecovery(e)
   },this);this.actorId=actorId;this.spawn=spawn;this.ticket=0;this.asset=null;this.fixed=new FixedStep();
   this.input={throttle:0,turn:0,pitch:0,run:false};this.pending={};this.registry=new SeatRegistry();this.events=[];
   this.health={rider:100,creature:100};this.incomingHits=new Set();this.combat=new MountedCombat();this.combatRig=new CombatRig(scene);this.targets=[];this.pet=new PetBrain();this.follow=false;
   this.baseWorld=world;this.world=world;this.collision.world=this.world;
   this.structures=new MixedStructureScene(scene,{changed:()=>this.refreshWorld(),canPlace:m=>this.canPlaceStructure(m)});
   this.riderPose=null;this.rider=null;this.controlRider=false;this.catchUntil=0;this.riderAnimation=new RiderAnimator();this.riderFrame=null;this.side='L';this.syncFrame=null;this.previousSockets=null;
 }
 async load(bytes,manifest){
   const ticket=++this.ticket;
   const asset=await loadCreature(bytes,manifest);
   if(ticket!==this.ticket){asset.dispose();return false}
   this.clearActor();this.asset=asset;this.health={rider:100,creature:100};this.incomingHits.clear();this.originalManifest=structuredClone(asset.manifest);this.mountScale=1;this.controller=new CreatureController(asset.manifest,this.world,[...this.spawn]);
   this.animation=new CreatureAnimator(asset);this.feet=new CreatureFootIK(asset);this.sampler=new SocketSampler(asset.sockets);
   this.scene.add(asset.root);
   this.bindCreaturePhysics();this.sync(0);this.physics.observe('creature',0);
   if(this.structures.manifest&&!this.canPlaceStructure(this.structures.manifest)){
     let found=false;
     for(const position of [[-4,0,0],[0,0,-5],[-7,0,-7],[8,0,-8],[0,0,12]]){
       this.controller.state.position=position;this.sync(0);this.physics.observe('creature',0);
       if(this.canPlaceStructure(this.structures.manifest)){found=true;break}
     }
     if(!found){this.clearActor();throw Error('No safe creature spawn in mixed scene; move/remove structure')}
   }return true;
 }
 setModel(model){
   this.releaseRider();this.collision.clear();this.model=model;this.health.rider=100;
   if(model){this.riderPose=new VrmRiderPose(model);this.bindRiderPhysics()}
 }
 refreshWorld(){
   this.useWorld(this.structures.world(this.baseWorld));
 }
 useWorld(world){
   this.combat.cancel('environmentChanged',true);this.world=world;this.collision.world=world;
   if(this.controller)this.controller.world=this.world;
   this.feet?.reset();this.previousWeapon=null;for(const {binding} of this.physics.actors.values())binding.skinClearance.previous.clear();
 }
 setWater(enabled,depth=2.5){this.baseWorld=arena({floor:0,water:enabled?depth:null,bounds:100});this.refreshWorld()}
 canPlaceStructure(manifest){
   const world=withStructures(this.baseWorld,manifest);
   // Test actual capsule endpoints, center and fitted extremal points instead
   // of assuming a creature fits because its root has not intersected.
   for(const {binding} of this.physics.actors.values())for(const b of binding.bodies){
     const c=b.capsule(),samples=[[c.a,c.r],[c.b,c.r],[b.p,c.r],...b.supportPoints.map(p=>[b.point(p),b.pointRadius])];
     for(const [p,r] of samples)if(world.ragdollContacts(p.toArray(),r).some(x=>x.material==='structure'&&x.depth>.015))return false;
   }
   return true;
 }
 loadStructure(project,index,load,options){return this.structures.loadProject(project,index,load,options)}
 setStructureState(id,state){return this.structures.setState(id,state)}
 clearStructure(){this.structures.clear()}
 setInput(input){Object.assign(this.input,input)}
 command(name,value=true){this.pending[name]=value}
 releaseRider(){
   this.physics.clear('rider');this.combat?.reset();this.combatRig?.clear();this.previousWeapon=null;
   if(this.rider)this.rider.detach(undefined,'reset');this.riderPose?.restore();this.riderPose=null;this.rider=null;this.controlRider=false;this.catchUntil=0;this.riderAnimation=new RiderAnimator();this.riderFrame=null;this.ik=null;this.fitReport=null;
 }
 resetRider(){
   this.releaseRider();if(this.model){this.riderPose=new VrmRiderPose(this.model);this.model.update(0);this.bindRiderPhysics()}
 }
 clearActor(){
   this.physics.clear('creature');this.resetRider();this.collision.clear();this.animation?.dispose();this.asset?.dispose();
   this.combat.reset();this.combatRig.clear();this.follow=false;this.clearTargets();
   this.clipOverride=null;this.previousSockets=null;this.syncFrame=null;this.asset=this.controller=this.animation=this.feet=this.sampler=this.sockets=null;this.fixed.reset();this.pending={};
 }
 clear(){++this.ticket;this.clearActor()}
 destroy(){this.clear();this.clearStructure()}
 sync(dt){
   this.collision.creatureRoot=null;
   const s=this.controller.state;
   this.asset.root.position.fromArray(s.position);this.asset.root.quaternion.fromArray(s.rotation);
   const paired=this.rider?.mode==='mounting'?(this.rider.water?'waterMountAccept':'mountAccept'):this.rider?.mode==='catch'?'airCatch':this.rider?.mode==='dismounting'?(this.rider.airExit?'airRelease':this.rider.water?'waterDismountAccept':'dismountAccept'):null;
   // Transition is authoritative when available; creature acceptance and rider sample
   // use the same next fixed-step phase. One-shot time is explicitly sought.
   const fallback=paired&&!this.asset.clips[paired]?(paired.startsWith("water")?"surfaceIdle":paired.startsWith("air")?"jump":null):null;
   const pairedName=paired&&this.asset.clips[paired]?paired:fallback&&this.asset.clips[fallback]?fallback:null;
   const pairing=pairedName&&!this.clipOverride;
   const combatFrame=this.combat.frame('creature');
   const name=this.clipOverride??(pairing?pairedName:combatFrame?.name??this.controller.clip());
   const maneuver=s.maneuver,locked=pairing?this.rider.nextPhase(dt):combatFrame?combatFrame.phase:maneuver&&name===maneuver.name?maneuver.elapsed/MANEUVERS[name].duration:null;
   const phase=this.animation.step(name,dt,s.phase,this.clipOverride?undefined:s.speed,locked);
   this.syncFrame={name,phase,lockedPhase:locked};
   this.previousSockets=this.sockets;
   this.asset.root.updateWorldMatrix(true,true);
   if(dt>0)this.feet.step({...s,phase,animation:name,skipFootLock:!!this.clipOverride||!!combatFrame},this.world,dt);
   this.asset.root.updateWorldMatrix(true,true);
   // On recovery and normal ground motion the display root may need a small
   // clearance offset. Logical controller ground and velocity remain unchanged.
   if(s.mode==='ground'&&!this.clipOverride)this.physics.actors.get('creature')?.binding.skinClearance.apply(this.world);
   this.sockets=extendCombatSockets(this.asset,this.sampler.sample(dt));
 }
 previewClip(name){
   if(!this.asset||this.physics.blocking('creature')||this.controlRider||this.combat.move)return false;
   if(name!==null&&!this.asset.clips[name])return false;
   this.clipOverride=name;
   if(name){this.animation.actions[name].reset();this.animation.active.delete(name)}
   return true;
 }
 mount(requestedSide){
   if(this.physics.blocking('rider')||this.physics.blocking('creature')||this.physics.impairment('rider').noMount||this.clipOverride||this.combat.move||!this.asset?.manifest.capabilities.mount||!this.riderPose||!this.sockets?.seat)return false;
   const state=this.controller.state,m=this.asset.manifest,air=isAir(state.mode),water=state.mode==='swim';
   if(!canTransfer(m,state,this.world,air))return false;
   this.fitReport=this.riderPose.fit(this.sockets);if(!this.fitReport.ok&&!this.fitMount())return false;
   if(!this.rider)this.rider=new PairedRider({registry:this.registry,position:this.riderPose.worldHips()});
   if(this.rider.mode!=='free')return false;
   const prefix=air?'catch':'entry';
   this.side=['L','R'].includes(requestedSide)?requestedSide:len(sub(this.rider.position,this.sockets[prefix+'L'].position))<=len(sub(this.rider.position,this.sockets[prefix+'R'].position))?'L':'R';
   const entry=this.sockets[prefix+this.side];let catchResult=null;
   if(air){
     const dt=1/60;catchResult=sweptCatch(this.rider.position,add(this.rider.position,this.rider.velocity.map(v=>v*dt)),entry.position,add(entry.position,entry.velocity.map(v=>v*dt)),.5,8,dt);
   }
   if(air&&!catchResult&&this.controlRider){this.catchUntil=1.5;return true}
   const ok=this.rider.mount({seatId:m.id+':seat',seat:this.sockets.seat,entry,world:this.world,maxMass:m.config.maxRiderMass,air,water,catchResult,side:this.side,profile:pairingProfile(m)});
   if(ok){this.controlRider=true;this.catchMount=air;this.riderFrame=this.riderAnimation.step(this.rider,this.syncFrame,0)}
   return ok;
 }
 fitMount(){
   if(this.physics.blocking('rider')||this.physics.blocking('creature')||!this.asset||!this.riderPose||!this.sockets?.seat||this.combat.move||this.rider&&this.rider.mode!=='free')return false;
   const result=chooseMountScale(this.riderPose,this.sockets,this.controller.state.position,this.mountScale);
   this.fitReport=result?.report??{ok:false};if(!result?.ok)return false;
   this.mountScale=result.scale;this.asset.root.scale.setScalar(result.scale);
   this.asset.manifest=scaledManifest(this.originalManifest,result.scale);this.controller.manifest=this.asset.manifest;
   this.sampler.reset();this.feet.reset();this.sync(0);return true;
 }
 jumpRider(){
   if(this.physics.blocking('rider')||!this.riderPose||this.rider&&this.rider.mode!=='free')return false;
   if(!this.rider)this.rider=new PairedRider({registry:this.registry,position:this.riderPose.worldHips()});
   const floor=this.world.groundHeight(this.rider.position)+(this.riderPose.standHeight??.9);
   if(this.rider.position[1]>floor+.15)return false;
   const direction=this.sockets?.seat?sub(this.sockets.seat.position,this.rider.position):[0,0,0];
   const d=Math.hypot(direction[0],direction[2])||1;
   this.rider.velocity=[direction[0]/d*3,6,direction[2]/d*3];this.rider.freeMotion='jump';this.rider.freeElapsed=0;this.controlRider=true;return true;
 }
 dismount(){
   if(this.physics.blocking('rider')||this.physics.blocking('creature')||!this.asset||!this.rider||this.combat.move)return false;
   const state=this.controller.state,air=isAir(state.mode),water=state.mode==='swim';
   if(!canTransfer(this.asset.manifest,state,this.world,air))return false;
   const exit=air?airborneExit(this.sockets,this.side,this.previousSockets):this.sockets?.['exit'+this.side];
   return this.rider.dismount({exit,world:this.world,air,water,localImpulse:[this.side==="L"?2.1:-2.1,1.6,-.5]});
 }
 attack(name){
   if(this.physics.blocking('creature')||this.physics.blocking('rider')||this.physics.impairment('creature').noAttack||this.physics.impairment('rider').noAttack||!this.asset||this.clipOverride||this.health.creature<=0||this.rider?.mode==='mounted'&&this.health.rider<=0)return false;
   return this.combat.request(name,this.combatContext());
 }
 // External game combat can call this with an authoritative attack ID.
 receiveCombatHit({actor='rider',id,damage,source,stagger=0,projectile=false,region=null,impulse=null}){
   if(!['rider','creature'].includes(actor)||id==null||actor==='rider'&&!this.riderPose||actor==='creature'&&!this.asset)return null;
   const key=actor+':'+id;if(this.incomingHits.has(key))return null;
   finite(damage,0,10000);vec(source);finite(stagger,0,2);
   if(this.health[actor]<=0)return null;
   const def=actor==='rider'?this.combat.defense():{guard:false,parry:false};
   const position=actor==='rider'?(this.rider?.position??this.riderPose.worldHips()):this.controller.state.position;
   const forward=new T.Vector3(0,0,1).applyQuaternion(new T.Quaternion().fromArray(this.controller?.state.rotation??[0,0,0,1])).toArray();
   const target={id:actor,health:this.health[actor],position,forward,...def};
   const hit=resolveDamage(target,{target:actor,source,damage,stagger,projectile,attack:id});
   if(!hit)return null;
   this.incomingHits.add(key);if(this.incomingHits.size>512)this.incomingHits.delete(this.incomingHits.values().next().value);
   this.health[actor]=target.health;this.physics.setHealth(actor,target.health);
   if(!hit.blocked&&(stagger>0||hit.defeated)){
     const velocity=actor==='rider'?(this.rider?.velocity??null):this.controller.state.velocity;
     const push=impulse??new T.Vector3(...position).sub(new T.Vector3(...source)).normalize().multiplyScalar(Math.min(7,stagger*3)).add(new T.Vector3(0,Math.min(2,stagger),0)).toArray();
     this.physics.impact(actor,{id:'hit:'+id,type:'combat',stagger,defeated:hit.defeated,velocity,impulse:push,region});
   }
   if(!hit.blocked&&(stagger>0||hit.defeated))this.combat.cancel('stagger');
   if(this.health.creature<=0||this.health.rider<=0){if(this.rider?.mode==='mounted')this.rider.detach(this.sockets?.seat?.velocity??[0,0,0],'defeated');this.setInput({throttle:0,turn:0,pitch:0,run:false})}
   return hit;
 }
 combatContext(){
   const s=this.controller.state,seat=this.sockets?.seat?.position??s.position;
   return {mode:s.mode,mounted:this.rider?.mode==='mounted',transitioning:!!this.rider&&!['mounted','free'].includes(this.rider.mode),maneuver:!!s.maneuver,
    stamina:this.controller.stamina,clips:this.asset.clips,sockets:this.sockets,medium:mediumAt(this.world,seat),owner:'player',team:'player',
    weaponAvailable:name=>this.combatRig.available(this.riderPose,name),consume:cost=>{this.controller.stamina=Math.max(0,this.controller.stamina-cost)}};
 }
 aimCombatTarget(id){
   const t=this.targets.find(t=>t.id===id&&t.health>0);if(!t){this.aimTarget=null;this.combatRig.aimAt(null);return false}this.aimTarget=id;return true;
 }
 combatVolumes(){
   const out={};
   for(const t of this.combat.move?.tracks??[]){
     if(t.actor==='creature'){const v=creatureVolume(t,this.sockets);if(v)out[t.name]=v}
     else if(this.riderPose&&this.rider?.mode==='mounted'){const v=this.weaponSample;if(v)out[t.name]=v}
   }return out;
 }
 addTarget(kind='creature',position=null){
   if(!this.asset)return false;
   const seat=this.sockets.seat,relative=seat?new T.Vector3(-.95,.25,.55).applyQuaternion(new T.Quaternion().fromArray(seat.rotation)).add(new T.Vector3().fromArray(seat.position)).toArray():null;
   const p=position??(kind==='rider'||kind==='moving'?relative:null)??this.sockets.mouth?.position??add(this.controller.state.position,[0,1,1]);
   const radius=.3,halfHeight=.30,mesh=new T.Mesh(new T.CapsuleGeometry(radius,halfHeight*2,6,12),new T.MeshStandardMaterial({color:0x9f5534}));
   mesh.position.fromArray(p);this.scene.add(mesh);const id='target-'+(this.targetSerial=(this.targetSerial??0)+1);
   this.targets.push({id,position:[...p],previous:[...p],radius,halfHeight,health:100,team:'enemy',velocity:kind==='moving'?[.8,0,0]:[0,0,0],mesh});this.aimCombatTarget(id);return true;
 }
 stepTargets(dt){
   for(const t of this.targets){t.previous=[...t.position];if(t.health>0&&len(t.velocity)>0){const p=add(t.position,t.velocity.map(v=>v*dt)),move=this.world.move(t.position,p,t.radius);t.position=move.position;if(move.blocked)t.velocity=t.velocity.map(v=>-v)}t.mesh.position.fromArray(t.position);t.stagger=Math.max(0,(t.stagger??0)-dt)}
   if(this.aimTarget){const t=this.targets.find(t=>t.id===this.aimTarget&&t.health>0);this.combatRig.aimAt(t?.position??null)}
 }
 clearTargets(){for(const t of this.targets){t.mesh.removeFromParent();t.mesh.geometry.dispose();t.mesh.material.dispose()}this.targets=[];this.aimTarget=null;this.combatRig.aimAt(null)}
 setFollow(value){this.follow=Boolean(value);this.pet.order('follow')}
 bindRiderPhysics(){try{this.physics.bind('rider',RigBinding.rider(this.riderPose,{actor:this.actorId('rider')}),{canSwim:true})}catch(e){this.physics.fail('rider',e)}}
 bindCreaturePhysics(){try{this.physics.bind('creature',RigBinding.creature(this.asset,{actor:this.actorId('creature')}),{canSwim:this.asset.manifest.capabilities.swim,asset:this.asset})}catch(e){this.physics.fail('creature',e)}}
 onPhysicalFall({actor,reason,velocity}){
   this.combat.cancel('ragdoll',true);this.catchUntil=0;this.previousWeapon=null;this.weaponSample=null;this.combatRig.draw(null,null);
   if(actor==='rider'){
     if(!this.rider&&this.riderPose)this.rider=new PairedRider({registry:this.registry,position:this.riderPose.worldHips()});
     this.rider?.detach(velocity,'physicalFall');this.controlRider=true;
   }else if(this.rider&&this.rider.mode!=='free'){
     const v=this.sockets?.seat?.velocity??velocity;
     // release claim exactly once; inherit moving saddle velocity plus lateral separation.
     const side=this.side==='R'?-1:1;const push=new T.Vector3(side*1.6,.9,-.2).applyQuaternion(new T.Quaternion().fromArray(this.controller.state.rotation)).toArray();
     if(!this.physics.impact('rider',{force:true,type:'mountCrash',velocity:v,impulse:push}))this.rider.detach(v,'mountCrash');
   }
   this.events.push(actor+' fall '+reason);
 }
 onPhysicalRecovery(e){
   if(e.actor==='creature'&&this.controller){
     const s=this.controller.state;s.position=[...e.position];s.velocity=[0,0,0];s.speed=0;s.rotation=[...e.rotation];s.heading=Math.atan2(2*(e.rotation[3]*e.rotation[1]+e.rotation[0]*e.rotation[2]),1-2*(e.rotation[1]**2+e.rotation[2]**2));s.pitch=s.bank=0;s.maneuver=null;
     if(!e.water)s.position[1]=this.world.groundHeight(s.position);
     this.controller.transition(e.water?'swim':'ground','physicalRecovery');this.animation.dispose();this.animation=new CreatureAnimator(this.asset);this.sampler.reset();this.feet.reset();this.sync(0);
   }else if(e.actor==='rider'&&this.rider){
     this.rider.detach([0,0,0],'physicalRecovery');this.rider.position=[...e.anchor];this.rider.rotation=[...e.rotation];this.rider.freeMotion=e.water?'swim':'stand';this.rider.freeElapsed=0;this.rider.cooldown=.6;this.riderAnimation=new RiderAnimator();this.riderFrame=null;
     this.controlRider=!!this.asset;
   }
 }
 triggerFall(actor='rider',options={}){
   const v=actor==='rider'?(this.rider?.mode==='mounted'?this.sockets?.seat?.velocity:this.rider?.velocity):this.controller?.state.velocity;
   return this.physics.impact(actor,{force:true,type:'manualFall',velocity:v??null,impulse:actor==='rider'?[1.8,.45,0]:[0,.3,0],...options});
 }
 refitPhysics(){return this.physics.actors.get('rider')?.binding.refit()??false}
 recoverFall(actor='rider'){return this.physics.requestRecovery(actor,this.world)}
 saveInjuries(){return this.physics.serialize()}
 loadInjuries(data){this.physics.restoreInjuries(data);for(const [id,a] of this.physics.actors)this.health[id]=a.ledger.health}
 healPhysics(actor='rider',amount=1){const ok=this.physics.heal(actor,amount);if(ok)this.health[actor]=this.physics.actors.get(actor).ledger.health;return ok}
 advance(dt){
   this.fixed.advance(dt,h=>{
     const finish=this.prepareStep(h);
     this.physics.step(h,this.world);
     finish?.();
   });
 }
 prepareStep(h){
     if(!this.asset)return;
     if(this.physics.blocking('creature')){
       this.stepTargets(h);
       return ()=>{this.asset.root.updateWorldMatrix(true,true);this.previousSockets=this.sockets;this.sockets=extendCombatSockets(this.asset,this.sampler.sample(h));this.collision.creatureRoot=null};
     }
     if(this.clipOverride){this.sync(h);this.physics.observe('creature',h,this.world);return}
     const input={...this.input,...this.pending};this.pending={};
     const impairment=this.physics.impairment('creature');input.throttle=(input.throttle??0)*impairment.speed;input.turn=(input.turn??0)*impairment.steering;
     if(impairment.noFlight){delete input.takeoff;delete input.maneuver;if(isAir(this.controller.state.mode))this.controller.transition('fall','wingInjury')}
     else if(isAir(this.controller.state.mode))input.throttle*=impairment.flight;
     if(this.follow&&this.riderPose&&!this.controlRider){
       const s=this.controller.state,owner=this.riderPose.root.getWorldPosition(new T.Vector3()).toArray();
       const decision=this.pet.step(h,{position:s.position,owner,navigate:(a,b)=>this.world.clear(a,b,this.asset.manifest.config.radius)?b:null});
       if(decision.waypoint){
         const d=sub(decision.waypoint,s.position),delta=Math.atan2(d[0],d[2])-s.heading;
         input.turn=Math.max(-1,Math.min(1,Math.atan2(Math.sin(delta),Math.cos(delta))*2));input.throttle=.7;input.run=decision.state==='catchUp';
       }else input.throttle=0;
     }
     const previous=this.sockets;
     if(this.rider&&['mounting','catch','dismounting','recovering'].includes(this.rider.mode)){
       delete input.maneuver;delete input.takeoff;delete input.land;delete input.jump;
       if(this.controller.state.mode==='ground'){input.throttle=0;input.turn=0}
     }
     if(this.combat.move){delete input.maneuver;delete input.takeoff;delete input.land;delete input.jump}
     this.controller.step(h,input);
     if(this.controller.lastImpact)this.physics.impact('creature',this.controller.lastImpact);
     if(this.physics.blocking('creature'))return ()=>{this.collision.creatureRoot=null};
     this.stepTargets(h);this.combat.begin(h,this.combatContext());this.sync(h);this.physics.observe('creature',h,this.world);
     if(this.controlRider&&!this.physics.blocking('rider')){
       // Rider position is the pelvis; keep free-flight landing at natural pelvis height.
       const base=this.world,hipHeight=this.riderPose?.standHeight??.9;
       const floor=p=>Math.max(base.groundHeight(p)+hipHeight,(base.waterHeight(p)??-Infinity)-.28);
       const riderWorld={...base,groundHeight:floor,
          move:(from,to,r)=>{
            const support=base.supportSweep?.([from[0],from[1]-hipHeight,from[2]],[to[0],to[1]-hipHeight,to[2]]);
            const target=[to[0],Math.max(floor(to),to[1],support?support.height+hipHeight:-Infinity),to[2]];
            const result=base.move(from,target,r);
            return support&&!result.blocked?{...result,support:{...support,height:support.height+hipHeight}}:result;
          }};
       const s=this.sockets;const oldRider=[...this.rider.position],oldTransition=transitionName(this.rider);
       const exit=this.rider.airExit?airborneExit(s,this.side,previous,h):s['exit'+this.side];
       this.rider.step(h,{seat:s.seat,entry:s[(this.catchMount?'catch':'entry')+this.side],exit,world:this.rider.mode==='free'?riderWorld:base});
       if(this.rider.lastImpact)this.physics.impact('rider',this.rider.lastImpact);
       if(this.catchUntil>0&&!this.physics.blocking('rider')){
         this.catchUntil=Math.max(0,this.catchUntil-h);
         const key='catch'+this.side,old=previous?.[key],next=s[key];
         if(this.rider.mode==='free'&&old&&next&&isAir(this.controller.state.mode)){
           const catchResult=sweptCatch(oldRider,this.rider.position,old.position,next.position,.5,8,h);
           if(catchResult&&canTransfer(this.asset.manifest,this.controller.state,this.world,true)&&this.riderPose.fit(s).ok&&this.rider.mount({seatId:this.asset.manifest.id+':seat',seat:s.seat,entry:next,world:this.world,maxMass:this.asset.manifest.config.maxRiderMass,air:true,catchResult,side:this.side,profile:pairingProfile(this.asset.manifest)})){
             this.catchMount=true;this.catchUntil=0;
           }
         }
       }
       const terminal=oldTransition&&this.syncFrame.lockedPhase===1&&!transitionName(this.rider)&&this.rider.mode!=='recovering'?{name:oldTransition,phase:1}:null;
       const combatRider=this.rider.mode==='mounted'?this.combat.frame('rider'):null;
       this.riderFrame=this.riderAnimation.step(this.rider,this.syncFrame,h,combatRider??terminal);if(combatRider)this.riderFrame.weapon=combatRider.weapon;
       this.events.push(...this.rider.drainEvents());
     }
     // Hit proxies must use the solved fixed-step pose, not the last render frame.
     this.pose(h);this.physics.observe('rider',h,this.world);
     return ()=>{
     const volumes=this.combatVolumes();
     for(const hit of this.combat.finish(h,this.combatContext(),volumes,this.targets,this.world)){
       const t=this.targets.find(x=>x.id===hit.target);if(t)t.mesh.material.color.setHex(t.health?0xc9923d:0x555555);
       this.events.push((hit.parried?'Parry ':hit.blocked?'Block ':'Hit ')+hit.target+' ('+hit.remaining+' HP)');
     }
     this.combatRig.updateProjectiles(this.combat.projectiles.items);
     for(const e of this.combat.drain())this.events.push(e.type+' '+(e.name??e.strike??e.id??''));
     this.events.push(...this.controller.drainEvents());if(this.events.length>20)this.events.splice(0,this.events.length-20);
     };
 }
 pose(dt=0){
   if(this.controlRider&&this.riderPose&&this.rider&&!this.physics.blocking('rider'))this.ik=this.riderPose.apply(this.rider,this.sockets,this.syncFrame,this.side,this.riderFrame);
   this.physics.applyVisual('creature');this.physics.applyVisual('rider');
   const weapon=this.physics.blocking('rider')||this.physics.blocking('creature')?null:this.combat.weapon();
   if(weapon&&this.asset&&dt>0){this.collision.captureCreature(this.asset.root);this.collision.captureArmor(this.model,weapon==='leftSword'||weapon==='bow'||weapon==='harpoon'?'left':'right')}
   if(!this.physics.blocking('rider'))this.riderPose?.equipment.show(weapon,this.rider?.mode==='mounted');
   const contact=weapon==='leftSword'||weapon==='bow'||weapon==='harpoon'?'gripL':'gripR';
   this.weaponSample=weapon&&this.rider?.mode==='mounted'?this.combatRig.solveClearance(weapon,this.riderPose,this.sockets.seat,this.controller.state.velocity,dt,(this.riderFrame?.contacts[contact]??1)<.1, shape=>this.collision.weaponDepth(shape)):null;
   if(dt>0){
     if(this.weaponSample){
       let old=this.previousWeapon?.name===weapon?this.previousWeapon.shape:null;
       if(old&&this.previousWeapon.root&&this.asset){
         const relative=this.asset.root.matrixWorld.clone().multiply(this.previousWeapon.root.clone().invert());
         old={...old,a:new T.Vector3(...old.a).applyMatrix4(relative).toArray(),b:new T.Vector3(...old.b).applyMatrix4(relative).toArray()};
       }
       if(this.collision.sweepWeapon(old,this.weaponSample.shape)>.002){this.weaponSample.blocked=true;this.combatRig.clearance={...this.combatRig.clearance,clear:false,sweptMount:true};}
       this.previousWeapon={name:weapon,shape:structuredClone(this.weaponSample.shape),root:this.asset?.root.matrixWorld.clone()};
     }else this.previousWeapon=null;
   }
   if(!weapon){this.combatRig.correction=[0,0];this.combatRig.clearance=null}
   this.combatRig.draw(weapon,this.weaponSample);
 }
 deform(dt){
   // Called AFTER VRM.update AND existing MAZAT tissue update (body/garment buffers).
   if(!this.controlRider)this.physics.observe('rider',dt,this.world);
   if(!this.asset&&!this.structures.root){this.collision.clear();return this.collision.report}
   if(this.asset&&this.collision.creatureRoot!==this.asset.root)this.collision.captureCreature(this.asset.root);
   return this.collision.step(this.model,dt,{creatureRoot:this.asset?.root,...this.equipmentOptions()});
 }
 equipmentOptions(){
   return {mountRoot:this.asset?.root??null,weaponShape:this.weaponSample?.existing?null:this.weaponSample?.shape,water:this.controller?.state.mode?.toLowerCase().includes('swim')};
 }
 status(){return {structure:this.structures.status(),physics:this.physics.report(),collision:this.collision.report,mode:this.controller?.state.mode??'No creature',rider:this.rider?.mode??'free',speed:this.controller?.state.speed??0,events:this.events.slice(-3),dropped:this.fixed.dropped,ik:this.ik,fit:this.fitReport,riderClip:this.riderFrame?.name,riderPhase:this.riderFrame?.phase,creatureClip:this.syncFrame?.name,creaturePhase:this.syncFrame?.phase,health:{...this.health},mountScale:this.mountScale,weaponClearance:this.combatRig.clearance,combat:this.combat.status(),targets:this.targets.map(t=>({id:t.id,health:t.health,position:t.position}))}}
}
