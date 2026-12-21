// Every piece emitted here is a closed runtime fracture source with its own
// health, collision and support references. Geometry units are metres.
import {Quaternion,Vector3} from 'three';

export const SHELL_GROUPS={
 junctions:{
  corner_wall:'brick',inside_corner_wall:'drywall',t_junction_wall:'concrete',x_junction_wall:'reinforced_concrete',
  diagonal_wall:'brick',curved_wall:'stone',curved_half_wall:'brick',half_wall:'brick',damaged_wall:'brick',
  breached_wall:'concrete',crenellated_wall:'stone'
 },
 roofing:{
  roof_valley:'ceramic',dormer:'wood',skylight:'glass',ridge_skylight:'glass',roof_rafters:'wood',
  step_flashing:'aluminum',ridge_flashing:'copper',roof_hatch:'steel',roof_drain:'steel',scupper:'copper'
 },
 reinforcement:{
  rebar_cage:'steel',rebar_mat:'steel',exposed_reinforcement:'reinforced_concrete',
  beam_connection:'steel',column_baseplate:'steel',gusset_connection:'steel',expansion_joint:'steel',
  strip_foundation:'reinforced_concrete',raft_foundation:'reinforced_concrete',pile_cap:'reinforced_concrete',
  stepped_footing:'stone'
 },
 wreckage:{
  rubble_pile:'stone',brick_rubble:'brick',exposed_interior:'plaster',bent_rebar:'steel',
  broken_pipe:'copper',hanging_cable:'plastic',demolition_debris:'concrete',shattered_frame:'steel',
  collapsed_floor:'concrete',split_joists:'wood'
 }
};
const axis=(x,y,z,t)=>new Quaternion().setFromAxisAngle(new Vector3(x,y,z),t).toArray();
const yaw=t=>axis(0,1,0,t),roll=t=>axis(0,0,1,t);
const sides=[-1,1];
function junctions({type,material:m},{box:B}){
 const h=type.includes('half')?1.2:2.6,d=.2;
 const finish=m==='brick'?'brick':m==='stone'?'stone':m==='wood'?'vertical':'panel';
 function strip(id,x,z,length,angle=0,height=h){
  const skin=B(id,[x,height/2,z],[length,height,d],[],m,finish,yaw(angle));
  if(height<h||h===1.2)B(id+'_cap',[x,height+.04,z],[length,.08,.25],[skin],'stone','plain',yaw(angle));
  return skin;
 }
 if(type==='diagonal_wall'){strip('diagonal',0,0,3*Math.SQRT2,Math.PI/4);return}
 if(type==='half_wall'){strip('parapet',0,0,3);return}
 if(type.startsWith('curved')){
  // Consecutive tangent panels meet at the outer edge of a quarter circle.
  // A tiny overlap on the inner side avoids open seams at grazing angles.
  const count=8,r=2,step=Math.PI/(2*count),len=2*(r+d/2)*Math.tan(step/2);
  for(let i=0;i<count;i++){
   const a=(i+.5)*step;
   strip('arc'+i,r*(Math.sin(a)-.5),r*(Math.cos(a)-.5),len,a);
  }
  return;
 }
 if(type==='damaged_wall'||type==='breached_wall'||type==='crenellated_wall'){
  // Open breach extends down to grade. Nothing spans the missing portion.
  const heights=type==='breached_wall'?[2.6,2.18,1.34,.54,0,0,0,.8,1.74,2.6]:
   type==='damaged_wall'?[2.6,2.49,1.93,1.58,.72,.52,.93,1.7,2.21,2.6]:
   [2.6,2,2.6,2,2.6,2,2.6,2,2.6];
  const w=3/heights.length;
  heights.forEach((height,i)=>{
   if(height===0)return;
   const x=(i+.5)*w-1.5;
   const a=B('course'+i,[x,height/2,0],[w,height,d],[],m,finish);
   if(type==='crenellated_wall'&&height>2)B('coping'+i,[x,height+.04,0],[w,.08,.26],[a],'stone');
  });
  return;
 }
 // Square load-bearing hub and flush, non-overlapping wall arms.
 const core=B('junction',[0,h/2,0],[d,h,d],[],m,'plain');
 const arms=type==='corner_wall'?[0,1]:type==='inside_corner_wall'?[0,3]:type==='t_junction_wall'?[0,1,2]:[0,1,2,3];
 for(const side of arms){
  const a=side*Math.PI/2,x=Math.cos(a),z=-Math.sin(a);
  const base=B('sill'+side,[.8*x,.08,.8*z],[1.4,.16,d],[],m,'plain',yaw(a));
  B('return'+side,[.8*x,1.38,.8*z],[1.4,2.44,d],[core,base],m,finish,yaw(a));
 }
}

