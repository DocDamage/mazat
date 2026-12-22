import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readGlb,packGlb} from '../../src/kinds/structure/static-container.js';
import {loadStandaloneMesh} from '../../src/kinds/structure/production/authored-room.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {ArchitectureMechanisms} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {regionalLoader} from '../../src/kinds/structure/production/architecture/region-runtime.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal,compile} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {ordered,dispatch,committedBatch} from '../../src/kinds/structure/production/architecture/skin/contract.js';
import {profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {assignLots,lotKey} from '../../src/kinds/structure/production/architecture/skin/lots.js';
import {townModel,townTile,loadTown} from '../../src/kinds/structure/production/architecture/town.js';
import {readSource} from '../kinds/skin-input.mjs';
import {batch} from '../kinds/skin-buildings.mjs';
const stock=await buildArchitectureKit(selection('house','modern'),{legacy:false});
const bytes=stock.files.get('current.glb'),scan=await analyze(bytes);
const review=region=>({...proposal(scan,'house_93',region),owner:'Original MAZAT procedural architecture',
 license:'CC0-1.0',approved:true,replaceOpenings:true});
function change(fn){
 const {doc,binary}=readGlb(bytes);fn(doc);return packGlb(doc,[binary],binary.length);
}
async function temp(t){
 const d=await mkdtemp(join(tmpdir(),'mazat-skin-'));
 t.after(()=>rm(d,{recursive:true,force:true}));return d;
}
test('standalone remains bounded while intake understands the 93-piece scene',async()=>{
 await assert.rejects(loadStandaloneMesh(bytes),/triangle budget/);
 assert.equal(stock.rows.length,93);assert.equal(scan.triangles,4916);
 assert.deepEqual(scan.suggestion.outline,[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]]);
 assert.equal(scan.suggestion.front,2);assert.equal(scan.suggestion.floors,2);
 assert.equal(scan.confidence.openings,'review');
 assert(scan.notes.some(x=>x.includes('Dominant base')));
 const moved=await analyze(change(d=>{
  const scene=d.scenes[0];scene.nodes=[d.nodes.push({children:scene.nodes,translation:[8,2,1],scale:[-1,1,1]})-1];
 }));
 assert.deepEqual(moved.suggestion.origin,[8,2,1]);assert(moved.source.nodes[0].mirrored);
});
test('invalid inputs, unapproved work and stale reviews stop before compilation',async()=>{
 await assert.rejects(analyze(bytes.slice(1)),/GLB/);
 await assert.rejects(analyze(change(d=>d.nodes[0].skin=0)),/rigged/);
 await assert.rejects(analyze(change(d=>d.nodes[0].children=[0])),/repeated/);
 await assert.rejects(analyze(change(d=>d.meshes[0].primitives[0].targets=[{}])),/bake/);
 await assert.rejects(generate(scan,proposal(scan,'unit_a','colonial')),/Review footprint/);
 await assert.rejects(generate(scan,{...review('colonial'),sourceHash:'wrong'}),/Stale/);
 await assert.rejects(generate(scan,{...review('colonial'),front:200}),/Front/);
});
test('regional profiles compile into bounded live kits, with a separate medieval prototype',async()=>{
 assert.equal(new Set(profileIds).size,37);
 const hashes=new Set();
 for(const id of profileIds){
  const {kit,map}=await generate(scan,review(id));
  assert(kit.rows.length<=96&&kit.triangles[0]<=20000,id);
  assert.equal(map.actions.length,1,id);
  assert(kit.rows.some(r=>r.id.endsWith('_flight0')),id);
  assert(kit.rows.some(r=>r.id.endsWith('_entrance_ramp')),id);
  assert.equal(kit.asset.license.license,'LicenseRef-ReviewInputs');
  const model=k=>readGlb(kit.files.get(k)).doc.materials.map(m=>m.pbrMetallicRoughness.baseColorFactor);
  assert.deepEqual(model('preview.glb'),model('current.glb'),id);
  hashes.add(kit.manifest.current.sha256);
 }
 assert.equal(hashes.size,37);
});
test('same review yields same GLB. Presentation leaves identities and doors intact',async()=>{
 const {kit,map}=await generate(scan,review('colonial'));
 const other=await generate(scan,review('colonial'));
 assert.deepEqual(kit.files.get('current.glb'),other.kit.files.get('current.glb'));
 assert.equal(map.revision,other.map.revision);
 assert.notEqual(map.revision,(await generate(scan,review('craftsman'))).map.revision);
 kit.skinPreview=true;
 const {room}=await regionalLoader(kit)();
 try{
  const meshes=new Map(room.group.children.map(m=>[m.name,m]));
  const mechanisms=new ArchitectureMechanisms(kit.manifest.mechanisms,meshes);
  const {logical}=map.actions[0],piece=map.pieces.find(r=>r.logical===logical);
  const health=new Map([[piece.runtime,100]]),worlds=new Map([['main',{mechanisms,health}]]);
  const press=(revision,clear)=>dispatch(map,revision,worlds,logical,()=>clear);
  assert(!press('stale',true));assert(!press(map.revision,false));
  assert(press(map.revision,true));assert(!press(map.revision,true));
  assert(!dispatch({...map,actions:map.actions.concat(map.actions)},map.revision,worlds,logical,()=>true));
  assert.equal(committedBatch(map,map.revision,[{logical,health:50,maximum:100}])[0].normalizedHealth,.5);
  assert.throws(()=>committedBatch(map,map.revision,[{logical,health:NaN,maximum:100}]));
 }finally{room.dispose()}
});
test('placement reorder is stable. New slots keep logical IDs. Reject cycles and duplicates',async()=>{
 const entry=(uid,x)=>({...selection('slab'),uid,position:[x,0,0],rotation:0});
 const a=entry('east',10),b=entry('west',0);
 const first=await compile([a,b]),second=await compile([b,a]);
 assert.deepEqual(first.map,second.map);
 const third=await compile([entry('annex',20),b,a]);
 for(const p of first.map.pieces)assert(third.map.pieces.some(q=>q.logical===p.logical&&q.runtime!==p.runtime));
 assert.throws(()=>ordered([a,a]),/duplicate/);
 assert.throws(()=>ordered([{...a,parents:['west']},{...b,parents:['east']}]),/cyclic/);
 assert.deepEqual(ordered([{...a,parents:['west']},b])[1].supports,[0]);
});
test('mapped lots are immutable and stale approvals are refused',async()=>{
 const id='niagara_on_the_lake',m=townModel(id,await loadTown(id),1);
 const h=m.houses.find(h=>h.options.floors===1&&h.outline.length===4&&h.kind!=='shed');
 const job={key:lotKey(h),outline:h.outline,uid:'east',region:'colonial',approved:true,seed:1};
 const other=assignLots(m,[job]);assert(!h.skinEntry);
 const tile=townTile(other,...h.c.map(x=>Math.floor(x/64)));
 assert(tile.entries.some(e=>e.uid==='east'));
 assert.throws(()=>assignLots(m,[{...job,outline:[]}]),/changed/);
 assert.throws(()=>assignLots(m,[job,job]),/unapproved/);
});
test('external glTF is local, repacks and rejects traversal',async t=>{
 const d=await temp(t),p=join(d,'model.gltf'),{doc,binary}=readGlb(bytes);
 doc.buffers[0].uri='mesh.bin';await writeFile(join(d,'mesh.bin'),binary);
 await writeFile(p,JSON.stringify(doc));
 assert.equal((await analyze((await readSource(p)).bytes)).triangles,4916);
 doc.buffers[0].uri='../missing.bin';await writeFile(p,JSON.stringify(doc));
 await assert.rejects(readSource(p));
});
test('batch retains original and good outputs, resumes, rejects bad cache and stale sources',async t=>{
 const d=await temp(t),source='house.glb',path=join(d,source),out=join(d,'out'),plan=join(d,'plan.json');
 await writeFile(path,bytes);const {dependencies}=await readSource(path);
 const job={source,dependencies,review:review('colonial')};
 await writeFile(plan,JSON.stringify({version:1,jobs:[job,job,{...job,review:{...review('craftsman'),approved:false}}]}));
 const a=await batch(plan,out);assert.deepEqual(a.map(r=>r.status),['built','failed','failed']);
 assert.deepEqual(new Uint8Array(await readFile(path)),bytes);
 assert.equal((await batch(plan,out))[0].status,'reused');
 await writeFile(join(out,a[0].key,'skin.json'),'corrupt');
 assert.match((await batch(plan,out))[0].message,/damaged/);
 await writeFile(path,change(d=>d.asset.generator='changed'));
 assert.match((await batch(plan,out))[0].message,/Source changed/);
});
test('export-town CLI writes stable bindings for an explicitly approved lot',async t=>{
 const {execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const {fileURLToPath}=await import('node:url');
 const dir=await temp(t),output=join(dir,'demo'),path=join(dir,'approved.json');
 const id='niagara_on_the_lake',m=townModel(id,await loadTown(id),1);
 const h=m.houses.find(h=>h.options.floors===1&&h.outline.length===4&&h.kind!=='shed');
 const [x,z]=h.c.map(n=>Math.floor(n/64)),area=[x,z,x,z].join(',');
 await writeFile(path,JSON.stringify([{key:lotKey(h),uid:'lot_first',outline:h.outline,approved:true,
  region:'colonial',seed:h.options.seed}]));
 await promisify(execFile)(process.execPath,[fileURLToPath(new URL('../kinds/export-town.mjs',import.meta.url)),
  id,output,'--area',area,'--lots',path]);
 const base=join(output,'town','tiles','t_'+x+'_'+z);
 const meta=JSON.parse(await readFile(join(base,'tile.json')));
 assert(meta.bindings.length>0);
 assert(meta.bindings.every(b=>b.logical.startsWith('lot_first/base/')));
 assert.equal(new Set(meta.bindings.map(b=>b.logical)).size,meta.bindings.length);
});
