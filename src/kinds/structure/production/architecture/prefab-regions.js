import {Quaternion,Vector3} from 'three';
import {BUILDINGS,SIZES,selection} from './catalog.js';
import {furnish} from './furnishings.js';
import {planner} from './plan.js';
import {motionParts} from './extra-motion.js';
import {transformMotion} from './mechanisms.js';

const rise=2.8, up=new Vector3(0,1,0);
function tower(s,d,levels) {
 const size=SIZES[s.size], lift={...s,type:'lift_tower',material:'steel',stops:levels};
 const p=planner(lift), rows=motionParts(lift,p), offset=new Vector3(0,.12,-d/2-2.7).multiplyScalar(size);
 const links=[];
 // Attach an actual pit footing under the rails. Each landing butts against
 // the host deck, leaving the central passage free throughout the travel.
 const pit=p.box('pit',[0,-.06,.515],[3,.12,4.37],[],'reinforced_concrete','plain');
 for(const r of rows)if(r.id!==pit&&!r.supports.length)r.supports=[pit];
 for(let level=0;level<levels;level++)for(const side of [-1,1]){
  const x=side*.995,y=.18+level*rise,name='guard'+level+'_'+(side+1);
  const pane=p.box(name,[x,y+.47,2.12],[.08,.94,1.16],['landing'+level],'glass','glass');
  p.box(name+'_cap',[x,y+.98,2.12],[.11,.08,1.16],[pane],'steel');
 }
 for(const r of rows){
  r.center=new Vector3(...r.center).add(offset).toArray();
  if(r.motion)r.motion.pivot=new Vector3(...r.motion.pivot).add(offset).toArray();
  if(!r.supports.length)links.push({id:r.id,source:'foundation'});
 }
 return {id:'lift',rows,links};
}

// Complete furniture assemblies truncated by the base shell budget. Existing
// pieces remain in the shell. Additional members keep their actual parent IDs.
function fitout(s,w,d,levels,level,roof,lot=false){
 const {rows,box:B,bar:A}=planner(s),tag='f'+level+'_';
 const deck=level?'f'+(level-1)+'_deck':'foundation', y=.3+level*rise;
 const upper=level<levels-1?tag+'deck':roof==='none'?null:roof==='gable'||roof==='hip'?'ridge':'roof';
 furnish(B,s,level,w,d,y,[deck],{floors:levels,lot,full:true});
 if(levels>1){
  // Lintel clears both a rider and the call panel at each rear portal.
  B(tag+'portal',[0,y+2.38,-d/2+.1],[1.4,.32,.2],[tag+'rear0'],'steel','horizontal');
  if(level){
   const sill=levels>=3?tag+'frontglass':tag+'frontsill';
   B(tag+'sunshade',[0,y+2.36,d/2+.24],[3.24,.105,.48],[tag+'frontlintel'],'aluminum','horizontal');
   B(tag+'ledge',[0,y+.68,d/2+.135],[3.12,.09,.27],[sill],'stone');
  }
  if(level<levels-1){
   const run=Math.min(d-2.7,4.2),x=-w/2+1.69,count=levels===4?12:13;
   const pts=[0,count-1].map(i=>[x,y+(i+1)*rise/count,-run/2+(i+.5)*run/count]);
   const posts=pts.map((v,j)=>A(tag+'railpost'+j,v,[x,v[1]+.86,v[2]],.055,.055,[tag+'step'+(j?count-1:0)],'steel'));
   A(tag+'rail',[x,pts[0][1]+.86,pts[0][2]],[x,pts[1][1]+.86,pts[1][2]],.055,.07,posts,'steel');
  }
 }
 // A partition-mounted display and console give public, residential and
 // industrial floors distinct fixtures with readable silhouettes.
 if(lot||levels===4){
  const width=w/2-1.2;
  B(tag+'partition',[1+width/2,y+1.15,0],[width,2.3,.13],[deck],'drywall','panel');
 }
 const sign=tag+'partition',x=w*.26;
 const service=['factory','warehouse','bunker','outpost','station'].includes(s.type);
 const home=['house','apartment','mansion','hotel'].includes(s.type);
 const frame=B(tag+'display_frame',[x,y+1.53,.114],[1.06,.69,.098],[sign],home?'wood':'steel');
 B(tag+'display_face',[x,y+1.53,.18],[.94,.57,.034],[frame],service?'copper':s.type==='school'?'plaster':'glass','panel');
 if(service){
  for(let i=0;i<3;i++)B(tag+'breaker'+i,[x-.28+.28*i,y+.87,.14],[.19,.29,.15],[sign],i?'plastic':'copper');
 }else if(home){
  const rack=B(tag+'media_shelf',[x,y+.88,.23],[1.08,.08,.33],[sign],'wood');
  B(tag+'receiver',[x,y+.977,.235],[.59,.114,.265],[rack],'steel','horizontal');
 }else{
  B(tag+'directory',[x,y+.83,.105],[.82,.31,.08],[sign],'aluminum','horizontal');
 }
 if(upper){
  // Fasten directly to the soffit or suspend from the ridge beam.
  const lift=Math.min(2,d*.26),slope=2*lift/d;
  const setback=Math.max(.1,.085*Math.hypot(1,slope)+.013*slope);
  const top=y+rise-.16+(upper==='ridge'?lift-setback:0);
  const stem=B(tag+'drop',[0,(y+2.48+top)/2,0],[.055,top-y-2.48,.026],[upper],'steel');
  const housing=B(tag+'ceiling_light',[0,y+2.435,0],[1.35,.09,.36],[stem],home?'wood':'aluminum');
  B(tag+'diffuser',[0,y+2.366,0],[1.22,.048,.31],[housing],'glass','glass');
 }
 if(!level){
  const outer=B(tag+'bell',[w*.26,y+1.34,d/2+.046],[.21,.31,.092],[tag+'frontjamb2'],'steel','vertical');
  B(tag+'button',[w*.26,y+1.34,d/2+.12],[.12,.12,.056],[outer],'copper');
 }
 // Spare bay opposite the stair in apartment, hotel and tower layouts.
 if(levels>1&&w>=9.8&&w<10.8&&d>=8){
  const cx=-w/2+3.28,cz=-d*.25;
  const screen=B(tag+'washroom_screen',[cx,y+1.12,cz-1.02],[1.63,2.24,.105],[deck],'drywall','panel');
  B(tag+'washroom_side',[cx-.76,y+1.12,cz],[.11,2.24,1.93],[deck],'drywall','panel');
  B(tag+'washroom_return',[cx+.76,y+1.12,cz-.48],[.11,2.24,.97],[deck],'drywall','panel');
  const wc=B(tag+'pan',[cx,y+.19,cz-.39],[.49,.38,.69],[deck],'ceramic','plain',undefined,'round');
  B(tag+'cistern',[cx,y+.51,cz-.855],[.54,.74,.22],[screen],'ceramic');
  B(tag+'seat',[cx,y+.41,cz-.43],[.49,.06,.61],[wc],'plastic','plain',undefined,'round');
  const leg=B(tag+'vanity',[cx-.47,y+.385,cz+.56],[.42,.77,.58],[deck],'wood','vertical');
  B(tag+'basin',[cx-.47,y+.83,cz+.56],[.47,.12,.64],[leg],'ceramic');
  B(tag+'mirror',[cx-.671,y+1.41,cz+.56],[.068,.71,.6],[tag+'washroom_side'],'glass','glass');
 }
 return rows;
}

