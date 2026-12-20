import {FINGER_RIG} from './fingers.js';
// Canonical normalized skeleton offsets, meters. Matching Blender motion reference.
export const RIG_DATA=[
 ['hips',null,[0,.95,0]],['spine','hips',[0,.15,0]],['chest','spine',[0,.19,0]],
 ['upperChest','chest',[0,.12,0]],['neck','upperChest',[0,.10,0]],['head','neck',[0,.13,0]],
 ...[['left',1],['right',-1]].flatMap(([side,sign])=>[
 [side+'Shoulder','upperChest',[sign*.075,.045,0]],[side+'UpperArm',side+'Shoulder',[sign*.11,0,0]],
 [side+'LowerArm',side+'UpperArm',[sign*.32,0,0]],[side+'Hand',side+'LowerArm',[sign*.28,0,0]],
 [side+'UpperLeg','hips',[sign*.105,-.04,0]],[side+'LowerLeg',side+'UpperLeg',[0,-.43,0]],
 [side+'Foot',side+'LowerLeg',[0,-.43,0]],[side+'Toes',side+'Foot',[0,-.025,.16]]
 ]),
 ...FINGER_RIG,
 ['weaponSocketL','leftHand',[.055,-.014,0]],['weaponSocketR','rightHand',[-.055,-.014,0]]
];
