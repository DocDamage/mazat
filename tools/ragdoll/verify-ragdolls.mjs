import assert from 'node:assert/strict';
import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {PairedRider} from '../../src/creatures/paired.js';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
const root=resolve(process.argv[2]??'proxy-creatures'),dt=1/60,report=[];
function rider(){
 const scene=new T.Group(),bones={};for(const [name,parent,offset] of RIG_DATA){const b=new T.Bone();b.name=name;b.position.fromArray(offset);(parent?bones[parent]:scene).add(b);bones[name]=b}
 scene.updateMatrixWorld(true);return {scene,bones,humanoid:{getNormalizedBoneNode:n=>bones[n]??null},update(){}};
}
async function make(id,withRider=false){
 const r=new CreaturePreview(new T.Scene());if(withRider){const a=rider();r.scene.add(a.scene);r.setModel(a)}
 const p=resolve(root,id),m=JSON.parse(await readFile(resolve(p,id+'.creature.json')));await r.load(await readFile(resolve(p,id+'.glb')),m);return r;
}
function meshAudit(root,binding){
 const bones=[],meshes=[];root.traverse(o=>{
  if(o.isBone)bones.push({o,p:o.position.clone(),s:o.scale.clone()});
  if(!o.isSkinnedMesh||(o.userData?.mazatCollision??o.parent?.userData?.mazatCollision)?.colliderOnly)return;
  const pos=worldVertices(o),index=o.geometry.index,edges=[],stride=Math.max(1,Math.floor((index?.count??0)/600/3));
  if(index)for(let i=0;i+2<index.count;i+=3*stride){const a=index.getX(i),b=index.getX(i+1),dist=pos[a].distanceTo(pos[b]);if(dist>1e-4)edges.push({a,b,dist})}
  meshes.push({o,edges,geometry:binding.strain.sourceFor(o),weights:o.geometry.attributes.skinWeight.array.slice()});
 });
 return {bones,meshes,binding};
}
function checkAudit(audit,metrics,physicsOwnsPose){
 for(const {o,p,s} of audit.bones){if(physicsOwnsPose){assert.ok(o.position.distanceTo(p)<1e-5,o.name+' bone length/translation changed');assert.ok(o.scale.distanceTo(s)<1e-6,o.name+' scale changed')}assert.ok(Math.abs(o.quaternion.length()-1)<1e-4)}
 for(const m of audit.meshes){
  assert.equal(audit.binding.strain.sourceFor(m.o),m.geometry);assert.deepEqual(m.o.geometry.attributes.skinWeight.array,m.weights);
  const pos=worldVertices(m.o);for(const p of pos){assert.ok(p.toArray().every(Number.isFinite));if(p.y<metrics.minSkinY){metrics.minSkinY=p.y;metrics.worstSkin=m.o.name;metrics.worstSkinFrame=metrics.frames}}
  for(const {a,b,dist} of m.edges){const ratio=pos[a].distanceTo(pos[b])/dist;if(ratio>metrics.maxEdgeRatio){metrics.maxEdgeRatio=ratio;metrics.worstEdge=m.o.name;metrics.worstEdgeFrame=metrics.frames;metrics.worstEdgeLength=dist;metrics.worstEdgeVertices=[a,b]};metrics.minEdgeRatio=Math.min(metrics.minEdgeRatio,ratio);metrics.edgeSamples++}
 }
}
function run(r,name,frames=720,expectRecovery=true){
 const audit=meshAudit(r.asset.root,r.physics.actors.get("creature").binding),metric={name,creature:r.asset.manifest.id,frames:0,maxJoint:0,maxVisual:0,minSkinY:Infinity,maxEdgeRatio:1,minEdgeRatio:1,edgeSamples:0,states:new Set(),stepMs:0,maxStepMs:0};
 const begin=performance.now();
 for(let i=0;i<frames;i++){
  const start=performance.now();r.advance(dt);r.pose();const ms=performance.now()-start;metric.stepMs+=ms;metric.maxStepMs=Math.max(metric.maxStepMs,ms);metric.frames++;
  const p=r.physics.report(),a=p.actors.creature;assert.ok(!Object.keys(p.issues).length,JSON.stringify(p.issues));metric.states.add(a.state);
  metric.maxJoint=Math.max(metric.maxJoint,a.maxJoint);metric.maxVisual=Math.max(metric.maxVisual,a.maxVisual);
  if(i%30===0||a.state==='animated')checkAudit(audit,metric,a.state!=='animated');
  if(a.state==='animated'&&i>15&&!r.physics.blocking('rider'))break;
 }
 const end=r.physics.report();metric.finalState=end.actors.creature.state;metric.finalPhysics={maxSpeed:end.actors.creature.maxSpeed,maxAngular:end.actors.creature.maxAngular,quiet:end.actors.creature.quiet,support:end.actors.creature.support};metric.riderState=end.actors.rider?.state??null;
 metric.health={...r.health};metric.states=[...metric.states];metric.meanStepMs=metric.stepMs/metric.frames;metric.elapsed=performance.now()-begin;
 metric.regions=end.actors.creature.injury.regions;metric.fitCoverage=end.actors.creature.fitCoverage;
 assert.ok(metric.states.includes('falling'));assert.ok(metric.edgeSamples>0);assert.ok(metric.maxJoint<=.08,'joint separation '+metric.maxJoint);assert.ok(metric.maxVisual<=.12,'visual separation '+metric.maxVisual);assert.ok(metric.minSkinY>=-.035,'skin penetration '+metric.minSkinY);
 if(expectRecovery)assert.equal(metric.finalState,'animated',name+' '+r.asset.manifest.id+' recovery gate');
 if(!expectRecovery)assert.ok(['falling','settled','gettingUp','animated','incapacitated'].includes(metric.finalState));
 assert.equal(r.registry.claims.size,0);metric.strictStretchPass=metric.maxEdgeRatio<=1.25;return metric;
}
for(const id of ['horse','dragon','griffin','riverdrake','wolf']){
 const r=await make(id);try{
  r.controller.state.position=[2,1.4,0];r.sync(0);r.physics.observe('creature',0);assert.ok(r.triggerFall('creature',{velocity:[1.5,-.5,0],impulse:[0,0,0]}));
  report.push(run(r,'groundFallingRecovery'));
 }finally{r.clear()}
}
// Mounted aerial crash unseats rider with actual saddle momentum; injury and
// possible incapacitation are legitimate at high energy. No claim left behind.
const a=await make('dragon',true);
try{
 a.rider=new PairedRider({registry:a.registry,position:a.sockets.entryL.position});a.controlRider=true;
 assert.ok(a.mount('L'));for(let i=0;i<120;i++)a.advance(dt);assert.equal(a.rider.mode,'mounted');
 Object.assign(a.controller.state,{position:[0,5,0],mode:'flight',velocity:[0,-7,12],speed:12});a.sync(0);a.pose();a.physics.observe('creature',0);
 assert.ok(a.triggerFall('creature',{velocity:[0,-7,12]}));assert.equal(a.registry.claims.size,0);assert.ok(a.physics.blocking('rider'));
 report.push(run(a,'mountedAerialCrash',480,false));
}finally{a.clear()}
const w=await make('riverdrake');
try{
 w.setWater(true,4);Object.assign(w.controller.state,{position:[0,4.5,0],mode:'swim'});w.sync(0);w.physics.observe('creature',0);
 assert.ok(w.triggerFall('creature',{velocity:[2,-3,0],impulse:[0,0,0]}));report.push(run(w,'waterImpact',420,false));
}finally{w.clear()}
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--strict')&&report.some(r=>!r.strictStretchPass))process.exitCode=1;
