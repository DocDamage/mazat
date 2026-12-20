import {writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
import {BONES} from '../../src/creatures/rider/poses.js';
import {RIDER_CLIPS} from '../../src/creatures/rider/clips.js';
import {sampleRiderClip} from '../../src/creatures/rider/sample.js';
import {RECOVERY_CLIPS,sampleRecovery} from '../../src/creatures/ragdoll/recovery-clips.js';
const output=resolve(process.argv[2]??'ragdoll-assets/rider-recovery/recovery-motion.json'),fps=30,clips={};
for(const [name,c] of Object.entries({rideIdle:RIDER_CLIPS.rideIdle,...RECOVERY_CLIPS})){
 const n=Math.max(2,Math.round(c.duration*fps)),frames=[];
 for(let i=0;i<=n;i++){
  const phase=i/n,s=name==='rideIdle'?sampleRiderClip(name,phase):null,p=s?new Map(Object.entries(s.rotations)):sampleRecovery(name,phase);
  const rotations=BONES.map(b=>{const q=p.get(b);return (Array.isArray(q)?q:q.toArray()).map(x=>+x.toFixed(7))});
  frames.push({frame:i+1,phase,rotations,contacts:s?.contacts??{gripL:0,gripR:0,footL:0,footR:0}});
 }
 clips[name]={duration:c.duration,loop:c.loop,markers:c.markers,frames};
}
await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify({version:1,fps,bones:BONES,rig:RIG_DATA,clips,coordinates:{up:'+Y',front:'+Z',left:'+X',quaternion:'xyzw'},license:'CC0-1.0',source:'MAZAT original recovery motions'}));
console.log('RECOVERY_MOTION_OK',Object.keys(clips));
