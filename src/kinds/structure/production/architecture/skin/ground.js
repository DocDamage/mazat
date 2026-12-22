import {landscapePlan} from '../landscape.js';
import {roadReach} from '../roads.js';
import {townTile} from '../town.js';
import {TOWN_TILE as T} from '../town-places.js';
import {gap,closest} from './frontage.js';
import {grounded,within,reachTo,RAMP} from './footing.js';
// The finished ground of a town, and how buildings, roads and tiles sit on it.
const FLOAT=.1,BURY=.2,MOVED=.03,SEAM=.05,AROUND=16;
const r2=n=>Math.round(n*100)/100+0;
// Finished height, read from the tiles' own terrain; null outside the town.
// On a shared edge, i and j choose which of the two tiles to read.
// With `base`, the ground of the same town before some houses changed, only the
// tiles within one tile of a changed house are built again.
const known=new WeakMap();
export function groundOf(model,base=null){
 if(known.has(model))return known.get(model);
 const tiles=new Map(),touched=new Set();
 if(base)for(const [n,h] of model.houses.entries()){
  if(h===base.houses[n])continue;
  const [a,b]=h.c.map(v=>Math.floor(v/T));for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++)touched.add(i+','+j);
 }
 const read=(x,z,i=Math.floor(x/T),j=Math.floor(z/T))=>{
  const k=i+','+j;if(base&&!touched.has(k))return groundOf(base)(x,z,i,j);
  if(!tiles.has(k)){const e=i<0||j<0||i>=model.cols||j>=model.rows?null:townTile(model,i,j).entries[0];tiles.set(k,e&&landscapePlan(e,e.options))}
  const rows=tiles.get(k);if(!rows)return null;
  const a=x-i*T-T/2,b=z-j*T-T/2,r=rows.find(r=>Math.abs(a-r.center[0])<=8+1e-6&&Math.abs(b-r.center[2])<=8+1e-6);
  const u=Math.min(15.999,Math.max(0,a-r.center[0]+8)),v=Math.min(15.999,Math.max(0,b-r.center[2]+8)),p=Math.floor(u),q=Math.floor(v),at=(m,n)=>r.heights[n*17+m];
  return r.center[1]+(at(p,q)*(1-u+p)+at(p+1,q)*(u-p))*(1-v+q)+(at(p,q+1)*(1-u+p)+at(p+1,q+1)*(u-p))*(v-q);
 };
 known.set(model,read);return read;
}
// Corners of a plan outline and a grid of points inside it, at most 1 m apart.
function samples(h){
 const mid=[0,1].map(k=>h.reduce((a,p)=>a+p[k],0)/h.length),out=h.map(p=>p.map((v,k)=>v+(mid[k]-v)*.02));
 const [x0,x1]=[0,1].map(s=>Math[s?'max':'min'](...h.map(p=>p[0]))),[z0,z1]=[0,1].map(s=>Math[s?'max':'min'](...h.map(p=>p[1])));
 const nx=Math.ceil(x1-x0),nz=Math.ceil(z1-z0),turn=Math.sign(h.reduce((s,p,i)=>{const q=h[(i+1)%h.length];return s+p[0]*q[1]-q[0]*p[1]},0));
 for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){const p=[x0+(x1-x0)*i/nx,z0+(z1-z0)*j/nz];if(within(p,turn>0?h:h.slice().reverse()))out.push(p)}
 return out;
}
// How far the foundation, porch and step hang over the ground or sink into it.
export function standing(list,house,ground,natural){
 const down=grounded(list,house.y);let levelled=0;
 let float=-Infinity,bury=-Infinity,over=null,under=null;
 for(const p of down){
  for(const q of samples(p.hull)){
   const y=ground(...q);if(y===null)continue;
   levelled=Math.max(levelled,Math.abs(y-natural(...q)));
   if(RAMP.test(p.id))continue;
   if(p.low-y>float){float=p.low-y;over=p.id}
   if(y-p.low>bury){bury=y-p.low;under=p.id}
  }
 }
 const problems=[];
 if(float>FLOAT)problems.push(over+' hangs '+r2(float)+' m over the ground');
 if(bury>BURY)problems.push(under+' sinks '+r2(bury)+' m into the ground');
 // Points just outside each corner, for measuring the same gap in an engine.
 const footing=down.filter(p=>!RAMP.test(p.id)).flatMap(p=>{
  const c=[0,1].map(k=>p.hull.reduce((a,q)=>a+q[k],0)/p.hull.length);
  return p.hull.map(q=>{const l=gap(q,c);return [...q.map((v,k)=>v+(v-c[k])/l*.25),p.low]});
 }).filter(q=>!down.some(p=>reachTo(q,p.hull)<.1));
 return {problems,over:r2(float),under:r2(bury),levelled:r2(levelled),footing:footing.map(q=>[r2(q[0]),r2(q[2]),r2(q[1])])};
}
// What the levelled ground of a reviewed lot moved that it must leave alone.
export function shifted(model,house,others,before,after){
 const problems=[],notes=[],diff=q=>{const a=before(...q),b=after(...q);return a===null||b===null?0:Math.abs(a-b)};
 const worst=(points,limit,text,list=problems)=>{const d=Math.max(0,...points.map(diff));if(d>limit)list.push(text+' by '+r2(d)+' m')};
 for(const r of model.roads){
  const reach=roadReach(r.type,r.sides),points=[];
  for(let i=1;i<r.path.length;i++){
   const [a,b]=[r.path[i-1],r.path[i]];if(gap(house.c,closest(house.c,a,b))>AROUND+reach+14)continue;
   const l=gap(a,b),n=Math.max(1,Math.ceil(l)),s=[-(b[1]-a[1])/l,(b[0]-a[0])/l];
   for(let k=0;k<=n;k++)for(const w of [-1,-.5,0,.5,1])points.push([0,1].map(c=>a[c]+(b[c]-a[c])*k/n+s[c]*reach*w));
  }
  worst(points,MOVED,'moves the ground under '+(r.name||r.type.replace('_',' ')));
 }
 for(const o of others)if(!o.reviewed)worst(grounded(o.pieces,o.y).flatMap(p=>samples(p.hull)),MOVED,'moves the ground under '+o.name);
 const near=t=>gap([t.x,t.z],house.c)<AROUND+14;
 worst(model.lights.filter(near).map(t=>[t.x,t.z]),MOVED,'moves the ground under a street light');
 // Trees stand on the natural ground, which road and house levelling already cut.
 for(const t of model.trees.filter(near)){
  const y=model.height(t.x,t.z),was=Math.abs(y-before(t.x,t.z)),now=Math.abs(y-after(t.x,t.z));
  if(now>.3&&now>was+.1)notes.push('the ground at a '+t.type+' moves by '+r2(now-was)+' m');
 }
 return {problems,notes};
}
// Steps along the shared edges of the given tiles and their neighbours. With
// `natural`, only steps that are new or larger than in the original town.
export function seams(model,tiles,ground=groundOf(model),natural=null){
 const out=[],done=new Set();
 for(const [i,j] of tiles)for(const [a,b,c,d] of [[i,j,i+1,j],[i-1,j,i,j],[i,j,i,j+1],[i,j-1,i,j]]){
  const k=[a,b,c,d].join();if(done.has(k)||a<0||b<0||c>=model.cols||d>=model.rows)continue;done.add(k);
  let step=0,at=null;
  for(let n=0;n<=T*2;n++){
   const q=c>a?[c*T,b*T+n/2]:[a*T+n/2,d*T],s=Math.abs(ground(...q,a,b)-ground(...q,c,d));
   if(s<=step||natural&&s<=Math.abs(natural(...q,a,b)-natural(...q,c,d))+.01)continue;
   step=s;at=q;
  }
  if(step>SEAM)out.push({tiles:[[a,b],[c,d]],step:r2(step),at});
 }
 return out;
}
