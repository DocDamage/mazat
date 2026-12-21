// Fictional radial game ability. No pressure, explosive mass, physical blast
// models, real materials data, or engineering predictions.
export const WAVE_LIMITS=[
 {targets:48,dispatch:6,bodies:32,visuals:8}, {targets:32,dispatch:4,bodies:24,visuals:6},
 {targets:20,dispatch:2,bodies:12,visuals:4}, {targets:12,dispatch:1,bodies:6,visuals:2}
];
export const finite3=x=>Array.isArray(x)&&x.length===3&&x.every(v=>Number.isFinite(v)&&Math.abs(v)<=100000);
export function validWave(e){return e&&typeof e.id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(e.id)&&finite3(e.origin)&&Number.isFinite(e.radius)&&e.radius>=.25&&e.radius<=16&&Number.isFinite(e.strength)&&e.strength>0&&e.strength<=1&&Number.isFinite(e.heat)&&e.heat>=0&&e.heat<=1}
export function waveSample(origin,point,radius,strength){
 const v=point.map((x,i)=>x-origin[i]),d=Math.hypot(...v);
 if(d>=radius)return null;
 const w=Math.max(0,1-d/radius),amount=strength*w*w;
 return {distance:d,amount,arrival:.35*d/radius,normal:d>.0001?v.map(x=>x/d):[0,1,0]};
}
const cell=p=>p.map(x=>Math.floor(x/4));
const key=p=>p.join(',');
export class ShockIndex{
 constructor(){this.cells=new Map();this.worlds=new Map();this.size=0}
 register(world,records){
  this.remove(world);const own=[];
  for(const [id,point] of records){
   if(this.size>=8192||!finite3(point))continue;
   const k=key(cell(point)),bucket=this.cells.get(k)??[];
   if(bucket.length>=64)continue;
   const r={world,id,point:[...point],k};bucket.push(r);this.cells.set(k,bucket);own.push(r);this.size++;
  }
  this.worlds.set(world,own);return own.length;
 }
 update(world,id,point){
  if(!finite3(point))return false;const own=this.worlds.get(world);if(!own)return false;
  const r=own.find(x=>x.id===id),k=key(cell(point));
  if(r?.k===k){r.point=[...point];return true}
  const b=this.cells.get(k)??[];if(b.length>=64||!r&&this.size>=8192)return false;
  if(r){const old=this.cells.get(r.k);old.splice(old.indexOf(r),1);if(!old.length)this.cells.delete(r.k);r.k=k;r.point=[...point];b.push(r)}
  else{const row={world,id,point:[...point],k};own.push(row);b.push(row);this.size++}
  this.cells.set(k,b);return true
 }
 remove(world){for(const r of this.worlds.get(world)??[]){const b=this.cells.get(r.k);const i=b.indexOf(r);if(i>=0){b.splice(i,1);this.size--}if(!b.length)this.cells.delete(r.k)}this.worlds.delete(world)}
 query(e,limit,eligible=()=>true){
  const low=cell(e.origin.map(v=>v-e.radius)),high=cell(e.origin.map(v=>v+e.radius)),rows=[];let examined=0;
  outer:for(let x=low[0];x<=high[0];x++)for(let y=low[1];y<=high[1];y++)for(let z=low[2];z<=high[2];z++)for(const r of this.cells.get(key([x,y,z]))??[]){
   if(examined++>=512)break outer;
   if(!eligible(r.world,r.id))continue;
   const s=waveSample(e.origin,r.point,e.radius,e.strength);if(s&&s.amount>.01)rows.push({...r,...s});
  }
  rows.sort((a,b)=>a.distance-b.distance||a.world.localeCompare(b.world)||a.id.localeCompare(b.id));return rows.slice(0,limit);
 }
}
