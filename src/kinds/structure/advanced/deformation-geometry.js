import * as T from 'three';
import {facesFrom} from './live-cut.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const coord=(p,i)=>p.getComponent(i);
const interp=(a,b,t)=>({p:a.p.clone().lerp(b.p,t),n:a.n.clone().lerp(b.n,t).normalize(),uv:a.uv.clone().lerp(b.uv,t)});
function clip(poly,axis,limit,above){
 const out=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],x=coord(a.p,axis)-limit,y=coord(b.p,axis)-limit;
  const u=above?x>=-1e-7:x<=1e-7,v=above?y>=-1e-7:y<=1e-7;
  if(u)out.push(a);if(u!==v&&Math.abs(x-y)>1e-9)out.push(interp(a,b,clamp(x/(x-y),0,1)));
 }
 return out;
}
function frame(bounds,state){
 const size=bounds.getSize(new T.Vector3()),axis=[0,1,2].sort((a,b)=>coord(size,b)-coord(size,a))[0],a=new T.Vector3().setComponent(axis,1);
 let d=new T.Vector3(...state.direction);d.addScaledVector(a,-d.dot(a));
 if(d.lengthSq()<.001)d=axis===0?new T.Vector3(0,1,0):new T.Vector3(1,0,0);
 d.normalize();return {axis,a,d,side:a.clone().cross(d).normalize(),length:Math.max(.001,coord(size,axis)),start:coord(bounds.min,axis),center:bounds.getCenter(new T.Vector3()),size,state};
}
function warp(v,f,side=0){
 const s=f.state,t=clamp((coord(v.p,f.axis)-f.start)/f.length,0,1),amp=(s.elastic+s.plastic)*.19*f.length,b=s.buckle*.12*f.length;
 const shift=amp*Math.sin(Math.PI*t)+b*Math.sin(2*Math.PI*t),slope=(amp*Math.PI*Math.cos(Math.PI*t)+b*2*Math.PI*Math.cos(2*Math.PI*t))/f.length,scale=1-s.crush*.38;
 const p=v.p.clone().addScaledVector(f.d,shift).addScaledVector(f.a,-t*f.length*(1-scale));
 const n=v.n.clone().addScaledVector(f.a,(v.n.dot(f.a)-slope*v.n.dot(f.d))/scale-v.n.dot(f.a)).normalize();
 if(side&&s.tear>0){
  const u=clamp((v.p.clone().sub(f.center).dot(f.side)/Math.max(.001,f.size.dot(new T.Vector3(Math.abs(f.side.x),Math.abs(f.side.y),Math.abs(f.side.z)))*.5)+.45)/1.2,0,1);
  const mask=u*u*(3-2*u)*Math.max(0,1-Math.abs(t-.5)*4);
  p.addScaledVector(f.a,side*s.tear*.04*f.length*mask);
 }
 return {p,n,uv:v.uv};
}
function fan(out,poly,m){
 for(let i=1;i+1<poly.length;i++){
  const [a,b,c]=[poly[0],poly[i],poly[i+1]];
  if(b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).lengthSq()>1e-20)out.push({v:[a,b,c],m});
 }
}
function bands(faces,f,steps,budget,tear){
 const out=[];
 for(const face of faces){
  const ts=face.v.map(v=>(coord(v.p,f.axis)-f.start)/f.length*steps);
  const lo=clamp(Math.floor(Math.min(...ts)),0,steps-1),hi=clamp(Math.floor(Math.max(...ts)),0,steps-1);
  for(let i=lo;i<=hi;i++){
   let p=face.v;
   if(i>0)p=clip(p,f.axis,f.start+f.length*i/steps,true);
   if(p.length<3)continue;
   if(i<steps-1)p=clip(p,f.axis,f.start+f.length*(i+1)/steps,false);
   if(p.length<3)continue;
   fan(out,p.map(v=>warp(v,f,tear?(i<steps*.5?-1:1):0)),face.m);
   if(out.length>budget)return null;
  }
 }
 return out;
}
function build(faces){
 const pos=[],normal=[],uv=[],index=[],map=new Map(),groups=[];
 const by=new Map();
 for(const face of faces){if(!by.has(face.m))by.set(face.m,[]);by.get(face.m).push(face)}
 for(const [m,fs] of by){
  const start=index.length;
  for(const {v} of fs)for(const p of v){
   const values=[...p.p,...p.n,...p.uv],key=values.map(n=>Math.round(n*1e6)).join(',');
   let i=map.get(key);if(i===undefined){i=pos.length/3;map.set(key,i);pos.push(...p.p);normal.push(...p.n);uv.push(...p.uv)}
   index.push(i);
  }
  groups.push({start,count:index.length-start,materialIndex:m});
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
 for(const x of groups)g.addGroup(x.start,x.count,x.materialIndex);
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
export function deformGeometry(source,state,{budget=2800,steps=4}={}){
 const faces=facesFrom(source);if(faces.length>budget)return null;
 source.computeBoundingBox();const f=frame(source.boundingBox,state);
 let closed=null,visual=null;
 for(let n=steps;n>=2;n=Math.floor(n/2)){
  closed=bands(faces,f,n,budget,false);visual=state.tear>.025?bands(faces,f,n,budget,true):closed;
  if(closed?.length&&visual?.length)break;
 }
 if(!closed?.length||!visual?.length){closed=faces.map(x=>({m:x.m,v:x.v.map(v=>warp(v,f))}));visual=closed}
 return {closed:build(closed),visual:build(visual),triangles:visual.length,closedTriangles:closed.length};
}
