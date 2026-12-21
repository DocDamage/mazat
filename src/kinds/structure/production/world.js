import {ExplosionRuntime} from '../advanced/explosion-runtime.js';
import {compileProfile} from './materials.js';
import {Environment} from './environment.js';
import {TerrainPatch} from './terrain.js';
import {Utilities} from './utilities.js';
import {FrameGovernor} from './render-budget.js';
export class ProductionRuntime extends ExplosionRuntime{
 constructor(manifest,profile,{materials={},services=[],terrainSize=33,exposed=()=>true,onServices=()=>{},...options}={}){
  const compiled=compileProfile(profile,materials);super(manifest,compiled,options);
  this.environment=new Environment();this.terrain=new TerrainPatch(terrainSize);this.utilities=new Utilities(services);this.frameGovernor=new FrameGovernor();this.exposed=exposed;this.onServices=onServices;this.gameMaterials=new Map(compiled.nodes.map(n=>[n.id,n.gameMaterial??this.kinds.get(n.id)]));this.serviceClock=0;
 }
 async tick(dt,quality=0){this.environment.step(dt,this,{exposed:this.exposed,materialFor:id=>this.gameMaterials.get(id)});this.serviceClock+=dt;if(this.serviceClock>=.5&&!this.inFlight){this.serviceClock=0;const changes=this.utilities.update(this.health);if(changes.length)this.onServices(changes)}return super.tick(dt,Math.max(quality,this.frameGovernor.level))}
 save(){return {...super.save(),production:{version:1,environment:this.environment.save(),terrain:this.terrain.save(),utilities:this.utilities.save()}}}
 restore(data){if(!data?.production)return super.restore(data);const p=data.production;if(p.version!==1)throw Error('Invalid production data');const env=new Environment();env.restore(p.environment);const terrain=TerrainPatch.restore(p.terrain),utilities=new Utilities([...this.utilities.nodes.values()]);utilities.restore(p.utilities);const result=super.restore(data);this.environment=env;this.terrain=terrain;this.utilities=utilities;this.utilities.update(this.health);return result}
}