function roofing({type,material:m},{box:B,bar:A}){
 if(type==='roof_valley'){
  const flashing=B('valley_pan',[0,.045,0],[.4,.09,3.3],[],'copper');
  for(const k of sides){
   const r=A('valley_rise'+(k+1),[k*.16,.095,0],[k*1.64,.92,0],.15,3,[flashing],m);
   B('edge'+(k+1),[1.64*k,.99,0],[.13,.15,3],[r],'wood','horizontal');
  }
 }else if(type==='roof_rafters'){
  const ridgeSupports=[];
  for(const k of sides){
   const plate=B('plate'+(k+1),[0,.09,1.5*k],[3.3,.18,.18],[],m);
   for(let i=0;i<5;i++){
    const x=(i-2)*.75;
    ridgeSupports.push(A('rafter'+(k+1)+'_'+i,[x,.18,1.5*k],[x,1.28,0],.12,.12,[plate],m));
   }
  }
  A('ridge',[-1.65,1.28,0],[1.65,1.28,0],.16,.16,ridgeSupports,m);
 }else if(type==='dormer'){
  const sill=B('sill',[0,.08,0],[1.9,.16,1.45],[],m,'horizontal');
  const walls=sides.map(k=>B('cheek'+(k+1),[.82*k,.72,0],[.14,1.12,1.4],[sill],m,'horizontal'));
  const head=B('head',[0,1.36,0],[1.78,.16,1.4],walls,m);
  B('mullion',[0,.72,.6],[.1,1.12,.12],[sill,head],m);
  for(const k of sides){
   B('pane'+(k+1),[.4*k,.72,.6],[.7,1.12,.04],[sill,head],'glass','glass');
   A('pitch'+(k+1),[1.05*k,1.45,0],[0,1.94,0],.14,1.7,[head],'ceramic');
  }
 }else if(type==='roof_hatch'||type.includes('skylight')||type==='roof_drain'){
  const drain=type==='roof_drain',w=drain?.8:1.6,d=drain?.8:1.94;
  const rails=[];
  for(const k of sides){
   rails.push(B('rail'+(k+1),[k*(w-.1)/2,.09,0],[.1,.18,d],[],'steel'));
   rails.push(B('end'+(k+1),[0,.09,k*(d-.1)/2],[w-.2,.18,.1],[],'steel'));
  }
  if(drain){
   for(let j=0;j<6;j++)B('grate'+j,[(j-2.5)*.1,.14,0],[.055,.08,d-.2],['end0','end2'],m);
  }else if(type==='roof_hatch'){
   const top=B('lid',[0,.245,0],[1.56,.13,1.9],['end0'],m,'rib');
   for(const k of sides)B('grip'+(k+1),[k*.23,.38,.6],[.055,.14,.06],[top],'steel');
   B('pull',[0,.48,.6],[.51,.06,.06],['grip0','grip2'],'steel');
  }else if(type==='skylight'){
   const center=B('mullion',[0,.12,0],[.08,.12,d-.2],['end0','end2'],'aluminum');
   for(const k of sides)B('pane'+(k+1),[k*.37,.12,0],[.66,.05,d-.2],[center,...rails],m,'glass');
  }else{
   const ends=sides.map(k=>B('upright'+(k+1),[0,.395,k*(d-.1)/2],[.1,.43,.1],['end'+(k+1)],'aluminum'));
   const ridge=B('ridge',[0,.67,0],[.1,.12,d],ends,'aluminum');
   for(const k of sides){
    const a=Math.atan2(.48,.7);
    B('pane'+(k+1),[k*.4,.43,0],[Math.hypot(.48,.7),.05,d],[ridge,...rails],m,'glass',roll(-k*a));
   }
  }
 }else if(type==='step_flashing'){
  for(let i=0;i<6;i++){
   const x=(i-2.5)*.36,y=i*.17;
   const foot=B('tray'+i,[x,y+.025,0],[.36,.05,.36],i?['turnup'+(i-1)]:[],m);
   B('turnup'+i,[x,y+.18,-.155],[.36,.26,.05],[foot],m);
  }
 }else if(type==='ridge_flashing'){
  for(const k of sides)A('fold'+(k+1),[k*.31,.045,0],[0,.21,0],.05,3,[],m);
 }else{
  const chute=B('chute',[0,.04,0],[.55,.08,1.1],[],m);
  for(const k of sides)B('lip'+(k+1),[k*.24,.19,0],[.07,.22,1.1],[chute],m);
  B('mouth',[0,.34,-.32],[.55,.08,.46],['lip0','lip2'],m);
 }
}

