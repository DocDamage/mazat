import {Vector3} from 'three';
import {makeFloods,makeBeams} from './utility-fx-batches.js';

// No rigid bodies, shadow lights, textures or timers per floor. All graphical
// state comes from the solver. Repair, restore and isolation take effect on the
// next draw without relying on a second sequence of damage events.
const budgets=[1024,768,480,272],density=[1,.76,.53,.32];
const none=Object.freeze([]);
const fract=x=>x-Math.floor(x);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sprayColor=[.27,.73,1],sparkColor=[.37,.68,1],warm=[1,.66,.26],cool=[.39,.7,1];
const ribbon=0,halo=1,spot=2,ring=3;
export class UtilityVisuals{
 constructor(session){
  this.session=session;
  this.floods=makeFloods(session.group);
  this.beams=makeBeams(session.group);
  this.clock=0;
  this.closed=false;
  this.source=new Vector3();
  this.center=new Vector3();
  this.wake=new Vector3();
  this.lampCount=0;
 }
 get stats(){
  return {surfaces:this.floods.count,quads:this.beams.count,lamps:this.lampCount,
   draws:Number(this.floods.mesh.visible)+Number(this.beams.mesh.visible)};
 }
 // A fractured source may have disappeared. The immutable solid retains
 // its transform, so spray still issues from the break, including during LOD.
 anchor(refs,damage=false){
  if(!refs?.length)return null;
  let mesh=null,lowest=Infinity;
  for(const ref of refs){
   const e=this.session.rooms.get(ref.key),m=e?.meshes.get(ref.id);
   if(!m||!e.room.group.visible)continue;
   const hp=(e.rt.health.get(ref.id)??0)/(e.rt.maximum.get(ref.id)||1);
   if(damage?hp<lowest:hp>0&&m.visible){
    mesh=m;lowest=hp;
    if(!damage||!hp)break;
   }
  }
  if(mesh)mesh.getWorldPosition(this.source);
  return mesh;
 }
 visible(z){
  if(z.roles.deck?.length){
   for(const ref of z.roles.deck)if(this.session.rooms.get(ref.key)?.room.group.visible)return true;
   return false;
  }
  for(const key in z.roles)for(const ref of z.roles[key]){
   if(this.session.rooms.get(ref.key)?.room.group.visible)return true;
  }
  return false;
 }
 add(x,y,z,u,v,w,width,style,color,opacity){
  const b=this.beams;
  if(b.count>=this.limit)return;
  const i=b.count++;
  b.attrs[0].setXYZW(i,x,y,z,width);
  b.attrs[1].setXYZW(i,u,v,w,style);
  b.attrs[2].setXYZW(i,color[0],color[1],color[2],opacity);
 }
 glow(x,y,z,r,style,color,opacity){this.add(x,y,z,0,0,0,r,style,color,opacity)}
 lamps(zone){
  if(!zone.lit||!zone.powered)return;
  let emitted=0;
  for(const ref of zone.roles.lamp??none){
   const e=this.session.rooms.get(ref.key),m=e?.meshes.get(ref.id);
   if(e?.authored===false||!m?.visible||!e.room.group.visible||!(e.rt.health.get(ref.id)>0))continue;
   m.getWorldPosition(this.source);
   const {x,y,z}=this.source;
   const front=this.center.z>z?1:-1;
   const d=m.userData.size??[.1,.1,.1];
   const tint=zone.backup?cool:warm;
   const side=d[2]<d[1];
   this.glow(x,y-(side?0:d[1]*.5+.008),z+(side?front*(d[2]*.5+.012):0),
    clamp(d[0]*.79,.41,1.16),halo,tint,.89);
   if(!emitted&&this.supported){
    const radius=Math.min(y-this.level,...zone.size)*.94;
    if(radius>.06)this.glow(x,this.level,z,radius,spot,tint,.18);
   }
   this.lampCount++;
   if(++emitted>=3)break;
  }
 }
 arc(zone){
  const roles=zone.roles;
  const wire=roles.wire, panel=roles.panel;
  // Prefer the damaged electrical part. Water shorts and overloads originate
  // at the panel even when all connections are still physically intact.
  let electrical=panel;
  if(wire)for(const ref of wire){
   const e=this.session.rooms.get(ref.key);
   if(e&&e.rt.health.get(ref.id)<.8*e.rt.maximum.get(ref.id)){electrical=wire;break}
  }
  if(!this.anchor(electrical,true)&&!this.anchor(wire,true)&&!this.anchor(roles.load,true))return;
  const {x,y,z}=this.source,t=Math.floor(this.clock*22)+this.seed;
  const dir=Math.atan2(this.center.z-z,this.center.x-x),dx=Math.cos(dir),dz=Math.sin(dir);
  const xx=x+.12*dx,zz=z+.12*dz;
  this.glow(xx,y,zz,.52,halo,sparkColor,.76+.22*Math.cos(t*2.8));
  let a=xx,b=y,c=zz;
  const n=Math.min(Math.ceil(this.detail*5)+3,Math.max(2,this.limit-this.beams.count));
  for(let i=1;i<=n;i++){
   const f=i/n,jitter=.125*Math.cos(t*31+i*41)*Math.sin(f*Math.PI);
   const u=xx+f*.38*dx-jitter*dz,v=y-.34*f+.09*Math.sin(t+i*7),w=zz+f*.38*dz+jitter*dx;
   this.add(a,b,c,u,v,w,.036,ribbon,sparkColor,1);
   a=u;b=v;c=w;
  }
  for(let i=0;i<Math.ceil(this.detail*7)&&this.beams.count<this.limit;i++){
   const f=fract(this.clock*3+i*.618),r=f*.44,theta=dir+Math.sin(27*i)*1.2;
   const u=xx+r*Math.cos(theta),w=zz+r*Math.sin(theta),v=y+.19*f-.94*f*f;
   this.add(u,v,w,u-.065*Math.cos(theta),v+.18*f,w-.065*Math.sin(theta),.018,ribbon,warm,1-f);
  }
 }
 jet(zone,tap){
  const {x,y,z}=this.source,s=Math.max(.01,y-this.level);
  const dx=this.center.x-x,dz=this.center.z-z;
  const pressure=clamp(zone.pressure,0,1),theta=Math.atan2(dz,dx);
  const range=tap?.08:Math.min(1.9*pressure+.3,.43*Math.min(...zone.size));
  const spread=tap?0:.44*pressure,bend=tap?0:Math.min(.45,pressure*.57);
  const n=Math.min(Math.ceil((tap?3:9)*this.detail)+2,Math.max(2,this.limit-this.beams.count));
  const wx=x+range*Math.cos(theta),wz=z+range*Math.sin(theta);
  let a=x,b=y,c=z;
  for(let i=1;i<=n;i++){
   const f=i/n;
   const u=x+(wx-x)*f,v=y-s*f*f+bend*4*f*(1-f),w=z+(wz-z)*f;
   this.add(a,b,c,u,v,w,(tap?.023:.043+.028*f)*(.5+.5*pressure),ribbon,sprayColor,.68);
   a=u;b=v;c=w;
  }
  this.wake.set(wx,this.level,wz);
  if(!tap){
   const count=Math.ceil(21*this.detail);
   for(let i=0;i<count&&this.beams.count<this.limit;i++){
    const f=fract(this.clock*(1.28+.13*Math.sin(i))+i*.618+this.seed);
    const angle=theta+Math.sin(i*81)*spread;
    const reach=range*(.76+.33*Math.cos(i*55)),vx=reach*Math.cos(angle),vz=reach*Math.sin(angle);
    const h=bend*(1.5+2*Math.sin(i*35)),v=y-s*f*f+h*f*(1-f);
    const u=x+vx*f,w=z+vz*f;
    this.add(u,v,w,u-.038*vx,v+.038*(2*s*f-h*(1-2*f)),w-.038*vz,.018,ribbon,sprayColor,.73);
   }
  }
  if(this.supported){
   const phase=fract(this.clock*2.5);
   this.glow(wx,this.level,wz,(tap?.16:.43)*(.44+phase),ring,sprayColor,.43*(1-phase));
  }
 }
 sprinkler(zone){
  const {x,y,z}=this.source,s=Math.max(.01,y-this.level);
  const n=Math.ceil(52*this.detail),spread=Math.min(2.3,s*.9)*Math.sqrt(clamp(zone.pressure,0,1));
  const w=zone.size[0]*.498,d=zone.size[1]*.498;
  for(let i=0;i<n&&this.beams.count<this.limit;i++){
   const t=i*2.4+this.seed+this.clock*.75;
   const f=fract(this.clock*(1.3+.2*Math.cos(i*9))+i*.618);
   const r=spread*(.72+.26*Math.cos(i*47)),u=r*Math.cos(t),v=r*Math.sin(t);
   const a=x+f*u,b=y-s*f*(.34+.66*f),c=z+f*v;
   if(Math.abs(a-this.center.x)>w||Math.abs(c-this.center.z)>d)continue;
   this.add(a,b,c,a-u*.051,b+.051*s*(.34+1.32*f),c-v*.051,.017,ribbon,sprayColor,.66);
  }
  this.wake.set(x,this.level,z);
 }
 tick(dt,quality=0,view=null){
  if(this.closed||!Number.isFinite(dt)||dt<0)return;
  this.clock=(this.clock+dt)%600;
  this.lampCount=this.beams.count=this.floods.count=0;
  const q=clamp(quality|0,0,3),zones=this.session.network.zones;
  const cap=budgets[q];
  // Reserve space for every active floor, including the last floor of a
  // 20-storey tower. A single incident can still use the full detail level.
  let active=0,lamps=0;
  for(const z of zones.values()){
   if(z.lit&&z.powered&&z.roles.lamp?.length)lamps+=1+Math.min(3,z.roles.lamp.length);
   if(z.arcing)active++;
   if(z.pressure>0)active+=Number(!!z.leaking)+Number(!!z.spraying)+Number(!!z.tapOpen);
  }
  const share=Math.max(3,Math.floor((cap-lamps)/Math.max(1,active)));
  let index=0;
  for(const z of zones.values()){
   if(!this.visible(z))continue;
   this.seed=(++index)*.371;
   this.center.fromArray(z.center);
   this.level=this.center.y+Math.max(0,z.depth)+.009;
   this.supported=!z.roles.deck?.length||!!this.anchor(z.roles.deck);
   const distance=view?this.center.distanceToSquared(view):0;
   this.detail=density[q]*(distance>2500?.35:distance>625?.65:1);
   this.limit=cap;
   this.wake.set(-10000,0,0);
   this.lamps(z);
   if(z.arcing){
    this.limit=Math.min(cap,this.beams.count+share);
    this.arc(z);
   }
   if(z.pressure>0){
    if(z.spraying&&this.anchor(z.roles.sprinkler)){
     this.limit=Math.min(cap,this.beams.count+share);
     this.sprinkler(z);
    }
    if(z.tapOpen&&this.anchor(z.roles.tap)){
     this.limit=Math.min(cap,this.beams.count+share);
     this.jet(z,true);
    }
    if(z.leaking&&this.anchor(z.roles.pipe,true)){
     this.limit=Math.min(cap,this.beams.count+share);
     this.jet(z,false);
    }
   }
   if(this.supported&&z.depth>.0001&&this.floods.count<this.floods.capacity){
    const i=this.floods.count++,attrs=this.floods.attrs;
    attrs[0].setXYZW(i,this.center.x,this.center.y+.003,this.center.z,z.depth);
    attrs[1].setXYZW(i,z.size[0],z.size[1],this.wake.x-this.center.x,this.wake.z-this.center.z);
   }
  }
  this.floods.flush(this.clock);this.beams.flush(this.clock);
 }
 dispose(){
  if(this.closed)return;this.closed=true;
  this.floods.dispose();this.beams.dispose();
 }
}
