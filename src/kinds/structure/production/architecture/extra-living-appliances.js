// Models face +Z. Doors, control fascias and displays have their own fracture hulls.
export function appliances(kind,{block:B,tube:T,mat}){
 const disk=(id,x,y,z,r,from,m='plastic')=>T(id,[x,y,z],[x,y,z+.05],r,from,m);
 const fascia=(id,w,y,z,h,from,m=mat)=>B(id,0,y,z,w,h,.05,from,m,'horizontal');
 function monitor(w,h,bottom){
  const base=B('base',0,bottom,0,w*.45,.055,.27,[],mat,'horizontal');
  const stand=B('stem',0,bottom+.055,0,.14,.14,.08,base,'steel');
  const bezel=B('bezel',0,bottom+.195,0,w,h,.075,stand,mat,'horizontal');
  B('lcd',0,bottom+.235,.055,w-.08,h-.08,.035,bezel,'glass','glass');
 }
 switch(kind){
  case 'refrigerator':{
   const body=B('chassis',0,0,-.03,.84,1.92,.7,[],mat,'horizontal');
   const door=fascia('door',.83,.06,.345,1.25,body);
   const freezer=fascia('freezer',.83,1.33,.345,.58,body);
   B('handle',-.315,.65,.408,.06,.54,.076,door,'plastic');
   B('grip',-.315,1.43,.408,.06,.32,.076,freezer,'plastic');break;
  }
  case 'stove_range':{
   const box=B('oven',0,0,0,.8,.84,.71,[],mat,'vertical');
   const hatch=fascia('hatch',.77,.07,.38,.58,box);
   B('window',0,.125,.427,.66,.37,.044,hatch,'glass','glass');
   B('pull',0,.55,.45,.65,.07,.09,hatch);
   const top=B('hob',0,.84,0,.81,.065,.72,box,'ceramic','panel');
   for(let i=0;i<4;i++){
    const x=i%2?.2:-.2,z=i<2?.17:-.17;
    T('burner'+i,[x,.905,z],[x,.95,z],i<2?.265:.205,top,'steel');
    disk('knob'+i,(i-1.5)*.165,.755,.355,.09,box);
   }break;
  }
  case 'dishwasher':{
   const frame=B('frame',0,0,-.03,.6,.89,.6,[],mat,'vertical');
   const door=fascia('door',.59,.08,.295,.735,frame);
   B('handle',0,.725,.356,.42,.05,.072,door);
   B('buttons',0,.82,.295,.54,.055,.05,frame,'plastic','vertical');break;
  }
  case 'range_hood':{
   const hood=B('hood',0,0,0,.86,.16,.54,[],mat,'horizontal');
   const throat=B('filter',0,.16,0,.62,.12,.38,hood,'steel','vertical');
   B('duct',0,.28,-.04,.32,.6,.3,throat,mat,'vertical');
   B('switch',.2,.06,.292,.25,.055,.044,hood,'plastic');break;
  }
  case 'microwave':{
   const body=B('housing',0,0,0,.56,.345,.39,[],mat,'horizontal');
   B('door',-.062,.038,.22,.357,.265,.05,body,'glass','glass');
   B('pull',.144,.055,.23,.044,.24,.07,body);
   B('pad',.224,.038,.215,.085,.265,.04,body,'plastic','horizontal');break;
  }
  case 'washing_machine':case 'tumble_dryer':{
   const washer=kind==='washing_machine';
   const box=B('case',0,0,0,.67,.9,.65,[],mat,'horizontal');
   const outer=disk('rim',0,.415,.325,.548,box,'aluminum');
   disk('drum',0,.415,.375,washer?.415:.455,outer,washer?'glass':'plastic');
   const panel=fascia('controls',.65,.745,.35,.135,box,'plastic');
   if(washer)B('drawer',-.145,.765,.4,.27,.09,.05,panel);
   else B('filter',0,.04,.35,.57,.08,.05,box,'aluminum','vertical');
   disk('mode',.209,.81,.375,.098,panel,'aluminum');break;
  }
  case 'coffee_machine':{
   const base=B('tray',0,0,0,.325,.066,.42,[],mat,'horizontal');
   const column=B('tank',0,.066,-.12,.325,.36,.18,base,'plastic');
   const nose=B('hood',0,.295,.077,.325,.131,.214,column,mat,'panel');
   T('spout',[0,.222,.1],[0,.295,.1],.065,nose,'aluminum');
   T('mug',[0,.066,.1],[0,.181,.1],.13,base,'ceramic');break;
  }
  case 'television':monitor(1.48,.86,0);break;
  case 'computer_station':{
   monitor(.68,.41,0);
   B('keyboard',0,0,.245,.48,.045,.156,[],'plastic','vertical');
   B('mouse',.32,0,.245,.085,.049,.115,[],'plastic');
   const tower=B('tower',-.57,0,0,.22,.51,.49,[],'steel','horizontal');
   disk('fan',-.57,.17,.245,.16,tower);
   B('disc',-.57,.405,.265,.175,.046,.04,tower,'aluminum');break;
  }
  case 'speaker_tower':{
   const cabinet=B('speaker',0,0,0,.335,1.055,.34,[],mat,'vertical');
   for(let i=0;i<3;i++)disk('driver'+i,0,.205+i*.317,.17,i===2?.135:.264,cabinet);
   break;
  }
  case 'photocopier':{
   const lower=B('base',0,0,0,.71,.76,.64,[],mat,'vertical');
   for(let i=0;i<3;i++)fascia('drawer'+i,.67,.075+i*.22,.345,.202,lower);
   const column=B('feeder',-.235,.76,0,.24,.185,.64,lower,'plastic');
   const scan=B('scanner',0,.945,0,.73,.145,.67,column,'glass','glass');
   B('lid',0,1.09,0,.69,.105,.65,scan);
   B('tray',.525,.694,0,.34,.066,.44,lower,'plastic');break;
  }
  case 'game_console':{
   const base=B('base',0,0,0,.415,.12,.31,[],mat,'horizontal');
   B('drive',0,.12,0,.38,.065,.29,base,'aluminum','vertical');
   B('slot',0,.135,.165,.245,.035,.04,'drive','plastic');break;
  }
  case 'vending_machine':{
   const box=B('housing',0,0,-.17,1.03,1.95,.45,[],mat,'horizontal');
   const base=B('return',0,0,.215,1.03,.43,.32,box,mat,'panel');
   const pad=B('panel',.39,.43,.215,.25,1.52,.32,base);
   B('keypad',.39,1.1,.4,.184,.355,.05,pad,'plastic','panel');
   B('glass',-.125,.43,.35,.78,1.52,.05,base,'glass','glass');
   for(let r=0;r<4;r++){
    const shelf=B('shelf'+r,-.125,.49+r*.35,.19,.78,.06,.27,box,'aluminum');
    for(let c=0;c<3;c++){
     const x=-.355+c*.23,y=.55+r*.35;
     T('can'+r+c,[x,y,.194],[x,y+.24,.194],.144,shelf,['copper','plastic','aluminum'][c]);
    }
   }break;
  }
  default:return false;
 }
 return true;
}
