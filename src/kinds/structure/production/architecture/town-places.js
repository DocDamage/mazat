// Real places the town generator can build. Each is baked offline from
// OpenStreetMap and public elevation (tools/bake-town.mjs) into towns/<id>.js.
// Only baked places appear in the editor's place list.
export const TOWN_PLACES={
 niagara_on_the_lake:{
  name:'Niagara-on-the-Lake, ON',
  // south, west, north, east
  bbox:[43.2475,-79.0850,43.2625,-79.0590],
  // Water bodies to rasterise: OSM relation ids. Each column is scanned from
  // `open` (a latitude known to be open water of the first relation) southward.
  water:[1206310,6463587],open:43.31,
  waterLevel:75,
  style:'colonial',
  materials:{wood:3,brick:2},
  roofs:{gable:5,hip:3,saltbox:1,gambrel:1},
  mainStreets:['Queen Street'],
  trees:{street:['maple','oak','maple','birch'],park:['oak','maple','spruce','pine']},
  ground:'grass',
  load:()=>import('./towns/niagara_on_the_lake.js')
 }
};
export const TOWN_TILE=64;
export const TOWN_ATTRIBUTION='Map data © OpenStreetMap contributors (ODbL). Elevation: Mapzen Terrain Tiles (AWS Open Data).';
