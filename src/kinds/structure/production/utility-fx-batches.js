// Two fixed buffers shared by every visible room. Positions are in world
// coordinates, including on rotated, elevated or translated placements.
import * as T from 'three';

const fluidVertex=`
attribute vec4 basin;
attribute vec4 footprint;
varying vec2 metric;
varying vec2 dims;
varying vec2 wake;
varying float water;
varying float top;
varying float jet;
void main(){
  dims=footprint.xy;
  metric=position.xz*dims;
  water=basin.w;
  wake=footprint.zw;
  jet=step(0.0,basin.w)*step(-100.0,wake.x);
  top=normal.y;
  vec3 p=basin.xyz+vec3(metric.x,(position.y+.5)*water,metric.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
}`;
const fluidFragment=`
uniform float clock;
varying vec2 metric;
varying vec2 dims;
varying vec2 wake;
varying float water;
varying float top;
varying float jet;
void main(){
  vec2 p=metric;
  float d=length(p-wake);
  float ring=jet*max(0.,1.-d*.54)*(.5+.5*cos(d*24.-clock*9.));
  float a=sin(p.x*3.1+p.y*2.7+clock*1.3);
  float b=cos(p.x*2.2-p.y*5.7+clock*1.9+a*.8);
  float caustic=max(0.,(a+b)*.5);
  caustic *= caustic; caustic *= caustic;
  vec2 wall=dims*.5-abs(p);
  float rim=1.-smoothstep(.0,.092,min(wall.x,wall.y));
  float depth=smoothstep(.0,.40,water);
  vec3 base=mix(vec3(.038,.39,.54),vec3(.007,.12,.22),depth);
  vec3 tint=base*(.72+.12*a+.10*b+.35*top);
  float shine=.24*caustic+.56*ring*ring+.23*rim;
  tint+=vec3(.45,.85,1.)*shine*max(0.,top);
  gl_FragColor=vec4(tint,min(.88,.32+.4*depth+shine*.56));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// A ribbon is projected in camera space. Halo discs face the camera, while
// light pools and splash rings stay parallel to their receiving surface.
const beamVertex=`
attribute vec4 originWidth;
attribute vec4 endStyle;
attribute vec4 ink;
varying vec2 xy;
varying vec4 tint;
varying float style;
void main(){
  xy=position.xy*2.;
  style=endStyle.w;
  tint=ink;
  vec4 a=viewMatrix*vec4(originWidth.xyz,1.);
  float r=originWidth.w;
  if(style<.5){
    vec4 b=viewMatrix*vec4(endStyle.xyz,1.);
    vec2 d=b.xy-a.xy;
    vec2 n=vec2(-d.y,d.x)*inversesqrt(max(.0000001,dot(d,d)));
    a=mix(a,b,xy.y*.5+.5);
    a.xy+=n*r*xy.x;
  }else if(style<1.5){
    // Move the luminous core just in front of its casing, without
    // enabling through-wall rendering or allocating any point lights.
    a.z+=min(.075,.16*r);
    a.xy+=xy*r;
  }else{
    a+=viewMatrix*vec4(xy.x*r,0.,xy.y*r,0.);
  }
  gl_Position=projectionMatrix*a;
}`;
const beamFragment=`
varying vec2 xy;
varying vec4 tint;
varying float style;
void main(){
  float d=dot(xy,xy);
  float shape;
  if(style<.5){
    shape=1.-abs(xy.x);
  }else if(style>2.5){
    shape=1.-smoothstep(0.,.38,abs(d-.61));
  }else{
    shape=max(0.,1.-d);
    shape*=shape;
    if(style<1.5)shape=shape*.45+max(0.,1.-d*12.);
  }
  gl_FragColor=vec4(tint.rgb,tint.a*shape);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function batch(root,name,source,fields,capacity,vertexShader,fragmentShader,additive){
 const g=new T.InstancedBufferGeometry().copy(source);
 source.dispose();
 const attrs=[];
 for(const key of fields){
  const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  g.setAttribute(key,attr.setUsage(T.DynamicDrawUsage));
  attrs.push(attr);
 }
 const material=new T.ShaderMaterial({
  uniforms:{clock:{value:0}},vertexShader,fragmentShader,transparent:true,depthWrite:false,
  side:additive?T.DoubleSide:T.FrontSide,forceSinglePass:true,
  blending:additive?T.AdditiveBlending:T.NormalBlending
 });
 const mesh=new T.Mesh(g,material);
 mesh.name=name;
 mesh.userData.renderOnly=true;
 mesh.frustumCulled=false;
 mesh.raycast=()=>{};
 mesh.matrixAutoUpdate=false;
 mesh.visible=false;
 mesh.renderOrder=additive?3:2;
 g.instanceCount=0;
 root.add(mesh);
 return {
  mesh,attrs,capacity,count:0,
  flush(time){
   if(g.instanceCount!==this.count)g.instanceCount=this.count;
   mesh.visible=this.count>0;
   material.uniforms.clock.value=time;
   if(!this.count)return;
   for(const a of attrs){
    a.clearUpdateRanges();
    a.addUpdateRange(0,this.count*4);
    a.needsUpdate=true;
   }
  },
  dispose(){mesh.removeFromParent();g.dispose();material.dispose()}
 };
}
export function makeFloods(root){
 return batch(root,'utility_water',new T.BoxGeometry(1,1,1),
  ['basin','footprint'],256,fluidVertex,fluidFragment,false);
}
export function makeBeams(root){
 return batch(root,'utility_light_and_spray',new T.PlaneGeometry(1,1),
  ['originWidth','endStyle','ink'],1024,beamVertex,beamFragment,true);
}
