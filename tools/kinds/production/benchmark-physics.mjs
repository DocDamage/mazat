import * as T from 'three';
import {RigidPhysics} from '../../../src/kinds/structure/production/rigid-physics.js';
const p=new RigidPhysics({cap:48});await p.ready;
const scene=new T.Scene(),mat=new T.MeshBasicMaterial(),box=new T.BoxGeometry(.6,.6,.6),floor=new T.Mesh(new T.BoxGeometry(40,.2,40),mat);floor.position.y=-.1;scene.add(floor);p.setCollider('benchmark','floor',floor);
for(let i=0;i<104;i++){const m=new T.Mesh(box,mat);m.position.set((i%13)*2-12,.3,Math.floor(i/13)*2-7);scene.add(m);p.setCollider('benchmark','box_'+i,m)}
const debris=new T.Mesh(new T.BoxGeometry(.3,.3,.3),mat);
for(let i=0;i<48;i++){const b=p.adapter('fragment').acquire({mesh:debris,volume:.027,position:new T.Vector3((i%12)*2-11,2+Math.floor(i/12)*.5,Math.floor(i/12)*2-4),quaternion:new T.Quaternion(),velocity:new T.Vector3(.6,0,.2),fragment:{piece:'solid',material:'stone'}});if(!b)throw Error('Body admission failed')}
const times=[];for(let i=0;i<240;i++){if(i%30===0)for(const b of p.active.values())p.bodyAdapter().kick(b.token,[.1,2,.2]);const stamp=performance.now();p.tick(1/60,0);times.push(performance.now()-stamp)}
const cold=times.slice(0,30),warm=times.slice(30).sort((a,b)=>a-b);times.sort((a,b)=>a-b);console.log(JSON.stringify({engine:'Rapier WASM 0.19.3',bodies:p.active.size,staticColliders:p.colliders.size,steps:240,median:times[120],p95:times[228],p99:times[237],max:times[239],coldMax:Math.max(...cold),warmP95:warm[Math.floor(warm.length*.95)],warmMax:warm.at(-1),metrics:p.metrics,scope:'CPU physics-only; no rendering, no fracture worker or game workload'},null,2));p.dispose();debris.geometry.dispose();floor.geometry.dispose();box.dispose();mat.dispose()
