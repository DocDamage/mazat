import * as T from 'three';
import {STRESS_MATERIALS} from './stress-model.js';
const vertexShader=`
varying vec3 wp;varying vec3 wn;
void main(){wp=(modelMatrix*vec4(position,1.0)).xyz;wn=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
const fragmentShader=`
uniform vec3 origin;uniform float severity;uniform int mode;
varying vec3 wp;varying vec3 wn;
vec2 hash2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float cracks(vec2 p){
 vec2 base=floor(p);float a=10.,b=10.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  vec2 c=base+vec2(float(x),float(y));float d=length(c+.15+.7*hash2(c)-p);
  if(d<a){b=a;a=d;}else{b=min(b,d);}
 }return b-a;
}
void main(){
 vec3 n=abs(wn);vec2 uv=n.x>n.y&&n.x>n.z?wp.zy:(n.y>n.z?wp.xz:wp.xy);
 vec2 coord=uv*(mode==2?8.:3.);if(mode==1)coord*=vec2(4.,.35);
 float extent=.18+severity*5., width=.012+severity*.06;
 if(length(wp-origin)>extent)discard;
 float mask=1.-smoothstep(extent*.75,extent,length(wp-origin));
 float line=(1.-smoothstep(width,width+.025,cracks(coord)))*mask;
 if(mode==3)line*=.45;if(line<.02)discard;
 gl_FragColor=vec4(mode==2?vec3(.77,.89,.91):vec3(.065,.045,.035),clamp(line*(.4+severity),0.,.94));
}`;
// Render-only overlays share immutable buffers. Register actual static module
// roots; update after host mesh swaps. Points are in world coordinates.
export class StressCrackDisplay{
 constructor(){this.roots=new Map();this.active=new Map()}
 register(id,root){this.remove(id);this.roots.set(id,root)}
 clear(id){
  const entry=this.active.get(id);if(!entry)return;
  for(const mesh of entry.overlays)mesh.removeFromParent();
  entry.material.dispose();this.active.delete(id);
 }
 remove(id){this.clear(id);this.roots.delete(id)}
 sync(runtime,camera,quality=0){
  const cap=[16,10,6,2][Math.max(0,Math.min(3,Math.trunc(quality)||0))],candidates=[];
  for(const [id,root] of this.roots){
   const h=runtime.health.get(id),max=runtime.maximum.get(id);
   if(!(h>0&&h<max*.965))continue;
   const d=root.getWorldPosition(new T.Vector3()).distanceToSquared(camera);
   if(d<900)candidates.push({id,root,severity:1-h/max,d});
  }
  candidates.sort((a,b)=>a.d-b.d||(a.id<b.id?-1:1));const keep=new Set();
  for(const c of candidates.slice(0,cap)){
   keep.add(c.id);const sources=[];
   c.root.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&!o.userData.mazatCrack&&o.geometry&&sources.length<2)sources.push(o)});
   let entry=this.active.get(c.id);
   if(!entry||sources.length!==entry.sources.length||sources.some((o,i)=>o!==entry.sources[i]||o.geometry!==entry.overlays[i].geometry)){
    this.clear(c.id);
    const material=new T.ShaderMaterial({vertexShader,fragmentShader,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{origin:{value:new T.Vector3()},severity:{value:0},mode:{value:0}}});
    const overlays=sources.map(o=>{const mesh=new T.Mesh(o.geometry,material);mesh.userData.mazatCrack=true;mesh.raycast=()=>{};mesh.castShadow=false;mesh.renderOrder=2;o.add(mesh);return mesh});
    entry={material,sources,overlays};this.active.set(c.id,entry);
   }
   const u=entry.material.uniforms;u.origin.value.fromArray(runtime.points.get(c.id));u.severity.value=c.severity;u.mode.value=STRESS_MATERIALS[runtime.kinds.get(c.id)].mode;
  }
  for(const id of this.active.keys())if(!keep.has(id))this.clear(id);
 }
 dispose(){for(const id of this.active.keys())this.clear(id);this.roots.clear()}
}
