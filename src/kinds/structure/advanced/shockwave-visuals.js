import * as T from 'three';
// One reusable 32-segment ring and low-poly flash per slot, no physics/shadows.
export class ShockwaveVisuals{
 constructor(root,{audio=null,view=null}={}){
  this.audio=audio;this.view=view;this.slots=[];this.peak=0;this.bursts=0;this.root=root;
  this.ringGeometry=new T.RingGeometry(.78,1,32);this.flashGeometry=new T.SphereGeometry(.5,12,6);
  for(let i=0;i<8;i++){
   const ring=new T.Mesh(this.ringGeometry,new T.MeshBasicMaterial({color:0xa5d8ff,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}));
   ring.rotation.x=-Math.PI*.5;ring.visible=false;
   const flash=new T.Mesh(this.flashGeometry,new T.MeshBasicMaterial({color:0xffa03d,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));flash.visible=false;
   root.add(ring,flash);this.slots.push({ring,flash,age:1,radius:0,strength:0});
  }
 }
 burst(e,q=0){
  q=Math.max(0,Math.min(3,q|0));const v=this.view?.();if(v&&Math.hypot(v.x-e.origin[0],v.y-e.origin[1],v.z-e.origin[2])>[60,45,32,22][q])return;const active=this.slots.filter(s=>s.age<.55).length;
  if(active<[8,6,4,2][q]){
   const s=this.slots.find(s=>s.age>=.55);if(s){s.age=0;s.radius=e.radius;s.strength=e.strength;s.ring.position.fromArray(e.origin);s.flash.position.fromArray(e.origin);s.ring.scale.setScalar(.05);s.flash.scale.setScalar(.25);s.ring.visible=true;s.flash.visible=true;this.bursts++;this.peak=Math.max(this.peak,active+1)}
  }
  this.audio?.play({kind:'shockwave',point:e.origin,damage:e.strength},[4,3,2,1][q]);
 }
 tick(dt){
  for(const s of this.slots){
   if(s.age>=.55)continue;s.age+=dt;
   s.ring.scale.setScalar(Math.max(.05,s.radius*Math.min(1,s.age/.35)));s.ring.material.opacity=Math.max(0,1-s.age/.55)*s.strength*.7;
   s.flash.scale.setScalar(.25+s.radius*.16*Math.min(1,s.age/.12));s.flash.material.opacity=Math.max(0,1-s.age/.15)*s.strength*.75;
   s.ring.visible=s.age<.55;s.flash.visible=s.age<.15;
  }
 }
 dispose(){for(const s of this.slots){s.ring.removeFromParent();s.flash.removeFromParent();s.ring.material.dispose();s.flash.material.dispose()}this.ringGeometry.dispose();this.flashGeometry.dispose()}
}
