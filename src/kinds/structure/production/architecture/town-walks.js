import {roadReach} from './roads.js';
// Where people walk in a town: sidewalks, lanes, paths and crosswalks.
// Sidewalk centre lines, as [lateral offset, height] per road type.
const WALKS={street:[[4.25,.24]],main_street:[[7.55,.24]],country_road:[[3.85,.08]],gravel_lane:[[0,.08]],footpath:[[0,.1]]};
export function offsetLine(p,d){
 return p.map((q,i)=>{
  const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
  return [q[0]-dz/l*d,q[1]+dx/l*d,q[2]];
 });
}
// Walk lines of the whole town, world coordinates with heights.
export function walkLines(m,roads=m.roads){
 const lines=[];
 for(const r of roads){
  const sides=r.type==='street'||r.type==='main_street'?{both:[1,-1],left:[1],right:[-1],none:[]}[r.sides]:[1];
  for(const [d,lift] of WALKS[r.type]??[])for(const s of d?sides:[0])lines.push(offsetLine(r.path,d*s).map(q=>[q[0],q[1],q[2]+lift]));
 }
 // Crosswalks: across each intersection arm, linking the sidewalks.
 for(const c of m.crossings){
  const reach=c.road==='main_street'?7.55:4.25,mid=(roadReach(c.road)+reach+2.5)/2+.5,a=c.rotation*Math.PI/180;
  for(const deg of c.kind==='cross'?[0,90,180,270]:[0,180,270]){
   const t=deg*Math.PI/180-a,along=[Math.cos(t),Math.sin(t)],across=[-along[1],along[0]],o=[c.at[0]+along[0]*mid,c.at[1]+along[1]*mid];
   lines.push([[o[0]-across[0]*reach,o[1]-across[1]*reach,c.y+.12],[o[0]+across[0]*reach,o[1]+across[1]*reach,c.y+.12]]);
  }
 }
 return lines;
}
