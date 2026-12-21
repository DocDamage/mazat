export function services(kind,{block:B,tube:T,mat}){
 const sides=[-1,1];
 function sprinkler(prefix,x,y,support){
  const neck=T(prefix+'drop',[x,y-.17,0],[x,y,0],.062,support);
  const fuse=T(prefix+'bulb',[x,y-.274,0],[x,y-.17,0],.047,neck,'glass');
  T(prefix+'diffuser',[x,y-.314,0],[x,y-.274,0],.159,fuse,'copper');
 }
 switch(kind){
  case 'electrical_panel':case 'junction_box':{
   const wall=kind==='electrical_panel';
   const w=wall?.61:.38,h=wall?.82:.36,d=wall?.21:.15;
   const pan=B('back',0,0,-d/2+.03,w,h,.06,[],mat,'vertical');
   for(const k of sides)B('edge'+(k+1),k*(w/2-.027),0,.03,.054,h,d-.06,pan);
   if(wall){
    for(let i=0;i<4;i++){
     const din=B('rail'+i,0,.06+.17*i,.005,.48,.13,.1,pan,'aluminum');
     for(const k of sides)B('switch'+i+(k+1),k*.1,.08+.17*i,.08,.14,.07,.05,din,'plastic');
    }
    B('main',0,.718,.024,.33,.075,.138,pan,'copper','vertical');
   }else{
    const lid=B('cover',0,0,.095,.38,.36,.04,['edge0','edge2'],mat,'panel');
    B('catch',.117,.11,.136,.068,.126,.042,lid,'aluminum');
   }
   break;
  }
  case 'distribution_transformer':{
   const base=B('plinth',0,0,0,2.16,.22,1.63,[],'concrete','panel');
   const tank=B('tank',0,.22,0,1.31,1.21,1.145,base,mat,'vertical');
   const lid=B('lid',0,1.43,0,1.55,.1,1.285,tank);
   for(const k of sides)for(let i=0;i<5;i++)B('fin'+(k+1)+i,k*.821,.31,(i-2)*.217,.332,.955,.076,tank,'aluminum');
   for(let i=0;i<3;i++){
    const x=(i-1)*.44,b=T('bushing'+i,[x,1.53,0],[x,1.94,0],.22,lid,'ceramic');
    T('terminal'+i,[x,1.94,0],[x,2.06,0],.088,b,'copper');
   }
   break;
  }
  case 'wire_tray':case 'wiring_loom':{
   const tray=kind==='wire_tray';
   const support=tray?B('tray',0,0,0,2.34,.055,.39,[],mat,'vertical'):null;
   if(tray)for(const k of sides)B('lip'+(k+1),0,.055,k*.17,2.34,.148,.05,support);
   const y=tray?.091:.06;
   const roots=tray?[support]:sides.map(k=>B('tie'+(k+1),k*.756,0,0,.078,.024,.3));
   const wires=[];
   for(let i=0;i<3;i++){
    const z=(i-1)*.105;
    wires.push(T('wire'+i,[-1.17,y,z],[1.17,y,z],.072,roots,i===1?'plastic':'copper'));
   }
   if(!tray)for(const k of sides){
    B('cap'+(k+1),k*.756,.096,0,.078,.042,.3,wires,'plastic');
   }
   break;
  }
  case 'backup_generator':case 'pump_station':{
   const pump=kind==='pump_station';
   const base=B('skid',0,0,0,1.96,.16,.95,[],mat,'horizontal');
   const engine=B('block',-.36,.16,0,.94,.66,.73,base,mat,'vertical');
   const motor=T('drive',[.11,.5,0],[.81,.5,0],.64,engine,'aluminum');
   if(pump){
    T('inlet',[.81,.5,0],[1.14,.5,0],.255,motor,'copper');
    const out=T('riser',[-.39,.82,0],[-.39,1.32,0],.235,engine,'copper');
    T('flange',[-.39,1.32,0],[-.39,1.4,0],.35,out);
   }else{
    const tank=B('fuel',-.27,.82,0,1.21,.27,.725,engine,mat,'horizontal');
    T('cap',[-.66,1.09,0],[-.66,1.18,0],.155,tank);
    const pipe=T('stack',[.61,.82,0],[.61,1.31,0],.144,motor);
    T('muffler',[.61,1.31,0],[.61,1.69,0],.248,pipe);
    B('control',-.274,.355,.419,.496,.31,.108,engine,'plastic','panel');
   }break;
  }
  case 'pipe_straight':case 'pipe_tee':case 'pipe_elbow':
  case 'shutoff_valve':case 'water_meter':{
   const elbow=kind==='pipe_elbow',valve=kind==='shutoff_valve',meter=kind==='water_meter';
   const body=B('fitting',0,0,0,.294,.294,.294,[],mat,'horizontal');
   for(const k of sides){
    const turn=elbow&&k===1;
    const end=x=>turn?[0,.147,x]:[k*x,.147,0];
    const pipe=T('pipe'+(1+k),end(.147),end(.848),.196,body);
    T('collar'+(1+k),end(.848),end(.935),.265,pipe,'steel');
   }
   if(kind==='pipe_tee')T('branch',[0,.147,.147],[0,.147,.824],.196,body);
   if(valve||meter){
    const stem=T('stem',[0,.294,0],[0,.514,0],.086,body,'steel');
    if(valve){
     const hub=T('hub',[0,.514,0],[0,.58,0],.142,stem);
     B('handle',.126,.58,0,.423,.068,.115,hub,'plastic');
    }else{
     const dial=T('dial',[0,.682,-.12],[0,.682,.12],.336,stem,'aluminum');
     T('glass',[0,.682,.12],[0,.682,.165],.279,dial,'glass');
    }
   }break;
  }
  case 'sprinkler_head':case 'sprinkler_branch':{
   const branch=kind==='sprinkler_branch';
   const root=branch?T('line',[-1.55,.37,0],[1.55,.37,0],.112):T('inlet',[0,.314,0],[0,.425,0],.121);
   for(const x of branch?[-1,0,1]:[0])sprinkler('head'+(x+1),x,.314,root);
   break;
  }
  case 'air_duct':case 'duct_elbow':case 'duct_tee':{
   const box=B('node',0,0,0,.62,.44,.62,[],mat,'horizontal');
   for(const k of kind==='duct_elbow'?[-1]:sides){
    const side=B('section'+(k+1),k*.761,0,0,.902,.44,.62,box,mat,'vertical');
    B('seam'+(k+1),k*1.25,0,0,.076,.462,.654,side);
   }
   if(kind!=='air_duct')B('spur',0,0,.741,.62,.44,.862,box,mat,'horizontal');
   break;
  }
  case 'radiator':{
   const cap=T('inlet',[-.67,.076,0],[.67,.076,0],.152);
   const fins=[];
   for(let i=0;i<9;i++)fins.push(B('fin'+i,(i-4)*.132,.152,0,.103,.649,.127,cap));
   T('return',[-.67,.877,0],[.67,.877,0],.152,fins);break;
  }
  default:return false;
 }
 return true;
}
