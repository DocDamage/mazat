import {buildRegionalKit} from '../src/kinds/structure/production/architecture/regions.js';
import {regionalLoader} from '../src/kinds/structure/production/architecture/region-runtime.js';
import * as T from 'three';
import {ProductionSession} from '../src/kinds/structure/production/session.js';
import {utilityWorkload} from './utility-load.mjs';
import {selection} from '../src/kinds/structure/production/architecture/catalog.js';
import {warmShaders} from '../src/kinds/structure/production/render-budget.js';

// Each city block has four building lots with real structural and interior members.
// The same elapsed-time schedule is used at all refresh rates.
const sites = [
  [-8,-8,'modern'], [8,-8,'wasteland'], [8,8,'japanese'], [-8,8,'classical']
];
const targets=['f0_frontjamb0','f0_side0','f0_rear','f0_frontjamb2'];
const terrainColor=0x262d37;
function surround(scene) {
  const floor = new T.Mesh(new T.PlaneGeometry(170,170),new T.MeshStandardMaterial({color:terrainColor}));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.28;
  scene.add(floor);
  const grid=new T.GridHelper(112,56,0x444e59,0x394049);
  grid.position.y=-.27;
  scene.add(grid);
  const sun=new T.DirectionalLight(0xffeed2,2.65);
  sun.position.set(-12,21,7);
  scene.add(sun,new T.HemisphereLight(0xeaf5ff,0x9b8981,1.95));
  scene.background=new T.Color(0x212830);
  scene.fog=new T.FogExp2(0x212830,.013);
}

