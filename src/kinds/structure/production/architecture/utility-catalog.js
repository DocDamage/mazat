// Bind standalone fixtures to named physical members. The first item in a
// role is the preferred target for the damage tool. Unknown meshes stay inert.
import {Box3,Matrix4,Quaternion,Vector3} from 'three';
import {GROUPS} from './catalog.js';
import {putRole,zoneFor} from './utility-layout.js';

const rules={
 electrical_panel:{panel:/^main$|^rail\d$|^switch/,fuel:/^switch/},
 distribution_transformer:{panel:/^tank$|^terminal/},
 junction_box:{wire:/^back$|^catch$/},
 wire_tray:{wire:/^wire/}, wiring_loom:{wire:/^wire/},
 backup_generator:{generator:/^(block|drive|control|fuel)$/,fuel:/^control$/},
 pump_station:{pump:/^(drive|block)$/,pipe:/^(riser|flange)$/,supply:/^inlet$/},
 shutoff_valve:{valve:/^(handle|stem|hub)$/,pipe:/^fitting$|^pipe/},
 water_meter:{pipe:/^fitting$|^pipe/}, radiator:{pipe:/^(inlet|return)$|^fin/},
 sprinkler_head:{pipe:/^inlet$/,sprinkler:/^head/}, sprinkler_branch:{pipe:/^line$/,sprinkler:/^head/},
 utility_network:{pipe:/^(main|branch|coupling)$/},utility_pole:{wire:/^crossarm$/},
 water_tower:{supply:/^tank$/},socket:{wire:/^contact/,fuel:/^face$/},
 utility_room:{panel:/^cabinet|^meter/,wire:/^conduit/,lamp:/^light$/,deck:/^base$/},
 pump_room:{pump:/^(pump|motor)/,valve:/^(lever|valve)/,pipe:/^riser|^main$/,lamp:/^light$/,deck:/^base$/},
 fire_hydrant:{pipe:/^barrel|^nozzle|^front$/,valve:/^nut$/},
 streetlight:{lamp:/^lamp/},streetlight_double:{lamp:/^lamp/},traffic_signal:{lamp:/^lens/},
 floor_lamp:{lamp:/^shade$/,wire:/^stem$/},lantern:{lamp:/^light$/},
 roof_hvac:{load:/^housing$/},electric_gate:{load:/motor/},
 floor_panel:{deck:/^panel$/},floor:{deck:/^panel/},tile_floor:{deck:/^panel/},
 bathroom_suite:{tap:/_(tap|spout|head|cistern)$/,pipe:/_(supply|tap|cistern)$/,drain:/_(base|tray|basin)$/},
 laundry_suite:{panel:/_main$/,wire:/_wire/,pipe:/_tap$|^unit0_case$/,load:/_controls$/,tap:/_spout$/},
 kitchen_suite:{load:/_(oven|chassis|frame|hood)$/,pipe:/^unit3_frame$/},
 living_suite:{load:/_lcd$/,lamp:/_shade$/},bedroom_suite:{lamp:/_shade$/},
 office_suite:{load:/_(tower|lcd|scanner)$/}
};
for(const type of ['pipe_straight','pipe_elbow','pipe_tee'])rules[type]={pipe:/^(fitting|pipe|branch|collar)/};
for(const type of ['sink','bath','toilet','bathroom_vanity','shower_enclosure','soaking_tub','pedestal_toilet']){
 rules[type]={pipe:/^(supply|arm|tap|cistern)$/,tap:/^(tap|head|spout|cistern|button)$/,drain:/^(bowlbase|basin|tray|base|bowl)$/};
}

