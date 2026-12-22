import {Box3,Vector3,Triangle} from 'three';
import {readScene} from './scene.js';
import {footprint} from '../outline-building.js';
import {inferOpenings,draftOpenings} from './openings.js';

const round=n=>Math.round(n*10000)/10000;
const key=p=>p.toArray().map(round).join(',');
const edge=(a,b)=>a<b?a+'|'+b:b+'|'+a;
function outlineOf(base){
 const edges=new Map(),verts=new Map();
 for(const face of base)for(let i=0;i<3;i++){
  const a=face[i],b=face[(i+1)%3],ka=key(a),kb=key(b),k=edge(ka,kb);
  if(edges.has(k))edges.delete(k);else edges.set(k,[ka,kb]);
  verts.set(ka,[round(a.x),round(a.z)]);
 }
 const next=new Map();
 for(const [a,b] of edges.values())for(const [i,j] of [[a,b],[b,a]]){
  if(!next.has(i))next.set(i,[]);
  next.get(i).push(j);
 }
 if(!next.size||next.size>4096||[...next.values()].some(x=>x.length!==2))return null;
 const start=next.keys().next().value,points=[];
 let k=start,last=null;
 do{
  if(points.length>=next.size)return null;
  points.push(verts.get(k));
  [last,k]=[k,next.get(k).find(x=>x!==last)];
 }while(k!==start);
 if(points.length!==next.size)return null; // courtyard or multiple islands
 const ring=points.filter(([x,z],i)=>{
  const [a,b]=points[(i+points.length-1)%points.length],[c,d]=points[(i+1)%points.length];
  return Math.abs((x-a)*(d-z)-(z-b)*(c-x))>1e-6;
 });
 if(ring.length<3||ring.length>32)return null;
 const area=ring.reduce((v,[x,z],i)=>v+x*ring[(i+1)%ring.length][1]-z*ring[(i+1)%ring.length][0],0);
 if(area<0)ring.reverse();
 const first=ring.reduce((j,[x,z],i)=>x<ring[j][0]||x===ring[j][0]&&z<ring[j][1]?i:j,0);
 return ring.slice(first).concat(ring.slice(0,first));
}
// Quantify the half-metre rasterizer's area loss and vertex offsets.
export function fit(ring){
 const f=footprint(ring),c=Math.cos(f.angle),s=Math.sin(f.angle);
 const net=Math.abs(ring.reduce((sum,[x,z],i)=>sum+x*ring[(i+1)%ring.length][1]-z*ring[(i+1)%ring.length][0],0))/2;
 const area=f.rects.reduce((sum,r)=>sum+(r.u[1]-r.u[0])*(r.v[1]-r.v[0]),0);
 const dist=([x,z],r)=>Math.hypot(Math.max(r.u[0]-x,0,x-r.u[1]),Math.max(r.v[0]-z,0,z-r.v[1]));
 return {areaError:round(Math.abs(net-area)/net),outside:round(Math.max(...f.local.map(p=>Math.min(...f.rects.map(r=>dist(p,r)))))),
  shift:[round(f.shift[0]*c-f.shift[1]*s),round(f.shift[0]*s+f.shift[1]*c)],wings:f.rects.length};
}
// Separate standing buildings, from a coarse map of everything taller than a kerb.
// Low paving is ignored so that a shared path does not join two houses.
function standing(triangles,bounds,floor){
 const span=Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z),c=Math.max(.25,span/512),w=Math.ceil((bounds.max.x-bounds.min.x)/c)+3,h=Math.ceil((bounds.max.z-bounds.min.z)/c)+3;
 const sum=new Int32Array(w*h),at=(v,o)=>Math.floor((v-o)/c)+1,kept=[];
 for(const f of triangles){
  if(Math.max(f[0].y,f[1].y,f[2].y)<floor+.5)continue;
  const xs=f.map(p=>at(p.x,bounds.min.x)),zs=f.map(p=>at(p.z,bounds.min.z)),x0=Math.min(...xs),x1=Math.max(...xs)+1,z0=Math.min(...zs),z1=Math.max(...zs)+1;
  sum[z0*w+x0]++;sum[z0*w+x1]--;sum[z1*w+x0]--;sum[z1*w+x1]++;kept.push([z0*w+x0,f]);
 }
 for(let z=0;z<h;z++)for(let x=1;x<w;x++)sum[z*w+x]+=sum[z*w+x-1];
 for(let z=1;z<h;z++)for(let x=0;x<w;x++)sum[z*w+x]+=sum[(z-1)*w+x];
 const id=new Int32Array(w*h).fill(-1),groups=[];
 for(let s=0;s<sum.length;s++){
  if(sum[s]<=0||id[s]>=0)continue;
  const stack=[s],g={cells:0,low:Infinity,high:-Infinity,x:[Infinity,-Infinity],z:[Infinity,-Infinity]};id[s]=groups.length;
  while(stack.length){
   const p=stack.pop(),x=p%w,z=(p-x)/w;g.cells++;
   for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const n=(z+j)*w+x+i;if(x+i>=0&&x+i<w&&z+j>=0&&z+j<h&&sum[n]>0&&id[n]<0){id[n]=groups.length;stack.push(n)}}
  }
  groups.push(g);
 }
 for(const [k,f] of kept){const g=groups[id[k]];for(const p of f){g.low=Math.min(g.low,p.y);g.high=Math.max(g.high,p.y);g.x=[Math.min(g.x[0],p.x),Math.max(g.x[1],p.x)];g.z=[Math.min(g.z[0],p.z),Math.max(g.z[1],p.z)]}}
 return groups.filter(g=>g.cells*c*c>=9&&g.high-g.low>=1.8).map(g=>({x:g.x.map(round),z:g.z.map(round),height:round(g.high-g.low)}));
}
export async function analyze(bytes){
 const {triangles,source}=await readScene(bytes),bounds=new Box3();
 for(const f of triangles)for(const p of f)bounds.expandByPoint(p);
 const floor=bounds.min.y,h=bounds.max.y-floor,base=[],edges=new Map(),walls=new Map(),parts=[];
 let degenerate=0,sloped=0,flat=0;
 for(const p of source.primitives){
  const counts={foundation:0,floor:0,wall:0,roof:0,other:0};
  for(let i=p.start;i<p.start+p.count;i++){
   const f=triangles[i],t=new Triangle(...f),n=t.getNormal(new Vector3()),y=t.getMidpoint(new Vector3()).y;
   if(t.getArea()<1e-9){degenerate++;continue}
   for(let j=0;j<3;j++){
    const a=key(f[j]),b=key(f[(j+1)%3]),k=edge(a,b);
    const r=edges.get(k)??[0,0];r[0]++;r[1]+=a<b?1:-1;edges.set(k,r);
   }
   if(f.every(v=>v.y<floor+.002)){base.push(f);counts.foundation++}
   else if(Math.abs(n.y)<.04){
    counts.wall++;
    const group=[n.x,n.z,n.dot(f[0])].map(x=>Math.round(x*100)).join('/');
    if(!walls.has(group))walls.set(group,{normal:[round(n.x),round(n.z)],area:0,runs:[]});
    const w=walls.get(group);w.area+=t.getArea();
    const u=f.map(v=>-n.z*v.x+n.x*v.z);
    const ys=f.map(v=>v.y-floor);
    w.runs.push([Math.min(...u),Math.max(...u),Math.min(...ys),Math.max(...ys)]);
   }else if(y>floor+h*.62&&n.y>.15){counts.roof++;if(n.y<.985)sloped++;else flat++}
   else if(Math.abs(n.y)>.99)counts.floor++;
   else counts.other++;
  }
  parts.push(counts);
 }
 const planes=[...walls.values()].sort((a,b)=>b.area-a.area).slice(0,24).map(w=>{
  const gaps=[];
  for(const level of [.65,1.5,2.35]){
   const lines=w.runs.filter(r=>r[2]<=level&&r[3]>=level).sort((a,b)=>a[0]-b[0]);
   let end=-Infinity;
   for(const [a,b] of lines){
    if(Number.isFinite(end)&&a-end>.4&&a-end<4&&gaps.length<48)gaps.push({level,from:round(end),to:round(a)});
    end=Math.max(end,b);
   }
  }
  return {normal:w.normal,area:round(w.area),gaps};
 });
 const bad=[...edges.values()].filter(([a,b])=>a!==2||b!==0).length;
 const notes=[];
 let ring=outlineOf(base),landing=null;
 if(!ring&&base.length){
  const surfaces=new Set(base),groups=[];
  for(const pr of source.primitives){
   const faces=triangles.slice(pr.start,pr.start+pr.count).filter(f=>surfaces.has(f));
   if(faces.length)groups.push({faces,area:faces.reduce((a,f)=>a+new Triangle(...f).getArea(),0)});
  }
  groups.sort((a,b)=>b.area-a.area);
  if(groups.length>1&&groups[0].area>=.9*groups.reduce((a,g)=>a+g.area,0)){
   ring=outlineOf(groups[0].faces);
   if(ring){
    notes.push('Dominant base only. Check excluded steps or outbuildings.');
    landing=new Box3().setFromPoints(groups[1].faces.flat()).getCenter(new Vector3());
   }
  }
 }
 const offset=ring?[0,1].map(j=>round((Math.min(...ring.map(p=>p[j]))+Math.max(...ring.map(p=>p[j])))/2)):null;
 const outline=ring?.map(p=>p.map((x,j)=>round(x-offset[j])))??null;
 if(!ring)notes.push('Trace one exterior. Missing, disconnected, curved or holed base.');
 if(bad||degenerate)notes.push('Nonmanifold, open, overlapping, degenerate or inconsistent triangles. Review source.');
 if(planes.some(p=>p.gaps.length))notes.push('Check candidate facade gaps. Reconstruction replans openings.');
 if(planes.length<4)notes.push('Insufficient facade evidence.');
 let measured=null;
 if(outline)try{measured=fit(outline)}catch(e){notes.push(e.message)}
 const buildings=standing(triangles,bounds,floor);
 if(buildings.length>1)notes.push(buildings.length+' separate buildings. Export one per source.');
 const traced=ring?inferOpenings(triangles,ring,floor):{openings:[],notes:[]};
 notes.push(...traced.notes);
 const floors=Math.max(1,Math.min(4,Math.round((h-(sloped?1.65:.3))/2.8)));
 // One wall with every ground-floor door is better evidence than wall length.
 const origin=offset?[offset[0],round(floor),offset[1]]:null;
 const entries=outline?new Set(draftOpenings({openings:traced.openings,bounds:[bounds.min.toArray()]},{outline,origin,floors}).openings.filter(o=>o.kind==='door').map(o=>o.edge)):new Set();
 if(entries.size>1&&!landing)notes.push('Several walls have entrances. Choose the front.');
 return {version:1,source,parts,triangles:triangles.length,badEdges:bad,degenerate,
  bounds:[bounds.min.toArray(),bounds.max.toArray()],planes,openings:traced.openings,buildings,notes,measured,
  suggestion:{outline,origin,floors,
   front:outline?outline.reduce((best,a,i)=>{
    const len=j=>Math.hypot(...outline[j].map((x,k)=>x-outline[(j+1)%outline.length][k]));
    if(!landing&&entries.size===1)return [...entries][0];
    if(!landing)return len(i)>len(best)?i:best;
    const dist=j=>Math.hypot(...ring[j].map((v,k)=>(v+ring[(j+1)%ring.length][k])/2-[landing.x,landing.z][k]));
    return dist(i)<dist(best)?i:best;
   },0):null,roof:sloped?'pitched':flat?'flat':'unknown'},
  confidence:{outline:measured&&!landing&&!bad&&!degenerate&&measured.areaError<.01?'high':'review',floors:'review',openings:'review'}};
}
