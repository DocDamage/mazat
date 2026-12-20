// Run against actual generated, skinned creature GLBs; no synthetic bones.
import * as T from 'three';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {SurfaceField} from '../../src/creatures/collision/surface.js';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {pins} from '../../src/creatures/collision/solver.js';
import {role} from '../../src/creatures/collision/roles.js';
const root=resolve(process.argv[2]??'creature-assets'),report=[];
for(const id of ['horse','dragon','griffin','riverdrake','wolf']){
 const dir=resolve(root,id),asset=await loadCreature(await readFile(resolve(dir,id+'.glb')),JSON.parse(await readFile(resolve(dir,id+'.creature.json'))));
 let meshes=[],proxies=[];asset.root.traverse(o=>{if(o.isMesh){if((o.userData?.mazatCollision??o.parent?.userData?.mazatCollision)?.colliderOnly){assert.equal(o.visible,false);proxies.push(o)}else meshes.push(o)}});
 if(proxies.length)meshes=proxies;
 const mixer=new T.AnimationMixer(asset.gltf.scene),field=SurfaceField.fromMeshes(meshes,{name:id,outward:true});
 const names=Object.keys(asset.clips).filter(n=>process.argv.includes('--all')||/^(idle|walk|gallop|run|takeoff|flight|fly|dive|swim|surfaceIdle|underwater|rollLeft|loop|airCatch|mountAccept|waterMountAccept|bite|claw|tail|attack)/i.test(n));
 let probes=0,frames=0,ms=0,maxMs=0;
 for(const name of names){
  const clip=asset.clips[name].clip;const action=mixer.clipAction(clip).reset().play();action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;
  for(const phase of [.15,.5,.85]){
   action.time=clip.duration*phase;mixer.update(0);asset.root.updateMatrixWorld(true);
   const start=performance.now();field.refresh();const elapsed=performance.now()-start;ms+=elapsed;maxMs=Math.max(maxMs,elapsed);frames++;
   // Pick well-sized posed triangles at distributed deterministic indices.
   const stride=Math.max(1,Math.floor(field.items.length/18));
   for(let i=0;i<field.items.length;i+=stride){
    const t=field.items[i].tri;if(t.getArea()<.00008)continue;
    const p=t.getMidpoint(new T.Vector3()),n=t.getNormal(new T.Vector3()),a=p.clone().addScaledVector(n,.012),b=p.clone().addScaledVector(n,-.012);
    assert.ok(field.crossing(a,b),id+' '+name+' crossing');assert.ok(field.capsuleDepth({a:a.toArray(),b:b.toArray(),r:.006})>.002);
    assert.ok(field.nearest(p,.001)?.distance<1e-6);probes++;
   }
  }action.stop();
 }
 assert.ok(probes>0);report.push({id,triangles:field.count,clips:names,frames,probes,refitMeanMs:+(ms/frames).toFixed(2),refitMaxMs:+maxMs.toFixed(2)});asset.dispose();
}
if(process.argv[3]){
 const bytes=await readFile(resolve(process.argv[3]));const g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const roles=[];g.scene.traverse(m=>{if(m.isMesh){const r=role(m);roles.push(r);if(['hair','cloth'].includes(r))assert.ok(pins(m).some(x=>x>.5),m.name+' lost pins')}});
 for(const r of ['body','cloth','hair','armor','weapon'])assert.ok(roles.includes(r),'missing Blender role '+r);
 report.push({blenderRoles:roles});
}
console.log(JSON.stringify(report,null,2));
