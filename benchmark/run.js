import {WebGLRenderer} from 'three';
import {browserHardware} from '../src/kinds/structure/production/diagnostics.js';
import {createScenario} from './scenario.js';
import {scoreRun} from './score.mjs';

const $=id=>document.getElementById(id);
const show=(id,text)=>{$(id).textContent=text};
const status=text=>show('status',text);
const seconds=60;
const tower=new URLSearchParams(location.search).get('tower')==='1';
document.querySelectorAll('.scenarios a')[tower?1:0].setAttribute('aria-current','page');
if(tower)show('heading','Tower stress test');
const samples=new Float64Array(65536);
let renderer,scenario,hardware,report,phase='loading',started=0,previous=0,baseDrops=0;
let frameCount=0,updated=0,lastHud=0,hidden=false;
const runtimeErrors=[];
const addError=error=>{
  const msg=String(error?.message??error);
  if(!runtimeErrors.includes(msg)&&runtimeErrors.length<12)runtimeErrors.push(msg);
};
function fail(error){
  addError(error);
  if(phase==='running'||phase==='warming')finish();
  if(!report){
    phase='failed';
    status('Cannot start. '+String(error?.message??error));
    show('heading','Setup failed');
    $('intro').hidden=false;
    $('intro').querySelector('p').textContent='Check hardware acceleration and reload the page. Use the included launcher so workers can load.';
    $('start').disabled=true;
  }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&(phase==='running'||phase==='warming'))hidden=true;
});
window.addEventListener('error',ev=>{if(ev.message)addError(ev.message)});
window.addEventListener('unhandledrejection',ev=>addError(ev.reason));
$('world').addEventListener('webglcontextlost',()=>fail(Error('WebGL context lost.')));
$('retry').onclick=()=>location.reload();
$('save').onclick=()=>{
  if(!report)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.download='MAZAT-V59-RTX3060-'+(tower?'tower-':'city-')+report.startedUTC.replace(/[:.]/g,'-')+'.json';
  a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
};

function updateHud(ms){
  if(ms-lastHud<250&&ms<60000)return;
  show('elapsed',Math.min(seconds,ms/1000).toFixed(1));
  show('fps',((frameCount-updated)*1000/(ms-lastHud)).toFixed(1));
  updated=frameCount;lastHud=ms;
  let fragments=0;
  for(const e of scenario.session.rooms.values())fragments+=e.debris.records.size;
  show('fragments',fragments);show('waves',scenario.totals.waves);
  const live=scenario.session.network.stats();
  show('dark',live.blackouts);show('flood',live.flooded);
  $('progress').value=Math.min(seconds,ms/1000);
}
let startedUTC;
function finish(){
  if(report)return;
  phase='done';
  const data=scenario.summary();
  const gl=renderer.getContext();
  const metrics={renderer:hardware.renderer,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,
    hidden,expectedSeconds:seconds,droppedSteps:data.physics.droppedSteps-baseDrops,impacts:data.impacts,
    waves:data.waves,fractures:data.fractures,peakFragments:data.peakFragments,damagedBlocks:data.damagedBlocks,
    expectedZones:tower?20:16,utilities:data.utilities,
    errors:[...runtimeErrors,...data.errors]};
  const intervals=Array.from(samples.subarray(0,frameCount));
  const result=scoreRun({...metrics,intervals});
  report={build:'MAZAT V59',scenario:tower?'Tower / 20 storeys':'Four city blocks / 16 buildings',startedUTC:startedUTC||new Date().toISOString(),
    scope:'Visible WebGL2 canvas, fixed drawing buffer, desktop profile with adaptive physics and geometry. Animation frame intervals include the entire timed workload. No GPU timer or native game certification.',
    userAgent:navigator.userAgent,hardware,metrics,result,workload:data,frameIntervalsMs:intervals};
  show('verdict',result.verdict);$('verdict').dataset.state=result.verdict;
  for(const [id,value] of Object.entries({outFps:result.fps,outLow:result.onePercentLow,
      outP95:result.p95,outP99:result.p99,outWorst:result.max}))show(id,value.toFixed(2));
  show('outDropped',metrics.droppedSteps);show('outBroken',metrics.fractures);
  const u=metrics.utilities;
  show('outTrips',u.trips);show('outBursts',u.bursts);show('outIgnitions',u.ignitions);
  show('outDepth',(u.peakDepth*100).toFixed(1));show('outSprays',u.sprays);
  const notes=result.reasons.length?result.reasons.join(' '):'All RTX 3060 performance checks passed.';
  show('reasons',notes+' '+result.overBudget+' of '+result.frames+' frames exceeded 16.67 ms. '+result.hitches+' hitches.');
  $('results').hidden=false;
  status('Measured '+data.impacts+' direct impacts, '+data.waves+' shockwaves and up to '+data.peakFragments+' fragments.');
}
function frame(now){
  try{
    if(phase==='done'||phase==='failed')return;
    if(phase==='warming'&&now-started>=3000){
      phase='running';started=previous=now;startedUTC=new Date().toISOString();
      baseDrops=scenario.session.physics.metrics.droppedSteps;
      status('Recording all frame intervals · Keep this tab visible');
      scenario.trigger(0);scenario.draw(1/60,0,true);
    }else if(phase==='warming'){
      scenario.draw(Math.max(.001,(now-previous)/1000),0,false);previous=now;
    }else if(phase==='running'){
      const duration=now-started,dt=now-previous;previous=now;
      if(frameCount>=samples.length)throw Error('Sample buffer full.');
      samples[frameCount++]=dt;
      updateHud(duration);
      if(duration>=seconds*1000){finish();return}
      scenario.trigger(duration/1000);scenario.draw(dt/1000,duration/1000,true);
    }
    requestAnimationFrame(frame);
  }catch(e){fail(e)}
}
async function init(){
  renderer=new WebGLRenderer({canvas:$('world'),powerPreference:'high-performance',antialias:true});
  renderer.setPixelRatio(1);renderer.setSize(1920,1080,false);
  hardware=browserHardware(renderer);
  show('adapter',hardware.renderer||'Renderer unavailable');
  scenario=await createScenario(renderer,status,tower);
  phase='ready';
  const n=[...scenario.session.rooms.values()].reduce((n,e)=>n+e.meshes.size,0);
  status('Ready · '+(tower?'20 storeys · 4 vertical zones':'4 city blocks · 16 buildings')+' · '+n+' destructible modules · '+scenario.session.network.zones.size+' utility zones');
  $('start').disabled=false;
  $('start').onclick=()=>{
    if(phase!=='ready')return;
    $('start').disabled=true;$('intro').hidden=true;
    hidden=document.hidden;started=previous=performance.now();phase='warming';
    status('Warming up the renderer for three seconds');
    requestAnimationFrame(frame);
  };
}
init().catch(fail);
