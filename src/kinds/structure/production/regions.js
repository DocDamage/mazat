// Host loads actual V18 runtimes asynchronously; stable save is the unload boundary.
export class Regions{
 constructor(load,{limit=8,parallel=2}={}){if(typeof load!=='function'||!Number.isInteger(limit)||limit<1||limit>32||!Number.isInteger(parallel)||parallel<1||parallel>4)throw Error('Invalid region options');this.load=load;this.limit=limit;this.parallel=parallel;this.active=new Map();this.pending=new Map();this.saved=new Map()}
 async enter(id){
  if(typeof id!=='string'||!/^[\w-]{1,64}$/.test(id))throw Error('Invalid region ID');
  if(this.active.has(id))return this.active.get(id);if(this.pending.has(id))return this.pending.get(id);
  if(this.pending.size>=this.parallel||this.active.size+this.pending.size>=this.limit)throw Error('Region budget reached');
  const promise=Promise.resolve().then(()=>this.load(id)).then(async region=>{
   try{if(this.saved.has(id))await region.restore(structuredClone(this.saved.get(id)));this.active.set(id,region);return region}catch(e){region.dispose?.();throw e}
  }).finally(()=>this.pending.delete(id));this.pending.set(id,promise);return promise
 }
 leave(id){const r=this.active.get(id);if(!r)return false;if(r.inFlight)throw Error('Region busy');const state=structuredClone(r.save());this.saved.set(id,state);this.active.delete(id);r.dispose?.();return true}
 export(){if(this.pending.size)throw Error('Wait for region loads');const states=new Map(this.saved);for(const [id,r] of this.active)states.set(id,structuredClone(r.save()));return {version:1,regions:[...states]}}
 import(d){if(this.active.size||this.pending.size||d?.version!==1||!Array.isArray(d.regions)||d.regions.length>4096)throw Error('Invalid region archive');const m=new Map();for(const [id,state] of d.regions){if(typeof id!=='string'||!/^[\w-]{1,64}$/.test(id)||m.has(id)||!state)throw Error('Invalid region archive');m.set(id,structuredClone(state))}this.saved=m}
}
