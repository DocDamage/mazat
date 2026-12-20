import * as T from 'three';
const v=()=>new T.Vector3();
// Build edge and seam constraints, plus opposite-vertex bend links. The
// animated pose supplies rest lengths each frame; character morphs stay intact.
export function topology(geo){
 const edges=new Map(),ix=geo.index,n=ix?.count??geo.attributes.position.count;
 const add=(a,b,c)=>{if(a===b)return;const k=a<b?a+':'+b:b+':'+a;if(!edges.has(k))edges.set(k,{a,b,other:[]});edges.get(k).other.push(c)};
 for(let i=0;i+2<n;i+=3){const [a,b,c]=[0,1,2].map(j=>ix?ix.getX(i+j):i+j);add(a,b,c);add(b,c,a);add(c,a,b)}
 const links=[],adj=new Set();for(const {a,b,other} of edges.values()){
  links.push({a,b,bend:false});adj.add(a<b?a+':'+b:b+':'+a);
  if(other.length===2&&other[0]!==other[1])links.push({a:other[0],b:other[1],bend:true});
 }
 const seams=new Map(),p=geo.attributes.position,w=geo.attributes.skinWeight,j=geo.attributes.skinIndex;
 for(let i=0;i<p.count;i++){
  const k=[...v().fromBufferAttribute(p,i).toArray().map(x=>Math.round(x*1e5)),...(w?[0,1,2,3].flatMap(k=>[j.getComponent(i,k),Math.round(w.getComponent(i,k)*1e4)]):[])].join(':');
  if(seams.has(k)){const a=seams.get(k);links.push({a,b:i,seam:true});adj.add(a+':'+i)}else seams.set(k,i);
 }
 const parents=Int32Array.from({length:p.count},(_,i)=>i);
 const root=i=>{
  while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}
  return i;
 };
 const structural=links.filter(link=>!link.bend);
 for(const {a,b} of structural)parents[root(b)]=root(a);
 return {links,adj,structural,components:parents.map((_,i)=>root(i))};
}
export function pins(mesh){
 const p=mesh.geometry.attributes,custom=p._mazat_pin??p.mazat_pin??p.pin;
 return Array.from({length:p.position.count},(_,i)=>custom?Math.min(1,Math.max(0,custom.getX(i))):0);
}
function constrain(points,inv,link,stretch,rest,delta,support){
 const {a,b,bend,seam}=link,d=delta.copy(points[b]).sub(points[a]),len=d.length();
 let wa=inv[a],wb=inv[b],sum=wa+wb;
 if(len<1e-9||!sum)return;
 const goal=seam?rest:Math.min(rest*stretch,Math.max(rest/stretch,len));
 const amount=(len-goal)/len*(bend?.35:1);
 if(support&&wa&&wb){
  const intoA=support[a]&&support[a].dot(d)*amount<0;
  const intoB=support[b]&&support[b].dot(d)*amount>0;
  if(intoA&&!intoB)wa=0;
  if(intoB&&!intoA)wb=0;
  sum=wa+wb;
 }
 points[a].addScaledVector(d,amount*wa/sum);points[b].addScaledVector(d,-amount*wb/sum);
}
// Neighbor hash keeps self-collision bounded. Adjacent vertices and UV seams
// are intentionally excluded, as are pairs already closer in the source pose.
function selfContacts(points,base,inv,adj,margin){
 const cells=new Map(),d=v(),marginSq=margin*margin;
 for(let i=0;i<points.length;i++){
  const p=points[i],cx=Math.floor(p.x/margin),cy=Math.floor(p.y/margin),cz=Math.floor(p.z/margin);
  let checked=0;
  // Once the existing candidate budget is reached, later buckets cannot
  // contribute contacts. Preserve the same first 96 and traversal order.
  neighbors: for(let x=-1;x<=1;x++){
   const rows=cells.get(cx+x);if(!rows)continue;
   for(let y=-1;y<=1;y++){
    const columns=rows.get(cy+y);if(!columns)continue;
    for(let z=-1;z<=1;z++){
     const bucket=columns.get(cz+z);if(!bucket)continue;
     for(const j of bucket){
      if(++checked>96)break neighbors;
      if(adj.has(j+':'+i)||base[i].distanceToSquared(base[j])<marginSq)continue;
      const l=d.copy(p).sub(points[j]).length(),sum=inv[i]+inv[j];if(l>=margin||!sum)continue;
      if(l<1e-9)d.set(1,0,0);else d.divideScalar(l);
      const amount=(margin-l)/sum;p.addScaledVector(d,amount*inv[i]);points[j].addScaledVector(d,-amount*inv[j]);
     }
    }
   }
  }
  let rows=cells.get(cx);if(!rows){rows=new Map();cells.set(cx,rows)}
  let columns=rows.get(cy);if(!columns){columns=new Map();rows.set(cy,columns)}
  let bucket=columns.get(cz);if(!bucket){bucket=[];columns.set(cz,bucket)}
  bucket.push(i);
 }
}
// Contact projection can reintroduce stretch during an iteration. Relax
// neighboring edges first, then limit any incompatible displacement on its
// connected island. Audit those contacts again on the committed result.
function finishStretch(points,base,structural,inv,components,limit,support,offsets){
 const edgeLimit=1.24,d=v();
 const length=Float64Array.from(structural,({a,b})=>base[a].distanceTo(base[b]));
 const active=[];
 for(let i=0;i<points.length;i++)if(support[i]&&inv[i])active.push(i);
 for(let pass=0;pass<24;pass++){
  let unresolved=false;
  let needsContact=false;
  for(let i=0;i<structural.length;i++){
   const link=structural[i];
   const {a,b}=link;
   if(points[a].distanceToSquared(points[b])<=(length[i]*edgeLimit)**2)continue;
   unresolved=true;
   constrain(points,inv,link,edgeLimit,length[i],d,support);
  }
  if(pass<23)for(const i of active){
   const normal=support[i],depth=offsets[i]-d.copy(points[i]).sub(base[i]).dot(normal);
   if(depth<=.0001)continue;
   needsContact=true;
   points[i].addScaledVector(normal,depth*inv[i]);
  }
  if(!unresolved&&!needsContact)return;
  for(let i=0;i<points.length;i++)points[i].sub(base[i]).clampLength(0,limit).add(base[i]);
 }
 if(!components)return;
 const scale=new Float64Array(points.length).fill(1),restEdge=v(),change=v();
 for(const {a,b} of structural){
  restEdge.copy(base[a]).sub(base[b]);
  const restSq=restEdge.lengthSq(),limitSq=restSq*edgeLimit*edgeLimit;
  change.copy(points[a]).sub(points[b]);
  if(change.lengthSq()<=limitSq)continue;
  change.sub(restEdge);
  const quadratic=change.lengthSq(),linear=restEdge.dot(change);
  const gap=limitSq-restSq,root=Math.sqrt(linear*linear+quadratic*gap);
  const fraction=gap===0?0:linear>=0?gap/(root+linear):(root-linear)/quadratic;
  scale[components[a]]=Math.min(scale[components[a]],fraction);
 }
 // A uniform displacement preserves every edge in an island. Use contact
 // support to find it before scaling the remaining nonuniform displacement.
 // Attached islands keep their authored anchors.
 const translation=new Map(),anchored=new Set();
 for(let i=0;i<points.length;i++){
  const part=components[i];
  if(inv[i]<1)anchored.add(part);
  if(scale[part]<1&&!translation.has(part))translation.set(part,v());
 }
 for(const part of anchored)translation.delete(part);
 for(let pass=0;pass<6;pass++)for(let i=0;i<points.length;i++){
  const move=translation.get(components[i]),normal=support[i];
  if(!move||!normal)continue;
  const depth=offsets[i]-move.dot(normal);
  if(depth>0)move.addScaledVector(normal,depth).clampLength(0,limit);
 }
 for(let i=0;i<points.length;i++){
  const part=components[i],uniform=translation.get(part);
  if(scale[part]===1)continue;
  d.copy(base[i]);if(uniform)d.add(uniform);
  points[i].lerp(d,1-scale[part]);
 }
}
export function auditFlexible(points,base,fields,profile,topo){
 let moved=0,residual=0,maxDepth=0,maxStretch=1;
 for(let i=0;i<points.length;i++){
  if(points[i].distanceToSquared(base[i])>1e-10)moved++;
  for(const f of fields){const c=f.contact(points[i],null,profile.margin*.9);if(c){const d=c.target.distanceTo(points[i]);if(d>.001){residual++;maxDepth=Math.max(maxDepth,d)}}}
 }
 for(const {a,b,seam,bend} of topo.links)if(!seam&&!bend){const len=base[a].distanceTo(base[b]);if(len>1e-5)maxStretch=Math.max(maxStretch,points[a].distanceTo(points[b])/len)}
 return {moved,residual,maxDepth,maxStretch};
}
export function solveFlexible(base,state,fields,profile,topo,pin,dt,{water=false,audit=true}={}){
 const previous=state.points,oldBase=state.base,inv=pin.map(p=>1-p),h=Math.max(0,Math.min(.05,dt));
 const reset=!previous||previous.length!==base.length||base.some((p,i)=>p.distanceTo(oldBase[i])>.35);
 const follow=Math.pow(1-profile.follow,h*60),drag=(water?.45:1)*profile.drag,scratch=v();
 const points=base.map((p,i)=>{
  const q=p.clone();if(!reset&&inv[i]>0){
   q.addScaledVector(scratch.copy(previous[i]).sub(oldBase[i]),follow*inv[i]);
   q.add(scratch.copy(oldBase[i]).sub(p).multiplyScalar(drag*inv[i]));
  }return q;
 });
 const rest=state.rest?.length===topo.links.length?state.rest:new Float64Array(topo.links.length),delta=v();
 const support=new Array(points.length),offsets=new Float64Array(points.length);
 for(let j=0;j<topo.links.length;j++){const {a,b}=topo.links[j];rest[j]=base[a].distanceTo(base[b])}state.rest=rest;
 for(let it=0;it<profile.iterations;it++){
  for(let j=0;j<topo.links.length;j++)constrain(points,inv,topo.links[j],profile.stretch,rest[j],delta,support);
  if(profile.self)selfContacts(points,base,inv,topo.adj,profile.self);
  for(let i=0;i<points.length;i++){
   if(!inv[i]){points[i].copy(base[i]);continue}
   for(const field of fields){
    const contact=field.contact(points[i],it===0&&!reset?previous[i]:null,profile.margin);
    if(contact){
     support[i]??=v();
     support[i].copy(contact.target).sub(points[i]).normalize();
     offsets[i]=scratch.copy(contact.target).sub(base[i]).dot(support[i]);
     points[i].lerp(contact.target,inv[i]);
    }
   }
   points[i].sub(base[i]).clampLength(0,profile.limit).add(base[i]);
  }
 }
 finishStretch(points,base,topo.structural??topo.links.filter(link=>!link.bend),inv,topo.components,profile.limit,support,offsets);
 const result=audit?auditFlexible(points,base,fields,profile,topo):null;
 state.points=points.map(p=>p.clone());state.base=base.map(p=>p.clone());return {points,...result};
}
// Translate complete rigid part by a single bounded vector. Never stretch
// plates. Unsatisfiable corners/anchors are explicit failures for asset QA.
export function solveRigid(base,fields,profile,candidates=null){
 const delta=v();for(let k=0;k<profile.iterations;k++){
  let best=v();for(let i=0;i<base.length;i++)for(const f of candidates?.[i]??fields){const q=base[i].clone().add(delta),c=f.contact(q,null,profile.margin);if(c){const d=c.target.sub(q);if(d.lengthSq()>best.lengthSq())best=d}}
  if(best.lengthSq()<1e-10)break;delta.add(best).clampLength(0,profile.limit);
 }
 const points=base.map(p=>p.clone().add(delta));let residual=0,maxDepth=0;
 for(const p of points)for(const f of fields){const c=f.contact(p,null,profile.margin*.9);if(c&&c.target.distanceTo(p)>.001){residual++;maxDepth=Math.max(maxDepth,c.target.distanceTo(p))}}
 return {points,moved:delta.lengthSq()>1e-10?points.length:0,residual,maxDepth,maxStretch:1};
}
