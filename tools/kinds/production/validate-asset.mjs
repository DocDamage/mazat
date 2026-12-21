import {readFile} from 'node:fs/promises';
import {loadStandaloneMesh,loadAuthoredRoom} from '../../../src/kinds/structure/production/authored-room.js';
const [glb,manifest,profile]=process.argv.slice(2);
if(!glb||!!manifest!==!!profile)throw Error('Usage: node validate-asset.mjs model.glb [manifest.json support.json]');
const bytes=new Uint8Array(await readFile(glb)),json=async p=>JSON.parse(await readFile(p,'utf8'));
const result=manifest?await loadAuthoredRoom(await json(manifest),await json(profile),bytes):await loadStandaloneMesh(bytes);
try{console.log(JSON.stringify({valid:true,pieces:result.room.group.children.length,triangles:result.room.triangleCount,revision:result.manifest.kitRevision},null,2))}finally{result.room.dispose()}
