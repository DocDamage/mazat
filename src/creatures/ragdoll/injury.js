import {clamp} from './math.js';
const WEIGHT={head:1.45,neck:1.2,torso:1.0,pelvis:1.0,tail:.65};
// Fictional gameplay tuning; not medical or biomechanical prediction.
export class InjuryLedger{
 constructor(){this.health=100;this.regions={};this.last=new Map();this.events=[]}
 impact(e){
  if(!Number.isFinite(e.speed)||!Number.isFinite(e.time)||e.speed<2.5)return null;
  const key=e.region+':'+e.material,old=this.last.get(key);if(old&&e.time-old.time<.35){
   // Keep strongest impact in a contact episode, ignore resting chatter.
   if(e.speed<=old.speed*1.45)return null;
  }
  this.last.set(key,{time:e.time,speed:e.speed});
  const base=e.material==='water'?Math.max(0,e.speed-6)*.65:Math.max(0,e.speed-3);
  const weight=WEIGHT[e.region]??(/wing|leg/.test(e.region)?1.05:.78);
  // Tip velocity alone is not whole-body damage. Use the effective contact
  // mass inferred from impulse; a long light wing tip cannot kill the actor
  // from positional-solver jitter. Direct gameplay events can omit mass.
  const effective=Number.isFinite(e.impulse)&&e.speed>0?Math.max(0,e.impulse/e.speed):null;
  const localFactor=effective!=null&&e.bodyMass?clamp(effective/e.bodyMass,.08,1):1;
  const globalFactor=effective!=null&&e.actorMass?clamp(effective/(e.actorMass*.09),.04,1):1;
  const severity=clamp(base*base*.0035*weight*Math.sqrt(localFactor),0,.85);if(severity<.012)return null;
  const prior=this.regions[e.region]??0;this.regions[e.region]=clamp(prior+severity*(1-prior*.45),0,1);
  const damage=Math.min(45,Math.round(severity*42*globalFactor));this.health=clamp(this.health-damage,0,100);
  const event={region:e.region,material:e.material,speed:e.speed,severity:this.regions[e.region],damage,health:this.health,tier:this.regions[e.region]>.72?'severe':this.regions[e.region]>.38?'moderate':'minor'};
  this.events.push(event);return event;
 }
 wound(region,amount){if(typeof region!=='string'||!Number.isFinite(amount)||amount<0)throw Error('Bad injury');this.regions[region]=clamp((this.regions[region]??0)+amount,0,1)}
 impairments(){
  const severity=pattern=>Math.max(0,...Object.entries(this.regions).filter(([k])=>pattern.test(k)).map(([,v])=>v));
  const legs=severity(/leg|pelvis/),wings=severity(/wing/),arms=severity(/arm/),core=severity(/torso|neck|head/);
  return {speed:clamp(1-legs*.60-core*.25,.2,1),steering:clamp(1-legs*.3-core*.35,.2,1),flight:clamp(1-wings*.72-core*.25,.15,1),noFlight:wings>.72||core>.85,noMount:legs>.76||arms>.8||core>.85,noAttack:arms>.84||core>.9,recoveryTime:1.1+Math.max(legs,wings,arms,core)*2.1};
 }
 heal(amount=1){
  if(!Number.isFinite(amount)||amount<0)throw Error('Bad heal');for(const k of Object.keys(this.regions))this.regions[k]=Math.max(0,this.regions[k]-amount);this.health=clamp(this.health+amount*100,0,100);
  if(amount>=1)this.last.clear();
 }
 report(){return {health:this.health,regions:{...this.regions},...this.impairments()}}
}
export function classifyImpact({speed=0,relativeSpeed=speed,type='ground',stagger=0,defeated=false}={}){
 if(![speed,relativeSpeed,stagger].every(Number.isFinite)||speed<0||relativeSpeed<0||stagger<0)throw Error('Invalid impact');
 const threshold=type==='water'?11:type==='wall'||type==='obstacle'?6.5:6.2;
 if(defeated)return 'ragdoll';
 if(Math.max(speed,relativeSpeed)>=threshold||stagger>=1.1)return 'ragdoll';
 if(Math.max(speed,relativeSpeed)>=threshold*.55||stagger>=.45)return 'brace';
 return 'none';
}
