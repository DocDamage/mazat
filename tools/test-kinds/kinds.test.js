import test from "node:test";
import assert from "node:assert/strict";
import {readGlb,packGlb} from "../../src/avatar.js";
import {kindOf,projectSuffix,avatarAdapter} from "../../src/kinds/index.js";
import {validateCreatureProject,buildCreature} from "../../src/kinds/creature.js";
import {validateIndex,validateProject,blank,transformFor,STATES} from "../../src/kinds/structure/schema.js";
import {makeStarterLibrary} from "../../src/kinds/structure/starter.js";
import {buildStructure,buildStructureKit} from "../../src/kinds/structure/build.js";
import {readStatic} from "../../src/kinds/structure/glb.js";
import {sha256} from "../../src/kinds/structure/hash.js";
const library=await makeStarterLibrary(),{index,files}=library,load=async path=>files.get(path);
const sample=()=>blank(index);
const glb=(extra={},extensions)=>packGlb({asset:{version:"2.0",extras:extra},buffers:[{byteLength:4}],...(extensions?{extensions}:{})},[new Uint8Array(4)],4);
test("legacy and explicit avatar route without recipe changes",()=>{
 const a={version:1,base:"import",name:"Old",wear:{},locks:[]},original=JSON.stringify(a);
 assert.equal(kindOf(a),"avatar");assert.equal(projectSuffix(a),".avatar.json");assert.equal(kindOf({...a,kind:"avatar"}),"avatar");assert.equal(JSON.stringify(a),original);
 const adapter=avatarAdapter({validate:p=>p,compose:p=>p,packAvatar:()=>{},glbProfile:()=>{}});assert.equal(adapter.validate(a),a);
});
test("binary VRM and structure routes; unknown plain GLB needs explicit classification",()=>{
 assert.equal(kindOf(glb({}, {VRMC_vrm:{specVersion:"1.0"}})),"avatar");
 assert.equal(kindOf(glb({mazat:{kind:"structure"}})),"structure");
 assert.equal(kindOf(glb({mazat:{kind:"creature"}})),"creature");
 assert.equal(kindOf(glb()),null);assert.throws(()=>kindOf({kind:"__proto__"}));assert.throws(()=>kindOf(glb({mazat:{kind:"structure"}},{VRMC_vrm:{}})),/Conflicting/);
});
test("legacy creature sidecar is not mistaken for a portable project",()=>{
 const sidecar={version:1,capabilities:{},config:{},sockets:{},clips:{}};assert.equal(kindOf(sidecar),"creature");assert.throws(()=>validateCreatureProject(sidecar,[]));
});
test("validated creature envelope preserves GLB bytes and manifest rather than static-merging",async()=>{
 const data=glb(),sha=await sha256(data),record={id:"wolf",sha256:sha};const p={kind:"creature",schemaVersion:1,creatureId:"wolf",sha256:sha,name:"Wolf"};
 const result=await buildCreature(p,[record],async()=>({bytes:data,manifest:{id:"wolf"}}),m=>m);
 assert.equal(result.bytes,data);assert.throws(()=>validateCreatureProject({...p,sha256:"0".repeat(64)},[record]));
});
test("six modular components each have three hashed states and provenance",async()=>{
 validateIndex(index);assert.equal(Object.keys(index.kits.starter_kit.pieces).length,6);assert.equal(files.size,19);
 for(const piece of Object.values(index.kits.starter_kit.pieces))for(const state of STATES){const s=piece.states[state];assert.equal(await sha256(files.get(s.file)),s.sha256);assert.equal(files.get(s.file).length,s.bytes);readStatic(files.get(s.file));assert.equal(piece.license.license,"CC0-1.0")}
});
test("edge reversal conflicts but perpendicular wall and corner pillar are allowed",()=>{
 const p=sample();p.pieces.push({id:"reverse",piece:"wall_window",cell:[1,0,0],facing:180,state:"intact"});
 assert.throws(()=>validateProject(p,index),/Overlapping/);p.pieces[1].facing=90;assert.doesNotThrow(()=>validateProject(p,index));
 p.pieces.push({id:"corner",piece:"pillar_corner",cell:[0,0,0],facing:0,state:"intact"});assert.doesNotThrow(()=>validateProject(p,index));
});
test("floor/roof overlap at identical plane rejected; different levels allowed",()=>{
 const p=sample();p.pieces.push({id:"f",piece:"floor_slab",cell:[0,0,0],facing:0,state:"intact"},{id:"r",piece:"roof_panel",cell:[0,0,0],facing:0,state:"intact"});
 assert.throws(()=>validateProject(p,index),/Overlapping/);p.pieces[2].cell[1]=1;assert.doesNotThrow(()=>validateProject(p,index));
});
test("invalid numbers, state, color, references, grid revision and IDs rejected",()=>{
 for(const change of [p=>p.pieces[0].cell[0]=Infinity,p=>p.pieces[0].facing=45,p=>p.pieces[0].state="magic",p=>p.palette.mat_ext="bad",p=>p.pieces[0].piece="../escape",p=>p.pieces[0].id="__proto__",p=>p.grid.cell[0]=3,p=>p.kitRevision="0".repeat(64),p=>p.destruction.damagedAt=1]){
  const p=sample();change(p);assert.throws(()=>validateProject(p,index));
 }
});
test("reversed placement center stays at same edge, glTF rotation is normalized",()=>{
 const k=index.kits.starter_kit,d=k.pieces.wall_solid,a=transformFor({cell:[0,0,0],facing:0},k,d),b=transformFor({cell:[1,0,0],facing:180},k,d);
 assert.deepEqual(a.translation,b.translation);assert.equal(Math.hypot(...b.rotation),1);
});
test("builder reuses meshes and materials across repeated instances without mutating sources",async()=>{
 const p=sample();p.pieces.push({id:"other",piece:"wall_solid",cell:[1,0,0],facing:0,state:"intact"});
 const source=files.get(index.kits.starter_kit.pieces.wall_solid.states.intact.file),digest=await sha256(source);
 const bytes=await buildStructure(p,index,load),{doc}=readGlb(bytes);
 assert.equal(kindOf(bytes),"structure");assert.equal(doc.scenes[0].nodes.length,2);assert.equal(doc.meshes.length,1);assert.equal(doc.materials.length,1);assert.equal(await sha256(source),digest);
 const roots=doc.scenes[0].nodes.map(i=>doc.nodes[i]);assert.deepEqual(roots.map(r=>r.translation),[[1,0,0],[3,0,0]]);
 assert.deepEqual(roots.map(r=>r.extras.mazat.pieceId),["wall1","other"]);
});
test("all kit uses current file plus separate state files with verified content hashes",async()=>{
 const p=sample(),result=await buildStructureKit(p,index,load),m=result.manifest;
 assert.equal(result.files.size,5);
 for(const s of Object.values(m.assets.wall_solid.states)){assert.equal(s.path,"states/"+s.sha256+".glb");assert.equal(await sha256(result.files.get(s.path)),s.sha256);assert.equal(s.bytes,result.files.get(s.path).length)}
 assert.equal(m.assets.wall_solid.states.fractured.chunks.length,6);
 assert.equal(readGlb(result.files.get("current.glb")).doc.scenes[0].nodes.length,1);
});
test("tampered library state and path references fail closed",async()=>{
 const p=sample();await assert.rejects(buildStructure(p,index,async path=>{const b=files.get(path).slice();b[b.length-1]^=1;return b}),/hash/);
 const copy=structuredClone(index);copy.kits.starter_kit.pieces.wall_solid.states.intact.file="../x.glb";assert.throws(()=>validateIndex(copy));
});
test("static merger refuses VRM or skinned or animated assets",()=>{
 assert.throws(()=>readStatic(glb({}, {VRMC_vrm:{}})),/static/);
 const s=files.get(index.kits.starter_kit.pieces.wall_solid.states.intact.file),{doc,binary}=readGlb(s);
 doc.skins=[{joints:[0]}];assert.throws(()=>readStatic(packGlb(doc,[binary],binary.length)),/static/);
 delete doc.skins;doc.animations=[{channels:[],samplers:[]}];assert.throws(()=>readStatic(packGlb(doc,[binary],binary.length)),/static/);
});
test("existing plain avatar GLB profile is recognized without tagging or repacking",()=>{
 const bytes=glb({humanoid:{head:"Head"},vrmLicense:{authors:["Original"]}});
 assert.equal(kindOf(bytes),"avatar");
});
test("V7 world adapter sweeps wall, preserves door opening, replaces collision after fracture",async()=>{
 const {withStructures}=await import("../../src/kinds/structure/physics-world.js");
 const p=sample();p.pieces[0].piece="wall_door";const {manifest}=await buildStructureKit(p,index,load);
 const base={groundHeight:()=>-10,waterHeight:()=>null,clear:()=>true,move:(a,b)=>({position:b,blocked:false}),ragdollContacts:()=>[],ragdollSweep:()=>null};
 const w=withStructures(base,manifest);
 assert.ok(w.ragdollSweep([.2,1,-2],[.2,1,2],.05));
 assert.equal(w.ragdollSweep([1,1,-2],[1,1,2],.15),null);
 assert.ok(w.ragdollContacts([.2,1,0],.1).length);
 w.setStructureState("wall1","fractured");assert.equal(w.ragdollSweep([.2,1,-2],[.2,1,2],.05),null);
});
