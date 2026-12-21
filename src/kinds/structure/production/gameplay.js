import {Mesh,MeshStandardMaterial,CapsuleGeometry,BoxGeometry,Vector3,Box3,Quaternion} from 'three';
import {AvatarWorld} from './avatar-world.js';
import {AvatarReaction} from './avatar.js';
import {CharacterResponses} from './characters.js';
const Y=new Vector3(0,1,0);
export class GameplayBindings {
 constructor(session){
  this.session=session;this.characters=new CharacterResponses(session.nav,{limit:8});this.actors=new Map();this.box=new Box3();this.elapsed=0;
 }
 addRoom(key,entry){
  const door=entry.meshes.get('door');
  if(door){entry.door={closed:door.position.clone(),angle:0,locked:false,target:0};}
  const water=new Mesh(new BoxGeometry(1.8,.018,1.6),new MeshStandardMaterial({color:0x488cb1,transparent:true,opacity:.47,roughness:.18,depthWrite:false}));
  water.position.set(0,.02,1.7);water.visible=false;entry.room.group.add(water);entry.water=water;entry.waterOn=false;
 }
 toggleDoor(key){const e=this.session.rooms.get(key),d=e?.door;if(!d||d.locked||!e.meshes.get('door').visible||e.rt.inFlight)return false;d.target=d.target===0?Math.PI/2:0;return true}
 toggleLock(key){const e=this.session.rooms.get(key),d=e?.door;if(!d||d.angle!==0||d.target!==0)return false;d.locked=!d.locked;return true}
 water(key,on){const e=this.session.rooms.get(key);if(!e?.water)return false;e.waterOn=!!on;if(e.utility)e.utility.tapOpen=e.waterOn;return true}
 removeActor(id){const a=this.actors.get(id);if(!a)return false;this.characters.remove(id);a.avatar?.dispose();a.mesh.removeFromParent();a.mesh.geometry.dispose();a.mesh.material.dispose();this.actors.delete(id);this.session.physics.removeCollider('actors',id);return true}
 addActor(id,position,avatar=null){
  if(this.actors.size>=8||this.actors.has(id)||!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite))return false;
  const m=new Mesh(new CapsuleGeometry(.25,1,3,6),new MeshStandardMaterial({color:0x4a78b6}));m.position.fromArray(position);this.session.group.add(m);
  const a={mesh:m,ride:null,falling:0,path:[],reaction:0,kind:'idle',velocity:new Vector3()};
  if(avatar){try{if([...this.actors.values()].some(x=>x.avatar))throw Error('One full rigged actor per preview');a.avatar=new AvatarReaction({id,...avatar,world:new AvatarWorld(this.session.physics,p=>this.session.ground(p[0],p[2]))});this.session.group.add(a.avatar.root);m.material.visible=false}catch(e){m.removeFromParent();m.geometry.dispose();m.material.dispose();avatar.dispose?.();throw e}}this.actors.set(id,a);
  this.characters.register(id,{cell:()=>[Math.floor(m.position.x+16),Math.floor(m.position.z+16)],react:r=>{
   a.avatar?.react(r);a.kind=r.animation;a.reaction=.65;a.velocity.fromArray(r.normal).multiplyScalar(-r.strength*1.5);a.path=r.path?.slice(1)??[];
  }});this.session.physics.setCollider('actors',id,m,{actor:true});return true
 }
 actorContact(id,e){const strength=Math.min(1,e.closingSpeed/8);this.characters.contact(id,e.normal,strength)}
 actorGoal(id,x,z){const a=this.actors.get(id);if(!a||a.ride&&!this.session.rooms.get(a.ride.world)?.transport.exit(id))return false;const path=this.session.nav.route([Math.floor(a.mesh.position.x+16),Math.floor(a.mesh.position.z+16)],[x,z]);if(!path)return false;a.path=path.slice(1);return true}
 tick(dt){
  this.elapsed+=dt;
  for(const [key,e] of this.session.rooms){
   const d=e.door,m=e.meshes.get('door');
   if(d&&m.visible&&!e.rt.inFlight&&Math.abs(d.angle-d.target)>.0001){
    const previous=d.angle;d.angle+=Math.sign(d.target-d.angle)*Math.min(Math.abs(d.target-d.angle),dt*2.5);
    this.placeDoor(e);const box=this.box.setFromObject(m);
    if([...this.actors.values()].some(a=>box.intersectsBox(new Box3().setFromObject(a.mesh)))){d.angle=previous;d.target=previous;this.placeDoor(e)}
    const row=this.session.physics.setCollider(key,'door',m,{geometry:this.session.physics.colliders.get(key+'/door').geometry}),b=row.box;
    const footprint=[Math.floor(b.min.x+16),Math.floor(b.max.x+16),Math.floor(b.min.z+16),Math.floor(b.max.z+16),+(d.angle>1.4)].join(',');
    if(d.footprint!==footprint){d.footprint=footprint;this.session.navDirty=true}this.session.wave.refreshPiece(key,'door');
   }
   if(!e.water)continue;const available=e.rt.utilities.online.has('tap')&&(!e.utility||e.utility.pressure>0);e.water.visible=e.waterOn&&available;
   if(e.water.visible&&!e.rt.inFlight&&this.elapsed>=.25){const center=e.water.getWorldPosition(new Vector3());
    for(const [id,mesh] of e.meshes)if(mesh.visible&&mesh.getWorldPosition(new Vector3()).distanceToSquared(center)<5){e.rt.environment.splash(id,.25);e.rt.coolHeat(id,.1)}
   }
  }
  if(this.elapsed>=.25){this.elapsed=0;this.characters.tick({safeCells:[[1,1],[30,30],[1,30],[30,1]]})}
  for(const [id,a] of this.actors){
   if(a.avatar?.blocked){}else if(a.reaction>0){a.reaction=Math.max(0,a.reaction-dt);a.mesh.rotation.z=a.kind==='ragdoll'?Math.sin(a.reaction/.65*Math.PI)*1.35:Math.sin(a.reaction/.65*Math.PI)*.25}
   else if(!a.ride&&a.path.length){const [x,z]=a.path[0];if(this.session.nav.blocked[this.session.nav.index(x,z)])a.path=[];else{
    const dx=x-15.5-a.mesh.position.x,dz=z-15.5-a.mesh.position.z,len=Math.hypot(dx,dz);
    if(len<.05)a.path.shift();else {const d=Math.min(len,dt*2);a.mesh.position.x+=dx/len*d;a.mesh.position.z+=dz/len*d}
   }}
   if(!a.ride&&!a.avatar?.blocked){
    const p=a.mesh.position;
    let ground=this.session.ground(p.x,p.z);
    // Land on a surviving slab when leaving an elevated car. A destroyed
    // floor loses support and gravity takes over on the next step.
    for(const row of this.session.physics.colliders.values()){
     if(!row.enabled||row.actor||!/(?:^|_)(?:slab|deck|landing\d*|(?:entry|upper)_comb|panel\d*|step\d+|floor|foundation)$/.test(row.id)||
       !this.session.rooms.get(row.world)?.authored)continue;
     const b=row.box;
     if(b.max.y-b.min.y>.5||b.max.y>p.y-.75+.25||b.max.y<=ground)continue;
     if(p.x>=b.min.x&&p.x<=b.max.x&&p.z>=b.min.z&&p.z<=b.max.z)ground=b.max.y;
    }
    a.falling=Math.min(24,a.falling+9.81*dt);
    p.y=Math.max(ground+.75,p.y-a.falling*dt);
    if(p.y<=ground+.75)a.falling=0;
   }
   a.avatar?.tick(dt,a.mesh.position,a.path.length>0&&!a.reaction);this.session.physics.setCollider('actors',id,a.mesh,{actor:true})
  }
 }
 placeDoor(e){const d=e.door,m=e.meshes.get('door');if(!d||!m)return;const half=m.userData.size[0]/2;
  // rotate around local left hinge; the closed geometry stays immutable.
  m.quaternion.setFromAxisAngle(Y,d.angle);m.position.copy(d.closed).add(new Vector3(-half,0,0)).add(new Vector3(half,0,0).applyQuaternion(m.quaternion));m.updateMatrixWorld(true)
 }
 save(entry){return {door:entry.door?{angle:entry.door.angle,target:entry.door.target,locked:entry.door.locked}:null,water:!!entry.waterOn}}
 restore(entry,data){if(!data)return;if(typeof data.water!=='boolean'||data.door&&(![data.door.angle,data.door.target].every(x=>Number.isFinite(x)&&x>=0&&x<=Math.PI/2)||typeof data.door.locked!=='boolean'))throw Error('Invalid gameplay state');
  if(data.door&&entry.door){Object.assign(entry.door,data.door);this.placeDoor(entry)}entry.waterOn=data.water
 }
 remove(entry){entry.water?.removeFromParent();entry.water?.geometry.dispose();entry.water?.material.dispose()}
 dispose(){for(const [id,a] of this.actors){this.characters.remove(id);a.avatar?.dispose();a.mesh.removeFromParent();a.mesh.geometry.dispose();a.mesh.material.dispose()}this.actors.clear();this.session.physics.removeWorld('actors')}
}
