// Fictional gameplay support/load graph, NOT structural engineering.
const ID=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const positive=x=>Number.isFinite(x)&&x>0&&x<=1e6;
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
export const stateFor=(health,max,threshold)=>health<=0?'fractured':health<=max*threshold?'damaged':'intact';
export function validateSupport(manifest,raw){
 fail(manifest?.kind==='structure'&&manifest.version===1&&Array.isArray(manifest.pieces)&&manifest.pieces.length>0&&manifest.pieces.length<=2000,'Invalid structure manifest');
 fail(raw?.kind==='structure-support'&&raw.version===1&&raw.kitRevision===manifest.kitRevision&&raw.manifestSha256===manifest.current?.sha256&&/^[a-f0-9]{64}$/.test(raw.manifestSha256),'Support profile belongs to another building revision');
 fail(Number.isFinite(raw.damagedCapacity)&&raw.damagedCapacity>0&&raw.damagedCapacity<=1&&Number.isFinite(manifest.damagedAt)&&manifest.damagedAt>0&&manifest.damagedAt<1,'Invalid support settings');
 const records=new Map();
 for(const p of manifest.pieces){fail(typeof p.pieceId==='string'&&ID.test(p.pieceId)&&!records.has(p.pieceId)&&positive(p.maxHealth)&&['intact','damaged','fractured'].includes(p.state),'Invalid manifest instance');records.set(p.pieceId,p)}
 fail(Array.isArray(raw.nodes)&&raw.nodes.length===records.size,'Profile must describe every instance');
 const nodes=new Map();
 for(const n of raw.nodes){
  fail(typeof n.id==='string'&&ID.test(n.id)&&records.has(n.id)&&!nodes.has(n.id)&&positive(n.weight)&&positive(n.capacity)&&typeof n.foundation==='boolean'&&Array.isArray(n.supports)&&n.supports.length<=16,'Invalid support node');
  fail(n.foundation?n.supports.length===0:n.supports.length>0,'Foundation cannot depend on another piece; nonfoundation needs explicit supports');
  const seen=new Set();
  for(const a of n.supports){fail(a&&typeof a.id==='string'&&ID.test(a.id)&&records.has(a.id)&&a.id!==n.id&&!seen.has(a.id)&&positive(a.share),'Invalid support edge');seen.add(a.id)}
  nodes.set(n.id,{...n,supports:n.supports.map(x=>({...x})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)});
 }
 // Dependencies-first order; reject cycles even when currently fractured.
 const pending=new Map([...nodes].map(([id,n])=>[id,n.supports.length])),dependents=new Map([...nodes.keys()].map(id=>[id,[]]));
 for(const [id,n] of nodes)for(const a of n.supports)dependents.get(a.id).push(id);
 const ready=[...nodes.keys()].filter(id=>pending.get(id)===0).sort(),order=[];
 while(ready.length){const id=ready.shift();order.push(id);for(const child of dependents.get(id)){const left=pending.get(child)-1;pending.set(child,left);if(left===0){ready.push(child);ready.sort()}}}
 fail(order.length===nodes.size,'Cyclic support graph');
 return {profile:structuredClone(raw),records,nodes,order};
}
export function initialHealth(graph,threshold){
 return new Map([...graph.records].map(([id,p])=>[id,p.state==='fractured'?0:p.state==='damaged'?p.maxHealth*threshold:p.maxHealth]));
}
// One deterministic monotonic collapse pass; redistribution after every
// simultaneous failure is essential (redundant supports may overload).
export function collapse(graph,health,threshold){
 const {nodes,records,order,profile}=graph,broken=[];
 for(let pass=0;pass<=order.length;pass++){
  const rooted=new Set(),load=new Map(),fails=new Map();
  for(const id of order){
   if(health.get(id)<=0)continue;
   const n=nodes.get(id);if(n.foundation||n.supports.some(a=>rooted.has(a.id)))rooted.add(id);
   else fails.set(id,'unsupported');
   load.set(id,n.weight);
  }
  for(let i=order.length-1;i>=0;i--){
   const id=order[i];if(!rooted.has(id))continue;
   const n=nodes.get(id),valid=n.supports.filter(a=>rooted.has(a.id)),sum=valid.reduce((z,a)=>z+a.share,0);
   for(const a of valid)load.set(a.id,load.get(a.id)+load.get(id)*a.share/sum);
  }
  for(const id of order)if(rooted.has(id)){
   const n=nodes.get(id),cap=n.capacity*(stateFor(health.get(id),records.get(id).maxHealth,threshold)==='damaged'?profile.damagedCapacity:1);
   if(load.get(id)>cap+1e-8)fails.set(id,'overload');
  }
  if(!fails.size)return {health,broken,loads:Object.fromEntries(load),passes:pass};
  for(const id of order)if(fails.has(id)){health.set(id,0);broken.push({id,reason:fails.get(id),pass:pass+1})}
 }
 throw Error('Collapse failed to converge');
}
