import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {makeStarterLibrary} from "../../src/kinds/structure/starter.js";
import {validateIndex,blank} from "../../src/kinds/structure/schema.js";
import {buildStructureKit} from "../../src/kinds/structure/build.js";
const base=resolve(process.argv[2]??"generated-structures");
const {index,files}=await makeStarterLibrary();validateIndex(index);
async function save(dir,files){
 await mkdir(dir,{recursive:true});
 for(const [path,data] of files){
  const name=join(dir,path);await mkdir(resolve(name,".."),{recursive:true});
  try{await writeFile(name,data,{flag:"wx"})}catch(e){
   if(e.code!=="EEXIST"||!Buffer.from(data).equals(await readFile(name)))throw Error("Refusing to overwrite "+name);
  }
 }
}
await save(join(base,"library"),files);
const p=blank(index);
p.pieces=[
 {id:"front",piece:"wall_door",cell:[0,0,0],facing:0,state:"intact"},
 {id:"front_window",piece:"wall_window",cell:[1,0,0],facing:0,state:"intact"},
 {id:"back0",piece:"wall_solid",cell:[0,0,1],facing:0,state:"intact"},
 {id:"back1",piece:"wall_solid",cell:[1,0,1],facing:0,state:"damaged"},
 {id:"left",piece:"wall_solid",cell:[0,0,1],facing:90,state:"intact"},
 {id:"right",piece:"wall_solid",cell:[2,0,1],facing:90,state:"intact"},
 {id:"post",piece:"pillar_corner",cell:[0,0,0],facing:0,state:"intact"},
 {id:"floor0",piece:"floor_slab",cell:[0,0,0],facing:0,state:"intact"},
 {id:"floor1",piece:"floor_slab",cell:[1,0,0],facing:0,state:"intact"},
 {id:"roof0",piece:"roof_panel",cell:[0,1,0],facing:0,state:"intact"},
 {id:"roof1",piece:"roof_panel",cell:[1,1,0],facing:0,state:"intact"}
];
const kit=await buildStructureKit(p,index,async path=>files.get(path));
await save(join(base,"demo"),kit.files);
await save(base,new Map([["corner-shop.structure.json",Buffer.from(JSON.stringify(p,null,2))]]));
console.log("MAZAT STRUCTURE STARTER OK",files.size-1,"state GLBs",p.pieces.length,"instances");
