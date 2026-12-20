// Optional VRM humanoid fingers. The core 22-bone mount rig remains mandatory;
// missing fingers are ignored. These are normalized local rest-space rotations.
export const FINGER_NAMES=['Thumb','Index','Middle','Ring','Little'];
export const FINGER_BONES=['left','right'].flatMap(side=>FINGER_NAMES.flatMap(f=> (f==='Thumb'?['Metacarpal','Proximal','Distal']:['Proximal','Intermediate','Distal']).map(j=>side+f+j)));
export const isFingerBone=name=>FINGER_BONES.includes(name);
export function gripFingers(side,amount=1,style='grip'){
 const s=side==='left'?-1:1,out={};
 for(const f of FINGER_NAMES){
  const joints=f==='Thumb'?['Metacarpal','Proximal','Distal']:['Proximal','Intermediate','Distal'];
  const curls=f==='Thumb'?[20,25,20]:style==='bow'&&f==='Index'?[27,35,26]:[52,68,42];
  for(let i=0;i<3;i++)out[side+f+joints[i]]=f==='Thumb'?[s*5*amount,s*18*amount,s*curls[i]*amount]:[0,0,s*curls[i]*amount];
 }return out;
}
export const FINGER_RIG=['left','right'].flatMap(side=>{
 const s=side==='left'?1:-1;
 return FINGER_NAMES.flatMap((finger,i)=>{
  const thumb=finger==='Thumb',j=thumb?['Metacarpal','Proximal','Distal']:['Proximal','Intermediate','Distal'];
  return j.map((name,k)=>[side+finger+name,k?side+finger+j[k-1]:side+'Hand',k?[s*(thumb?.024:.029),0,0]:[s*(thumb?.025:.06),thumb?-.016:0,(i-2)*.019]]);
 });
});