// Select a face on the canonical mesh, including when the visual LOD is instanced.
function surface(mesh) {
  mesh.updateWorldMatrix(true,false);
  const at=mesh.getWorldPosition(new T.Vector3());
  const ray=new T.Raycaster(at.clone().add(new T.Vector3(5,7,9)),
      new T.Vector3(-5,-7,-9).normalize());
  ray.layers.enable(1);
  const hit=ray.intersectObject(mesh,false)[0];
  if(!hit?.face)return null;
  const n=hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(mesh.matrixWorld));
  return {point:hit.point.toArray(),normal:n.toArray()};
}
export async function createScenario(renderer,status,tower=false) {
  const scene=new T.Scene();
  surround(scene);
  const camera=new T.PerspectiveCamera(61,16/9,.1,180);
  const session = new ProductionSession(scene,{profile:'desktop'});
  const blocks=[];
  if(tower){
    status('Loading 20 floors and the lift');
    const kit=await buildRegionalKit({...selection('tower'),building:{floors:20}},{legacy:false});
    await session.addAuthored(regionalLoader(kit));
    for(const [key,room] of session.rooms)blocks.push({key,room,x:0,z:0,pending:null});
  }else{
    status('Loading four city blocks and connected utilities');
    const composition=sites.map(([x,z,style])=>({...selection('city_block',style),position:[x,0,z],rotation:0}));
    const kit=await buildRegionalKit(selection('city_block'),{legacy:false,composition});
    await session.addAuthored(regionalLoader(kit));
    for(const [i,[x,z]] of sites.entries()){
      const prefix='p'+i+'_';
      const target=[...session.rooms].find(([,room])=>room.meshes.has(prefix+'lot0_foundation'));
      if(!target)throw Error('Missing block '+i);
      const [key,room]=target;
      blocks.push({key,room,x,z,prefix,pending:null});
    }
  }
  const aim=new T.Vector3();
  const totals={impacts:0,waves:0,heatInputs:0,skippedHits:0,refusedHits:0,
    peakFragments:0,peakPhysical:0,peakTriangles:0,peakDrawCalls:0,bursts:0};
  const events=[],errors=[];
  const record=e=>{const message=String(e?.message??e);if(!errors.includes(message)&&errors.length<16)errors.push(message)};
  const utilities=utilityWorkload(session,tower,events,record);
  const qualityFrames=[0,0,0,0];
  let nextBurst=0;
  function orbit(sec){
    if(tower){
      const angle=sec*.16, y=27.5-22*Math.cos(sec*.15);
      camera.position.set(17*Math.sin(angle),y+6.5,17*Math.cos(angle));
      camera.lookAt(0,y,0);return;
    }
    const angle=.67+sec*.111, distance=21.5+4.2*Math.cos(.31*sec);
    camera.position.set(Math.sin(angle)*distance,10.5+3.9*Math.cos(.31*sec),Math.cos(angle)*distance);
    aim.set(3*Math.sin(angle),1.0,3*Math.cos(angle));
    camera.lookAt(aim);
  }
  function draw(dt,sec,measure){
    orbit(sec);
    session.tick(dt,camera.position);
    renderer.render(scene,camera);
    if(!measure)return;
    utilities.sample(sec);
    if(session.error)record(session.error);
    let fragments=0;
    for(const room of session.rooms.values())fragments+=room.debris.records.size;
    totals.peakFragments=Math.max(totals.peakFragments,fragments);
    totals.peakPhysical=Math.max(totals.peakPhysical,session.physics.active.size);
    totals.peakTriangles=Math.max(totals.peakTriangles,renderer.info.render.triangles);
    totals.peakDrawCalls=Math.max(totals.peakDrawCalls,renderer.info.render.calls);
    qualityFrames[session.governor.level]++;
  }
  function impacts(block,i,sec){
    const {room,key,pending}=block;
    if(!pending)return;
    if(sec>pending.expires){totals.skippedHits++; block.pending=null; return}
    if(room.rt.inFlight||room.task)return;
    const start=pending.number;
    for(let n=0;n<16;n++){
      const index=(start+n)%16;
      const lot=(index+i)%4;
      const id=tower?['front_left','front_right','east_jamb0','west_wall','front_glass','canopy','display','console','east_glass','east_jamb2','rear_left','rear_right','front_header','post_left_front','post_right_front','partition_west'][index]:block.prefix+'lot'+lot+'_'+targets[Math.floor(index/4)];
      const mesh=room.meshes.get(id);
      if(!mesh?.visible||room.rt.health.get(id)<=0)continue;
      const hit=surface(mesh);
      if(!hit)continue;
      block.pending=null;
      const event={sec,block:i,id,kind:'impact',state:'pending'};
      events.push(event);
      session.impact(key,id,hit.point,hit.normal,385).then(result=>{
        if(result&&!result.duplicate){totals.impacts++;event.state='committed'}
        else {totals.skippedHits++;event.state='ignored'}
      }).catch(err=>{
        totals.refusedHits++;event.state='refused';event.reason=String(err?.message??err);
        if(!/Geometry preparation refused|Geometry commit refused/.test(event.reason))record(err);
      });
      return;
    }
    totals.skippedHits++;
    block.pending=null;
  }
  function trigger(sec) {
    utilities.trigger(sec);
    // Four simultaneous strikes, heat exposure and a moving wave origin.
    // Every fourth burst spans a shared block boundary.
    if(sec>=nextBurst&&totals.bursts<16){
      const b=totals.bursts++;
      nextBurst=(b+1)*3.72;
      const band=Math.floor((27.5-22*Math.cos(sec*.15))/2.8);
      if(tower){
        for(const zone of [0,1,2,3]){
          const level=5*zone+((b+zone*2)%5);
          blocks[level].pending={number:Math.floor(b/5),expires:sec+2.8};
        }
      }else for(const block of blocks)block.pending={number:b,expires:sec+2.8};
      const {x,z,key,room}=blocks[b%4];
      const lot=(b+Math.floor(b/4))%4;
      const center=[x+(lot%2?4.5:-4.5),1.3,z+(lot>1?4.5:-4.5)];
      if(b%4===3)center[0]=0;
      if(tower)center.splice(0,3,0,band*2.8+1.4,4.7);
      const origins=b%4===3?[center,[0,center[1],-center[2]]]:[center];
      for(const point of origins)if(session.waveAt(point)){
        totals.waves++;events.push({sec,kind:'shockwave',point});
      }
      const id=tower?'canopy':blocks[b%4].prefix+'lot'+lot+'_f0_canopy';
      if(!room.rt.inFlight&&room.rt.health.get(id)>0&&session.heat(key,id))totals.heatInputs++;
    }
    blocks.forEach((block,i)=>impacts(block,i,sec));
  }
  function summary(){
    const damage=[...session.rooms].map(([key,room])=>{
      let broken=0,damaged=0;
      for(const [id,hp] of room.rt.health){
        if(hp<=0)broken++;
        if(hp<room.rt.maximum.get(id))damaged++;
      }
      return {key,modules:room.meshes.size,damaged,broken,fragments:room.debris.records.size};
    });
    return {...totals,utilities:utilities.summary(),damage,qualityFrames,events,errors,fractures:damage.reduce((n,b)=>n+b.broken,0),
      damagedBlocks:tower?[0,1,2,3].filter(i=>damage.slice(5*i,5*i+5).some(b=>b.damaged>0)).length:blocks.filter(b=>damage.some(d=>d.key===b.key&&d.damaged>0)).length,
      session:session.stats(),waveEngine:session.wave.stats,physics:{...session.physics.metrics}};
  }
  status('Compiling materials and loading physics');
  orbit(0);
  await warmShaders(renderer,scene,camera);
  draw(1/60,0,false);
  return {draw,trigger,summary,record,totals,session};
}
