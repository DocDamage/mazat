import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {DebrisBudget} from '../../src/kinds/structure/advanced/debris-budget.js';
import {AdaptiveDebris} from '../../src/kinds/structure/advanced/adaptive-debris.js';
import {clusterGeometry} from '../../src/kinds/structure/advanced/debris-lod.js';
test('automatic scaling reacts rapidly and recovers with hysteresis',()=>{
 const p=new DebrisBudget();
 for(let i=0;i<40;i++)p.observe(40);
 assert.equal(p.level,3);
 for(let i=0;i<60;i++)p.observe(15.8);
 assert.equal(p.level,3);
 for(let i=0;i<460;i++)p.observe(15.8);
 assert.equal(p.level,0);
});
test('worker LOD clusters indexed material groups without index overflow',()=>{
 const g=new T.BoxGeometry(2,3,1,24,24,24);
 const l=clusterGeometry(g,5);
 assert.ok(l&&l.index.length<g.index.count&&l.index.every(i=>i<g.attributes.position.count));
 assert.equal(l.groups.reduce((s,g)=>s+g.count,0),l.index.length);
 assert.equal(l.index.length%3,0);
});
test('massive logical debris preserve count, bound active bodies, demote and recycle',()=>{
 const scene=new T.Scene(),geo=new T.BoxGeometry(),mat=new T.MeshStandardMaterial();
 let allocated=0,released=0,disposed=0;
 const bodyPool=[];
 const physics={acquire(input){const b=bodyPool.pop()??{id:++allocated};Object.assign(b,input);return b},sample(b){return b},release(b){released++;bodyPool.push(b)}};
 const d=new AdaptiveDebris({root:scene,physics,maxPhysics:24,maxRecords:512});
 for(let i=0;i<200;i++){
  const mesh=new T.Mesh(geo,mat);mesh.position.set((i%20)*.4,1,Math.floor(i/20)*.4);
  assert.ok(d.admit('p'+i,{triangles:12,fragments:[{mesh,volume:1,triangles:12,lodTriangles:12}],dispose(){disposed++}}));
 }
 for(let i=0;i<240;i++)d.tick(1/60,new T.Vector3(),{forcedQuality:0});
 assert.equal(d.records.size,200);assert.ok(d.active>0&&d.active<=24);assert.ok(d.stats.visibleTriangles<=2400);
 for(let i=0;i<300;i++)d.tick(1/60,new T.Vector3(500,0,500),{forcedQuality:3});
 assert.equal(d.active,0);assert.equal(d.records.size,200);assert.ok(released>0);
 for(let i=0;i<240;i++)d.tick(1/60,new T.Vector3(),{forcedQuality:3});
 assert.ok(d.active<=12&&d.active>0&&d.pool.reused>0);
 d.dispose();assert.equal(disposed,200);assert.equal(d.active,0);assert.equal(d.records.size,0);
 geo.dispose();mat.dispose();
});
