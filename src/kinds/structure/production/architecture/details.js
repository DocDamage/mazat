import {Quaternion,Vector3,Matrix4} from 'three';
import {planner} from './plan.js';
import {squaredPlan} from './outline-building.js';
import {profile} from './skin/profiles.js';
import {regionalDetails} from './skin/detail-profiles.js';
import {solidOf,depth} from './detail-clash.js';
import {applyEdits,validateDetails} from './detail-edits.js';
import {WALLS} from './detail-walls.js';
import {ROOFS} from './detail-roofs.js';
import {MASSES} from './detail-masses.js';
import {FITTINGS} from './detail-fittings.js';
import {regionalFinish} from './surfaces/finish.js';
import {regionalForm,regionalLook,cover} from './skin/forms.js';
import {architectureMesh} from './mesh.js';
import {palette} from './catalog.js';
// Regional ornament around a finished shell. The shell is planned first and
// keeps its own section, so ornament can never cost a wall, window or stair.
// Groups that find no space or budget are left out whole and reported.
const RISE=2.8,FOUND=.3,WALL=.2,EPS=1e-6;
export const DETAIL_BUDGET={sections:3,modules:96,triangles:20000};
const PARTS={...WALLS,...ROOFS,...MASSES,...FITTINGS},CLEAR=.012;
const vec=a=>new Vector3(...a),shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
const paint=c=>({mat_ext:c,mat_int:shade(c,.92),mat_trim:shade(c,.78)});
const triangles=(cache=>row=>{
 const key=JSON.stringify([row.size,row.pattern,row.shape,row.material,row.taper,row.apex,row.form,row.finish]);
 if(!cache.has(key)){if(cache.size>20000)cache.clear();cache.set(key,architectureMesh(row,palette(row.style,row.material)).triangles)}
 return cache.get(key);
})(new Map());
// Walls, openings and roof planes, read from the finished shell.
function survey(o,shell){
 const {plan,runs,frontRun}=squaredPlan(o),turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-plan.angle),back=turn.clone().invert();
 const solid=new Map(shell.map(r=>[r.id,solidOf(r)])),look=regionalLook(profile(o.skin),regionalForm(o.skin)),faces=[];
 const extent=(r,axis)=>{const k=axis==='u'?0:2,p=solid.get(r.id).points.map(q=>q.clone().applyQuaternion(back));return {t0:Math.min(...p.map(q=>q.getComponent(k))),t1:Math.max(...p.map(q=>q.getComponent(k))),y0:solid.get(r.id).lo[1],y1:solid.get(r.id).hi[1]}};
 const inside=(u,v)=>plan.rects.some(r=>u>r.u[0]+EPS&&u<r.u[1]-EPS&&v>r.v[0]+EPS&&v<r.v[1]-EPS);
 for(let floor=0;floor<o.floors;floor++)for(const [ri,run] of runs.entries()){
  // Runs along v stop short of the corner, but the facade does not.
  const key=run.axis==='u'?'u':'v',edges=[...new Set(plan.rects.flatMap(r=>r[key]))];
  const reach=(e,dir)=>edges.find(x=>(x-e)*dir>EPS&&(x-e)*dir<WALL+.01)??e,lo=reach(run.from,-1),hi=reach(run.to,1);
  const outside=[[lo,-.05],[hi,.05]].map(([t,d])=>{const c=run.at-run.out*.05;return run.axis==='u'?!inside(t+d,c):!inside(c,t+d)});
  const mine=shell.filter(r=>r.id.startsWith('f'+floor+'_w'+ri+'_')),doors=new Map();
  for(const r of mine.filter(r=>r.motion)){const e=extent(r,run.axis),d=doors.get(r.motion.group);doors.set(r.motion.group,d?{...d,t0:Math.min(d.t0,e.t0),t1:Math.max(d.t1,e.t1)}:e)}
  faces.push({key:'f'+floor+'_w'+ri,wall:'w'+ri,ri,floor,y:FOUND+RISE*floor,axis:run.axis,at:run.at,out:run.out,from:run.from,to:run.to,lo,hi,full:[lo,hi],outside,blocks:[],
   front:ri===frontRun,rank:ri===frontRun?0:run.axis===runs[frontRun].axis?2:1,
   windows:mine.filter(r=>/glass/.test(r.id)).map(r=>extent(r,run.axis)),
   doors:[...doors.values()].map(d=>({...d,t0:d.t0-.03,t1:d.t1+.03,y0:FOUND+RISE*floor,y1:d.y1+.02}))});
 }
 return {plan,turn,back,look,solid,faces,front:faces.find(f=>f.front),extent};
}
const cross=(a,b)=>new Vector3().crossVectors(a,b);
const basis=(x,y,z)=>new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
export function buildDetails(s,o,shell){
 validateDetails(o.details);
 const v=survey(o,shell),{look,turn,back,solid,faces,front}=v,{defining,optional,unavailable}=regionalDetails(o.skin),form=regionalForm(o.skin),wanted=[...defining,...optional];
 const roofs=shell.filter(r=>/^(r\d+_|porch(roof|beam)$)/.test(r.id)),placed=[],suppressed=[],inapplicable=new Set(),queue=[];
 const wear=regionalFinish(o.skin,form,s.material),tones={trim:look.trim,sash:form.paint?.sash??look.trim,cloth:'#f6efdf',glow:'#f7b84a',leaf:'#4d7a2c',petal:'#c9262b',brass:'#b58a42',pot:'#b5532e',pane:'#43544c',shutter:look.shutters[0],roof:form.tone??look.roofs[0],wall:look.sidings[0],foundation:look.foundation,brick:'#96523f',iron:'#2f3033'};
 const out=f=>(f.axis==='u'?new Vector3(0,0,f.out):new Vector3(f.out,0,0)).applyQuaternion(turn),along=f=>(f.axis==='u'?new Vector3(1,0,0):new Vector3(0,0,1)).applyQuaternion(turn);
 const world=(f,[t,y,n])=>(f.axis==='u'?new Vector3(t,y,f.at+f.out*n):new Vector3(f.at+f.out*n,y,t)).applyQuaternion(turn);
 // The wall's own axes; x flips so that the frame stays right-handed.
 const facing=f=>{const z=out(f),y=new Vector3(0,1,0);return basis(cross(y,z),y,z)};
 const probe=(center,rotation,size)=>solidOf({id:'probe',center:center.toArray(),rotation:rotation.toArray(),size});
 const porchRows=shell.filter(r=>/^porchpost\d+$/.test(r.id));
 const local=r=>vec(r.center).applyQuaternion(back),split=p=>front.axis==='u'?[p.x,(p.z-front.at)*front.out]:[p.z,(p.x-front.at)*front.out];
 const ramps=shell.filter(r=>/ramp/.test(r.id)&&Math.abs(split(local(r))[1])<4&&split(local(r))[1]>0).map(r=>v.extent(r,front.axis));
 const c={
  form,region:o.skin,roof:form.roof,across:form.across,cover:form.cover,sash:form.sash,verge:form.verge,material:s.material,floor:FOUND,floors:o.floors,shell,solid,faces,front,eave:form.eave,
  middle:['u','v'].map(k=>(v.plan.rects[0][k][0]+v.plan.rects[0][k][1])/2),span:['u','v'].map(k=>v.plan.rects[0][k][1]-v.plan.rects[0][k][0]),
  peak:Math.max(...shell.filter(r=>/^r\d+_/.test(r.id)).map(r=>solid.get(r.id).hi[1])),
  // Volumes may stand inside walls and eaves, but never in front of an opening.
  solidWalls:shell.filter(r=>!r.motion&&!/glass|ramp|^porch/.test(r.id)).map(r=>r.id),
  turnSign:front.axis==='u'?front.out:-front.out,
  has:k=>wanted.includes(k),
  porch:shell.some(r=>r.id==='porch')?{deck:'porch',posts:porchRows.map(r=>{const [t,n]=split(local(r));return {id:r.id,t,n,top:r.center[1]+r.size[1]/2}}).sort((a,b)=>a.t-b.t),
   ramp:ramps.length?{t0:Math.min(...ramps.map(r=>r.t0)),t1:Math.max(...ramps.map(r=>r.t1))}:null}:null,
  top:f=>faces.findLast(q=>q.wall===f.wall),
  // Highest point a board of this depth can reach before a roof is in the way.
  under(f,deep){
   const id=f.key+'_'+deep;if(ceilings.has(id))return ceilings.get(id);
   let low=f.y+1,high=f.y+RISE-(f.floor===o.floors-1?.16:0);
   const free=y=>{const p=probe(world(f,[(f.lo+f.hi)/2,(f.y+.9+y)/2,deep/2]),facing(f),[f.hi-f.lo-.01,y-f.y-.9,deep-.004]);return !roofs.some(r=>depth(p,solid.get(r.id))>.002)};
   if(!free(high)){for(let i=0;i<12;i++){const m=(low+high)/2;free(m)?low=m:high=m}high=low}
   ceilings.set(id,high-.005);return high-.005;
  },
  facing:r=>{const d=local(r);return (front.axis==='u'?d.z:d.x)*front.out>.05},
  outward:r=>{const m=local(r),w=v.plan.rects[Number(/^r(\d+)/.exec(r.id)[1])],d=new Vector3(m.x-(w.u[0]+w.u[1])/2,0,m.z-(w.v[0]+w.v[1])/2).applyQuaternion(turn);return Math.sign(new Vector3(0,0,1).applyQuaternion(new Quaternion(...r.rotation)).dot(d))||1},
  // A roof plane: heights are measured from its top surface above the wall.
  slope(r){
   const q=new Quaternion(...r.rotation),taper=(r.taper??1)<1,half=r.size[1]/2,thick=r.size[2]/2;
   const up=new Vector3(0,1,0).applyQuaternion(q),n=new Vector3(0,0,1).applyQuaternion(q);
   const inward=new Vector3(up.x,0,up.z),run=inward.length();inward.divideScalar(run);
   const tan=up.y/run,eave=vec(r.center).addScaledVector(up,-half).addScaledVector(n,thick),over=0;
   const base=eave.clone().addScaledVector(inward,over).setY(eave.y+over*tan),rise=2*half*up.y-over*tan,total=2*half*up.y,wide=r.size[0],tip=taper?(r.taper??0)*wide:wide;
   return {tan,rise,reach:rise/tan,y:base.y,base,inward,side:cross(new Vector3(0,1,0),inward.clone().negate()),width:h=>wide+(tip-wide)*(h+over*tan)/total-(taper?0:2*form.verge)};
  },
  // A volume at a corner takes the end of both walls that meet there.
  clip(f,i,by){
   const side=faces.find(q=>q.floor===f.floor&&q.axis!==f.axis&&Math.abs(q.at-f.full[i])<.01),k=side?Math.abs(side.full[0]-f.at)<.01?0:1:0;
   for(const [wall,end] of [[f.wall,i],[side?.wall,k]])for(const q of faces)if(q.wall===wall){if(end)q.hi=q.full[1]-by;else q.lo=q.full[0]+by;q.outside=q.outside.map((v,j)=>j===end?false:v)}
  },
  skip(reason){inapplicable.add(current);suppressed.push({feature:current,reason})},
  group(id,rank,make){queue.push({feature:current,id,rank,make,order:queue.length})}
 },ceilings=new Map();
 let current=null;
 for(const kind of [...wanted.filter(k=>MASSES[k]),'sashes',...wanted.filter(k=>!MASSES[k]),...(form.layout?[]:['gable_lights']),'belt']){current=kind;PARTS[kind](c)}
 // What defines the region goes first, front before sides, then the rest.
 const priority=q=>{const d=defining.indexOf(q.feature);return q.feature==='sashes'?[1,-1,q.rank,q.order]:['belt','gable_lights'].includes(q.feature)?[2,0,0,q.order]:d>=0?[0,q.rank,d,q.order]:[1,optional.indexOf(q.feature),q.rank,q.order]};
 queue.sort((a,b)=>{const x=priority(a),y=priority(b);for(let i=0;i<4;i++)if(x[i]!==y[i])return x[i]-y[i];return 0});
 const sections=[],groups=[];
 function assemble(q){
  const {rows,box}=planner({...s,size:'standard'}),links=new Map(),own=[],left=[],prefix=q.feature+'_'+q.id+'_';let problem=null;
  const put=(id,center,rotation,size,opt,on,through=[])=>{
   const name=prefix+id;if(problem)return name;
   if(!on.length&&!opt.ground){problem='nothing carries '+id;return name}
   if(size.some(x=>!(x>.015))){problem='no space for '+id;return name}
   const inner=on.filter(x=>x.startsWith(prefix)),outer=on.filter(x=>!x.startsWith(prefix));
   box(name,center.toArray(),size,inner,opt.material??'wood',opt.pattern??'plain',rotation.toArray(),opt.shape??'box');
   const row=rows.at(-1);
   if(opt.taper!==undefined||opt.shape==='taper')row.taper=opt.taper??0;if(opt.apex!==undefined)row.apex=opt.apex;if(opt.form)row.form=opt.form;
   if(row.material!=='glass'){const c=paint(tones[opt.colour??'trim']);row.colors=row.shape==='box'&&row.pattern==='plain'?{...c,mat_trim:c.mat_ext}:c;row.finish=opt.finish??wear[opt.colour??'trim']??'paint';if(opt.tones)for(const [k,t] of Object.entries(opt.tones))row.colors={...row.colors,[k]:tones[t]}}
   if(outer.length)links.set(name,outer.slice(0,8));
   const mine=solidOf(row),skip=new Set(through);
   const drop=other=>{if(!opt.may)return false;rows.pop();links.delete(name);left.push({feature:q.feature,piece:name,reason:'cuts into '+other});return true};
   for(const r of shell)if(!skip.has(r.id)&&depth(mine,solid.get(r.id))>CLEAR){if(drop(r.id))return name;problem=id+' cuts into '+r.id;return name}
   for(const p of placed)if(!skip.has(p.id)&&depth(mine,p)>CLEAR){if(drop(p.id))return name;problem=id+' cuts into '+p.id;return name}
   own.push(mine);return name;
  };
  // Shell pieces that lie flat behind a wall piece carry it.
  const carriers=(f,center,rotation,size,inset)=>{
   const p=solidOf({id:'probe',center:center.clone().addScaledVector(out(f),inset?0:-.03).toArray(),rotation:rotation.toArray(),size:inset?size.map(x=>x+.04):size});
   return shell.filter(r=>!r.motion&&/^(f\d+_w\d+_|fnd|deck|landing)/.test(r.id)&&!/glass|shutter|beam|tie/.test(r.id)&&depth(p,solid.get(r.id))>.004)
    .sort((a,b)=>/(lintel|solid)$/.test(b.id)-/(lintel|solid)$/.test(a.id)).map(r=>r.id);
  };
  const g={
   made:()=>rows.map(r=>r.id),
   world(id,[u,y,w],size,opt){return put(id,new Vector3(u,y,w).applyQuaternion(turn),turn.clone(),size,opt,opt.on,opt.through)},
   // A railing or screen between two points [t,n] on the ground plan.
   panel(f,id,a,b,y,h,depth,opt){const p=world(f,[a[0],y,a[1]]),q=world(f,[b[0],y,b[1]]),x=q.clone().sub(p),l=x.length();x.normalize();const Yup=new Vector3(0,1,0);return put(id,p.add(q).multiplyScalar(.5),basis(x,Yup,cross(x,Yup)),[l,h,depth],{shape:'form',...opt},opt.on)},
   // A tiled plane from its lower to its upper edge.
   pane(f,id,a,b,w,t,opt){const p=world(f,a),q=world(f,b),y=q.clone().sub(p),l=y.length();y.normalize();const z=new Vector3(0,1,0).addScaledVector(y,-y.y).normalize();return put(id,p.add(q).multiplyScalar(.5).addScaledVector(z,t/2),basis(cross(y,z),y,z),[w,l,t],{shape:'form',form:{...cover(form.cover==='thatch'?'clay':form.cover,w,l),taper:1},taper:1,colour:'roof',...opt},opt.on,opt.through)},
   wall(f,id,t,y,n,size,opt={}){const rotation=facing(f);if(opt.yaw)rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),opt.yaw));if(opt.roll)rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),opt.roll));const center=world(f,[t,y,n]);return put(id,center,rotation,size,opt,opt.on??(opt.ground?[]:carriers(f,center,rotation,size,opt.inset)),opt.through)},
   bar(f,id,a,b,w,d,opt={},bracket=false){
    const p=world(f,a),q=world(f,b),y=q.clone().sub(p),l=y.length();y.normalize();
    let z=out(f);if(Math.abs(z.dot(y))>.95)z=new Vector3(0,1,0);z.addScaledVector(y,-z.dot(y)).normalize();
    const rotation=basis(cross(y,z),y,z),size=[w,l+(opt.grow??0),d],center=p.clone().add(q).multiplyScalar(.5),on=opt.on??(bracket?carriers(f,p,facing(f),[.12,.12,.12]):carriers(f,center,rotation,size));
    return put(id,center,rotation,size,opt,on,bracket||opt.on?on:[]);
   },
   on(r,id,at,size,opt={}){
    const rotation=new Quaternion(...r.rotation),center=vec(at).applyQuaternion(rotation).add(vec(r.center));
    if(opt.roll)rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),opt.roll));
    return put(id,center,rotation,size,opt,opt.on??[r.id],opt.through);
   },
   roof(p,id,[t,y,n],size,opt={}){
    const center=p.base.clone().addScaledVector(p.side,t).addScaledVector(p.inward,n);center.y=y;
    return put(id,center,basis(p.side,new Vector3(0,1,0),p.inward.clone().negate()),size,opt,opt.on,opt.through);
   },
   fail(reason){problem??=reason}
  };
  q.make(g);
  return {rows,links,own,left,problem:problem??(rows.length?null:'no space')};
 }
 for(const q of queue){
  const name=q.feature+'_'+q.id,made=assemble(q);
  if(made.problem){suppressed.push({feature:q.feature,group:name,reason:made.problem.replaceAll(name+'_','')});continue}
  suppressed.push(...made.left);
  const tris=made.rows.reduce((n,r)=>n+triangles(r),0);
  let room=sections.find(x=>x.rows.length+made.rows.length<=DETAIL_BUDGET.modules&&x.tris+tris<=DETAIL_BUDGET.triangles);
  if(!room&&sections.length<DETAIL_BUDGET.sections&&made.rows.length<=DETAIL_BUDGET.modules&&tris<=DETAIL_BUDGET.triangles)sections.push(room={id:'detail_'+sections.length,rows:[],links:[],tris:0});
  if(!room){suppressed.push({feature:q.feature,group:name,reason:'over the detail budget'});continue}
  room.tris+=tris;room.rows.push(...made.rows);placed.push(...made.own);
  for(const [id,list] of made.links)room.links.push(...list.map(source=>({id,source,region:'main'})));
  groups.push({feature:q.feature,group:name,pieces:made.rows.map(r=>r.id)});
 }
 const kept=()=>new Set(groups.filter(g=>g.pieces.length).map(g=>g.feature));
 const before=kept(),lost=defining.filter(k=>!before.has(k)&&!inapplicable.has(k));
 const why=k=>k.replaceAll('_',' ')+' ('+(suppressed.find(q=>q.feature===k)?.reason??'nothing to put it on')+')';
 if(lost.length)throw Error('This building would lose what defines '+o.skin+': '+lost.map(why).join(', '));
 if(!defining.some(k=>before.has(k)))throw Error('No defining detail of '+o.skin+' fits this building: '+defining.map(why).join(', '));
 const edits=applyEdits({edits:o.details.edits??[],sections,groups,shell,solid,suppressed});
 const after=kept(),cut=defining.filter(k=>before.has(k)&&!after.has(k));
 if(cut.length)throw Error('The edits remove what defines '+o.skin+': '+cut.join(', ').replaceAll('_',' '));
 return {sections:sections.filter(x=>x.rows.length).map(({id,rows,links})=>({id,rows,links})),shell:edits.shell,suppressed,
  details:{defining,optional,unavailable,groups:groups.filter(g=>g.pieces.length),edits:edits.applied}};
}
