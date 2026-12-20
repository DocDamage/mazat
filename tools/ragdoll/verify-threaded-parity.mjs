import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Scene} from 'three';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {PhysicsDirector} from '../../src/creatures/ragdoll/director.js';
import {ThreadedRagdollSolver} from '../../src/creatures/physics-workers/threaded-solver.js';
import {StrainDispatcher} from '../../src/creatures/physics-workers/strain-dispatcher.js';
import {createNodePhysicsPool} from './node-worker-pool.mjs';
import {arena} from '../../src/creatures/world.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
const root=resolve(process.argv[2]??'proxy-creatures'),frames=Number(process.argv[3]??60),ids=['horse','dragon','griffin','riverdrake','wolf'],pool=createNodePhysicsPool({size:6});
const threaded=new PhysicsDirector({solver:new ThreadedRagdollSolver({pool})}),local=new PhysicsDirector(),dispatcher=new StrainDispatcher(pool),assets=[],world=arena({water:.3});
const metrics=[];
try{
 for(const [i,id] of ids.entries()){
  const bytes=await readFile(resolve(root,id,id+'.glb')),manifest=JSON.parse(await readFile(resolve(root,id,id+'.creature.json'),'utf8')),sceneA=new Scene(),sceneB=new Scene();
  const x=await loadCreature(bytes,manifest),y=await loadCreature(bytes,manifest);assets.push(x,y);sceneA.add(x.root);sceneB.add(y.root);
  for(const a of [x,y]){a.root.position.set(i*10,2,0);a.root.updateMatrixWorld(true)}
  const a=RigBinding.creature(x,{actor:id}),b=RigBinding.creature(y,{actor:id});
  const meshes=[];x.root.traverse(m=>{if(m.isSkinnedMesh)meshes.push({mesh:m,geometry:m.geometry,position:m.geometry.attributes.position.array.slice(),weights:m.geometry.attributes.skinWeight.array.slice()})});
  threaded.bind(id,a);local.bind(id,b);for(const d of [threaded,local])assert.ok(d.impact(id,{force:true,velocity:[1.5,-2,0]}));
  const other=[];y.root.traverse(m=>{if(m.isSkinnedMesh)other.push(m)});
  metrics.push({id,a,b,meshes,other,maxBodyDelta:0,maxVertexDelta:0,maxStretch:1,minSkin:Infinity,samples:0});
 }
 for(let i=0;i<frames;i++){
  await threaded.stepAsync(1/60,world,dispatcher);local.step(1/60,world);
  assert.deepEqual(threaded.issues,{});assert.deepEqual(local.issues,{});
  for(const m of metrics){
   for(let j=0;j<m.a.bodies.length;j++){const a=m.a.bodies[j],b=m.b.bodies[j];m.maxBodyDelta=Math.max(m.maxBodyDelta,a.p.distanceTo(b.p),a.v.distanceTo(b.v),a.w.distanceTo(b.w));assert.ok(1-Math.abs(a.q.dot(b.q))<1e-9)}
   m.maxStretch=Math.max(m.maxStretch,m.a.strain.report.after??1);m.minSkin=Math.min(m.minSkin,m.a.skinClearance.last.minClearance+m.a.skinClearance.last.lift);
   if(i%10===0||i===frames-1)for(let j=0;j<m.meshes.length;j++){
    const src=m.meshes[j],aa=worldVertices(src.mesh),bb=worldVertices(m.other[j]);
    assert.deepEqual(src.geometry.attributes.position.array,src.position);assert.deepEqual(src.geometry.attributes.skinWeight.array,src.weights);
    assert.equal(aa.length,bb.length);for(let k=0;k<aa.length;k++){m.maxVertexDelta=Math.max(m.maxVertexDelta,aa[k].distanceTo(bb[k]));m.samples++}
   }
  }
 }
 for(const m of metrics){assert.ok(m.maxBodyDelta<1e-7,m.id+' body parity '+m.maxBodyDelta);assert.ok(m.maxVertexDelta<1e-7,m.id+' mesh parity '+m.maxVertexDelta);assert.ok(m.minSkin>=-.035,m.id+' floor')}
 assert.equal(threaded.solver.fault,null);assert.equal(dispatcher.stats.fullFailures,0);assert.ok(dispatcher.stats.fullJobs>0);
 console.log(JSON.stringify({frames,solver:threaded.solver.stats,strain:dispatcher.stats,actors:metrics.map(({id,maxBodyDelta,maxVertexDelta,maxStretch,minSkin,samples})=>({id,maxBodyDelta,maxVertexDelta,maxStretch,minSkin,samples}))},null,2));
}finally{threaded.clearAll();local.clearAll();pool.close();for(const a of assets)a.dispose()}
