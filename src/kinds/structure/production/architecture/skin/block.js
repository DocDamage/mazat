import {Quaternion,Vector3} from 'three';
import {landscapePlan} from '../landscape.js';
import {roadReach} from '../roads.js';
import {townTile} from '../town.js';
import {TOWN_TILE as T} from '../town-places.js';
import {walkLines,offsetLine} from '../town-walks.js';
import {assignLots,lotKey} from './lots.js';
import {RAMP,reachTo,clearance,pieces} from './footing.js';
import {groundOf,standing,shifted,seams} from './ground.js';
import {STREETS,nearestStreet,closest,gap} from './frontage.js';
// Checks reviewed lots where they stand: against the street, the water, the
// trees and the houses beside them, reviewed or not. The unassigned town is the
// baseline, so a clash that is already in the map data is reported, not refused.
const BODY=.35,TRUNK=.35,HEAD=2.2,NEAR=60,REACH=45,STEP=.1,STEEP=.6;
// The last assigned town, so review, seams and neighbours share its ground.
let last=null;
function assigned(model,lots){
 const key=JSON.stringify(lots);
 if(last?.model!==model||last.key!==key)last={model,key,town:assignLots(model,lots)};
 return last.town;
}
const r2=n=>Math.round(n*100)/100+0;
// How deep two plan outlines overlap; 0 or less when a line separates them.
function overlap(a,b){
 let least=Infinity;
 for(const [p] of [[a],[b]])for(let i=0;i<p.length;i++){
  const s=p[i],e=p[(i+1)%p.length],l=gap(s,e);if(l<1e-6)continue;
  const n=[(e[1]-s[1])/l,-(e[0]-s[0])/l],range=q=>{const d=q.map(v=>v[0]*n[0]+v[1]*n[1]);return [Math.min(...d),Math.max(...d)]};
  const [a0,a1]=range(a),[b0,b1]=range(b);least=Math.min(least,Math.min(a1,b1)-Math.max(a0,b0));
 }
 return least;
}
function clash(mine,theirs){
 let worst=null;
 for(const a of mine)for(const b of theirs){
  if(Math.min(a.high,b.high)-Math.max(a.low,b.low)<.02)continue;
  const d=overlap(a.hull,b.hull);if(d>.02&&(!worst||d>worst.depth))worst={piece:a.id,other:b.id,depth:r2(d)};
 }
 return worst;
}
// What a house runs into, keyed so two versions of it can be compared.
function conflicts(model,list,house,others){
 const out=new Map(),low=list.filter(p=>p.low<house.y+HEAD),put=(k,text,depth=0,soft=false)=>{if(!out.has(k))out.set(k,{text,depth,soft})};
 for(const o of others){const c=clash(list,o.pieces);if(c)put('house '+o.key,c.piece+' overlaps '+c.other+' of '+o.name+' by '+c.depth+' m',c.depth)}
 for(const [i,r] of model.roads.entries()){
  const reach=roadReach(r.type,r.sides);
  for(let k=1;k<r.path.length;k++){
   if(gap(house.c,closest(house.c,r.path[k-1],r.path[k]))>reach+30)continue;
   const on=low.filter(p=>clearance(r.path[k-1],r.path[k],p.hull)<reach-.02),p=on.find(p=>!RAMP.test(p.id))??on[0];
   // A ramp may end on a footpath. Nothing else may, and no ramp on a street.
   if(p&&r.type==='footpath'&&RAMP.test(p.id)){put('path '+i,p.id+' meets a footpath',0,true);continue}
   if(p){put('road '+i,p.id+' stands on '+(r.name||r.type.replace('_',' ')));break}
  }
 }
 for(const p of low)if([...p.hull,[p.row.center[0]+house.c[0],p.row.center[2]+house.c[1]]].some(q=>model.wet(...q))){put('water',p.id+' stands in the water');break}
 for(const t of model.trees){const p=gap([t.x,t.z],house.c)<30&&low.find(p=>reachTo([t.x,t.z],p.hull)<TRUNK);if(p)put('tree '+t.x.toFixed(1)+','+t.z.toFixed(1),p.id+' stands on a '+t.type)}
 return out;
}
// A clear way on foot from the bottom of the entrance ramp to a walk line.
function approach(foot,out,lines,solid,trees,wet,ground){
 const gentle=(a,b)=>{const n=Math.max(1,Math.ceil(gap(a,b)*2)),l=gap(a,b)/n;let y=ground(...a);for(let k=1;k<=n;k++){const h=ground(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);if(h===null||Math.abs(h-y)>STEEP*l+.02)return false;y=h}return true};
 const clear=(a,b)=>!solid.some(p=>clearance(a,b,p.hull)<BODY)&&!trees.some(t=>gap([t.x,t.z],closest([t.x,t.z],a,b))<TRUNK+BODY)&&![0,.25,.5,.75,1].some(k=>wet(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k));
 const ends=[];
 for(const l of lines)for(let i=1;i<l.length;i++){
  const n=Math.max(1,Math.ceil(gap(l[i-1],l[i])/2));
  for(let k=0;k<=n;k++){const q=l[i-1].map((v,c)=>v+(l[i][c]-v)*k/n);if(gap(q,foot)<REACH)ends.push(q)}
 }
 let best=null;
 for(const d of [.5,2,4,7]){
  const turn=[foot[0]+out[0]*d,foot[1]+out[1]*d];if(!clear(foot,turn)||!gentle(foot,turn))break;
  for(const q of ends){const l=d+gap(turn,q);if((!best||l<best.length-1e-6)&&clear(turn,q)&&gentle(turn,q))best={length:l,path:[foot,turn,q]}}
 }
 return best;
}
// Not every street has a sidewalk on both sides; its verge will do.
const verges=model=>model.roads.filter(r=>STREETS.includes(r.type)).flatMap(r=>[-1,1].map(s=>offsetLine(r.path,s*(roadReach(r.type,r.sides)+.4)).map(q=>[q[0],q[1]])));
export function reviewBlock(model,lots){
 const town=assigned(model,lots),style=model.place.style,lines=[...walkLines(model),...verges(model)],natural=groundOf(model),ground=groundOf(town,model),built=new Map();
 const near=h=>town.houses.map((q,i)=>i).filter(i=>town.houses[i]!==h&&gap(town.houses[i].c,h.c)<NEAR);
 const of=(m,i)=>{const h=m.houses[i],k=(m===town&&h.skinEntry?'new ':'old ')+i;if(!built.has(k))try{built.set(k,pieces(h,style))}catch(e){if(h.skinEntry)throw Error('Reviewed lot '+h.skinEntry.uid+' cannot be built: '+e.message);built.set(k,[])}return built.get(k)};
 const named=h=>h.skinEntry?.uid??(h.name||'the unchanged house at '+lotKey(h));
 return town.houses.flatMap((h,i)=>{
  if(!h.skinEntry)return [];
  const list=of(town,i),around=near(h),others=m=>around.map(k=>({key:k,name:named(m.houses[k]),y:m.houses[k].y,reviewed:!!m.houses[k].skinEntry,pieces:of(m,k)}));
  const now=conflicts(model,list,h,others(town)),before=conflicts(model,of(model,i),model.houses[i],others(model));
  const notes=[],problems=[];
  // An overlap from the map data may stay, but not grow.
  for(const [k,{text,depth,soft}] of now){const old=before.get(k);if(soft)notes.push(text);else if(old&&depth<=old.depth+.1)notes.push(text+' (already so in the map data)');else problems.push(text+(old?', up from '+old.depth+' m':''))}
  const stand=standing(list,h,ground,natural),moved=shifted(model,h,others(town),natural,ground);
  problems.push(...stand.problems,...moved.problems);notes.push(...moved.notes);
  const door=list.find(p=>p.row.motion?.kind==='hinge'),ramp=list.find(p=>RAMP.test(p.id)),uid=h.skinEntry.uid;
  const out={uid,key:lotKey(h),tile:h.c.map(n=>Math.floor(n/T)),region:h.options.skin,floors:h.options.floors,problems,notes,ground:{over:stand.over,under:stand.under,levelled:stand.levelled},footing:stand.footing};
  if(!door||!ramp){problems.push('has no entrance');return [out]}
  // The ramp's own long axis points from the wall to the yard.
  const at=p=>[p.row.center[0]+h.c[0],p.row.center[2]+h.c[1]],a=at(door),b=at(ramp),axis=new Vector3(0,0,1).applyQuaternion(new Quaternion(...ramp.row.rotation));
  let dir=[axis.x,axis.z];const l=Math.hypot(...dir),s=(b[0]-a[0])*dir[0]+(b[1]-a[1])*dir[1]<0?-1:1;dir=dir.map(v=>v/l*s);
  const foot=[b[0]+dir[0]*.75,b[1]+dir[1]*.75],street=nearestStreet(model,a);
  if(street){const v=[street.at[0]-a[0],street.at[1]-a[1]];out.street=street.name;out.setback=r2(street.distance);out.facing=r2((v[0]*dir[0]+v[1]*dir[1])/(Math.hypot(...v)||1));if(out.facing<.5)notes.push('the entrance does not face '+(street.name||'the street'))}
  out.step=r2(ground(...foot)-h.y);
  if(!(Math.abs(out.step)<=STEP))problems.push('has its entrance ramp '+Math.abs(out.step)+' m '+(out.step<0?'above':'under')+' the ground');
  const solid=[...list.filter(p=>p.id!==ramp.id),...others(town).flatMap(o=>o.pieces)].filter(p=>p.low<h.y+HEAD);
  const way=approach(foot,dir,lines,solid,model.trees,model.wet,ground);
  if(!way)problems.push('has no clear way on foot from the entrance to the street');
  else{
   // From the walk line to the ramp, the door and a step inside: x, y, z.
   const inside=[a[0]-dir[0]*1.2,a[1]-dir[1]*1.2,h.y+.3];
   out.approach=[...way.path.slice().reverse(),[...a,h.y+.3],inside].map(q=>[r2(q[0]),r2(q[2]??ground(q[0],q[1])),r2(q[1])]);out.walk=r2(way.length);
  }
  return [out];
 });
}
// Restyling a lot repacks its tile. Everything else on it has to stay the same:
// ground, roads, water, trees, lights and the houses nobody assigned.
export function changedNeighbours(model,lots,tiles=null){
 const town=assigned(model,lots),cells=tiles??[...new Set(town.houses.filter(h=>h.skinEntry).map(h=>h.c.map(n=>Math.floor(n/T)).join()))].map(k=>k.split(',').map(Number)),out=[];
 const mine=new Set(town.houses.flatMap((h,i)=>h.skinEntry?[JSON.stringify(model.houses[i].outline)+model.houses[i].options.seed]:[]));
 // Pads of the reviewed lots are the one intended change; seams and shifted
 // ground are checked on the finished heights instead.
 const bare=e=>({...e,options:{...e.options,basins:e.options.basins?.filter(b=>!b.pad),edge:e.options.edge?.filter(b=>!b.pad)}});
 const same=e=>e.type==='flat_ground'?JSON.stringify(landscapePlan(e,bare(e).options).map(r=>r.heights.map(v=>Math.round((v+r.center[1])*100)))):JSON.stringify(e);
 for(const [i,j] of cells){
  const was=townTile(model,i,j).entries.filter(e=>e.type!=='outline_building'||!mine.has(JSON.stringify(e.options.outline)+e.options.seed)),now=new Set(townTile(town,i,j).entries.filter(e=>!e.uid).map(same));
  const lost=was.filter(e=>!now.has(same(e)));
  if(lost.length||was.length!==now.size)out.push({tile:[i,j],lost:lost.map(e=>e.type),added:now.size-was.length+lost.length});
 }
 return out;
}
// Steps between the tiles of reviewed lots and the tiles beside them.
export function openSeams(model,lots){
 const town=assigned(model,lots);
 return seams(town,[...new Map(town.houses.filter(h=>h.skinEntry).map(h=>h.c.map(n=>Math.floor(n/T))).map(t=>[t.join(),t])).values()],groundOf(town,model),groundOf(model));
}
// Everything an export needs to know before it writes a file.
export function approveBlock(model,lots){
 if(!lots.length)return [];
 const list=reviewBlock(model,lots),bad=list.filter(l=>l.problems.length);
 if(bad.length)throw Error('Reviewed lots do not fit the street:\n'+bad.flatMap(l=>l.problems.map(p=>'  '+l.uid+': '+p)).join('\n'));
 const steps=openSeams(model,lots);
 if(steps.length)throw Error('Reviewed lots leave steps between tiles:\n'+steps.map(s=>'  tiles '+s.tiles.join(' and ')+': '+s.step+' m').join('\n'));
 const changed=changedNeighbours(model,lots);
 if(changed.length)throw Error('Reviewed lots leave no room for their neighbours:\n'+changed.map(c=>'  tile '+c.tile+': '+c.lost.join(', ')).join('\n'));
 return list;
}
