// Fictional art/gameplay presets, not physical engineering constants.
const rows={
 brick:['stone',0xb96c54,.65,.8],asphalt:['concrete',0x494951,.8,.45],
 drywall:['stone',0xe1ded4,.92,.92], plaster:['stone',0xe8dfd1,.9,.9],ceramic:['glass',0xc5d6dd,.25,.85],
 plastic:['wood',0x497f91,.2,.35],aluminum:['steel',0xaebac3,.1,.25],
 copper:['steel',0xb77954,.1,.28],reinforced_concrete:['concrete',0x9a9a90,.55,.65],
 wood:['wood',0x986743,.6,.45],glass:['glass',0x87bece,.1,.95],
 steel:['steel',0x677783,.15,.25],stone:['stone',0x8d827a,.4,.7],concrete:['concrete',0x99948a,.6,.7]
};
export const MATERIALS=Object.freeze(Object.fromEntries(Object.entries(rows).map(([id,[solver,color,absorption,roughness]])=>[id,Object.freeze({solver,color,absorption,roughness})])));
export function material(id){if(!Object.hasOwn(MATERIALS,id))throw Error('Unknown game material '+id);return MATERIALS[id]}
export function compileProfile(profile,overrides={}){
 return {...structuredClone(profile),nodes:profile.nodes.map(n=>{
  const id=overrides[n.id]??n.gameMaterial??n.material;
  if(!id)return structuredClone(n);
  const p=material(id);return {...structuredClone(n),gameMaterial:id,material:p.solver};
 })};
}
