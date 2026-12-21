// Original MAZAT wall art presets. Dimensions in meters; capacities are gameplay units.
export const WALL_FAMILIES=Object.freeze({
 brick:{material:'brick',depth:.22,health:105,weight:2,styles:{
  red_running:['Red running bond','#a34f3d','#c57b58','#ccbba0','brick'],
  cream_flemish:['Cream Flemish bond','#ceb08a','#e5c799','#a58c75','brick_alt'],
  charcoal_clinker:['Charcoal clinker','#514b49','#79685e','#9b8b78','brick']}},
 concrete:{material:'concrete',depth:.24,health:135,weight:2.6,styles:{
  board_formed:['Board-formed concrete','#8b8c86','#b6b2a4','#646863','horizontal'],
  cast_smooth:['Smooth cast concrete','#aeaeaa','#c8c7bd','#92948e','panel'],
  precast_panel:['Precast concrete panels','#919da1','#b4bab8','#626d70','panel']}},
 drywall:{material:'drywall',depth:.12,health:55,weight:.55,styles:{
  painted_white:['Painted white drywall','#e1ded4','#f3f0e4','#b9b4a8','panel'],
  sage_partition:['Sage interior partition','#899c8b','#a6b8a1','#667869','panel'],
  gypsum_board:['Raw gypsum board','#baa58f','#d3bda4','#99846d','panel']}},
 stone:{material:'stone',depth:.32,health:155,weight:3,styles:{
  limestone_ashlar:['Limestone ashlar','#b7aa8c','#d1c1a2','#817764','stone'],
  slate_coursed:['Coursed slate','#525d67','#78858c','#373f47','stone'],
  granite_block:['Granite block','#8d8585','#b6a5a5','#5b5355','stone']}},
 timber:{material:'wood',depth:.18,health:95,weight:.8,styles:{
  cedar_shiplap:['Cedar shiplap','#885431','#b57c48','#553b2c','horizontal'],
  white_clapboard:['White clapboard','#d8d5c9','#f1ebdb','#a39c8c','horizontal'],
  oak_board_batten:['Oak board and batten','#996c3a','#c8995f','#64452a','vertical']}},
 steel:{material:'steel',depth:.09,health:180,weight:1.8,styles:{
  galvanized_rib:['Galvanized ribbed steel','#98a8b2','#c1d0d6','#53646d','rib'],
  industrial_blue:['Industrial blue steel','#4b7188','#7295a9','#314c60','rib'],
  corten_plate:['Weathered steel plate','#975638','#bd774b','#683b2e','panel']}},
 glass:{material:'glass',depth:.045,health:42,weight:.65,styles:{
  clear_curtain:['Clear curtain glass','#a4dbe4','#e2f8ff','#405260','glass'],
  smoked_bronze:['Smoked bronze glass','#ac896d','#dfbb8a','#53473d','glass'],
  blue_reflective:['Blue reflective glass','#5babc9','#a1d9e8','#334d5e','glass']}},
 reinforced_concrete:{material:'reinforced_concrete',depth:.30,health:210,weight:3.2,styles:{
  industrial_cast:['Industrial reinforced cast','#92948c','#b0b2a7','#676d67','panel'],
  bunker_form:['Heavy formwork concrete','#747c75','#9ca092','#50564f','horizontal'],
  architectural_white:['Architectural white reinforced','#c7c7bc','#e3e0d3','#8e938b','panel']}}
});
export const WALL_SIZES=Object.freeze({compact:[2.4,2.7],standard:[3.6,3],wide:[4.8,3.6]});
export const WALL_FORMS=Object.freeze(['solid','doorway','window']);
export function wallSelection(family,style,size,form){
 const f=WALL_FAMILIES[family],s=f?.styles[style],d=WALL_SIZES[size];
 if(!s||!d||!WALL_FORMS.includes(form))throw Error('Unknown wall selection');
 const [label,base,accent,trim,pattern]=s;
 return {id:[family,style,size,form].join('-'),family,style,size,form,label:label+' / '+size+' / '+form,
  width:d[0],height:d[1],depth:f.depth,health:f.health,weight:f.weight,material:f.material,pattern,
  palette:{mat_ext:base,mat_int:accent,mat_trim:trim,mat_glass:base}};
}
export function* wallSelections(){for(const [family,f] of Object.entries(WALL_FAMILIES))for(const style of Object.keys(f.styles))for(const size of Object.keys(WALL_SIZES))for(const form of WALL_FORMS)yield wallSelection(family,style,size,form)}
// All rectangles are non-overlapping; root at bottom center. Openings never have colliders crossing them.
export function wallPlan(s){
 const {width:w,height:h,depth:d,material:m,pattern:p}=s,rows=[];
 const add=(id,x0,y0,x1,y1,supports=[],material=m,pattern=p,depth=d)=>{
  if(x1-x0<.04||y1-y0<.04)throw Error('Collapsed wall module');
  rows.push({id,center:[(x0+x1)/2,(y0+y1)/2,0],size:[x1-x0,y1-y0,depth],supports,material,pattern});
 };
 if(s.family==='glass'){
  const post=.085,bar=.09;const opening=s.form==='doorway'?Math.min(1.4,w*.42):Math.min(1.6,w*.5);
  const x=s.form==='solid'?0:opening/2,y=s.form==='doorway'?Math.min(2.2,h-.35):h*.72;
  add('frame_left',-w/2,0,-w/2+post,h,[],'steel','plain',.12);
  add('frame_right',w/2-post,0,w/2,h,[],'steel','plain',.12);
  add('frame_top',-w/2+post,h-bar,w/2-post,h,['frame_left','frame_right'],'steel','plain',.12);
  if(s.form==='solid'){
   add('mullion',-post/2,0,post/2,h-bar,[],'steel','plain',.12);
   add('pane_left',-w/2+post,0,-post/2,h-bar,['frame_left','mullion']);
   add('pane_right',post/2,0,w/2-post,h-bar,['frame_right','mullion']);
  }else{
   add('jamb_left',-x-post,0,-x,h-bar,[],'steel','plain',.12);
   add('jamb_right',x,0,x+post,h-bar,[],'steel','plain',.12);
   add('lintel',-x,y,x,y+bar,['jamb_left','jamb_right'],'steel','plain',.12);
   add('pane_left',-w/2+post,0,-x-post,h-bar,['frame_left','jamb_left']);
   add('pane_right',x+post,0,w/2-post,h-bar,['frame_right','jamb_right']);
   add('pane_top',-x,y+bar,x,h-bar,['lintel']);
   if(s.form==='window'){
    add('sill',-x,h*.30-bar,x,h*.30,['jamb_left','jamb_right'],'steel','plain',.12);
    add('pane_bottom',-x,0,x,h*.30-bar,['jamb_left','jamb_right']);
   }
  }
 }else if(s.form==='solid'){
  for(const [name,l,r] of [['left',-w/2,0],['right',0,w/2]]){
   add(name+'_base',l,0,r,h*.5);
   add(name+'_upper',l,h*.5,r,h,[name+'_base']);
  }
 }else{
  const x=(s.form==='doorway'?Math.min(1.35,w*.48):Math.min(1.65,w*.53))/2,y=s.form==='doorway'?Math.min(2.15,h-.40):h*.72;
  add('jamb_left',-w/2,0,-x,y);add('jamb_right',x,0,w/2,y);
  add('lintel',-w/2,y,w/2,h,['jamb_left','jamb_right']);
  if(s.form==='window')add('sill',-x,0,x,h*.30);
 }
 // Contact-based adjacency explicitly persisted for fire coupling. No dynamic full-scene scan.
 return rows.map(r=>({...r,fireLinks:rows.filter(q=>q!==r&&[0,1,2].every(i=>Math.abs(q.center[i]-r.center[i])<=(q.size[i]+r.size[i])*.5+.001)).map(q=>q.id)}));
}
