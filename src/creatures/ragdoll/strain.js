// Pose-space corrective cloth/skin projection for physical poses only.
// The source mesh, weights, morph targets and topology remain authoritative.
// Weld coincident vertices across material and UV seams using identical
// reference position AND skin influences. Rigid items remain pinned.
import {Vector3} from 'three';
import {worldVertices,visible} from '../collision/surface.js';
import {SkinCorrection} from '../collision/skin.js';
import {role} from '../collision/roles.js';
import {projectStrain,distanceSq} from '../physics-workers/strain-kernel.js';
const v=()=>new Vector3();
const material=m=>[m.material].flat().map(x=>x?.name??'').join(' ');
const stiff=m=>/saddle|hardware|iris|pupil|hornclaw/i.test(material(m));
function jointKey(mesh,i){
 const {skinIndex,skinWeight}=mesh.geometry.attributes;
 return Array.from({length:4},(_,k)=>[mesh.skeleton.bones[skinIndex.getComponent(i,k)]?.uuid,Math.round(skinWeight.getComponent(i,k)*1e4)]).filter(x=>x[1]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))).flat().join(':');
}
let serial=0;
function accumulate(vertices,map,out,samples){
 for(let i=0;i<map.length;i++){const j=map[i],k=j*3,p=vertices[i];out[k]+=p.x;out[k+1]+=p.y;out[k+2]+=p.z;samples[j]++}
}
function average(out,samples){for(let i=0,k=0;i<samples.length;i++,k+=3)if(samples[i]){const f=1/samples[i];out[k]*=f;out[k+1]*=f;out[k+2]*=f}}
export class StrainCorrective{
 constructor(binding,{maxVertices=30000,iterations=12,stretch=1.17,compression=.68}={}){
  this.binding=binding;this.maxVertices=maxVertices;this.iterations=iterations;this.stretch=stretch;this.compression=compression;this.entries=[];this.report={};
 }
 prepare(){
  this.dispose();const b=this.binding;let count=0,meshes=[];
  b.humanoid?.update?.();b.root.updateWorldMatrix(true,true);
  b.root.traverse(m=>{
   if(!m.isSkinnedMesh||!m.geometry?.attributes.skinWeight||!visible(m))return;
   if((m.userData?.mazatCollision??m.parent?.userData?.mazatCollision)?.colliderOnly)return;
   if(b.kind==='rider'&&role(m)!=='body')return;
   count+=m.geometry.attributes.position.count;meshes.push(m);
  });
  if(count>this.maxVertices){this.report={issue:'body corrective vertex budget exceeded',vertices:count};return}
  const groups=new Map(),reference=[],pinned=[],single=[],edges=new Map();
  try{
   for(const m of meshes){
    const points=worldVertices(m),map=[],rigid=b.kind==='creature'&&stiff(m);
    for(let i=0;i<points.length;i++){
     const p=points[i],key=p.toArray().map(x=>Math.round(x*1e5)).join(':')+'|'+jointKey(m,i);
     let id=groups.get(key);
     if(id===undefined){id=reference.length;groups.set(key,id);reference.push(p.clone());pinned.push(rigid);single.push([0,1,2,3].some(k=>m.geometry.attributes.skinWeight.getComponent(i,k)>.9999))}
     else if(rigid)pinned[id]=true;
     map.push(id);
    }
    const ix=m.geometry.index,n=ix?.count??points.length;
    const edge=(a,c)=>{a=map[a];c=map[c];if(a===c)return;const key=a<c?a+':'+c:c+':'+a;if(edges.has(key))return;
     const rest=reference[a].distanceTo(reference[c]);if(rest>.0001)edges.set(key,{a,b:c,rest});
    };
    for(let i=0;i+2<n;i+=3){const [a,c,d]=[i,i+1,i+2].map(k=>ix?ix.getX(k):k);edge(a,c);edge(c,d);edge(d,a)}
    this.entries.push({mesh:m,map,rigid,correction:rigid?null:new SkinCorrection(m)});
   }
  }catch(e){this.dispose();throw e}
  this.reference=reference;this.edges=[...edges.values()];
  // Small one-bone details (scales, feathers, horns, wing spars) must not
  // be stretched by an adjacent deforming shell. Their interior is rigid.
  for(const {a,b,rest} of this.edges)if(rest<.025&&single[a]&&single[b]){pinned[a]=true;pinned[b]=true}
  this.inv=pinned.map(p=>p?0:1);
  const parents=reference.map((_,i)=>i);
  const find=i=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i]}return i};
  for(const {a,b} of this.edges){const x=find(a),y=find(b);if(x!==y)parents[y]=x}
  this.components=parents.map((_,i)=>find(i));
  const n=reference.length, E=this.edges.length,f=()=>new Float64Array(E);
  const w=this.work={base:new Float64Array(n*3),points:new Float64Array(n*3),samples:new Uint32Array(n),ea:new Int32Array(E),eb:new Int32Array(E),rest:f(),low:f(),high:f(),low2:f(),high2:f(),weightA:f(),weightB:f(),ratios:f(),componentStats:new Float64Array(n*4),rejected:new Uint8Array(n)};
  for(let i=0;i<E;i++){const {a,b,rest}=this.edges[i],sum=this.inv[a]+this.inv[b];w.ea[i]=a*3;w.eb[i]=b*3;w.rest[i]=rest;w.low[i]=rest*this.compression;w.high[i]=rest*this.stretch;w.low2[i]=w.low[i]**2;w.high2[i]=w.high[i]**2;w.weightA[i]=sum?this.inv[a]/sum:0;w.weightB[i]=sum?this.inv[b]/sum:0}
  this.topologyKey="strain-"+(++serial);this.poseVertices=new Map();this.report={vertices:count,edges:this.edges.length};
 }
 capture(strength=1){
  if(!this.entries.length){this.poseVertices=null;return null}
  const b=this.binding;b.humanoid?.update?.();b.root.updateWorldMatrix(true,true);
  const {base,samples}=this.work;
  base.fill(0);samples.fill(0);this.poseVertices.clear();
  for(const e of this.entries){
   e.base=e.correction?e.correction.read(e.base):worldVertices(e.mesh,e.base);
   accumulate(e.base,e.map,base,samples);this.poseVertices.set(e.mesh,e.base);
  }
  average(base,samples);
  return {key:this.topologyKey,work:this.work,params:{inv:this.inv,components:this.components,iterations:this.iterations,stretch:this.stretch,compression:this.compression,limit:bindingLimit(b),strength}};
 }
 project(captured){return projectStrain(captured.work,captured.params)}
 commit(captured,result){
  const gen=this.commitSteps(captured,result);let x=gen.next();while(!x.done){const j=x.value;x=gen.next(j.correction.write(j.base,j.solved))}return x.value;
 }
 async commitAsync(captured,result,gpu){
  if(!gpu?.healthy)return this.commit(captured,result);
  const gen=this.commitSteps(captured,result);try{let x=gen.next();while(!x.done){const j=x.value;x=gen.next(await gpu.write(j.correction,j.base,j.solved))}return x.value}finally{gen.return()}
 }
 *commitSteps(captured,result){
  if(!captured)return this.report;
  if(captured.key!==this.topologyKey||captured.work!==this.work)throw Error('Stale strain completion');
  const {base,points,samples,ea,eb,rest}=this.work,n=this.reference.length,E=ea.length;
  if(!result||!Number.isFinite(result.before)||!Number.isFinite(result.minBefore)||!Number.isInteger(result.moved)||result.moved<0||result.moved>n||typeof result.corrected!=='boolean'||result.points?.length!==points.length||!result.points.every(Number.isFinite))throw Error('Invalid strain result');
  const {before,minBefore}=result;let {moved}=result,after=1,minAfter=1,singular=0;
  if(!result.corrected){this.report={vertices:n,edges:E,before,after:before,minBefore,minAfter:minBefore,moved:0,singular:0,reverted:false};return this.report}
  if(result.points!==points)points.set(result.points);
  for(const e of this.entries)if(e.correction){
   e.solved??=e.map.map(v);for(let i=0;i<e.map.length;i++){const j=e.map[i]*3;e.solved[i].set(points[j],points[j+1],points[j+2])}
   const info=yield {correction:e.correction,base:e.base,solved:e.solved};e.auditedWorld=info.auditedWorld??null;singular+=(info.singular??0)+(info.unsupported?1:0);
   if(moved&&!e.mesh.geometry.morphAttributes.normal?.length&&!e.mesh.geometry.attributes.tangent)e.mesh.geometry.computeVertexNormals();
  }
  // Audit actual post-inverse skin geometry, not the projected target.
  points.fill(0);samples.fill(0);
  for(const e of this.entries){
   e.output=e.correction?(e.auditedWorld??worldVertices(e.mesh,e.output)):e.base;e.auditedWorld=null;
   accumulate(e.output,e.map,points,samples);this.poseVertices.set(e.mesh,e.output);
  }
  average(points,samples);
  for(let j=0;j<E;j++){const d=Math.sqrt(distanceSq(points,ea[j],eb[j]))/rest[j];after=Math.max(after,d);minAfter=Math.min(minAfter,d)}
  let reverted=false;
  if(singular||after>Math.max(1.25,before+.002)||minAfter<Math.min(.67,minBefore-.002)){
   for(const e of this.entries){e.correction?.reset();this.poseVertices.set(e.mesh,e.base)}
   after=before;minAfter=minBefore;moved=0;reverted=true;
  }
  this.report={vertices:n,edges:E,before,after,minBefore,minAfter,moved,singular,reverted};return this.report;
 }
 apply(strength=1){const captured=this.capture(strength);return captured?this.commit(captured,this.project(captured)):this.report}
 sourceFor(mesh){return this.entries.find(e=>e.mesh===mesh)?.correction?.original??mesh.geometry}
 dispose(){for(const e of this.entries)e.correction?.dispose();this.entries=[];this.reference=[];this.edges=[];this.inv=[];this.work=null;this.poseVertices=null;this.report={}}
}
function bindingLimit(binding){return Math.max(.04,Math.min(.4,binding.size*.10))}
