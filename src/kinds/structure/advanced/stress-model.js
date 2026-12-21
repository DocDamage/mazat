import {capacityFactor} from './deformation-model.js';
import {thermalFactor,thermalDamage} from './thermal-model.js';
// Fictional gameplay model. These are relative tuning constants, not engineering data.
export const STRESS_MATERIALS=Object.freeze(Object.fromEntries(Object.entries({
 stone:{impact:1,stiffness:1,residual:.13,exponent:1.3,fatigue:.24,fall:.90,mode:0,shards:5},
 concrete:{impact:.85,stiffness:1.15,residual:.20,exponent:1.15,fatigue:.18,fall:.85,mode:0,shards:5},
 wood:{impact:.70,stiffness:.55,residual:.30,exponent:.85,fatigue:.12,fall:.65,mode:1,shards:3},
 glass:{impact:1.85,stiffness:.90,residual:.04,exponent:1.8,fatigue:.55,fall:1.8,mode:2,shards:7},
 steel:{impact:.40,stiffness:1.6,residual:.44,exponent:.70,fatigue:.08,fall:.55,mode:3,shards:2}
}).map(([k,v])=>[k,Object.freeze(v)])));
export function inferStressMaterial(name='',fallback='stone'){
 name=name.toLowerCase();
 if(/steel|metal/.test(name))return 'steel';
 if(name.includes('glass')&&!name.includes('window'))return 'glass';
 if(/timber|wood|deck/.test(name))return 'wood';
 if(/concrete|floor/.test(name))return 'concrete';
 if(/stone|masonry|window|arch/.test(name))return 'stone';
 return Object.hasOwn(STRESS_MATERIALS,fallback)?fallback:'stone';
}
export function evaluateStress({order,nodes,maximum,kinds,health,extra=new Map(),dt=.18,cap=8,deformations=null,thermal=null}){
 const rooted=new Set(),loads=new Map(),capacity=new Map(),stiffness=new Map(),rows=new Map(),shear=new Map(),bending=new Map(),residual=new Map(),candidates=[];
 for(const id of order){
  const h=health.get(id);if(h<=0)continue;
  const n=nodes.get(id),m=STRESS_MATERIALS[kinds.get(id)],f=Math.max(0,Math.min(1,h/maximum.get(id)));
  const factor=(deformations?.has(id)?capacityFactor(deformations.get(id)):1)*(thermal?.has(id)?thermalFactor(thermal.get(id),kinds.get(id)):1);residual.set(id,(m.residual+(1-m.residual)*f**m.exponent)*factor);capacity.set(id,n.capacity*residual.get(id));
  stiffness.set(id,m.stiffness*Math.max(.04,f*f)*factor);const e=extra.get(id)??0;loads.set(id,n.weight+(typeof e==="number"?e:e.weight));shear.set(id,e.shear??0);bending.set(id,e.bending??0);
  if(n.foundation||n.supports.some(e=>rooted.has(e.id)))rooted.add(id);
 }
 for(let i=order.length-1;i>=0;i--){
  const id=order[i];if(!rooted.has(id))continue;
  const supports=nodes.get(id).supports;let sum=0;
  for(const e of supports)if(rooted.has(e.id))sum+=e.share*stiffness.get(e.id);
  if(sum>0)for(const e of supports)if(rooted.has(e.id)){const f=e.share*stiffness.get(e.id)/sum;for(const channel of [loads,shear,bending])channel.set(e.id,channel.get(e.id)+channel.get(id)*f)}
 }
 for(const id of order){
  const h=health.get(id);if(h<=0)continue;
  const n=nodes.get(id),m=STRESS_MATERIALS[kinds.get(id)],max=maximum.get(id);
  const supported=n.foundation||n.supports.some(e=>health.get(e.id)>0),axial=loads.get(id)/capacity.get(id),lateral=shear.get(id)/((n.shearCapacity??n.capacity*.65)*residual.get(id)),moment=bending.get(id)/((n.bendingCapacity??n.capacity*.55)*residual.get(id));const ratio=Math.hypot(axial,lateral,moment);
  let amount=0,reason='stable';
  if(!supported){amount=max*m.fall*dt;reason='unsupported'}
  else if(!rooted.has(id))reason='unrooted';
  else if(ratio>1){amount=max*m.fatigue*Math.max(.25,Math.min(4,.25+(ratio-1)*1.6))*dt;reason='overload'}
  else if(ratio>.88&&h<max*.98){amount=max*m.fatigue*.035*((ratio-.88)/.12)*dt;reason='fatigue'}
  const heatDamage=thermal?.has(id)?max*thermalDamage(thermal.get(id),kinds.get(id))*dt:0;if(heatDamage>amount){amount=heatDamage;reason='thermal'}
  rows.set(id,{load:loads.get(id),capacity:capacity.get(id),ratio,shear:shear.get(id),bending:bending.get(id),axial_ratio:axial,shear_ratio:lateral,bending_ratio:moment,rooted:rooted.has(id),reason,crack:1-h/max});
  if(amount>0){amount=Math.min(h,amount);candidates.push({id,amount,reason,priority:(supported?0:4)+amount/max})}
 }
 candidates.sort((a,b)=>b.priority-a.priority||(a.id<b.id?-1:a.id>b.id?1:0));
 return {rows,operations:candidates.slice(0,cap).map(({id,amount,reason})=>({id,amount,reason})),waiting:candidates.length};
}
