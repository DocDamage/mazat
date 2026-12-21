// Abstract game service graph, never a real-world utility model.
export class Utilities {
 constructor(nodes){
  if(!Array.isArray(nodes)||nodes.length>512)throw Error('Invalid services');this.nodes=new Map();this.broken=new Set();this.online=new Set();
  for(const n of nodes){if(typeof n.id!=='string'||this.nodes.has(n.id)||!['power','water','emergency'].includes(n.service)||!Array.isArray(n.links)||n.links.length>16)throw Error('Invalid service node');this.nodes.set(n.id,structuredClone(n))}
  for(const n of this.nodes.values())for(const id of n.links)if(this.nodes.get(id)?.service!==n.service)throw Error('Invalid service link');
  this.update()
 }
 update(health=null){
  const before=this.online,next=new Set(),queue=[];const available=n=>!this.broken.has(n.id)&&(!n.piece||!health||health.get(n.piece)>0);
  for(const n of this.nodes.values())if(n.source&&available(n)){next.add(n.id);queue.push(n.id)}
  for(let i=0;i<queue.length;i++)for(const id of this.nodes.get(queue[i]).links){if(!next.has(id)&&available(this.nodes.get(id))){next.add(id);queue.push(id)}}
  this.online=next;return [...this.nodes.keys()].filter(id=>before.has(id)!==next.has(id)).map(id=>({id,online:next.has(id),service:this.nodes.get(id).service}))
 }
 setBroken(id,value=true){if(!this.nodes.has(id))throw Error('Unknown service');if(value)this.broken.add(id);else this.broken.delete(id)}
 save(){return [...this.broken]}
 restore(ids){if(!Array.isArray(ids)||ids.some(id=>!this.nodes.has(id)))throw Error('Invalid services save');this.broken=new Set(ids);this.update()}
}
