// Import an authored replacement/new piece into a NEW staged kit revision.
// Requires MAZAT's existing Three dependency. No original library file is rewritten.
import * as T from "three";
import {readFile,mkdir,writeFile,copyFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {validateIndex,STATES} from "../../src/kinds/structure/schema.js";
import {readStatic} from "../../src/kinds/structure/glb.js";
import {sha256} from "../../src/kinds/structure/hash.js";
const [library,kitId,definitionPath,sourceDir,outputDir]=process.argv.slice(2);
if(!outputDir)throw Error("Usage: node tools/kinds/import-piece.mjs library-dir kit-id definition.json states-dir new-library-dir");
const id=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const def=JSON.parse(await readFile(definitionPath,"utf8")),name=def.piece;
if(!id.test(kitId)||!id.test(name))throw Error("Invalid kit/piece ID");
const index=validateIndex(JSON.parse(await readFile(join(library,"index.json"),"utf8")));
if(!Object.hasOwn(index.kits,kitId))throw Error("Unknown kit");
const kit=index.kits[kitId],states={},newFiles=new Map();
function geometryAudit(bytes,state){
 const {doc,binary,roots}=readStatic(bytes),view=new DataView(binary.buffer,binary.byteOffset,binary.byteLength),bounds=new T.Box3(),nodes=new Map();
 let triangles=0;
 function visit(i,parent){
  const n=doc.nodes[i],m=parent.clone().multiply(new T.Matrix4().compose(new T.Vector3(...(n.translation??[0,0,0])),new T.Quaternion(...(n.rotation??[0,0,0,1])),new T.Vector3(1,1,1)));
  if(n.mesh!==undefined){
   const local=new T.Box3();
   for(const primitive of doc.meshes[n.mesh].primitives){
    const a=doc.accessors[primitive.attributes.POSITION],b=doc.bufferViews[a.bufferView];
    if(a.componentType!==5126||a.type!=="VEC3")throw Error("Use Float32 POSITION for static source");
    triangles+=(primitive.indices===undefined?a.count:doc.accessors[primitive.indices].count)/3;
    const stride=b.byteStride??12,offset=(b.byteOffset??0)+(a.byteOffset??0);
    for(let j=0;j<a.count;j++){
     const at=offset+j*stride,p=new T.Vector3(view.getFloat32(at,true),view.getFloat32(at+4,true),view.getFloat32(at+8,true)).applyMatrix4(m);
     if(!p.toArray().every(Number.isFinite))throw Error("Non-finite source geometry");local.expandByPoint(p);
    }
   }
   bounds.union(local);if(nodes.has(n.name))throw Error("Duplicate mesh node name: "+n.name);nodes.set(n.name,local);
  }
  for(const c of n.children??[])visit(c,m);
 }
 for(const i of roots)visit(i,new T.Matrix4());
 if(bounds.isEmpty()||triangles%1!==0||triangles>(def.triangleBudget??30000))throw Error("Missing or excessive geometry");
 const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 if(state==="intact"){
   const expected=def.bounds;
   if(!expected||!Array.isArray(expected.min)||!Array.isArray(expected.max)||bounds.min.distanceTo(new T.Vector3(...expected.min))>.004||bounds.max.distanceTo(new T.Vector3(...expected.max))>.004)throw Error("Intact source does not match declared bounds within 4 mm");
   if(def.slot==="edge"&&(Math.abs(size.x-kit.cell[0])>.004||Math.abs(size.y-kit.cell[1])>.004||Math.abs(size.z-kit.thickness)>.004||Math.abs(center.x)>.004||Math.abs(center.z)>.004||Math.abs(bounds.min.y)>.004))throw Error("Wall grid alignment mismatch");
 }
 const author=def.states?.[state];
 if(!author||!Array.isArray(author.colliders)||!Array.isArray(author.chunks))throw Error("Missing collision sidecar");
 for(const b of author.chunks){
  const bb=nodes.get(b.id);if(!bb)throw Error("Missing chunk mesh "+b.id);
  if(bb.getCenter(new T.Vector3()).distanceTo(new T.Vector3(...b.center))>.05||bb.getSize(new T.Vector3()).distanceTo(new T.Vector3(...b.size))>.05)throw Error("Chunk collider exceeds origin/size tolerance: "+b.id);
 }
 // Keep exact sidecar box volume inside declared geometry bounds, with tolerance.
 for(const b of author.colliders){
  const c=new T.Vector3(...b.center),h=new T.Vector3(...b.size).multiplyScalar(.5);
  if(!bounds.clone().expandByScalar(.01).containsPoint(c.clone().add(h))||!bounds.clone().expandByScalar(.01).containsPoint(c.clone().sub(h)))throw Error("Collider exceeds source bounds");
 }
 return {triangles,colliders:author.colliders,chunks:author.chunks};
}
for(const state of STATES){
 const bytes=new Uint8Array(await readFile(join(sourceDir,name+"_"+state+".glb"))),audit=geometryAudit(bytes,state),sha=await sha256(bytes),file=sha+".glb";
 states[state]={file,sha256:sha,bytes:bytes.length,...audit};newFiles.set(file,bytes);
}
kit.pieces[name]={slot:def.slot,health:def.health,license:def.license,states};delete kit.revision;kit.revision=await sha256(new TextEncoder().encode(JSON.stringify(kit)));
validateIndex(index);
const dest=resolve(outputDir);await mkdir(dest); // new directory only
const referenced=new Set();
for(const k of Object.values(index.kits))for(const p of Object.values(k.pieces))for(const s of Object.values(p.states))referenced.add(s.file);
for(const file of referenced){if(newFiles.has(file))await writeFile(join(dest,file),newFiles.get(file),{flag:"wx"});else await copyFile(join(library,file),join(dest,file),1)}
await writeFile(join(dest,"index.json"),JSON.stringify(index,null,2),{flag:"wx"});
console.log("MAZAT STRUCTURE IMPORT OK",name,kit.revision);
