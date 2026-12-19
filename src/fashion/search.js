import { cutName, finishes, garmentName } from "../wardrobe.js";
import { fashionControls } from "./fit.js";

// Style groups come from the names of the cuts in the library. A cut can
// belong to several groups, and a group only shows where it has clothes.
const groups = {
  "T-shirts": /\btee\b|t-shirt|halter$|crop top|set top/i,
  "Shirts and blouses": /(?<!t-)shirt|blouse/i,
  Knitwear: /sweater|knit|pullover|cardigan|hoodie|jersey|\bvest/i,
  "Jackets and coats": /jacket|blazer|coat\b|tailcoat|bomber|bolero|mantle|poncho|hood$/i,
  Skirts: /skirt/i,
  Shorts: /shorts|cutoff|bloomer/i,
  Trousers: /jeans|trouser|pants|chino|slacks|legging|breeches|capris|tights/i,
  Dresses: /dress|gown|sheath/i,
  "Robes and tunics": /robe|yukata|tunic/i,
  Jumpsuits: /jumpsuit|bodysuit|flight suit|overalls/i,
  Formal: /gown|blazer|waistcoat|tailcoat|tailored|loafer|slacks|tie (?:shirt|blouse)|necktie|cravat|party/i,
  School: /school|academy|sailor|blazer|loafer/i,
  Sport: /track|racing|sport|tennis|gym|cycling|sneaker|jersey|legging|high tops/i,
  Streetwear: /hoodie|bomber|cargo|moto|denim|jeans|overalls|high tops|sneaker|platform|cutoff/i,
  Gothic: /gothic|vampire|black lace|lace|corset|leather|onyx|harness/i,
  Traditional: /yukata|bamboo|festival|frog jacket|robe/i,
  Fantasy: /fairy|mage|traveler|officer|mantle|travel coat|feather|butterfly|star gown/i,
};

export function fashionStyles(row) {
  const name = row?.parts ? cutName(row) : "";
  return Object.keys(groups).filter((key) => groups[key].test(name));
}
export const adjustable = (row, build) =>
  Object.keys(fashionControls(row, build)).length > 0;

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Matches every word against the cut, its finishes, its styles and its ID.
// Pass a translator to search in the language on screen as well.
export function garmentText(row, catalog = [], translate = (s) => s) {
  const names = [
    cutName(row),
    ...(row.family ? finishes(catalog, row).map(garmentName) : [garmentName(row)]),
    ...fashionStyles(row),
  ];
  return plain([row.id, ...names, ...names.map(translate)].join(" "));
}
export function matches(text, query) {
  return plain(query)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
