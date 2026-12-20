// Universal activation smoke test: fall from 3 samples of every shipped clip.
// Does not claim continuous visual/cloth quality or validate private VRM library.
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadCreature,disposeObject} from '../../src/creatures/three/asset.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {HUMANOID} from '../../src/creatures/ragdoll/rig-spec.js';
import {RagdollSolver} from '../../src/creatures/ragdoll/solver.js';
import {arena} from '../../src/creatures/world.js';
const assets=resolve(process.argv[2]??'proxy-creatures'),rows=[];
async function gltf(path){const b=await readFile(path);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')}
function check(root,clipRoot,clips,binding,label){
 const mixer=new T.AnimationMixer(clipRoot),solver=new RagdollSolver({iterations:6}),world=arena();
 let samples=0,maxJoint=0,maxVisual=0,strictFailures=[];
 for(const clip of clips){
  for(const phase of [.15,.5,.85]){
   root.position.set(0,3,0);const action=mixer.clipAction(clip);action.reset().play();action.paused=true;action.time=clip.duration*phase;mixer.update(0);root.updateMatrixWorld(true);
   const bones=binding.entries.map(e=>[e.node,e.node.position.clone(),e.node.scale.clone()]),pose=binding.poseSnapshot();
   binding.observe(0);assert.ok(binding.activate({velocity:[.5,-1,.2]}),label+':'+clip.name);
   solver.step(1/60,world,[binding]);binding.apply(world);
   for(const [b,p,s] of bones){assert.ok(b.position.distanceTo(p)<1e-7,clip.name+':'+b.name+' translation');assert.ok(b.scale.distanceTo(s)<1e-7);assert.ok(b.quaternion.toArray().every(Number.isFinite));}
   const metric=binding.metrics();maxJoint=Math.max(maxJoint,metric.maxJoint);maxVisual=Math.max(maxVisual,metric.maxVisual);assert.ok(metric.maxJoint<.4&&metric.maxVisual<.65,clip.name+' severe separation');if(metric.maxJoint>.08||metric.maxVisual>.12)strictFailures.push({clip:clip.name,phase,maxJoint:metric.maxJoint,maxVisual:metric.maxVisual});
   binding.setPose(pose);binding.deactivate();action.stop();samples++;
  }
 }
 mixer.uncacheRoot(clipRoot);rows.push({label,clips:clips.length,samples,maxJoint,maxVisual,strictFailures});
}
for(const id of ['horse','dragon','griffin','riverdrake','wolf']){
 const dir=resolve(assets,id),asset=await loadCreature(await readFile(resolve(dir,id+'.glb')),JSON.parse(await readFile(resolve(dir,id+'.creature.json'))));
 try{check(asset.root,asset.gltf.scene,asset.gltf.animations,RigBinding.creature(asset,{fitSkin:false}),id)}finally{asset.dispose()}
}
for(const path of ['rider-assets/rider-reference.glb','ragdoll-assets/rider-recovery/rider-reference.glb']){
 const g=await gltf(resolve(path)),bones={};g.scene.traverse(o=>{if(o.isBone)bones[o.name]=o});
 try{check(g.scene,g.scene,g.animations,new RigBinding({actor:'rider',kind:'rider',root:g.scene,bones,specs:HUMANOID,mass:75,size:1.7}),path)}finally{disposeObject(g.scene)}
}
console.log(JSON.stringify(rows,null,2));
if(process.argv.includes("--strict")&&rows.some(r=>r.strictFailures.length))process.exitCode=1;
