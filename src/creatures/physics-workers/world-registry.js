// Capability is bound to the actual object, not inherited via object spread.
// Custom worlds with unrepresentable callbacks use the exact local solver.
const registry=new WeakMap();
export function registerWorkerWorld(world,snapshot){registry.set(world,snapshot);return world}
export function snapshotWorkerWorld(world){return registry.get(world)?.()??null}
