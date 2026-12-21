// Optional shared host frame admission, same rotating batch strategy as Godot.
export class FireTickBudget{
 constructor(){this.worlds=new Map();this.allowed=new Set();this.frame=0}
 register(runtime){if(this.worlds.size>=64||this.worlds.has(runtime.structureKey))throw Error('Thermal world budget exceeded');this.worlds.set(runtime.structureKey,runtime);return ()=>this.worlds.delete(runtime.structureKey)}
 beginFrame(quality=0){
  const quota=[4,3,2,1][Math.max(0,Math.min(3,quality|0))];
  const keys=[...this.worlds].filter(([,r])=>r.thermal.active.size>0).map(([k])=>k).sort();
  const groups=Math.max(1,Math.ceil(keys.length/quota)),start=(this.frame++%groups)*quota;
  this.allowed=new Set(keys.slice(start,start+quota));
 }
 admit(key){return this.allowed.delete(key)}
}
