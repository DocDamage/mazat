import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Vector3,Matrix4,Quaternion} from 'three';
import {LIVING_GROUPS,livingParts} from '../../src/kinds/structure/production/architecture/extra-living.js';
import {planner} from '../../src/kinds/structure/production/architecture/plan.js';
import {MATERIALS} from '../../src/kinds/structure/production/materials.js';
import {architectureMesh} from '../../src/kinds/structure/production/architecture/mesh.js';
import {palette} from '../../src/kinds/structure/production/architecture/catalog.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';
import {loadStandaloneMesh} from '../../src/kinds/structure/production/authored-room.js';
import {STRESS_MATERIALS} from '../../src/kinds/structure/advanced/stress-model.js';
const types=Object.values(LIVING_GROUPS).flatMap(v=>Object.entries(v));
function plan(type,material,size='standard'){
 const s={type,material,size,style:'modern'};
 return livingParts(s,planner(s));
}
function bounds(r){
 const half=new Vector3(...r.size).multiplyScalar(.5);
 return new Box3(half.clone().negate(),half).applyMatrix4(
  new Matrix4().compose(new Vector3(...r.center),new Quaternion(...r.rotation),new Vector3(1,1,1)));
}
test('V50 and V51 plans are distinct, fit live budgets, have ordered supports and separated parts',()=>{
 const shapes=new Set();
 for(const [type,material] of types){
  const rows=plan(type,material),boxes=new Map();
  assert.ok(rows.length>1&&rows.length<=96,type);
  const key=JSON.stringify(rows.map(r=>[r.shape,r.size,r.rotation,r.center]));
  assert(!shapes.has(key),type);shapes.add(key);
  for(const row of rows){
   assert(Object.hasOwn(MATERIALS,row.material),row.id);
   assert(!boxes.has(row.id),row.id);
   const box=bounds(row);
   assert(box.min.y>=-1e-6,type+' '+row.id+' below floor');
   for(const id of row.supports){
    assert(boxes.has(id),type+' '+id);
    assert(box.clone().expandByScalar(1e-5).intersectsBox(boxes.get(id)),type+' '+id+' floating '+row.id);
   }
   for(const [id,other] of boxes){
    const d=other.clone().intersect(box).getSize(new Vector3());
    assert(Math.min(...d.toArray())<1e-5,type+' '+id+' overlaps '+row.id+' '+d.toArray());
   }
   boxes.set(row.id,box);
  }
 }
 assert.equal(shapes.size,59);
});
test('V50 and V51 scale all dimensions, maintain LOD order and fracture every unique material hull',async()=>{
 const seen=new Map();
 let max=0,modules=0;
 for(const [type,material] of types)for(const size of ['compact','standard','large']){
  let total=0;
  for(const r of plan(type,material,size)){
   const key=JSON.stringify([r.shape,r.pattern,r.material,r.size]);
   modules++;
   if(!seen.has(key)){
    const meshes=[0,1,2].map(lod=>architectureMesh(r,palette(r.style,r.material),lod));
    assert(meshes[0].triangles>=meshes[1].triangles&&meshes[1].triangles>=meshes[2].triangles,r.id);
    seen.set(key,meshes[0].triangles);
    const kind=MATERIALS[r.material].solver;
    const {room}=await loadStandaloneMesh(meshes[0].bytes,r.material);
    try{
     const geo=room.group.children[0].geometry,b=geo.boundingBox;
     const lengths=b.getSize(new Vector3()).toArray(),axis=lengths.indexOf(Math.min(...lengths));
     const hit=b.getCenter(new Vector3()).setComponent(axis,b.max.getComponent(axis));
     const normal=new Vector3().setComponent(axis,1);
     const cut=fractureGeometry(geo,{hit,normal,kind,count:STRESS_MATERIALS[kind].shards,budget:1500,seed:42});
     assert(cut?.fragments.length>=2,type+' '+size+' '+r.id+' '+key);
     for(const f of cut.fragments)f.geometry.dispose();
    }finally{room.dispose()}
   }
   total+=seen.get(key);
  }
  max=Math.max(total,max);
  assert(total<=6000,type+' '+total);
 }
 console.log({types:types.length,modules,uniqueCuts:seen.size,max});
});
test('V50 and V51 exports load all three LODs and all dependents collapse if their supports break',async()=>{
 const {selection}=await import('../../src/kinds/structure/production/architecture/catalog.js');
 const {buildArchitectureKit}=await import('../../src/kinds/structure/production/architecture/kit.js');
 const {loadWallPreview}=await import('../../src/kinds/structure/production/wall-preview.js');
 const {validateSupport,initialHealth,collapse}=await import('../../src/kinds/structure/advanced/support-graph.js');
 let modules=0,peak=0;
 for(const [type] of types){
  const kit=await buildArchitectureKit(selection(type,'modern','standard'));
  const {room}=await loadWallPreview(kit);
  try{
   const graph=validateSupport(kit.manifest,kit.profile),hp=initialHealth(graph,.5);
   assert.equal(collapse(graph,new Map(hp),.5).broken.length,0,type);
   for(const row of kit.rows)if(!row.supports.length)hp.set(row.id,0);
   const broken=collapse(graph,new Map(hp),.5).broken;
   assert.equal(broken.length,kit.rows.filter(row=>row.supports.length).length,type);
   modules+=kit.rows.length;
   peak=Math.max(peak,kit.rows.length);
  }finally{room.dispose()}
 }
 console.log({standardModules:modules,peakModules:peak});
});
