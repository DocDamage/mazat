// Run ONLY inside the installed, complete MAZAT checkout with npm ci.
// Real composed Mika/Elio × three build styles; no canonical fixture substitution.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as T from 'three';
import {openLibrary,loadAvatar} from './actual-avatars.mjs';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {CrowdPhysics} from '../../src/creatures/ragdoll/crowd.js';
import {ThreadedCrowdPhysics} from '../../src/creatures/ragdoll/threaded-crowd.js';
import {createNodePhysicsPool} from './node-worker-pool.mjs';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {arena} from '../../src/creatures/world.js';
import {withStructures} from '../../src/kinds/structure/physics-world.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
import {role} from '../../src/creatures/collision/roles.js';
const args=process.argv.slice(2),root=resolve(args[0]??'public/library'),creatures=resolve(root,'creatures');
const lib=await openLibrary(root),frames=Number(args.find(x=>x.startsWith('--frames='))?.slice(9)??120),dt=1/60;
if(!Number.isInteger(frames)||frames<60||frames>3600)throw Error('Use --frames=60..3600');
const catalog=JSON.parse(await readFile(resolve(creatures,'index.json'),'utf8')).creatures;
const matrix=['Sculpt','PS2','Chibi'].flatMap(build=>['mika','elio'].map(id=>({build,id})));
const selected=args.find(x=>x.startsWith('--style='))?.slice(8);
if(selected&&!['Sculpt','PS2','Chibi'].includes(selected))throw Error('Unknown MAZAT build style');
const mode=args.includes('--all-active')?'all-active':'mixed-active';
const specs=selected?matrix.filter(x=>x.build===selected):matrix;
const structureArg=args.find(x=>x.startsWith('--structure='));
const world=structureArg?withStructures(arena({water:args.includes('--water')?1:null}),JSON.parse(await readFile(structureArg.slice(12),'utf8'))):arena({water:args.includes('--water')?1:null});
const workerArg=args.find(x=>x.startsWith('--workers=')),backend=args.find(x=>x.startsWith('--backend='))?.slice(10)??'auto';
const pool=workerArg?createNodePhysicsPool({size:Number(workerArg.slice(10))}):null;
const stage=new T.Scene(),crowd=pool?new ThreadedCrowdPhysics({world,pool,backend}):new CrowdPhysics({world}),avatars=[],assets=[],rows=[],time=[],failures=[];
const pct=(a,q)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*q)-1];
try{
 for(const [i,spec] of specs.entries()){
  const vrm=await loadAvatar(spec,lib),id=spec.build+'-'+spec.id;stage.add(vrm.scene);
  vrm.scene.position.set((i%3)*6,1.25,Math.floor(i/3)*8);vrm.scene.updateMatrixWorld(true);
  const rig=new VrmRiderPose(vrm),binding=RigBinding.rider(rig,{actor:id});
  assert.ok(binding?.coverage.length,id+' missing real skin fit');
  const meshes=[];vrm.scene.traverse(o=>{if(o.isSkinnedMesh){meshes.push({mesh:o,geometry:o.geometry,weights:o.geometry.attributes.skinWeight.array.slice(),positions:o.geometry.attributes.position.array.slice()})}});
  assert.ok(meshes.some(x=>role(x.mesh)==='body'),id+' no classified skin meshes');
  const rec=catalog[i%catalog.length],asset=await loadCreature(await readFile(resolve(creatures,rec.glb)),JSON.parse(await readFile(resolve(creatures,rec.manifest),'utf8')));
  stage.add(asset.root);asset.root.position.set(vrm.scene.position.x+1.5,1.4,vrm.scene.position.z);asset.root.updateMatrixWorld(true);
  const creatureId='creature-'+i,creatureBinding=RigBinding.creature(asset,{actor:creatureId});
  crowd.add(creatureBinding,{asset});crowd.add(binding,{model:vrm,mountRoot:asset.root});assets.push(asset);
  avatars.push({id,spec,vrm,binding,meshes,asset,creatureId});
  if(mode==='all-active'||i%2===0){crowd.impact(id,{force:true,velocity:[1,-1.2,0]});crowd.impact(creatureId,{force:true,velocity:[.8,-.5,0]})}
 }
 const metrics=new Map(avatars.map(a=>[a.id,{id:a.id,style:a.spec.build,base:a.spec.id,maxStretch:1,maxJoint:0,maxVisual:0,minFloor:Infinity,maxDepth:0,issues:new Set(),samples:0}]));
 for(let frame=0;frame<frames+20;frame++){
  const start=performance.now(),physics=pool?await crowd.advanceAsync(dt):crowd.advance(dt);
  for(const a of avatars){a.vrm.update(dt);a.vrm.scene.updateMatrixWorld(true)}
  const deformation=pool?await crowd.deformAllAsync(dt,Object.fromEntries(avatars.map(a=>[a.id,{water:args.includes('--water')}]))):null;
  for(const a of avatars){
   const result=deformation?.[a.id]??crowd.deform(a.id,dt,{water:args.includes('--water')});const row=metrics.get(a.id);
   row.maxDepth=Math.max(row.maxDepth,result.maxDepth??0);for(const issue of result.issues??[])if(issue!=='frame collision CPU target exceeded')row.issues.add(issue);
  }
  if(frame>=20)time.push({totalMs:performance.now()-start,physicsMs:physics.physicsMs});
  assert.equal(physics.droppedSeconds,0,'fixed ticks dropped');assert.ok(!physics.behind,'fixed tick backlog');
  const report=crowd.director.report();assert.deepEqual(report.issues,{});
  for(const a of avatars){const row=metrics.get(a.id),m=report.actors[a.id];
   row.maxJoint=Math.max(row.maxJoint,m.maxJoint);row.maxVisual=Math.max(row.maxVisual,m.maxVisual);row.maxStretch=Math.max(row.maxStretch,m.strain.after??1);
   if(m.strain.issue)row.issues.add(m.strain.issue);
   if(frame%15===0||frame===frames+19)for(const src of a.meshes){
    assert.deepEqual(src.geometry.attributes.skinWeight.array,src.weights,a.id+' source skin weights mutated');
    assert.deepEqual(src.geometry.attributes.position.array,src.positions,a.id+' source rest vertices mutated');
    if(role(src.mesh)!=='body')continue;for(const p of worldVertices(src.mesh)){assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z),a.id+' nonfinite skin');row.minFloor=Math.min(row.minFloor,p.y);row.samples++}
   }
  }
 }
 for(const row of metrics.values()){
  row.issues=[...row.issues];rows.push(row);
  if(!row.samples||row.minFloor<-.035||row.maxJoint>.08||row.maxVisual>.12||row.maxStretch>1.25||row.maxDepth>.006||row.issues.length)failures.push(row.id);
 }
 const performanceReport={mode,backend:pool?backend:'local',workers:pool?.size??0,threadedStatus:pool?crowd.status():null,actorCount:crowd.actors.size,frames,physicsP95Ms:pct(time.map(x=>x.physicsMs),.95),totalP95Ms:pct(time.map(x=>x.totalMs),.95),totalP50Ms:pct(time.map(x=>x.totalMs),.5)};
 performanceReport.meetsCpu8ms=performanceReport.totalP95Ms<=8;
 console.log(JSON.stringify({performance:performanceReport,rows,failures},null,2));
 if(failures.length||args.includes('--strict-performance')&&!performanceReport.meetsCpu8ms)process.exitCode=1;
}finally{if(pool)crowd.dispose();else crowd.clear();for(const a of assets)a.dispose();for(const {vrm} of avatars){vrm.scene.removeFromParent();vrm.scene.traverse(o=>{o.geometry?.dispose();o.skeleton?.dispose()})}}
