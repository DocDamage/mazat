export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const len=a=>Math.hypot(...a);
export const unit=(a,f=[0,0,1])=>len(a)>1e-8?mul(a,1/len(a)):[...f];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
export const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export const damp=(a,b,k,dt)=>a+(b-a)*(-Math.expm1(-k*dt));
export function finite(x,min=-Infinity,max=Infinity){if(!Number.isFinite(x)||x<min||x>max)throw Error('Invalid numeric input');return x}
export function vec(v){if(!Array.isArray(v)||v.length!==3)throw Error('Expected vec3');return v.map(x=>finite(x))}
export class FixedStep {
 constructor(h=1/60,max=8){this.h=finite(h,0.001,0.1);this.max=finite(max,1,120);if(!Number.isInteger(max))throw Error('Integer steps required');this.acc=0;this.dropped=0}
 advance(dt,step){finite(dt,0);this.acc+=dt;let n=0;while(this.acc+1e-10>=this.h&&n<this.max){step(this.h);this.acc=Math.max(0,this.acc-this.h);n++}if(this.acc>=this.h){const lost=Math.floor(this.acc/this.h)*this.h;this.dropped+=lost;this.acc-=lost}return this.acc/this.h}
 reset(){this.acc=0;this.dropped=0}
}
// Analytic two-link IK; returns positions, not bone rotations.
export function twoLink(root,target,pole,a,b){[root,target,pole].forEach(vec);finite(a,1e-5);finite(b,1e-5);const d=sub(target,root),axis=unit(d);const r=clamp(len(d),Math.abs(a-b)+1e-6,a+b-1e-6);let p=sub(sub(pole,root),mul(axis,dot(sub(pole,root),axis)));if(len(p)<1e-7)p=cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0]);const x=(a*a-b*b+r*r)/(2*r);return {joint:add(root,add(mul(axis,x),mul(unit(p),Math.sqrt(Math.max(0,a*a-x*x))))),end:add(root,mul(axis,r)),reachable:Math.abs(r-len(d))<1e-5}}
// World-space intercept for constant acceleration, sampled then refined.
export function intercept({rider,velocity,gravity=[0,-9.81,0],socket,socketVelocity,window=1.5,radius=.25,maxRelativeSpeed=8}){[rider,velocity,gravity,socket,socketVelocity].forEach(vec);finite(window,.01,10);finite(radius,.001,10);finite(maxRelativeSpeed,0,100);const delta=t=>sub(add(add(rider,mul(velocity,t)),mul(gravity,.5*t*t)),add(socket,mul(socketVelocity,t)));const valid=t=>len(delta(t))<=radius&&len(sub(add(velocity,mul(gravity,t)),socketVelocity))<=maxRelativeSpeed;const n=Math.ceil(window*240);for(let i=0;i<=n;i++){const t=i*window/n;if(valid(t)){let lo=Math.max(0,t-window/n),hi=t;for(let j=0;j<20;j++){const m=(lo+hi)/2;if(valid(m))hi=m;else lo=m}return {time:hi,point:add(socket,mul(socketVelocity,hi)),relativeSpeed:len(sub(add(velocity,mul(gravity,hi)),socketVelocity))}}}return null}
