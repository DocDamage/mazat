import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {packGlb,readGlb} from '../../src/kinds/structure/static-container.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {proposal} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {batch} from './skin-buildings.mjs';
import {readSource} from './skin-input.mjs';
const base=resolve(process.argv[2]||'skin-stress'),out=join(base,'kits'),plan=join(base,'jobs.json');
const count=Number(process.argv[3]||200);
assert(Number.isInteger(count)&&count>=3&&count<=1000);
await mkdir(base);
const house=await buildArchitectureKit(selection('house','modern'),{legacy:false});
const {doc,binary}=readGlb(house.files.get('current.glb'));
const scene=doc.scenes[doc.scene??0];
scene.nodes=[doc.nodes.push({children:scene.nodes})-1];
const jobs=[];
for(let i=0;i<count;i++){
 const uid='test_'+i,source=uid+'.glb';
 doc.nodes.at(-1).translation=[i*20,0,0];
 await writeFile(join(base,source),packGlb(doc,[binary],binary.length));
 const {bytes,dependencies}=await readSource(join(base,source));
 const scan=await analyze(bytes),region=['colonial','craftsman','medieval_european'][i%3];
 assert.equal(scan.suggestion.origin[0],20*i);
 assert.equal(scan.suggestion.front,2);
 const review={...proposal(scan,uid,region),owner:'Original MAZAT procedural architecture',
  license:'CC0-1.0',replaceOpenings:true,approved:true};
 jobs.push({source,dependencies,review});
}
const save=jobs=>writeFile(plan,JSON.stringify({version:1,jobs}));
await save(jobs.slice(0,2));
const first=await batch(plan,out);
assert(first.every(r=>r.status==='built'));
await save(jobs);
const second=await batch(plan,out);
assert.equal(second.filter(r=>r.status==='reused').length,2);
assert.equal(second.filter(r=>r.status==='built').length,count-2);
const again=await batch(plan,out);
assert(again.every(r=>r.status==='reused'));
assert.deepEqual(second.map(r=>r.key),again.map(r=>r.key));
assert.equal(new Set(again.map(r=>r.key)).size,count);
const receipt=JSON.parse(await readFile(join(out,again[0].key,'receipt.json'),'utf8'));
console.log('PASS',count,'translated house sources. Resume and replay verified.',
 'Peak sampled RSS',Math.max(...[...first,...second,...again].map(r=>r.rss)),'first kit files',receipt.files.length);
