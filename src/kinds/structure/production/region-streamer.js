// Opt-in hysteretic camera/actor streaming. One asynchronous lifecycle action
// per scheduling interval; a failed write leaves the live room untouched.
export class RegionStreamer{
 constructor(session,{enter=14,exit=24,interval=.5,report=()=>{}}={}){
  if(!(enter>0&&exit>enter&&interval>=.1))throw Error('Invalid streaming thresholds');
  this.session=session;this.enter2=enter**2;this.exit2=exit**2;this.interval=interval;this.report=report;this.rows=new Map();this.clock=0;this.pending=null;this.enabled=false
 }
 register(id,offset,vault,sourceLoader=null){if(this.rows.size>=4||this.rows.has(id)||!Array.isArray(offset)||offset.length!==3||!offset.every(Number.isFinite))throw Error('Invalid stream region');this.rows.set(id,{offset:[...offset],vault,sourceLoader})}
 tick(dt,view){
  if(!this.enabled||this.pending||this.session.closed||!Number.isFinite(dt)||dt<=0)return;
  this.clock+=dt;if(this.clock<this.interval)return;this.clock=0;if(!this.session.settled())return;
  for(const [id,r] of this.rows){
   if(id===this.session.primaryRoom)continue;
   const d=(view.x-r.offset[0])**2+(view.z-r.offset[2])**2,active=this.session.rooms.has(id);
   // Pin regions occupied by an actor (including an active ragdoll).
   const occupied=[...this.session.gameplay.actors.values()].some(a=>(a.mesh.position.x-r.offset[0])**2+(a.mesh.position.z-r.offset[2])**2<36);
   if(active&&(d<=this.exit2||occupied)||!active&&d>=this.enter2)continue;
   this.pending=(active?this.session.unloadRoom(id,r.vault):this.session.reloadRoom(id,r.vault,r.sourceLoader))
    .then(()=>this.report(id,active?'unloaded':'loaded')).catch(e=>this.report(id,e.message)).finally(()=>this.pending=null);
   break
  }
 }
}
