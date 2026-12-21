import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';
const box=new T.BoxGeometry(2,3,.25);
const hit=new T.Vector3(.6,.5,.125),normal=new T.Vector3(0,0,1);
test('live cuts differ with real contact; budget and volume respected',()=>{
 const a=fractureGeometry(box,{hit,normal,count:6,budget:300}),b=fractureGeometry(box,{hit:new T.Vector3(-.6,-.5,.125),normal,count:6,budget:300});
 assert.ok(a&&b);assert.notDeepEqual(a.cuts,b.cuts);
 assert.equal(a.triangles,a.fragments.reduce((s,f)=>s+f.geometry.index.count/3,0));
 assert.ok(a.triangles<=300&&a.fragments.every(f=>f.geometry.index.count>=f.geometry.attributes.position.count));
 assert.ok(Math.abs(a.fragments.reduce((s,f)=>s+f.volume,0)-1.5)<.003);
 assert.equal(fractureGeometry(box,{hit,normal,budget:12}),null);
});
test('concave torus with hole and arbitrary rotated transform',()=>{
 const geo=new T.TorusGeometry(1,.22,12,36);
 const matrix=new T.Matrix4().makeRotationX(.4);
 const a=fractureGeometry(geo,{hit:new T.Vector3(1.22,0,0),normal:new T.Vector3(1,0,0),count:4,budget:2600,matrix});
 assert.ok(a&&a.fragments.length>=2);assert.ok(a.triangles<=2600);
});
test('reject open surface',()=>assert.equal(fractureGeometry(new T.PlaneGeometry(),{hit,normal}),null));
test('worker serialization round trip',async()=>{
 const {runFractureJob}=await import('../../src/kinds/structure/advanced/fracture-worker.js');
 const result=runFractureJob({geometry:new T.BufferGeometry().copy(box).toJSON(),hit:hit.toArray(),normal:normal.toArray(),matrix:new T.Matrix4().toArray(),options:{budget:300,count:4}});
 assert.ok(result.fragments.length>=2);
 const g=new T.BufferGeometryLoader().parse(result.fragments[0].geometry);
 assert.equal(g.index.count/3,result.fragments[0].triangles);
});
