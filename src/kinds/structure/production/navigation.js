export class NavigationGrid{
 constructor(width,height){if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>65536)throw Error('Invalid nav grid');this.width=width;this.height=height;this.blocked=new Uint8Array(width*height);this.revision=0;this.prev=new Int32Array(width*height);this.queue=new Int32Array(width*height)}
 index(x,z){return Number.isInteger(x)&&Number.isInteger(z)&&x>=0&&z>=0&&x<this.width&&z<this.height?z*this.width+x:-1}
 set(x,z,b){const i=this.index(x,z);if(i<0)return false;const v=+!!b;if(this.blocked[i]!==v){this.blocked[i]=v;this.revision++}return true}
 replace(next){if(next.length!==this.blocked.length)throw Error('Invalid occupancy buffer');let changed=false;for(let i=0;i<next.length;i++)if(this.blocked[i]!==next[i]){changed=true;break}if(changed){this.blocked.set(next);this.revision++}return changed}
 // Connected open areas in cell order. `skip` leaves cells such as doorways out.
 regions(skip=()=>false){
  const seen=this.prev.fill(-1),q=this.queue,out=[],w=this.width;
  for(let s=0;s<this.blocked.length;s++){
   if(this.blocked[s]||seen[s]===0||skip(s))continue;
   let n=1;q[0]=s;seen[s]=0;
   for(let i=0;i<n;i++){const p=q[i],x=p%w;for(const [k,ok] of [[p-1,x>0],[p+1,x<w-1],[p-w,p>=w],[p+w,p+w<this.blocked.length]])if(ok&&!this.blocked[k]&&seen[k]!==0&&!skip(k)){seen[k]=0;q[n++]=k}}
   out.push([...q.subarray(0,n)]);
  }
  return out;
 }
 route(start,end,max=4096){
  const a=this.index(...start),b=this.index(...end);if(a<0||b<0||this.blocked[a]||this.blocked[b])return null;
  const prev=this.prev.fill(-1),q=this.queue;let count=1;q[0]=a;prev[a]=a;
  for(let i=0;i<count&&i<Math.min(max,this.queue.length);i++){
   const p=q[i];if(p===b){const path=[];let k=b;while(k!==a){path.push([k%this.width,Math.floor(k/this.width)]);k=prev[k]}path.push(start);return path.reverse()}
   const x=p%this.width,z=Math.floor(p/this.width);for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=this.index(x+dx,z+dz);if(n>=0&&prev[n]===-1&&!this.blocked[n]){prev[n]=p;q[count++]=n}}
  }return null
 }
}
