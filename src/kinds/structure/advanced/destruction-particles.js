import * as T from 'three';
const vert=`
uniform float clock;
uniform float pixelScale;
attribute vec3 velocity;
attribute vec4 motion;
attribute vec4 lifeColor;
attribute vec3 tint;
varying vec3 vColor;
varying float vAlpha;
varying float vType;
void main(){
 float age=clock-motion.x,life=motion.y;
 float aliveMask=step(0.0,age)*(1.0-step(life,age))*step(.001,life);
 float t=clamp(age/max(.001,life),0.0,1.0);
 vec3 p=position+velocity*max(age,0.0)+vec3(0.0,.5*motion.z*age*age,0.0);
 vec4 view=modelViewMatrix*vec4(p,1.0);
 float cloud=1.0-step(1.5,lifeColor.x);
 float size=motion.w*mix(1.0,.35+1.5*t,cloud);
 if(lifeColor.x>3.5)size*=.55+sin(t*3.14159)*.65;
 gl_Position=projectionMatrix*view;
 gl_PointSize=clamp(size*pixelScale/max(.1,-view.z),1.0,96.0)*aliveMask;
 if(aliveMask<.5 || view.z>=0.0){gl_Position=vec4(2.0,2.0,2.0,1.0);gl_PointSize=1.0;}
 vColor=tint;vType=lifeColor.x;
 vAlpha=aliveMask*(1.0-t)*mix(1.0,min(1.0,t*12.0),cloud)*lifeColor.y;
}
`;
const frag=`
varying vec3 vColor;varying float vAlpha;varying float vType;
void main(){
 vec2 p=gl_PointCoord*2.0-1.0;
 float radial=max(0.0,1.0-dot(p,p));
 float cloud=pow(radial,1.7)*(.86+.14*sin(p.x*14.0+p.y*9.0)*cos(p.y*19.0-p.x*10.0));
 float chip=1.0-smoothstep(.64,.88,abs(p.x)+abs(p.y)*.72);
 float spark=pow(max(0.0,1.0-abs(p.x)*2.8),2.0)*max(0.0,1.0-abs(p.y));
 float flame=pow(max(0.0,1.0-p.x*p.x*1.8-p.y*p.y*.75),1.4);
 float alpha=vAlpha*(vType<1.5?cloud:(vType<2.5?chip:(vType<3.5?spark:flame)));
 if(alpha<.008)discard;
 gl_FragColor=vec4(vColor,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
// Fixed geometry, shader-integrated trajectories. Only burst insertion uploads data.
export class DestructionParticles{
 constructor(root,capacity=768){
  if(!root?.isObject3D||!Number.isInteger(capacity)||capacity<1||capacity>768)throw Error('Invalid particle pool');
  this.capacity=capacity;this.until=new Float64Array(capacity);this.clock=0;this.cursor=0;
  this.g=new T.BufferGeometry();
  for(const [k,size] of Object.entries({position:3,velocity:3,motion:4,lifeColor:4,tint:3}))this.g.setAttribute(k,new T.BufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage));
  this.mat=new T.ShaderMaterial({uniforms:{clock:{value:0},pixelScale:{value:550}},vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false});
  this.mesh=new T.Points(this.g,this.mat);this.mesh.frustumCulled=false;this.mesh.visible=false;root.add(this.mesh);
 }
 get active(){let n=0;for(const v of this.until)if(v>this.clock)n++;return n}
 emit(event,ch,count){
  const [type,,lifetime,speed,gravity,size,color]=ch;
  const normal=new T.Vector3(...event.normal).normalize();if(normal.lengthSq()<.01)normal.set(0,1,0);
  const c=new T.Color(color),a=this.g.attributes;let emitted=0;
  for(let scan=0;scan<this.capacity&&emitted<count;scan++){
   const i=this.cursor;this.cursor=(this.cursor+1)%this.capacity;if(this.until[i]>this.clock)continue;
   const dir=new T.Vector3(Math.random()*2-1,Math.random()*2-1,Math.random()*2-1).normalize().addScaledVector(normal,.8).normalize();
   const v=dir.multiplyScalar(speed*(.25+Math.random()*.75)*(.65+event.damage*.65));
   const life=lifetime*(.75+Math.random()*.25),s=size*(.55+Math.random()*.9);
   a.position.setXYZ(i,...event.point);a.velocity.setXYZ(i,v.x,v.y,v.z);a.motion.setXYZW(i,this.clock,life,gravity,s);
   a.lifeColor.setXYZW(i,type==='dust'?0:type==='smoke'?1:type==='chips'?2:type==='flame'?4:3,type==='smoke'?.32:type==='dust'?.55:1,0,0);a.tint.setXYZ(i,c.r,c.g,c.b);
   this.until[i]=this.clock+life;emitted++;
  }
  if(emitted){for(const attr of Object.values(a))attr.needsUpdate=true;this.mesh.visible=true}
  return emitted;
 }
 tick(dt,pixelScale=550){this.clock+=dt;this.mat.uniforms.clock.value=this.clock;this.mat.uniforms.pixelScale.value=pixelScale;this.mesh.visible=this.active>0}
 dispose(){this.mesh.removeFromParent();this.g.dispose();this.mat.dispose()}
}
