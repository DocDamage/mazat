import test from 'node:test';
import assert from 'node:assert/strict';
import {duplicateFloor,removePlacement} from '../../src/kinds/structure/production/architecture/floor-editing.js';
import {roomPlacements} from '../../src/kinds/structure/production/architecture/custom-plan.js';
import {buildArchitectureKit,compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';

const room = (y=0,roof=true) => roomPlacements([-3,-4],[3,4],y,'modern','brick',roof,3);
const elevations = (entries,type) => entries.filter(e=>e.type===type).map(e=>e.position[1]);
function roundtrip(entries) {
  const saved = JSON.stringify({version:1,kind:'mazat-architecture-prefab',entries});
  const loaded = JSON.parse(saved).entries;
  assert.deepEqual(compositionRows(loaded),compositionRows(entries));
  return loaded;
}

test('V46 repeated floor duplication keeps one deck at each boundary and a single top roof',async()=>{
  let entries=room(),y=.2;
  for(let n=2;n<=4;n++){
    // A wall selection uses the slab top, not the bottom of the current floor.
    const old=structuredClone(entries);
    const next=duplicateFloor(entries,y);
    assert.deepEqual(entries,old);
    entries=roundtrip(next.entries);y=next.elevation;
    assert.equal(y,(n-1)*3);
    assert.deepEqual(elevations(entries,'floor_panel'),Array.from({length:n},(_,i)=>i*3));
    assert.deepEqual(elevations(entries,'roof_panel'),[n*3]);
    assert.equal(elevations(entries,'wall_segment').length,4*n);
    const rows=compositionRows(entries);
    for(const row of rows.filter(r=>r.id.endsWith('_panel')&&r.center[1]>1)){
      assert.ok(row.supports.length,'Each upper panel rests on walls');
      assert.ok(row.supports.every(id=>rows.find(r=>r.id===id).center[1]<row.center[1]));
    }
  }
  const built=await buildArchitectureKit(selection('house'),{composition:entries,legacy:false});
  assert.equal(built.profile.nodes.filter(n=>n.foundation).length,1);
  assert.throws(()=>duplicateFloor(entries,y),/24-placement limit/);
  assert.throws(()=>duplicateFloor(entries,0),/occupied/);
});

test('V46 duplicated rooms preserve explicit wall, roof and external support references',()=>{
  const entries=room(3);
  entries[1].supports=[0];
  entries[5].supports=[1,3];
  const upper=duplicateFloor(entries,6);
  assert.equal(upper.elevation,6);
  const loaded=roundtrip(upper.entries);
  assert.deepEqual(loaded[1].supports,[0]);
  assert.deepEqual(loaded[6].supports,[5]);
  assert.deepEqual(loaded[10].supports,[6,8]);
  const support=[{...selection('column'),position:[0,0,0],rotation:0}];
  const lower=room(3,false);
  lower[1].supports=[0,1];
  const open=duplicateFloor([...support,...lower],3);
  assert.deepEqual(open.entries[7].supports,[0,6]);
  assert.deepEqual(elevations(open.entries,'roof_panel'),[]);
  roundtrip(open.entries);
});

test('V46 deleting an unrelated placement remaps explicit supports, deleting the support is rejected',()=>{
  const entries=[0,3,6,9].map(x=>({...selection('slab'),position:[x,0,0],rotation:0}));
  entries[3].supports=[1];
  const next=roundtrip(removePlacement(entries,0));
  assert.deepEqual(next[2].supports,[0]);
  assert.equal(next[next[2].supports[0]].position[0],3);
  assert.deepEqual(compositionRows(next).find(r=>r.id.startsWith('p2_')).supports,['p0_slab']);
  assert.deepEqual(entries[3].supports,[1]);
  assert.throws(()=>removePlacement(next,0),/supports another placement/);
  assert.deepEqual(next[2].supports,[0]);
});

test('V46 copying two adjacent rooms preserves their separate support IDs and roof footprints',()=>{
  const entries=[...room(),...roomPlacements([3,-4],[9,4],0,'modern','wood',true,3)];
  entries[7].supports=[6];entries[11].supports=[7];
  const next=roundtrip(duplicateFloor(entries,0).entries);
  assert.equal(next.length,22);
  assert.deepEqual(next.filter(e=>e.type==='roof_panel').map(e=>e.position),[[0,6,0],[6,6,0]]);
  assert.deepEqual(next[6].supports,[5]);
  assert.deepEqual(next[16].supports,[15]);
  assert.deepEqual(next[21].supports,[16]);
});
