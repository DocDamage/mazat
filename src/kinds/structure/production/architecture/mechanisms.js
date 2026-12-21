import {Vector3,Quaternion} from 'three';
import {SIZES} from './catalog.js';
// Motion is authored in assembly-local metres. All intact members move in concert.
export function mechanismRows(s,rows){
 const scale=SIZES[s.size],group=(id,ids,kind,pivot,axis,amount,extra={})=>{
  for(const r of rows)if(ids.includes(r.id))r.motion={group:id,kind,pivot:pivot.map(v=>v*scale),axis,amount:kind==='slide'?amount*scale:amount,...extra};
 };
 const hinge=(id,ids,p,angle)=>group(id,ids,'hinge',p,[0,1,0],angle);
 switch(s.type){
 case 'door':hinge('door',['leaf0','handle0'],[-.395,0,0],-Math.PI/2);break;
 case 'double_door':hinge('left',['leaf0','handle0'],[-.77,0,0],-Math.PI/2);hinge('right',['leaf1','handle1'],[.77,0,0],Math.PI/2);break;
 case 'garage_door':group('garage',['leaf0','handle0'],'slide',[0,0,0],[0,1,0],2.25);break;
 case 'shutters':hinge('left',['leaf0'],[-.86,0,0],-Math.PI);hinge('right',['leaf2'],[.86,0,0],Math.PI);break;
 case 'elevator':group('lift',['floor','side0','side2','roof','back'],'slide',[0,0,0],[0,1,0],2.8);break;
 case 'platform':group('lift',rows.filter(r=>!r.id.startsWith('leg')).map(r=>r.id),'slide',[0,0,0],[0,1,0],1.4);break;
 case 'roof_hvac':case 'vent':for(const r of rows.filter(r=>r.id.startsWith('louver')))group('louvers',[r.id],'hinge',r.center.map(v=>v/scale),[1,0,0],Math.PI/3);break;
 case 'escalator':for(const r of rows.filter(r=>r.id.startsWith('step')))group('escalator',[r.id],'loop',[0,0,0],[0,1,0],scale,{phase:Number(r.id.slice(4))/24});break;
 }
 return rows;
}
export function transformMotion(m,q,offset,prefix){
 return {...m,group:prefix+m.group,pivot:new Vector3(...m.pivot).applyQuaternion(q).add(new Vector3(...offset)).toArray(),axis:new Vector3(...m.axis).applyQuaternion(q).toArray(),forward:new Vector3(...(m.forward??[0,0,1])).applyQuaternion(q).toArray()};
}
export function motionPose(m,base,rotation,t){
 const p=new Vector3(...base),q=new Quaternion(...rotation),axis=new Vector3(...m.axis);
 if(m.kind==='hinge'){const h=new Quaternion().setFromAxisAngle(axis,t*m.amount);p.sub(new Vector3(...m.pivot)).applyQuaternion(h).add(new Vector3(...m.pivot));q.premultiply(h)}
 else if(m.kind==='slide')p.addScaledVector(axis,t*m.amount);
 else if(m.kind==='loop'){
  const phase=(m.phase+t)%1,a=m.amount,forward=new Vector3(...(m.forward??[0,0,1]));
  // Continuous closed path, including the concealed return under the steps.
  const at=u=>{const k=u*24;return k<10?[k*.2,k*.28]:k<12?[2-(k-10)*.3,2.8]:k<22?[1.4-(k-12)*.2,2.8-(k-12)*.28]:[-.6+(k-22)*.3,0]};
  const [y,z]=at(phase),[by,bz]=at(m.phase);p.addScaledVector(axis,(y-by)*a).addScaledVector(forward,(z-bz)*a);
 }
 return {position:p,quaternion:q};
}
// A cabin is one admission. Continuous belts can split work over several
// frames because each tread is evaluated from the common loop phase.
function configure(g,meshes){
 const m=g.members[0],prefix=g.id.endsWith('lift')?g.id.slice(0,-4):
  g.id.endsWith('escalator')?g.id.slice(0,-9):g.id.match(/^p\d+_/)?.[0]??'';
 g.deck=g.members.find(r=>r.lift||r.id===prefix+'floor'||r.id===prefix+'deck');
 g.isLift=!!g.deck&&(g.deck.lift||g.deck.id.endsWith('floor'));
 g.top=g.deck?.lift?g.deck.stops-1:g.isLift?2:1;
 g.automatic=m.automatic;
 g.gates=[];
 if(g.deck?.lift&&(!Number.isInteger(g.top)||g.top<(g.deck.tall?4:1)||g.top>(g.deck.tall?19:3)))invalid();
 g.critical=g.members.map(r=>r.id);
 const check=g.kind==='loop'?/^(motor_base|skirt\d|rail\d)$/:g.deck?/^leg\d$/:/^(jamb[LRT]|housing|base)$/;
 for(const id of meshes.keys())if(id.startsWith(prefix)&&check.test(id.slice(prefix.length)))g.critical.push(id);
 g.forward=new Vector3(...(m.forward??[0,0,1]));
 g.scale=g.deck?g.deck.amount/(g.isLift?2.8:1.4):g.kind==='loop'?m.amount:1;
 g.origin=new Vector3(...m.pivot);
 if(m.drive)g.critical.push(...['motor','upper_comb','entry_comb'].map(id=>prefix+id));
 if(g.automatic&&meshes.has(prefix+'sensor'))g.critical.push(prefix+'sensor');
 if(g.id===prefix+'rotor'&&meshes.has(prefix+'spindle'))g.critical.push(prefix+'spindle');
}
const invalid=()=>{throw Error('Invalid mechanism state')};
export class ArchitectureMechanisms{
 constructor(rows,meshes){
  this.groups=new Map();this.byPiece=new Map();this.meshes=meshes;this.cursor=0;
  for(const m of rows??[]){
   const mesh=meshes.get(m.id);
   if(!mesh||this.byPiece.has(m.id)||!['hinge','slide','loop'].includes(m.kind)||
    typeof m.group!=='string'||!Number.isFinite(m.amount)||Math.abs(m.amount)>8||
    ![m.axis,m.pivot,m.forward??[0,0,1]].every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))||
    (m.kind==='loop'&&!(m.phase>=0&&m.phase<1&&Number.isFinite(m.phase))))invalid();
   let g=this.groups.get(m.group);
   if(!g)this.groups.set(m.group,g={id:m.group,members:[],kind:m.kind,value:0,target:0,locked:false,
    emergency:false,queue:[],dwell:0,nextMember:0,debt:0,reason:''});
   if(g.kind!==m.kind)invalid();
   g.members.push({...m,base:mesh.position.toArray(),rotation:mesh.quaternion.toArray(),applied:0});
   this.byPiece.set(m.id,g);
  }
  this.order=[...this.groups.values()];
  this.panels=new Map();
  for(const g of this.order){
   configure(g,meshes);
   if(g.kind!=='loop'&&g.members.length>10)invalid();
  }
  for(const car of this.order)if(car.deck?.lift){
   const prefix=car.deck.id.slice(0,-5);
   for(const key of ['guide0','guide2','cable0','cable2','drive_beam','traction_drive']){
    if(!meshes.has(prefix+key))invalid();
    car.critical.push(prefix+key);
   }
   if(car.deck.tall)car.critical.push(prefix+'jambL',prefix+'jambR');
   for(let i=0;i<=car.top;i++){
    const gate=this.groups.get(prefix+'landing_'+i),id=prefix+'call'+i;
    if(!gate||gate.members.length!==2||gate.members.some(r=>r.landing!==i)||!meshes.has(id))invalid();
    car.gates.push(gate);gate.car=car;gate.stop=i;
    this.panels.set(id,i);this.byPiece.set(id,car);
    car.critical.push(...gate.members.map(m=>m.id));
    if(!car.deck.tall)car.critical.push(prefix+'post'+i+'_0',prefix+'post'+i+'_2');
    if(meshes.has(prefix+'landing'+i))car.critical.push(prefix+'landing'+i);
   }
  }
 }
 toggle(id,lock=false){
  const picked=this.byPiece.get(id),g=picked?.car??picked;if(!g)return false;
  if(lock){g.locked=!g.locked;return true}
  if(g.locked||g.emergency)return false;
  if(g.deck)return this.call(g.deck.id,this.panels.get(id)??picked.stop??(g.target===0?1:0));
  g.target=1-g.target;return true;
 }
 emergency(id,on=true){
  const picked=this.byPiece.get(id),g=picked?.car??picked;if(!g||typeof on!=='boolean')return false;
  g.emergency=on;return true;
 }
 call(id,stop){
  const picked=this.byPiece.get(id),g=picked?.car??picked;
  if(!g?.deck||g.locked||g.emergency||!Number.isInteger(stop)||stop<0||stop>g.top)return false;
  if(stop===g.target||g.queue.includes(stop))return true;
  if(g.value===g.target&&!g.dwell&&!g.queue.length)g.target=stop;
  else if(g.queue.length<(g.deck.tall?g.top+1:8))g.queue.push(stop);else return false;
  return true;
 }
 tick(dt,health,apply,budget=16,transport=null){
  if(!this.order.length||!(dt>0)||!Number.isFinite(dt)||!Number.isInteger(budget)||budget<0)return 0;
  let spent=0;
  // A high-rise car and all its landing doors share the same safety circuit.
  // Sample once for each drive instead of scanning all levels per gate.
  for(const g of this.order)if(!g.car){
   g.interlock=g.emergency?'Emergency stop':g.locked?'Locked':g.supply&&!g.supply.powered?'Power outage':g.critical.some(id=>!(health.get(id)>0))?'Broken linkage':'';
  }
  for(let i=0;i<this.order.length;i++){
   const g=this.order[(this.cursor+i)%this.order.length],loop=g.kind==='loop';
   const drive=g.car??g;
   const interlock=drive.interlock;
   if(interlock){g.reason=interlock;g.debt=0;continue}
   if(g.reason!=='Obstructed')g.reason='';
   if(g.car)g.target=Number(g.car.value===g.stop&&g.car.target===g.stop);
   if(g.automatic&&transport?.nearSensor){
    const near=transport.nearSensor(g);
    if(near||g.occupied)g.target=Number(near);
    g.occupied=near;
   }
   if(g.dwell>0){g.dwell=Math.max(0,g.dwell-dt);g.debt=0;continue}
   if(g.deck&&g.value===g.target&&g.queue.length)g.target=g.queue.shift();
   if(loop?!g.target:g.value===g.target){g.reason='';g.debt=0;continue}
   if(g.gates.some(a=>a.value>0)){
    g.debt=0;g.reason=g.gates.some(a=>a.reason==='Obstructed')?'Obstructed':'Closing doors';continue;
   }
   g.debt=Math.min(.1,g.debt+dt);
   const count=loop?Math.min(g.members.length,budget-spent):g.members.length;
   if(count<=0||count>budget-spent||(!loop&&g.debt<1/30))continue;
   const elapsed=g.debt;g.debt=0;
   const gap=Math.abs(g.target-g.value);
   const speed=g.car||g.automatic?2.4:g.deck?.tall?.65+1.10*Math.min(1,gap):.65;
   const next=loop?(g.value+elapsed*.16)%1:gap<=speed*elapsed?g.target:g.value+Math.sign(g.target-g.value)*speed*elapsed;
   const poses=[];
   for(let j=0;j<count;j++){
    const m=g.members[(j+g.nextMember)%g.members.length];
    poses.push([m,motionPose(m,m.base,m.rotation,next)]);
   }
   if(transport?.obstructed(g,poses,next)){g.reason='Obstructed';continue}
   g.reason='';const previous=g.value;g.value=next;
   for(const [m,pose] of poses){apply(m.id,pose);m.applied=next}
   g.nextMember=(g.nextMember+count)%g.members.length;spent+=count;
   transport?.carry(g,previous,next);
   if(g.deck&&next===g.target)g.dwell=1.5;
  }
  // If the last room consumed all available capacity, its peers still
  // accumulate bounded time and get first access on the next session tick.
  if(spent>0)this.cursor=(this.cursor+1)%this.order.length;
  return spent;
 }
 save(){
  return this.order.map(g=>[g.id,g.value,g.target,g.locked,[...g.queue],g.dwell,g.emergency,
   ...(g.kind==='loop'?[g.members.map(m=>m.applied)]:[])]);
 }
 restore(rows,apply,health){
  if(rows===undefined)return;
  if(!Array.isArray(rows)||rows.length!==this.groups.size||new Set(rows.map(r=>r?.[0])).size!==rows.length)invalid();
  // Validate all groups before moving any body.
  for(const r of rows){
   if(!Array.isArray(r)||![4,7,8].includes(r.length))invalid();
   const [id,value,target,locked,queue=[],dwell=0,emergency=false,phases]=r,g=this.groups.get(id);
   if(!g||!Number.isFinite(value)||value<0||value>g.top||!Number.isInteger(target)||target<0||target>g.top||
    typeof locked!=='boolean'||typeof emergency!=='boolean'||!Number.isFinite(dwell)||dwell<0||dwell>1.5||
    !Array.isArray(queue)||queue.length>(g.deck?.tall?g.top+1:g.deck?8:0)||queue.some(s=>!Number.isInteger(s)||s<0||s>g.top)||
    (phases!=null&&(g.kind!=='loop'||!Array.isArray(phases)||phases.length!==g.members.length||phases.some(p=>!Number.isFinite(p)||p<0||p>=1))))invalid();
  }
  for(const [id,value,target,locked,queue=[],dwell=0,emergency=false,phases] of rows){
   const g=this.groups.get(id);
   Object.assign(g,{value,target,locked,queue:[...queue],dwell,emergency,debt:0,nextMember:0});
   for(const [i,m] of g.members.entries()){
    m.applied=phases?.[i]??value;
    if(health.get(m.id)>0)apply(m.id,motionPose(m,m.base,m.rotation,m.applied));
   }
  }
 }
}
