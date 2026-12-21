import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {AUDIO_RATE,MATERIAL_AUDIO,synthImpact} from '../../../src/kinds/structure/advanced/impact-audio-bank.js';
const path=process.argv[2]??'src/integration/godot-structures/fx_audio';
await mkdir(path,{recursive:true});
for(const material of Object.keys(MATERIAL_AUDIO))for(let v=0;v<3;v++){
 const data=synthImpact(material,v),b=Buffer.alloc(44+data.length*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(AUDIO_RATE,24);b.writeUInt32LE(AUDIO_RATE*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(data.length*2,40);
 for(let i=0;i<data.length;i++)b.writeInt16LE(Math.round(data[i]*32767),44+i*2);
 await writeFile(join(path,material+'_'+v+'.wav'),b);
}
console.log('15 original mono impact sound variations generated');
