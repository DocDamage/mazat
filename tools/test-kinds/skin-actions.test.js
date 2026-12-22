import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyInteractions,nextAction} from '../kinds/skin-interactions.mjs';
import {digest} from '../../src/kinds/structure/production/architecture/skin/contract.js';
const logical='home/base/front_door';
const binding={version:1,kind:'mazat-skin-binding',pieces:[{logical}],actions:[{logical,action:'toggle'}],
 revision:await digest({door:logical})};
const input={version:2,revision:binding.revision,records:[{id:'entry',object:'front',logical,prompt:'Open or close',
 trigger:{type:'RAYCAST',distance:2},states:['open','closed'],initial:'closed',actions:[{id:'hinge',kind:'toggle'}],
 transitions:[{from:'closed',input:'use',to:'open',action:'hinge'},{from:'open',input:'use',to:'closed',action:'hinge'}]}]};
test('all five triggers validate and serialize without scene mutation',()=>{
 for(const trigger of [{type:'BOX',size:[1,2,1],center:[0,1,0]},
  {type:'ORIENTED_BOX',size:[1,2,1],center:[0,1,0],rotation:[0,0,0,1]},
  {type:'PROXIMITY',radius:2},{type:'RAYCAST',distance:2},{type:'MANUAL'}]){
  const data=structuredClone(input);data.records[0].trigger=trigger;
  const copy=JSON.parse(JSON.stringify(data));
  const verified=verifyInteractions(data,binding);
  assert.deepEqual(data,copy);assert.deepEqual(verified,copy);
  assert.equal(nextAction(verified,'entry','closed','use').to,'open');
  assert.equal(nextAction(verified,'entry','locked','use'),null);
 }
});
test('invalid transitions, dimensions, references and unsupported commands fail',()=>{
 for(const change of [r=>r.trigger.distance=-1,r=>r.logical='missing',r=>r.transitions.pop()&&r.transitions.pop(),
  r=>r.states.push('lost'),r=>r.actions.push(r.actions[0]),r=>r.actions[0].kind='eval',
  r=>r.transitions[0].to='unknown',r=>r.transitions[0].action='unknown',r=>r.transitions.push(r.transitions[0]),
  r=>r.trigger={type:'ORIENTED_BOX',size:[1,1,1],center:[0,0,0],rotation:[0,0,0,0]}]){
  const copy=structuredClone(input);change(copy.records[0]);assert.throws(()=>verifyInteractions(copy,binding));
 }
 assert.throws(()=>verifyInteractions(input,{...binding,revision:'changed'}));
});
