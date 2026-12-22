import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,Matrix4} from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {BUILDINGS,STYLES,SIZES,selection,GROUPS,palette,tallSelections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {roomPlacements} from '../../src/kinds/structure/production/architecture/custom-plan.js';
import {stackToStoreys} from '../../src/kinds/structure/production/architecture/floor-editing.js';
import {splitPlacements,buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {architectureMesh} from '../../src/kinds/structure/production/architecture/mesh.js';
import {material} from '../../src/kinds/structure/production/materials.js';
import {STRESS_MATERIALS} from '../../src/kinds/structure/advanced/stress-model.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';

const place=(type,position=[0,0,0],options={},style='modern',size='standard',rotation=0)=>
 ({...selection(type,style,size),options,position,rotation});
const world=r=>new Matrix4().compose(new Vector3(...r.center),new Quaternion(...r.rotation),new Vector3(1,1,1));
const obb=r=>new OBB(new Vector3(),new Vector3(...r.size).multiplyScalar(.5).addScalar(-1e-5)).applyMatrix4(world(r));
const fields=['panel','wire','pipe','valve','sprinkler','fuel','drain','deck','load','lamp'];
function verify(sections,inspect){
 const zones=new Map(),keys=new Map();
 for(const s of sections){
  const map=new Map(s.rows.map(r=>[r.id,r]));
  assert.ok(map.size<=96&&map.size===s.rows.length,s.id);
  for(const {id,source,region} of s.links){
   assert.ok(map.has(id));assert.ok(keys.get(region)?.has(source),source);
  }
  for(const r of s.rows)for(const support of r.supports)assert.ok(map.has(support));
  keys.set(s.id,map);
  for(const zone of s.utilityZones??[]){
   const {roles,...data}=zone;
   if(!zones.has(data.id))zones.set(data.id,{data,refs:{}});
   const z=zones.get(data.id);
   assert.deepEqual(data,z.data);
   for(const [role,list] of Object.entries(roles))for(const key of list){
    const r=map.get(key);assert.ok(r,role+' missing '+key);
    (z.refs[role]??=[]).push(r);
   }
  }
 }
 for(const {data,refs} of zones.values()){
  for(const name of fields)assert.ok(refs[name]?.length,data.id+' '+name);
  if(data.floor===0)for(const name of ['generator','supply','pump'])assert.equal(refs[name].length,1);
  assert.equal(material(refs.fuel[0].material).solver,'wood');
  assert.ok(refs.wire[0].supports.every(id=>!id.includes('panel')));
  assert.ok(refs.valve[0].supports.every(id=>!id.includes('pipe')));
  const deck=refs.deck[0];
  assert.ok(Math.abs(deck.center[1]+deck.size[1]/2-data.center[1])<1e-6);
 }
 if(inspect){
  const objects=sections.flatMap(s=>s.rows).map(r=>({r,box:obb(r)}));
  for(const {r,box} of objects)if(r.id.includes('svc_'))for(const other of objects){
   if(r!==other.r)assert.ok(!box.intersectsOBB(other.box),r.id+' collides with '+other.r.id);
  }
 }
 return zones;
}
test('V59 service wiring and hydraulics in every stock building keep local IDs and clear occupied volumes',()=>{
 let count=0;
 for(const [type,spec] of Object.entries(BUILDINGS))for(const style of Object.keys(STYLES)){
  const sections=splitPlacements([place(type,[0,0,0],{},style)]);
  const zones=verify(sections,style==='modern');count++;
  assert.equal(zones.size,type==='city_block'?4:spec[2]);
 }
 for(const s of tallSelections()){
  const sections=splitPlacements([place(s.type,[1,2,3],s.building,'modern','standard',90)]);
  const zones=verify(sections,true);count++;
  assert.equal(zones.size,s.storeys);
  const outer=sections.filter(section=>section.id.startsWith('p0_identity_'));
  assert.equal(outer.length,['hospital','hotel'].includes(s.type)?1:0);
  assert.equal(sections.length,s.storeys+1+outer.length);
  for(const group of outer){
   assert.ok(group.links.length>0);
   assert.equal(group.utilityZones.length,0);
   assert.ok(group.rows.every(row=>row.id.startsWith('arch_')));
  }
  for(const {data:z} of zones.values()){
   const [w,d]=BUILDINGS[s.type];assert.deepEqual(z.size,[d-.4,w-.4]);
   assert.equal(z.center[0],1);assert.equal(z.center[2],3);
  }
 }
 assert.equal(count,166);
 const layout=splitPlacements(Array.from({length:4},(_,i)=>place('city_block',[i*18,0,0])));
 const districts=verify(layout,true);
 assert.equal(districts.size,16);assert.equal(new Set([...districts.values()].map(z=>z.data.grid)).size,16);
 assert.ok(layout.length<=24);
});
test('V59 standalone devices serialize physical utility endpoints and bind to the correct drawn floor',async()=>{
 const cases=[...Object.keys(GROUPS.services).filter(k=>!k.includes('duct')),...Object.keys(GROUPS.appliances),
 'sink','bathroom_vanity','laundry_suite','shower_enclosure','floor_lamp','utility_room','fire_hydrant','pump_room','socket','streetlight'];
 for(const type of cases){
  const kit=await buildRegionalKit(selection(type),{legacy:false});
  const {utilityZones}=JSON.parse(new TextDecoder().decode(kit.files.get('manifest.json')));
  assert.equal(utilityZones.length,1,type);
  assert.ok(utilityZones[0].id==='local_0');
  for(const id of Object.values(utilityZones[0].roles).flat())assert.ok(kit.manifest.assets[id]?.states.intact,id);
 }
 const {entries}=stackToStoreys(roomPlacements([-3,-3],[3,3],0,'modern','brick',true,2.8),20);
 entries.push(place('electrical_panel',[1,54.4,0]),place('shutoff_valve',[-1,.2,0]),place('wiring_loom',[0,55,0]));
 const zones=splitPlacements(entries).flatMap(s=>s.utilityZones??[]);
 assert.equal(new Set(zones.map(z=>z.id)).size,20);
 assert.equal(zones.find(z=>z.roles.panel).floor,19);
 assert.equal(zones.find(z=>z.roles.valve).floor,0);
 assert.equal(zones.find(z=>z.roles.wire).floor,19);
});
test('V59 service bay solids accept runtime surface cuts at every scale',async()=>{
 const loader=new GLTFLoader();let count=0;
 for(const size of Object.keys(SIZES)){
  const [first]=splitPlacements([place('tower',[0,0,0],{floors:5},'modern',size,90)]);
  for(const r of first.rows.filter(r=>r.id.includes('svc_'))){
   const {bytes}=architectureMesh(r,palette('modern',r.material)),kind=material(r.material).solver;
   const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
   const parts=[];
   scene.traverse(o=>{if(o.isMesh){parts.push(o.geometry.toNonIndexed());o.geometry.dispose();o.material.dispose()}});
   const g=mergeGeometries(parts,true);parts.forEach(x=>x.dispose());g.computeBoundingBox();
   const box=g.boundingBox,sz=box.getSize(new Vector3()).toArray(),axis=sz.indexOf(Math.min(...sz));
   const hit=box.getCenter(new Vector3()).setComponent(axis,box.max.getComponent(axis)),matrix=world(r);
   hit.applyMatrix4(matrix);
   const normal=new Vector3().setComponent(axis,1).transformDirection(matrix);
   const result=fractureGeometry(g,{hit,matrix,normal,kind,count:STRESS_MATERIALS[kind].shards,budget:1500,seed:42});
   g.dispose();assert.ok(result&&result.fragments.length>=2&&result.triangles<=1500,r.id+' '+size);
   result.fragments.forEach(f=>f.geometry.dispose());count++;
  }
 }
 assert.equal(count,33);
});