function reinforcement({type,material:m},{box:B,bar:A}){
 const rod=(id,a,b,sup=[],r=.055,mat='steel')=>A(id,a,b,r,r,sup,mat,'round');
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
 switch(type){
 case 'rebar_cage':{
  const bars=corners.map(([x,z],i)=>rod('main'+i,[x*.24,0,z*.24],[x*.24,2.6,z*.24],[],.065,m));
  for(let level=0;level<5;level++){
   const y=.12+level*.59;
   corners.forEach(([x,z],i)=>{
    const next=(i+1)%4,[u,v]=corners[next];
    rod('tie'+level+'_'+i,[x*.28,y,z*.28],[u*.28,y,v*.28],[bars[i],bars[next]],.05,m);
   });
  }
  break;
 }
 case 'rebar_mat':{
  const longs=[];
  for(let i=0;i<7;i++){
   const x=(i-3)*.4;
   longs.push(rod('long'+i,[x,.03,-1.4],[x,.03,1.4],[],.06,m));
  }
  for(let i=0;i<7;i++){
   const z=(i-3)*.4;
   rod('cross'+i,[-1.4,.09,z],[1.4,.09,z],longs,.06,m);
  }
  break;
 }
 case 'exposed_reinforcement':{
  const base=B('stub',[0,.45,0],[.82,.9,.82],[],m,'panel');
  const belt=B('spall',[0,1.06,.12],[.82,.32,.58],[base],m);
  const bars=corners.map(([x,z],i)=>rod('spine'+i,[x*.28,z<0?.9:1.22,z*.28],[x*.28,2.6,z*.28],[z<0?base:belt],.07));
  B('core',[0,1.64,0],[.44,.84,.44],[belt],m,'panel');
  B('cap',[0,2.33,0],[.82,.54,.82],['core',...bars],m,'panel');
  for(let i=0;i<3;i++)rod('stirrup'+i,[-.32,1.09+i*.36,-.332],[.32,1.09+i*.36,-.332],bars.slice(0,2));
  break;
 }
 case 'beam_connection':{
  const post=B('column',[-.92,1.3,0],[.32,2.6,.38],[],m,'vertical');
  const plate=B('plate',[-.72,1.89,0],[.08,.84,.48],[post],m);
  const beam=B('web',[.24,1.89,0],[1.84,.38,.08],[plate],m);
  for(const k of sides){
   B('flange'+(k+1),[.24,1.89+k*.23,0],[1.84,.08,.38],[beam,plate],m);
   for(const j of sides)rod('stud'+(k+1)+(j+1),[-.68,1.89+k*.342,.14*j],[-.6,1.89+k*.342,.14*j],[plate],.095);
  }
  break;
 }
 case 'column_baseplate':{
  const plinth=B('plinth',[0,.14,0],[1.2,.28,1.2],[],'concrete','panel');
  const plate=B('plate',[0,.34,0],[1,.12,1],[plinth],m);
  const post=B('post',[0,.89,0],[.37,.98,.37],[plate],m,'vertical');
  corners.forEach(([x,z],i)=>rod('nut'+i,[x*.37,.4,z*.37],[x*.37,.52,z*.37],[plate],.14));
  for(const k of sides)A('gusset'+(k+1),[.42*k,.42,0],[.19*k,.76,0],.085,.1,[plate,post],m);
  break;
 }
 case 'gusset_connection':{
  const base=B('chord',[0,.09,0],[2.4,.18,.34],[],m);
  const plates=sides.map(k=>B('plate'+(k+1),[0,.44,k*.124],[1.05,.52,.072],[base],m));
  for(const k of sides){
   A('brace'+(k+1),[k*.2,.24,0],[k*1.1,1.52,0],.17,.17,[base,...plates],m);
   for(const i of [0,1]){
    const x=k*(.24+.13*i),y=.31+.18*i;
    rod('bolt'+(k+1)+i,[x,y,-.21],[x,y,.21],plates,.08);
   }
  }
  break;
 }
 case 'expansion_joint':{
  const pads=sides.map(k=>B('pad'+(k+1),[.87*k,.13,0],[1.26,.26,2.4],[],'concrete','panel'));
  for(const k of sides)B('rail'+(k+1),[.19*k,.13,0],[.1,.26,2.4],[pads[Number(k>0)]],m);
  for(let i=0;i<12;i++){
   const k=i%2?1:-1;
   B('finger'+i,[k*.025,.22,(i-5.5)*.2],[.23,.08,.165],['rail'+(k+1)],m);
  }
  B('seal',[0,.095,0],[.28,.15,2.4],['rail0','rail2'],'plastic');
  break;
 }
 case 'strip_foundation':{
  for(let i=0;i<3;i++){
   const x=(i-1)*1.4;
   const foot=B('foot'+i,[x,.15,0],[1.4,.3,1.2],[],m,'panel');
   B('stem'+i,[x,.64,0],[1.4,.68,.44],[foot],m);
  }
  B('sill',[0,1.045,0],[4.2,.13,.46],['stem0','stem1','stem2'],'wood','horizontal');
  break;
 }
 case 'raft_foundation':{
  const beams=[];
  for(let i=0;i<3;i++)beams.push(B('rib'+i,[(i-1)*1.7,.22,0],[.36,.44,4],[],m));
  for(const k of sides){
   const face=B('slab'+(k+1),[k,.59,0],[2,.3,4],[beams[1],beams[k+1]],m,'panel');
   for(const j of sides)B('pedestal'+(k+1)+(j+1),[1.46*k,.88,1.46*j],[.72,.28,.72],[face],m);
  }
  break;
 }
 case 'pile_cap':{
  const pile=corners.map(([x,z],i)=>rod('pile'+i,[.71*x,0,.71*z],[.71*x,1.87,.71*z],[],.56,m));
  const cap=B('cap',[0,2.12,0],[2.36,.5,2.36],pile,m,'panel');
  B('socket',[0,2.56,0],[.83,.38,.83],[cap],m);
  break;
 }
 case 'stepped_footing':{
  for(let i=0;i<4;i++)B('layer'+i,[0,.135+i*.27,0],[2.4-.55*i,.27,2.4-.55*i],i?['layer'+(i-1)]:[],m,'stone');
  break;
 }
 }
}

