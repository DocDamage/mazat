import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {compile} from '../../src/kinds/structure/production/architecture/skin/generator.js';
const root=resolve(process.argv[2]);
const read=async file=>JSON.parse(await readFile(join(root,file),'utf8'));
const prefab=await read('skin-prefab.json');
assert.equal(prefab.kind,'mazat-architecture-prefab');
assert.equal(prefab.version,1);
const entries=prefab.entries.map(({supports,parents,...entry})=>{
 const ids=supports.map(i=>prefab.entries[i].uid);
 if(parents)assert.deepEqual(parents,ids);
 return {...entry,parents:ids};
});
const {map,kit}=await compile(entries.reverse());
assert.deepEqual(map,await read('skin-binding.json'));
assert.deepEqual(Buffer.from(kit.files.get('preview.glb')),await readFile(join(root,'preview.glb')));
console.log('MAZAT PREFAB ROUND TRIP VERIFIED',map.pieces.length);
