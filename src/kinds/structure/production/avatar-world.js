import {Box3,Vector3,Quaternion} from 'three';
const cell=n=>Math.floor(n/4),key=(x,z)=>x+','+z;
// Conservative XZ broad phase over actual enabled Rapier static colliders.
// The narrow phase is a sphere contact/cast against each real triangle mesh.
export class AvatarWorld {
 constructor(physics,groundHeight){this.physics=physics;this.groundHeight=groundHeight;this.floorHeight=groundHeight;this.revision=-1;this.cells=new Map();this.large=[];this.box=new Box3();this.p=new Vector3();this.d=new Vector3();this.zero=new Vector3();this.identity=new Quaternion();this.metrics={rebuilds:0,contacts:0,casts:0}}
 rebuild(){
  if(this.revision===this.physics.staticRevision)return;
  this.cells.clear();this.large=[];this.revision=this.physics.staticRevision;this.metrics.rebuilds++;
  for(const row of this.physics.colliders.values()){
   if(!row.enabled||row.actor)continue;const b=row.box,x0=cell(b.min.x),x1=cell(b.max.x),z0=cell(b.min.z),z1=cell(b.max.z);
   if((x1-x0+1)*(z1-z0+1)>64){this.large.push(row);continue}
   for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const k=key(x,z);let bin=this.cells.get(k);if(!bin)this.cells.set(k,bin=[]);bin.push(row)}
  }
 }
 candidates(a,b,r){
  this.rebuild();const box=this.box;
  box.min.set(Math.min(a[0],b[0])-r,Math.min(a[1],b[1])-r,Math.min(a[2],b[2])-r);box.max.set(Math.max(a[0],b[0])+r,Math.max(a[1],b[1])+r,Math.max(a[2],b[2])+r);
  const rows=new Set(this.large),x0=cell(box.min.x),x1=cell(box.max.x),z0=cell(box.min.z),z1=cell(box.max.z);
  if((x1-x0+1)*(z1-z0+1)>64){for(const row of this.physics.colliders.values())rows.add(row)}
  else for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const row of this.cells.get(key(x,z))??[])rows.add(row);
  return [...rows].filter(row=>row.enabled&&!row.actor&&box.intersectsBox(row.box))
 }
 ragdollContacts(p,r){
  const out=[],h=this.groundHeight(p);if(p[1]-r<h)out.push({normal:[0,1,0],depth:h+r-p[1],material:'ground'});
  const rows=this.candidates(p,p,r);if(!rows.length)return out;
  const ball=new this.physics.R.Ball(r),position=this.p.fromArray(p);
  for(const row of rows){this.metrics.contacts++;const c=row.collider.contactShape(ball,position,this.identity,0);if(c&&c.distance<0)out.push({normal:[c.normal1.x,c.normal1.y,c.normal1.z],depth:-c.distance,material:'structure'})}
  return out
 }
 ragdollSweep(a,b,r){
  const rows=this.candidates(a,b,r),start=this.p.fromArray(a),delta=this.d.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);let best=null;
  // Ground is a sampled heightfield; the actual structure narrow phase is CCD.
  const ha=this.groundHeight(a)+r,hb=this.groundHeight(b)+r;
  if(a[1]>=ha&&b[1]<hb){const t=(a[1]-ha)/((a[1]-ha)-(b[1]-hb));best={t,normal:[0,1,0],material:'ground',center:a.map((v,i)=>v+(b[i]-v)*t)}}
  if(!rows.length||delta.lengthSq()<1e-12)return best;
  const ball=new this.physics.R.Ball(r);
  for(const row of rows){this.metrics.casts++;const c=row.collider.castShape(this.zero,ball,start,this.identity,delta,0,best?.t??1,false);if(!c||c.time_of_impact<0||c.time_of_impact>1)continue;
   const t=c.time_of_impact,normal=new Vector3(c.normal1.x,c.normal1.y,c.normal1.z).applyQuaternion(row.rotation);if(normal.dot(delta)>0)normal.negate();
   if(!best||t<best.t)best={t,normal:normal.toArray(),material:'structure',center:a.map((v,i)=>v+(b[i]-v)*t)}
  }return best
 }
}
