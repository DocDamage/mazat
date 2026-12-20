import {RagdollSolver} from '../ragdoll/solver.js';
import {packState,unpackActors,stateBuffer,decodeStateBuffer,commitStates} from './rig-codec.js';
import {emptyBounds,extendBounds} from './physics-lod.js';
export function solveRigJob(job,world,cachedActors=null){
 const actors=cachedActors??unpackActors(job.actors),bodies=actors.flatMap(a=>a.bodies),envelope=emptyBounds();
 if(job.state)commitStates(bodies,decodeStateBuffer(bodies.map(b=>b.id),job.state));
 const track=b=>extendBounds(envelope,b.p,b.radius+b.half);
 for(const b of bodies){track(b);b.trackEnvelope=job.track?track:undefined}
 const solver=new RagdollSolver({iterations:job.iterations,substeps:1,maxBodies:job.maxBodies});solver.time=job.time;
 const debt=solver.step(job.h,world,actors,{deferEnergy:true});
 return {packed:stateBuffer(bodies),indices:bodies.map(b=>b.workerOrder),mass:bodies.map(b=>b.kinematic?0:b.mass),envelope,kinematic:bodies.every(b=>b.kinematic),...debt};
}
