import {Quaternion,Vector3} from 'three';
import {selection} from '../catalog.js';
import {outlinePlan} from '../outline-building.js';
import {closest,gap} from './frontage.js';
// Plan geometry of a building's pieces, and what of it stands on the ground.
export const RAMP=/^(entrance_ramp|ramp_)/;
export const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
export function hull(points){
 const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),half=list=>{const h=[];for(const q of list){while(h.length>1&&cross(h.at(-2),h.at(-1),q)<=1e-9)h.pop();h.push(q)}return h.slice(0,-1)};
 return [...half(p),...half(p.reverse())];
}
// Plan outline and height span of every piece, in town coordinates.
export function pieces(house,style){
 const material=house.material,rows=outlinePlan(selection('outline_building',house.skinEntry?.style??style,'standard',material),house.options);
 return rows.map(r=>{
  const q=new Quaternion(...r.rotation),pts=[],ys=[];
  for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
   const v=new Vector3(x*r.size[0],y*r.size[1],z*r.size[2]).applyQuaternion(q);
   pts.push([v.x+r.center[0]+house.c[0],v.z+r.center[2]+house.c[1]]);ys.push(v.y+r.center[1]+house.y);
  }
  return {id:r.id,hull:hull(pts),low:Math.min(...ys),high:Math.max(...ys),row:r};
 });
}
export const within=(p,h)=>h.every((a,i)=>cross(a,h[(i+1)%h.length],p)>=0);
export const reachTo=(p,h)=>within(p,h)?0:Math.min(...h.map((a,i)=>gap(p,closest(p,a,h[(i+1)%h.length]))));
const segments=(a,b,c,d)=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0?0:Math.min(gap(a,closest(a,c,d)),gap(b,closest(b,c,d)),gap(c,closest(c,a,b)),gap(d,closest(d,a,b)));
export const clearance=(a,b,h)=>within(a,h)||within(b,h)?0:Math.min(...h.map((p,i)=>segments(a,b,p,h[(i+1)%h.length])));
// Pieces that rest on the ground: foundation, porch, step and ramp.
export const grounded=(list,y)=>list.filter(p=>p.low<=y+.05);
// Plan outlines, around the building's own origin, that need level ground.
export function padsOf(house){
 const own=grounded(pieces({...house,c:[0,0],y:0}),0),front=own.filter(p=>!/^fnd/.test(p.id)),tidy=h=>h.map(q=>q.map(v=>Math.round(v*1000)/1000+0));
 return [...own.filter(p=>/^fnd/.test(p.id)).map(p=>tidy(p.hull)),...(front.length?[tidy(hull(front.flatMap(p=>p.hull)))]:[])];
}
