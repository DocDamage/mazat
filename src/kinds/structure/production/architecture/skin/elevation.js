import {STOREY} from './openings.js';
// One flat elevation per outline edge: traced openings dashed, approved solid.
const COLORS={kept:'#2f7d4f',moved:'#b26a00',retyped:'#b26a00',added:'#2b62b8',removed:'#b3261e'};
const safe=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export function overlaySVG(review,overlay){
 const S=36,pad=28,n=review.outline.length,height=(STOREY.foundation+STOREY.rise*review.floors)*S;
 const lengths=review.outline.map((a,i)=>{const b=review.outline[(i+1)%n];return Math.hypot(b[0]-a[0],b[1]-a[1])});
 const width=Math.max(12*S,...lengths.map(l=>l*S))+pad*2,row=height+pad*2,out=[];
 const rect=(o,y0,style)=>{const base=STOREY.foundation+STOREY.rise*o.floor;return '<rect x="'+(pad+o.from*S).toFixed(1)+'" y="'+(y0+height-(base+o.top)*S).toFixed(1)+'" width="'+((o.to-o.from)*S).toFixed(1)+'" height="'+((o.top-o.bottom)*S).toFixed(1)+'" '+style+'/>'};
 for(let edge=0;edge<n;edge++){
  const y=edge*row+pad;
  out.push('<text x="'+pad+'" y="'+(y-8)+'">Edge '+edge+(edge===review.front?' (front)':'')+', '+lengths[edge].toFixed(2)+' m, measured from its first corner</text>');
  out.push('<rect x="'+pad+'" y="'+y+'" width="'+(lengths[edge]*S).toFixed(1)+'" height="'+height.toFixed(1)+'" fill="#f3efe6" stroke="#6b6459"/>');
  for(let f=0;f<review.floors;f++){const ly=(y+height-(STOREY.foundation+STOREY.rise*f)*S).toFixed(1);out.push('<path d="M'+pad+' '+ly+'h'+(lengths[edge]*S).toFixed(1)+'" stroke="#c9c0b0"/>')}
  for(const r of overlay.rows.filter(r=>r.approved.edge===edge)){
   const o=r.approved,c=COLORS[r.status];
   if(r.traced)out.push(rect(r.traced,y,'fill="none" stroke="#444" stroke-dasharray="4 3"'));
   out.push(rect(o,y,'fill="'+c+'" fill-opacity=".25" stroke="'+c+'" stroke-width="2"'));
   out.push('<text x="'+(pad+o.from*S+3).toFixed(1)+'" y="'+(y+height-(STOREY.foundation+STOREY.rise*o.floor+o.top)*S+12).toFixed(1)+'" fill="'+c+'">'+safe(o.id)+' '+r.status+'</text>');
  }
  for(const o of overlay.removed.filter(o=>o.edge===edge))out.push(rect(o,y,'fill="'+COLORS.removed+'" fill-opacity=".12" stroke="'+COLORS.removed+'" stroke-dasharray="4 3"'));
 }
 // Explicit size, because the editor styles bare svg elements as small icons.
 const size='width:'+width.toFixed(0)+'px;height:'+(row*n).toFixed(0)+'px';
 return '<svg xmlns="http://www.w3.org/2000/svg" style="display:block;max-width:none;'+size+'" viewBox="0 0 '+width.toFixed(0)+' '+(row*n).toFixed(0)+'" font-family="sans-serif" font-size="11" role="img" aria-label="Traced and approved openings">'+out.join('')+'</svg>';
}
