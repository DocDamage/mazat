import {registerWorkerWorld,snapshotWorkerWorld} from '../../creatures/physics-workers/world-registry.js';
// Add static structure boxes to the V7 preview's existing world contract.
// The engine-native Godot runtime remains authoritative for exported games.
import {turn} from "./schema.js";
const V=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const add=(a,b)=>a.map((x,i)=>x+b[i]),scale=(a,n)=>a.map(x=>x*n);
function boxes(manifest,overrides){
 const out=[];
 for(const r of manifest.pieces){
  const state=overrides.get(r.pieceId)??r.state;
  for(const shape of manifest.assets[r.piece].states[state].colliders){
   const [x,z]=turn([shape.center[0],shape.center[2]],r.facing),rotated=r.facing===90||r.facing===270?[shape.size[2],shape.size[1],shape.size[0]]:shape.size;
   const c=add(r.translation,[x,shape.center[1],z]),half=scale(rotated,.5);
   out.push({min:V(c,half),max:add(c,half),pieceId:r.pieceId});
  }
 }return out;
}
function contact(p,r,b){
 const q=p.map((x,i)=>Math.max(b.min[i],Math.min(b.max[i],x))),d=V(p,q),l=Math.hypot(...d);
 if(l>r)return null;
 if(l>1e-9)return {normal:scale(d,1/l),depth:r-l,material:"structure",pieceId:b.pieceId};
 let distance=Infinity,normal;
 for(let i=0;i<3;i++)for(const sign of [-1,1]){
  const edge=sign<0?b.min[i]:b.max[i],n=Math.abs(p[i]-edge);
  if(n<distance){distance=n;normal=[0,0,0];normal[i]=sign}
 }
 return {normal,depth:r+distance,material:"structure",pieceId:b.pieceId};
}
// Swept point against radius-expanded box; conservative on rounded corners.
// Starts overlapping are handled by contacts, not a second zero-time impulse.
function sweep(a,z,r,b){
 const d=V(z,a),min=b.min.map(x=>x-r),max=b.max.map(x=>x+r);let t0=0,t1=1,normal=null;
 if(a.every((x,i)=>x>min[i]&&x<max[i]))return null;
 for(let i=0;i<3;i++){
  if(Math.abs(d[i])<1e-10){if(a[i]<min[i]||a[i]>max[i])return null;continue}
  let lo=(min[i]-a[i])/d[i],hi=(max[i]-a[i])/d[i],sign=-1;
  if(lo>hi){[lo,hi]=[hi,lo];sign=1}if(lo>=t0){t0=lo;normal=[0,0,0];normal[i]=sign}
  t1=Math.min(t1,hi);if(t0>t1)return null;
 }
 if(!normal||t0<0||t0>1||dot(d,normal)>=0)return null;
 return {t:t0,normal,material:"structure",pieceId:b.pieceId,center:add(a,scale(d,t0))};
}

function tree(items){
 if(!items.length)return null;
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const x of items)for(let i=0;i<3;i++){min[i]=Math.min(min[i],x.min[i]);max[i]=Math.max(max[i],x.max[i])}
 if(items.length<=8)return {min,max,items};
 const ext=max.map((x,i)=>x-min[i]),axis=ext.indexOf(Math.max(...ext));
 items.sort((a,b)=>(a.min[axis]+a.max[axis])-(b.min[axis]+b.max[axis]));
 const mid=items.length>>1;return {min,max,left:tree(items.slice(0,mid)),right:tree(items.slice(mid))};
}
function query(node,min,max,out=[]){
 if(!node||node.min.some((v,i)=>v>max[i]||node.max[i]<min[i]))return out;
 if(node.items){for(const b of node.items)if(!b.min.some((v,i)=>v>max[i]||b.max[i]<min[i]))out.push(b)}
 else {query(node.left,min,max,out);query(node.right,min,max,out)}
 return out;
}
export function withStructures(base,manifest){
 const states=new Map();let colliders=tree(boxes(manifest,states));
 const near=(a,b,r)=>query(colliders,a.map((v,i)=>Math.min(v,b[i])-r),a.map((v,i)=>Math.max(v,b[i])+r));
 function setStates(changes){
  const next=new Map(states);
  for(const [id,state] of changes){
   const p=manifest.pieces.find(p=>p.pieceId===id);if(!p||!manifest.assets[p.piece].states[state])throw Error("Unknown structure state");
   next.set(id,state);
  }
  const built=tree(boxes(manifest,next));states.clear();for(const [k,v] of next)states.set(k,v);colliders=built;return true;
 }
 function setState(id,state){return setStates([[id,state]])}
 function ragdollContacts(p,r){return [...(base.ragdollContacts?.(p,r)??[]),...near(p,p,r).map(b=>contact(p,r,b)).filter(x=>x&&x.depth>0)]}
 function ragdollSweep(a,b,r){
  let best=base.ragdollSweep?.(a,b,r)??null;
  for(const box of near(a,b,r)){const hit=sweep(a,b,r,box);if(hit&&(!best||hit.t<best.t))best=hit}return best;
 }
 function groundHeight(p){
  let y=base.groundHeight(p);for(const b of query(colliders,[p[0],-Infinity,p[2]],[p[0],p[1]+.15,p[2]]))if(p[0]>=b.min[0]&&p[0]<=b.max[0]&&p[2]>=b.min[2]&&p[2]<=b.max[2]&&b.max[1]<=p[1]+.15)y=Math.max(y,b.max[1]);return y;
 }
 function pathClear(a,b,r,root=false){
  if(!base.clear(a,b,r))return false;
  return !near(a,b,r).some(box=>!(root&&a[1]>=box.max[1]-.02&&b[1]>=box.max[1]-.02)&& (sweep(a,b,r,box)||contact(b,r,box)?.depth>1e-6));
 }
 const clear=(a,b,r=0)=>pathClear(a,b,r,false);
 function supportSweep(a,b){
  let support=null;if(b[1]>=a[1])return support;
  for(const box of near(a,b,0)){
   const y=box.max[1];if(a[1]<y-.001||b[1]>y)continue;
   const t=(a[1]-y)/(a[1]-b[1]),x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t;
   if(x>=box.min[0]&&x<=box.max[0]&&z>=box.min[2]&&z<=box.max[2]&&(!support||y>support.height))support={height:y,t,material:'structure',pieceId:box.pieceId};
  }return support;
 }
 const world={...base,setStructureState:setState,setStructureStates:setStates,ragdollContacts,ragdollSweep,groundHeight,supportSweep,clear,
  ragdollRegionClear(p,old,r){
   if(!base.ragdollRegionClear?.(p,old,r))return false;
   return near(p.toArray(),(old??p).toArray(),r).length===0;
  },
  move(a,b,r){
  const next=base.move(a,b,r);if(next.blocked)return next;
  const p=next.position.slice();
  // Root positions represent ground contact, not sphere centers. Only allow
  // a floor landing when the path crosses the actual upward-facing top.
  const support=supportSweep(a,p);if(support)p[1]=Math.max(p[1],support.height);
  p[1]=Math.max(p[1],groundHeight(p));
  return pathClear(a,p,r,true)?{position:p,blocked:false,support}:{position:a.slice(),blocked:true};
 }};
 return registerWorkerWorld(world,()=>{const source=snapshotWorkerWorld(base);return source?{kind:'structures',base:source,manifest,states:[...states.entries()]}:null});
}
