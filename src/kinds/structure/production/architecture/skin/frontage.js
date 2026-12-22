import {roadReach} from '../roads.js';
// Which street a lot belongs to, and which wall of its outline looks at it.
export const STREETS=['street','main_street','country_road'];
export function closest(p,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l)):0;
 return [a[0]+dx*t,a[1]+dz*t];
}
export const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Nearest car road to a point: its name, the point on its centre line and the
// distance to its paved edge.
export function nearestStreet(model,p){
 let best=null;
 for(const r of model.roads){
  if(!STREETS.includes(r.type))continue;
  for(let i=1;i<r.path.length;i++){
   const at=closest(p,r.path[i-1],r.path[i]),d=gap(p,at);
   if(!best||d<best.centre)best={road:r,at,centre:d};
  }
 }
 return best&&{name:best.road.name||null,type:best.road.type,at:best.at,distance:Math.max(0,best.centre-roadReach(best.road.type,best.road.sides))};
}
const signed=p=>p.reduce((s,q,i)=>{const r=p[(i+1)%p.length];return s+q[0]*r[1]-r[0]*q[1]},0);
// Outline edges from most to least street-facing. `facing` is 1 when an edge
// looks straight at the nearest street and -1 when it looks away.
export function frontages(model,house){
 const o=house.outline,turn=signed(o)>0?1:-1;
 return o.map((a,edge)=>{
  const b=o[(edge+1)%o.length],l=gap(a,b),mid=[(a[0]+b[0])/2+house.c[0],(a[1]+b[1])/2+house.c[1]];
  const out=[(b[1]-a[1])/l*turn,-(b[0]-a[0])/l*turn],street=nearestStreet(model,mid);
  if(!street)return {edge,length:l,facing:0,street};
  const v=[street.at[0]-mid[0],street.at[1]-mid[1]],d=Math.hypot(...v)||1;
  return {edge,length:l,facing:(v[0]*out[0]+v[1]*out[1])/d,street};
 }).sort((p,q)=>q.facing*Math.min(1,q.length/4)-p.facing*Math.min(1,p.length/4)||p.edge-q.edge);
}
