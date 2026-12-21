import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,Matrix4,Object3D} from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {buildingPlan} from '../../src/kinds/structure/production/architecture/building.js';
import {prefabExtras} from '../../src/kinds/structure/production/architecture/prefab-regions.js';
import {BUILDINGS,STYLES,selection,SIZES} from '../../src/kinds/structure/production/architecture/catalog.js';
import {ArchitectureMechanisms,motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {validateSupport,initialHealth,collapse} from '../../src/kinds/structure/advanced/support-graph.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const plans=(s,options={})=>{
 const base=buildingPlan(s,options);
 return {base,regions:prefabExtras(s,options,base)};
};
function box(r,pose){
 const c=new Vector3(...(pose?.position.toArray()??r.center));
 const q=new Quaternion(...(pose?.quaternion.toArray()??r.rotation));
 return new OBB(new Vector3(),new Vector3(...r.size).multiplyScalar(.5).addScalar(-1e-5))
  .applyMatrix4(new Matrix4().compose(c,q,new Vector3(1,1,1)));
}
const names=Object.keys(BUILDINGS);
test('V58 all 162 building variants include working entries and bounded, supported, furnished regions',()=>{
 let count=0,extraCount=0,parts=0,doors=0,lifts=0,maxTotal=0;
 for(const type of names)for(const style of Object.keys(STYLES)){
  const s=selection(type,style),{base,regions}=plans(s);
  assert.ok(base.length<=96&&regions.length>0&&regions.length<=3);
  const full=new Set(base.map(r=>r.id));
  const moving=base.filter(r=>r.motion);
  const entrances=type==='city_block'?4:1;
  assert.equal(moving.length,entrances*2);
  assert.equal(new Set(moving.map(r=>r.motion.group)).size,entrances);
  assert.equal(regions.some(r=>r.id==='lift'),BUILDINGS[type][2]>1);
  if(BUILDINGS[type][2]>1)lifts++;
  assert.ok(regions.some(g=>g.rows.some(r=>r.id.includes('display_face'))));
  let total=base.length;
  for(const {id,rows,links} of regions){
   assert.ok(rows.length>0&&rows.length<=96,id);
   const local=new Set(rows.map(r=>r.id));
   assert.equal(local.size,rows.length);
   const roots=rows.filter(r=>r.supports.length===0).map(r=>r.id).sort();
   assert.deepEqual(links.map(l=>l.id).sort(),roots);
   for(const link of links)assert.ok(full.has(link.source),link.source);
   for(const row of rows)assert.ok(row.supports.every(parent=>local.has(parent)),row.id);
   total+=rows.length;extraCount++;
  }
  maxTotal=Math.max(maxTotal,total);count++;parts+=total;doors+=entrances;
 }
 assert.equal(count,162);assert.equal(doors,189);
 console.log({count,extraCount,parts,maxTotal,doors,lifts});
});
test('V58 regional fitouts, passage to each landing, and swept entrance leaves avoid structural intrusions',()=>{
 for(const type of names){
  const {base,regions}=plans(selection(type));
  const groups=[base,...regions.map(r=>r.rows)];
  const staticBoxes=[];
  for(const rows of groups){
   const next=rows.map(r=>({id:r.id,bounds:box(r),moving:!!r.motion}));
   for(const r of next)for(const prior of staticBoxes){
    assert.ok(!r.bounds.intersectsOBB(prior.bounds),type+' intersection '+r.id+'/'+prior.id);
   }
   staticBoxes.push(...next);
  }
  for(const leaf of base.filter(r=>r.motion)){
   for(let k=0;k<=12;k++){
    const posed=box(leaf,motionPose(leaf.motion,leaf.center,leaf.rotation,k/12));
    for(const item of staticBoxes)if(!item.moving)
     assert.ok(!posed.intersectsOBB(item.bounds),type+' '+leaf.id+' sweep hits '+item.id);
   }
  }
  const [w,d,n]=BUILDINGS[type];
  if(n>1)for(let level=0;level<n;level++){
   const path=new OBB(new Vector3(0,.3+level*2.8+1,-d/2+.1),new Vector3(.51,.99,1.2));
   for(const item of staticBoxes)assert.ok(!path.intersectsOBB(item.bounds),type+' blocked landing '+item.id);
  }
 }
});
test('V58 lift calls run to every landing in two- to four-storey variants at all three scales',()=>{
 for(const floors of [2,3,4])for(const [size,scale] of Object.entries(SIZES)){
  const s=selection('hotel','modern',size),options={floors,width:12,depth:10};
  const {regions}=plans(s,options);
  const {rows}=regions.find(r=>r.id==='lift');
  const meshes=new Map(rows.map(r=>{const obj=new Object3D();obj.position.fromArray(r.center);obj.quaternion.fromArray(r.rotation);return [r.id,obj]}));
  const health=new Map(rows.map(r=>[r.id,100]));
  const motions=rows.filter(r=>r.motion).map(r=>({id:r.id,...r.motion}));
  const motor=new ArchitectureMechanisms(motions,meshes),deck=rows.find(r=>r.id==='floor');
  const move=(id,pose)=>meshes.get(id).position.copy(pose.position);
  for(let stop=0;stop<floors;stop++){
   assert.equal(motor.toggle('call'+stop),true);
   for(let i=0;i<330;i++)assert.ok(motor.tick(1/30,health,move,10)<=10);
   const landing=rows.find(r=>r.id==='landing'+stop);
   close(landing.center[1]+landing.size[1]/2,(.3+stop*2.8)*scale);
   close(landing.center[2]+landing.size[2]/2,-options.depth*scale/2);
   close(meshes.get('floor').position.y+deck.size[1]*.5,landing.center[1]+landing.size[1]/2);
   close(motor.groups.get('landing_'+stop).value,1);
  }
 }
});
test('V58 exported regional structures support intact loads and fail on loss of imported supports',async()=>{
 for(const type of names){
  const s=selection(type),{regions}=plans(s);
  for(const region of regions){
   const k=await buildArchitectureKit(s,{sectionRows:region.rows,legacy:false,lods:false});
   const graph=validateSupport(k.manifest,k.profile),hp=initialHealth(graph,.5);
   assert.equal(collapse(graph,hp,.5).broken.length,0);
   for(const link of region.links)hp.set(link.id,0);
   collapse(graph,hp,.5);
   assert.ok([...hp.values()].every(n=>n===0),type+'/'+region.id);
  }
 }
});
