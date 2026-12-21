import {Quaternion,Vector3} from 'three';

export const MOTION_GROUPS={
 transport:{lift_tower:'steel',traction_machine:'steel',hoist_rig:'steel',landing_station:'steel',escalator_drive:'steel',escalator_motor:'steel'},
 entrances:{automatic_door:'glass',revolving_door:'glass',security_gate:'steel',roller_shutter:'aluminum',louver_shutters:'wood',glass_balustrade:'glass',laminated_glass:'glass',glass_canopy:'glass',glazed_portal:'glass'}
};
const up=[0,1,0],right=[1,0,0],zero=[0,0,0];
const rot=(axis,t)=>new Quaternion().setFromAxisAngle(new Vector3(...axis),t).toArray();
const ends=[-1,1];
export function motionParts(s,p){
 const {box:B,bar:A,rows}=p,scale=({compact:.75,standard:1,large:1.35})[s.size]??1;
 const drive=(id,group,kind,pivot,axis,amount,meta={})=>{
  const part=rows.find(r=>r.id===id);
  part.motion={group,kind,pivot:pivot.map(x=>x*scale),axis,amount:kind==='hinge'?amount:amount*scale,...meta};
  return id;
 };
 const rig={B,A,drive,mat:s.material};
 switch(s.type){
  case 'lift_tower':tower(rig,s.stops??3,s.landings!==false);break;
  case 'traction_machine':case 'escalator_motor':machine(rig,s.type==='traction_machine');break;
  case 'hoist_rig':hoist(rig);break;
  case 'landing_station':landing(rig,0,[],false,true);break;
  case 'escalator_drive':escalator(rig);break;
  default:entrance(rig,s.type,scale);
 }
 return rows;
}
function landing({B,drive},i,rails,linked,slabs){
 const h=2.8*i;
 const sill=slabs?B('landing'+i,[0,h+.09,1.95],[2.1,.18,1.5],rails,'concrete','panel'):null;
 const lining=[];
 for(const k of ends){
  const side=B('post'+i+'_'+(k+1),[k*.995,h+1.36,1.31],[.87,2.36,.08],sill?[sill]:rails,'aluminum','vertical');
  lining.push(side);
  const door=B('gate'+i+'_'+(k+1),[k*.27,h+1.36,1.22],[.54,2.34,.055],[side],'steel','vertical');
  drive(door,linked?'landing_'+i:'gate','slide',[0,h,1.22],right,.57*k,linked?{landing:i}:{});
 }
 const lintel=B('lintel'+i,[0,h+2.65,1.31],[2.86,.22,.08],lining,'steel');
 B('indicator'+i,[0,h+2.65,1.37],[.39,.115,.04],[lintel],'glass','glass');
 const panel=B('panel'+i,[.8,h+1.28,1.39],[.19,.39,.08],[lining[1]],'steel');
 B('call'+i,[.8,h+1.28,1.455],[.098,.098,.05],[panel],'copper','plain',rot(right,Math.PI/2),'round');
}
function tower(rig,stops,slabs){
 if(!Number.isInteger(stops)||stops<2||stops>4)throw Error('Lift needs 2–4 stops');
 const {B,drive}=rig,h=stops*2.8,travel=h-2.8,rails=[];
 for(const k of ends){
  const rail=B('guide'+(k+1),[k*1.34,h*.5,-.17],[.16,h,2.64],[],'steel','rib');
  rails.push(rail);
 }
 B('rear_panel',[0,h*.5,-1.59],[2.84,h,.16],rails,'glass','glass');
 const support=B('drive_beam',[0,h+.09,-.15],[2.95,.18,2.68],rails,'steel');
 const unit=B('traction_drive',[0,h+.49,-.3],[1.03,.62,1.1],[support],'steel','rib');
 const cables=[];
 for(const k of ends){
  cables.push(B('cable'+(k+1),[k*1.13,h*.5,-.2],[.055,h,.055],[support],'copper','plain',undefined,'round'));
  B('shroud'+(k+1),[k*.45,h+.88,-.3],[.05,.16,.94],[unit],'aluminum');
 }
 const w=B('counterweight',[0,1.23+travel,-1.345],[1.62,1.75,.22],cables,'steel','horizontal');
 const floor=B('floor',[0,.09,0],[2,.18,2.38],cables,'steel','panel');
 const sides=ends.map(k=>B('side'+(k+1),[k*.94,1.35,0],[.12,2.34,2.38],[floor],'glass','glass'));
 const back=B('back',[0,1.35,-1.12],[1.76,2.34,.14],[floor],'steel','panel');
 const roof=B('roof',[0,2.59,0],[2,.14,2.38],sides,'steel');
 for(const id of [floor,...sides,back,roof])drive(id,'lift','slide',zero,up,2.8,id===floor?{lift:true,stops}:{});
 drive(w,'lift','slide',zero,[0,-1,0],2.8);
 // The cable runs remain fixed. Travelling car shoes and the counterweight move on those tracks.
 for(const k of ends){
  const shoe=B('shoe'+(k+1),[k*1.13,2.59,-.2],[.26,.12,.23],[roof],'steel');
  drive(shoe,'lift','slide',zero,up,2.8);
 }
 for(let i=0;i<stops;i++)landing(rig,i,rails,true,slabs);
}
function machine({B,drive},traction){
 const base=B('base',[0,.12,0],[2,.24,1.2],[],'steel','panel');
 const motor=B('housing',[-.35,.63,0],[.98,.78,.86],[base],'steel','rib');
 B('power',[0,.99,.22],[.34,.22,.27],[motor],'copper');
 const wheel=B('sheave',[.43,.67,0],[.8,.24,.8],[motor],'steel','plain',rot([0,0,1],Math.PI/2),'round');
 const spoke=B('spoke',[.58,.67,0],[.06,.72,.1],[wheel],'copper');
 for(const id of [wheel,spoke])drive(id,'wheel','hinge',[.43,.67,0],right,Math.PI*1.5);
 if(traction)for(const k of ends)B('cable'+(k+1),[.43,.47,k*.41],[.04,.45,.04],[wheel],'steel','plain',undefined,'round');
 else for(let i=0;i<8;i++){
  const t=i*Math.PI/4;
  const tooth=B('tooth'+i,[.43,.67+Math.cos(t)*.43,Math.sin(t)*.43],[.16,.09,.09],[wheel],'steel','plain',rot(right,t));
  drive(tooth,'wheel','hinge',[.43,.67,0],right,Math.PI*1.5);
 }
}
function hoist({B,drive}){
 const guides=ends.map(k=>B('post'+(k+1),[k*.94,1.85,0],[.12,3.7,.28],[],'steel'));
 const beam=B('base',[0,3.81,0],[2.04,.22,.3],guides,'steel');
 for(const k of ends){
  const cable=B('wire'+(k+1),[k*.55,1.85,0],[.045,3.7,.045],[beam],'copper','plain',undefined,'round');
  const weight=B('weight'+(k+1),[k*.55,1.85+1.1*k,0],[.58,.95,.32],[cable],'steel','rib');
  drive(weight,'hoist','slide',zero,up,-k*2.2);
 }
}
function escalator({B,A,drive}){
 const base=B('motor_base',[0,-.79,1.4],[1.65,.19,3.5],[],'steel','rib');
 const motor=B('motor',[0,1.41,3.57],[1.28,.79,.88],[base],'steel','rib');
 B('upper_comb',[0,2.14,3.86],[1.55,.14,1.8],[motor],'aluminum','vertical');
 B('entry_comb',[0,.14,-.77],[1.55,.14,1.2],[base],'aluminum','vertical');
 for(let i=0;i<24;i++){
  const y=i<10?i*.2:i<12?2-(i-10)*.3:i<22?1.4-(i-12)*.2:-.6+(i-22)*.3;
  const z=i<10?i*.28:i<12?2.8:i<22?2.8-(i-12)*.28:0;
  const id=B('step'+i,[0,y+.105,z],[1.25,.21,.28],[base],'steel','rib');
  drive(id,'escalator','loop',zero,up,1,{phase:i/24,drive:true});
 }
 for(const k of ends){
  const side=A('skirt'+(k+1),[k*.78,-.2,0],[k*.78,1.8,2.8],.13,.65,[base],'aluminum');
  A('rail'+(k+1),[k*.78,1,0],[k*.78,3,2.8],.1,.1,[side],'steel');
  for(let i=0;i<3;i++)B('pane'+(k+1)+'_'+i,[k*.78,.49+i*.92,1.4*i],[.065,.92,.23],[side],'glass','glass');
  B('sprocket'+(k+1),[k*.74,1.42,3.58],[.63,.17,.63],[motor],'copper','plain',rot([0,0,1],Math.PI/2),'round');
 }
}
function entrance({B,A,drive,mat},kind,scale){
 const steel='steel',glass='glass';
 if(kind==='revolving_door'){
  const base=B('base',[0,.04,0],[2.8,.08,2.8],[],steel,'plain',undefined,'round');
  const axis=B('spindle',[0,1.28,0],[.14,2.4,.14],[base],steel,'plain',undefined,'round');
  B('housing',[0,2.59,0],[2.8,.22,2.8],[axis],steel,'plain',undefined,'round');
  for(let j=0;j<4;j++){
   const t=j*Math.PI/2,q=rot(up,t),at=r=>[r*Math.cos(t),1.28,-r*Math.sin(t)];
   const leaf=B('wing'+j,at(.65),[1.15,2.32,.058],[axis],glass,'glass',q);
   const lip=B('rim'+j,at(1.25),[.05,2.34,.071],[leaf],steel,'plain',q);
   for(const id of [leaf,lip])drive(id,'rotor','hinge',zero,up,Math.PI*1.5);
  }
  return;
 }
 if(kind==='glass_canopy'){
  const rods=ends.map(k=>A('tie'+(k+1),[k*1.3,2.9,0],[k*1.3,2.4,1.4],.06,.06,[],steel,'round'));
  B('pane',[0,2.33,.7],[3.2,.08,1.52],rods,glass,'glass');return;
 }
 const width=kind==='automatic_door'?4.6:kind==='security_gate'?4:3.2,h=kind==='glass_balustrade'?1.14:2.6;
 const jambs=ends.map(k=>B(k<0?'jambL':'jambR',[k*(width/2-.06),h/2,0],[.12,h,.17],[],steel));
 const top=B('jambT',[0,h-.08,0],[width-.24,.16,.17],jambs,steel);
 if(kind==='automatic_door'){
  B('sensor',[0,h-.08,.135],[.28,.085,.09],[top],'plastic');
  for(const k of ends){
   const side=k+1;
   B('fixed'+side,[k*1.6,1.22,-.06],[1.28,2.42,.06],jambs,glass,'glass');
   const id=B('leaf'+side,[k*.48,1.22,.045],[.96,2.42,.06],[top],glass,'glass');
   const lip=B('edge'+side,[k*.04,1.22,.103],[.08,2.42,.055],[id],steel);
   for(const member of [id,lip])drive(member,'automatic','slide',zero,right,k,{automatic:1.55*scale});
  }
 }else if(kind==='roller_shutter'){
  const housing=B('housing',[0,h+.12,0],[3.2,.24,.38],[top],steel);
  for(let i=0;i<9;i++){
   const id=B('slat'+i,[0,.135+i*.27,0],[2.94,.27,.09],[housing],mat,'horizontal');
   drive(id,'shutter','slide',zero,up,2.36);
  }
 }else if(kind==='security_gate'){
  for(const k of ends){
   const member=B('bottom'+(k+1),[k*.94,.11,0],[1.88,.17,.13],[jambs[k<0?0:1]],steel);
   drive(member,'gate'+(k+1),'slide',zero,right,k*1.86);
   for(let i=0;i<8;i++){
    const bar=B('rod'+(k+1)+'_'+i,[k*(.12+.234*i),1.31,0],[.096,2.23,.09],[member],steel);
    drive(bar,'gate'+(k+1),'slide',zero,right,k*1.86);
   }
  }
 }else if(kind==='louver_shutters'){
  for(const k of ends)for(let j=0;j<7;j++){
   const id=B('blade'+(k+1)+'_'+j,[k*.74,.17+.346*j,0],[1.48,.328,.067],[jambs[k<0?0:1]],mat,'horizontal');
   drive(id,'shutter'+(k+1),'hinge',[k*1.48,0,0],up,k*1.57);
  }
 }else if(kind==='glazed_portal'){
  for(const k of ends){
   const id=B('leaf'+(k+1),[k*.738,1.22,0],[1.474,2.42,.072],[top],glass,'glass');
   const handle=B('pull'+(k+1),[k*.11,1.22,.09],[.05,.54,.073],[id],steel,'plain',undefined,'round');
   for(const part of [id,handle])drive(part,'wing'+(k+1),'hinge',[k*1.48,0,0],up,k*1.57);
  }
 }else if(kind==='laminated_glass'){
  B('inner',[0,1.22,-.043],[2.96,2.44,.055],jambs,glass,'glass');
  B('film',[0,1.22,0],[2.96,2.44,.03],jambs,'plastic');
  B('outer',[0,1.22,.043],[2.96,2.44,.055],jambs,glass,'glass');
 }else if(kind==='glass_balustrade'){
  for(let i=0;i<4;i++)B('pane'+i,[-1.11+.74*i,.54,0],[.72,.88,.061],[top],glass,'glass');
 }else throw Error('Unknown motion asset '+kind);
}

