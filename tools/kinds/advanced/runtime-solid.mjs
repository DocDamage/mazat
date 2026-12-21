// Wrap a static GLB into a native runtime fracture package. No Blender or prefracture.
import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {join} from 'node:path';
import {sha256} from '../../../src/kinds/structure/hash.js';
import {readGlb} from '../../../src/kinds/structure/static-container.js';
const [input,out]=process.argv.slice(2);
if(!input||!out)throw Error('STATIC.glb NEW_DIRECTORY');
const bytes=await readFile(input),{doc}=readGlb(bytes);
if(bytes.length>50e6||doc.skins?.length||doc.animations?.length||doc.nodes.some(n=>n.skin!==undefined)||doc.images?.some(i=>i.uri))throw Error('Use embedded static GLB');
const digest=await sha256(bytes),path='states/'+digest+'.glb';
const spec={path,sha256:digest,bytes:bytes.length,chunks:[],colliders:[],surfaceCollision:true};
const m={kind:'structure',version:1,kit:'runtime_solid',kitRevision:digest,current:{path:'current.glb',sha256:digest,bytes:bytes.length},damagedAt:.5,
 pieces:[{pieceId:'solid',piece:'solid',state:'intact',maxHealth:120,translation:[0,0,0],rotation:[0,0,0,1]}],
 assets:{solid:{states:{intact:spec,damaged:spec,fractured:spec}}}};
const profile={kind:'structure-support',version:1,kitRevision:digest,manifestSha256:digest,damagedCapacity:.55,nodes:[{id:'solid',foundation:true,weight:1,capacity:10,supports:[]}]};
await mkdir(out);await mkdir(join(out,'states'));
for(const [file,data] of [[path,bytes],['current.glb',bytes],['manifest.json',JSON.stringify(m,null,2)],['support.json',JSON.stringify(profile,null,2)]])await writeFile(join(out,file),data);
await cp(new URL('../../../src/integration/godot-structures/',import.meta.url),join(out,'addons/mazat_structures'),{recursive:true});
console.log('Runtime package with one unique intact GLB',digest);