function transform(rows,prefix,turn,offset){
 return rows.map(r=>({...r,id:prefix+r.id,center:new Vector3(...r.center).applyQuaternion(turn).add(new Vector3(...offset)).toArray(),
  rotation:turn.clone().multiply(new Quaternion(...r.rotation)).toArray(),supports:r.supports.map(id=>prefix+id),
  ...(r.motion?{motion:transformMotion(r.motion,turn,offset,prefix)}:{})}));
}

export function prefabExtras(s,options={},baseRows){
 const [width,depth,floors,shape]=BUILDINGS[s.type],w=options.width??width,d=options.depth??depth;
 const levels=options.floors??floors, roof=options.roof??shape, existing=new Set(baseRows.map(r=>r.id)),regions=[];
 const attach=group=>{
  const rows=group.filter(r=>!existing.has(r.id));
  if(!rows.length)return;
  const links=[],ids=new Set(rows.map(r=>r.id));
  for(const r of rows){
   const internal=r.supports.filter(id=>ids.has(id));
   if(!internal.length){
    const source=r.supports.find(id=>existing.has(id));
    if(!source)throw Error('Unresolved prefab support '+s.id+'/'+r.id);
    links.push({id:r.id,source});
   }
   r.supports=internal;
  }
  let region=regions.at(-1);
  if(!region||region.rows.length+rows.length>96){
   region={id:regions.length?'fitout2':'fitout',rows:[],links:[]};
   regions.push(region);
  }
  region.rows.push(...rows);region.links.push(...links);
 };
 if(s.type==='city_block'){
  const lotW=(w-2)/2,lotD=(d-2)/2;
  for(const [i,type] of ['house','shop','village_hall','outpost'].entries()){
   const inner=selection(type,s.style,s.size,s.material);
   const offset=[(i%2?1:-1)*(lotW/2+1),0,(i<2?-1:1)*(lotD/2+1)].map(v=>v*SIZES[s.size]);
   const turn=new Quaternion().setFromAxisAngle(up,i<2?0:Math.PI);
   attach(transform(fitout(inner,lotW,lotD,1,0,roof==='none'?'none':BUILDINGS[type][3],true),'lot'+i+'_',turn,offset));
  }
 }else{
  for(let i=0;i<levels;i++)attach(fitout(s,w,d,levels,i,roof));
  if(levels>1)regions.unshift(tower(s,d,levels));
 }
 if(new Set(regions.map(r=>r.id)).size!==regions.length||regions.length>3||regions.some(r=>r.rows.length>96))throw Error('Prefab exceeds regional limit');
 return regions;
}
