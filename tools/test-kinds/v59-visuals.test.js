import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {UtilityVisuals} from '../../src/kinds/structure/production/utility-visuals.js';

function fixture(t,count=1){
 const zones=new Map(),rooms=new Map(),group=new T.Group();
 for(let floor=0;floor<count;floor++){
  const key='floor_'+floor,room={group:new T.Group()},meshes=new Map(),health=new Map(),maximum=new Map();
  const center=[12,floor*2.8,7],roles={};
  room.group.position.fromArray(center);
  group.add(room.group);
  for(const [id,x,y,z] of [
   ['deck',0,-.1,0],['panel',1.5,1,-2],['wire',1.5,1.84,-2],['lamp',0,2.42,0],
   ['sprinkler',0,2.38,-1],['pipe',1.25,1.25,-2],['tap',1,1,.5]
  ]){
   const m=new T.Object3D();
   m.position.set(x,y,z);m.userData.size=[.08,.12,.08];
   room.group.add(m);
   meshes.set(id,m);health.set(id,100);maximum.set(id,100);roles[id]=[{key,id}];
  }
  rooms.set(key,{room,meshes,rt:{health,maximum},authored:true});
  zones.set(key,{center,size:[5,5],roles,pressure:1,powered:true,lit:true,depth:0});
 }
 const fx=new UtilityVisuals({rooms,group,network:{zones}});
 t.after(()=>fx.dispose());
 return {fx,zones,rooms,group,z:zones.get('floor_0'),e:rooms.get('floor_0')};
}
test('V59 water and electrical visuals follow translated fixtures, disappear on repair and respect isolation',t=>{
 const {fx,z,e}=fixture(t);
 fx.tick(.016);
 assert.deepEqual(fx.stats,{lamps:1,quads:2,surfaces:0,draws:1});
 assert.equal(fx.beams.attrs[0].getX(0),12);
 z.powered=false;z.lit=false;fx.tick(.016);
 assert.equal(fx.stats.draws,0);
 e.rt.health.set('pipe',0);e.meshes.get('pipe').visible=false;
 z.leaking=true;z.depth=.21;
 fx.tick(.016);
 assert.equal(fx.stats.draws,2);
 assert.equal(fx.stats.surfaces,1);
 assert.ok(Math.abs(fx.floods.attrs[0].getW(0)-.21)<1e-6);
 // The burst stream starts at the removed pipe, not the centre of the room.
 const a=fx.beams.attrs[0];
 assert.deepEqual([a.getX(0),a.getY(0),a.getZ(0)],[13.25,1.25,5]);
 z.pressure=0;fx.tick(.016);
 assert.equal(fx.stats.quads,0);
 assert.equal(fx.stats.surfaces,1);
 e.rt.health.set('deck',0);fx.tick(.016);
 assert.equal(fx.stats.draws,0);
 z.leaking=false;z.pressure=1;z.depth=0;e.rt.health.set('deck',100);
 for(const signal of ['spraying','arcing','tapOpen']){
  z[signal]=true;fx.tick(.016);
  assert.ok(fx.stats.quads>2);
  z[signal]=false;fx.tick(.016);
  assert.equal(fx.stats.draws,0);
 }
});
test('V59 flooded tower retains two fixed draw batches, detail throttling and floor visibility',t=>{
 const {fx,zones,rooms}=fixture(t,20);
 for(const z of zones.values())Object.assign(z,{leaking:true,depth:.064,spraying:true,arcing:true,tapOpen:true});
 fx.tick(.02,0);
 const detail=fx.stats.quads;
 assert.ok(detail<=1024);
 const vertices=fx.beams.attrs[0].array;
 for(let i=0;i<30;i++)fx.tick(1/60,3,new T.Vector3(0,0,40));
 assert.equal(fx.beams.attrs[0].array,vertices);
 assert.ok(vertices.every(Number.isFinite));
 assert.equal(fx.stats.surfaces,20);
 assert.equal(fx.stats.lamps,20);
 assert.equal(fx.stats.draws,2);
 assert.ok(fx.stats.quads<=272&&fx.stats.quads<detail);
 assert.ok(fx.beams.attrs[0].getY(fx.stats.quads-1)>53);
 for(const [key,e] of rooms)e.room.group.visible=key==='floor_19';
 fx.tick(.016);
 assert.equal(fx.stats.surfaces,1);
 assert.equal(fx.stats.lamps,1);
 assert.ok(Math.abs(fx.floods.attrs[0].getY(0)-53.203)<1e-5);
 zones.clear();fx.tick(.016);
 assert.equal(fx.stats.draws,0);
});
test('V59 utility buffers are cosmetic only and disposed exactly once',t=>{
 const {fx,group}=fixture(t);
 let releases=0;
 for(const batch of [fx.beams,fx.floods]){
  const m=batch.mesh;
  assert.equal(m.userData.renderOnly,true);
  assert.equal(m.geometry.isInstancedBufferGeometry,true);
  assert.equal(m.material.depthWrite,false);
  assert.deepEqual(new T.Raycaster().intersectObject(m),[]);
  for(const asset of [m.material,m.geometry])asset.addEventListener('dispose',()=>releases++);
 }
 fx.dispose();fx.dispose();
 assert.equal(releases,4);
 assert.equal(group.children.length,1);
});
