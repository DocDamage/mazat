import {writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {RIDER_CLIPS} from '../../src/creatures/rider/clips.js';
import {BONES} from '../../src/creatures/rider/poses.js';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
import {sampleRiderClip} from '../../src/creatures/rider/sample.js';
const output=resolve(process.argv[2]??'rider-assets/rider-motion.json');
const fps=30,clips={};
for(const [name,c] of Object.entries(RIDER_CLIPS)){
 const n=Math.max(2,Math.round(c.duration*fps)),frames=[];
 for(let i=0;i<=n;i++){
  const s=sampleRiderClip(name,i/n);
  frames.push({frame:i+1,phase:i/n,rotations:BONES.map(b=>s.rotations[b].map(v=>+v.toFixed(7))),contacts:s.contacts});
 }
 clips[name]={duration:c.duration,loop:c.loop,markers:c.markers,frames};
}
await mkdir(dirname(output),{recursive:true});
await writeFile(output,JSON.stringify({version:1,fps,bones:BONES,rig:RIG_DATA,clips,coordinates:{up:'+Y',front:'+Z',left:'+X',quaternion:'xyzw'},license:'CC0-1.0',source:'MAZAT original rider motion library'},null,0)+'\n');
console.log('RIDER_MOTION_OK',Object.keys(clips).length,output);
