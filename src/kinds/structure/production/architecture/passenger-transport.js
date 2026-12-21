import {Box3,BoxGeometry,Matrix4,Mesh,MeshStandardMaterial,Vector3} from 'three';

const halfHeight=.75, radius=.25;
const localPosition=(g,offset,position)=>position.clone().sub(offset).sub(g.origin);
function location(g,offset,t){
 const p=g.origin.clone().add(offset);
 if(g.deck)p.y+=(g.isLift?.18:.98)*g.scale+g.deck.amount*g.value;
 else{p.y+=(.21+t*2)*g.scale;p.addScaledVector(g.forward,t*2.8*g.scale)}
 p.y+=halfHeight;return p;
}
function matches(a,world,g){return a.ride?.world===world&&a.ride?.group===g.id}
function onDeck(g,offset,p,near=false){
 const pos=localPosition(g,offset,p),u=pos.dot(g.forward),x=Math.abs(pos.x*g.forward.z-pos.z*g.forward.x);
 const t=g.deck?0:Math.min(1,Math.max(0,u/(2.8*g.scale)));
 const dist=p.y-location(g,offset,t).y;
 const [width,depth]=g.isLift?[.82,1.02]:[1.4,.93];
 const inside=g.deck?x<=width*g.scale-radius&&Math.abs(u)<=depth*g.scale-radius:
  x<=.625*g.scale-radius&&u>=-.14*g.scale&&u<=2.8*g.scale+.0001;
 if(!inside||dist>.24||dist<-(near?.58:.25))return null;
 return t;
}
// Positions are in session space, while authored mechanism origins are in
// room space. Passenger capsules use exactly the same dimensions as Rapier.
export class PassengerTransport{
 constructor(session,world,entry){
  this.session=session;this.world=world;this.entry=entry;
  this.offset=new Vector3(...entry.offset);
  this.actors=session.gameplay.actors;
  this.box=new Box3();this.matrix=new Matrix4();this.landings=[];
  this.groups=entry.mechanisms.order.filter(g=>g.deck||g.kind==='loop');
  // Standalone demonstration rigs need physical landings outside of the
  // generated assets. Composed architecture owns its own floors.
  if(this.groups.length===1&&!this.groups[0].deck?.lift&&!this.groups[0].members[0].drive&&['lift','escalator'].includes(this.groups[0].id))this.addLandings(this.groups[0]);
 }
 addLandings(g){
  const size=g.scale;
  for(let i=g.deck?0:1;i<=g.top;i++){
   const side=g.deck&&!g.isLift;
   const w=side?1.5:g.deck?2:1.4,d=side?1.55:1.6;
   const y=g.deck?(g.isLift?.18:.98)*size+i*g.deck.amount:2.21*size;
   const slab=new Mesh(new BoxGeometry(w*size,.12*size,d*size),
    new MeshStandardMaterial({color:0x636d7a,roughness:.82}));
   slab.position.set(side?(i?1:-1)*2.27*size:0,y-.06*size,side?0:(g.deck?2.02:3.8)*size);
   slab.userData.wallCanonicalGeometry=slab.geometry;slab.userData.wallCollisionSize=[w*size,.12*size,d*size];
   slab.name='preview_'+i+'_landing';this.entry.room.group.add(slab);this.landings.push(slab);
   this.session.physics.setCollider(this.world,slab.name,slab);
  }
 }
 alive(g){return g.critical.every(id=>this.entry.rt.health.get(id)>0)}
 board(id,piece,place=false){
  const a=this.actors.get(id),g=this.entry.mechanisms.byPiece.get(piece);
  if(!a||a.ride||a.avatar?.blocked||a.reaction>0||!g||!this.groups.includes(g)||!this.alive(g)||
   g.locked||g.emergency||(g.deck&&!Number.isInteger(g.value)))return false;
  if(g.gates.length&&g.gates[g.value]?.value!==1)return false;
  const p=place?location(g,this.offset,0):a.mesh.position;
  const t=onDeck(g,this.offset,p,true);if(t===null)return false;
  for(const other of this.actors.values())if(other!==a&&other.mesh.position.distanceTo(p)<.51)return false;
  if(place)a.mesh.position.copy(p);
  a.mesh.position.y=location(g,this.offset,t).y;
  a.ride={world:this.world,group:g.id,progress:t};a.path=[];a.falling=0;
  this.session.physics.setCollider('actors',id,a.mesh,{actor:true});
  return true;
 }
 // A dismount requires a stopped landing or the top of the escalator.
 exit(id){
  const a=this.actors.get(id),g=this.entry.mechanisms.groups.get(a?.ride?.group);
  if(!a||!g||!matches(a,this.world,g)||g.deck&&!Number.isInteger(g.value)||!g.deck&&a.ride.progress<1)return false;
  if(g.gates.length&&g.gates[g.value]?.value!==1)return false;
  const position=location(g,this.offset,g.deck?0:1);
  if(g.deck&&!g.isLift)position.addScaledVector(new Vector3(g.forward.z,0,-g.forward.x),(g.value?1:-1)*(1.5*g.scale+.4));
  else position.addScaledVector(g.forward,g.deck?.lift?1.95*g.scale:(g.deck?1.2*g.scale:0)+.45);
  for(const other of this.actors.values())if(other!==a&&other.mesh.position.distanceTo(position)<.51)return false;
  if(this.blockedExit(g,position))return false;
  a.mesh.position.copy(position);a.ride=null;a.falling=0;
  this.session.physics.setCollider('actors',id,a.mesh,{actor:true});return true;
 }
 blockedExit(g,p){
  for(const row of this.session.physics.active.values()){
   const debris=row.body.translation();
   if(Math.abs(debris.y-p.y)<.9&&Math.hypot(debris.x-p.x,debris.z-p.z)<.4)return true;
  }
  for(const row of this.session.physics.colliders.values()){
   if(!row.enabled||row.actor||row.world===this.world&&g.critical.includes(row.id))continue;
   if(intersects(row.box,p,.01))return true;
  }
  return false;
 }
 prepare(){
  if(!this.groups.length)return;
  for(const [id,a] of this.actors){
   if(a.ride?.world===this.world){
    const g=this.entry.mechanisms.groups.get(a.ride.group);
    if(!g||!this.alive(g)||a.avatar?.blocked||a.kind==='ragdoll'&&a.reaction>0)a.ride=null;
    else if(!g.deck&&a.ride.progress>=1)this.exit(id);
   }
   if(!a.ride)for(const g of this.groups)if(this.board(id,g.members[0].id))break;
  }
 }
 nearSensor(g){
  for(const a of this.actors.values()){
   const p=localPosition(g,this.offset,a.mesh.position);
   if(Math.abs(p.y-halfHeight)<1&&p.x*p.x+p.z*p.z<g.automatic*g.automatic)return true;
  }
  return false;
 }
 obstructed(g,poses,next){
  // The swept envelope protects bystanders along the entire closing arc
  // or cabin path. A rider's own floor is excluded from the obstruction test.
  if(!this.actors.size&&!this.session.physics.active.size)return false;
  if(g.kind==='loop'){
   for(const a of this.actors.values())if(matches(a,this.world,g)&&a.ride.progress>=1)return true;
   const landing=location(g,this.offset,1).addScaledVector(g.forward,.45);
   for(const a of this.actors.values())if(!matches(a,this.world,g)&&a.mesh.position.distanceTo(landing)<.51)return true;
   if(this.blockedExit(g,landing))return true;
   return false;
  }
  for(const [member,pose] of poses){
   const m=this.entry.meshes.get(member.id),bounds=m.geometry.boundingBox;
   if(!bounds)continue;
   this.matrix.compose(pose.position,pose.quaternion,m.scale);
   this.box.copy(bounds).applyMatrix4(this.matrix).translate(this.offset);
   const old=this.session.physics.colliders.get(this.world+'/'+member.id)?.box;
   if(old)this.box.union(old);
   for(const a of this.actors.values()){
    if(matches(a,this.world,g)){
     if(g.deck&&onDeck(g,this.offset,a.mesh.position)===null)return true;
     continue;
    }
    if(intersects(this.box,a.mesh.position))return true;
   }
   for(const row of this.session.physics.active.values()){
    const pos=row.body.translation();
    if(this.box.distanceToPoint(pos)<.13)return true;
   }
  }
  return false;
 }
 carry(g,previous,next){
  if(!g.deck&&g.kind!=='loop')return;
  for(const [id,a] of this.actors){
   if(!matches(a,this.world,g))continue;
   if(g.deck)a.mesh.position.y=location(g,this.offset,0).y;
   else{
    const t=a.ride.progress,progress=Math.min(1,t+((next-previous+1)%1)*2.4);
    a.ride.progress=progress;
    a.mesh.position.addScaledVector(g.forward,(progress-t)*2.8*g.scale);
    a.mesh.position.y=location(g,this.offset,progress).y;
    if(progress>=1)this.exit(id);
   }
  }
 }
 restore(id,ride){
  const a=this.actors.get(id),g=this.entry.mechanisms.groups.get(ride?.group);
  if(!a||!g||!this.groups.includes(g)||!Number.isFinite(ride.progress)||ride.progress<0||ride.progress>1||
     !this.alive(g)||this.world!==ride.world)return false;
  const t=onDeck(g,this.offset,a.mesh.position);
  if(t===null||Math.abs(t-ride.progress)>.02)return false;
  a.ride={world:this.world,group:g.id,progress:t};return true;
 }
 release(){
  for(const a of this.actors.values())if(a.ride?.world===this.world)a.ride=null;
  for(const slab of this.landings){slab.removeFromParent();slab.geometry.dispose();slab.material.dispose()}
  this.landings.length=0;
 }
}
function intersects(b,p,margin=0){
 return p.x+radius>b.min.x&&p.x-radius<b.max.x&&p.z+radius>b.min.z&&p.z-radius<b.max.z&&
  p.y+halfHeight-margin>b.min.y&&p.y-halfHeight+margin<b.max.y;
}
