import {Quaternion,Vector3} from 'three';
// Wall construction around reviewed openings, and the checks that keep each
// doorway usable. Coordinates are the squared (u,v) frame of outline-building.
const EPS=1e-6,HALF=Math.PI/2;
export function openWall(w,cuts){
 const {add,colour,pos,rot,rows,run,ri,tag,y,h,yaw,sup,wall,wallMat,wallPattern,sidingColours}=w;
 const top=Math.max(...cuts.map(c=>c.top)),parts=[],piers=[];
 const block=(id,from,to,low,high,refs)=>{const [a,b]=pos((from+to)/2);return colour(add(tag+id,a,y+(low+high)/2,b,[to-from,high-low,wall],refs,wallMat,wallPattern,yaw),sidingColours)};
 let edge=run.from;
 for(let i=0;i<=cuts.length;i++){const end=cuts[i]?.from??run.to;piers.push(block('pier'+i,edge,end,0,top,sup));edge=cuts[i]?.to}
 parts.push(...piers);
 const lintel=block('lintel',run.from,run.to,top,h,piers);
 parts.push(lintel);
 for(const [i,c] of cuts.entries()){
  const mid=(c.from+c.to)/2,width=c.to-c.from,[a,b]=pos(mid);
  const head=top-c.top>.02?block(c.id+'_head',c.from,c.to,c.top,top,[piers[i],piers[i+1]]):lintel;
  if(c.kind==='door'){
   const pair=c.hinge===0,leaf=pair?width/2:width;
   for(const end of pair?[-1,1]:[c.hinge]){
    const [la,lb]=pos(pair?mid+end*leaf/2:mid);
    add(tag+c.id+(pair?end<0?'_door0':'_door1':'_door'),la,y+c.top/2,lb,[leaf-(pair?.04:.06),c.top-.04,.07],sup,'wood','vertical',yaw,{colors:w.door});
    // Leaves swing into the room. A pair shares one group, so one action moves both.
    const p=pos(mid+end*(width/2-.03)),pivot=new Vector3(p[0],y,p[1]).applyQuaternion(rot);
    rows.at(-1).motion={kind:'hinge',group:'door_'+c.id,pivot:pivot.toArray(),axis:[0,1,0],amount:-end*run.out*(run.axis==='u'?1:-1)*HALF};
   }
   continue;
  }
  const sill=block(c.id+'_sill',c.from,c.to,0,c.bottom,sup);
  add(tag+c.id+'_glass',a,y+(c.bottom+c.top)/2,b,[width,c.top-c.bottom,.05],[sill,head],'glass','glass',yaw);
  if(!w.shutter)continue;
  const room=side=>{const n=cuts[i+side],free=side<0?c.from-(n?.to??run.from):(n?.from??run.to)-c.to;return free>=(n?.kind==='window'?.9:.5)-EPS};
  const off=run.axis==='u'?[0,run.out]:[run.out,0],gap=wall/2+.03;
  if(room(-1)&&room(1))for(const k of [-1,1]){
   const q=pos(mid+k*(width/2+.22));
   add(tag+c.id+'_shutter'+(k<0?'a':'b'),q[0]+off[0]*gap,y+(c.bottom+c.top)/2,q[1]+off[1]*gap,[.4,c.top-c.bottom,.05],[lintel],'wood','horizontal',yaw,{colors:w.shutter});
  }
 }
 return parts;
}
// Axis-aligned bounds of a finished row in the squared frame.
export function bounds(row,back){
 const c=new Vector3(...row.center).applyQuaternion(back),q=back.clone().multiply(new Quaternion(...row.rotation));
 const e=[0,0,0];
 for(let i=0;i<3;i++){const v=new Vector3().setComponent(i,row.size[i]/2).applyQuaternion(q);e[0]+=Math.abs(v.x);e[1]+=Math.abs(v.y);e[2]+=Math.abs(v.z)}
 return [[c.x-e[0],c.x+e[0]],[c.y-e[1],c.y+e[1]],[c.z-e[2],c.z+e[2]]];
}
export const meet=(a,b)=>a.every((r,i)=>r[0]<b[i][1]-.01&&r[1]>b[i][0]+.01);
export function removeSets(rows,drop){
 for(let i=rows.length-1;i>=0;i--)if([...drop].some(p=>rows[i].id.startsWith(p)))rows.splice(i,1);
 (rows.suppressed??=[]).push(...[...drop].sort().map(p=>'furniture '+p.slice(0,-1)));
}
// Prove that every door can swing and be walked through, then ramp it to ground.
// Generated furniture gives way as a whole set. Anything structural is refused.
export function clearDoors({add,rows,rot,runs,porched,frontRun,found},cuts){
 const doors=cuts.filter(c=>c.kind==='door'),back=rot.clone().invert(),zones=[];
 for(const c of doors){
  const r=runs[c.run],leaf=c.hinge===0?(c.to-c.from)/2:c.to-c.from,depth=Math.max(leaf,.9);
  // From the inner wall face to the end of the swing, clear of floor and lintel.
  const across=[r.at-r.out*.21,r.at-r.out*(.2+depth)].sort((a,b)=>a-b),along=[c.from+.02,c.to-.02],tall=[found+.05,found+c.top-.05];
  zones.push({c,box:r.axis==='u'?[along,tall,across]:[across,tall,along]});
 }
 for(const [i,a] of zones.entries())for(const b of zones.slice(i+1))if(meet(a.box,b.box))throw Error('Doors '+a.c.id+' and '+b.c.id+' swing into each other');
 const drop=new Set();
 for(const row of rows){
  if(row.motion)continue;
  const box=bounds(row,back);
  for(const z of zones)if(meet(box,z.box)){
   const set=/^f\d+_bay\d+_[a-z]+_/.exec(row.id);
   if(!set)throw Error('Door '+z.c.id+' is blocked by '+row.id);
   drop.add(set[0]);
  }
 }
 if(drop.size){
  removeSets(rows,drop);
 }
 const step=rows.findIndex(r=>r.id==='porchstep');
 if(step>=0)rows.splice(step,1);
 for(const c of [...doors].sort((a,b)=>(b.run===frontRun)-(a.run===frontRun))){
  const r=runs[c.run],onPorch=porched&&c.run===frontRun,mid=(c.from+c.to)/2,d=1.2,a=Math.atan2(found,d);
  const v=r.at+r.out*((onPorch?2:0)+d/2),yaw=(r.axis==='u'?0:HALF)+(r.out===1?0:Math.PI);
  const id=rows.some(x=>x.id==='entrance_ramp')?'ramp_'+c.id:'entrance_ramp';
  add(id,r.axis==='u'?mid:v,found/2-.04/Math.cos(a),r.axis==='u'?v:mid,[c.to-c.from+.3,.08,Math.hypot(d,found)],[onPorch?'porch':'fnd0'],'stone','plain',yaw,{pitch:a});
 }
}
