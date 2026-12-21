// Prefab v1 stores support references as zero-based placement indices.
// Build both index maps before changing anything so edits are atomic.
import {STOREY} from './custom-plan.js';
// Old saved rooms used 3 m without an explicit rise.
export function roomRise(entries) {
  const levels = new Set(entries.filter(e=>e.type==='floor_panel').map(e=>e.options?.rise??3));
  if(levels.size>1 || [...levels].some(x=>x!==STOREY&&x!==3))
    throw Error('Use one consistent storey height in a plan');
  return levels.values().next().value??STOREY;
}
const EPS = 1e-6;
const at = (a, b) => Math.abs(a - b) < EPS;

export const MAX_STOREYS=20;
export const placementLimit=entries=>roomRise(entries)===3?24:120;
export function floorLevels(entries) {
  const levels=entries.filter(e=>e.type==='floor_panel').map(e=>e.position[1]).sort((a,b)=>a-b);
  return levels.filter((v,i)=>!i||!at(v,levels[i-1]));
}

// Validate serialized support indices before any clone is issued. These limits
// also apply to files imported through the plan editor.
export function validatePlan(entries) {
  if(!Array.isArray(entries))throw Error('Invalid placement list');
  const limit=placementLimit(entries);
  if(entries.length>limit)throw Error('Plan exceeds the '+limit+'-placement limit');
  for(const [i,e] of entries.entries()){
    if(!Array.isArray(e.position)||e.position.length!==3||!e.position.every(Number.isFinite)||
       Math.abs(e.position[0])>64||Math.abs(e.position[2])>64||e.position[1]<0||e.position[1]>64)
      throw Error('Invalid placement coordinates. Stay within the 64 m placement limit.');
    if(e.supports!==undefined&&(!Array.isArray(e.supports)||e.supports.some(j=>!Number.isInteger(j)||j<0||j>=i)||
       new Set(e.supports).size!==e.supports.length))throw Error('Supports must refer to distinct earlier placements');
  }
  if(floorLevels(entries).length>MAX_STOREYS)throw Error('Maximum of '+MAX_STOREYS+' storeys per plan');
  return entries;
}

function remap(entry, resolve) {
  const copy = structuredClone(entry);
  if (entry.supports) copy.supports = entry.supports.map(resolve);
  return copy;
}

function retain(entries, excluded) {
  const index = new Map(), kept = [];
  entries.forEach((entry, i) => {
    if (!excluded.has(i)) {
      index.set(i, kept.length);
      kept.push(entry);
    }
  });
  const resolve = i => {
    if (!index.has(i)) {
      throw Error('Placement ' + (i + 1) + ' supports another placement. Reassign its support before removing or moving it.');
    }
    return index.get(i);
  };
  return { entries: kept.map(entry => remap(entry, resolve)), resolve };
}

export function removePlacement(entries, i) {
  if (!Number.isInteger(i) || i < 0 || i >= entries.length) throw Error('Select a placement');
  return retain(entries, new Set([i])).entries;
}

// Selecting a generated wall puts its base above the slab by its thickness.
// Selecting the top roof puts the cursor at the next storey boundary.
function floorElevation(entries, y, STOREY) {
  if (!Number.isFinite(y)) throw Error('Invalid floor elevation');
  const floors = entries.filter(e => e.type === 'floor_panel').map(e => e.position[1]);
  const base = floors.filter(h => y >= h - EPS && y < h + STOREY - EPS);
  if (base.length) return Math.max(...base);
  if (entries.some(e => e.type === 'roof_panel' && at(e.position[1], y))
      && floors.some(h => at(h + STOREY, y))) return y - STOREY;
  return y;
}

export function duplicateFloor(entries, y) {
  validatePlan(entries);
  const STOREY=roomRise(entries);
  const base = floorElevation(entries, y, STOREY), elevation = Math.round((base + STOREY)*1e6)/1e6;
  const members = [], roofs = [];
  entries.forEach((entry, i) => {
    const h = entry.position[1];
    if (entry.type === 'roof_panel' && at(h, elevation)) roofs.push(i);
    else if (h >= base - EPS && h < elevation - EPS) members.push(i);
    else if (h >= elevation - EPS && h < elevation + STOREY - EPS) {
      throw Error('The floor above is occupied. Select the top floor to duplicate it.');
    }
  });
  if (!members.length) throw Error('No placements on this floor');
  const limit=placementLimit(entries);
  if (entries.length + members.length > limit) throw Error('Duplicating this floor exceeds the '+limit+'-placement limit');
  if (roofs.length && entries.some(e=>at(e.position[1],elevation+STOREY)&&['floor_panel','roof_panel'].includes(e.type)))
    throw Error('The new roof elevation is occupied. Select the top floor to duplicate it.');

  // The old roof moves up, leaving a single load-bearing deck between floors.
  // Append the new roof last so contact-based supports can find the new walls.
  const kept = retain(entries, new Set(roofs));
  const moved = [...members, ...roofs];
  const clones = new Map(moved.map((old, i) => [old, kept.entries.length + i]));
  const next = kept.entries;
  for (const i of moved) {
    const copy = remap(entries[i], support => clones.get(support) ?? kept.resolve(support));
    copy.position[1] = Math.round((copy.position[1]+STOREY)*1e6)/1e6;
    if (copy.position[1] > 64) throw Error('The copied floor exceeds the 64 m placement limit');
    next.push(copy);
  }
  return { entries: validatePlan(next), elevation };
}

// Repeating from the highest occupied storey is a single editor operation.
// Return no partial result if a support, height or placement limit is hit.
export function stackToStoreys(entries,target) {
  validatePlan(entries);
  const levels=floorLevels(entries);
  if(!levels.length)throw Error('Draw a room before stacking floors');
  if(!Number.isInteger(target)||target<=levels.length||target>MAX_STOREYS)
    throw Error('Choose a higher floor count up to '+MAX_STOREYS);
  let state={entries,elevation:levels.at(-1)};
  for(let i=levels.length;i<target;i++)
    state=duplicateFloor(state.entries,state.elevation);
  return state;
}
