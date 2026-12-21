// All faults use the same controls and damage transactions as the Studio.
// No artificial change to health, depth, heat, breaker or workload counters.
const timeline = [
  [.15,'overload',2], [.3,'pipe',1], [.8,'wire',3], [2.2,'pipe',2],
  [4.5,'sprinkler',0], [6,'panel',1], [8,'pipe',3], [10,'tap',0],
  [13,'wire',2], [16,'pipe',0], [19,'sprinkler',1], [21,'overload',0],
  [24,'pipe',2], [27,'panel',0], [30,'pipe',3], [33,'sprinkler',3],
  [36,'pipe',1], [40,'wire',1], [43,'pipe',0], [46,'sprinkler',2],
  [49,'pipe',3], [52,'overload',1], [55,'pipe',1], [57,'sprinkler',0]
];
const cumulative = ['trips','arcs','bursts','ignitions','sprays','waterDamage'];
const hardware = new Set(['panel','wire','pipe']);
export function utilityWorkload(session,tower,events,record){
  const network=session.network, width=tower?5:4;
  const all=[...network.zones.values()].sort((a,b)=>a.floor-b.floor||a.key.localeCompare(b.key));
  if(all.length!==width*4)throw Error('Expected '+(width*4)+' occupied utility zones.');
  const bands=Array.from({length:4},(_,i)=>all.slice(i*width,(i+1)*width));
  const jobs=timeline.map(([due,action,band],i)=>({due,action,band,index:(i+1)%width,attempts:0}));
  const counts={zones:all.length,pipeHits:0,powerHits:0,commands:0,peakBlackouts:0,peakFlooded:0,peakDepth:0,peakWater:0};
  let base=null,cursor=0,nextSample=0;
  const working=new Set();
  function trigger(sec){
    base??=network.stats();
    // Submit at most one fault per frame and two concurrently. Busy
    // regions can become available again before the 2.5-second deadline.
    if(cursor===jobs.length||sec<jobs[cursor].due)return;
    const job=jobs[cursor],{action,band,index,due}=job;
    if(sec>due+2.5||job.attempts>=4){
      events.push({sec,kind:'utility',action,band,state:'expired'});cursor++;return;
    }
    if(job.pending||working.size>=2)return;
    for(let n=0;n<width;n++){
      const zone=bands[band][(index+n+job.attempts)%width];
      if(!hardware.has(action)){
        if((action==='overload'&&(!zone.powered||zone.overload))||
           (action==='sprinkler'&&(!zone.pressure||zone.spraying))||
           (action==='tap'&&(!zone.pressure||zone.tapOpen)))continue;
        if(!network.command(zone.key,action))continue;
        counts.commands++;
        events.push({sec,kind:'utility',action,zone:zone.key,state:'accepted'});cursor++;return;
      }
      if(action==='pipe'?(!zone.pressure||zone.leaking):!zone.powered)continue;
      const ready=zone.roles[action]?.some(ref=>{
        const entry=session.rooms.get(ref.key);
        return entry && !entry.rt.inFlight && !entry.task && entry.rt.health.get(ref.id)>0;
      });
      if(!ready)continue;
      const event={sec,kind:'utility',action,zone:zone.key,state:'pending'};
      events.push(event);
      job.attempts++;
      working.add(job);
      job.pending=true;
      network.strike(zone.key,action).then(ok=>{
        event.state=ok?'committed':'deferred';
        if(ok){
          counts[action==='pipe'?'pipeHits':'powerHits']++;
          if(jobs[cursor]===job)cursor++;
        }
      }).catch(e=>{
        event.state='refused';event.reason=String(e?.message??e);
        if(!/Geometry preparation refused|Geometry commit refused/.test(event.reason))record(e);
      }).finally(()=>{job.pending=false;working.delete(job)});
      return;
    }
  }
  function sample(sec){
    if(sec<nextSample)return;
    nextSample=sec+.075;
    const s=network.stats();
    counts.peakBlackouts=Math.max(counts.peakBlackouts,s.blackouts);
    counts.peakFlooded=Math.max(counts.peakFlooded,s.flooded);
    counts.peakWater=Math.max(counts.peakWater,s.water);
    for(const z of all)counts.peakDepth=Math.max(counts.peakDepth,z.depth);
  }
  function summary(){
    const end=network.stats();
    const totals={...counts};
    for(const key of cumulative)totals[key]=end[key]-(base?.[key]??end[key]);
    return {...totals,end};
  }
  return {trigger,sample,summary};
}
