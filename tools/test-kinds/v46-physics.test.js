import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,BoxGeometry,Quaternion,Vector3} from 'three';
import {RigidPhysics} from '../../src/kinds/structure/production/rigid-physics.js';

const args=mesh=>({mesh,volume:1/64,position:new Vector3(0,1,0),quaternion:new Quaternion(),
 velocity:new Vector3(0,-6,0),fragment:{piece:'cut',material:'stone'}});

test('V46 shared cold startup leaves no temporary geometry, active bodies or phantom gameplay events',async()=>{
 const a=new RigidPhysics({cap:2}),b=new RigidPhysics({cap:3}),cancelled=new RigidPhysics({cap:1});
 cancelled.dispose();
 try{
  assert.deepEqual(await Promise.all([a.ready,b.ready,cancelled.ready]),[true,true,false]);
  assert.equal(a.R,b.R);assert.notEqual(a.world,b.world);
  for(const p of [a,b]){
   assert.equal(p.world.colliders.len(),0);assert.equal(p.world.bodies.len(),p.cap);
   assert.equal(p.metrics.steps,0);assert.equal(p.metrics.contacts,0);
   assert.equal(p.active.size,0);assert.equal(p.free.length,p.cap);
   assert.equal(p.pendingContacts.size,0);assert.equal(p.handles.size,0);
  }
 }finally{a.dispose();b.dispose()}
});

test('V46 hull inputs discard identical corners, reuse a shape and rebuild after changed vertices',async()=>{
 const p=new RigidPhysics({cap:1}),geo=new BoxGeometry(.25,.25,.25),mesh=new Mesh(geo.toNonIndexed());
 try{
  await p.ready;const first=p.acquire(args(mesh),'falling'),shape=first.collider.shape;
  assert.equal(shape.vertices.length,24);assert.equal(mesh.geometry.attributes.position.count,36);
  assert.ok(Math.abs(first.collider.volume()-1/64)<1e-6);
  p.release(first);
  const second=p.acquire(args(mesh),'falling');assert.equal(second.collider.shape,shape);
  assert.notEqual(first.token,second.token);p.release(second);
  mesh.geometry.scale(2,1,1);
  const last=p.acquire(args(mesh),'falling');assert.notEqual(last.collider.shape,shape);
  assert.ok(Math.abs(last.collider.volume()-1/32)<1e-6);
 }finally{p.dispose();geo.dispose();mesh.geometry.dispose();mesh.material.dispose()}
});

test('V46 filtered collision events preserve real cross-world impact and sleeping bodies wake after a kick',async()=>{
 const p=new RigidPhysics({cap:2}),mesh=new Mesh(new BoxGeometry(.25,.25,.25)),floor=new Mesh(new BoxGeometry(2,.2,2));
 try{
  await p.ready;floor.position.y=-.1;
  const target=p.setCollider('opposite','floor',floor),body=p.acquire(args(mesh),'other');
  assert.equal(target.collider.activeEvents(),p.R.ActiveEvents.COLLISION_EVENTS);
  assert.equal(body.collider.activeEvents(),p.R.ActiveEvents.NONE);
  const hits=[];p.subscribe(body,e=>hits.push(e));for(let i=0;i<45;i++)p.tick(1/60);
  assert.equal(hits.length,1);assert.equal(hits[0].targetWorld,'opposite');
  assert.equal(hits[0].targetPiece,'floor');assert.ok(hits[0].closingSpeed>5);
  assert.ok(hits[0].normal[1]>.8);assert.ok(hits[0].normalImpulse>0);
  body.body.sleep();assert.equal(p.sample(body).sleeping,true);
  assert.equal(p.sample(body).sleeping,true);
  assert.ok(p.bodyAdapter().kick(body.token,[0,2,0]));assert.equal(p.sample(body).sleeping,false);
  assert.ok(body.velocity.y>1);p.release(body);assert.equal(p.sample(body),null);
 }finally{p.dispose();for(const m of [mesh,floor]){m.geometry.dispose();m.material.dispose()}}
});

test('V46 rejected hull admission returns its reserved body',async()=>{
 const p=new RigidPhysics({cap:1}),mesh=new Mesh(new BoxGeometry(.25,.25,.25));
 try{
  await p.ready;const create=p.world.createCollider;
  p.world.createCollider=()=>{throw Error('Rejected hull')};
  assert.throws(()=>p.acquire(args(mesh),'other'),/Rejected hull/);
  assert.equal(p.free.length,1);assert.equal(p.free[0].isEnabled(),false);assert.equal(p.active.size,0);
  p.world.createCollider=create;assert.ok(p.acquire(args(mesh),'other'));assert.equal(p.metrics.bodiesCreated,1);
 }finally{p.dispose();mesh.geometry.dispose();mesh.material.dispose()}
});
