import * as T from 'three';
import {capsule,closestSegments} from '../mounted-combat/geometry.js';
const v=()=>new T.Vector3();
// Broad safety volumes from current body bones, scaled by actual limb ratios.
// These are intentionally conservative proxies, not cloth/triangle collision.
export function bodyCapsules(rig,hand){
 const b=rig.bones,scale=Math.max(.45,Math.min(1.5,rig.standHeight/.95));
 const make=(a,z,r)=>b[a]&&b[z]?{name:a,shape:capsule(b[a].getWorldPosition(v()).toArray(),b[z].getWorldPosition(v()).toArray(),r*scale)}:null;
 const other=hand.startsWith('left')?'right':'left';
 return [
  make('hips','chest',.11),make('chest','neck',.10),make('neck','head',.085),
  ...['left','right'].flatMap(s=>[make(s+'UpperLeg',s+'LowerLeg',.075),make(s+'LowerLeg',s+'Foot',.055)]),
  make(other+'UpperArm',other+'LowerArm',.047),make(other+'LowerArm',other+'Hand',.04)
 ].filter(Boolean);
}
export function clearanceDepth(shape,solids){
 const contacts=[];let depth=0;
 for(const c of solids){const q=c.shape,near=closestSegments(shape.a,shape.b,q.a,q.b),d=shape.r+q.r-near.distance;if(d>.008){depth+=d;contacts.push(c.name)}}
 return {depth,contacts,clear:depth<=.008};
}
export function correctionCandidates(){
 // Wrist-only changes within 25 degrees. Larger changes need re-authoring.
 return [[0,0],[.22,0],[-.22,0],[0,.22],[0,-.22],[.38,0],[-.38,0],[0,.38],[0,-.38]];
}
