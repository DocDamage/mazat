// Export a town as a ready-to-open Godot project.
// node tools/kinds/export-town.mjs niagara_on_the_lake NEW_OUTPUT_DIR [--seed 1] [--season summer] [--area i0,j0,i1,j1] [--lots approved.json]
import {godotRuntimeFiles} from "./godot-runtime-files.mjs";
import {fileURLToPath} from "node:url";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve,join,dirname} from "node:path";
import {exportGodotTown} from "../../src/kinds/structure/production/architecture/town-export.js";
import {TOWN_PLACES} from "../../src/kinds/structure/production/architecture/town-places.js";
const args=process.argv.slice(2),flag=(name,fallback)=>{const i=args.indexOf("--"+name);if(i<0)return fallback;const v=args[i+1];args.splice(i,2);return v};
const seed=Number(flag("seed","1")),season=flag("season","summer"),area=flag("area",null)?.split(",").map(Number)??null;
const lotFile=flag("lots",null);
const lots=lotFile?JSON.parse(await readFile(lotFile,"utf8")):[];
const district=args.includes('--district');
if(district)args.splice(args.indexOf('--district'),1);
const [place,outputDir]=args;
if(args.length!==2||lotFile===undefined||!TOWN_PLACES[place]||!outputDir||!Number.isInteger(seed)||!["summer","autumn","spring"].includes(season))
 throw Error("Usage: node tools/kinds/export-town.mjs "+Object.keys(TOWN_PLACES).join("|")+" NEW_OUTPUT_DIR [--seed N] [--season summer|autumn|spring] [--area i0,j0,i1,j1] [--lots approved.json] [--district]");
const root=resolve(outputDir);await mkdir(root); // new directory only: no overwrite
const runtime=await godotRuntimeFiles(fileURLToPath(new URL("../../src/integration/godot-structures/",import.meta.url)));
let files=0,bytes=0;const t0=Date.now();
const index=await exportGodotTown(place,{seed,season,area,runtime,lots,district,
 write:async(p,b)=>{const dest=join(root,p);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,b,{flag:"wx"});files++;bytes+=b.length},
 progress:(d,t)=>{if(d===t||d%25===0)process.stdout.write("\r"+d+"/"+t+" tiles")}});
console.log("\nMAZAT TOWN EXPORTED",index.name,index.tiles.length,"tiles",files,"files",(bytes/1e6).toFixed(0)+" MB",((Date.now()-t0)/1000).toFixed(0)+" s",root);
