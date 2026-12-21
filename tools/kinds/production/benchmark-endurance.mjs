import * as T from 'three';
import {RigidPhysics} from '../../../src/kinds/structure/production/rigid-physics.js';
import {performanceProfile} from '../../../src/kinds/structure/production/performance-profile.js';
const profile=performanceProfile(process.argv[2]??'desktop'),ticks=Number(process.argv[3]??3600);
if(!Number.isInteger(ticks)||ticks<240||ticks>36000)throw Error('Ticks must be 240..36000');
const p=new RigidPhysics({cap:profile.physics});await p.ready;
const mat=new T.MeshBasicMaterial(),box=new T.BoxGeometry(.45,.45,.45),floor=new T.BoxGeometry(40,.25,40),mesh=new T.Mesh(box,mat);
const times=new Float64Array(ticks),heaps=[];let recycled=0;
try{
 const ground=new T.Mesh(floor,mat);ground.position.y=-.125;p.setCollider('level','floor',ground);
 for(let i=0;i<104;i++){const m=new T.Mesh(box,mat);m.position.set((i%13)*2-12,.25,Math.floor(i/13)*2-7);p.setCollider('level','p'+i,m)}
 for(let i=0;i<ticks;i++){
  if(i%120===0){
   for(const r of [...p.active.values()]){p.release(r);recycled++}
   for(let j=0;j<profile.physics;j++){
    const pos=new T.Vector3((j%12)*2-11,2+Math.floor(j/12)*.5,Math.floor(j/12)*2-4);
    if(!p.acquire({mesh,volume:.091,position:pos,quaternion:new T.Quaternion(),velocity:new T.Vector3(.4,0,.2),fragment:{piece:'fragment',material:'stone'}},'fragment'))throw Error('Admission failed')
   }
   heaps.push(process.memoryUsage().heapUsed)
  }
  const start=performance.now();p.tick(1/60,profile.minQuality);times[i]=performance.now()-start;
  if(p.active.size>profile.physics||p.active.size+p.free.length!==profile.physics||p.colliders.size!==105)throw Error('Resource cap invariant failed');
 }
 for(const r of [...p.active.values()])p.release(r);
 if(p.active.size||p.free.length!==profile.physics||p.handles.size!==105)throw Error('Pool not released');
 times.sort();console.log(JSON.stringify({profile:profile.id,ticks,simulatedSeconds:ticks/60,median:times[Math.floor(ticks*.5)],p95:times[Math.ceil(ticks*.95)-1],p99:times[Math.ceil(ticks*.99)-1],max:times[ticks-1],recycled,heapSamplesBytes:heaps,metrics:p.metrics,scope:'Headless CPU physics only; heap samples include GC variance, not a leak certification'},null,2))
}finally{p.dispose();mat.dispose();box.dispose();floor.dispose()}
