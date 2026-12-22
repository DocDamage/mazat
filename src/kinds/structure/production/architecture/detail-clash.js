import {Quaternion,Vector3} from 'three';
// Exact overlap of two finished pieces, boxes or tapered prisms at any angle.
export function solidOf(row){
 const q=new Quaternion(...row.rotation),c=new Vector3(...row.center),[w,h,d]=row.size.map(v=>v/2),form=row.shape==='form'&&row.taper!==undefined,shape=form&&row.taper<1-1e-6?'taper':row.shape??'box';
 // A round post is measured as the box inside its silhouette.
 const k=shape==='round'?.86:1,ax=(row.apex??0)*w*2,top=shape==='taper'?(row.taper??0)*w:shape==='cone'?0:w*k,tz=shape==='cone'?0:d*k;
 const local=[[-w*k,-h,-d*k],[w*k,-h,-d*k],[-w*k,-h,d*k],[w*k,-h,d*k],[ax-top,h,-tz],[ax+top,h,-tz],[ax-top,h,tz],[ax+top,h,tz]];
 const dir=v=>new Vector3(...v).applyQuaternion(q),X=dir([1,0,0]),Y=dir([0,1,0]),Z=dir([0,0,1]);
 const slopes=shape==='taper'?[[w+ax-top,-1],[w-ax-top,1]].map(([run,s])=>dir([s*2*h,run,0]).normalize()):shape==='cone'?[-1,1].flatMap(s=>[dir([s*2*h,w,0]).normalize(),dir([0,d,s*2*h]).normalize()]):[];
 const points=local.map(v=>new Vector3(...v).applyQuaternion(q).add(c)),lo=[0,1,2].map(i=>Math.min(...points.map(p=>p.getComponent(i)))),hi=[0,1,2].map(i=>Math.max(...points.map(p=>p.getComponent(i))));
 const edges=shape==='taper'?[X,Z,...[[ax-top+w,2*h],[ax+top-w,2*h]].map(([a,b])=>dir([a,b,0]).normalize())]:[X,Y,Z];
 return {id:row.id,points,lo,hi,normals:[X,Y,Z,...slopes],edges};
}
// Least depth to separate them, or 0 when they are apart.
export function depth(a,b){
 for(let i=0;i<3;i++)if(a.lo[i]>=b.hi[i]||b.lo[i]>=a.hi[i])return 0;
 let least=Infinity;
 const test=n=>{
  const range=s=>{let lo=Infinity,hi=-Infinity;for(const p of s.points){const v=p.dot(n);if(v<lo)lo=v;if(v>hi)hi=v}return [lo,hi]};
  const [a0,a1]=range(a),[b0,b1]=range(b);least=Math.min(least,a1-b0,b1-a0);return least>0;
 };
 for(const n of [...a.normals,...b.normals])if(!test(n))return 0;
 for(const e of a.edges)for(const f of b.edges){const n=new Vector3().crossVectors(e,f);if(n.lengthSq()>1e-6&&!test(n.normalize()))return 0}
 return least;
}
