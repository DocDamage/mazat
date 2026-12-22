// Game-tuned relative deformation, not material engineering constants.
export const DEFORMATION_MATERIALS=Object.freeze({
 steel:{yield:.55,elastic:.30,plastic:.56,buckle:.65,tear:.42,ductility:1},
 wood:{yield:.69,elastic:.17,plastic:.19,buckle:.29,tear:.27,ductility:.40},
 concrete:{yield:.86,elastic:.05,plastic:.035,buckle:.07,tear:.15,ductility:.10},
 stone:{yield:.90,elastic:.025,plastic:.022,buckle:.04,tear:.12,ductility:.06},
 glass:{yield:.94,elastic:.012,plastic:.003,buckle:.015,tear:.22,ductility:.015}
});
export const blankDeformation=()=>({elastic:0,plastic:0,buckle:0,crush:0,tear:0,direction:[1,0,0]});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const magnitude=s=>Math.max(s.elastic+s.plastic,s.buckle,s.crush,s.tear);
export function validDeformation(s){
 return s&&Object.keys(s).length===6&&['elastic','plastic','buckle','crush','tear'].every(k=>Number.isFinite(s[k])&&s[k]>=0&&s[k]<=1)&&Array.isArray(s.direction)&&s.direction.length===3&&s.direction.every(Number.isFinite)&&Math.abs(Math.hypot(...s.direction)-1)<.01;
}
// A sound member never bends under the load it was authored to carry at rest.
// Its yield point keeps a quarter of the reserve above that load, so members
// still bend after losing neighbours, health or capacity.
export const yieldPoint=(kind,resting=0)=>{const rest=clamp(resting,0,1);return Math.max(DEFORMATION_MATERIALS[kind].yield,rest+(1-rest)*.25)};
export function advanceDeformation(old,kind,row,damage,dt,resting=0){
 const m=DEFORMATION_MATERIALS[kind],s=structuredClone(old),limit=yieldPoint(kind,resting);
 const axial=clamp(row.axial_ratio??0,0,4),bend=clamp((row.bending_ratio??0)+(row.shear_ratio??0)*.65,0,4),ratio=clamp(row.ratio??0,0,4);
 const y=Math.max(0,ratio-limit),target=clamp((bend*.60+axial*.08+damage*.20)*m.elastic,0,.45);
 s.elastic+=clamp(target-s.elastic,-dt*2.2,dt*2.2);
 s.plastic=clamp(s.plastic+dt*y*m.plastic*(.25+bend*.55),0,.64);
 s.buckle=clamp(s.buckle+dt*Math.max(0,axial-limit)*m.buckle*.32,0,.60);
 s.crush=clamp(s.crush+dt*Math.max(0,axial-limit)*m.ductility*.13,0,.35);
 const strain=Math.max(s.plastic+s.buckle*.65,damage*.80);
 s.tear=clamp(s.tear+dt*Math.max(0,strain-(kind==='steel'?.25:.44))*m.tear*2,0,1);
 return s;
}
export function impactDeformation(old,kind,fraction,direction){
 const m=DEFORMATION_MATERIALS[kind],s=structuredClone(old),f=clamp(fraction,0,1);
 s.plastic=clamp(s.plastic+f*m.plastic*.7,0,.64);s.buckle=clamp(s.buckle+f*m.buckle*.18,0,.60);
 s.tear=clamp(s.tear+Math.max(0,f-.12)*m.tear*.75,0,1);
 const l=Math.hypot(...direction);if(l>.0316)s.direction=direction.map(x=>x/l);
 return s;
}

export const capacityFactor=s=>clamp(1-.45*Math.max(0,s.tear-.10)-.35*Math.max(0,s.buckle-.10)-.25*Math.max(0,s.plastic-.30),.45,1);
