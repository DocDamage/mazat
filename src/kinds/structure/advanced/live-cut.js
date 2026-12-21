import * as T from 'three';
const EPS=1e-5;
const key=p=>p.toArray().map(x=>Math.round(x/EPS)).join(',');
const triangle=(a,b,c,m)=>({v:[a,b,c],m});
const vertex=(p,n,uv)=>({p,n,uv});
const lerp=(a,b,t)=>vertex(a.p.clone().lerp(b.p,t),a.n.clone().lerp(b.n,t).normalize(),a.uv.clone().lerp(b.uv,t));
function fan(out,poly,m){
 for(let i=1;i+1<poly.length;i++){
  const [a,b,c]=[poly[0],poly[i],poly[i+1]];
  if(b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).lengthSq()>EPS**4)out.push(triangle(a,b,c,m));
 }
}
export function volume(faces){
 return faces.reduce((s,{v:[a,b,c]})=>s+a.p.dot(b.p.clone().cross(c.p))/6,0);
}
export function closed(faces){
 const edges=new Map();
 for(const {v} of faces)for(let i=0;i<3;i++){
  const a=key(v[i].p),b=key(v[(i+1)%3].p);
  if(a===b)return false;
  const [k,d]=a<b?[a+'|'+b,1]:[b+'|'+a,-1];
  const [count,wind]=edges.get(k)??[0,0];edges.set(k,[count+1,wind+d]);
 }
 return [...edges.values()].every(([c,d])=>c===2&&d===0);
}
export function facesFrom(geometry,matrix=new T.Matrix4()){
 const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),ix=geometry.index;
 if(!p||!n||p.count>1e6)throw Error('Position and normal attributes required');
 const normalMatrix=new T.Matrix3().getNormalMatrix(matrix),count=ix?.count??p.count,faces=[];
 if(count%3)throw Error('Triangle geometry required');
 const groups=geometry.groups.length?geometry.groups:[{start:0,count,materialIndex:0}];
 for(const g of groups){
  if(g.start%3||g.count%3||g.start<0||g.start+g.count>count)throw Error('Invalid geometry group');
  for(let i=g.start;i<g.start+g.count;i+=3){
   const v=[0,1,2].map(j=>{
    const k=ix?ix.getX(i+j):i+j;
    return vertex(new T.Vector3().fromBufferAttribute(p,k).applyMatrix4(matrix),new T.Vector3().fromBufferAttribute(n,k).applyNormalMatrix(normalMatrix),uv?new T.Vector2().fromBufferAttribute(uv,k):new T.Vector2());
   });
   if(v.some(a=>![...a.p,...a.n,...a.uv].every(Number.isFinite)))throw Error('Nonfinite mesh');
   if(matrix.determinant()<0)v.reverse();
   faces.push({v,m:g.materialIndex??0});
  }
 }
 return faces;
}
function cap(segments,o,u,v){
 const points=new Map(),links=new Map(),edges=[];
 for(const seg of segments){
  const pair=seg.map(p=>{const d=p.clone().sub(o),q=new T.Vector2(d.dot(u),d.dot(v));const k=key(new T.Vector3(q.x,q.y,0));points.set(k,q);return k});
  if(pair[0]===pair[1])continue;
  for(let i=0;i<2;i++){if(!links.has(pair[i]))links.set(pair[i],[]);links.get(pair[i]).push(pair[1-i])}
  edges.push(pair.map(k=>points.get(k)));
 }
 const seen=new Set(),loops=[];
 if([...links.values()].every(a=>a.length===2)){
  for(const k of links.keys()){
   if(seen.has(k))continue;
   const loop=[];let at=k,last=k;
   while(!seen.has(at)){seen.add(at);loop.push(points.get(at));const next=links.get(at).find(x=>x!==last);last=at;at=next}
   if(at!==k||loop.length<3)return [];
   loops.push(loop);
  }
  // Earcut triangulates polygon holes. Classify by nesting depth.
  const contains=(poly,p)=>{let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((poly[i].y>p.y)!==(poly[j].y>p.y)&&p.x<(poly[j].x-poly[i].x)*(p.y-poly[i].y)/(poly[j].y-poly[i].y)+poly[i].x)inside=!inside;return inside};
  const depths=loops.map((p,i)=>loops.filter((q,j)=>i!==j&&contains(q,p[0])).length);
  const out=[];
  for(let i=0;i<loops.length;i++)if(depths[i]%2===0){
   const outer=loops[i],holes=loops.filter((q,j)=>depths[j]===depths[i]+1&&contains(outer,q[0]));
   const all=[...outer,...holes.flat()];
   for(const ix of T.ShapeUtils.triangulateShape(outer.slice(),holes.map(x=>x.slice())))out.push(ix.map(k=>all[k]));
  }
  if(out.length)return out;
 }
 // Bounded fallback for cap T-junctions from previous cuts.
 if(edges.length>256)return [];
 const xs=[...points.values()].map(p=>p.x).sort((a,b)=>a-b),out=[];
 const y=([a,b],x)=>a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);
 for(let i=0;i+1<xs.length;i++){
  const a=xs[i],b=xs[i+1],mid=(a+b)/2;
  if(b-a<EPS*.1)continue;
  const hit=edges.filter(([p,q])=>mid>Math.min(p.x,q.x)&&mid<Math.max(p.x,q.x)).sort((e,f)=>y(e,mid)-y(f,mid));
  if(hit.length%2)return [];
  for(let j=0;j<hit.length;j+=2){
   const p=new T.Vector2(a,y(hit[j],a)),q=new T.Vector2(b,y(hit[j],b)),r=new T.Vector2(b,y(hit[j+1],b)),s=new T.Vector2(a,y(hit[j+1],a));
   if(Math.abs(q.clone().sub(p).cross(r.clone().sub(p)))>EPS**2)out.push([p,q,r]);
   if(Math.abs(r.clone().sub(p).cross(s.clone().sub(p)))>EPS**2)out.push([p,r,s]);
  }
 }
 return out;
}
export function split(faces,o,n,core,mask){
 const left=[],right=[],segments=[];
 for(let k=0;k<faces.length;k++){
  const f=faces[k],{v,m}=f;
  if(mask?.length===faces.length){if(mask[k]===1){left.push(f);continue}if(mask[k]===-1){right.push(f);continue}}
  const dist=v.map(({p})=>(p.x-o.x)*n.x+(p.y-o.y)*n.y+(p.z-o.z)*n.z);
  if(dist.some(d=>Math.abs(d)<EPS))return null;
  if(dist.every(d=>d>0)){left.push(f);continue}
  if(dist.every(d=>d<0)){right.push(f);continue}
  const a=[],b=[],pts=[];
  for(let i=0;i<3;i++){
   const p=v[i],q=v[(i+1)%3],d=dist[i],e=dist[(i+1)%3];
   (d>0?a:b).push(p);
   if((d>0)!==(e>0)){const x=lerp(p,q,d/(d-e));a.push(x);b.push(x);pts.push(x.p)}
  }
  fan(left,a,m);fan(right,b,m);if(pts.length===2)segments.push(pts);
 }
 if(!left.length||!right.length||!segments.length)return null;
 const u=n.clone().cross(Math.abs(n.y)<.9?new T.Vector3(0,1,0):new T.Vector3(1,0,0)).normalize(),v=n.clone().cross(u);
 const caps=cap(segments,o,u,v);if(!caps.length)return null;
 const vol=volume(faces),sign=Math.sign(vol);
 for(const tri of caps){
  const vertices=tri.map(p=>vertex(o.clone().addScaledVector(u,p.x).addScaledVector(v,p.y),n.clone().negate(),p));
  if(vertices[1].p.clone().sub(vertices[0].p).cross(vertices[2].p.clone().sub(vertices[0].p)).dot(n)*sign>0)vertices.reverse();
  fan(left,vertices,core);fan(right,vertices.slice().reverse().map(a=>vertex(a.p,n,a.uv)),core);
 }
 const a=volume(left),b=volume(right);
 return a*vol>0&&b*vol>0&&Math.min(Math.abs(a),Math.abs(b))>Math.abs(vol)*.006&&Math.abs(a+b-vol)<Math.abs(vol)*.001?[left,right]:null;
}
