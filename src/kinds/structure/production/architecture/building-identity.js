// Structural extensions share the same planner, scale, support graph and LOD pipeline
// as the host. Coordinates are in metres. The street is in the +Z direction.
import {BUILDINGS,SIZES,blend,palette} from './catalog.js';
import {planner} from './plan.js';
import {Quaternion,Vector3} from 'three';
const pitch=a=>new Quaternion().setFromAxisAngle(new Vector3(1,0,0),a).toArray();
const sides=[-1,1],rightAngle=Math.PI/2;
export function addBuildingIdentity(s,o,sections){
 const [W,D,N,R]=BUILDINGS[s.type],w=o.width??W,d=o.depth??D,n=o.floors??N,roof=o.roof??R;
 const z=d/2,tall=n>4,scale=SIZES[s.size],hasRoof=roof!=='none';
 // Narrow the tonal jump across adjacent panels on the same continuous wall.
 for(const section of sections)for(const row of section.rows){
  if(row.pattern!=='panel'||row.colors||row.tint||row.material!==s.material)continue;
  const pal=palette(row.style,row.material);
  row.colors={mat_int:blend(pal.mat_ext,pal.mat_int,.17),mat_trim:blend(pal.mat_ext,pal.mat_trim,.43)};
 }
 const spare=[];
 const facade={id:'identity',rows:[],links:[]};
 const stone='stone',wood='wood',brass='copper',iron='steel',glass='glass',cream='plaster';
 const header=tall?'front_header':'f0_frontlintel';
 // High rises keep their original one structural region per floor. Short
 // buildings get a separate graph so even a full 96-piece shell can be used.
 function work(level,draw){
  const p=planner(s),host=sections[tall?level:0];
  let dest=tall?host:facade;
  const roots=new Set(host.rows.map(r=>r.id));
  const name=id=>'arch_'+id;
  function link(parent){
   if(roots.has(parent)){
    if(tall)return [parent];
    return [];
   }
   if(!p.rows.some(r=>r.id===parent))throw Error(s.type+' missing physical support '+parent);
   return [parent];
  }
  function put(id,parent,fn){
   const a=link(parent);fn(name(id),a);
   if(!a.length)facade.links.push({id:name(id),source:parent,region:'main'});
   return name(id);
  }
  const box=(id,x,y,q,a,b,c,parent,m=stone,shape='box',r=undefined)=>
   put(id,parent,(key,links)=>p.box(key,[x,y,q],[a,b,c],links,m,m===glass?'glass':'plain',r,shape));
  const bar=(id,a,b,t,parent,m=iron,depth=t)=>put(id,parent,(key,links)=>p.bar(key,a,b,t,depth,links,m));
  function clock(key,x,y,q,r,parent){
   const face=box(key+'_dial',x,y,q,2*r,.1,2*r,parent,cream,'round',pitch(rightAngle));
   bar(key+'_hour',[x,y,q+.075],[x-r*.48,y+r*.22,q+.075],.06,face,iron,.05);
   bar(key+'_minute',[x,y,q+.075],[x+r*.38,y+r*.68,q+.075],.044,face,iron,.05);
  }
  draw(box,bar,clock,host.rows);
  // Spill only whole groups. Preserve all existing floors and lift landings.
  if(tall&&host.rows.length+p.rows.length>96){
   dest=spare.at(-1);
   if(!dest||dest.rows.length+p.rows.length>96){
    dest={id:'identity_'+spare.length,rows:[],links:[]};spare.push(dest);
   }
   for(const r of p.rows)if(roots.has(r.supports[0])){
    dest.links.push({id:r.id,source:r.supports[0],region:host.id});r.supports=[];
   }
  }
  dest.rows.push(...p.rows);
  if(dest.rows.length>96)throw Error('Building identity exceeds '+dest.id+' budget for '+s.type);
 }
 const neck=Math.min(w*.59,5.6);
 const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),rightAngle).toArray();
 work(0,(B,A,clock)=>{
  function porch(id,width,reach,mat,depth=.21){
   const beam=B(id,0,2.61,z+reach/2,width,depth,reach,header,mat);
   for(const k of sides)B(id+'_pier'+(k+1),k*(width/2-.21),1.25,z+reach-.19,.28,2.54,.28,beam,mat,'round');
   return beam;
  }
  switch(s.type){
  case 'house':{
   const beam=porch('veranda',neck,1.58,wood);
   B('porch_gable',0,3.05,z+1.37,neck,.68,.18,beam,cream,'taper');
   for(const k of sides)A('rafter'+(k+1),[0,3.43,z+.82],[k*(neck/2+.1),2.7,z+.82],.13,beam,wood,1.74);
   A('truss',[0,2.71,z+1.49],[0,3.4,z+1.49],.12,beam,wood);
   break;
  }
  case 'mansion':{
   const a=porch('colonnade',neck,1.9,cream,.26);
   for(const k of sides){
    const x=k*(neck/2-.55);
    B('fluted'+(k+1),x,1.25,z+1.69,.21,2.5,.21,a,stone,'round');
    B('plinth'+(k+1),x,.17,z+1.69,.35,.34,.35,a,stone);
   }
   B('pediment',0,3.26,z+1.72,neck,1.04,.33,a,stone,'taper');
   break;
  }
  case 'apartment':{
   for(const k of sides){
    const x=k*w*.325;
    const c=B('entry_bank'+(k+1),x,1.33,z+.19,w*.23,2.25,.38,header,'brick');
    for(let i=0;i<3;i++)B('mail_slot'+(k+1)+'_'+i,x,1.08+i*.27,z+.42,w*.17,.12,.08,c,iron);
   }break;
  }
  case 'tower':{
   const blade=B('lobby_spandrel',0,2.73,z+.555,neck,.4,1.13,header,iron);
   for(const k of sides)A('rake'+(k+1),[k*neck*.46,.06,z+.14],[k*neck*.36,2.62,z+1.04],.25,blade,'aluminum');
   break;
  }
  case 'castle':{
   const a=B('gatehouse',0,2.95,z+.555,neck,1.02,1.15,header);
   for(const k of sides)B('gate_jamb'+(k+1),k*(neck/2-.28),1.23,z+.86,.56,2.46,.54,a);
   for(let i=-2;i<=2;i++)B('merlon'+(i+2),i*neck/5,3.78,z+.86,neck/9,.65,.5,a);
   break;
  }
  case 'shop':{
   const lintel=B('awning_rail',0,2.91,z+.08,w*.96,.15,.21,header,wood);
   for(let i=0;i<9;i++){
    const x=(i-4)*w*.106,m=i%2?cream:'brick';
    const a=B('awning'+i,x,2.66,z+.79,w*.106,.105,1.57,lintel,m,'box',pitch(.31));
    B('valance'+i,x,2.35,z+1.54,w*.106,.19,.09,a,m);
   }
   for(const k of sides){
    const x=k*(w*.25+.44);
    const bay=B('display'+(k+1),x,1.37,z+.28,w*.5-1.61,1.73,.54,header,glass);
    B('counter'+(k+1),x,.36,z+.3,w*.5-1.51,.32,.65,bay,wood);
    for(const j of sides)B('display_edge'+(k+1)+'_'+(j+1),x+j*(w*.25-.81),1.35,z+.55,.09,1.74,.1,bay,wood);
   }break;
  }
  case 'mall':{
   const a=B('arcade',0,2.83,z+1.19,w+.36,.36,2.38,header,'aluminum');
   for(const k of sides)for(let i=0;i<2;i++){
    const x=k*w*(.25+i*.195);
    for(const j of sides)A('arc'+(k+1)+'_'+i+'_'+(j+1),[x,0,z+1.94],[x+j*w*.077,2.68,z+1.94],.19,a,cream);
   }
   B('clerestory',0,3.4,z+1.95,w*.87,.82,.32,a,glass);
   B('brow',0,3.89,z+1.95,w*.92,.17,.54,a,iron);
   break;
  }
  case 'hospital':{
   const a=porch('arrival',w*.87,3.45,'aluminum',.31);
   const b=B('medical_panel',0,3.18,z+3.31,2.3,.91,.31,a,iron);
   const v=[[-.99,0],[-.54,0],[-.32,.28],[-.09,-.32],[.21,.23],[.38,0],[.99,0]];
   for(let i=1;i<v.length;i++){
    const pt=j=>[v[j][0],3.18+v[j][1],z+3.51];A('pulse'+i,pt(i-1),pt(i),.072,b,cream);
   }break;
  }
  case 'school':{
   const a=porch('academy',neck,1.36,'brick');
   const b=B('fronton',0,3.61,z+1.19,neck,1.84,.33,a,cream,'taper');
   clock('school',0,3.29,z+1.4,.48,b);
   for(const k of sides)for(let i=0;i<3;i++){
    const x=k*w*(.245+i*.096);
    B('study'+(k+1)+'_'+i,x,1.59,z+.06,w*.075,1.41,.13,header,glass);
   }break;
  }
  case 'factory':{
   for(const k of sides){
    const x=k*w*.33;
    const pipe=B('riser'+(k+1),x,1.41,z+.36,.43,2.82,.43,'foundation',brass,'round');
    for(let i=0;i<3;i++)B('coupling'+(k+1)+'_'+i,x,.36+i*.87,z+.36,.56,.16,.56,pipe,iron,'round');
    A('feed'+(k+1),[x,2.7,z+.36],[k*(w*.5+.18),2.7,z+.36],.27,pipe,brass);
   }break;
  }
  case 'warehouse':{
   for(const k of sides){
    const x=k*(w*.25+.48),a=w*.5-1.62;
    const pad=B('loading'+(k+1),x,.28,z+.76,a+.27,.56,1.52,'foundation','concrete');
    for(let j=0;j<7;j++)B('shutter'+(k+1)+'_'+j,x,.7+j*.265,z+.09,a,.245,.18,pad,'aluminum');
    for(const j of sides)B('bollard'+(k+1)+'_'+(j+1),x+j*(a/2-.11),.99,z+1.33,.18,.87,.18,pad,brass,'round');
   }break;
  }
  case 'hotel':{
   const a=porch('porte_cochere',neck,2.76,brass,.24);
   const b=B('marquee',0,2.76,z+2.43,neck+.65,.43,.84,a,iron);
   for(let i=-4;i<=4;i++)B('lamp'+(i+4),i*neck*.11,2.76,z+2.89,.17,.17,.15,b,cream,'round',pitch(rightAngle));
   for(const k of sides)B('fin'+(k+1),k*w*.36,1.75,z+.21,.34,3.5,.46,'foundation',brass);
   break;
  }
  case 'temple':{
   const a=porch('sanctuary',neck,1.66,wood,.27);
   B('lintel',0,2.91,z+1.45,neck+.91,.23,.38,a,'brick');
   for(const k of sides)A('horn'+(k+1),[k*neck*.44,2.87,z+1.45],[k*(neck/2+.87),3.43,z+1.45],.19,a,wood,.39);
   break;
  }
  case 'outpost':{
   const x=w*.26,b=B('lookout',x,2.86,z+.9,w*.45,.32,1.8,header,wood);
   for(const k of sides)A('knee'+(k+1),[x+k*w*.17,1.55,z],[x+k*w*.17,2.77,z+1.58],.16,b,wood);
   const pane=B('watch',x,3.52,z+.84,w*.414,1.03,1.54,b,glass);
   const cap=B('watch_cap',x,4.12,z+.87,w*.5,.19,1.99,pane,iron);
   B('radio',x+w*.16,5.19,z+1.43,.09,2.04,.09,cap,iron,'round');
   break;
  }
  case 'bunker':{
   const a=B('blast_hood',0,2.74,z+.79,w+.32,.55,1.6,header,'reinforced_concrete');
   for(const k of sides){
    for(let i=0;i<2;i++){
     const x=k*w*(.27+i*.17);
     A('buttress'+(k+1)+'_'+i,[x,.09,z+1.83],[x,2.51,z+.41],.53,a,'concrete',.58);
    }
    for(let i=0;i<3;i++)B('vent'+(k+1)+'_'+i,k*w*.36,1.35+i*.23,z+.12,w*.15,.13,.24,header,iron);
   }break;
  }
  case 'station':{
   const a=porch('platform',w+.54,2.3,iron);
   for(let i=-3;i<=3;i++){
    const x=i*w*.15;
    for(const k of sides)A('rib'+(i+3)+'_'+(k+1),[x,2.72,z+1.08+k*1.16],[x,3.58,z+1.08],.11,a,iron);
   }
   const b=B('train_beam',0,3.56,z+1.08,w+.2,.14,.14,a,iron);
   const stem=B('clock_stem',0,3.35,z+1.08,.14,.43,.14,b,iron);
   B('clock_mount',0,3.13,z+1.69,.14,.1,1.29,stem,iron);
   clock('rail',0,3.14,z+2.38,.42,'arch_clock_mount');
   break;
  }
  case 'village_hall':{
   const a=porch('civic',neck,1.24,stone);
   for(const k of sides)A('civic_slope'+(k+1),[0,3.61,z+1.16],[k*neck*.5,2.73,z+1.16],.18,a,cream,.28);
   B('keystone',0,3.13,z+1.16,.26,.86,.29,a,wood);
   break;
  }
  case 'city_block':{
   for(let i=0;i<4;i++){
    const x=(i%2?1:-1)*(w/2+.27),q=(i<2?-1:1)*(d*.5-.46);
    const a=B('corner'+i,x,1.6,q,.86,3.2,1.02,'lot'+i+'_foundation',i%2?wood:stone,i<2?'round':'box');
    if(hasRoof&&i!==1){
     const x0=(i%2?1:-1)*(w+2)/4,z0=(i<2?-1:1)*(d+2)/4;
     const depth=(d-2)/2,h=Math.min(2,depth*.26);
     if(i===0||i===2)for(const k of sides)B('lot_gable'+i+'_'+(k+1),x0+k*((w-2)/4-.085),2.94+h/2,z0,depth,h,.17,'lot'+i+'_ridge',cream,'taper',turn);
    }
    if(hasRoof)B('corner_cap'+i,x,3.62+i*.12,q,1.26,.84+i*.24,1.34,a,iron,['cone','round','taper','box'][i]);
   }break;
  }
  default:throw Error('Missing architecture for '+s.type);
  }
 });
 if(s.type==='city_block')return [...sections,facade];
 for(let i=0;i<n;i++)work(i,(B,A)=>{
  const y=.3+2.8*i,deck=i?(tall?'deck':'f'+(i-1)+'_deck'):'foundation';
  const upper=tall?'front_header':'f'+i+'_frontlintel';
  for(const k of sides){
   const t=i+'_'+(k+1);
   switch(s.type){
   case 'mansion':{
    const x=k*w*.37,r=Math.min(w*.2,2.46);
    const a=B('bay'+t,x,y+1.18,z+r*.48,r,2.5,r,deck,cream,'round');
    B('band'+t,x,y+2.56,z+r*.48,r+.19,.32,r+.19,a,stone,'round');
    const pane=B('oriel'+t,x,y+1.33,z+r*.967,r*.5,1.35,.13,a,glass);
    B('mullion'+t,x,y+1.33,z+r*.998,.076,1.36,.08,pane,cream);
    if(i===n-1&&hasRoof){
     const b=B('cornice'+t,x,y+2.89,z+r*.48,r+.35,.36,r+.35,a,cream,'round');
     B('urn'+t,x,y+3.29,z+r*.48,.59,.48,.59,b,brass,'round');
    }
    break;
   }
   case 'castle':{
    const x=k*(w/2-.43),r=Math.min(w*.32,3.55);
    const a=B('turret'+t,x,y+1.1,z+r*.44,r,2.8,r,deck,stone,'round');
    B('belt'+t,x,y+2.54,z+r*.44,r+.26,.29,r+.26,a,'concrete','round');
    if(i===n-1&&hasRoof){
     const b=B('drum'+t,x,y+3.26,z+r*.44,r-.19,1.25,r-.19,a,stone,'round');
     B('spire'+t,x,y+5.12,z+r*.44,r+.4,2.51,r+.4,b,iron,'cone');
    }break;
   }
   case 'apartment':if(i){
    const x=k*w*(i%2?.256:.293),a=w*.366;
    const base=B('balcony'+t,x,y-.04,z+.63,a,.19,1.32,deck,'concrete');
    B('guard'+t,x,y+.51,z+1.23,a,.94,.08,base,glass);
    B('rail'+t,x,y+1.02,z+1.23,a+.09,.08,.14,base,iron);
    for(const j of sides)B('return'+t+'_'+(j+1),x+j*(a/2-.04),y+.51,z+.58,.08,.96,1.18,base,iron);
   }break;
   case 'tower':{
    const x=k*w*.391;
    const a=B('shaft'+t,x,y+1.23,z+.19,.64,2.8,.41,upper,iron);
    B('inlay'+t,x,y+1.23,z+.45,.22,2.8,.15,a,'aluminum');
    break;
   }
   case 'hotel':if(i){
    const x=k*w*.36,a=B('blade'+t,x,y+1.25,z+.23,.58,2.8,.47,upper,brass);
    B('flute'+t,x,y+1.25,z+.5,.21,2.8,.17,a,iron);
    if(i===n-1&&hasRoof)B('pinnacle'+t,x,y+3.21,z+.23,.63,1.17,.63,a,brass,'cone');
   }break;
   }
  }
 });
 if(hasRoof)work(n-1,(B,A,clock,rows)=>{
  const r=rows.find(x=>x.id==='ridge'||x.id==='roof');
  if(!r)throw Error('Missing roof of '+s.type);
  const y=(r.center[1]+(r.id==='ridge'?.1*scale:r.size[1]/2))/scale;
  const a=r.id;
  if(a==='ridge'){
   const foot=.14+2.8*n,h=r.center[1]/scale-foot;
   for(const k of sides)B('gable_end'+(k+1),k*(w/2-.085),foot+h/2,0,d,h,.17,a,s.material,'taper',turn);
  }
  switch(s.type){
  case 'house':{
   const x=w*.31,b=B('flue',x,y+.26,0,.73,1.63,.81,a,'brick');
   B('flue_cap',x,y+1.12,0,.94,.19,1.01,b,stone);
   for(const k of sides)B('pot'+(k+1),x+k*.19,y+1.39,0,.26,.37,.26,b,'brick','round');
   break;
  }
  case 'tower':{
   let h=y,base=a;
   for(let j=0;j<3;j++){
    base=B('setback'+j,0,h+.49,0,w*(.73-.18*j),1.02,d*(.63-.16*j),base,j%2?glass:iron);
    h+=.99;
   }
   B('antenna',0,h+1.73,0,.22,3.5,.22,base,'aluminum','cone');
   break;
  }
  case 'hospital':{
   const b=B('plant',w*.17,y+.62,0,w*.45,1.26,d*.41,a,cream);
   for(let i=0;i<4;i++)B('extract'+i,w*.17,y+.28+i*.24,d*.21,w*.38,.13,.23,b,iron);
   for(const k of sides)B('fan'+(k+1),w*(.17+k*.106),y+1.42,0,w*.163,.37,w*.163,b,iron,'round');
   break;
  }
  case 'mall':{
   const b=B('lightwell',0,y+.54,0,w*.66,1.1,d*.48,a,glass);
   for(const k of sides)B('skylight'+(k+1),0,y+1.41,k*d*.12,w*.71,.16,Math.hypot(d*.24,.68),b,'aluminum','box',pitch(k*Math.atan2(.68,d*.24)));
   break;
  }
  case 'factory':{
   for(let i=0;i<3;i++){
    const x=(i-1)*w*.27;
    const b=B('saw'+i,x,y+.51,.04,w*.259,1.06,d*.43,a,iron,'taper');
    B('saw_glass'+i,x,y+.34,.06+d*.215,w*.16,.48,.11,b,glass,'taper');
   }
   for(const k of sides){
    const x=k*w*.412,b=B('stack'+(k+1),x,y+1.74,-.42,.83,4.18,.83,a,'brick','round');
    for(let j=0;j<3;j++)B('hoop'+(k+1)+'_'+j,x,y+2.14+j*.8,-.42,.93,.25,.93,b,cream,'round');
   }break;
  }
  case 'temple':{
   const drum=B('drum',0,y+.51,0,w*.43,1.05,d*.42,a,'brick');
   const b=B('tier',0,y+1.11,0,w*.79,.23,d*.77,drum,wood);
   const c=B('lantern',0,y+1.83,0,w*.31,1.24,d*.29,b,cream);
   const e=B('second_tier',0,y+2.53,0,w*.59,.22,d*.55,c,wood);
   B('finial',0,y+3.44,0,.84,1.67,.84,e,brass,'cone');
   for(const k of sides)for(const j of sides)A('upturn'+(k+1)+'_'+(j+1),[k*w*.33,y+1.14,j*d*.36],[k*w*.47,y+1.56,j*d*.4],.21,b,wood);
   break;
  }
  case 'village_hall':{
   const b=B('belfry',0,y+.83,0,1.94,1.71,1.87,a,cream);
   clock('village',0,y+.92,.98,.61,b);
   for(const k of sides)for(const j of sides)B('bell_post'+(k+1)+'_'+(j+1),k*.71,y+2.28,j*.71,.16,1.24,.16,b,wood);
   const c=B('eaves',0,y+2.96,0,2.33,.17,2.33,'arch_bell_post0_0',wood);
   B('bell',0,y+2.45,0,.87,.95,.87,c,brass,'cone');
   B('cupola',0,y+3.82,0,2.56,1.6,2.56,c,brass,'cone');
   break;
  }
  }
 });
 if(!tall)return [...sections,facade];
 sections.splice(n,0,...spare);
 return sections;
}
