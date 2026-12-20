import {readFileSync,existsSync,lstatSync,readdirSync} from "node:fs";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {validateIndex} from "../../src/kinds/structure/schema.js";
import {readStatic} from "../../src/kinds/structure/glb.js";
export function checkStructures(root){
 const dir=resolve(root,"structures"),path=resolve(dir,"index.json");
 if(!existsSync(path))return 0; // structures optional for avatar-only deployments
 if(lstatSync(dir).isSymbolicLink()||lstatSync(path).isSymbolicLink())throw Error("Linked structure library");
 const index=validateIndex(JSON.parse(readFileSync(path,"utf8"))),seen=new Set(["index.json"]);
 for(const k of Object.values(index.kits)){const {revision,...rest}=k;if(createHash("sha256").update(JSON.stringify(rest)).digest("hex")!==revision)throw Error("Structure kit revision mismatch");}
 for(const k of Object.values(index.kits))for(const p of Object.values(k.pieces))for(const s of Object.values(p.states)){
  if(seen.has(s.file))continue;const file=resolve(dir,s.file);
  if(lstatSync(file).isSymbolicLink())throw Error("Linked structure state");
  const bytes=readFileSync(file);
  if(bytes.length!==s.bytes||createHash("sha256").update(bytes).digest("hex")!==s.sha256)throw Error("Structure library SHA mismatch: "+s.file);
  readStatic(bytes);seen.add(s.file);
 }
 for(const f of readdirSync(dir))if(!seen.has(f))throw Error("Unreferenced structure library file: "+f);
 return seen.size-1;
}
