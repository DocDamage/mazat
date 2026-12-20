import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SurfaceField,worldVertices} from '../../src/creatures/collision/surface.js';
import {SkinCorrection,isRigid} from '../../src/creatures/collision/skin.js';
import {topology,solveFlexible,solveRigid,pins} from '../../src/creatures/collision/solver.js';
import {role,PROFILES} from '../../src/creatures/collision/roles.js';
import {CollisionRuntime,CapsuleField} from '../../src/creatures/collision/runtime.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const near=(a,b,t=.00001)=>assert.ok(Math.abs(a-b)<=t,a+' != '+b);
const plane=()=>new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({name:'_Body_01_SKIN'}));
const material=name=>new T.MeshBasicMaterial({name});
function garment(name='_CLOTH'){
 const m=new T.Mesh(new T.PlaneGeometry(.15,.15,3,3),material(name));m.position.z=-.012;return m;
}
function skinned(){
 const g=new T.PlaneGeometry(.2,.2,1,1),n=g.attributes.position.count;
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array.from({length:n},()=>[0,1,0,0]).flat(),4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(Array.from({length:n},()=>[.65,.35,0,0]).flat(),4));
 g.morphTargetsRelative=true;g.morphAttributes.position=[new T.Float32BufferAttribute(Array.from({length:n},()=>[.02,0,.015]).flat(),3)];
 const m=new T.SkinnedMesh(g,material('_CLOTH')),a=new T.Bone(),b=new T.Bone();b.position.y=.1;a.add(b);m.add(a);m.updateMatrixWorld(true);m.bind(new T.Skeleton([a,b]));m.morphTargetInfluences[0]=.65;a.rotation.y=.5;b.rotation.x=.3;m.scale.set(1.3,.8,1.1);m.updateMatrixWorld(true);return m;
}
test('real material roles distinguish face, clothing, hair, armor, weapon and unsafe mixed meshes',()=>{
 for(const [n,r] of [['_Body_23_SKIN','body'],['Ribbed tank _CLOTH','cloth'],['_HairBack_','hair'],['steel pauldron _CLOTH','armor'],['_FaceEyeline_','ignore']])assert.equal(role(new T.Mesh(new T.PlaneGeometry(),material(n))),r);
 const m=garment();m.userData.mazatWeapon={hand:'left'};assert.equal(role(m),'weapon');delete m.userData.mazatWeapon;m.material=[material('_SKIN'),material('_CLOTH')];assert.equal(role(m),'mixed');
});
test('surface corrects penetrations, detects high-speed crossing and allows outward escape',()=>{
 const m=plane(),f=SurfaceField.fromMeshes([m],{outward:true});
 const c=f.contact(V(0,0,-.02),V(0,0,.1),.004);near(c.target.z,.004);
 assert.equal(f.contact(V(0,0,.1),V(0,0,-.1),.004),null);
 assert.ok(f.crossing(V(0,0,2),V(0,0,-2)));
 assert.ok(f.capsuleDepth({a:[0,0,-1],b:[0,0,1],r:.025})>.002);
 assert.ok(f.sweepDepth({a:[0,0,.3],b:[.2,0,.3],r:.01},{a:[0,0,-.3],b:[.2,0,-.3],r:.01})>.002);
 m.position.z=.5;f.refresh();near(f.nearest(V(0,0,.6)).distance,.1);
});
test('a skin boundary preserves tangential motion and leaves room past a trimmed edge',()=>{
 const f=SurfaceField.fromMeshes([plane()],{outward:true});
 const point=V(.99,0,-.01),contact=f.contact(point,null,.004);
 near(contact.target.x,point.x);near(contact.target.z,.004);
 assert.equal(f.contact(V(1.02,0,-.01),null,.004),null);
 assert.ok(f.contact(V(1.001,0,-.001),null,.004).target.x>1.001);
});
test('cloth resolves plane penetration without altering animated rest geometry',()=>{
 const m=garment(),base=worldVertices(m),state={},p=PROFILES.cloth,f=SurfaceField.fromMeshes([plane()],{outward:true});
 const r=solveFlexible(base,state,[f],p,topology(m.geometry),pins(m),1/60);
 assert.equal(r.residual,0);assert.equal(r.moved,base.length);for(const point of r.points)assert.ok(point.z>=p.margin-.0001);near(r.maxStretch,1);
});
test('pinned hair root stays fixed and impossible pin is reported',()=>{
 const m=garment('_HairBack_'),base=worldVertices(m),pin=pins(m);pin[0]=1;
 const r=solveFlexible(base,{},[SurfaceField.fromMeshes([plane()],{outward:true})],PROFILES.hair,topology(m.geometry),pin,1/60,{water:true});
 assert.ok(r.points[0].equals(base[0]));assert.ok(r.residual>0);assert.ok(r.points.every(p=>p.toArray().every(Number.isFinite)));
});
test('a sharply varying collision does not tear a short cloth edge',()=>{
 const m=garment(),base=worldVertices(m),pin=pins(m);
 pin[0]=1;
 const field={contact(point){
  return point.x<0&&point.z<.035?{target:V(point.x,point.y,.035)}:null;
 }};
 const result=solveFlexible(base,{},[field],PROFILES.cloth,topology(m.geometry),pin,1/60);
 assert.ok(result.points[0].equals(base[0]));
 assert.ok(result.maxStretch<=1.25);
 assert.ok(result.maxDepth>.006,'pinned contact may remain unsatisfied');
});
test('rigid plate preserves every edge and refuses multi-bone plate skin',()=>{
 const m=garment('armor plate'),base=worldVertices(m),r=solveRigid(base,[SurfaceField.fromMeshes([plane()],{outward:true})],PROFILES.armor);
 assert.equal(r.residual,0);for(let i=1;i<base.length;i++)near(r.points[0].distanceTo(r.points[i]),base[0].distanceTo(base[i]));
 assert.ok(isRigid(m));assert.equal(isRigid(skinned()),false);
});
test('world correction survives blended rotated/scaled bones and relative morphs; source restoration exact',()=>{
 const m=skinned(),original=m.geometry,old=original.attributes.position.array.slice(),w=original.attributes.skinWeight.array.slice(),c=new SkinCorrection(m),base=c.read(),solved=base.map(p=>p.clone().add(V(.012,-.006,.017)));
 const result=c.write(base,solved);assert.equal(result.singular,0);const actual=worldVertices(m);actual.forEach((p,i)=>assert.ok(p.distanceTo(m.getVertexPosition(i,V()).applyMatrix4(m.matrixWorld))<1e-6));
 actual.forEach((p,i)=>assert.ok(p.distanceTo(solved[i])<1e-5,p.toArray()+' vs '+solved[i].toArray()));
 assert.deepEqual(original.attributes.position.array,old);assert.deepEqual(original.attributes.skinWeight.array,w);
 c.dispose();assert.equal(m.geometry,original);assert.deepEqual(m.geometry.attributes.position.array,old);
});
test('capsule projects cloth/hair away from held weapon including exact center',()=>{
 const f=new CapsuleField({a:[0,0,0],b:[0,1,0],r:.03});near(f.contact(V(0,.5,0),null,.005).target.x,.035);
 assert.equal(f.contact(V(.1,.5,0),null,.005),null);
});
test('runtime protects body geometry, handles rigid/flexible gear, restores originals and rejects budget overflow',()=>{
 const scene=new T.Scene(),b=plane(),cloth=garment(),hair=garment('_HairBack_'),armor=garment('armor plate');
 scene.add(b,cloth,hair,armor);const originals=[b,cloth,hair,armor].map(m=>m.geometry);
 const rt=new CollisionRuntime({maxMilliseconds:1000});const r=rt.step({scene},1/60);assert.equal(r.meshes.length,3);assert.equal(b.geometry,originals[0]);assert.notEqual(cloth.geometry,originals[1]);
 rt.setEnabled(false);[b,cloth,hair,armor].forEach((m,i)=>assert.equal(m.geometry,originals[i]));
 const small=new CollisionRuntime({maxVertices:1,maxMilliseconds:1000});const low=small.step({scene},1/60);assert.ok(low.issues.some(s=>s.includes('budget')));assert.equal(cloth.geometry,originals[1]);
});
test('discontinuous teleport resets previous particle state; never stretches far across world',()=>{
 const m=garment(),base=worldVertices(m),state={};
 const topo=topology(m.geometry),pin=pins(m);solveFlexible(base,state,[],PROFILES.cloth,topo,pin,1/60);
 const shifted=base.map(p=>p.clone().add(V(50,50,50))),r=solveFlexible(shifted,state,[],PROFILES.cloth,topo,pin,1/60);
 r.points.forEach((p,i)=>assert.ok(p.distanceTo(shifted[i])<1e-8));
});
test('explicit invisible skinned proxy replaces render surface for creature collision',()=>{
 const root=new T.Group(),visual=plane(),proxy=plane();visual.position.z=5;proxy.userData.mazatCollision={role:'body',colliderOnly:true};root.add(visual,proxy);
 const rt=new CollisionRuntime();rt.captureCreature(root);
 assert.equal(proxy.visible,false);assert.equal(rt.creature.count,2);
 assert.ok(rt.weaponDepth({a:[0,0,-.1],b:[0,0,.1],r:.02})>.002);
 assert.equal(rt.weaponDepth({a:[0,0,4.9],b:[0,0,5.1],r:.02}),0);
});
test('fixed-step weapon collision includes hard armor but can exclude declared gripping gauntlet',()=>{
 const scene=new T.Group(),plate=plane();plate.material.name='steel plate armor';
 scene.add(plate);const rt=new CollisionRuntime();
 rt.captureArmor({scene},'left');assert.ok(rt.weaponDepth({a:[0,0,-.1],b:[0,0,.1],r:.02})>.002);
 plate.userData.mazatCollision={role:'armor',gripHand:'left'};
 rt.captureArmor({scene},'left');assert.equal(rt.weaponDepth({a:[0,0,-.1],b:[0,0,.1],r:.02}),0);
});

