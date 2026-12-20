// Exact Float64 projection; same function is called locally and by workers.
export const distanceSq=(p,a,b)=>{const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2];return x*x+y*y+z*z};
export function projectStrain(work,{inv,components,iterations,stretch,compression,limit,strength=1}){
 const {base,points,ea,eb,rest,low,high,low2,high2,weightA,weightB,ratios,componentStats,rejected}=work;
 const n=inv.length,E=ea.length;
  points.set(base);
  let before=1,minBefore=1,moved=0;
  for(let j=0;j<E;j++){const d=Math.sqrt(distanceSq(base,ea[j],eb[j]))/rest[j];ratios[j]=d;before=Math.max(before,d);minBefore=Math.min(minBefore,d)}
  if(strength<=0||(before<=stretch&&minBefore>=compression))return {before,minBefore,moved:0,corrected:false,points};
  const limit2=limit*limit;
  for(let it=0;it<iterations;it++){
   for(let j=0;j<E;j++){
    const wa=weightA[j],wb=weightB[j];if(!wa&&!wb)continue;
    const a=ea[j],c=eb[j];let dx=points[c]-points[a],dy=points[c+1]-points[a+1],dz=points[c+2]-points[a+2];
    let sq=dx*dx+dy*dy+dz*dz,f;
    if(sq<1e-18){dx=base[c]-base[a];dy=base[c+1]-base[a+1];dz=base[c+2]-base[a+2];sq=dx*dx+dy*dy+dz*dz;if(sq<1e-12)continue;f=-low[j]/Math.sqrt(sq)}
    else if(sq<low2[j]||sq>high2[j]){const len=Math.sqrt(sq);f=(len-Math.max(low[j],Math.min(high[j],len)))/len}
    else continue;
    dx*=f;dy*=f;dz*=f;
    points[a]+=dx*wa;points[a+1]+=dy*wa;points[a+2]+=dz*wa;
    points[c]-=dx*wb;points[c+1]-=dy*wb;points[c+2]-=dz*wb;
   }
   for(let i=0,k=0;i<n;i++,k+=3)if(inv[i]){
    const dx=points[k]-base[k],dy=points[k+1]-base[k+1],dz=points[k+2]-base[k+2],sq=dx*dx+dy*dy+dz*dz;
    if(sq>limit2){const f=limit/Math.sqrt(sq);points[k]=base[k]+dx*f;points[k+1]=base[k+1]+dy*f;points[k+2]=base[k+2]+dz*f}
   }
  }
  componentStats.fill(1);rejected.fill(0);
  for(let j=0;j<E;j++){
   const k=components[ea[j]/3]*4,x=ratios[j],y=Math.sqrt(distanceSq(points,ea[j],eb[j]))/rest[j];
   componentStats[k]=Math.max(componentStats[k],x);componentStats[k+1]=Math.max(componentStats[k+1],y);
   componentStats[k+2]=Math.min(componentStats[k+2],x);componentStats[k+3]=Math.min(componentStats[k+3],y);
  }
  for(let i=0,k=0;i<n;i++,k+=4)if(componentStats[k+1]>Math.max(1.25,componentStats[k]+.001)||componentStats[k+3]<Math.min(.67,componentStats[k+2]-.001))rejected[i]=1;
  for(let i=0,k=0;i<n;i++,k+=3){
   const f=rejected[components[i]]?1:1-strength;
   for(let c=k;c<k+3;c++)points[c]+=(base[c]-points[c])*f;
   const dx=points[k]-base[k],dy=points[k+1]-base[k+1],dz=points[k+2]-base[k+2];if(dx*dx+dy*dy+dz*dz>1e-12)moved++;
  }
  return {before,minBefore,moved,corrected:true,points};
}
