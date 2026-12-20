// Use the SAME glTF validator MAZAT already depends on, not another version.
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
import {validateGLB} from "../validate.mjs";
let count=0;
async function walk(dir){for(const x of await readdir(dir,{withFileTypes:true})){
 const p=join(dir,x.name);if(x.isDirectory())await walk(p);
 else if(x.name.endsWith(".glb")){const {errors,messages}=await validateGLB(await readFile(p));if(errors)throw Error(p+" "+JSON.stringify(messages.filter(m=>!m.severity).slice(0,6)));count++}
}}
await walk(process.argv[2]??"public/library/structures");
console.log("MAZAT GLTF VALIDATOR OK",count);
