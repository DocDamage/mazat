import {planner} from './plan.js';
import {stripPlan,slabBuilder,validatePath,roadReach,crossingReach} from './roads.js';
import {TERRAIN,TERRAIN_SURFACES,TERRAIN_SIZES,WATER,SHORES} from './landscape-catalog.js';
// Ground and water for whole places. Terrain is a grid of sealed heightfield
// tiles sampled from one continuous height function (a preset, or baked
// elevation for real places), so tiles meet seamlessly. Water bodies are flat
// slabs tagged surface:'water' so engines can make them swimmable volumes.
export {TERRAIN,TERRAIN_SURFACES,TERRAIN_SIZES,WATER,SHORES};
const TILE=16,CELLS=16,EPS=1e-6;
const LAKE='#3d7896',RIVER='#4a86a0',CANAL='#4f7f86',SEA='#3a7a99',SAND='#d8c79a',WET='#b9a77c',ROCK='#8d8a82',GRASS='#6f8f4e',STONE='#9c968a',PAVING='#b3ab9c';
// Seeded value noise with smooth interpolation, summed over octaves.
function noise(seed){
 const hash=(i,j)=>{let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(seed+1,2246822519);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967295*2-1};
 const smooth=t=>t*t*(3-2*t);
 const value=(x,z)=>{const i=Math.floor(x),j=Math.floor(z),a=smooth(x-i),b=smooth(z-j);return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b};
 return (x,z,octaves=3)=>{let s=0,amp=1,f=1,n=0;for(let o=0;o<octaves;o++){s+=amp*value(x*f+o*17.3,z*f-o*9.1);n+=amp;amp*=.5;f*=2}return s/n};
}
const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
// Height (m) at local x,z of a terrain placement of side S.
export function terrainHeight(type,{seed=1,relief=1,size=32}={}){
 const n=noise(seed),S=size,a=(seed%360)*Math.PI/180;
 const f={
  flat_ground:(x,z)=>.05+.04*n(x/9,z/9),
  rolling_hills:(x,z)=>1.8+1.6*n(x/38,z/38)+.35*n(x/11,z/11),
  hills:(x,z)=>4.5+5*n(x/26,z/26)+.8*n(x/8,z/8),
  // Inland plateau falling to a shore along +z, like a lakeside bluff.
  bluff:(x,z)=>{const edge=S*.1+3*n(x/22,0);return 7*(1-smoothstep(edge-4,edge+4,z))+.25*n(x/7,z/7)},
  valley:(x,z)=>1+8*Math.pow(Math.abs(x)/(S/2),1.5)+.9*n(x/14,z/14),
  mountainside:(x,z)=>18*Math.pow(smoothstep(S/2,-S/2,z),1.3)+2.5*Math.abs(n(x/12,z/12)),
  dunes:(x,z)=>2.4+1.8*Math.sin((x*Math.cos(a)+z*Math.sin(a))/6+1.5*n(x/20,z/20))+.5*n(x/7,z/7)+1.8
 }[type];
 if(!f)throw Error('Unknown terrain');
 return (x,z)=>Math.max(0,Math.min(30,f(x,z)*relief));
}
// Baked elevation: a square grid of heights covering the placement, sampled bilinearly.
function bakedHeight({cells,values},S){
 if(!Number.isInteger(cells)||cells<2||cells>128||!Array.isArray(values)||values.length!==(cells+1)**2||!values.every(v=>Number.isFinite(v)&&v>=-8&&v<=30))throw Error('Invalid baked heights');
 return (x,z)=>{
  const u=Math.max(0,Math.min(cells,(x+S/2)/S*cells)),v=Math.max(0,Math.min(cells,(z+S/2)/S*cells)),i=Math.min(cells-1,Math.floor(u)),j=Math.min(cells-1,Math.floor(v)),a=u-i,b=v-j,at=(p,q)=>values[q*(cells+1)+p];
  return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
 };
}
// ---- Basins: water carves the ground it lies on ----
// A basin is stored in the terrain's own options, in its local frame, so every
// placement still plans on its own. area: a lake outline. line: a centre line
// with signed lateral ranges (left of travel is positive) for water and banks.
// level is the water placement's height; bank is how far above it the bank sits.
const BLEND=6;
function validateBasins(list){
 if(!Array.isArray(list)||list.length>128)throw Error('Invalid terrain basins');
 for(const b of list){
  const pts=b?.points,num=v=>Number.isFinite(v)&&Math.abs(v)<=200;
  if(!['area','line'].includes(b?.kind)||!Array.isArray(pts)||pts.length<2||pts.length>32||pts.some(q=>!Array.isArray(q)||q.length!==2||!q.every(num))||![b.level,b.floor,b.bank].every(num))throw Error('Invalid terrain basins');
  if(b.kind==='area'&&!(b.width>=0&&b.width<=10))throw Error('Invalid terrain basins');
  if(b.kind==='line'&&(![...b.water,...b.banks].every(num)||b.levels!==undefined&&(!Array.isArray(b.levels)||b.levels.length!==pts.length||!b.levels.every(num))))throw Error('Invalid terrain basins');
 }
}
const segDist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l:0,c=Math.max(0,Math.min(1,t));return {t,d:Math.hypot(p[0]-a[0]-dx*c,p[1]-a[1]-dz*c),s:l?((p[1]-a[1])*dx-(p[0]-a[0])*dz)/Math.sqrt(l)*-1:0}};
// Returns where p lies against a basin: 'water', 'bank', or the distance beyond the bank.
function zone(b,p){
 if(b.kind==='area'){
  let inside=false;const P=b.points;
  for(let i=0,j=P.length-1;i<P.length;j=i++){const [xi,zi]=P[i],[xj,zj]=P[j];if((zi>p[1])!==(zj>p[1])&&p[0]<(xj-xi)*(p[1]-zi)/(zj-zi)+xi)inside=!inside}
  if(inside)return ['water',b.level];
  const d=Math.min(...P.map((a,i)=>segDist(p,a,P[(i+1)%P.length]).d));
  return [d<=b.width?'bank':d-b.width,b.level];
 }
 let best=null;const last=b.points.length-2;
 for(let i=0;i<=last;i++){const r=segDist(p,b.points[i],b.points[i+1]);if(!best||r.d<best.d)best={...r,i}}
 const [w0,w1]=b.water,[b0,b1]=b.banks;
 // Only the line's own two ends are open; around a bend's outer corner the
 // nearest point is the bend itself, still alongside the water.
 // A sloping road gives each point its own level, blended along the segment.
 const t=Math.max(0,Math.min(1,best.t)),level=b.levels?b.levels[best.i]+(b.levels[best.i+1]-b.levels[best.i])*t:b.level;
 if(best.i===0&&best.t<0||best.i===last&&best.t>1)return [best.d,level];
 // segDist's s is measured to the right; flip so left of travel is positive.
 const lat=-Math.sign(best.s)*best.d;
 if(lat>=w0&&lat<=w1&&w1>w0)return ['water',level];
 if(lat>=b0&&lat<=b1)return ['bank',level];
 return [lat<b0?b0-lat:lat-b1,level];
}
// Pads level the ground under a reviewed building's porch, ramp and foundation.
// They fade out before every other basin, so a road, bed or neighbour keeps its
// own ground, and with no pads the result is exactly the one below.
const PAD=4;
function carve(height,basins){
 const pads=basins.filter(b=>b.pad),fixed=basins.filter(b=>!b.pad),ground=carveFixed(height,fixed);
 if(!pads.length)return ground;
 return (x,z)=>{
  const h=ground(x,z),away=fixed.map(b=>{const w=zone(b,[x,z])[0];return typeof w==='number'?w:0});
  let pull=0,sum=0;
  for(const b of pads){
   const w=zone(b,[x,z])[0],d=typeof w==='number'?w:0;if(d>=PAD)continue;
   let free=1;fixed.forEach((f,i)=>{if(f.owner!==b.owner)free=Math.min(free,smoothstep(1.5,3,away[i]))});
   const k=free*(1-smoothstep(0,PAD,d));pull+=k*(b.level+b.bank-h);sum+=k;
  }
  return h+pull/Math.max(1,sum);
 };
}
function carveFixed(height,basins){
 return (x,z)=>{
  // Water wins over a neighbour's bank, and a bank over a blend, so a river
  // mouth never fills the lake it runs into.
  const h=height(x,z),zones=basins.map(b=>{const [w,level]=zone(b,[x,z]);return [b,w,level]});
  const wet=zones.filter(([,w])=>w==='water');if(wet.length)return Math.min(...wet.map(([b,,l])=>b.floor+l-b.level));
  // Overlapping banks average, so the result never depends on basin order.
  const banks=zones.filter(([,w])=>w==='bank');if(banks.length)return banks.reduce((a,[b,,l])=>a+l+b.bank,0)/banks.length;
  const near=zones.filter(([,w])=>w<BLEND).sort((p,q)=>p[1]-q[1])[0];
  if(!near)return h;
  const t=near[1]/BLEND,k=t*t*(3-2*t);return (near[2]+near[0].bank)*(1-k)+h*k;
 };
}
// Beds are deep enough to swim in; engines turn water pieces into volumes.
const BASIN={lake:{bank:.1,floor:-2.5},river:{bank:.2,floor:-2},canal:{bank:.45,floor:-.6},beach:{bank:.08,floor:-2}};
// Ground sits just under roads, intersections and buildings so they rest on it.
const SEAT=-.03,ROAD_TYPES=['street','main_street','country_road','gravel_lane','footpath'];
// World-space pads of a reviewed building, from the plan of what stands on ground.
function worldPads(e){
 if(e.type!=='outline_building'||!e.pads)return [];
 const a=(e.rotation??0)*Math.PI/180,[px,py,pz]=e.position,put=([x,z])=>[px+x*Math.cos(a)+z*Math.sin(a),pz-x*Math.sin(a)+z*Math.cos(a)];
 return e.pads.map(p=>({kind:'area',points:p.map(put),width:1.2,level:py,bank:SEAT,floor:py+SEAT,pad:true,owner:e.uid}));
}
// World-space basin for a water body, road, intersection or outline building;
// null for anything that leaves the ground alone.
function worldBasin(e){
 const o=e.options??{},a=(e.rotation??0)*Math.PI/180,[px,py,pz]=e.position,put=([x,z])=>[px+x*Math.cos(a)+z*Math.sin(a),pz-x*Math.sin(a)+z*Math.cos(a)];
 if(ROAD_TYPES.includes(e.type)){
  const path=o.path??[[-6,0],[6,0]],r=roadReach(e.type,o.sides??'both');
  return {kind:'line',points:path.map(put),levels:path.map(p=>py+(p[2]??0)),water:[0,0],banks:[-r,r],level:py,bank:SEAT,floor:py+SEAT};
 }
 if(e.type==='intersection'){const r=crossingReach(o.road??'street');return {kind:'area',points:[[-r,-r],[r,-r],[r,r],[-r,r]].map(put),width:0,level:py,bank:SEAT,floor:py+SEAT}}
 if(e.type==='outline_building'&&o.outline)return {kind:'area',points:o.outline.map(put),width:1.2,level:py,bank:SEAT,floor:py+SEAT,...(e.pads?{owner:e.uid}:{})};
 if(!Object.hasOwn(WATER,e.type))return null;
 const {bank,floor}=BASIN[e.type];
 if(e.type==='lake'){const outline=o.outline??[[-6,-4],[6,-5],[8,3],[-5,5]];return {kind:'area',points:outline.map(put),width:(o.shore??'sand')==='none'?0:2.5,level:py,bank,floor:py+floor}}
 const w=o.width??{river:10,canal:6,beach:10}[e.type],h=w/2;
 const [water,banks]={river:[[-h,h],[-h-2,h+2]],canal:[[-h,h],[-h-2.3,h+2.3]],beach:[[-2-w,-2],[-2-w,6]]}[e.type];
 // Rotating a path keeps left as left, so lateral ranges carry over.
 return {kind:'line',points:(o.path??[[-12,0],[12,0]]).map(put),water,banks,level:py,bank,floor:py+floor};
}
// Write the basin of every water body over each terrain into that terrain's
// options. Run before each commit so moved or removed water updates the ground.
// Basins of the given placements, in the local frame of one terrain placement.
export function terrainBasins(entries,e){
 const basins=[...entries.map(worldBasin).filter(Boolean),...entries.flatMap(worldPads)];
 const S=e.options?.size??32,a=(e.rotation??0)*Math.PI/180,[tx,ty,tz]=e.position,reach=S/Math.SQRT2+BLEND+12;
  // World to terrain-local: undo the placement's offset and turn.
  const local=([x,z])=>{const dx=x-tx,dz=z-tz;return [+(dx*Math.cos(a)-dz*Math.sin(a)).toFixed(3),+(dx*Math.sin(a)+dz*Math.cos(a)).toFixed(3)]};
  // Water first, so a full basin list still keeps every lake and river.
  const near=basins.filter(b=>b.points.some(p=>Math.hypot(p[0]-tx,p[1]-tz)<reach)||b.points.some((p,i)=>i&&segDist([tx,tz],b.points[i-1],p).d<reach)).sort((p,q)=>(q.floor<q.level+SEAT)-(p.floor<p.level+SEAT)||!!p.pad-!!q.pad).slice(0,128);
  return near.map(b=>({...b,points:b.points.map(local),level:+(b.level-ty).toFixed(3),floor:+(b.floor-ty).toFixed(3),...(b.levels?{levels:b.levels.map(v=>+(v-ty).toFixed(3))}:{})}));
}
// Write the basins of every water body, road, crossing and outline building
// over each terrain into that terrain's options. Run before each commit so
// moved or removed placements update the ground. options.edge (basins of
// features beyond this plan, such as a neighbouring town tile) is kept as is.
export function carveTerrain(entries){
 return entries.map(e=>{
  if(!Object.hasOwn(TERRAIN,e.type))return e;
  const near=terrainBasins(entries.filter(x=>x!==e&&!Object.hasOwn(TERRAIN,x.type)),e),{basins:_,...options}=e.options??{};
  return near.length?{...e,options:{...options,basins:near}}:{...e,options};
 });
}
function terrainPlan(s,options){
 const o={size:32,relief:1,seed:1,surface:'grass',...options},S=o.size;
 if(!TERRAIN_SIZES.includes(S)||!(o.relief>=0&&o.relief<=2)||!Number.isInteger(o.seed)||o.seed<0||o.seed>2**31||!Object.hasOwn(TERRAIN_SURFACES,o.surface))throw Error('Invalid terrain options');
 if(o.basins!==undefined)validateBasins(o.basins);if(o.edge!==undefined)validateBasins(o.edge);
 const all=[...o.basins??[],...o.edge??[]],base=o.heights?bakedHeight(o.heights,S):terrainHeight(s.type,o),height=all.length?carve(base,all):base,colour=TERRAIN_SURFACES[o.surface],{rows,box}=planner({...s,size:'standard'});
 const tiles=S/TILE;
 for(let tj=0;tj<tiles;tj++)for(let ti=0;ti<tiles;ti++){
  const x0=-S/2+ti*TILE,z0=-S/2+tj*TILE,H=[];
  for(let j=0;j<=CELLS;j++)for(let i=0;i<=CELLS;i++)H.push(height(x0+TILE*i/CELLS,z0+TILE*j/CELLS));
  const top=Math.max(...H),base=Math.min(0,Math.min(...H))-1,cy=(top+base)/2,h=top-base+.02;
  box('tile'+ti+'_'+tj,[x0+TILE/2,cy,z0+TILE/2],[TILE,h,TILE],[],s.material,'plain',[0,0,0,1],'heightfield');
  const row=rows.at(-1);row.cells=CELLS;row.heights=H.map(v=>+(v-cy).toFixed(4));row.surface='ground';
  row.colors={mat_ext:colour,mat_int:colour,mat_trim:colour};
 }
 return rows;
}
// ---- Water ----
function area(p){let a=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];a+=q[0]*r[1]-r[0]*q[1]}return a/2}
const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
function validatePolygon(p){
 if(!Array.isArray(p)||p.length<3||p.length>32||p.some(q=>!Array.isArray(q)||q.length!==2||!q.every(v=>Number.isFinite(v)&&Math.abs(v)<=60)))throw Error('Draw a lake of 3–32 points within 60 m of its centre');
 for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){
  const a=p[i],b=p[(i+1)%p.length],c=p[j],d=p[(j+1)%p.length];
  if(Math.hypot(a[0]-c[0],a[1]-c[1])<.5)throw Error('Lake points must be at least 0.5 m apart');
  if(Math.sign(cross(a,b,c))*Math.sign(cross(a,b,d))<0&&Math.sign(cross(c,d,a))*Math.sign(cross(c,d,b))<0)throw Error('Lake outline crosses itself');
 }
 if(Math.abs(area(p))<4)throw Error('Lake is too small');
}
// Ear-clip the outline, then merge neighbouring pieces while they stay convex.
function convexParts(poly){
 const p=area(poly)>0?poly:poly.slice().reverse(),idx=p.map((_,i)=>i),tris=[];
 const inside=(q,a,b,c)=>cross(a,b,q)>=-EPS&&cross(b,c,q)>=-EPS&&cross(c,a,q)>=-EPS;
 let guard=0;
 while(idx.length>3&&guard++<2000){
  let cut=false;
  for(let k=0;k<idx.length;k++){
   const ia=idx[(k+idx.length-1)%idx.length],ib=idx[k],ic=idx[(k+1)%idx.length],[a,b,c]=[p[ia],p[ib],p[ic]];
   if(cross(a,b,c)<=EPS)continue;
   if(idx.some(j=>j!==ia&&j!==ib&&j!==ic&&inside(p[j],a,b,c)))continue;
   tris.push([ia,ib,ic]);idx.splice(k,1);cut=true;break;
  }
  if(!cut)throw Error('Lake outline could not be filled');
 }
 tris.push(idx.slice());
 const convex=ring=>ring.every((_,i)=>cross(p[ring[i]],p[ring[(i+1)%ring.length]],p[ring[(i+2)%ring.length]])>=-EPS);
 let parts=tris.map(t=>t.slice()),merged=true;
 while(merged){
  merged=false;
  for(let a=0;a<parts.length&&!merged;a++)for(let b=a+1;b<parts.length&&!merged;b++){
   const A=parts[a],B=parts[b];
   for(let i=0;i<A.length&&!merged;i++){
    const u=A[i],v=A[(i+1)%A.length],j=B.findIndex((x,k)=>x===v&&B[(k+1)%B.length]===u);
    if(j<0)continue;
    const ring=[...A.slice(i+1),...A.slice(0,i+1)];
    // ring starts at v and ends at u; append B's other vertices from after u back to before v.
    const rest=[];for(let k=(j+2)%B.length;k!==j;k=(k+1)%B.length)rest.push(B[k]);
    const join=[...ring,...rest];
    if(join.length<=12&&convex(join)){parts.splice(b,1);parts[a]=join;merged=true}
   }
  }
 }
 return parts.map(r=>r.map(i=>p[i]));
}
function lakePlan(s,o){
 const outline=o.outline??[[-6,-4],[6,-5],[8,3],[-5,5]],shore=o.shore??'sand';
 validatePolygon(outline);if(!SHORES.includes(shore))throw Error('Invalid shore');
 const ccw=area(outline)>0?outline:outline.slice().reverse();
 // Shore: a closed strip just outside the water's edge.
 const layers=shore==='none'?[]:[['shore',[-2.5,0],[0,.14],shore==='rock'?'stone':'concrete',{sand:SAND,rock:ROCK,grass:GRASS}[shore]]];
 const extra=b=>{for(const [i,part] of convexParts(ccw).entries()){b.slab('water'+i,part,-.45,.04,[],'plastic',LAKE);b.rows.at(-1).surface='water'}};
 if(!layers.length){const b=slabBuilder(s);extra(b);return b.rows}
 return stripPlan(s,[...ccw,ccw[0]],layers,{extra});
}
function pathWater(s,o){
 const path=o.path??[[-12,0],[12,0]];validatePath(path);
 const w=o.width??{river:10,canal:6,beach:10}[s.type];
 if(!(w>=3&&w<=30))throw Error('Water width must be 3–30 m');
 const h=w/2,water=(id,d0,d1,colour,y0=-.45)=>[id,[d0,d1],[y0,.04],'plastic',colour,'water'];
 const layers={
  river:[water('water',-h,h,RIVER),['bankL',[h,h+2],[0,.28],'stone',GRASS],['bankR',[-h-2,-h],[0,.28],'stone',GRASS]],
  canal:[water('water',-h,h,CANAL,-.55),['wallL',[h,h+.5],[-.6,.55],'stone',STONE],['wallR',[-h-.5,-h],[-.6,.55],'stone',STONE],['towL',[h+.5,h+2.3],[0,.5],'stone',PAVING],['towR',[-h-2.3,-h-.5],[0,.5],'stone',PAVING]],
  // Land on the left of the drawn line, sea on the right.
  beach:[['sand',[0,6],[0,.14],'concrete',SAND],['wet',[-2,0],[0,.08],'concrete',WET],water('sea',-2-w,-2,SEA)]
 }[s.type];
 return stripPlan(s,path,layers);
}
export function landscapePlan(s,options={}){
 if(Object.hasOwn(TERRAIN,s.type))return terrainPlan(s,options);
 if(s.type==='lake')return lakePlan(s,options);
 if(Object.hasOwn(WATER,s.type))return pathWater(s,options);
 throw Error('Unknown landscape type');
}
