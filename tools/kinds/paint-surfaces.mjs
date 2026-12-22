// Paint the shared building surfaces as PNG files. Usage: paint-surfaces.mjs OUT [pixels] [name ...]
import {deflateSync,crc32} from 'node:zlib';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {SURFACES,paintSurface} from '../../src/kinds/structure/production/architecture/surfaces/library.js';
export function png(px,rgb){
 const raw=Buffer.alloc((px*3+1)*px);for(let j=0;j<px;j++)Buffer.from(rgb.buffer,rgb.byteOffset+j*px*3,px*3).copy(raw,j*(px*3+1)+1);
 const chunk=(type,data)=>{const b=Buffer.alloc(12+data.length);b.writeUInt32BE(data.length);b.write(type,4,'latin1');data.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,8+data.length)),8+data.length);return b};
 const head=Buffer.alloc(13);head.writeUInt32BE(px);head.writeUInt32BE(px,4);head.set([8,2,0,0,0],8);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(raw,{level:6})),chunk('IEND',Buffer.alloc(0))]);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const out=resolve(process.argv[2]??'surfaces'),px=Number(process.argv[3]??1024),names=process.argv.length>4?process.argv.slice(4):Object.keys(SURFACES);
 await mkdir(out,{recursive:true});
 for(const id of names){const s=paintSurface(id,px);await writeFile(join(out,id+'.png'),png(px,s.albedo));await writeFile(join(out,id+'_n.png'),png(px,s.normal))}
}
