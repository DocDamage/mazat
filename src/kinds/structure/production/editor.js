import {MATERIALS} from './materials.js';
import {NavigationGrid} from './navigation.js';
import {FrameGovernor} from './render-budget.js';
export function mountProductionEditor(root,{onProfile=()=>{},grid=new NavigationGrid(16,12),governor=new FrameGovernor(),metrics=()=>({}),onCell=null}={}){
 const panel=document.createElement('section');panel.className='mazat-production-editor';
 const title=document.createElement('h2');title.textContent='Destruction settings';panel.append(title);
 const label=document.createElement('label');label.textContent='Material ';
 const select=document.createElement('select');for(const id of Object.keys(MATERIALS)){const opt=document.createElement('option');opt.value=id;opt.textContent=id.replaceAll('_',' ');select.append(opt)}label.append(select);panel.append(label);
 const details=document.createElement('pre');panel.append(details);
 const update=()=>{const p=MATERIALS[select.value];details.textContent=JSON.stringify(p,null,2);onProfile(select.value,p)};
 select.addEventListener('change',update);
 const legend=document.createElement('p');legend.textContent=onCell?'Navigation occupancy: click a destination for the passerby.':'Navigation occupancy: click to toggle a blocked cell.';panel.append(legend);
 const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;canvas.setAttribute('aria-label','Navigation occupancy grid');panel.append(canvas);
 const ctx=canvas.getContext('2d'),draw=()=>{const w=canvas.width/grid.width,h=canvas.height/grid.height;for(let z=0;z<grid.height;z++)for(let x=0;x<grid.width;x++){ctx.fillStyle=grid.blocked[grid.index(x,z)]?'#b66b56':'#52695e';ctx.fillRect(x*w,z*h,w-1,h-1)}};
 canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*grid.width/r.width),z=Math.floor((e.clientY-r.top)*grid.height/r.height),i=grid.index(x,z);if(i>=0){if(onCell)onCell(x,z);else grid.set(x,z,!grid.blocked[i])}draw()});
 const output=document.createElement('output');panel.append(output);root.append(panel);update();draw();
 let lastRevision=grid.revision;const timer=setInterval(()=>{if(lastRevision!==grid.revision){lastRevision=grid.revision;draw()}output.textContent='Frame average '+governor.average.toFixed(1)+' ms · Quality '+governor.level+' · '+JSON.stringify(metrics())},500);
 return {dispose(){clearInterval(timer);panel.remove()},draw};
}
