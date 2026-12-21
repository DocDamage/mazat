import {test} from 'node:test';
import assert from 'node:assert/strict';
import {utilityWorkload} from './utility-load.mjs';
import {scoreRun} from './score.mjs';

const renderer = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const ms = 1000 / 60;
const good = {
  intervals: new Float64Array(3600).fill(ms), renderer, width:1920, height:1080, hidden:false,
  droppedSteps:0, impacts:12, waves:12, fractures:32, peakFragments:64, damagedBlocks:4,
  expectedZones:16, utilities:{zones:16,pipeHits:1,powerHits:1,arcs:1,trips:1,bursts:1,
    ignitions:1,sprays:1,peakBlackouts:1,peakFlooded:1,peakDepth:.01,peakWater:1},
  errors:[], expectedSeconds:60
};
const score = args => scoreRun({...good, ...args});
test('60 Hz sustained on an eligible adapter passes both gates', () => {
  const report = score({});
  assert.equal(report.verdict, 'PASS');
  assert.deepEqual(report.reasons, []);
  assert.ok(Math.abs(report.fps - 60) < 1e-8);
  assert.equal(report.strictZeroOverrun, true);
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
});
test('normal timestamp rounding is separate from strict overrun count', () => {
  const intervals = Array.from({length:3600}, (_,i) => i%3 ? 16.7 : 16.6);
  const copy = intervals.slice();
  const report = score({intervals});
  assert.equal(report.verdict, 'PASS');
  assert.equal(report.strictZeroOverrun, false);
  assert.equal(report.overBudget, 2400);
  assert.equal(report.p50, 16.7);
  assert.ok(Math.abs(report.onePercentLow - 1000/16.7) < 1e-8);
  assert.deepEqual(intervals, copy);
  assert.equal(score({intervals:new Float64Array(3597).fill(1000 / 59.94)}).verdict, 'PASS');
});
test('a hitch fails even when the average and p99 pass', () => {
  const intervals = Array(3600).fill(ms);
  intervals[0] = 2*ms;
  intervals[1] = intervals[2] = 0.5*ms;
  const result = score({intervals});
  assert.equal(result.hitches, 1);
  assert.equal(result.p99, ms);
  assert.equal(result.max, 2*ms);
  assert.equal(result.verdict, 'FAIL');
});
test('p99, average FPS and dropped physics steps independently fail', () => {
  const intervals = Array(3600).fill(ms);
  intervals.fill(19,0,50).fill(2*ms-19,50,100);
  assert.equal(score({intervals}).verdict, 'FAIL');
  assert.equal(score({intervals:new Float64Array(3570).fill(60000/3570)}).verdict, 'FAIL');
  assert.equal(score({droppedSteps:1}).verdict, 'FAIL');
});
test('software, masked, Ti, mobile and incorrect adapters cannot verify a 3060', () => {
  for (const name of ['SwiftShader', 'GeForce RTX 3060 Ti', 'RTX 3060Ti', 'RTX 3060 Laptop GPU',
      'Generic GPU', 'RTX 30600', 'GeForce RTX 3060 Software', 'Intel Iris Xe', null]) {
    assert.equal(score({renderer:name}).verdict,'INVALID',name);
  }
});
test('hidden or interrupted runs, nonstandard resolution and insufficient destruction never pass', () => {
  for (const args of [
    {hidden:true}, {impacts:11}, {waves:11}, {fractures:31}, {damagedBlocks:3}, {errors:['context lost']},
    {peakFragments:63}, {width:1280,height:720}, {expectedSeconds:10}, {droppedSteps:NaN},
    {intervals:good.intervals.slice(0,3500)}, {intervals:Array(4000).fill(ms)}, {intervals:[]},
    {intervals:[NaN]}, {intervals:[0]}, {intervals:[Infinity]}, {intervals:Array(3600)}
  ]) {
    const report = score(args);
    assert.equal(report.verdict, 'INVALID');
    assert.equal(report.strictZeroOverrun, false);
    assert.deepEqual(JSON.parse(JSON.stringify(report)), report);
  }
});
test('ten-second smoke runs retain diagnostic frame metrics', () => {
  const report = score({intervals:Array(600).fill(ms), expectedSeconds:10});
  assert.equal(report.verdict,'INVALID');
  assert.equal(report.frames,600);
  assert.equal(report.p95,ms);
});
test('city and tower require their full utility networks',()=>{
  assert.equal(score({expectedZones:20,utilities:{...good.utilities,zones:20}}).verdict,'PASS');
  for(const options of [
    {utilities:null}, {utilities:{}}, {expectedZones:20}, {expectedZones:undefined},
    {expectedZones:17,utilities:{...good.utilities,zones:17}}
  ])assert.equal(score(options).verdict,'INVALID');
});
test('low utility activity and invalid counters never certify 60 FPS',()=>{
  for(const [key,value] of Object.entries(good.utilities)){
    for(const n of [0,NaN,-1,undefined,String(value)]){
      const report=score({utilities:{...good.utilities,[key]:n}});
      assert.equal(report.verdict,'INVALID',key);
      assert.equal(report.strictZeroOverrun,false,key);
    }
  }
  for(const change of [{peakDepth:.009},{peakFlooded:17},{peakBlackouts:17},{trips:1.5}]){
    assert.equal(score({utilities:{...good.utilities,...change}}).verdict,'INVALID');
  }
});
function mockBench(tower){
  let state={trips:3,arcs:2,ignitions:1,sprays:1,bursts:1,waterDamage:0,blackouts:0,flooded:0,water:0};
  const events=[],errors=[],zones=new Map(),rooms=new Map(),calls=[];
  for(let i=0;i<(tower?20:16);i++){
    const key='zone'+i,roles={};
    for(const id of ['pipe','wire','panel'])roles[id]=[{id,key}];
    zones.set(key,{key,floor:tower?i:0,powered:true,pressure:1,depth:0,roles});
    rooms.set(key,{rt:{health:new Map([['pipe',3],['wire',4],['panel',2]])}});
  }
  const network={zones,stats:()=>({...state}),command:(key,id)=>{calls.push([key,id]);return true},
    strike:async(key,id)=>{calls.push([key,id]);return true}};
  const bench=utilityWorkload({network,rooms},tower,events,e=>errors.push(e));
  return {bench,network,state,events,calls,errors,zones,rooms};
}
test('only timed solver activity counts, independent of scheduled actions',async()=>{
  for(const tower of [false,true]){
    const {bench,zones,state,events}=mockBench(tower);
    bench.trigger(0);bench.trigger(.15);bench.trigger(.3);
    assert.equal(bench.summary().pipeHits,0);
    await Promise.resolve();await Promise.resolve();
    assert.equal(bench.summary().pipeHits,1);
    assert.equal(bench.summary().bursts,0);
    assert.equal(bench.summary().ignitions,0);
    zones.get('zone0').depth=.16;
    state.flooded=2;state.blackouts=4;state.water=1;state.ignitions++;
    bench.sample(1);
    zones.get('zone0').depth=.02;
    state.flooded=0;state.blackouts=0;state.water=.2;
    bench.sample(2);
    const report=bench.summary();
    assert.equal(report.ignitions,1);assert.equal(report.peakDepth,.16);
    assert.equal(report.peakBlackouts,4);assert.equal(report.peakFlooded,2);
    assert.equal(report.peakWater,1);assert.equal(events[1].state,'committed');
  }
});
test('inaccessible or refused pipes cannot register as successful hits',async()=>{
  const {bench,network,rooms,events}=mockBench(false);
  network.strike=async()=>false;
  for(const entry of rooms.values())entry.rt.inFlight=true;
  bench.trigger(0);bench.trigger(.15);bench.trigger(.3);
  assert.equal(events.length,1);
  for(const entry of rooms.values())entry.rt.inFlight=false;
  bench.trigger(.6);
  await Promise.resolve();await Promise.resolve();
  assert.equal(bench.summary().pipeHits,0);
  assert.equal(events[1].state,'deferred');
  bench.trigger(3);assert.equal(events[2].state,'expired');
});
test('zone count mismatch stops setup before measurement',()=>{
  assert.throws(()=>utilityWorkload({network:{zones:new Map()}},true,[],()=>{}),/20 occupied/);
});
