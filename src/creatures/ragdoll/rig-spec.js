// Names are the existing VRM normalized humanoid and V3/V6 creature bones.
// Fractions are gameplay mass distribution, not biological/medical estimates.
const joint=(name,child,group,mass,radius,swing=65,twist=35)=>({name,child,group,mass,radius,swing,twist});
export const HUMANOID=[
 joint('hips','spine','pelvis',.22,.68,65,45),joint('spine','chest','torso',.11,.66,25,20),
 joint('chest','upperChest','torso',.16,.75,25,20),joint('upperChest','neck','torso',.07,.65,25,20),
 joint('neck','head','neck',.025,.43,30,30),joint('head',null,'head',.085,1,40,40),
 ...['left','right'].flatMap(s=>[
 joint(s+'UpperArm',s+'LowerArm',s+'arm',.03,.19,105,55),
 {...joint(s+'LowerArm',s+'Hand',s+'arm',.02,.16,135,30),hinge:[0,1,0],hingeMin:s==='left'?-145:-10,hingeMax:s==='left'?10:145},
 joint(s+'Hand',null,s+'arm',.012,.28,45,40),
 joint(s+'UpperLeg',s+'LowerLeg',s+'leg',.10,.20,85,35),
 {...joint(s+'LowerLeg',s+'Foot',s+'leg',.055,.15,130,18),hinge:[1,0,0],hingeMin:-10,hingeMax:145},
 joint(s+'Foot',s+'Toes',s+'leg',.018,.40,45,25)
 ])
];
export const CREATURE=[
 joint('Body','Chest','torso',.26,.70,45,25),
 joint('Chest','NeckBase','torso',.20,.63,25,20),
 joint('NeckBase','NeckTop','neck',.045,.41,42,30),joint('NeckTop','Head','neck',.035,.40,42,30),
 joint('Head','Jaw','head',.075,.65,50,35),
 ...['Fore','Hind'].flatMap(part=>['L','R'].flatMap(side=>[
 joint(part+side+'Upper',part+side+'Lower',part+side+'leg',.065,.26,95,28),
 joint(part+side+'Lower',part+side+'Foot',part+side+'leg',.033,.19,125,18),
 joint(part+side+'Foot',null,part+side+'leg',.012,.36,52,22)
 ])),
 ...['L','R'].flatMap(s=>[
 joint('Wing'+s+'Shoulder','Wing'+s+'Elbow',s+'wing',.045,.12,100,55),
 joint('Wing'+s+'Elbow','Wing'+s+'Wrist',s+'wing',.022,.10,120,25),
 joint('Wing'+s+'Wrist',null,s+'wing',.008,.20,60,35)
 ]),
 ...Array.from({length:7},(_,i)=>joint('Tail0'+i,i<6?'Tail0'+(i+1):null,'tail',.012*(1-i*.10),.27,37,25)),
 joint('FinL',null,'Lfin',.01,.20,35,25),joint('FinR',null,'Rfin',.01,.20,35,25)
];
export const DEFAULT_MASS={horse:460,dragon:820,griffin:520,riverdrake:560,wolf:65,rider:75};
// Ball limits are in degrees relative to bind pose; signed humanoid hinges
// are canonical-axis presets and need QA on imported nonstandard rigs.
export function profile(spec,override={}){
 const x={...spec,...override};for(const k of ['mass','radius','swing','twist'])if(!Number.isFinite(x[k])||x[k]<=0)throw Error('Invalid ragdoll '+k+' '+x.name);
 for(const k of ['swing','twist'])if(x[k]>180)throw Error('Invalid cone angle '+x.name);
 if(x.hinge&&(!Array.isArray(x.hinge)||x.hinge.length!==3||!x.hinge.every(Number.isFinite)||Math.hypot(...x.hinge)<.01||!Number.isFinite(x.hingeMin)||!Number.isFinite(x.hingeMax)||x.hingeMin>x.hingeMax))throw Error('Invalid hinge '+x.name);
 return x;
}
