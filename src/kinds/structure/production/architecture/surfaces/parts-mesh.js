import {sheet} from '../form-mesh.js';
// A module made of several closed solids: panelled doors, lanterns, louvres.
// Parts: {p:'prism',s:slot,pts:[[x,y]..],z:[from,to],b:bevel,ax:'z'|'x'|'y'} and
// {p:'turn',s:slot,line:[[y,r]..],n:sides,at:[x,z],ax} and the folded sheet
// {p:'pleat',s:slot,low:[[x,z]..],high:[[x,z]..],y:[from,to],back:z}. `fine` parts are only
// drawn close by. pts must be convex. Slots: 0 wall, 1 inner, 2 trim.
const place={z:([x,y,z])=>[x,y,z],x:([x,y,z])=>[z,y,x],y:([x,y,z])=>[x,z,y]};
export function partsMesh(size,{parts},lod=0){
 const s=sheet();let list=parts.filter(q=>lod===0||!q.fine);if(!list.length)list=parts.slice(0,1);
 for(const [i,q] of list.entries()){
  // Neighbouring parts never share an edge, so every part stays a sealed solid.
  const from=s.count();
  const P=place[q.ax??'z'],face=(pts,out)=>s.face(pts.map(P),P(out),q.s??0);
  if(q.p==='prism'){
   const c=q.pts.reduce((a,p)=>[a[0]+p[0]/q.pts.length,a[1]+p[1]/q.pts.length],[0,0]),b=lod?0:q.b??0,[z0,z1]=q.z,n=q.pts.length;
   const inner=b?q.pts.map(([x,y])=>{const l=Math.hypot(x-c[0],y-c[1])||1,k=Math.min(.45,b*1.35/l);return [x+(c[0]-x)*k,y+(c[1]-y)*k]}):q.pts,mid=b?z1-Math.sign(z1-z0)*b:z1,dir=Math.sign(z1-z0);
   face(q.pts.map(([x,y])=>[x,y,z0]),[0,0,-dir]);face(inner.map(([x,y])=>[x,y,z1]),[0,0,dir]);
   for(let i=0;i<n;i++){
    const j=(i+1)%n,[a,d]=[q.pts[i],q.pts[j]],o=[(a[0]+d[0])/2-c[0],(a[1]+d[1])/2-c[1],0];
    face([[...a,z0],[...d,z0],[...d,mid],[...a,mid]],o);
    if(b)face([[...a,mid],[...d,mid],[...inner[j],z1],[...inner[i],z1]],[o[0],o[1],dir*.5]);
   }
  }else if(q.p==='turn'){
   const n=lod?Math.max(4,Math.ceil((q.n??10)/2)):q.n??10,[cx,cz]=q.at??[0,0],ring=([y,r])=>Array.from({length:n},(_,i)=>{const a=2*Math.PI*(i+.5)/n;return [cx+r*Math.cos(a),y,cz+r*Math.sin(a)]}),rings=q.line.map(ring);
   face(rings[0],[0,-1,0]);face(rings.at(-1),[0,1,0]);
   for(let k=0;k<rings.length-1;k++)for(let i=0;i<n;i++){
    const j=(i+1)%n,m=2*Math.PI*(i+1)/n,dr=q.line[k][1]-q.line[k+1][1],dy=q.line[k+1][0]-q.line[k][0];
    face([rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]],[Math.cos(m)*(Math.abs(dy)+1e-4),dr,Math.sin(m)*(Math.abs(dy)+1e-4)]);
   }
  }else if(q.p==='pleat'){
   // One folded sheet: the front line runs from low (at y0) to high (at y1),
   // the back is flat, so the whole sheet stays a single closed solid.
   const [y0,y1]=q.y,A=q.low.map(([x,z])=>[x,y0,z]),B=q.high.map(([x,z])=>[x,y1,z]),flat=p=>[p[0],p[1],q.back],m=A.length-1,dir=Math.sign(A[m][0]-A[0][0]);
   for(let i=0;i<m;i++){
    const dx=(A[i+1][0]-A[i][0])*dir,dz=A[i+1][2]-A[i][2];
    face([A[i],A[i+1],B[i+1],B[i]],[-dz*dir,0,dx]);face([flat(A[i]),flat(A[i+1]),flat(B[i+1]),flat(B[i])],[0,0,-1]);
    face([A[i],A[i+1],flat(A[i+1]),flat(A[i])],[0,-1,0]);face([B[i],B[i+1],flat(B[i+1]),flat(B[i])],[0,1,0]);
   }
   for(const [k,o] of [[0,-dir],[m,dir]])face([A[k],B[k],flat(B[k]),flat(A[k])],[o,0,0]);
  }else throw Error('Unknown part '+q.p);
  s.shrink(from,.0012+i*.00003);
 }
 const m=s.done();
 for(let i=0;i<m.pos.length;i++)if(Math.abs(m.pos[i])>size[i%3]/2+1e-4)throw Error('A part leaves its module: axis '+i%3+' '+m.pos[i].toFixed(3)+' of '+size[i%3]/2);
 return m;
}
