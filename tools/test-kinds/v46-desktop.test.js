import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateDesktopRuntime} from '../kinds/production/desktop-runtime.mjs';
import {zipSync,unzipSync,strToU8} from 'fflate';
const base='src/integration/godot-structures/';
test('V46 desktop exporter ships its real production scene and every transitive Godot preload',()=>{
 const source=readFileSync(new URL('../../site/prepare.mjs',import.meta.url),'utf8');
 const paths=[...source.matchAll(/"(src\/integration\/godot-structures\/[^"]+)"/g)].map(m=>m[1]);
 const pack=unzipSync(zipSync(Object.fromEntries(paths.map(path=>[path,readFileSync(new URL('../../'+path,import.meta.url))]))));
 const checked=validateDesktopRuntime(pack);
 assert(checked.scripts>40&&checked.dependencies>50);
 const broken={...pack};delete broken[base+'architecture_mechanisms.gd'];
 assert.throws(()=>validateDesktopRuntime(broken),/architecture_mechanisms/);
 delete pack[base+'fx_audio/shockwave_1.wav'];
 assert.throws(()=>validateDesktopRuntime(pack),/shockwave_1.wav/);
});
test('V46 check rejects traversal through Godot preload paths',()=>{
 const pack={};
 for(const f of ['production_world','architecture_mechanisms','structure_world'])pack[base+f+'.gd']=strToU8('extends Node');
 pack[base+'structure_world.gd']=strToU8('extends "res://addons/mazat_structures/../unexpected.gd"');
 assert.throws(()=>validateDesktopRuntime(pack),/invalid Godot dependency/);
});
