import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBuilding} from '../../src/kinds/structure/advanced/generate-building.js';
import {makeArchitectureLibrary} from '../../src/kinds/structure/advanced/architecture-mesh.js';
import {optimizeBuilding,triangles} from '../../src/kinds/structure/advanced/triangle-budget.js';
import {buildStructureKit} from '../../src/kinds/structure/build.js';
import {StructuralRuntime} from '../../src/kinds/structure/advanced/runtime.js';
const {index,files}=await makeArchitectureLibrary(),load=name=>files.get(name);
for(const style of ['arcade','townhouse','warehouse']){
  test(style+' placement, support, geometry budget and local roof failure',async()=>{
    const args={style,depth:4,courtyard:style!=='arcade'};
    const {project,profile}=generateBuilding(index,args);
    assert.deepEqual(generateBuilding(index,args).project,project);
    assert.ok(project.pieces.some(p=>p.piece==='framed_door'));
    if(args.courtyard)assert.ok(!project.pieces.some(p=>p.id==='slab_1_0_1'));
    const raw=await buildStructureKit(project,index,load);
    const optimized=await optimizeBuilding(raw,project,index,buildStructureKit,load);
    assert.ok(triangles(optimized.files.get('current.glb'))<triangles(raw.files.get('current.glb')));
    const runtime=new StructuralRuntime(optimized.manifest,profile(optimized.manifest));
    const ops=['0_1_0','0_1_1','1_1_0','1_1_1'].map(p=>({id:'post_'+p,amount:999}));
    runtime.transact({eventId:'hit',operations:ops});
    assert.equal(runtime.state('roof_0_0'),'fractured');
    assert.equal(runtime.state('roof_3_3'),'intact');
    await assert.rejects(optimizeBuilding(raw,project,index,buildStructureKit,load,1),/budget/);
  });
}
test('generator rejects invalid parameters',()=>{
  for(const o of [{seed:-1},{depth:2.5},{style:'other'},{levels:7},{courtyard:true,depth:3}]){
    assert.throws(()=>generateBuilding(index,o));
  }
});
test('oriented local hits, falloff, replay, misses and invalid radius',async()=>{
  const {project,profile}=generateBuilding(index,{});
  const {manifest}=await buildStructureKit(project,index,load);
  const rt=new StructuralRuntime(manifest,profile(manifest));
  const hit={eventId:'left',point:[-.225,1.5,.12],radius:.5,damage:20};
  const key='wall_0_0_0_3',start=rt.health.get(key);
  rt.impact(hit);
  assert.ok(rt.health.get(key)<start&&rt.health.get(key)>start-20);
  assert.ok(rt.impact(hit).duplicate);
  assert.ok(rt.impact({...hit,eventId:'outside',point:[-50,0,0]}).miss);
  assert.throws(()=>rt.impact({...hit,radius:NaN}));
  assert.equal(rt.sequence,1);
});
