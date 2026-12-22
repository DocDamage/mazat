import {parcelFor,specialRoute} from './town-repairs.js';
import {TOWN_PLACES,TOWN_TILE} from './town-places.js';
import {selection,palette} from './catalog.js';
import {crossingReach,roadReach,validatePath,roadPlan} from './roads.js';
import {validateOutline} from './outline-building.js';
import {carveTerrain,landscapePlan,terrainBasins} from './landscape.js';
import {compositionRows} from './kit.js';
import {trianglesOf} from './regions.js';
// The town generator: turns a baked real place into editable 64 m tiles of
// Mazat placements (terrain, water, roads, intersections, outline buildings,
// groves and street lights). A model of the whole town is built once per place
// and seed, so features crossing a tile edge line up with the next tile; a tile
// is then cut out, packed into live sections and handed to the editor.
const T=TOWN_TILE,SECTIONS=24,SECTION_ROWS=96,PLACEMENTS=120,SECTION_TRIANGLES=19000;
const CAR=['street','main_street','country_road'];
// ---- Small helpers ----
function rand(...keys){let h=2166136261;for(const c of keys.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return ()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
const weighted=(r,table)=>{const e=Object.entries(table),sum=e.reduce((a,[,w])=>a+w,0);let x=r()*sum;for(const [k,w] of e){if((x-=w)<0)return k}return e[0][0]};
const pairs=a=>{const out=[];for(let i=0;i<a.length;i+=2)out.push([a[i]/10,a[i+1]/10]);return out};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lengthOf=p=>p.reduce((s,q,i)=>i?s+dist(p[i-1],q):0,0);
function segDist(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l)):0;return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t)}
function simplify(p,tol){
 if(p.length<3)return p;
 let worst=0,at=0;for(let i=1;i<p.length-1;i++){const d=segDist(p[i],p[0],p.at(-1));if(d>worst){worst=d;at=i}}
 return worst>tol?[...simplify(p.slice(0,at+1),tol).slice(0,-1),...simplify(p.slice(at),tol)]:[p[0],p.at(-1)];
}
function simplifyRing(p,tol){
 let far=0,at=0;for(let i=1;i<p.length;i++){const d=dist(p[0],p[i]);if(d>far){far=d;at=i}}
 const a=simplify(p.slice(0,at+1),tol),b=simplify([...p.slice(at),p[0]],tol);
 return [...a.slice(0,-1),...b.slice(0,-1)];
}
const area=p=>p.reduce((s,q,i)=>{const r=p[(i+1)%p.length];return s+q[0]*r[1]-r[0]*q[1]},0)/2;
function inside(p,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>p[1])!==(zj>p[1])&&p[0]<(xj-xi)*(p[1]-zi)/(zj-zi)+xi)c=!c}return c}
// Point at arc length s along a polyline, measured from its start.
function along(p,s){for(let i=1;i<p.length;i++){const l=dist(p[i-1],p[i]);if(s<=l||i===p.length-1){const t=l?Math.min(1,s/l):0;return [p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t]}s-=l}return p.at(-1)}
// Drop the first s metres of a polyline.
function cut(p,s){let acc=0;for(let i=1;i<p.length;i++){const l=dist(p[i-1],p[i]);if(acc+l>s){return [along([p[i-1],p[i]],s-acc),...p.slice(i)]}acc+=l}return []}
function densify(p,step){const out=[p[0]];for(let i=1;i<p.length;i++){const n=Math.max(1,Math.ceil(dist(p[i-1],p[i])/step));for(let k=1;k<=n;k++)out.push([p[i-1][0]+(p[i][0]-p[i-1][0])*k/n,p[i-1][1]+(p[i][1]-p[i-1][1])*k/n])}return out}
// Grid index of segments for "how close is the nearest road" queries.
function segmentIndex(cell=24){
 const grid=new Map(),key=(i,j)=>i+','+j;
 return {
  add(a,b,r,tag){const x0=Math.floor((Math.min(a[0],b[0])-r)/cell),x1=Math.floor((Math.max(a[0],b[0])+r)/cell),z0=Math.floor((Math.min(a[1],b[1])-r)/cell),z1=Math.floor((Math.max(a[1],b[1])+r)/cell);for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){const k=key(i,j);if(!grid.has(k))grid.set(k,[]);grid.get(k).push([a,b,r,tag])}},
  // True when p lies within margin of any segment's own reach (skipping tag).
  hits(p,margin=0,skip=null){for(const [a,b,r,tag] of grid.get(key(Math.floor(p[0]/cell),Math.floor(p[1]/cell)))??[])if(tag!==skip&&segDist(p,a,b)<r+margin)return true;return false}
 };
}
// ---- Whole-town model ----
const models=new Map();
export async function loadTown(id){const place=TOWN_PLACES[id];if(!place)throw Error('Unknown town');const {default:data}=await place.load();return data}
export function townModel(id,data,seed=1){
 const key=id+'|'+seed;if(models.has(key))return models.get(key);
 const place=TOWN_PLACES[id],e=data.elevation,w=data.water;
 // The whole town is raised so its lowest ground is at 0: placements may not sit
 // below the editor's ground plane. Water lies at the datum.
 const datum=Math.max(0,-Math.min(...e.dm)/10);
 const raw=(x,z)=>{const u=Math.max(0,Math.min(e.cols-1.001,x/e.step)),v=Math.max(0,Math.min(e.rows-1.001,z/e.step)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,at=(p,q)=>e.dm[q*e.cols+p]/10;return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b};
 const height=(x,z)=>datum+raw(x,z);
 const wet=(x,z)=>{const j=Math.floor(z/w.step),i=Math.floor(x/w.step),r=w.runs[j];if(!r)return false;for(let k=0;k<r.length;k+=2)if(i>=r[k]&&i<r[k]+r[k+1])return true;return false};
 const names=data.names;
 // Buildings first: shops decide where the main street runs.
 const buildings=[];
 for(const [n,b] of data.buildings.entries()){
  const ring=pairs(b.p),c=ring.reduce((a,p)=>[a[0]+p[0]/ring.length,a[1]+p[1]/ring.length],[0,0]);
  if(wet(...c))continue;
  buildings.push({n,kind:b.k,levels:b.l,name:b.n!==undefined?names[b.n]:null,ring,c});
 }
 const shops=buildings.filter(b=>b.kind==='shop').map(b=>b.c);
 // Roads: classify, then fit intersections where three or four car roads meet.
 const nodes=pairs(data.nodes),edges=[];
 for(const [k,r] of data.roads.entries()){
  let p=simplify(pairs(r.p),.4);if(lengthOf(p)<1)continue;
  const name=r.n>=0?names[r.n]:'',rr=rand(seed,'road',k);
  let type=['footway','path','pedestrian','cycleway'].includes(r.k)?'footpath':['service','track'].includes(r.k)?'gravel_lane':'street';
  if(type==='street'&&place.mainStreets.includes(name)&&shops.filter(s=>p.some((q,i)=>i&&segDist(s,p[i-1],q)<35)).length>=2)type='main_street';
  const major=['primary','secondary','tertiary'].includes(r.k),x=rr();
  const sides=type==='main_street'||major?'both':type!=='street'?'both':x<.55?'both':x<.75?'left':x<.9?'right':'none';
  edges.push({k,type,sides,name,a:r.a,b:r.b,p});
 }
 const ends=new Map();
 for(const e of edges)if(CAR.includes(e.type))for(const [end,node] of [[0,e.a],[1,e.b]])if(node!==null&&node!==undefined){if(!ends.has(node))ends.set(node,[]);ends.get(node).push([e,end])}
 const crossings=[];
 for(const [node,list] of ends){
  if(list.length<3||list.length>4)continue;
  const at=nodes[node],dirs=list.map(([e,end])=>{const p=end?e.p.slice().reverse():e.p,q=along(p,Math.min(8,lengthOf(p)));return Math.atan2(q[1]-at[1],q[0]-at[0])});
  const kind=list.length===4?'cross':'tee',road=list.filter(([e])=>e.type==='main_street').length>=2?'main_street':'street';
  // Arms of a placement turned r degrees point at world angles -r, 90-r, 180-r, 270-r; a tee has no 90-r arm.
  let best=null;
  for(let r=0;r<360;r++){
   const arms=(kind==='cross'?[0,90,180,270]:[0,180,270]).map(a=>(a-r)*Math.PI/180);
   const perms=permute(arms.map((_,i)=>i));
   for(const perm of perms){let worst=0;for(let i=0;i<dirs.length;i++){let d=Math.abs(dirs[i]-arms[perm[i]])%(2*Math.PI);if(d>Math.PI)d=2*Math.PI-d;worst=Math.max(worst,d)}if(!best||worst<best.worst)best={worst,r,perm,arms}}
  }
  if(best.worst>60*Math.PI/180)continue;
  const reach=crossingReach(road),y=height(...at);
  crossings.push({node,at,y,rotation:best.r,road,kind});
  for(const [i,[e,end]] of list.entries()){
   const a=best.arms[best.perm[i]],d=[Math.cos(a),Math.sin(a)],lead=Math.max(2,roadReach(e.type,'both'));
   (e.trim??=[null,null])[end]={at,d,reach,lead,y,straight:Math.abs(dirs[i]-a)%(2*Math.PI)<.09||Math.abs(dirs[i]-a)%(2*Math.PI)>2*Math.PI-.09};
  }
 }
 // Trim car roads onto intersection arms and give every point a height.
 const slope=(p)=>{for(let pass=0;pass<2;pass++){const order=pass?[...p.keys()].reverse():[...p.keys()];for(let n=1;n<order.length;n++){const a=p[order[n-1]],b=p[order[n]],lim=.2*dist(a,b);if(b.fixed)continue;b[2]=Math.max(a[2]-lim,Math.min(a[2]+lim,b[2]))}}return p};
 const roads=[];
 for(const e of edges){
  let p=e.p;const t=e.trim??[null,null];
  for(const end of [0,1]){
   const tr=t[end];if(!tr)continue;
   const q=end?p.slice().reverse():p,need=tr.reach+(tr.straight?0:tr.lead)+1.5;
   if(lengthOf(q)<need+1){p=null;break}
   const arm=[tr.at[0]+tr.d[0]*tr.reach,tr.at[1]+tr.d[1]*tr.reach],head=tr.straight?[arm]:[arm,[tr.at[0]+tr.d[0]*(tr.reach+tr.lead),tr.at[1]+tr.d[1]*(tr.reach+tr.lead)]];
   const rest=[...head,...cut(q,need)];p=end?rest.reverse():rest;
   tr.points=head;
  }
  if(!p||lengthOf(p)<1)continue;
  const pts=densify(p,20).map(q=>[q[0],q[1],height(q[0],q[1])]);
  for(const end of [0,1]){const tr=t[end];if(!tr?.points)continue;const list=end?pts.slice().reverse():pts;for(let i=0;i<tr.points.length;i++){list[i][2]=tr.y;list[i].fixed=true}}
  roads.push({...e,path:slope(pts)});
 }
 // Minor ways stop short of car roads and intersections instead of overlapping them.
 const cars=segmentIndex();
 // Full width either way, so a seed's sidewalk choice never moves the layout.
 for(const r of roads)if(CAR.includes(r.type)){const reach=roadReach(r.type,'both');for(let i=1;i<r.path.length;i++)cars.add(r.path[i-1],r.path[i],reach,r)}
 for(const c of crossings){const h=crossingReach(c.road)*Math.SQRT2;cars.add(c.at,c.at,h,c)}
 const minor=[];
 for(const r of roads){
  if(CAR.includes(r.type)){minor.push(r);continue}
  const reach=roadReach(r.type,r.sides),pts=densify(r.path,1);let run=[];
  const flush=()=>{if(lengthOf(run)>=3){const p=simplify(run,.3).map(q=>[q[0],q[1],height(q[0],q[1])]);minor.push({...r,path:slope(p)})}run=[]};
  for(const q of pts){if(cars.hits(q,reach+.3)||wet(q[0],q[1]))flush();else run.push(q)}
  flush();
 }
 // Buildings: simplified outlines with seeded storeys, roofs and materials.
 const houses=[];
 for(const b of buildings){
  let ring=simplifyRing(b.ring,.3),tol=.3;
  while(ring.length>32){tol*=1.5;ring=simplifyRing(b.ring,tol)}
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  const outline=ring.map(([x,z])=>[+(x-cx).toFixed(2),+(z-cz).toFixed(2)]);
  try{validateOutline(outline)}catch{continue}
  const r=rand(seed,'building',b.n),size=Math.abs(area(outline)),shed=b.kind==='shed'||size<30&&b.kind!=='shop';
  const floors=b.levels??(shed?1:b.kind==='shop'||b.kind==='church'?2:size>110&&r()<.6?2:1);
  const roof=shed?'gable':b.kind==='other'&&size>300?(r()<.5?'flat':'hip'):weighted(r,place.roofs);
  houses.push({n:b.n,c:[cx,cz],outline,ring,kind:shed?'shed':b.kind,name:b.name,
   y:+(ring.reduce((a,p)=>a+height(...p),0)/ring.length).toFixed(2),
   material:shed?'wood':weighted(r,place.materials),
   options:{outline,floors:Math.max(1,Math.min(4,floors)),roof,porch:!shed&&b.kind==='house'&&r()<.55?'front':'none',chimney:!shed&&b.kind!=='shop'&&r()<.7,widowsWalk:!shed&&size>140&&r()<.05,seed:Math.floor(r()*999999)}});
 }
 // Trees: mapped ones, street trees, park and wood planting, and yard trees.
 const blocked=segmentIndex(16);
 for(const r of minor){const reach=roadReach(r.type,r.sides);for(let i=1;i<r.path.length;i++)blocked.add(r.path[i-1],r.path[i],reach+.8,null)}
 for(const c of crossings)blocked.add(c.at,c.at,crossingReach(c.road)*Math.SQRT2,null);
 const lots=segmentIndex(16);
 for(const h of houses)for(let i=0;i<h.ring.length;i++)lots.add(h.ring[i],h.ring[(i+1)%h.ring.length],2,h);
 const inHouse=q=>{for(const h of houses)if(dist(q,h.c)<30&&inside(q,h.ring))return true;return false};
 const trees=[],taken=segmentIndex(8);
 const plant=(q,type,gap=3.5)=>{if(wet(...q)||blocked.hits(q)||lots.hits(q)||taken.hits(q,gap)||inHouse(q))return;taken.add(q,q,0,null);trees.push({x:q[0],z:q[1],type})};
 const tr=rand(seed,'trees');
 for(const q of pairs(data.trees))plant(q,place.trees.street[Math.floor(tr()*place.trees.street.length)],2);
 for(const r of minor){
  if(!CAR.includes(r.type))continue;
  const reach=roadReach(r.type,r.sides)+1.3,rr=rand(seed,'street-trees',r.k);
  for(const side of [-1,1]){
   const p=r.path,total=lengthOf(p);
   for(let s=4+rr()*8;s<total-4;s+=14+rr()*8){
    const a=along(p,s),b=along(p,Math.min(total,s+.5)),d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...d)||1;
    plant([a[0]-d[1]/l*reach*side,a[1]+d[0]/l*reach*side],place.trees.street[Math.floor(rr()*place.trees.street.length)]);
   }
  }
 }
 const spacing={wood:6,park:13,cemetery:12,grass:20},pr=rand(seed,'parks');
 for(const a of data.areas){
  const s=spacing[a.k];if(!s)continue;const ring=pairs(a.p),xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  for(let x=Math.min(...xs);x<Math.max(...xs);x+=s)for(let z=Math.min(...zs);z<Math.max(...zs);z+=s){const q=[x+pr()*s*.8,z+pr()*s*.8];if(inside(q,ring)&&pr()<.8)plant(q,place.trees.park[Math.floor(pr()*place.trees.park.length)])}
 }
 const yr=rand(seed,'yards');
 for(const h of houses){if(h.kind==='shed'||h.kind==='shop')continue;const n=yr()<.5?1:yr()<.4?2:0;for(let i=0;i<n;i++){const a=yr()*Math.PI*2,d=6+yr()*8;plant([h.c[0]+Math.cos(a)*d,h.c[1]+Math.sin(a)*d],place.trees.street[Math.floor(yr()*place.trees.street.length)])}}
 // Street lights along the main street.
 const lights=[];
 for(const r of minor){
  if(r.type!=='main_street')continue;const reach=roadReach(r.type,r.sides)-.6,total=lengthOf(r.path);
  for(const side of [-1,1])for(let s=10;s<total-6;s+=24){const a=along(r.path,s),b=along(r.path,s+.5),d=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...d)||1,q=[a[0]-d[1]/l*reach*side,a[1]+d[0]/l*reach*side];lights.push({x:q[0],z:q[1],y:height(...q),rotation:(Math.round(-Math.atan2(d[1],d[0])*180/Math.PI/90)*90%360+360)%360})}
 }
 const model={id,place,data,seed,datum,height,wet,roads:minor,crossings,houses,trees,lights,cols:data.size[0]/T,rows:data.size[1]/T};
 models.set(key,model);if(models.size>4)models.delete(models.keys().next().value);
 return model;
}
function permute(a){if(a.length<=1)return [a];return a.flatMap((x,i)=>permute([...a.slice(0,i),...a.slice(i+1)]).map(p=>[x,...p]))}
// ---- One tile ----
export function clip(path,x0,z0,x1,z1){
 const pieces=[];let cur=[];
 const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i];let t0=0,t1=1;const dx=b[0]-a[0],dz=b[1]-a[1];
  let ok=true;for(const [p,q] of [[-dx,a[0]-x0],[dx,x1-a[0]],[-dz,a[1]-z0],[dz,z1-a[1]]]){if(Math.abs(p)<1e-12){if(q<0)ok=false;continue}const r=q/p;if(p<0)t0=Math.max(t0,r);else t1=Math.min(t1,r)}
  if(!ok||t0>t1){if(cur.length)pieces.push(cur);cur=[];continue}
  const A=lerp(a,b,t0),B=lerp(a,b,t1);
  if(!cur.length||t0>0)cur.length&&pieces.push(cur),cur=[A];
  cur.push(B);if(t1<1){pieces.push(cur);cur=[]}
 }
 if(cur.length)pieces.push(cur);
 return pieces;
}
function cleanPath(p){const out=[p[0]];for(let i=1;i<p.length;i++){if(dist(out.at(-1),p[i])>=1)out.push(p[i]);else if(i===p.length-1&&out.length>1)out[out.length-1]=p[i]}return out}
// Wet cells of a tile traced into outlines (2 m cells, diagonal touches filled).
function waterOutlines(m,x0,z0){
 const n=T/2,cell=(i,j)=>i>=0&&j>=0&&i<n&&j<n&&m.wet(x0+i*2+1,z0+j*2+1),g=Array.from({length:n},(_,j)=>Array.from({length:n},(_,i)=>cell(i,j)));
 for(let j=0;j+1<n;j++)for(let i=0;i+1<n;i++){if(g[j][i]&&g[j+1][i+1]&&!g[j][i+1]&&!g[j+1][i])g[j][i+1]=true;if(g[j][i+1]&&g[j+1][i]&&!g[j][i]&&!g[j+1][i+1])g[j][i]=true}
 const at=(i,j)=>i>=0&&j>=0&&i<n&&j<n&&g[j][i];
 // Directed boundary edges with water on their left (x east, z south).
 const next=new Map(),key=(x,z)=>x+','+z;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  if(!g[j][i])continue;
  if(!at(i,j-1))next.set(key(i+1,j),[i,j]);
  if(!at(i,j+1))next.set(key(i,j+1),[i+1,j+1]);
  if(!at(i-1,j))next.set(key(i,j),[i,j+1]);
  if(!at(i+1,j))next.set(key(i+1,j+1),[i+1,j]);
 }
 const loops=[];
 while(next.size){
  const [start]=next.keys(),loop=[];let k=start;
  while(next.has(k)){const [x,z]=k.split(',').map(Number);loop.push([x0+x*2,z0+z*2]);const to=next.get(k);next.delete(k);k=key(...to)}
  // Drop straight-run corners so only turns remain.
  const turns=loop.filter((p,i)=>{const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length];return (p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0])!==0});
  if(turns.length>=3)loops.push(turns);
 }
 // Outer outlines wind like a single wet cell (negative area here); holes the other way.
 return loops.filter(l=>area(l)<0);
}
const pick=(type,style='modern',material=null)=>selection(type,style,'standard',material);
// Repair only generated roads whose centre line or full strip fails at a bend.
// Keep both endpoints and every grade. Use the same path for neighbouring basins.
export function recoverStreet(type,path,sides){
 if(path.length<3)return path;
 // Keep any route that already passes the standard simplification sequence.
 const s=pick(type);
 try{roadPlan(s,{path,sides});return path}catch(e){
  if(!e.message.includes('A bend is too tight')&&!e.message.includes('Road bends are limited'))return path;
  if(e.message.includes('A bend is too tight'))for(const tol of [1,2.5,5]){
   const reduced=simplify(path,tol);
   if(reduced.length>=path.length)continue;
   try{roadPlan(s,{path:reduced,sides});return path}catch{continue}
  }
 }
 // Ease sharp interior vertices along the local angle bisector. Preserve
 // anchors, cap planar displacement and let the existing slab tests decide.
 const unit=(a,b)=>[(a[0]-b[0])/dist(a,b),(a[1]-b[1])/dist(a,b)];
 for(const delta of [.125,.25,.5,.75,1,1.25]){
  const next=path.map((q,k)=>{
   if(k===0||k===path.length-1)return q;
   const a=unit(path[k-1],q),b=unit(path[k+1],q);
   if(a[0]*b[0]+a[1]*b[1]<-.55)return q;
   const vector=unit([a[0]+b[0],a[1]+b[1]],[0,0]);
   return q.map((v,j)=>j===2?v:+(v+vector[j]*delta).toFixed(3));
  });
  if(next.some((p,k)=>dist(p,path[k])>1.25))continue;
  try{roadPlan(s,{path:next,sides});return next}catch{continue}
 }
 for(const weight of [.1,.16,.2]){
  const next=path.map((q,k)=>k===0||k===path.length-1?q:q.map((v,j)=>j>1?v:
   +(v+weight*((path[k-1][j]+path[k+1][j])*.5-v)).toFixed(3)));
  if(next.some((p,k)=>dist(p,path[k])>1.25))break;
  try{roadPlan(s,{path:next,sides});return next}catch{continue}
 }
 return path;
}
// Placements for one tile, positions relative to the tile centre. Not packed.
function tileEntries(m,i,j,{trees=true,diagnostics=null,repairBends=true}={}){
 const x0=i*T,z0=j*T,cx=x0+T/2,cz=z0+T/2,place=m.place,out=[];
 const local=(x,z,y=0)=>[+(x-cx).toFixed(3),+y.toFixed(3),+(z-cz).toFixed(3)];
 const own=(x,z)=>x>=x0&&x<x0+T&&z>=z0&&z<z0+T;
 // Terrain from baked elevation, 8 m cells.
 const e=m.data.elevation,values=[];for(let b=0;b<=8;b++)for(let a=0;a<=8;a++)values.push(Math.max(-8,Math.min(30,m.datum+e.dm[(z0/8+b)*e.cols+x0/8+a]/10)));
 out.push({...pick('flat_ground','modern','stone'),position:[0,0,0],rotation:0,options:{size:T,relief:1,surface:place.ground,seed:m.seed,heights:{cells:8,values}},layer:'terrain'});
 for(const l of waterOutlines(m,x0,z0)){
  let ring=l,tol=.8;while(ring.length>32){ring=simplifyRing(l,tol);tol*=1.4}
  if(Math.abs(area(ring))<8)continue;
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),px=(Math.min(...xs)+Math.max(...xs))/2,pz=(Math.min(...zs)+Math.max(...zs))/2;
  const entry={...pick('lake','modern','plastic'),position:local(px,pz,m.datum),rotation:0,options:{outline:ring.map(([x,z])=>[+(x-px).toFixed(2),+(z-pz).toFixed(2)]),shore:'none'},layer:'water'};
  try{landscapePlan(pick('lake'),entry.options);out.push(entry)}catch(e){diagnostics?.push({type:'lake',action:'invalid-shoreline',reason:e.message,position:entry.position})}
 }
 for(const c of m.crossings)if(own(...c.at))out.push({...pick('intersection','modern','asphalt'),position:local(c.at[0],c.at[1],c.y),rotation:c.rotation,options:{road:c.road,kind:c.kind,crosswalks:true},layer:'road'});
 for(const r of m.roads)for(const piece of clip(r.path,x0,z0,x0+T,z0+T)){
  const p=cleanPath(piece);if(p.length<2||lengthOf(p)<1)continue;
  const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]),px=(Math.min(...xs)+Math.max(...xs))/2,pz=(Math.min(...zs)+Math.max(...zs))/2,py=Math.min(...p.map(q=>q[2]));
  const path=p.map(q=>[+(q[0]-px).toFixed(3),+(q[1]-pz).toFixed(3),+(q[2]-py).toFixed(3)]);
  const position=local(px,pz,py);
  const treatment=repairBends&&m.id==='niagara_on_the_lake'?specialRoute(r.type,path,position,i,j):null;
  const fitted=treatment?.path??(repairBends?recoverStreet(r.type,path,r.sides):path);
  try{validatePath(fitted)}catch(e){
   diagnostics?.push({type:r.type,position:local(px,pz,py),path,reason:e.message,action:'invalid-path'});continue
  }
  if(treatment)diagnostics?.push({type:r.type,action:'route',repair:treatment.repair,position,path,fitted});
  else if(fitted!==path)diagnostics?.push({type:r.type,action:'bend',position:local(px,pz,py),path,fitted});
  out.push({...pick(r.type,'modern'),position:local(px,pz,py),rotation:0,options:{path:fitted,sides:r.sides,...treatment},layer:CAR.includes(r.type)?'road':'path'});
 }
 for(const h of m.houses)if(own(...h.c)){
  const parcel=repairBends&&m.id==='niagara_on_the_lake'?parcelFor(h):null;
  if(parcel)diagnostics?.push({type:'outline_building',action:'parcel',repair:parcel,position:local(h.c[0],h.c[1],h.y),options:h.options});
  out.push({...pick('outline_building',h.skinEntry?.style??place.style,h.material),...h.skinEntry,position:local(h.c[0],h.c[1],h.y),rotation:0,options:parcel?{...h.options,parcel}:h.skinEntry?h.options:{...h.options,mappedUse:h.kind},layer:h.kind==='shed'?'shed':'building',...(h.name?{label:h.name}:{})});
 }
 for(const l of m.lights)if(own(l.x,l.z))out.push({...pick('streetlight'),position:local(l.x,l.z,l.y),rotation:l.rotation,layer:'light'});
 if(trees){
  // Groves of one species within 24 m blocks, up to the plant cap.
  const groups=new Map();
  for(const t of m.trees)if(own(t.x,t.z)){const k=t.type+'|'+Math.floor((t.x-x0)/24)+','+Math.floor((t.z-z0)/24);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t)}
  for(const [k,list] of groups)for(let s=0;s<list.length;s+=7){
   const part=list.slice(s,s+7),gx=part.reduce((a,t)=>a+t.x,0)/part.length,gz=part.reduce((a,t)=>a+t.z,0)/part.length,gy=Math.min(...part.map(t=>m.height(t.x,t.z)));
   out.push({...pick(part[0].type,'modern'),position:local(gx,gz,gy),rotation:0,options:{seed:(m.seed*31+s+k.length)%999999,season:'summer',points:part.map(t=>[+(t.x-gx).toFixed(2),+(t.z-gz).toFixed(2),+(m.height(t.x,t.z)-gy).toFixed(2)])},layer:'trees'});
  }
 }
 return out;
}
const PRIORITY=['terrain','water','road','building','path','shed','light','trees'];
// Everything a tile needs: placements packed into live sections, the ground
// levelled under them and under neighbouring tiles' features near the edge.
export function townTile(m,i,j,{season='summer',diagnostics=null,repairBends=true}={}){
 if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=m.cols||j>=m.rows)throw Error('No such town tile');
 const all=tileEntries(m,i,j,{diagnostics,repairBends}).map(e=>e.layer==='trees'?{...e,options:{...e.options,season}}:e);
 // Pack by priority, largest first within each layer, into 96-row sections.
 // A piece that will not build gets a simpler variant (a straighter road, a
 // lower or flat-roofed building) before it is left out.
 const dropped={},sized=[];
 for(const e of all){
  const {layer,label,...entry}=e,tries=[entry];
  if(entry.options?.path&&!entry.options.repair)for(const tol of [1,2.5,5]){const p=simplify(entry.options.path,tol);if(p.length<entry.options.path.length)tries.push({...entry,options:{...entry.options,path:p}})}
  if(entry.type==='outline_building'&&!entry.uid&&!entry.options.parcel){const o=entry.options;tries.push({...entry,options:{...o,detail:'low'}},{...entry,options:{...o,floors:1,detail:'low'}},{...entry,options:{...o,floors:1,roof:'flat',porch:'none',chimney:false,widowsWalk:false,detail:'low'}})}
  let done=false,reason='Section triangle limit';
  for(const t of tries){try{const rows=compositionRows([t]),tris=trianglesOf(rows);if(tris>SECTION_TRIANGLES)continue;sized.push({entry:t,layer,label,rows:rows.length,tris});done=true;break}catch(error){reason=error.message}}
  if(!done&&(entry.options?.repair||entry.options?.parcel))throw Error('Mapped feature failed: '+reason);
  if(!done&&entry.uid)throw Error('Reviewed lot failed geometry or budget: '+entry.uid);
  if(!done){
   dropped.invalid=(dropped.invalid??0)+1;
   diagnostics?.push({type:entry.type,layer,action:'rejected',reason,position:entry.position,options:entry.options});
  }
 }
 const bins=[];
 for(const layer of PRIORITY)for(const s of sized.filter(s=>s.layer===layer).sort((a,b)=>b.rows-a.rows)){
  const count=bins.reduce((a,b)=>a+b.items.length,0);
  let bin=count<PLACEMENTS?bins.find(b=>b.rows+s.rows<=SECTION_ROWS&&b.tris+s.tris<=SECTION_TRIANGLES):null;
  if(!bin&&count<PLACEMENTS&&bins.length<SECTIONS){bin={rows:0,tris:0,items:[]};bins.push(bin)}
  if(!bin&&(s.entry.options?.repair||s.entry.options?.parcel))throw Error('No capacity for a repaired map feature');
  if(!bin&&s.entry.uid)throw Error('No capacity for reviewed lot '+s.entry.uid);
  if(!bin){dropped[layer]=(dropped[layer]??0)+1;continue}
  bin.rows+=s.rows;bin.tris+=s.tris;bin.items.push(s);
 }
 const kept=bins.flatMap(b=>b.items),entries=kept.map(s=>s.entry);
 // Neighbouring tiles' roads, crossings, buildings and water that reach this
 // tile's ground are levelled into it too, so tiles meet without steps.
 const near=[];
 for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++){
  if((a===i&&b===j)||a<0||b<0||a>=m.cols||b>=m.rows)continue;
  for(const e of tileEntries(m,a,b,{trees:false,repairBends}))if(e.layer!=='terrain'&&e.layer!=='light'){const {layer,label,...entry}=e;near.push({...entry,position:[entry.position[0]+(a-i)*T,entry.position[1],entry.position[2]+(b-j)*T]})}
 }
 const reach=T/Math.SQRT2+8,edge=terrainBasins(near,entries[0]).filter(bs=>bs.points.some((p,k)=>Math.hypot(...p)<reach||k&&segDist([0,0],bs.points[k-1],p)<reach));
 entries[0]={...entries[0],options:{...entries[0].options,edge:edge.slice(0,128)}};
 const placed=carveTerrain(entries);
 const rows=kept.reduce((a,s)=>a+s.rows,0);
 return {entries:placed,labels:kept.map(s=>s.label??null),stats:{placements:placed.length,rows,triangles:kept.reduce((a,s)=>a+s.tris,0),sections:bins.length,dropped,
  counts:Object.fromEntries(PRIORITY.map(l=>[l,kept.filter(s=>s.layer===l).length]))}};
}
// Tile overview for the editor's town map: what each tile holds, cheaply.
export function townSummary(m){
 const cells=Array.from({length:m.rows},()=>Array.from({length:m.cols},()=>({houses:0,roads:0,water:false})));
 const cellOf=(x,z)=>cells[Math.floor(z/T)]?.[Math.floor(x/T)];
 for(const h of m.houses){const c=cellOf(...h.c);if(c)c.houses++}
 for(const r of m.roads)for(const p of r.path){const c=cellOf(p[0],p[1]);if(c)c.roads++}
 return cells;
}
