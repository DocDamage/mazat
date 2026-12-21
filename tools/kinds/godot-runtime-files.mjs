import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
// Export only shipped runtime code and original audio. Never export engine cache/import artifacts.
export async function godotRuntimeFiles(root){
 const files=new Map(),prefix='addons/mazat_structures/';
 for(const name of (await readdir(root)).sort())if(/\.(gd|gdshader)$/.test(name))files.set(prefix+name,await readFile(join(root,name)));
 for(const name of (await readdir(join(root,'fx_audio'))).sort())if(/\.wav$/.test(name))files.set(prefix+'fx_audio/'+name,await readFile(join(root,'fx_audio',name)));
 return files
}
