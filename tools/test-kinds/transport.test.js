import test from 'node:test';
import assert from 'node:assert/strict';
import {Authority,Replica} from '../../src/kinds/structure/production/replication.js';
import {createLocalTransport,LocalPeer} from '../kinds/production/transport.mjs';
test('authenticated loopback two-peer game state replication and resync',async()=>{
 let health=3;const a=new Authority(async(peer,action,target)=>{if(target!=='wall')throw Error('Unknown target');health+=action==='interact'?-1:1;return {health}},()=>({health}));
 const host=createLocalTransport(a);const t1=host.grant('alpha'),t2=host.grant('beta');const url=await host.listen();
 try{const c1=new LocalPeer(url,t1),c2=new LocalPeer(url,t2);let replicaHealth;const replica=new Replica(d=>replicaHealth=d.health,d=>replicaHealth=d.health);
  assert.equal((await fetch(url+'/snapshot')).status,401);replica.sync(await c2.snapshot());assert.equal(replicaHealth,3);
  const p=await c1.intent('interact','wall');assert.equal(replica.receive(p),'applied');assert.equal(replicaHealth,2);
  await c1.intent('interact','wall');replica.sync(await c2.snapshot());assert.equal(replicaHealth,1);
  assert.equal((await fetch(url+'/intent',{method:'POST',headers:{Authorization:'Bearer '+t1,'Content-Type':'application/json'},body:JSON.stringify({seq:3,action:'interact',target:'wall',damage:100})})).status,409);
 }finally{await host.close()}
});
