import * as T from 'three';
import {buildWallKit} from '../../../src/kinds/structure/production/wall-kit.js';
import {loadWallPreview} from '../../../src/kinds/structure/production/wall-preview.js';
import {wallSelections} from '../../../src/kinds/structure/production/wall-catalog.js';
import {fractureGeometry} from '../../../src/kinds/structure/advanced/live-fracture.js';
import {RigidPhysics} from '../../../src/kinds/structure/production/rigid-physics.js';
import {performanceProfile} from '../../../src/kinds/structure/production/performance-profile.js';
const profile=performanceProfile(process.argv[2]??'desktop'),ticks=Number(process.argv[3]??3600);
if(!Number.isInteger(ticks)||ticks<240||ticks>36000)throw Error('Ticks must be 240..36000');
const physics=new RigidPhysics({cap:profile.physics}),rooms=[],fragments=[],root=new T.Group(),mat=new T.MeshBasicMaterial(),floor=new T.Mesh(new T.BoxGeometry(36,.25,36),mat);
await physics.ready;let recycled=0,sourceTriangles=0,colliderCount=0;
const times=new Float64Array(ticks),admission=[];
try{
 floor.position.y=-.125;physics.setCollider('floor','floor',floor);
 for(const [i,family] of ['brick','concrete','steel','glass'].entries()){
  const s=[...wallSelections()].find(x=>x.family===family&&x.size==='wide'&&x.form==='solid'),kit=await buildWallKit(s,{legacy:false}),{room}=await loadWallPreview(kit);
  rooms.push(room);room.group.position.set((i%2)*8-4,0,Math.floor(i/2)*6-3);root.add(room.group);root.updateMatrixWorld(true);sourceTriangles+=room.triangleCount;
  for(const mesh of room.group.children){
   physics.setCollider('wall'+i,mesh.name,mesh);colliderCount++;
   const kind=kit.profile.nodes.find(x=>x.id===mesh.name).material,b=mesh.geometry.boundingBox,hit=b.getCenter(new T.Vector3());hit.x+=.07;hit.z=b.max.z;
   const result=fractureGeometry(mesh.geometry,{hit,normal:new T.Vector3(0,0,1),kind,count:kind==='steel'?2:5,budget:1500,seed:42});
   if(!result)throw Error('Wall benchmark fracture refused');
   for(const f of result.fragments)fragments.push({mesh:new T.Mesh(f.geometry,mat),volume:f.volume,kind});
  }
 }
 for(let i=0;i<ticks;i++){
  if(i%120===0){
   const start=performance.now();
   for(const r of [...physics.active.values()]){physics.release(r);recycled++}
   for(let j=0;j<profile.physics;j++){
    const f=fragments[j%fragments.length],pos=new T.Vector3(j%12*1.4-7.7,4+Math.floor(j/12)*.7,i%2?2:0);
    if(!physics.acquire({mesh:f.mesh,volume:f.volume,position:pos,quaternion:new T.Quaternion(),velocity:new T.Vector3(.1,0,.5),fragment:{piece:'wall_fragment',material:f.kind}},'debris'))throw Error('Wall benchmark admission failed');
   }
   admission.push(performance.now()-start);
  }
  const start=performance.now();physics.tick(1/60,profile.minQuality);times[i]=performance.now()-start;
  if(physics.active.size>profile.physics||physics.active.size+physics.free.length!==profile.physics||physics.colliders.size!==colliderCount+1)throw Error('Resource cap failed');
 }
 times.sort();const pct=q=>times[Math.ceil(ticks*q)-1];
 console.log(JSON.stringify({scope:'CPU Rapier physics; real wall-derived convex fragments and box-collision wall modules, not rendered FPS',profile:profile.id,ticks,simulatedSeconds:ticks/60,wallModules:colliderCount,sourceTriangles,fragmentTemplates:fragments.length,recycled,median:pct(.5),p95:pct(.95),p99:pct(.99),max:times[ticks-1],admissionMaxMs:Math.max(...admission),metrics:physics.metrics},null,2));
}finally{physics.dispose();for(const f of fragments)f.mesh.geometry.dispose();for(const r of rooms)r.dispose();floor.geometry.dispose();mat.dispose()}
