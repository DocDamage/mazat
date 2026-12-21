// Relative gameplay units, not real structural damage predictions.
const TRANSFER={steel:1.15,stone:1,concrete:.95,wood:.56,glass:.35};
export function secondaryDamage(mass,speed,impulse,material,maxHealth){
 if(![mass,speed,impulse,maxHealth].every(Number.isFinite)||mass<=0||speed<1.2||impulse<0||maxHealth<=0)return 0;
 const m=Math.min(5000,Math.max(.05,mass)),v=Math.min(25,speed),j=Math.min(impulse,m*v*1.5);
 const damage=(.004*m*v*v+.025*j)*(Object.hasOwn(TRANSFER,material)?TRANSFER[material]:.8);
 return damage>=.65?Math.min(maxHealth*2,damage):0;
}
