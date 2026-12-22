// Reviewed interior walls. Each runs parallel to one outline edge, `offset`
// metres in from it, wall to wall unless `from` and `to` shorten it. The
// doorway is a gap measured along the same edge. With `hinge` ('from' or 'to')
// it gets a leaf that swings 'toward' or 'away' from that edge.
import {Vector3} from 'three';
const EPS=1e-6,THICK=.12,HEAD=2.1;
export const PARTITION={max:8,door:[.8,2],thickness:THICK};
export function interiorWalls(o,plan,toLocal){
 const list=o.partitions;
 if(!Array.isArray(list)||!list.length||list.length>PARTITION.max)throw Error('List 1–'+PARTITION.max+' interior walls');
 if(plan.rects.length!==1)throw Error('Interior walls need a single rectangular plan');
 const r=plan.rects[0],turn=o.outline.reduce((s,[x,z],i)=>s+x*o.outline[(i+1)%o.outline.length][1]-z*o.outline[(i+1)%o.outline.length][0],0)<0?-1:1,ids=new Set();
 return list.map(p=>{
  const fail=m=>{throw Error('Interior wall '+(p?.id??'?')+': '+m)};
  if(typeof p?.id!=='string'||!/^[a-z][a-z0-9_]{0,15}$/.test(p.id)||ids.has(p.id))fail('use a unique ID of up to 16 characters');
  ids.add(p.id);
  if(!Number.isInteger(p.edge)||!o.outline[p.edge])fail('unknown outline edge');
  if(!Number.isInteger(p.floor)||p.floor<0||p.floor>=o.floors)fail('unknown floor');
  if(![p.offset,p.door?.from,p.door?.to,p.from??0,p.to??0].every(Number.isFinite))fail('needs an offset and a doorway in metres');
  const a=o.outline[p.edge],b=o.outline[(p.edge+1)%o.outline.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/l,(b[1]-a[1])/l];
  const at=t=>toLocal([a[0]+d[0]*t-d[1]*turn*p.offset,a[1]+d[1]*t+d[0]*turn*p.offset]);
  const s=at(0),e=at(1),axis=Math.abs(e[0]-s[0])>Math.abs(e[1]-s[1])?'u':'v',i=axis==='u'?0:1;
  if(Math.abs(e[1-i]-s[1-i])>.02)fail('its edge is not square to the building');
  const across=axis==='u'?r.v:r.u,along=(axis==='u'?r.u:r.v).map((v,k)=>v+(k?-.2:.2)),line=s[1-i];
  if(line<across[0]+.2+THICK/2-EPS||line>across[1]-.2-THICK/2+EPS)fail('lies outside the building');
  const span=(from,to)=>[at(from)[i],at(to)[i]].sort((x,y)=>x-y),flip=at(1)[i]<at(0)[i];
  let [low,high]=along;
  if(p.from!==undefined){const v=at(p.from)[i];flip?high=Math.min(high,v):low=Math.max(low,v)}
  if(p.to!==undefined){const v=at(p.to)[i];flip?low=Math.max(low,v):high=Math.min(high,v)}
  const [d0,d1]=span(p.door.from,p.door.to),width=d1-d0;
  if(p.door.to<=p.door.from||width<PARTITION.door[0]-EPS||width>PARTITION.door[1]+EPS)fail('doorway width must be '+PARTITION.door.join('–')+' m');
  if(d0<low+.1-EPS||d1>high-.1+EPS)fail('doorway needs 0.1 m of wall at each side');
  let leaf=null;
  if(p.door.hinge!==undefined){
   if(!['from','to'].includes(p.door.hinge)||!['toward','away'].includes(p.door.swing))fail("a leaf needs hinge 'from' or 'to' and swing 'toward' or 'away'");
   if(width>1.2+EPS)fail('a leaf can be at most 1.2 m wide');
   const atLow=(p.door.hinge==='from')!==flip,side=Math.sign(toLocal(a)[1-i]-line)*(p.door.swing==='toward'?1:-1);
   leaf={atLow,amount:(atLow?1:-1)*side*(axis==='u'?-1:1)*Math.PI/2};
  }
  return {id:p.id,floor:p.floor,axis,line,low,high,d0,d1,leaf};
 });
}
export function buildInteriorWalls({add,rows,rot,y,height,base,colors,material,overlap},walls){
 for(const w of walls){
  const tag='f'+w.floor+'_part_'+w.id,yaw=w.axis==='u'?0:Math.PI/2,sup=base(w.floor),low=y(w.floor);
  const put=(id,a,b,c,d,refs)=>{const m=(a+b)/2;return add(tag+id,w.axis==='u'?m:w.line,low+(c+d)/2,w.axis==='u'?w.line:m,[b-a,d-c,THICK],refs,material,'plain',yaw,{colors})};
  const sides=[put('_a',w.low,w.d0,0,height,sup),put('_b',w.d1,w.high,0,height,sup)];
  put('_head',w.d0,w.d1,HEAD,height,sides);
  if(w.leaf){
   const at=t=>w.axis==='u'?[t,w.line]:[w.line,t],[u,v]=at((w.d0+w.d1)/2),[pu,pv]=at(w.leaf.atLow?w.d0+.03:w.d1-.03);
   add(tag+'_door',u,low+HEAD/2,v,[w.d1-w.d0-.06,HEAD-.04,.07],sup,'wood','vertical',yaw,{colors});
   rows.at(-1).motion={kind:'hinge',group:'door_'+w.id,pivot:new Vector3(pu,low,pv).applyQuaternion(rot).toArray(),axis:[0,1,0],amount:w.leaf.amount};
  }
 }
 // Generated furniture gives way as a set. Windows and stairs do not.
 const walls3=rows.filter(r=>/^f\d+_part_/.test(r.id)),drop=new Set();
 for(const wall of walls3)for(const row of rows){
  if(/^f\d+_part_/.test(row.id)||!overlap(wall,row))continue;
  const set=/^f\d+_bay\d+_[a-z]+_/.exec(row.id);
  if(set)drop.add(set[0]);
  else if(/^flight\d+$/.test(row.id))throw Error('Interior wall '+wall.id.replace(/^f\d+_part_|_(a|b|head)$/g,'')+' cuts through the stair');
  else if(/glass/.test(row.id))throw Error('Interior wall '+wall.id.replace(/^f\d+_part_|_(a|b|head)$/g,'')+' meets a window');
 }
 return drop;
}
