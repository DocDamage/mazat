// Export every Niagara tile. Four non-overlapping strips limit peak memory.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve,join} from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {pigment} from '../../src/kinds/structure/production/architecture/skin/finish/district.js';
const root=resolve(process.argv[2]||'district-all'),run=promisify(execFile);
const script=name=>fileURLToPath(new URL(name,import.meta.url));
const json=async f=>JSON.parse(await readFile(f,'utf8'));
await mkdir(root);
const counts=await Promise.all([[0,6],[7,12],[13,18],[19,25]].map(async([start,end])=>{
 const out=join(root,'strip-'+start),area=[0,start,32,end].join(',');
 const {stdout}=await run(process.execPath,[script('export-town.mjs'),'niagara_on_the_lake',out,'--area',area,'--district']);
 console.log(stdout.trim().split('\n').at(-1));
 const result=await run(process.execPath,[script('check-town-assets.mjs'),out]);
 const counts=JSON.parse(result.stdout.split('MAZAT TOWN ASSETS VERIFIED ')[1]);
 const town=await json(join(out,'town/town.json'));
 let surfaces=0,maps=0;
 for(const tile of town.tiles){
  const folder=join(out,'town',tile.path),spec=await json(join(folder,'regions.json')),seen=new Set();
  for(const r of spec.regions){
   const base=join(folder,r.path);
   const m=await json(join(base,'manifest.json')),d=await json(join(base,'district.json'));
   assert.equal(d.kitRevision,m.kitRevision);
   assert.equal(Object.keys(d.pieces).length,m.pieces.length);
   for(const p of m.pieces){
    const key=d.pieces[p.pieceId];surfaces++;
    if(seen.has(key))continue;
    const bytes=Buffer.from(pigment(key).png);
    assert.ok(bytes.equals(await readFile(join(folder,'district',key+'.png'))),tile.id+' '+key);
    seen.add(key);maps++;
   }
  }
 }
 assert.equal(surfaces,counts.modules);
 const row={area,...counts,surfaces,maps};
 await writeFile(join(out,'verified.json'),JSON.stringify(row,null,2)+'\n');
 console.log(row);return row;
}));
const total={};
for(const key of Object.keys(counts[0]).filter(k=>k!=='area'))total[key]=counts.reduce((a,v)=>a+v[key],0);
assert.equal(total.tiles,858);
await writeFile(join(root,'summary.json'),JSON.stringify({counts,total},null,2)+'\n');
console.log('MAZAT DISTRICT ALL TILES VERIFIED',total);
