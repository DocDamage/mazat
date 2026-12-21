import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {DEBRIS_PROFILES} from '../../../src/kinds/structure/advanced/debris-budget.js';
const file=process.argv[2];if(!file)throw Error('Supply Godot verify_v35_policy.gd output');
const line=readFileSync(file,'utf8').split(/\r?\n/).find(x=>x.startsWith('V35_POLICY '));if(!line)throw Error('Missing actual native policy output');
const native=JSON.parse(line.slice(11));assert.equal(native.length,DEBRIS_PROFILES.length);
const fields={physics:'physics',high:'high',mid:'mid',far:'far',near:'near_radius',medium:'mid_radius',distant:'far_radius',workers:'workers',uploads:'uploads',changes:'changes',shards:'shards',shadows:'shadows'};
for(let i=0;i<native.length;i++)for(const [js,gd] of Object.entries(fields))assert.equal(DEBRIS_PROFILES[i][js],native[i][gd],i+':'+js);
console.log('PASS 48 actual browser/native policy field comparisons (not exact rigid-body parity)');
