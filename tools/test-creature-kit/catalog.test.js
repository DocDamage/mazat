import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCatalog,fetchCatalogAsset} from '../../src/creatures/three/catalog.js';
import {readFile} from 'node:fs/promises';
const record={id:'horse',name:'Horse',glb:'horse/horse.glb',manifest:'horse/horse.creature.json',bytes:100,sha256:'a'.repeat(64)};
test('catalog validates local exact paths and rejects traversal/duplicate IDs',()=>{
 assert.deepEqual(validateCatalog({version:1,creatures:[record]}),[record]);
 assert.throws(()=>validateCatalog({version:1,creatures:[{...record,glb:'../horse.glb'}]}),/Unsafe/);
 assert.throws(()=>validateCatalog({version:1,creatures:[record,record]}),/Invalid/);
});
test('catalog fetch checks asset hash before loader',async()=>{
 const base=new URL('https://example.invalid/library/creatures/');
 const fetcher=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(100),json:async()=>({})});
 await assert.rejects(fetchCatalogAsset(record,base,fetcher),/hash mismatch/);
});
import {ridingAdditives} from '../../src/creatures/three/rider-pose.js';
test('paired poses mirror leg swing, lean into flight and keep neutral endpoints',()=>{
 const r={mode:'mounting',elapsed:.525,duration:1.05};
 const l=ridingAdditives(r,{mode:'ground'},'L'),rr=ridingAdditives(r,{mode:'ground'},'R');
 assert.ok(l.rightUpperLeg[0]<-.8);assert.ok(rr.leftUpperLeg[0]<-.8);
 assert.equal(l.rightUpperLeg[2],-rr.leftUpperLeg[2]);
 assert.equal(ridingAdditives({...r,elapsed:0},{},'L').rightUpperLeg[0],-0);
 const mounted=ridingAdditives({mode:'mounted'},{mode:'flight',bank:.8,speed:18});
 assert.ok(mounted.spine[2]<0);
});
