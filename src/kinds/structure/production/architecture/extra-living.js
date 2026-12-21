import {furniture} from './extra-living-furniture.js';
import {appliances} from './extra-living-appliances.js';
import {services} from './extra-living-services.js';
import {bathroom} from './extra-living-bath.js';

// Room packs reuse the exact standalone pieces and their dependency graphs.
// The forward side is +Z. Elevations here are the lower faces, in metres.
export const LIVING_GROUPS={
 furniture:{
  dining_chair:'wood',task_chair:'aluminum',bar_stool:'steel',armchair:'wood',
  sectional_sofa:'wood',coffee_table:'wood',dining_table:'wood',single_bed:'wood',
  double_bed:'wood',writing_desk:'wood',dresser:'wood',nightstand:'wood',
  display_case:'aluminum',bookcase:'wood',floor_lamp:'steel',kitchen_island:'wood',
  shower_enclosure:'aluminum',bathroom_vanity:'wood',pedestal_toilet:'ceramic',soaking_tub:'ceramic'
 },
 appliances:{
  refrigerator:'steel',stove_range:'steel',dishwasher:'steel',range_hood:'aluminum',
  microwave:'steel',washing_machine:'steel',tumble_dryer:'steel',coffee_machine:'steel',
  television:'plastic',computer_station:'plastic',speaker_tower:'wood',photocopier:'aluminum',
  game_console:'plastic',vending_machine:'steel'
 },
 services:{
  electrical_panel:'steel',distribution_transformer:'steel',wire_tray:'aluminum',wiring_loom:'copper',
  backup_generator:'steel',pipe_straight:'copper',pipe_elbow:'copper',pipe_tee:'copper',
  shutoff_valve:'steel',water_meter:'copper',sprinkler_head:'steel',sprinkler_branch:'steel',
  air_duct:'aluminum',duct_elbow:'aluminum',duct_tee:'aluminum',junction_box:'steel',
  pump_station:'steel',radiator:'steel'
 },
 room_sets:{
  kitchen_suite:'wood',bathroom_suite:'ceramic',living_suite:'wood',
  bedroom_suite:'wood',office_suite:'wood',dining_suite:'wood',laundry_suite:'steel'
 }
};
const packs={
 kitchen_suite:[['refrigerator',-1.4,-1],['stove_range',-.48,-1],['range_hood',-.48,-1.21,1.64],
  ['dishwasher',.24,-1],['kitchen_island',.18,.78],['coffee_machine',.6,.78,.92],['bar_stool',-.45,1.58]],
 bathroom_suite:[['shower_enclosure',-1.15,-1],['bathroom_vanity',.26,-1],['pedestal_toilet',1.34,-1],
  ['soaking_tub',-.25,.95]],
 living_suite:[['sectional_sofa',0,-1.4],['coffee_table',.18,-.19],['television',.2,1.35,0,180],
  ['speaker_tower',1.25,1.35,0,180],['floor_lamp',1.58,-1.45]],
 bedroom_suite:[['double_bed',-.25,-.37],['nightstand',-1.5,-1],['nightstand',1,-1],
  ['dresser',.22,1.64,0,180],['floor_lamp',1.57,.7]],
 office_suite:[['writing_desk',0,-.8],['computer_station',0,-.8,.78],['task_chair',0,.16,0,180],
  ['photocopier',1.56,-.75],['bookcase',-1.61,-.4,0,90]],
 dining_suite:[['dining_table',0,0],['dining_chair',-.42,.81,0,180],['dining_chair',.42,.81,0,180],
  ['dining_chair',-.42,-.81],['dining_chair',.42,-.81],['display_case',1.78,0,0,-90]],
 laundry_suite:[['washing_machine',-.78,-.42],['tumble_dryer',-.03,-.42],['bathroom_vanity',1.05,-.42],
  ['wire_tray',0,-.92,1.98],['electrical_panel',-.76,-1.01,1.07]]
};
function object(p,prefix,x,y,z,angle,base,mat){
 const radians=angle*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
 const rot=[0,Math.sin(radians/2),0,Math.cos(radians/2)];
 const pos=(u,h,v)=>[x+u*c+v*s,y+h,z+v*c-u*s];
 const links=from=>from&&from.length?(Array.isArray(from)?from:[from]).map(id=>
  prefix&&!id.startsWith(prefix)?prefix+id:id):base;
 const block=(id,u,b,v,w,h,d,from,material=mat,pattern='plain',shape='box')=>
  p.box(prefix+id,pos(u,b+h/2,v),[w,h,d],links(from),material,pattern,rot,shape);
 const tube=(id,a,b,r,from,material=mat)=>
  p.bar(prefix+id,pos(...a),pos(...b),r,r,links(from),material,'round');
 return {block,tube,mat};
}
function assemble(type,ctx){
 if(bathroom(type,ctx)||furniture(type,ctx)||appliances(type,ctx)||services(type,ctx))return;
 throw Error('Unknown living component '+type);
}
export function livingParts(s,p){
 const pack=packs[s.type];
 if(!pack)assemble(s.type,object(p,'',0,0,0,0,[],s.material));
 else {
  const rail= s.type==='kitchen_suite'?p.box('backsplash',[-.48,1.24,-1.53],[1.05,2.48,.1],[],'ceramic','panel'):
   s.type==='laundry_suite'?p.box('service_wall',[0,1.14,-1.165],[2.55,2.28,.1],[],'drywall','vertical'):null;
  const lowerTops={coffee_machine:'kitchen_island',computer_station:'writing_desk'};
  for(const [i,[kind,x,z,y=0,angle=0]] of pack.entries()){
   const mat=LIVING_GROUPS.furniture[kind]??LIVING_GROUPS.appliances[kind]??LIVING_GROUPS.services[kind];
   const support=lowerTops[kind],base=support?['unit'+pack.findIndex(([id])=>id===support)+'_top']:rail&&y>0?[rail]:[];
   assemble(kind,object(p,'unit'+i+'_',x,y,z,angle,base,mat===LIVING_GROUPS.room_sets[s.type]?s.material:mat));
  }
 }
 return p.rows;
}
