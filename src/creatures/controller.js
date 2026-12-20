import {add,sub,mul,len,damp,clamp,finite,vec} from './core.js';
import {orientation,identity,rotate} from './quaternion.js';
import {stepFlight,startManeuver} from './flight-maneuvers.js';
import {validateManifest} from './manifest.js';
import {arena} from './world.js';
export class CreatureController {
 constructor(manifest,world=arena(),position=[0,0,0]){
   this.manifest=validateManifest(manifest);this.world=world;
   this.state={position:vec(position),velocity:[0,0,0],rotation:identity(),heading:0,pitch:0,bank:0,speed:0,
     mode:manifest.capabilities.ground?'ground':manifest.capabilities.swim?'swim':'flight',phase:0,elapsed:0,stall:false,maneuver:null};
   this.events=[];this.stamina=1;
 }
 transition(mode,event=mode){const s=this.state;if(s.mode!==mode){s.mode=mode;s.elapsed=0;s.maneuver=null;this.events.push(event)}}
 step(dt,input={}){
   finite(dt,.00001,.1);
   const s=this.state,c=this.manifest.config,k=this.manifest.capabilities,w=this.world;
   this.lastImpact=null;
   const throttle=clamp(finite(input.throttle??0),0,1),turn=clamp(finite(input.turn??0),-1,1),pitch=clamp(finite(input.pitch??0),-1,1);
   const floor=w.groundHeight(s.position),water=w.waterHeight(s.position);
   const depth=water===null?-Infinity:water-s.position[1];
   s.elapsed+=dt;
   if(k.swim&&depth>.25&&s.mode!=='swim'&&s.mode!=='takeoff')this.transition('swim','splash');
   if(s.mode==='swim'&&input.takeoff&&k.flight&&depth<.55){this.transition('takeoff');s.velocity[1]=3}
   if(s.mode==='ground'){
     s.heading+=turn*c.turnSpeed*dt; s.rotation=orientation(s.heading);
     const goal=throttle*(input.run?c.runSpeed:c.walkSpeed);
     s.speed+=clamp(goal-s.speed,-c.acceleration*dt,c.acceleration*dt);
     s.velocity=rotate(s.rotation,[0,0,s.speed]);
     if(input.takeoff&&k.flight){this.transition('takeoff');s.velocity[1]=3}
     else if(input.jump){this.transition('fall','jump');s.velocity[1]=5}
   } else if(s.mode==='takeoff'){
     s.speed=Math.min(c.flightSpeed,s.speed+c.acceleration*dt);
     s.velocity=rotate(orientation(s.heading,.25),[0,0,s.speed]);s.velocity[1]+=3;
     s.rotation=orientation(s.heading,.25);
     if(s.speed>=c.takeoffSpeed&&s.position[1]-floor>1){this.transition('flight')}
   } else if(s.mode==='flight'){
     if(input.maneuver)startManeuver(s,input.maneuver,s.position[1]-Math.max(floor,water??floor));
     if(input.land){this.transition('landing');s.maneuver=null}
     else stepFlight(s,input,dt,c);
   } else if(s.mode==='landing'){
     s.heading+=turn*c.turnSpeed*.5*dt;s.rotation=orientation(s.heading,-.16);
     s.speed=damp(s.speed,c.walkSpeed,2,dt);
     s.velocity=rotate(s.rotation,[0,0,s.speed]);s.velocity[1]=-Math.min(4,Math.max(.7,s.position[1]-floor));
     if(input.takeoff)this.transition('flight','abortLanding');
   } else if(s.mode==='fall'){
     s.velocity[1]-=9.81*dt;
   } else if(s.mode==='swim'){
     s.heading+=turn*c.turnSpeed*dt; s.pitch=damp(s.pitch,pitch*.65,3,dt);s.rotation=orientation(s.heading,s.pitch);
     s.speed=damp(s.speed,throttle*c.swimSpeed,2.5,dt);
     let wanted=rotate(s.rotation,[0,0,s.speed]);
     if(water!==null&&Math.abs(pitch)<.1)wanted[1]+=clamp((water-.15-s.position[1])*1.5,-2,2);
     if(input.dive)wanted[1]=-Math.max(1,s.speed*.65);
     if(input.ascend)wanted[1]=Math.max(1,s.speed*.65);
     if(water!==null&&s.position[1]>=water&&wanted[1]>0)wanted[1]=0;
     s.velocity=s.velocity.map((v,i)=>damp(v,wanted[i],3,dt));
   }
   const old=s.position, incoming=[...s.velocity], oldMode=s.mode, proposed=add(old,mul(s.velocity,dt)), result=w.move(old,proposed,c.radius);
   const floorAt=Math.max(w.groundHeight(proposed),result.support?.height??-Infinity),waterAt=w.waterHeight(proposed);
   if(result.blocked&&len(incoming)>1)this.lastImpact={type:'wall',speed:len(incoming),relativeSpeed:len(incoming),velocity:incoming,normal:[-Math.sign(incoming[0]),0,-Math.sign(incoming[2])]};
   else if(waterAt!==null&&old[1]>waterAt+.1&&proposed[1]<=waterAt+.1&&incoming[1]<-2)this.lastImpact={type:'water',speed:-incoming[1],velocity:incoming,normal:[0,1,0]};
   else if(['fall','landing','flight'].includes(oldMode)&&old[1]>floorAt+.001&&proposed[1]<=floorAt&&incoming[1]<-1)this.lastImpact={type:'ground',speed:-incoming[1],velocity:incoming,normal:[0,1,0]};
   s.position=vec(result.position);s.velocity=mul(sub(s.position,old),1/dt);
   if(result.blocked){s.maneuver=null;s.speed=0;this.events.push('blocked');if(s.mode==='takeoff')this.transition('fall')}
   const nextFloor=w.groundHeight(s.position),nextWater=w.waterHeight(s.position);
   if(s.mode==='ground'&&s.position[1]>nextFloor+.18)this.transition('fall','leftSupport');
   if(k.swim&&nextWater!==null&&nextWater-s.position[1]>.25&&s.mode!=='takeoff')this.transition('swim','splash');
   else if(s.position[1]<=nextFloor+.001&&['fall','landing','flight'].includes(s.mode)){
     if(k.ground){this.transition('ground','touchdown');s.pitch=s.bank=0;s.speed=Math.hypot(s.velocity[0],s.velocity[2])}
     else if(k.swim&&nextWater!==null)this.transition('swim');
     else {this.transition('ground','forcedLanding');s.speed=0}
   }
   if(s.mode==='swim'&&k.ground&&nextWater===null&&s.position[1]<=nextFloor+.05)this.transition('ground','shore');
   s.phase=(s.phase+dt*Math.max(.1,s.speed)/Math.max(.6,c.walkSpeed))%1;
   this.stamina=clamp(this.stamina+dt*(s.mode==='flight'&&throttle>.8?-.025:.05),0,1);
   return s;
 }
 clip(){
   const s=this.state,c=this.manifest.config,k=this.manifest.capabilities;
   if(s.mode==='ground')return !k.ground?'idle':s.speed<.15?'idle':s.speed<=c.walkSpeed?'walk':s.speed<c.runSpeed*.75?'trot':'gallop';
   if(s.mode==='takeoff')return 'takeoff';
   if(s.mode==='landing')return 'land';
   if(s.mode==='fall')return k.ground?'jump':'glide';
   if(s.mode==='flight')return s.maneuver?.name??(s.stall?'recover':s.pitch<-.35?'dive':s.bank<-.3?'bankRight':s.bank>.3?'bankLeft':s.speed>c.stallSpeed*1.75?'glide':'flap');
   const surface=(this.world.waterHeight(s.position)??s.position[1])-s.position[1]<.45;
   if(s.velocity[1]<-.5)return 'swimDive';if(s.velocity[1]>.5)return 'swimAscend';
   return surface?(s.speed<.2?'surfaceIdle':'surfaceSwim'):(s.speed<.2?'submergedIdle':'submergedSwim');
 }
 drainEvents(){return this.events.splice(0)}
}
