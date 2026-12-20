import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {compose} from "../../src/compose.js";
import {glbProfile} from "../../src/exporting/profiles.js";
import {templates,fromTemplate} from "../../src/templates.js";
const [mode,path]=process.argv.slice(2);
if(!["record","verify"].includes(mode)||!path)throw Error("Usage: node tools/kinds/golden-avatars.mjs record|verify /private/path/golden.json");
const lib=JSON.parse(await readFile("public/library/index.json","utf8")),load=async f=>new Uint8Array(await readFile("public/library/"+f));
const hash=b=>createHash("sha256").update(b).digest("hex"),result={version:1,node:process.version,templates:{}};
for(const {id} of templates)for(const build of ["Sculpt","PS2","Chibi"]){
 const p={...fromTemplate(id),build};
 const a=await compose(structuredClone(p),lib,load),b=await compose(structuredClone(p),lib,load);
 if(hash(a)!==hash(b))throw Error("Nondeterministic VRM baseline: "+id+"/"+build+"; inspect actual nondeterminism before migration");
 const g=glbProfile(a),h=glbProfile(b);
 if(hash(g)!==hash(h))throw Error("Nondeterministic GLB baseline");
 result.templates[id+"/"+build]={vrm:hash(a),glb:hash(g)};
}
if(mode==="record")await writeFile(path,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
else{const old=JSON.parse(await readFile(path,"utf8"));if(JSON.stringify(result)!==JSON.stringify(old))throw Error("Avatar baseline changed; investigate, do not regenerate golden to pass")}
console.log("MAZAT AVATAR GOLDEN OK",Object.keys(result.templates).length);
