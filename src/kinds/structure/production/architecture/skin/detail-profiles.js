// Regional ornament for each profile: features that define it, features that
// complete it, and art targets the current parts cannot make. The first list
// may not be lost to budget or space. Order is priority.
const table={
 colonial:['window_trim shutters corner_boards door_case','modillions bargeboards ridge_tiles chimney_cap lamp curtains',''],
 craftsman:['rafter_tails porch_rail posts casings porch_frame','eave_braces step_cheeks knee_braces bargeboards gable_band ridge_tiles chimney_cap lamp curtains',''],
 victorian:['turret porch_brackets','porch_rail window_trim shutters corner_boards','towers and turrets, complex rooflines'],
 farmhouse:['porch_rail window_trim','corner_boards bargeboards chimney_cap',''],
 adirondack:['stone_chimney rafter_tails','porch_rail plinth bargeboards','whole-log walls'],
 adobe:['vigas','lintels','rounded walls'],
 creole:['shutters balcony','porch_rail window_trim','raised galleries'],
 canadian_mountain:['stone_chimney','plinth rafter_tails bargeboards porch_rail',''],
 fachwerk:['timber_frame gable_frame jetty','bargeboards plinth chimney_cap',''],
 normandy:['round_tower timber_frame dormers','plinth chimney_cap',''],
 tudor:['timber_frame jetty','gable_frame bargeboards plinth chimney_cap',''],
 cotswolds:['lintels','door_hood quoins plinth chimney_cap',''],
 tuscan:['shutters arches','quoins plinth chimney_cap','arched openings in the wall itself'],
 greek_mediterranean:['dome shutters','arches','rounded forms'],
 andalusian:['arcade arches','tile_dado','courtyards'],
 dutch:['stepped_gable','lintels door_hood','narrow facades'],
 scandinavian:['window_trim corner_boards','bargeboards door_hood chimney_cap',''],
 alpine:['balcony rafter_tails','plinth bargeboards chimney_cap',''],
 swiss:['balcony shutters','plinth bargeboards gable_frame rafter_tails chimney_cap','carved boards'],
 eastern_european:['window_trim shutters gable_frame','bargeboards corner_boards chimney_cap','carved trim'],
 minka:['ridge_cap rafter_tails','posts plinth','sliding openings'],
 machiya:['lattice pent_roof','rafter_tails ridge_cap plinth','narrow facades'],
 hanok:['ridge_cap rafter_tails','posts plinth','curved roofs, raised foundations'],
 chinese_courtyard:['ridge_cap posts','lattice rafter_tails plinth','courtyard layouts'],
 balinese:['ridge_cap posts','plinth rafter_tails','layered roofs, carved stone'],
 himalayan:['lintels','vigas posts',''],
 moroccan:['arches tile_dado','merlons shutters','courtyards'],
 kasbah:['corner_towers','vigas merlons lintels','decorative towers'],
 mexican_colonial:['bell_gable arcade','arches shutters tile_dado','courtyards'],
 caribbean_colonial:['shutters balcony','porch_rail window_trim corner_boards','raised timber structures'],
 new_england_coastal:['window_trim shutters','corner_boards chimney_cap','nautical ornament'],
 pnw_coastal:['rafter_tails posts','plinth bargeboards porch_rail',''],
 english_cottage:['stone_chimney lintels','dormers door_hood plinth','irregular rooflines'],
 french_provincial:['dormers shutters','lintels quoins plinth chimney_cap',''],
 bavarian:['balcony shutters','posts plinth bargeboards chimney_cap','painted facades'],
 kura:['tile_dado','ridge_cap bargeboards','large storehouse doors'],
 medieval_european:['stone_arch heavy_frame joist_beam gable_truss','window_beams shutters rafter_tails plinth bargeboards ridge_tiles chimney_cap lamp flower_boxes','']
};
const words=s=>s?s.split(' '):[];
export function regionalDetails(id){
 if(!Object.hasOwn(table,id))throw Error('No regional details for '+id);
 const [defining,optional,missing]=table[id];
 return {defining:words(defining),optional:words(optional),unavailable:missing?missing.split(', '):[]};
}
