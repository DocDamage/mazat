import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {WAVE_AUDIO_RATE,synthShockwave} from '../../../src/kinds/structure/advanced/shockwave-audio.js';
const path=process.argv[2]??'src/integration/godot-structures/fx_audio';await mkdir(path,{recursive:true});
for(let i=0;i<3;i++){
 const data=synthShockwave(i),b=Buffer.alloc(44+data.length*2);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(WAVE_AUDIO_RATE,24);b.writeUInt32LE(WAVE_AUDIO_RATE*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(data.length*2,40);
 for(let j=0;j<data.length;j++)b.writeInt16LE(Math.round(data[j]*32767),44+j*2);
 await writeFile(join(path,'shockwave_'+i+'.wav'),b);
}