// Shared full-height guide walls and jambs leave four independent destructive
// elements per storey. Twenty landings + cabin + plant use 95/96 slots.
export function tallLift(s,p,stops){
 if(!Number.isInteger(stops)||stops<5||stops>20)throw Error('Tall lift needs 5–20 stops');
 const scale=({compact:.75,standard:1,large:1.35})[s.size]??1;
 const {rows,box:B}=p,H=2.8*stops;
 function motion(id,group,axis,distance,pivot=zero,meta={}){
  rows.find(r=>r.id===id).motion={group,kind:'slide',axis,amount:distance*scale,pivot:pivot.map(n=>n*scale),...meta};
  return id;
 }
 const guides=ends.map(k=>B('guide'+(k+1),[k*1.34,H/2,-.17],[.16,H,2.64],[],'steel','rib'));
 B('rear_panel',[0,H/2,-1.59],[2.84,H,.16],guides,'glass','glass');
 const jambs=ends.map((k,i)=>B(i?'jambR':'jambL',[k*.995,H/2,1.31],[.87,H,.08],[guides[i]],'aluminum','vertical'));
 const beam=B('drive_beam',[0,H+.09,-.15],[2.95,.18,2.68],guides,'steel');
 B('traction_drive',[0,H+.49,-.3],[1.03,.62,1.1],[beam],'steel','rib');
 const ropes=ends.map(k=>B('cable'+(k+1),[k*1.13,H*.5,-.2],[.067,H,.067],[beam],'copper','plain',undefined,'round'));
 const counter=B('counterweight',[0,H-1.57,-1.345],[1.62,1.75,.22],ropes,'steel','horizontal');
 const floor=B('floor',[0,.09,0],[2,.18,2.38],ropes,'steel','panel');
 const sides=ends.map(k=>B('side'+(k+1),[k*.94,1.35,0],[.12,2.34,2.38],[floor],'glass','glass'));
 const back=B('back',[0,1.35,-1.12],[1.76,2.34,.14],[floor],'steel','panel');
 const roof=B('roof',[0,2.59,0],[2,.14,2.38],sides,'steel');
 motion(floor,'lift',up,2.8,zero,{lift:true,tall:true,stops});
 for(const id of [...sides,back,roof])motion(id,'lift',up,2.8);
 motion(counter,'lift',[0,-1,0],2.8);
 for(let i=0;i<stops;i++){
  const y=2.8*i;
  const deck=B('landing'+i,[0,y+.09,1.95],[2.1,.18,1.5],guides,'concrete','plain');
  for(const k of ends){
   const leaf=B('gate'+i+'_'+(k+1),[k*.27,y+1.49,1.22],[.54,2.59,.055],[deck],'steel','vertical');
   motion(leaf,'landing_'+i,right,k*.57,[0,y,1.22],{landing:i});
  }
  B('call'+i,[.8,y+1.28,1.39],[.19,.39,.08],[jambs[1]],'copper','panel');
 }
 return rows;
}