function classify(type,rows,prefix){
 const roles={},zone={roles};
 const appliance=Object.hasOwn(GROUPS.appliances,type);
 const match=rules[type]??{};
 for(const r of rows){
  const name=r.id.slice(prefix.length);
  for(const [role,pattern] of Object.entries(match))if(pattern.test(name))putRole(zone,role,r.id);
 }
 if(appliance){
  putRole(zone,'load',rows[0].id);
  if(['dishwasher','washing_machine','coffee_machine'].includes(type))putRole(zone,'pipe',rows[0].id);
 }
 if(Object.keys(roles).length){
  const fuel=rows.find(r=>['wood','plastic'].includes(r.material));
  if(fuel&&!roles.fuel)putRole(zone,'fuel',fuel.id);
 }
 return roles;
}

function bounds(rows){
 const box=new Box3();
 for(const r of rows){
  const half=new Vector3(...r.size).multiplyScalar(.5);
  const matrix=new Matrix4().compose(new Vector3(...r.center),new Quaternion(...r.rotation),new Vector3(1,1,1));
  box.union(new Box3(half.clone().negate(),half).applyMatrix4(matrix));
 }
 return box;
}
function footprint(b,grid,floor,deck=false){
 const c=b.getCenter(new Vector3()),d=b.getSize(new Vector3());
 return {id:grid+'_'+floor,grid,floor,center:[c.x,deck?b.max.y:b.min.y,c.z],size:[Math.max(deck?.2:2,d.x),Math.max(deck?.2:2,d.z)]};
}
function addRoles(section,zone,roles){
 const target=zoneFor(section,zone);
 for(const [role,ids] of Object.entries(roles))for(const id of ids)putRole(target,role,id);
}
export function standaloneZones(type,rows){
 const roles=classify(type,rows,'');
 if(!Object.keys(roles).length)return [];
 return [{...footprint(bounds(rows),'local',0,!!roles.deck),roles}];
}

// Match a composed fixture to the floor under it. Aligned drawn rooms share
// a vertical riser, while side-by-side and independently rotated lots stay separate.
export function routePlacements(entries,chunks){
 const local=[],zones=new Map(),drawing=new Map();
 for(const section of chunks)for(const zone of section.utilityZones??[])zones.set(zone.id,zone);
 for(const [index,entry] of entries.entries()){
  if(entry.category==='buildings')continue;
  const prefix='p'+index+'_';
  const section=chunks.find(c=>c.rows.some(r=>r.id.startsWith(prefix)));
  if(!section)continue;
  const rows=section.rows.filter(r=>r.id.startsWith(prefix)),roles=classify(entry.type,rows,prefix);
  if(!Object.keys(roles).length)continue;
  const box=bounds(rows),record={box,section,roles};
  if(roles.deck){
   const center=box.getCenter(new Vector3()),key=[center.x,center.z].map(v=>v.toFixed(3)).join('/');
   if(!drawing.has(key))drawing.set(key,[]);
   drawing.get(key).push(record);
  }else local.push(record);
 }
 let idx=0;
 for(const floors of drawing.values()){
  const grid='drawn'+idx++;
  floors.sort((a,b)=>a.box.max.y-b.box.max.y);
  for(const [level,{box,section,roles}] of floors.entries()){
   const zone=footprint(box,grid,level,true);
   zones.set(zone.id,zone);addRoles(section,zone,roles);
  }
 }
 const loose=[],box=new Box3();
 for(const item of local){
  const p=item.box.getCenter(new Vector3());
  let nearest=null,dy=Infinity;
  for(const z of zones.values()){
   const delta=p.y-z.center[1];
   if(Math.abs(p.x-z.center[0])>z.size[0]/2+.22||Math.abs(p.z-z.center[2])>z.size[1]/2+.22||
      delta<-.15||delta>4.1||delta>=dy)continue;
   dy=delta;nearest=z;
  }
  if(nearest)addRoles(item.section,nearest,item.roles);
  else{box.union(item.box);loose.push(item)}
 }
 if(loose.length){
  const zone=footprint(box,'local',0);
  for(const item of loose)addRoles(item.section,zone,item.roles);
 }
}