test('source live sculpt/tissue updates remain authoritative under the collision clone',()=>{
 const m=skinned(),original=m.geometry,c=new SkinCorrection(m),before=c.read();
 original.attributes.position.setZ(0,original.attributes.position.getZ(0)+.035);
 original.attributes.normal.setXYZ(0,0,1,0);
 const after=c.read();assert.ok(before[0].distanceTo(after[0])>.02);
 near(c.geometry.attributes.normal.getY(0),1);c.dispose();assert.equal(m.geometry,original);
});

test('fitted clothes hold still until something outside the body touches them',()=>{
 const scene=new T.Scene(),cloth=garment();scene.add(plane(),cloth);const original=cloth.geometry;
 const rt=new CollisionRuntime({maxMilliseconds:1000,fitted:true});
 const creature=root=>{const m=plane();m.position.z=root;const g=new T.Group();g.add(m);return g};
 assert.equal(rt.step({scene},1/60).meshes.length,0);assert.equal(cloth.geometry,original);
 assert.equal(rt.step({scene},1/60,{creatureRoot:creature(-1)}).meshes.length,0);assert.equal(cloth.geometry,original);
 // The creature's surface is 8 mm above the cloth, so the cloth is inside it.
 const touched=rt.step({scene},1/60,{creatureRoot:creature(-.004)});
 assert.equal(touched.meshes.length,1);assert.ok(!touched.meshes[0].kept);
 assert.ok(worldVertices(cloth).every(p=>p.z>-.004));
 rt.step({scene},1/60,{creatureRoot:creature(-1)});assert.equal(cloth.geometry,original);
});
test('fitted clothes are never pushed under the skin',()=>{
 const scene=new T.Scene(),cloth=garment();cloth.position.z=.004;scene.add(plane(),cloth);
 const rt=new CollisionRuntime({maxMilliseconds:1000,fitted:true}),before=worldVertices(cloth).map(p=>p.clone());
 const m=plane();m.rotation.y=Math.PI;m.position.z=-.01;const creatureRoot=new T.Group();creatureRoot.add(m);
 const report=rt.step({scene},1/60,{creatureRoot});
 assert.equal(report.meshes[0].kept,true);
 worldVertices(cloth).forEach((p,i)=>near(p.distanceTo(before[i]),0));
 // Not solved again until it has been clear of the creature.
 assert.equal(rt.step({scene},1/60,{creatureRoot}).meshes.length,0);
 m.position.z=-1;rt.captureCreature(creatureRoot);rt.step({scene},1/60,{creatureRoot});
 m.position.z=-.01;rt.captureCreature(creatureRoot);
 assert.equal(rt.step({scene},1/60,{creatureRoot}).meshes.length,1);
});
