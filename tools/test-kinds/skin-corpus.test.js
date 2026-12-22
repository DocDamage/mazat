import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal,preserving} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {openingOverlay} from '../../src/kinds/structure/production/architecture/skin/openings.js';
import {corpus} from '../kinds/skin-corpus.mjs';
import {readSource} from '../kinds/skin-input.mjs';
import {batch} from '../kinds/skin-buildings.mjs';
const rights={owner:'MAZAT procedural corpus',license:'CC0-1.0'};
const sign=async(scan,r)=>({...r,...rights,approved:true,preserveOpenings:true,openingOverlay:(await openingOverlay(scan,r)).revision});
test('twelve different sources are accepted, corrected or refused as expected',async t=>{
 const d=await mkdtemp(join(tmpdir(),'mazat-corpus-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const cases=corpus(),jobs=[],originals=new Map();
 assert.equal(cases.length,12);
 for(const c of cases){
  await mkdir(join(d,c.id));
  const source=c.id+'/'+(c.gltf?'model.gltf':'model.glb'),path=join(d,source);
  for(const [name,data] of Object.entries(c.files??{}))await writeFile(join(d,c.id,name),data);
  await writeFile(path,c.gltf?JSON.stringify(c.gltf):c.bytes);
  const {bytes,dependencies}=await readSource(path),scan=await analyze(bytes);
  originals.set(source,dependencies);
  if(c.materials)assert.equal(scan.source.materials.length,c.materials,c.id);
  if(c.origin)assert.deepEqual(scan.suggestion.origin,c.origin,c.id);
  if(c.front!==undefined)assert.equal(scan.suggestion.front,c.front,c.id);
  const first=proposal(scan,c.id,'colonial');
  if(!first.outline){
   assert.match(scan.notes.join(' '),c.why,c.id);assert.equal(scan.openings.length,0,c.id);
   await assert.rejects(generate(scan,{...first,...rights,approved:true,replaceOpenings:true}),c.id);
   if(c.expect==='refuse')continue;
  }
  let review=first.outline?preserving(scan,first):first;
  if(first.outline)assert.equal(review.openings.length,c.openings,c.id);
  if(c.expect==='correct'){
   if(first.outline)await assert.rejects(generate(scan,await sign(scan,review)),c.why,c.id);
   review=c.fix(review);
  }else assert.equal(c.expect,'accept',c.id);
  jobs.push({source,dependencies,review:await sign(scan,review)});
 }
 assert.equal(jobs.length,10);
 const plan=join(d,'plan.json');
 await writeFile(plan,JSON.stringify({version:1,jobs}));
 const built=await batch(plan,join(d,'out'));
 assert.deepEqual(built.filter(r=>r.status!=='built'),[]);
 assert(built.every(r=>r.warnings===0));
 assert((await batch(plan,join(d,'out'))).every(r=>r.status==='reused'));
 for(const [source,dependencies] of originals)assert.deepEqual((await readSource(join(d,source))).dependencies,dependencies);
 // Genuine interruption, resume and an independent clean rebuild.
 await promisify(execFile)(process.execPath,[fileURLToPath(new URL('../kinds/skin-recovery.mjs',import.meta.url)),plan,join(d,'recovery')]);
 assert(JSON.parse(await readFile(join(d,'recovery','recovery.json'),'utf8')));
});
test('a missing sidecar image stops intake',async t=>{
 const d=await mkdtemp(join(tmpdir(),'mazat-corpus-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const c=corpus().find(c=>c.gltf);
 await writeFile(join(d,'mesh.bin'),c.files['mesh.bin']);await writeFile(join(d,'model.gltf'),JSON.stringify(c.gltf));
 await assert.rejects(readSource(join(d,'model.gltf')),/ENOENT/);
});
