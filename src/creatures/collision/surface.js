import * as T from 'three';
const v=()=>new T.Vector3(),box=()=>new T.Box3(),EPS=1e-8;
export function worldVertices(mesh,out=null){
 mesh.updateWorldMatrix(true,false);
 const g=mesh.geometry,position=g.attributes.position;
 if(!mesh.isSkinnedMesh){if(out?.length!==position.count)out=Array.from({length:position.count},v);for(let i=0;i<position.count;i++)mesh.getVertexPosition(i,out[i]).applyMatrix4(mesh.matrixWorld);return out}
 // The same linear blend as Three's SkinnedMesh.applyBoneTransform but
 // precompute each bone's world-space affine matrix once per pose.
 // updateWorldMatrix() does not invoke SkinnedMesh.updateMatrixWorld's
 // attached-bind inverse refresh. Use the current inverse explicitly so
 // moving ragdoll roots do not apply root translation/rotation twice.
 const inverse=mesh.bindMode==='attached'?mesh.matrixWorld.clone().invert():mesh.bindMatrixInverse;
 const prefix=mesh.matrixWorld.clone().multiply(inverse);
 const matrices=mesh.skeleton.bones.map((b,i)=>prefix.clone().multiply(b.matrixWorld).multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix).elements);
 const indices=g.attributes.skinIndex,weights=g.attributes.skinWeight,morphs=g.morphAttributes.position??[],influences=mesh.morphTargetInfluences??[];
 if(out?.length!==position.count)out=Array.from({length:position.count},v);
 const active=morphs.map((a,k)=>[a,influences[k]??0]).filter(([,w])=>w!==0);
 const direct=a=>!a.isInterleavedBufferAttribute&&!a.isFloat16BufferAttribute&&!a.normalized;
 const pa=direct(position)&&position.itemSize===3?position.array:null,ia=direct(indices)&&indices.itemSize===4?indices.array:null,wa=direct(weights)&&weights.itemSize===4?weights.array:null;
 for(let i=0;i<position.count;i++){
  const bx=pa?pa[i*3]:position.getX(i),by=pa?pa[i*3+1]:position.getY(i),bz=pa?pa[i*3+2]:position.getZ(i);
  let x=bx,y=by,z=bz,px=0,py=0,pz=0;
  for(const [a,w] of active){const rel=g.morphTargetsRelative;
   x+=w*(a.getX(i)-(rel?0:bx));y+=w*(a.getY(i)-(rel?0:by));z+=w*(a.getZ(i)-(rel?0:bz));}
  for(let k=0;k<4;k++){const w=wa?wa[i*4+k]:weights.getComponent(i,k),a=matrices[ia?ia[i*4+k]:indices.getComponent(i,k)];if(!w||!a)continue;
   px+=w*(a[0]*x+a[4]*y+a[8]*z+a[12]);py+=w*(a[1]*x+a[5]*y+a[9]*z+a[13]);pz+=w*(a[2]*x+a[6]*y+a[10]*z+a[14]);}
  out[i].set(px,py,pz);
 }return out;
}
export function triangles(mesh,vertices=worldVertices(mesh)){
 const ix=mesh.geometry.index,n=ix?.count??vertices.length,arr=[];
 for(let i=0;i+2<n;i+=3){
  const a=vertices[ix?ix.getX(i):i],b=vertices[ix?ix.getX(i+1):i+1],c=vertices[ix?ix.getX(i+2):i+2];
  if(!a||!b||!c||![a,b,c].every(p=>p.toArray().every(Number.isFinite)))continue;
  const tri=new T.Triangle(a,b,c);if(tri.getArea()<EPS)continue;
  arr.push({mesh,indices:[ix?ix.getX(i):i,ix?ix.getX(i+1):i+1,ix?ix.getX(i+2):i+2],tri,bounds:box().setFromPoints([a,b,c]),center:tri.getMidpoint(v()),normal:tri.getNormal(v())});
 }return arr;
}
function build(items){
 const bounds=box();for(const item of items)bounds.union(item.bounds);
 if(items.length<=8)return {bounds,items};
 const size=bounds.getSize(v()),axis=size.x>=size.y&&size.x>=size.z?'x':size.y>=size.z?'y':'z';
 items.sort((a,b)=>a.center[axis]-b.center[axis]);const half=items.length>>1;
 return {bounds,left:build(items.slice(0,half)),right:build(items.slice(half))};
}
function markOpenEdges(items){
 const vertices=new Map(),ids=new WeakMap(),edges=new Map();
 const id=p=>{
  let i=ids.get(p);
  if(i!==undefined)return i;
  const key=p.x+':'+p.y+':'+p.z;
  i=vertices.get(key);
  if(i===undefined){i=vertices.size;vertices.set(key,i)}
  ids.set(p,i);return i;
 };
 for(const t of items){
  t.open=0;
  const a=id(t.tri.a),b=id(t.tri.b),c=id(t.tri.c);
  for(const [x,y,bit] of [[a,b,1],[b,c,2],[c,a,4]]){
   const key=x<y?x+':'+y:y+':'+x;
   if(edges.has(key))edges.set(key,null);
   else edges.set(key,{t,bit});
  }
 }
 for(const edge of edges.values())if(edge)edge.t.open|=edge.bit;
}
function pastOpenEdge(p,near){
 const {tri,open}=near.triangle;
 if(!open)return false;
 const weights=tri.getBarycoord(near.point,v());
 if(!weights)return false;
 const inside=1e-7;
 let bit=0;
 if(weights.x>inside&&weights.y>inside&&weights.z<=inside)bit=1;
 if(weights.y>inside&&weights.z>inside&&weights.x<=inside)bit=2;
 if(weights.z>inside&&weights.x>inside&&weights.y<=inside)bit=4;
 if(!(open&bit))return false;
 tri.getBarycoord(p,weights);
 return (bit===1?weights.z:bit===2?weights.x:weights.y)<-inside;
}
// Exact nearest triangles; thin surfaces use previous side, known exterior
// skin uses oriented normals within a bounded shell (not global inside tests).
function boxDistanceSq(p,b){const dx=Math.max(b.min.x-p.x,0,p.x-b.max.x),dy=Math.max(b.min.y-p.y,0,p.y-b.max.y),dz=Math.max(b.min.z-p.z,0,p.z-b.max.z);return dx*dx+dy*dy+dz*dz}
export class SurfaceField{
 constructor(items,{outward=false,name='surface'}={}){
  this.name=name;this.outward=outward;this.count=items.length;this.root=items.length?build(items.slice()):null;this.items=items;
  if(outward)markOpenEdges(items);
  this.meshItems=new Map();
  for(const item of items){
   let group=this.meshItems.get(item.mesh);
   if(!group){group={vertices:null,items:[]};this.meshItems.set(item.mesh,group)}
   group.items.push(item);
  }
 }
 static fromMeshes(meshes,options){return new SurfaceField(meshes.flatMap(m=>triangles(m)),options)}
 refresh(){
  for(const [mesh,group] of this.meshItems){
   const p=group.vertices=worldVertices(mesh,group.vertices);
   for(const t of group.items){
    const a=p[t.indices[0]],b=p[t.indices[1]],c=p[t.indices[2]];
    t.tri.a=a;t.tri.b=b;t.tri.c=c;
    t.bounds.min.copy(a).min(b).min(c);t.bounds.max.copy(a).max(b).max(c);t.tri.getNormal(t.normal);
   }
  }
  const refit=n=>{if(!n)return;n.bounds.makeEmpty();if(n.items){for(const t of n.items)n.bounds.union(t.bounds)}else{refit(n.left);refit(n.right);n.bounds.union(n.left.bounds).union(n.right.bounds)}};
  refit(this.root);return this;
 }
 nearest(p,max=Infinity){
  if(!this.root)return null;
  let bestSq=max*max,triangle=null,point=null;const closest=v();
  const visit=(n,distanceSq)=>{
   if(distanceSq>bestSq)return;
   if(n.items){for(const t of n.items){
    if(boxDistanceSq(p,t.bounds)>bestSq)continue;
    t.tri.closestPointToPoint(p,closest);const sq=p.distanceToSquared(closest);
    if(sq<bestSq){bestSq=sq;(point??=v()).copy(closest);triangle=t}
   }}else{
    const a=boxDistanceSq(p,n.left.bounds),b=boxDistanceSq(p,n.right.bounds);
    if(a<b){visit(n.left,a);visit(n.right,b)}else{visit(n.right,b);visit(n.left,a)}
   }
  };visit(this.root,boxDistanceSq(p,this.root.bounds));return triangle?{point,normal:triangle.normal,triangle,distance:Math.sqrt(bestSq),name:this.name}:null;
 }
 crossing(a,b){
  if(!this.root)return null;
  const minX=Math.min(a.x,b.x)-EPS,maxX=Math.max(a.x,b.x)+EPS,minY=Math.min(a.y,b.y)-EPS,maxY=Math.max(a.y,b.y)+EPS,minZ=Math.min(a.z,b.z)-EPS,maxZ=Math.max(a.z,b.z)+EPS;
  const outside=box=>box.max.x<minX||box.min.x>maxX||box.max.y<minY||box.min.y>maxY||box.max.z<minZ||box.min.z>maxZ;
  if(outside(this.root.bounds))return null;
  const direction=b.clone().sub(a),length=direction.length();if(length<EPS)return null;
  direction.divideScalar(length);const ray=new T.Ray(a,direction),point=v();let best=null,bestT=length+EPS;
  const visit=n=>{
   if(!n||outside(n.bounds)||(!n.bounds.containsPoint(a)&&!ray.intersectBox(n.bounds,point)))return;
   if(n.items){for(const t of n.items){
    if(outside(t.bounds))continue;const hit=ray.intersectTriangle(t.tri.a,t.tri.b,t.tri.c,false,point);if(!hit)continue;
    const d=hit.distanceTo(a);if(d>EPS&&d<bestT){bestT=d;best={point:hit.clone(),normal:t.normal.clone(),distance:d,name:this.name}}
   }}else{visit(n.left);visit(n.right)}
  };visit(this.root);return best;
 }
 contact(p,previous,margin,depthLimit=.06){
  const cross=previous&&this.crossing(previous,p);
  if(cross&&(!this.outward||cross.normal.dot(p.clone().sub(previous))<0)){if(!this.outward&&cross.normal.dot(previous.clone().sub(cross.point))<0)cross.normal.negate();
   const depth=margin-cross.normal.dot(p.clone().sub(cross.point));
   if(depth>0)return {target:p.clone().addScaledVector(cross.normal,depth),name:this.name};
  }
  const near=this.nearest(p,this.outward?depthLimit:margin);if(!near)return null;
  const normal=near.normal.clone(),delta=p.clone().sub(near.point);
  if(this.outward){
   const side=normal.dot(delta);
   // At an exterior edge the Euclidean separation includes the distance
   // past the end of the face. A face-plane test alone extends trimmed skin
   // and armor indefinitely in their tangential directions.
   if((side>=0||pastOpenEdge(p,near))&&near.distance>EPS){
    if(near.distance>=margin)return null;
    return {target:p.clone().addScaledVector(delta,margin/near.distance-1),name:this.name};
   }
   const depth=margin-side;
   if(depth<=0)return null;
   // A contact constrains motion across the surface. Snapping to the closest
   // triangle also pulls along trimmed edges and tears short garment seams.
   return {target:p.clone().addScaledVector(normal,depth),name:this.name};
  }
  const previousSide=normal.dot((previous??p).clone().sub(near.point));
  if(previousSide<0)normal.negate();
  if(near.distance>EPS&&normal.dot(delta)>0){
   return {target:p.clone().addScaledVector(delta,margin/near.distance-1),name:this.name};
  }
  return {target:p.clone().addScaledVector(normal,margin-normal.dot(delta)),name:this.name};
 }
 sweepDepth(old,shape){
  if(!old)return 0;
  const a=new T.Vector3(...old.a),b=new T.Vector3(...old.b),c=new T.Vector3(...shape.a),d=new T.Vector3(...shape.b);
  const n=Math.max(1,Math.min(64,Math.ceil(Math.max(a.distanceTo(b),c.distanceTo(d))/Math.max(.01,shape.r*.5))));
  for(let i=0;i<=n;i++){const p=a.clone().lerp(b,i/n),q=c.clone().lerp(d,i/n);if(this.crossing(p,q))return Math.max(.009,shape.r)}
  return 0;
 }
 capsuleDepth(shape){
  const a=new T.Vector3(...shape.a),b=new T.Vector3(...shape.b);
  if(this.crossing(a,b))return Math.max(.009,shape.r);
  let depth=0;const count=Math.max(1,Math.min(128,Math.ceil(a.distanceTo(b)/Math.max(.005,shape.r*.4))));
  for(let i=0;i<=count;i++){
   const p=a.clone().lerp(b,i/count),near=this.nearest(p,this.outward?Math.max(.07,shape.r+.002):shape.r+.002);
   if(near){const inside=this.outward&&near.normal.dot(p.clone().sub(near.point))<0;depth=Math.max(depth,inside?shape.r+near.distance:shape.r-near.distance)}
  }return depth;
 }
}
export function visible(mesh){for(let x=mesh;x;x=x.parent)if(!x.visible)return false;return true}
