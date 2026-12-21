import {arena} from '../world.js';
import {withStructures} from '../../kinds/structure/physics-world.js';
export function rebuildWorld(data){
 if(data?.kind==='arena')return arena(data);
 if(data?.kind==='structures'){
  const w=withStructures(rebuildWorld(data.base),data.manifest);
  w.setStructureStates(data.states);
  return w;
 }
 throw Error('Unsupported worker world');
}
