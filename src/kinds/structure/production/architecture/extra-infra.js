// V54–56. All authoring dimensions are in metres. Scale is applied by planner.
import {industrial, factory} from './extra-infra-industrial.js';
import {underground, belowGrade} from './extra-infra-underground.js';
import {streets, streetscape} from './extra-infra-streets.js';

export const INFRA_GROUPS = {industrial, underground, streets};

export function infraParts(s, p) {
  const parents = x => typeof x === 'string' ? [x] : x ?? [];
  const byId = id => p.rows.find(r => r.id === id);
  const tintPart = (id,tint) => {
    if (tint) byId(id).tint=tint;
    return id;
  };
  function box(id,x,y,z,w,h,d,support,mat=s.material,pattern='plain',tint) {
    return tintPart(p.box(id,[x,y,z],[w,h,d],parents(support),mat,pattern),tint);
  }
  function tube(id,from,to,diameter,support,mat='steel',tint) {
    return tintPart(p.bar(id,from,to,diameter,diameter,parents(support),mat,'round'),tint);
  }
  function bar(id,from,to,w,d,support,mat='steel',tint) {
    return tintPart(p.bar(id,from,to,w,d,parents(support),mat),tint);
  }
  const post = (id,x,z,bottom,height,diameter,support,mat,tint) =>
    tube(id,[x,bottom,z],[x,bottom+height,z],diameter,support,mat,tint);
  function movement(group,members,kind,pivot,axis,amount) {
    // Pivots and linear travel must match the planner scale. Angles stay invariant.
    const scale = ({compact:.75,standard:1,large:1.35})[s.size];
    if(!scale)throw Error('Unknown infrastructure scale');
    for(const id of members) {
      const r=byId(id);
      if(!r || r.motion)throw Error('Invalid moving piece '+id);
      r.motion={group,kind,pivot:pivot.map(v=>v*scale),axis,amount:kind==='slide'?amount*scale:amount};
    }
  }
  const hinge = (group,ids,pivot,axis,radians) => movement(group,ids,'hinge',pivot,axis,radians);
  const slide = (group,ids,axis,distance) => movement(group,ids,'slide',[0,0,0],axis,distance);
  const tools={box,bar,post,tube,hinge,slide,mat:s.material};
  if(Object.hasOwn(industrial,s.type))factory(s.type,tools);
  else if(Object.hasOwn(underground,s.type))belowGrade(s.type,tools);
  else if(Object.hasOwn(streets,s.type))streetscape(s.type,tools);
  else throw Error('Unknown infrastructure plan '+s.type);
  return p.rows;
}
