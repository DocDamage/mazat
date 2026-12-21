import {SHELL_GROUPS,shellParts} from './extra-shell.js';
import {LIVING_GROUPS,livingParts} from './extra-living.js';
import {MOTION_GROUPS,motionParts} from './extra-motion.js';
import {INFRA_GROUPS,infraParts} from './extra-infra.js';
export const EXTENDED={...SHELL_GROUPS,...MOTION_GROUPS,...LIVING_GROUPS,...INFRA_GROUPS};
const authors=new Map();
for(const [groups,author] of [[SHELL_GROUPS,shellParts],[LIVING_GROUPS,livingParts],[MOTION_GROUPS,motionParts],[INFRA_GROUPS,infraParts]]){
 for(const group of Object.keys(groups))authors.set(group,author);
}
export function extensionParts(s,planner){
 const fn=authors.get(s.category);
 if(!fn)throw Error('Unsupported asset category');
 const p=planner(s);fn(s,p);
 return p.rows;
}
