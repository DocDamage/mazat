import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as T from 'three';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {PhysicsDirector} from '../../src/creatures/ragdoll/director.js';
import {ThreadedRagdollSolver} from '../../src/creatures/physics-workers/threaded-solver.js';
import {StrainDispatcher} from '../../src/creatures/physics-workers/strain-dispatcher.js';
import {BackendPolicy} from '../../src/creatures/physics-workers/backend-policy.js';
import {createNodePhysicsPool} from './node-worker-pool.mjs';
import {arena} from '../../src/creatures/world.js';
const root=resolve(process.argv[2]??'proxy-creatures'),frames=Number(process.argv[3]??90),sizes=(process.argv[4]??'1,2,4,8').split(',').map(Number);
const onlyOne=process.argv.includes('--one-active');
const species=['horse','dragon','griffin','riverdrake','wolf'],dt=1/60;
const pct=(a,q)=>[...a].sort((a,b)=>a-b)[Math.min(a.length-1,Math.ceil(a.length*q)-1)];
const mode=process.argv.find(x=>x.startsWith('--backend='))?.slice(10)??'auto';
const rows=[],size=Number(process.argv.find(x=>x.startsWith('--workers='))?.slice(10)??6),pool=createNodePhysicsPool({size});
try{await Promise.all(Array.from({length:size},(_,affinity)=>pool.run('ping',{}, {affinity})));
for(const count of sizes){
 const stage=new T.Scene(),solver=new ThreadedRagdollSolver({maxBodies:512,pool}),director=new PhysicsDirector({solver}),dispatcher=new StrainDispatcher(pool),policy=new BackendPolicy({mode}),chosen={local:0,workers:0},assets=[];
 try{
  let vertices=0,bodies=0;
  for(let i=0;i<count;i++){
   const id=species[i%species.length],path=resolve(root,id);
   const a=await loadCreature(await readFile(resolve(path,id+'.glb')),JSON.parse(await readFile(resolve(path,id+'.creature.json'))));assets.push(a);stage.add(a.root);
   a.root.position.set((i%4)*10,2,Math.floor(i/4)*10);a.root.updateMatrixWorld(true);
   const key='creature-'+i,b=RigBinding.creature(a,{actor:key});director.bind(key,b);if(!onlyOne||i===0)director.impact(key,{force:true,velocity:[1.5,-.5,0]});
   vertices+=b.strain.report.vertices??0;bodies+=b.bodies.length;
  }
  const world=arena(),times=[],solverTimes=[],original=director.solver.stepAsync.bind(director.solver);
  director.solver.stepAsync=async(...args)=>{const t=performance.now();const value=await original(...args);solverTimes.push(performance.now()-t);return value};
  let maxJoint=0,maxVisual=0,maxStretch=1,minFloor=Infinity;
  for(let i=0;i<frames+15;i++){
   const t=performance.now();if(onlyOne)for(const [id,a] of director.actors)if(!a.binding.active)director.observe(id,dt,world);const key=String([...director.actors.values()].filter(a=>a.binding.active).length);const backend=policy.choose(key,{eligible:mode==='workers'||Number(key)>1});chosen[backend]++;const solverStart=performance.now();if(backend==='workers')await director.stepAsync(dt,world,dispatcher);else director.step(dt,world);const ms=performance.now()-t;policy.observe(key,backend,performance.now()-solverStart);if(i>=15)times.push(ms);
   if(i===14)solverTimes.length=0;
   const report=director.report();if(Object.keys(report.issues).length)throw Error(JSON.stringify(report.issues));
   for(const a of Object.values(report.actors)){maxJoint=Math.max(maxJoint,a.maxJoint);maxVisual=Math.max(maxVisual,a.maxVisual);maxStretch=Math.max(maxStretch,a.strain.after??1);minFloor=Math.min(minFloor,a.skinClearance.minClearance+(a.skinClearance.lift??0));}
  }
  rows.push({count,backend:mode,chosen,policy:policy.status(),workers:size,workerFault:solver.fault,workerStats:solver.stats,strainStats:dispatcher.stats,mode:onlyOne?'one-active':'all-active',vertices,bodies,frames,p50Ms:pct(times,.5),p95Ms:pct(times,.95),meanMs:times.reduce((s,x)=>s+x,0)/times.length,workerSolverP95Ms:solverTimes.length?pct(solverTimes,.95):null,maxJoint,maxVisual,maxStretch,minFloor,states:Object.values(director.report().actors).map(x=>x.state)});
 }finally{director.clearAll();for(const a of assets)a.dispose()}
 console.log(JSON.stringify(rows.at(-1)));
}
}finally{pool.close()}
