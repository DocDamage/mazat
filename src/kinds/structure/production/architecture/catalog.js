import {EXTENDED} from './extensions.js';
import {CUSTOM} from './custom-plan.js';
import {PLANTS} from './plant-catalog.js';
import {ROADS} from './road-catalog.js';
import {TERRAIN,WATER} from './landscape-catalog.js';
// Original stylized architecture; meters, fictional gameplay material presets.
export const STYLES={
 medieval:['Medieval fantasy','#9b896b','#68432f','#b4a385','#7397a1'],
 japanese:['Traditional Japanese','#e5d5b5','#783e32','#493f38','#bdd9d5'],
 cyberpunk:['Cyberpunk','#46536e','#8b559d','#2e374a','#53cde3'],
 steampunk:['Steampunk','#94775a','#b48744','#493d35','#8da99f'],
 modern:['Modern residential','#e4ddd1','#8d735e','#626b72','#a8d3df'],
 scifi:['Science fiction','#b9ccd4','#617e98','#384b5a','#77dcea'],
 gothic:['Gothic','#77727e','#53485f','#aaa2aa','#856aac'],
 classical:['Classical','#d6c7a8','#b28b66','#a9a18d','#b0c8d4'],
 wasteland:['Post-apocalyptic','#97947b','#876047','#625e54','#879c97']
};
// Real-world regional looks for outline buildings and the town generator. Kept
// apart from STYLES so the prebuilt stock library stays the same size.
export const REGIONAL_STYLES={
 colonial:['Colonial / New England','#efe9dc','#2f4a3a','#f7f4ec','#a9c6cf']
};
export const ALL_STYLES={...STYLES,...REGIONAL_STYLES};
export const SIZES={compact:.75,standard:1,large:1.35};
export const GROUPS={
 ...EXTENDED,
 structural:{
 slab:'concrete',footing:'reinforced_concrete',pier:'concrete',piling:'steel',column:'stone',timber_post:'wood',steel_column:'steel',ibeam:'steel',hbeam:'steel',timber_beam:'wood',concrete_beam:'reinforced_concrete',floor:'wood',tile_floor:'ceramic',grating:'steel',ceiling:'drywall',suspended_ceiling:'drywall',flat_roof:'concrete',gable_roof:'wood',hip_roof:'wood',curved_roof:'steel',truss:'wood',steel_truss:'steel',stairs:'concrete',spiral_stairs:'steel',floating_stairs:'wood',switchback_stairs:'concrete',balcony:'reinforced_concrete',bracket:'steel',bolt:'steel',anchor:'steel'},
 exterior:{
 window:'glass',shutters:'wood',door:'wood',double_door:'wood',garage_door:'steel',storefront:'glass',curtain_wall:'glass',awning:'wood',canopy:'steel',gutter:'aluminum',downpipe:'copper',chimney:'brick',railing:'steel',fence:'wood',cornice:'stone',fire_escape:'steel',roof_hvac:'steel',ornament:'stone'},
 interior:{
 cabinet:'wood',countertop:'stone',sink:'ceramic',toilet:'ceramic',bath:'ceramic',partition:'drywall',shelf:'wood',closet:'wood',elevator:'steel',elevator_shaft:'concrete',escalator:'steel',handrail:'steel',baseboard:'wood',vent:'aluminum',socket:'plastic',sound_partition:'drywall'},
 infrastructure:{
 bridge:'steel',tunnel:'concrete',retaining_wall:'stone',passage:'concrete',parking_bay:'reinforced_concrete',scaffold:'steel',barrier:'concrete',walkway:'steel',dock:'wood',utility_pole:'wood',platform:'steel',water_tower:'steel',utility_network:'copper'},
 decorative:{
 arch:'stone',pilaster:'stone',pediment:'stone',baluster:'stone',rosette:'stone',finial:'stone',obelisk:'stone',trellis:'wood',screen:'wood',lantern:'steel',planter:'ceramic',sign:'wood'}
};
export const BUILDINGS={
 house:[8,7,2,'gable'],mansion:[12,10,2,'hip'],apartment:[10,9,3,'flat'],tower:[10,10,3,'flat'],castle:[13,12,2,'parapet'],shop:[8,6,1,'flat'],mall:[14,12,2,'flat'],hospital:[13,10,2,'flat'],school:[12,9,2,'gable'],factory:[13,10,1,'gable'],warehouse:[14,10,1,'gable'],hotel:[11,10,3,'hip'],temple:[10,8,1,'gable'],outpost:[8,8,2,'parapet'],bunker:[9,8,1,'flat'],station:[11,8,2,'flat'],village_hall:[10,8,2,'gable'],city_block:[16,16,1,'flat']
};
// Clear width factors for window openings. Leave the door and lift portals alone.
export const WINDOW_SPAN=Object.freeze({
 house:1,mansion:1.17,apartment:1.11,tower:1.23,castle:.59,shop:1.29,mall:1.35,
 hospital:1.14,school:1.19,factory:.86,warehouse:.7,hotel:1.07,temple:.81,
 outpost:.74,bunker:.43,station:1.26,village_hall:.94
});
export const MATERIALS=['brick','asphalt','drywall','plaster','ceramic','plastic','aluminum','copper','reinforced_concrete','wood','glass','steel','stone','concrete'];
export function selection(type,style='modern',size='standard',material=null){
 const category=Object.keys(GROUPS).find(k=>Object.hasOwn(GROUPS[k],type))??(Object.hasOwn(BUILDINGS,type)?'buildings':Object.hasOwn(CUSTOM,type)?'custom':Object.hasOwn(PLANTS,type)?'plants':Object.hasOwn(ROADS,type)?'roads':Object.hasOwn(TERRAIN,type)?'terrain':Object.hasOwn(WATER,type)?'water':null);
 if(!category||!Object.hasOwn(ALL_STYLES,style)||!Object.hasOwn(SIZES,size)||material!==null&&!MATERIALS.includes(material))throw Error('Invalid architectural selection');
 const defaultMaterial=GROUPS[category]?.[type]??CUSTOM[type]??PLANTS[type]??ROADS[type]??TERRAIN[type]??WATER[type]??'reinforced_concrete';
 return {type,category,style,size,material:material??defaultMaterial,id:[type,style,size,...(material&&material!==defaultMaterial?[material]:[])].join('-'),label:type.replaceAll('_',' ')+' / '+ALL_STYLES[style][0]+' / '+size};
}
// The editor exposes every style and size. Expanded families ship three
// sizes and two extra style presets, all with their own closed geometry.
export function* selections(){
 for(const [group,types] of Object.entries(GROUPS))for(const type of Object.keys(types)){
  if(Object.hasOwn(EXTENDED,group)){
   for(const size of Object.keys(SIZES))yield selection(type,'modern',size);
   for(const style of ['cyberpunk','wasteland'])yield selection(type,style);
  }else for(const style of Object.keys(STYLES))for(const size of Object.keys(SIZES))yield selection(type,style,size);
 }
 for(const type of Object.keys(BUILDINGS))for(const style of Object.keys(STYLES))yield selection(type,style,'standard');
}
const shades={brick:'#a85b47',asphalt:'#55565d',drywall:'#e6e4df',plaster:'#e7d9c5',ceramic:'#e5e3da',plastic:'#7896a0',aluminum:'#aab8bc',copper:'#b77d56',reinforced_concrete:'#a0a3a0',wood:'#a47b50',glass:'#a4dbe4',steel:'#6e7e88',stone:'#a09c90',concrete:'#aaa9a4'};
export function blend(a,b,t){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')}
export function palette(style,material){const [,base,accent,trim,glass]=ALL_STYLES[style],tone=shades[material];if(!tone)throw Error('Unknown material');return {mat_ext:blend(tone,base,.55),mat_int:blend(tone,accent,.5),mat_trim:blend(tone,trim,.45),mat_glass:glass}}
export function materialLibrary(){return Object.keys(STYLES).flatMap(style=>MATERIALS.flatMap(material=>['natural','painted'].map(finish=>({id:[style,material,finish].join('-'),style,material,finish,palette:finish==='natural'?palette(style,material):{...palette(style,material),mat_ext:STYLES[style][2],mat_int:STYLES[style][1]},license:'CC0-1.0'}))))}

// Fixed prebuilt high rises supplement the standard library. All other
// 5–20 floor single-lot configurations can be generated in the editor.
export function* tallSelections(){
 for(const [type,storeys] of [['apartment',10],['hotel',12],['hospital',15],['tower',20]]){
  const s=selection(type);
  yield {...s,id:s.id+'-'+storeys+'f',label:s.label+' / '+storeys+' floors',building:{floors:storeys},storeys};
 }
}
export function* stockSelections(){yield* selections();yield* tallSelections()}
