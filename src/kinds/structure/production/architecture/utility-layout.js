// Fictional service closets assembled with the same meshes, colliders and
// damage transactions as the surrounding shell. All dimensions in local m.
import {Quaternion,Vector3} from 'three';
import {BUILDINGS,SIZES} from './catalog.js';
import {planner} from './plan.js';

function hardware(s,w,d,level,wall,deck,prefix){
 const {rows,box,bar}=planner(s),y=.3+level*2.8,x=w/2-.72,z=-d/2;
 const id=k=>prefix+'svc_'+k;
 const block=(name,c,size,parent,mat,tint,pattern='plain')=>{
  box(id(name),c,size,[parent],mat,pattern);rows.at(-1).tint=tint;
 };
 const tube=(name,a,b,diameter,parent,mat,tint)=>{
  bar(id(name),a,b,diameter,diameter,[parent],mat,'round');rows.at(-1).tint=tint;
 };
 // The isolated plastic switch bank remains a possible ignition site when
 // either the feeder or the panel has fractured. All three bear on the wall.
 block('panel',[x,y+1.32,z+.287],[.421,.58,.174],wall,'steel','#344857','vertical');
 block('fuel',[x,y+1.712,z+.27],[.416,.196,.14],wall,'plastic','#edaf4b','rib');
 tube('wire',[x,y+1.81,z+.244],[x,y+2.575,z+.244],.088,wall,'copper','#ba6335');
 const pipeX=x-.473;
 tube('pipe',[pipeX,y,z+.28],[pipeX,y+2.575,z+.28],.16,wall,'copper','#368eb6');
 block('valve',[pipeX,y+1.12,z+.405],[.32,.09,.09],wall,'steel','#d44737');
 const head=z+Math.min(1.7,d*.28);
 tube('feed',[pipeX,y+2.507,z+.36],[pipeX,y+2.507,head],.097,wall,'copper','#5396ad');
 tube('sprinkler',[pipeX,y+2.28,head],[pipeX,y+2.4585,head],.172,id('feed'),'steel','#dfab50');
 block('drain',[.85,y+.013,z+.47],[.31,.026,.278],deck,'steel','#3b4649','rib');
 if(!level){
  // Wall-mounted plant on each side of the exterior rear access, clear of
  // the guard rails at the landing. The pump and standby feed fail separately.
  block('generator',[-x-.08,y+.375,z-.23],[.86,.75,.46],deck,'steel','#526847','rib');
  block('pump',[x,y+.31,z-.19],[.68,.62,.38],deck,'steel','#3683a0','horizontal');
  tube('supply',[pipeX,y,z-.14],[pipeX,y+.96,z-.14],.209,wall,'copper','#518da5');
 }
 return rows;
}

export function putRole(zone,role,piece){
 const list=zone.roles[role]??=[];
 if(!list.includes(piece))list.push(piece);
}
export function zoneFor(section,zone){
 const all=section.utilityZones??=[];
 let local=all.find(z=>z.id===zone.id);
 if(!local){local={...zone,roles:{}};all.push(local)}
 return local;
}
function energizeFloor(s,sections,w,d,n,floor,lot=null){
 const tall=n>4,tag=lot===null?'':'lot'+lot+'_',scale=SIZES[s.size],grid=lot===null?'home':'lot'+lot;
 const f=tag+'f'+floor+'_',prefix=tall?'':f;
 const base=sections[tall?floor:0];
 const deck=tall?(floor?'deck':'foundation'):tag+(floor?'f'+(floor-1)+'_deck':'foundation');
 const wall=tall?'rear_right':f+(n>1?'rear2':lot===null?'rearjamb2':'rear');
 const sign=lot===null||lot<2?1:-1;
 const offset=lot===null?[0,0,0]:[(lot%2?1:-1)*(w/2+1)*scale,0,-sign*(d/2+1)*scale];
 const zone={id:grid+'_'+floor,grid,floor,center:[offset[0],(.3+2.8*floor)*scale,offset[2]],size:[(w-.4)*scale,(d-.4)*scale]};
 putRole(zoneFor(base,zone),'deck',deck);
 const additions=hardware(s,w,d,floor,wall,deck,prefix);
 let host=tall?base:sections.find(r=>r.id!=='main'&&r.id!=='lift'&&r.rows.length+additions.length<=96);
 if(!host){
  host={id:'services',rows:[],links:[]};
  sections.push(host);
 }
 if(host.rows.length+additions.length>96)throw Error('Utility service bay exceeds section budget');
 const hardwareZone=zoneFor(host,zone);
 for(const r of additions){
  const kind=r.id.slice(prefix.length+4);
  putRole(hardwareZone,kind==='feed'?'pipe':kind,r.id);
  if(!tall&&[wall,deck].includes(r.supports[0])){
   host.links.push({id:r.id,source:r.supports[0]});
   r.supports=[];
  }
  if(lot!==null){
   r.center=[offset[0]+sign*r.center[0],r.center[1],offset[2]+sign*r.center[2]];
   if(sign<0)r.rotation=new Quaternion(0,1,0,0).multiply(new Quaternion(...r.rotation)).toArray();
  }
  host.rows.push(r);
 }
 for(const section of sections){
  if(section.id==='lift'||tall&&section!==base)continue;
  for(const row of section.rows){
   if(!tall&&!row.id.startsWith(f))continue;
   const id=tall?row.id:row.id.slice(f.length);
   let role;
   if(/^(shade[02]|diffuser)$/.test(id))role='lamp';
   else if(/^(display_face|receiver|breaker\d+)$/.test(id))role='load';
   else if(/^(basin|cistern)$|_kitchen_(sink|tap|faucet)$/.test(id))role='tap';
   if(role)putRole(zoneFor(section,zone),role,row.id);
  }
 }
}

export function fitUtilities(s,options,sections){
 const [W,D,N]=BUILDINGS[s.type],w=options.width??W,d=options.depth??D,n=options.floors??N;
 if(s.type==='city_block'){
  for(let lot=0;lot<4;lot++)energizeFloor(s,sections,(w-2)/2,(d-2)/2,1,0,lot);
 }else for(let i=0;i<n;i++)energizeFloor(s,sections,w,d,n,i);
 return sections;
}

export function placeUtilityZone(zone,prefix,entry,main){
 const angle=(entry.rotation??0)*Math.PI/180,turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle);
 const center=new Vector3(...zone.center).applyQuaternion(turn).add(new Vector3(...entry.position)).toArray();
 const roles=Object.fromEntries(Object.entries(zone.roles).map(([name,ids])=>[name,main?ids.map(id=>prefix+id):ids]));
 const size=Math.abs(Math.sin(angle))>.5?[zone.size[1],zone.size[0]]:zone.size;
 return {...zone,id:prefix+zone.id,grid:prefix+zone.grid,center,size,roles};
}