function wreckage({type,material:m},{bar:A,box:B}){
 const wire=(prefix,points,sup,mat,size)=>points.slice(1).reduce((prev,b,i)=>
  [A(prefix+i,points[i],b,size,size,prev,mat,'round')],sup);
 if(type==='bent_rebar'){
  const base=B('foot',[0,.14,0],[1.42,.28,.52],[],'concrete','panel');
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.34,h=.55+i*.17,k=i<2?-1:1;
   wire('rod'+i+'_',[[x,.28,0],[x,h,0],[x+.2*k,h+.3,.14*k],[x+.49*k,h+.38,.32*k],[x+.63*k,h+.27,.44*k]],[base],m,.062);
  }
 }else if(type==='hanging_cable'){
  // A support mast is provided at both ends for a freestanding kit.
  const supports=sides.map(k=>B('mast'+(k+1),[1.96*k,1.3,0],[.18,2.6,.18],[],'steel'));
  const terminals=sides.map((k,i)=>B('socket'+(k+1),[k*1.82,2.45,0],[.1,.2,.17],[supports[i]],'ceramic'));
  const curve=Array.from({length:9},(_,i)=>{const t=(i-4)/4;return [1.77*t,1.22+1.23*t*t,0]});
  for(const k of sides){
   const half=k<0?curve.slice(0,5):curve.slice(4).reverse();
   wire('strand'+(k+1)+'_',half,[terminals[Number(k>0)]],m,.058);
  }
  wire('loose',[[0,1.22,0],[.085,.72,.12],[-.08,.48,.21]],['strand0_3','strand2_3'],m,.055);
  wire('copper',[[-.08,.48,.21],[-.16,.37,.25]],['loose1'],'copper',.039);
 }else if(type==='broken_pipe'){
  // The fractured opening is a hollow ring of staves; no collision cap.
  for(const k of sides){
   const id='pipe'+(k+1);
   const foot=B(id+'_base',[1.25*k,.22,0],[.38,.44,.62],[],'concrete','panel');
   const flange=A(id+'_flange',[k*1.35,.74,0],[k*1.15,.74,0],.6,.6,[foot],m,'round');
   for(let i=0;i<8;i++){
    const theta=i*Math.PI/4,y=.74+.21*Math.cos(theta),z=.21*Math.sin(theta),end=.11+((i*3+(k+1))%7)*.052;
    B(id+'_rim'+i,[k*(end+1.15)/2,y,z],[1.15-end,.072,.18],[flange],m,'plain',axis(1,0,0,theta));
   }
  }
 }else if(type==='exposed_interior'){
  const base=B('sill',[0,.07,0],[3,.14,.28],[],'wood');
  const studs=[];
  for(let i=0;i<6;i++)studs.push(B('stud'+i,[(i-2.5)*.58,1.3,0],[.1,2.32,.15],[base],'wood','vertical'));
  B('head',[0,2.53,0],[3,.14,.28],studs,'wood');
  B('rear',[0,1.3,-.105],[3,2.32,.06],studs,m,'panel');
  for(const k of sides){
   const end=k<0?0:4;
   B('edge'+end,[k*1.16,1.3,.105],[.68,2.32,.06],[studs[end],studs[end+1]],m,'panel');
  }
  B('outlet',[-.72,.49,.03],[.2,.24,.12],['stud1'],'plastic');
  wire('line',[[-.72,.61,.03],[-.65,1.19,.02],[.57,1.32,.015],[.67,2.46,.015]],['outlet','head'],'copper',.038);
 }else if(type==='shattered_frame'){
  const bottom=B('lower',[0,.07,0],[2.4,.14,.18],[],m);
  const uprights=sides.map(k=>B('edge'+(k+1),[1.13*k,1,0],[.14,1.72,.18],[bottom],m));
  const head=B('head',[0,1.93,0],[2.4,.14,.18],uprights,m);
  for(let i=0;i<8;i++){
   const x=(i-3.5)*.265,h=[1.56,.85,.37,.17,.25,.56,.79,1.25][i];
   B('shard'+i,[x,.14+h/2,0],[.265,h,.045],[bottom],'glass','glass');
   if(i===1||i===5)B('tooth'+i,[x,1.72,0],[.265,.28,.045],[head],'glass','glass');
  }
 }else if(type==='collapsed_floor'){
  const wall=B('wall',[-1.32,.59,0],[.34,1.18,2.4],[],m,'panel');
  const pier=B('pier',[1.45,.25,0],[.54,.5,2.4],[],m);
  for(let i=0;i<4;i++){
   const z=(i-1.5)*.59,x=-.31+.13*(i%3);
   A('slumpL'+i,[-1.32,1.27,z],[x,.13,z],.19,.56,[wall],m);
   A('slumpR'+i,[x+.09,.11,z],[1.45,.6,z],.19,.56,[pier],m);
  }
 }else if(type==='split_joists'){
  const support=B('plate',[-1.21,.15,0],[.31,.3,2.4],[],m,'vertical');
  for(let i=0;i<6;i++){
   const z=(i-2.5)*.39,end=.6+((i*5)%7)*.14;
   const beam=A('beam'+i,[-1.21,.41,z],[end,.19,z],.19,.15,[support],m);
   A('splinter'+i,[end,.19,z],[end+.28,.2+.08*(i%3),z+.04],.082,.065,[beam],m);
  }
 }else{
  // Deterministic varied courses retain stable IDs across all sizes and LODs.
  const brick=type==='brick_rubble',mixed=type==='demolition_debris';
  const stride=brick?.44:.61,depth=brick?.26:.56,unit=brick?.14:.24;
  for(let i=0;i<12;i++){
   const x=(i%4-1.5)*stride,z=(Math.floor(i/4)-1)*depth;
   let prev=[],y=0;
   const layers=[1,2,2,1,2,3,4,2,1,2,1,1][i];
   for(let j=0;j<layers;j++){
    const id='fragment'+i+'_'+j,t=(i*7+j*5)%9,h=brick?unit:unit*(.66+.08*t);
    const mat=mixed?[m,'brick','wood','stone'][t%4]:m;
    const f=B(id,[x,y+h/2,z],[stride*(.76-.025*t),h,depth*(.61+.02*t)],prev,mat,'plain',yaw((t-4)*.086));
    prev=[f];y+=h;
   }
  }
  if(mixed){
   A('rail',[-1.06,.08,1.01],[1.14,.08,.97],.16,.14,[],'steel');
   A('plank',[.52,.18,.99],[1.45,.11,1.21],.1,.27,['rail'],'wood');
  }
 }
}

export function shellParts(s,p){
 const family=Object.keys(SHELL_GROUPS).find(k=>Object.hasOwn(SHELL_GROUPS[k],s.type));
 if(!family)throw Error('Unknown V58 shell component '+s.type);
 ({junctions,roofing,reinforcement,wreckage})[family](s,p);
 if(s.type==='roof_hatch'){
  // The hinge lies along the rear upper edge. Scale from the generated
  // lid dimensions so the same motion works on each catalog size.
  const lid=p.rows.find(r=>r.id==='lid');
  const pivot=[0,lid.center[1]+lid.size[1]/2,lid.center[2]-lid.size[2]/2];
  for(const part of p.rows)if(['lid','grip0','grip2','pull'].includes(part.id))
   part.motion={group:'hatch',kind:'hinge',axis:[1,0,0],pivot:[...pivot],amount:-Math.PI/2};
 }
 return p.rows;
}
