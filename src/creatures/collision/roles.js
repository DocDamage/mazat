const allowed=new Set(['body','cloth','hair','armor','weapon','ignore']);
export function role(mesh){
 if(!mesh.isMesh)return 'ignore';
 const tag=mesh.userData?.mazatCollision??mesh.parent?.userData?.mazatCollision;
 if(allowed.has(tag?.role))return tag.role;
 if(mesh.userData?.mazatWeapon||mesh.parent?.userData?.mazatWeapon)return 'weapon';
 const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 const kinds=mats.map(m=>{
  const n=m?.name??'';
  if(/_SKIN|^face$|^body$/i.test(n))return 'body';
  if(/armor|armour|plate|pauldron|breastplate|helmet|gauntlet|cuirass|greave|shield/i.test(n))return 'armor';
  if(/eyebrow|eyeline|eyelash|facial.?hair|beard|earring|eyeball/i.test(n))return 'ignore';
  if(/hair/i.test(n))return 'hair';
  if(/_CLOTH|outfit|shirt|pants|jacket|dress|skirt|cloak|cape|boots|trouser|glove/i.test(n))return 'cloth';
  return 'ignore';
 });
 return kinds.every(k=>k===kinds[0])?kinds[0]:'mixed';
}
export const PROFILES={
 cloth:{margin:.006,follow:.32,drag:.18,limit:.065,stretch:1.12,iterations:4,self:.003},
 hair:{margin:.004,follow:.23,drag:.22,limit:.085,stretch:1.10,iterations:4,self:.002},
 armor:{margin:.004,limit:.035,iterations:5}
};
