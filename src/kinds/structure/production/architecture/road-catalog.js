// Road types and their default material. Import-free so the catalog can read
// it without a cycle. Roads are generated on demand, not in the stock library.
export const ROADS={street:'asphalt',main_street:'asphalt',country_road:'asphalt',gravel_lane:'stone',footpath:'concrete',boardwalk:'wood',intersection:'asphalt'};
export const ROAD_SIDES=['both','left','right','none'];
export const CROSSING_KINDS=['cross','tee'];
export const CROSSING_ROADS=['street','main_street','country_road'];
