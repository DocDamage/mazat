// Each row defines a separate floor program. Choose distinct furniture for the
// entrance, upper levels, and rear/forward bays. Dimensions are in metres.
const rooms={
 house:[['sofa','kitchen','table','shelf'],['bed','desk','cabinet','shelf']],
 mansion:[['table','sofa','kitchen','shelf'],['bed','sofa','desk','cabinet']],
 apartment:[['sofa','kitchen'],['bed','cabinet'],['desk','bed']],
 tower:[['counter','bench'],['desk','shelf'],['machine','rack']],
 castle:[['table','bench','altar','shelf'],['bed','cabinet','table','bench']],
 shop:[['counter','shelf','rack','shelf']],
 mall:[['counter','shelf','bench','rack'],['table','bench','kitchen','counter']],
 hospital:[['counter','bench','desk','cabinet'],['bed','cabinet','bed','cart']],
 school:[['desk','desk','shelf','bench'],['table','shelf','desk','desk']],
 factory:[['machine','rack','cart','machine']],
 warehouse:[['rack','cart','rack','rack']],
 hotel:[['counter','sofa'],['bed','desk'],['bed','cabinet']],
 temple:[['altar','bench','altar','bench']],
 outpost:[['desk','rack','cart','counter'],['bed','cabinet','desk','rack']],
 bunker:[['bed','rack','machine','cart']],
 station:[['counter','bench','bench','rack'],['desk','machine','cabinet','bench']],
 village_hall:[['table','bench','shelf','bench'],['desk','shelf','table','cabinet']]
};
const medical='hospital';
export function furnish(B,s,level,w,d,y,base,{floors,lot,full=false}){
 const plans=rooms[s.type],kinds=plans[level%plans.length],beds=s.type===medical;
 // Keep a central aisle, a transverse aisle and an unobstructed path along the
 // entire left-hand stairwell. Tall buildings share a smaller component budget.
 const left=floors===1||w>=10.8;
 const bays=full?(left?4:2):lot?2:floors===4?1:floors===3||!left?2:4;
 const limits=full?[8,8,8,8]:lot?[5,4]:floors===4?[3]:floors===3?[4,3]:floors===2&&bays===4?[5,4,4,3]:[8,8,8,8];
 for(let bay=0;bay<bays;bay++){
  const kind=kinds[bay%kinds.length],front=bay%2,side=front?-1:1;
  const x=bay<2?w*.295:floors===1?-w*.295:Math.min(-1.89,-w/2+3.6),z=(front?1:-1)*d*.25;
  const tag='f'+level+'_bay'+bay+'_'+kind+'_';
  let slots=limits[bay];
  // Lower-face heights keep pieces seated on top of their actual supports.
  function part(id,dx,bottom,dz,width,height,depth,mat,support=base,pattern='plain',round=false){
   if(!slots)return;
   slots--;
   return B(tag+id,[x+dx,y+bottom+height/2,z+side*dz],[width,height,depth],
     Array.isArray(support)?support:[support],mat,pattern,[0,0,0,1],round?'round':'box');
  }
  const wood=['hospital','factory','station','bunker'].includes(s.type)?'aluminum':'wood';
  switch(kind){
   case 'bed':{
    const bed=part('frame',0,0,0,1.34,.3,2,beds?'steel':'wood',base,'vertical');
    const cushion=part('mattress',0,.3,0,1.3,.2,1.96,beds?'ceramic':'plaster',bed,'panel');
    part('pillow',0,.5,-.73,.83,.13,.36,'plaster',cushion);
    part('quilt',0,.5,.28,1.3,.09,1.39,'plastic',cushion,'vertical');
    part('headboard',0,.3,-1.04,1.34,.71,.08,wood,bed);
    for(const k of [-1,1])part('side'+(k+1),k*.675,.3,.17,.05,.4,1.26,beds?'steel':'wood',bed);
    part('footboard',0,.3,1.04,1.34,.42,.08,wood,bed);
    break;
   }
   case 'sofa':case 'bench':{
    const soft=kind==='sofa';
    const seat=part('frame',0,0,-.30,1.56,.32,.88,soft?'wood':'steel');
    part('seat',0,.32,-.27,soft?1.34:1.56,.14,.68,soft?'plastic':wood,seat,'vertical');
    part('back',0,.32,-.68,1.56,.59,.12,soft?'plastic':wood,seat,'horizontal');
    if(soft){
     for(const k of [-1,1])part('arm'+(k+1),k*.725,.32,-.22,.11,.32,.6,'wood',seat);
    }
    const table=part('table_leg',0,0,.79,.4,.35,.34,wood);
    part('table_top',0,.35,.79,1.1,.065,.49,soft?'glass':'wood',table,soft?'glass':'plain');
    part('tray',.15,.415,.79,.31,.05,.21,'copper',tag+'table_top');
    break;
   }
   case 'kitchen':case 'counter':case 'desk':case 'table':case 'altar':{
    const altar=kind==='altar',counter=kind==='counter',kitchen=kind==='kitchen',desk=kind==='desk';
    const mat=altar?'stone':wood,top=altar||counter||kitchen?.87:.72;
    const body=part('pedestal',0,0,-.33,(desk||kind==='table')?.69:1.52,top-.08,.56,mat,base,'vertical');
    const slab=part('top',0,top-.08,-.33,1.68,.08,.77,altar?'plaster':kitchen||counter?'ceramic':wood,body);
    if(altar){
     part('offering',0,top,-.33,.33,.18,.33,'copper',slab,'plain',true);
     for(const k of [-1,1]){
      const candle=part('holder'+(k+1),k*.59,top,-.34,.15,.23,.15,'copper',slab,'plain',true);
      part('candle'+(k+1),k*.59,top+.23,-.34,.1,.24,.1,'plaster',candle,'plain',true);
     }
     part('runner',0,0,.62,1.6,.04,.81,'plastic',base,'vertical');
    }else if(kitchen){
     part('basin',-.32,top,-.33,.61,.08,.39,'steel',slab);
     part('faucet',-.32,top,-.6,.075,.28,.075,'copper',slab,'plain',true);
     part('hotplate',.39,top,-.33,.54,.05,.53,'steel',slab);
     for(const k of [-1,1])part('hob'+(k+1),.39,top+.05,-.33+k*.13,.21,.04,.21,'aluminum',tag+'hotplate','plain',true);
     part('back',0,top,-.68,1.68,.31,.06,'ceramic',slab,'panel');
    }else{
     if(desk||counter){
      const stand=part('stand',.33,top,-.42,.14,.18,.12,'steel',slab);
      part('terminal',.33,top+.18,-.42,.57,.33,.09,'plastic',stand,'panel');
      part('keypad',.33,top,-.17,.45,.04,.16,'aluminum',slab,'vertical');
     }
     const stool=part('stool',0,0,.64,.36,.4,.36,'steel',base,'plain',true);
     part('seat',0,.4,.64,.51,.075,.49,'plastic',stool);
     part('backrest',0,.475,.83,.51,.45,.09,wood,tag+'seat');
     if(kind==='table')for(const k of [-1,1])part('plate'+(k+1),k*.48,top,-.33,.33,.04,.33,'ceramic',slab,'plain',true);
    }
    break;
   }
   case 'machine':case 'cart':{
    const cart=kind==='cart',h=cart?.54:1;
    const motor=part('housing',0,0,-.23,1.32,h,.97,'steel',base,'rib');
    const spindle=part('turntable',-.22,h,-.23,.64,.12,.64,'aluminum',motor,'plain',true);
    part(cart?'parcel':'spindle',-.22,h+.12,-.23,.43,.5,.43,cart?'wood':'copper',spindle,'plain',!cart);
    part('controls',.42,h,-.15,.31,.35,.41,'plastic',motor,'vertical');
    for(const k of [-1,1])part('skid'+(k+1),k*.39,0,.56,.22,.1,.61,'steel');
    part('belt',0,.1,.56,1.2,.37,.61,'aluminum',[tag+'skid0',tag+'skid2'],'vertical');
    part('load',.11,.47,.56,.33,.3,.4,'wood',tag+'belt');
    break;
   }
   case 'cabinet':case 'rack':case 'shelf':{
    const metal=kind==='rack',material=metal?'steel':wood;
    const body=part('upright',0,0,-.49,1.55,1.82,.17,material,base,'vertical');
    for(const h of [.21,1.01,1.68]){
     const board=part('shelf'+Math.round(h*100),0,h,-.18,1.55,.075,.45,material,body);
     if(h<1.6){
      part('stock'+Math.round(h*100),-.32,h+.075,-.18,.65,.51,.36,metal?'wood':'plastic',board,'vertical');
      part('case'+Math.round(h*100),.37,h+.075,-.18,.45,.34,.36,metal?'copper':'plaster',board);
     }
    }
    break;
   }
  }
 }
}
