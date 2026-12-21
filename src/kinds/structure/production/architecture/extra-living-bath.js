export function bathroom(kind,{block:B,tube:T,mat}){
 const sides=[-1,1];
 function tap(y,z,support){
  const stem=T('tap',[0,y,z],[0,y+.25,z],.058,support,'steel');
  B('spout',0,y+.25,z+.11,.068,.051,.276,stem,'aluminum');
 }
 switch(kind){
  case 'shower_enclosure':{
   const tray=B('tray',0,0,0,1.1,.118,1.1,[],'ceramic','panel');
   const rear=B('tile',0,.118,-.506,1.1,2.076,.088,tray,'ceramic','panel');
   for(const k of sides){
    const pane=B('side'+(k+1),k*.512,.118,.025,.054,2.076,.974,tray,'glass','glass');
    B('post'+(k+1),k*.512,.118,.531,.054,2.076,.038,pane);
   }
   B('screen',-.235,.118,.531,.496,2.076,.038,tray,'glass','glass');
   const pipe=T('supply',[-.17,.548,-.422],[-.17,2.036,-.422],.08,rear);
   const arm=B('arm',-.17,2.036,-.26,.088,.06,.4,pipe);
   T('head',[-.17,1.966,-.132],[-.17,2.036,-.132],.234,arm);
   break;
  }
  case 'bathroom_vanity':{
   const base=B('pedestal',0,0,0,1.06,.76,.555,[],mat,'vertical');
   const basin=B('basin',0,.76,0,1.16,.094,.647,base,'ceramic','panel');
   const wall=B('mount',0,.854,-.285,1.04,1.04,.066,basin);
   B('mirror',0,1.195,-.233,.936,.63,.038,wall,'glass','glass');
   for(const k of sides)B('drawer'+(k+1),k*.256,.088,.303,.471,.582,.051,base,mat,'horizontal');
   tap(.854,-.197,basin);break;
  }
  case 'pedestal_toilet':{
   const leg=T('pedestal',[0,0,0],[0,.241,0],.32);
   const bowl=B('bowl',0,.241,0,.49,.175,.682,leg,mat,'horizontal');
   const tank=B('cistern',0,.416,-.244,.476,.446,.194,bowl,mat,'panel');
   T('button',[.14,.862,-.244],[.14,.903,-.244],.071,tank,'steel');
   B('seat',0,.416,.11,.46,.069,.5,bowl,'plastic');break;
  }
  case 'soaking_tub':{
   const base=B('base',0,0,0,1.88,.124,.864,[],mat,'horizontal');
   for(const k of sides){
    B('end'+(k+1),k*.897,.124,0,.086,.467,.864,base);
    B('side'+(k+1),0,.124,k*.383,1.708,.467,.098,base,mat,'panel');
   }
   tap(.591,-.383,'side0');break;
  }
  default:return false;
 }
 return true;
}
