import * as T from 'three';
import {GpuSkinCorrector} from '../../src/creatures/gpu/skin-corrector.js';
import {gpuPairs,cpuPairs} from '../../src/creatures/gpu/broadphase.js';
import {SkinCorrection} from '../../src/creatures/collision/skin.js';
import {worldVertices,SurfaceField} from '../../src/creatures/collision/surface.js';
import {CapsuleField} from '../../src/creatures/collision/runtime.js';
import {armorCandidates} from '../../src/creatures/gpu/armor-broadphase.js';
import {solveRigid} from '../../src/creatures/collision/solver.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function requireThat(value,message){if(!value)throw Error(message)}
export function skinFixture(scale=1,{detached=false,absolute=false}={}){
 const g=new T.PlaneGeometry(.8,.9,4,4);
 const n=g.attributes.position.count,j=new Uint16Array(n*4),w=new Float32Array(n*4);
 for(let i=0;i<n;i++){j[i*4+1]=1;w[i*4]=.35;w[i*4+1]=.65}
 g.setAttribute('skinIndex',new T.BufferAttribute(j,4));g.setAttribute('skinWeight',new T.BufferAttribute(w,4));
 g.morphTargetsRelative=!absolute;
 const morph=g.attributes.position.clone();
 for(let i=0;i<n;i++)morph.setXYZ(i,absolute?g.attributes.position.getX(i)+.005:.005,absolute?g.attributes.position.getY(i):0,absolute?g.attributes.position.getZ(i):0);
 g.morphAttributes.position=[morph];
 const mesh=new T.SkinnedMesh(g,new T.MeshBasicMaterial()),root=new T.Group(),a=new T.Bone(),b=new T.Bone();
 a.add(b);b.position.y=.3;mesh.add(a);root.add(mesh);root.scale.setScalar(scale);root.position.set(.3,1.2,-.4);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton([a,b]));
 if(detached)mesh.bindMode='detached';
 a.rotation.set(.2,.1,-.13);b.rotation.set(-.1,.3,.2);b.scale.set(1.04,.93,1.02);mesh.rotation.z=.08;mesh.morphTargetInfluences[0]=.6;
 root.updateMatrixWorld(true);
 return {root,mesh,g,correction:new SkinCorrection(mesh),dispose(){this.correction.dispose();g.dispose();mesh.material.dispose()}};
}
export function boxesFixture(count=96){
 const list=[];for(let i=0;i<count;i++){
  const x=(i%12)*.615-3,y=Math.floor(i/12)*.73-2,z=(i%7)*.024;
  list.push([x,y,z,x+.625,y+.76,z+.35]);
 }
 // exact boundary touching, negative coordinates, and subquantum gaps.
 list.push([-3,-3,-3,-2,-2,-2],[-2,-2,-2,-1,-1,-1],[-2+1e-8,-2,-2,-1,-1,-1]);return list;
}
export async function runComputeChecks(compute){
 const boxes=boxesFixture(),pairs=await gpuPairs(compute,boxes,{verify:true});
 requireThat(JSON.stringify(pairs)===JSON.stringify(cpuPairs(boxes)),'GPU pair parity');
 const dense=Array.from({length:100},()=>[0,0,0,1,1,1]);
 requireThat((await gpuPairs(compute,dense)).length===4950,'Dense pair overflow');
 const gpu=new GpuSkinCorrector(compute,{minVertices:1}),scales=[.55,.8,1],records=[];
 await Promise.all(scales.map(async(scale,i)=>{
  const a=skinFixture(scale,{detached:i===1}),b=skinFixture(scale,{detached:i===1});
  try{
   const base=a.correction.read(),reference=b.correction.read(),target=base.map((p,k)=>p.clone().add(V(.003*Math.sin(k),.002,.004))),other=reference.map((p,k)=>p.clone().add(V(.003*Math.sin(k),.002,.004)));
   const source=a.g.attributes.position.array.slice(),info=await gpu.write(a.correction,base,target);b.correction.write(reference,other);
   requireThat(!info.singular,'Unexpected singular result');
   const x=worldVertices(a.mesh),y=worldVertices(b.mesh);let max=0;
   x.forEach((p,k)=>{max=Math.max(max,p.distanceTo(y[k]));requireThat(p.distanceTo(target[k])<.0000051,'GPU target error')});
   requireThat(max<=.000006,'CPU/GPU skin parity tolerance');
   requireThat(source.every((v,k)=>v===a.g.attributes.position.array[k]),'Authored geometry mutated');
   records.push({scale,vertices:x.length,max});
  }finally{a.dispose();b.dispose()}
 }));
 requireThat(gpu.stats.accepted===3,'No GPU skin commits: test cannot pass on CPU fallback alone');
 const body=new T.Mesh(new T.PlaneGeometry(1,1,5,5),new T.MeshBasicMaterial());body.updateMatrixWorld(true);
 const surface=SurfaceField.fromMeshes([body],{outward:true}),shape=new CapsuleField({a:[10,0,0],b:[10,1,0],r:.1});
 const unknown={contact(){return null}},fields=[surface,unknown,shape],base=[V(0,0,.002),V(.1,0,.002),V(10,0,.02)],profile={margin:.005,limit:.08,iterations:5};
 try{
  const candidates=await armorCandidates(compute,base,fields,profile);
  requireThat(candidates&&candidates[0].length<fields.length&&candidates.every(c=>c.includes(unknown)),'Armor candidates missing or unsupported field removed');
  const ref=solveRigid(base,fields,profile),out=solveRigid(base,fields,profile,candidates);
  requireThat(ref.points.every((p,k)=>p.equals(out.points[k]))&&out.residual===ref.residual&&out.maxDepth===ref.maxDepth,'Armor parity');
 }finally{body.geometry.dispose();body.material.dispose()}
 return {pairs:pairs.length,densePairs:4950,skin:records.sort((a,b)=>a.scale-b.scale),skinStats:gpu.stats,armor:'exact'};
}
