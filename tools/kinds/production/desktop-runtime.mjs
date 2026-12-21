// Validate the Godot dependencies carried by the offline desktop exporter.
// Resolve only the add-on namespace and reject package traversal.
import {readFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const base='src/integration/godot-structures/';
const scriptType=/\.(?:gd|gdshader)$/;
export function validateDesktopRuntime(pack) {
  const decoder=new TextDecoder();
  for(const entry of ['production_world.gd','architecture_mechanisms.gd','structure_world.gd']){
    if(!pack[base+entry]?.length)throw Error('Missing desktop runtime '+entry);
  }
  let scripts=0,dependencies=0;
  for(const [name,bytes] of Object.entries(pack)){
    if(!name.startsWith(base)||!scriptType.test(name))continue;
    scripts++;
    const code=decoder.decode(bytes);
    const pattern=/(?:\bpreload\s*\(\s*|\bextends\s+|#include\s+)["']res:\/\/addons\/mazat_structures\/([^"']+)["']/g;
    for(const [,dep] of code.matchAll(pattern)){
      if(!/^(?:[a-zA-Z0-9_-]+\/)*[\w-]+\.(?:gd|gdshader|gdshaderinc|wav)$/.test(dep)||!pack[base+dep]?.length)
        throw Error('Missing or invalid Godot dependency '+dep+' in '+name);
      dependencies++;
    }
  }
  return {scripts,dependencies};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const pack=unzipSync(readFileSync(process.argv[2]??'site/generated/studio-base.zip'));
  console.log('Desktop Godot runtime verified',validateDesktopRuntime(pack));
}
