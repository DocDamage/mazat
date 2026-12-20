// Exact visible skin floor guard. Never writes weights, bone translations or
// per-vertex positions. Translate a whole actor and its capsules together.
import {worldVertices,visible} from '../collision/surface.js';
import {role} from '../collision/roles.js';
import {V,setWorldPosition} from './math.js';
export class SkinClearance{
 constructor(binding){
  this.binding=binding;this.buffers=new Map();this.previous=new Map();this.last={lift:0,minClearance:0,samples:0};
 }
 measure(world,poseVertices=null){
  const b=this.binding;let lift=0,min=Infinity,samples=0;
  // VRM normalized pose must be transferred before auditing raw skinned meshes.
  if(!poseVertices){b.humanoid?.update?.();b.root.updateWorldMatrix(true,true);}
  const live=new Set(),floor=world.floorHeight??world.groundHeight;
  b.root.traverse(m=>{
   if(!m.isSkinnedMesh||!m.geometry?.attributes.skinWeight||!visible(m))return;
   const tag=m.userData?.mazatCollision??m.parent?.userData?.mazatCollision;
   if(tag?.colliderOnly||b.kind==='rider'&&role(m)!=='body')return;
   live.add(m);
   const prior=this.buffers.get(m),out=poseVertices?.get(m)??worldVertices(m,prior?.length===m.geometry.attributes.position.count?prior:null);this.buffers.set(m,out);
   const old=this.previous.get(m);
   for(const [i,p] of out.entries()){
    // floorHeight explicitly excludes overhead structure surfaces. Structure
    // contact and CCD are handled by the physical collision world.
    let y=Number.isFinite(world.flatFloor)?world.flatFloor:floor(p.toArray());if(!Number.isFinite(y))continue;
    // Detect a platform crossed from above using the preceding rendered skin
    // sample. Never push a body upward through an overhead slab or side wall.
    if(old?.length===out.length*3&&world.supportSweep&&old[i*3+1]>p.y){
     const support=world.supportSweep([old[i*3],old[i*3+1],old[i*3+2]],p.toArray());
     if(support)y=Math.max(y,support.height);
    }
    const separation=p.y-y;min=Math.min(min,separation);lift=Math.max(lift,-separation);samples++;
   }
  });
  for(const m of this.buffers.keys())if(!live.has(m)){this.buffers.delete(m);this.previous.delete(m)}
  return {lift,minClearance:samples?min:0,samples};
 }
 apply(world,{physical=false,margin=.003,poseVertices=null}={}){
  if(!world)return 0;
  const report=this.measure(world,poseVertices),lift=report.samples?Math.max(0,report.lift+(report.minClearance<0?margin:0)):0;
  this.last={...report,lift};
  // Store transformed sample positions, including the correction, for next
  // step CCD. Reset history on a refit/teleport or a newly bound mesh.
  if(world.supportSweep)for(const [m,points] of this.buffers){let old=this.previous.get(m);if(old?.length!==points.length*3)old=new Float32Array(points.length*3);
   for(let i=0;i<points.length;i++){old[i*3]=points[i].x;old[i*3+1]=points[i].y+lift;old[i*3+2]=points[i].z}this.previous.set(m,old)
  }else this.previous.clear();
  if(lift<=0)return 0;
  const b=this.binding,delta=V(0,lift,0);
  setWorldPosition(b.root,b.root.getWorldPosition(V()).add(delta));
  b.root.updateWorldMatrix(true,true);
  if(physical){
   // Keep physical anchors and old positions consistent; this is a positional
   // constraint, not a velocity injection. Do not add artificial impact energy.
   const mass=b.bodies.reduce((n,x)=>n+x.mass,0),down=Math.min(0,b.bodies.reduce((n,x)=>n+x.v.y*x.mass,0)/mass);
   for(const body of b.bodies){
    body.p.add(delta);body.oldP.add(delta);body.v.y-=down;
    // Coulomb-like damping for the additional skin contact constraint.
    // Use mild damping at impact; stronger when the body is already slow.
    const factor=body.v.length()<2?.86:.96;
    body.v.x*=factor;body.v.z*=factor;body.w.multiplyScalar(body.w.length()<3?.86:.96);
   }
   // The sampled surface itself is a ground constraint. Report it as support
   // even when approximate capsules are a few centimeters above the surface.
   b.bodies[0].support=true;
  }
  return lift;
 }
}
