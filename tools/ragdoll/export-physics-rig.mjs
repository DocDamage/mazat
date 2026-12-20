import * as T from 'three';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
const root=resolve(process.argv[2]??'creature-assets'),out=resolve(process.argv[3]??'ragdoll-assets/rig-profiles');
await mkdir(out,{recursive:true});
async function save(id,b,rigName){
 b.activate({velocity:[0,0,0]});
 const data={version:1,id,rigName,coordinates:{up:'+Y',forward:'+Z',quaternion:'xyzw'},bodies:b.bodies.map((x,i)=>({
  id:x.id,name:b.entries[i]?.spec.name??x.id,region:x.region,center:x.p.toArray(),rotation:x.q.toArray(),axis:x.axis.toArray(),half:x.half,radius:x.radius,mass:x.mass,supportPoints:x.supportPoints.map(p=>p.toArray())
 })),joints:b.joints.map(j=>({parent:j.a.id,child:j.b.id,anchor:j.a.point(j.localA).toArray(),swing:j.spec.swing,twist:j.spec.twist,hinge:j.spec.hinge,hingeMin:j.spec.hingeMin,hingeMax:j.spec.hingeMax})),coverage:b.coverage};
 await writeFile(resolve(out,id+'.json'),JSON.stringify(data,null,2));console.log(id,data.bodies.length,data.joints.length);
}
for(const id of ['horse','dragon','griffin','riverdrake','wolf']){
 const p=resolve(root,id),manifest=JSON.parse(await readFile(resolve(p,id+'.creature.json'))),a=await loadCreature(await readFile(resolve(p,id+'.glb')),manifest);
 try{await save(id,RigBinding.creature(a),manifest.authoring.rig)}finally{a.dispose()}
}
const scene=new T.Group(),bones={};for(const [n,p,d] of RIG_DATA){const b=new T.Bone();b.name=n;b.position.fromArray(d);(p?bones[p]:scene).add(b);bones[n]=b}
scene.updateMatrixWorld(true);await save('rider',RigBinding.rider(new VrmRiderPose({scene,humanoid:{getNormalizedBoneNode:n=>bones[n]},update(){}})),'RiderMotionRig');
