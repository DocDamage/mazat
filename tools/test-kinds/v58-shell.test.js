import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,Matrix4} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {SIZES,palette} from '../../src/kinds/structure/production/architecture/catalog.js';
import {SHELL_GROUPS,shellParts} from '../../src/kinds/structure/production/architecture/extra-shell.js';
import {motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {planner} from '../../src/kinds/structure/production/architecture/plan.js';
import {architectureMesh} from '../../src/kinds/structure/production/architecture/mesh.js';
import {material} from '../../src/kinds/structure/production/materials.js';
import {STRESS_MATERIALS} from '../../src/kinds/structure/advanced/stress-model.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';
const types=Object.assign({},...Object.values(SHELL_GROUPS));
function rows(type,size='standard'){
 const s={type,size,style:'modern',material:types[type]};
 return shellParts(s,planner(s));
}
test('V47/48/52/57 shell pieces have independent geometry, valid supports and consistent LOD bounds',()=>{
 const distinct=new Set(),maximum=[0,0,0];let maxRows=0,total=0;
 for(const type of Object.keys(types)){
  for(const size of Object.keys(SIZES)){
   const list=rows(type,size),ids=new Set(),tris=[0,0,0];
   total+=list.length;maxRows=Math.max(list.length,maxRows);
   assert.ok(list.length>0&&list.length<=96);
   distinct.add(JSON.stringify(list.map(r=>[r.size,r.center,r.rotation,r.material])));
   for(const row of list){
    assert.ok(!ids.has(row.id)&&row.supports.every(v=>ids.has(v))&&row.supports.length<=16,type+'/'+row.id);
    ids.add(row.id);
    assert.ok(row.size.every(v=>v>0&&Number.isFinite(v))&&row.center.every(Number.isFinite));
    assert.ok(Math.abs(new Quaternion(...row.rotation).length()-1)<1e-6);
    for(const lod of [0,1,2]){
     const n=architectureMesh(row,palette('modern',row.material),lod).triangles;
     assert.ok(n<=1200,type+'/'+row.id+' '+n);tris[lod]+=n;
    }
   }
   assert.ok(tris[0]<=20000&&tris[0]>=tris[1]&&tris[1]>=tris[2]);
   tris.forEach((v,i)=>maximum[i]=Math.max(maximum[i],v));
  }
 }
 assert.equal(distinct.size,Object.keys(types).length*Object.keys(SIZES).length);
 console.log('Shell plans',distinct.size,{total,maxRows,maximum});
});
test('V47 snapped wall heights, clear breach, support-linked truss and exposed wiring',()=>{
 for(const type of ['corner_wall','t_junction_wall','x_junction_wall']){
  assert.equal(rows(type)[0].size[1],2.6);
 }
 for(const r of rows('breached_wall'))assert.ok(Math.abs(r.center[0])>=.4);
 assert.equal(rows('roof_rafters').at(-1).supports.length,10);
 assert.equal(rows('hanging_cable').at(-1).material,'copper');
});
test('Shell canonical modules cut into closed budgeted fragments at all three sizes',async()=>{
 const tested=new Set(),loader=new GLTFLoader(),failed=[];
 for(const type of Object.keys(types))for(const size of Object.keys(SIZES))for(const r of rows(type,size)){
  const kind=material(r.material).solver;
  const key=JSON.stringify([r.size,r.pattern,r.shape,kind,r.rotation,r.center]);
  if(tested.has(key))continue;
  tested.add(key);
  const {bytes}=architectureMesh(r,palette('modern',r.material));
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const parts=[];
  scene.traverse(o=>{if(o.isMesh){parts.push(o.geometry.toNonIndexed());o.geometry.dispose();o.material.dispose()}});
  const g=mergeGeometries(parts,true);parts.forEach(x=>x.dispose());g.computeBoundingBox();
  const box=g.boundingBox,sz=box.getSize(new Vector3()).toArray(),axis=sz.indexOf(Math.min(...sz));
  const hit=box.getCenter(new Vector3()).setComponent(axis,box.max.getComponent(axis));
  const matrix=new Matrix4().compose(new Vector3(...r.center),new Quaternion(...r.rotation),new Vector3(1,1,1));
  hit.applyMatrix4(matrix);
  const normal=new Vector3().setComponent(axis,1).transformDirection(matrix);
  const result=fractureGeometry(g,{hit,matrix,normal,kind,count:STRESS_MATERIALS[kind].shards,budget:1500,seed:42});
  g.dispose();
  if(!result||result.fragments.length<2||result.triangles>1500)failed.push([type,size,r.id]);
  result?.fragments.forEach(f=>f.geometry.dispose());
 }
 console.log('Shell fracture cases',tested.size);
 assert.deepEqual(failed,[]);
});

test('Roof hatch clears the opening with a rigid handle at all scales',()=>{
 for(const size of Object.keys(SIZES)){
  const moving=rows('roof_hatch',size).filter(p=>p.motion);
  assert.equal(moving.length,4);
  const pose=part=>new Vector3(...motionPose(part.motion,part.center,part.rotation,1).position);
  const lid=moving[0],grip=moving.at(-1);
  const start=new Vector3(...lid.center).distanceTo(new Vector3(...grip.center));
  assert.ok(Math.abs(pose(lid).distanceTo(pose(grip))-start)<1e-8);
  assert.ok(pose(lid).z < -.87*SIZES[size]&&pose(lid).y > SIZES[size]);
 }
});
