import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendProfile,FrameCapture,probeCompute} from '../../src/kinds/structure/production/diagnostics.js';
test('hardware recommendations distinguish software, integrated and discrete',()=>{assert.equal(recommendProfile({renderer:'NVIDIA GeForce RTX 3060',cores:20}),'desktop');assert.equal(recommendProfile({renderer:'Intel Iris Xe Graphics',cores:8}),'integrated');assert.equal(recommendProfile({renderer:'SwiftShader',cores:16}),'conservative');assert.equal(recommendProfile({}),'auto')});
test('bounded capture computes true cadence percentiles and stops at cap',()=>{let now=0;const f=new FrameCapture(3,()=>now);f.start();for(const dt of [.01,.02,.03,.04])f.sample(dt);now=60;const r=f.stop();assert.equal(r.frames,3);assert.equal(r.p95,30);assert.equal(r.overBudget,2);assert.equal(r.fps,50);assert.equal(f.active,false)});
test('GPU probe gracefully handles unavailable and rejected adapters',async()=>{assert.equal((await probeCompute(null)).available,false);assert.equal((await probeCompute({requestAdapter:async()=>{throw Error('unavailable')}})).available,false)});
