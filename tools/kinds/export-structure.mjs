import {godotRuntimeFiles} from "./godot-runtime-files.mjs";
import {fileURLToPath} from "node:url";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,join,dirname} from "node:path";
import {buildStructureKit,buildStructure} from "../../src/kinds/structure/build.js";
const [projectFile,libraryDir,outputDir,mode="all"]=process.argv.slice(2);
if(!projectFile||!libraryDir||!outputDir||!["all","current"].includes(mode))throw Error("Usage: node tools/kinds/export-structure.mjs project.structure.json public/library/structures NEW_OUTPUT_DIR [all|current]");
const p=JSON.parse(await readFile(projectFile,"utf8")),index=JSON.parse(await readFile(join(libraryDir,"index.json"),"utf8"));
const get=path=>readFile(join(libraryDir,path));
const files=mode==="all"?(await buildStructureKit(p,index,get)).files:new Map([["current.glb",await buildStructure(p,index,get)]]);
if(mode==="all")for(const [name,data] of await godotRuntimeFiles(fileURLToPath(new URL("../../src/integration/godot-structures/",import.meta.url))))files.set(name,data);
const root=resolve(outputDir);await mkdir(root); // new directory only: no overwrite
for(const [p,bytes]of files){const dest=join(root,p);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,bytes,{flag:"wx"})}
console.log("MAZAT STRUCTURE EXPORTED",files.size,root);
