import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Vector3} from 'three';
import {planner} from '../../src/kinds/structure/production/architecture/plan.js';
import {INFRA_GROUPS,infraParts} from '../../src/kinds/structure/production/architecture/extra-infra.js';
import {ArchitectureMechanisms,motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {MATERIALS} from '../../src/kinds/structure/production/materials.js';
const items=Object.assign({},...Object.values(INFRA_GROUPS));
function rows(type,size='standard'){
  const s={type,size,style:'modern',material:items[type]};
  return infraParts(s,planner(s));
}
test('V54–56 all 52 infrastructure kits are unique, scale consistently, and have valid support roots',()=>{
  const shapes=new Set();
  assert.equal(Object.keys(items).length,52);
  for(const name of Object.keys(items)){
    const original=rows(name);
    shapes.add(JSON.stringify(original.map(r=>[r.size,r.center,r.rotation])));
    for(const [size,scale] of [['standard',1],['compact',.75],['large',1.35]]){
      const parts=rows(name,size),rooted=new Set();
      assert.ok(parts.length<=96 && parts.length>=2,name);
      for(const [i,p] of parts.entries()){
        assert.ok(Object.hasOwn(MATERIALS,p.material),name+'/'+p.id);
        assert.ok(Math.abs(1-Math.hypot(...p.rotation))<1e-6);
        assert.ok(p.size.every(v=>v>.015&&Number.isFinite(v)));
        if(p.tint)assert.match(p.tint,/^#[0-9a-f]{6}$/i);
        for(const key of ['center','size'])p[key].forEach((v,k)=>assert.ok(Math.abs(original[i][key][k]*scale-v)<1e-6));
      }
      for(let pass=0;pass<parts.length;pass++)for(const r of parts)if(r.supports.every(id=>rooted.has(id)))rooted.add(r.id);
      assert.equal(rooted.size,parts.length,name);
    }
  }
  assert.equal(shapes.size,52);
});
test('V54–56 moving parts use bounded updates and stop on broken linkages',()=>{
  let groups=0;
  for(const name of Object.keys(items)){
    const parts=rows(name),motors=parts.filter(r=>r.motion).map(r=>({id:r.id,...r.motion}));
    if(!motors.length)continue;
    const meshes=new Map(parts.map(p=>{
      const mesh=new Mesh();mesh.position.fromArray(p.center);mesh.quaternion.fromArray(p.rotation);return [p.id,mesh];
    }));
    const driver=new ArchitectureMechanisms(motors,meshes);
    for(const g of driver.order){
      const hp=new Map(parts.map(p=>[p.id,100]));
      groups++;
      assert.ok(g.members.length<=10);
      const id=g.members[0].id;assert.ok(driver.toggle(id));
      const advance=()=>assert.ok(driver.tick(.05,hp,()=>{},10)<=10);
      for(let i=0;i<32;i++)advance();
      assert.equal(g.value,1,name);
      hp.set(id,0);driver.toggle(id);advance();
      assert.equal(g.value,1);assert.equal(g.reason,'Broken linkage');
      hp.set(id,100);for(let i=0;i<32;i++)advance();assert.equal(g.value,0);
    }
  }
  assert.ok(groups>=16);
});
test('V55 access modules have a walkable opening after the lid swings clear',()=>{
  for(const type of ['manhole_cover','access_hatch']){
    const parts=rows(type),lid=parts.find(r=>r.id==='lid');
    const pose=motionPose(lid.motion,lid.center,lid.rotation,1);
    assert.ok(pose.position.y>.72&&pose.position.z<-.52);
    for(const r of parts.filter(r=>!r.motion))assert.ok(new Vector3(...r.center).length()>.52);
  }
});
