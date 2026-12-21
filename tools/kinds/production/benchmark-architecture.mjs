import * as T from 'three';
import {buildArchitectureKit} from '../../../src/kinds/structure/production/architecture/kit.js';
import {selection} from '../../../src/kinds/structure/production/architecture/catalog.js';
import {loadWallPreview} from '../../../src/kinds/structure/production/wall-preview.js';
import {fractureGeometry} from '../../../src/kinds/structure/advanced/live-fracture.js';
import {RigidPhysics} from '../../../src/kinds/structure/production/rigid-physics.js';
import {FrameGovernor} from '../../../src/kinds/structure/production/render-budget.js';
import {performanceProfile} from '../../../src/kinds/structure/production/performance-profile.js';
const profile=performanceProfile(process.argv[2]??'desktop'),ticks=Number(process.argv[3]??3600),batch=Number(process.argv[4]??profile.stages);
const adaptive=process.argv[5]==='adaptive',governor=new FrameGovernor({minQuality:profile.minQuality});
if(!Number.isInteger(ticks)||ticks<240||ticks>36000||!Number.isInteger(batch)||batch<1||batch>profile.physics)throw Error('Invalid benchmark settings');
const physics=new RigidPhysics({cap:profile.physics}),rooms=[],fragments=[],root=new T.Group(),mat=new T.MeshBasicMaterial(),floor=new T.Mesh(new T.BoxGeometry(60,.25,60),mat);
await physics.ready;let recycled=0,sourceTriangles=0,colliderCount=0,admitted=0,pending=0,lastMs=16,qualityCounts=[0,0,0,0];const times=new Float64Array(ticks),physicsTimes=new Float64Array(ticks),admissionTimes=[];
try{
 floor.position.y=-.125;physics.setCollider('floor','floor',floor);
 for(const [i,type] of ['house','factory','bridge','scaffold'].entries()){
  const k=await buildArchitectureKit(selection(type,'modern'),{legacy:false}),{room}=await loadWallPreview(k);rooms.push(room);room.group.position.set((i%2)*20-10,0,Math.floor(i/2)*18-9);root.add(room.group);root.updateMatrixWorld(true);sourceTriangles+=room.triangleCount;
  for(const mesh of room.group.children.filter(m=>!m.userData.renderOnly)){
   physics.setCollider('arch'+i,mesh.name,mesh);colliderCount++;
   const kind=k.profile.nodes.find(n=>n.id===mesh.name).material,b=mesh.geometry.boundingBox,size=b.getSize(new T.Vector3()),axis=size.toArray().indexOf(Math.min(...size.toArray())),hit=b.getCenter(new T.Vector3()),normal=new T.Vector3().setComponent(axis,1);hit.setComponent(axis,b.max.getComponent(axis));
   const result=fractureGeometry(mesh.geometry,{hit,normal,kind,count:3,budget:1500,seed:42});if(!result)throw Error('Benchmark fracture refused '+mesh.name);
   for(const f of result.fragments)fragments.push({mesh:new T.Mesh(f.geometry,mat),volume:f.volume,kind});
  }
 }
 for(let i=0;i<ticks;i++){
  const start=performance.now(),q=adaptive?governor.sample(Math.max(1,lastMs+7)):profile.minQuality,cap=adaptive?Math.max(1,Math.floor(profile.physics*[1,.75,.5,.25][q])):profile.physics;qualityCounts[q]++;physics.activeLimit=cap;if(i%120===0)pending=cap;while(physics.active.size>cap){physics.release(physics.active.values().next().value);recycled++}
  if(pending){const a=performance.now();for(let j=0;j<Math.min(batch,pending);j++){
    if(physics.active.size>=cap){physics.release(physics.active.values().next().value);recycled++}
    const f=fragments[admitted%fragments.length],idx=admitted%profile.physics,pos=new T.Vector3(idx%12*1.2-6.5,6+Math.floor(idx/12)*.6,(i%240<120?2:-2));
    if(!physics.acquire({mesh:f.mesh,volume:f.volume,position:pos,quaternion:new T.Quaternion(),velocity:new T.Vector3(.1,0,.5),fragment:{piece:'fragment',material:f.kind}},'debris'))throw Error('Admission failure');admitted++;
   }pending=Math.max(0,pending-batch);admissionTimes.push(performance.now()-a)}
  const step=performance.now();physics.tick(1/60,q);physicsTimes[i]=performance.now()-step;times[i]=lastMs=performance.now()-start;
  if(physics.active.size+physics.free.length!==profile.physics||physics.colliders.size!==colliderCount+1)throw Error('Physics budget violation');
 }
 times.sort();physicsTimes.sort();const stats=a=>({p50:a[Math.ceil(ticks*.5)-1],p95:a[Math.ceil(ticks*.95)-1],p99:a[Math.ceil(ticks*.99)-1],max:a[ticks-1]});
 console.log(JSON.stringify({scope:'CPU Rapier only, includes amortized admissions; geometry fragments prepared outside timed loop; no rendered FPS claim',profile:profile.id,adaptive,qualityCounts,batch,ticks,colliderCount,sourceTriangles,fragmentTemplates:fragments.length,admitted,recycled,combinedMs:stats(times),physicsMs:stats(physicsTimes),admissionMax:Math.max(...admissionTimes),metrics:physics.metrics},null,2));
}finally{physics.dispose();for(const f of fragments)f.mesh.geometry.dispose();for(const r of rooms)r.dispose();floor.geometry.dispose();mat.dispose()}
