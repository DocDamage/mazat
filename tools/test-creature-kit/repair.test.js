import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SkinClearance} from '../../src/creatures/ragdoll/skin-clearance.js';
import {StrainCorrective} from '../../src/creatures/ragdoll/strain.js';
import {WorldContactField} from '../../src/creatures/collision/runtime.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
import {arena} from '../../src/creatures/world.js';
import {withStructures} from '../../src/kinds/structure/physics-world.js';
function skin(){
 const root=new T.Group(),g=new T.BufferGeometry(),mat=new T.MeshBasicMaterial();mat.name='body';
 g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,.3,0,0,.3,.3,0,0,.3,0],3));g.setIndex([0,1,2,0,2,3]);
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute([0,0,0,0,1,0,0,0,1,0,0,0,0,0,0,0],4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],4));
 const mesh=new T.SkinnedMesh(g,mat),a=new T.Bone(),b=new T.Bone();mesh.add(a,b);root.add(mesh);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton([a,b]));
 return {root,mesh,a,b,g,mat,kind:'rider',size:1.7,bodies:[]};
}
test('actual skinned floor correction moves complete actor and capsule history without changing source weights or vertices',()=>{
 const f=skin();f.root.position.y=-.2;
 const body={p:new T.Vector3(0,0,0),oldP:new T.Vector3(0,.1,0),v:new T.Vector3(2,-3,0),w:new T.Vector3(0,1,0),mass:2,support:false};f.bodies=[body];
 const weights=f.g.attributes.skinWeight.array.slice(),original=f.g.attributes.position.array.slice(),guard=new SkinClearance(f);
 const dy=guard.apply(arena(),{physical:true});assert.ok(dy>.2);
 assert.ok(worldVertices(f.mesh).every(p=>p.y>=-.0001));
 assert.ok(Math.abs(body.p.y-dy)<1e-6);assert.ok(Math.abs(body.oldP.y-dy-.1)<1e-6);assert.ok(body.support);
 assert.deepEqual(f.g.attributes.skinWeight.array,weights);assert.deepEqual(f.g.attributes.position.array,original);
 assert.equal(guard.apply(arena(),{physical:true}),0);
 f.g.dispose();f.mat.dispose();
});
test('strain corrective operates on live skin, preserves base source and restores exact geometry after recovery',()=>{
 const f=skin(),guard=new StrainCorrective(f,{iterations:20});
 const original=f.g.attributes.position.array.slice(),weights=f.g.attributes.skinWeight.array.slice();
 guard.prepare();assert.notEqual(f.mesh.geometry,f.g);
 f.b.position.x=.16;f.root.updateMatrixWorld(true);
 const r=guard.apply();assert.ok(r.before>1.4);assert.ok(r.after<=r.before+1e-5);assert.ok(r.moved>0);assert.ok(r.after<1.3);
 assert.deepEqual(f.g.attributes.position.array,original);assert.deepEqual(f.mesh.geometry.attributes.skinWeight.array,weights);
 assert.equal(guard.sourceFor(f.mesh),f.g);guard.dispose();assert.equal(f.mesh.geometry,f.g);
 f.g.dispose();f.mat.dispose();
});
test('world contact fields detect ground and real thin structure side and sweep, with bounded correction',()=>{
 const m={pieces:[{pieceId:'wall',piece:'wall',state:'intact',facing:0,translation:[0,0,0]}],assets:{wall:{states:{intact:{colliders:[{center:[0,1,0],size:[.2,2,2]}]}}}}};
 const world=withStructures(arena(),m),field=new WorldContactField(world);
 const ground=field.contact(new T.Vector3(3,-.01,0),null,.006);assert.ok(ground.target.y>=.006);
 const x=field.contact(new T.Vector3(.8,1,0),new T.Vector3(-.8,1,0),.02);assert.ok(x&&x.target.x<-.11);
 assert.ok(field.capsuleDepth({a:[0,1,0],b:[0,1.3,0],r:.04})>.03);
});
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {riderFixture} from './rider-fixture.js';
test('teleport and animation scrub are not inherited as ragdoll velocity; explicit carrier momentum remains',()=>{
 const model=riderFixture(),b=RigBinding.rider(new VrmRiderPose(model));
 model.scene.position.set(50,4,0);b.observe(1/60);
 assert.ok(b.bodies.every(x=>x.v.length()<1e-6));
 assert.ok(b.activate({velocity:[4,-2,1]}));
 assert.ok(b.bodies.every(x=>x.v.distanceTo(new T.Vector3(4,-2,1))<1e-6));
 b.deactivate();
});
test('skin support guard catches downward passage through actual elevated slab without lifting from underside',()=>{
 const f=skin(),guard=new SkinClearance(f),m={pieces:[{pieceId:'floor',piece:'floor',state:'intact',facing:0,translation:[0,0,0]}],assets:{floor:{states:{intact:{colliders:[{center:[0,2,0],size:[4,.2,4]}]}}}}};
 const w=withStructures(arena(),m);f.root.position.y=2.3;guard.apply(w);
 f.root.position.y=1.9;const lift=guard.apply(w);assert.ok(lift>.2);assert.ok(worldVertices(f.mesh).every(p=>p.y>2.09));
 guard.previous.clear();f.root.position.y=1.5;assert.equal(guard.apply(w),0);
 f.g.dispose();f.mat.dispose();
});
