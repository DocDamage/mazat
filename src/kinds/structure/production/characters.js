// Game NPC responses only. Host owns physics and animations.
export class CharacterResponses{
 constructor(nav,{limit=64}={}){if(!Number.isInteger(limit)||limit<1||limit>128)throw Error('Invalid character cap');this.nav=nav;this.limit=limit;this.actors=new Map();this.contacts=new Map()}
 register(id,actor){if(this.actors.has(id)||this.actors.size>=this.limit||typeof actor.cell!=='function'||typeof actor.react!=='function')return false;this.actors.set(id,actor);return true}
 remove(id){this.actors.delete(id);this.contacts.delete(id)}
 contact(id,normal,energy){if(!this.actors.has(id)||!Array.isArray(normal)||normal.length!==3||!normal.every(Number.isFinite)||!Number.isFinite(energy)||energy<0)return false;const old=this.contacts.get(id);if(!old||energy>old.energy)this.contacts.set(id,{normal:normal.slice(),energy:Math.min(1,energy)});return true}
 tick({safeCells=[],budget=8}={}){
  let count=0;for(const [id,{normal,energy}] of this.contacts){if(count>=Math.min(16,budget))break;this.contacts.delete(id);const actor=this.actors.get(id);if(!actor)continue;
   const from=actor.cell(),path=safeCells.slice(0,4).map(c=>this.nav.route(from,c,1024)).filter(Boolean).sort((a,b)=>a.length-b.length)[0]??null;
   actor.react({animation:energy>.7?'ragdoll':energy>.25?'stagger':'flinch',normal,strength:energy,path});count++;
  }return count
 }
}
