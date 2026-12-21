import {DestructionParticles} from './destruction-particles.js';
// A distinct fixed GPU point pool; shared across regions registered with this instance.
// No additional rigid bodies, point lights, or fluid simulation.
export class FireVisuals{
 constructor(root){this.pool=new DestructionParticles(root,480);this.worlds=new Map();this.clock=0;this.peak=0;this.count=0}
 updateWorld(key,rows){if(this.worlds.has(key)||this.worlds.size<64)this.worlds.set(key,rows.slice(0,24))}
 removeWorld(key){this.worlds.delete(key)}
 tick(dt,view,{quality=0,pixelScale=550}={}){
  if(!Number.isFinite(dt)||dt<0||!view)return;
  this.pool.tick(dt,pixelScale);this.clock+=dt;if(this.clock<.20)return;this.clock=0;
  const q=Math.max(0,Math.min(3,quality|0)),cap=[12,8,5,3][q],radius=[55,42,30,20][q],density=[1,.75,.5,.35][q],limit=[480,320,200,120][q];
  const rows=[];
  for(const [world,list] of this.worlds)for(const r of list){
   if(!r.burning||!Array.isArray(r.point)||r.point.length!==3||!r.point.every(Number.isFinite)||!Number.isFinite(r.heat))continue;
   const d=Math.hypot(view.x-r.point[0],view.y-r.point[1],view.z-r.point[2]);if(d<=radius)rows.push({...r,d,key:world+'/'+r.id});
  }
  rows.sort((a,b)=>a.d-b.d||a.key.localeCompare(b.key));this.count=Math.min(cap,rows.length);this.peak=Math.max(this.peak,this.count);
  for(const r of rows.slice(0,cap)){
   const e={point:r.point,normal:[0,1,0],damage:Math.max(0,Math.min(1,r.heat))};
   for(const ch of [['flame',6,.82,1.8,.8,.5,0xff7925],['smoke',3,2.5,.75,.25,.9,0x67605b]]){
    const n=Math.min(limit-this.pool.active,Math.max(1,Math.round(ch[1]*density*e.damage)));if(n>0)this.pool.emit(e,ch,n);
   }
  }
 }
 get stats(){return {active:this.count,peak:this.peak,particles:this.pool.active,allocatedParticles:480}}
 dispose(){this.worlds.clear();this.pool.dispose()}
}
