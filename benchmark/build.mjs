import {build} from 'vite';
import {fileURLToPath} from 'node:url';
import {copyFile,mkdir,access} from 'node:fs/promises';
const root=fileURLToPath(new URL('./',import.meta.url));
const dest=fileURLToPath(new URL('../../benchmark/',import.meta.url));
// An installed checkout outside the distribution must not clear another project's output.
const launcher=new URL('../../benchmark/start.mjs',import.meta.url);
const server=new URL('../../tools/serve.mjs',import.meta.url);
await Promise.all([access(launcher),access(server)]).catch(()=>{throw Error('Rebuild in the extracted kit under deployment/project to locate the bundled launcher and static server.')});
await mkdir(dest,{recursive:true});
await build({configFile:false,root,base:'./',publicDir:false,build:{outDir:dest+'web',emptyOutDir:true}});
await copyFile(new URL('../../tools/serve.mjs',import.meta.url),dest+'serve.mjs');
