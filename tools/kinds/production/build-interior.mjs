import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {buildInteriorKit} from '../../../src/kinds/structure/production/interior-kit.js';
const output=process.argv[2];if(!output)throw Error('Usage: node tools/kinds/production/build-interior.mjs NEW_DIRECTORY');
const root=resolve(output),kit=await buildInteriorKit();
await mkdir(root,{recursive:false});
for(const [path,bytes] of kit.files){const target=resolve(root,path);await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes,{flag:'wx'})}
console.log(JSON.stringify({pieces:kit.manifest.pieces.length,intactTriangles:kit.triangles,files:kit.files.size}));
