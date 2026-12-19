# MAZAT — Advanced Anime Fashion & Garment Designer
## Repository-integrated implementation plan

**Project:** [DocDamage/mazat](https://github.com/DocDamage/mazat/tree/feature/lighting-vfx-motion)  
**Target branch:** feature/lighting-vfx-motion  
**Audited branch head:** [565bb8050f3990b9094b6fe54b14764d671196b7](https://github.com/DocDamage/mazat/commit/565bb8050f3990b9094b6fe54b14764d671196b7)  
**Scope:** original anime fashion for adult game avatars; broader garment cuts, adjustable coverage, fitted clothing, layers, materials, accessories, animation-safe fitting and portable VRM export. Normal fashion presentation; no changes to character age, no explicit assets, maintain appropriate garment coverage. Also offer ordinary fashion for all supported profiles.

This is a standalone implementation roadmap, not a repository commit or an asset pack. Code below implements reusable validation, geometry morphing, catalog filtering, persistence, binary packing and UI patterns. Actual fitted garments, sculpt deltas, textures and thumbnails are deliverables of the asset-authoring phase; they must not be represented by fake references or empty controls.

## 1. What already exists — don't rebuild it

Fresh GitHub reads of wardrobe.js, pieces.js, controls.js, catalog.js, compose.js, sculpt.js, layers.js, tools/create.mjs, test-wardrobe-fit.mjs, library-lock.mjs, soft-tissue.js and public/library/pieces/index.json show that the previous audit snapshot is no longer current. The branch has a soft-tissue system, additional anatomy/fitting tests and newer controls. The raw index contains **836 entries**, of which **428** have clothing/accessory slots: 117 Tops, 80 Bottoms, 45 Onepiece, 6 Outerwear, 78 Shoes, 36 Socks, 17 InnerTop, 5 InnerBottom, 22 AccessoryArm and 22 AccessoryNeck. These are catalog entries, including finish variants/shared meshes; counts are not unique garment geometries.

| Existing file | Current behavior | Extend |
|---|---|---|
| src/wardrobe.js | wardrobeCatalog, aliases, fitFor/fits, rackEntries, materialKeys, surfaces, finishes, dye channels | explicit per-rig fit, style tags, garment-specific param capabilities |
| src/pieces.js | selectPiece slot conflict handling, material retention, append of binary skinned pieces, fitCut, dress coverage and layers | authored adjustability on supported fitted geometry |
| src/controls.js | rack, material selection, slider helper, Clothes reset | search, filters, garment adjustments and category browsing |
| src/catalog.js | validated v1 recipe, wear, tints, textures | optional versioned garment edits and validation |
| src/compose.js | builds fitted model, assigns materials, shapes, fitDrape/followBottoms, sculpt and exportTissue, packs VRM | compile garment edit from same source, before body sculpt |
| src/sculpt.js | bind-space fields, fitDrape, followBottoms, shoulder/leg pivots and normals | preserve garment controls on live sculpt and physics |
| src/layers.js | fitWaist and layering | layer-aware fit checks |
| src/soft-tissue.js, src/tissue-preview.js | existing secondary motion and metadata | garment support profiles and shared deformation ownership; no duplicate solver |
| tools/create.mjs, tools/mcp.js | existing local recipe and MCP creation | shared validation and expose actual available garment parameters |
| public/library/pieces/index.json | fitted-piece descriptors, textures, masks, dyes, rig data | reviewed new assets only |
| tools/library-lock.mjs | verifies reviewed public library | regenerate only with maintainer-approved asset compiler/lock workflow |
| tools/test-wardrobe-fit.mjs, test-upgrades.mjs | existing fit and compatibility regression coverage | add Fashion tests, preserve old recipes |

Existing slot names: Tops, Bottoms, Shoes, Outerwear, Socks, AccessoryNeck, AccessoryArm, AccessoryWaist, AccessoryLeg, InnerTop, InnerBottom, Onepiece. Onepiece excludes Tops/Bottoms, and existing selectPiece handles conflicts/legacy materials. Never invent a separate competing wardrobe or map new ID onto an unrelated stock asset.

Existing binary parts encode positions, normals, UVs, joint indices, weights and triangles in fitted rig space. Astrid and Rimor fits are stored independently. Import-only VRMs reject Studio parts; generic VRM support requires explicit rig/fit authorization and verified mapping. Chibi/PS2 pipelines are downstream of the composition; validate or disable unsupported controls per build. A rig's Female/Male tag says nothing about age: adult fashion selection must be an explicitly declared adult design profile, not guessed from shape or style. Keep neutral clothing available to every avatar, including Chibi.

## 2. Feature scope

- Browse by style family, garment slot, cut, silhouette, material, palette and fit; show only actual imported and validated items.
- Adjustable garment length, neckline, back design, sleeve geometry, strap width, opening, drape, waist rise, flare, cuff, collar, slit (within authored safe range) and garment ease. Author neutral coverage limits per garment and respect them; a slider is not a body deformation.
- Support fabric finishes, separate dye channels, texture details, trims, stitches, patches and accessories.
- Support outfits/presets that mix compatible separates. No forced base-layer removal, no transparency that exposes covered anatomy. Translucent outer fabrics must use an opaque lining or appropriate underlayer.
- Existing materials and shader presets remain available. Keep MToon fallback in VRM.
- Make fashion assets portable for the user's game: use existing engine kits with approved model metadata and independent engine checks.
- Outfit editing must be undoable, serializable, deterministic and consistent in UI, worker, CLI, MCP, preview and export.

## 3. Expanded style catalog — production backlog

Each row is an original requested design, not a claim a source asset already exists. Map to an existing compatible asset only after visual and geometric review; otherwise author new fitted meshes. Avoid licensed anime franchise logos, exact costumes and identifiable characters. No duplicate finish presented as a unique cut. The first 60 priorities should emphasize usable, interchangeable separates, everyday clothing and layered fantasy.

**264 proposed styles across 22 fashion families.** Each is a separate design brief, not an installed catalog ID.

| Family | Target slot | Proposed cut/design |
|---|---|---|
| Everyday anime tops | Tops | Cotton crew tee |
| Everyday anime tops | Tops | Relaxed graphic tee |
| Everyday anime tops | Tops | Boat-neck knit |
| Everyday anime tops | Tops | Fitted ribbed tee |
| Everyday anime tops | Tops | Cropped box tee |
| Everyday anime tops | Tops | Raglan baseball tee |
| Everyday anime tops | Tops | Henley top |
| Everyday anime tops | Tops | Sleeveless mock neck |
| Everyday anime tops | Tops | Wrap-front blouse |
| Everyday anime tops | Tops | Peplum blouse |
| Everyday anime tops | Tops | Square-neck blouse |
| Everyday anime tops | Tops | Off-shoulder knit |
| Summer and resort tops | Tops | Halter-neck top |
| Summer and resort tops | Tops | Linen tie-front shirt |
| Summer and resort tops | Tops | Cropped camp collar |
| Summer and resort tops | Tops | Bardot blouse |
| Summer and resort tops | Tops | Breezy kimono blouse |
| Summer and resort tops | Tops | One-shoulder top |
| Summer and resort tops | Tops | Ruched blouse |
| Summer and resort tops | Tops | Smocked camisole |
| Summer and resort tops | Tops | Scalloped knit top |
| Summer and resort tops | Tops | Asymmetric panel top |
| Summer and resort tops | Tops | High-neck athletic tank |
| Summer and resort tops | Tops | Lace-trim camisole |
| Tailored and elegant tops | Tops | Satin cowl blouse |
| Tailored and elegant tops | Tops | High-neck silk blouse |
| Tailored and elegant tops | Tops | Puff-sleeve blouse |
| Tailored and elegant tops | Tops | Fitted waistcoat |
| Tailored and elegant tops | Tops | Mandarin collar shirt |
| Tailored and elegant tops | Tops | Bow-neck blouse |
| Tailored and elegant tops | Tops | Bell sleeve blouse |
| Tailored and elegant tops | Tops | Victorian-inspired high collar |
| Tailored and elegant tops | Tops | Structured bustier-style outer top with lining |
| Tailored and elegant tops | Tops | Longline tunic |
| Tailored and elegant tops | Tops | Draped wrap blouse |
| Tailored and elegant tops | Tops | Embroidered sleeveless top |
| Streetwear and techwear | Tops | Oversized hoodie |
| Streetwear and techwear | Tops | Cropped hoodie |
| Streetwear and techwear | Tops | Zip-neck sweatshirt |
| Streetwear and techwear | Tops | Mesh-overlay lined tee |
| Streetwear and techwear | Tops | Techwear utility vest |
| Streetwear and techwear | Tops | Sleeveless hoodie |
| Streetwear and techwear | Tops | Reflective runner top |
| Streetwear and techwear | Tops | Two-tone rugby shirt |
| Streetwear and techwear | Tops | Cargo-pocket shirt |
| Streetwear and techwear | Tops | Asymmetric zipper top |
| Streetwear and techwear | Tops | Color-block sweatshirt |
| Streetwear and techwear | Tops | Layered-look long-sleeve tee |
| Skirts and skorts | Bottoms | Knife-pleat skirt |
| Skirts and skorts | Bottoms | Box-pleat skirt |
| Skirts and skorts | Bottoms | A-line denim skirt |
| Skirts and skorts | Bottoms | Wrap skirt |
| Skirts and skorts | Bottoms | Tiered ruffle skirt |
| Skirts and skorts | Bottoms | Hakama-inspired divided skirt |
| Skirts and skorts | Bottoms | Midi pencil skirt |
| Skirts and skorts | Bottoms | Asymmetric handkerchief skirt |
| Skirts and skorts | Bottoms | Pleated tennis skort |
| Skirts and skorts | Bottoms | High-waist flared skirt |
| Skirts and skorts | Bottoms | Layered tulle skirt with lining |
| Skirts and skorts | Bottoms | Side-slit midi skirt |
| Shorts and trousers | Bottoms | High-waist tailored shorts |
| Shorts and trousers | Bottoms | Denim cutoff shorts |
| Shorts and trousers | Bottoms | Cuffed chino shorts |
| Shorts and trousers | Bottoms | Sport running shorts |
| Shorts and trousers | Bottoms | Cycling shorts |
| Shorts and trousers | Bottoms | Cargo shorts |
| Shorts and trousers | Bottoms | Paperbag shorts |
| Shorts and trousers | Bottoms | Straight-leg jeans |
| Shorts and trousers | Bottoms | Flare trousers |
| Shorts and trousers | Bottoms | Wide-leg palazzo pants |
| Shorts and trousers | Bottoms | Utility cargo pants |
| Shorts and trousers | Bottoms | Pleated tapered slacks |
| Casual and summer dresses | Onepiece | Sundress with straps |
| Casual and summer dresses | Onepiece | Linen shirt dress |
| Casual and summer dresses | Onepiece | Fit-and-flare dress |
| Casual and summer dresses | Onepiece | Smocked midi dress |
| Casual and summer dresses | Onepiece | Wrap dress |
| Casual and summer dresses | Onepiece | Halter-neck summer dress |
| Casual and summer dresses | Onepiece | Square-neck dress |
| Casual and summer dresses | Onepiece | Tunic dress |
| Casual and summer dresses | Onepiece | Tiered boho maxi |
| Casual and summer dresses | Onepiece | Denim pinafore |
| Casual and summer dresses | Onepiece | Color-block jersey dress |
| Casual and summer dresses | Onepiece | Asymmetric hem dress |
| Evening and stage fashion | Onepiece | Off-shoulder evening gown |
| Evening and stage fashion | Onepiece | Backless evening gown with fitted lining |
| Evening and stage fashion | Onepiece | One-shoulder formal dress |
| Evening and stage fashion | Onepiece | Satin cocktail dress |
| Evening and stage fashion | Onepiece | Cowl-neck evening dress |
| Evening and stage fashion | Onepiece | Mermaid gown |
| Evening and stage fashion | Onepiece | High-slit midi dress |
| Evening and stage fashion | Onepiece | Sequin stage dress |
| Evening and stage fashion | Onepiece | Metallic performance jumpsuit |
| Evening and stage fashion | Onepiece | Art deco fringe dress |
| Evening and stage fashion | Onepiece | Structured A-line formal gown |
| Evening and stage fashion | Onepiece | Cape-sleeve gown |
| Gothic and punk fashion | Onepiece | Gothic velvet dress |
| Gothic and punk fashion | Onepiece | Lace-overlay lined dress |
| Gothic and punk fashion | Onepiece | Victorian mourning-inspired dress |
| Gothic and punk fashion | Onepiece | Punk belted dress |
| Gothic and punk fashion | Onepiece | Corset-seam dress with lining |
| Gothic and punk fashion | Onepiece | Tartan punk pinafore |
| Gothic and punk fashion | Onepiece | High-collar ruffle dress |
| Gothic and punk fashion | Onepiece | Dark academy dress |
| Gothic and punk fashion | Onepiece | Asymmetric gothic coat-dress |
| Gothic and punk fashion | Onepiece | Gothic floral maxi |
| Gothic and punk fashion | Onepiece | Stud-trim stage jumpsuit |
| Gothic and punk fashion | Onepiece | Steampunk pocketed dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Classic tiered dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Elegant floral dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Victorian high-neck dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Bell-skirt jumper dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Broderie dress with lining |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Ribbon-trim garden dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Royal brocade dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Monochrome tea dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Pastel frill dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Retro sailor-collar dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Harvest apron dress |
| Elegant Lolita-inspired fashion (adult styling) | Onepiece | Winter velvet jumper dress |
| Fantasy and adventurer attire | Onepiece | Forest ranger tunic dress |
| Fantasy and adventurer attire | Onepiece | Mage robe with fitted base |
| Fantasy and adventurer attire | Onepiece | Desert traveler dress |
| Fantasy and adventurer attire | Onepiece | Skyship pilot jumpsuit |
| Fantasy and adventurer attire | Onepiece | Alchemist coat-dress |
| Fantasy and adventurer attire | Onepiece | Elven ceremonial gown |
| Fantasy and adventurer attire | Onepiece | Druid wrap robe |
| Fantasy and adventurer attire | Onepiece | Royal court dress |
| Fantasy and adventurer attire | Onepiece | Knight tabard with fitted base |
| Fantasy and adventurer attire | Onepiece | Airship engineer coverall |
| Fantasy and adventurer attire | Onepiece | Explorer jumpsuit |
| Fantasy and adventurer attire | Onepiece | Festival dancer costume with secure lining |
| Sci-fi and cyberpunk attire | Onepiece | Spaceflight flight suit |
| Sci-fi and cyberpunk attire | Onepiece | Tech bodysuit |
| Sci-fi and cyberpunk attire | Onepiece | Racing coverall |
| Sci-fi and cyberpunk attire | Onepiece | Cyberpunk asymmetrical jumpsuit |
| Sci-fi and cyberpunk attire | Onepiece | Android technician uniform |
| Sci-fi and cyberpunk attire | Onepiece | Neon panel stage outfit |
| Sci-fi and cyberpunk attire | Onepiece | Retro-futurist shift dress |
| Sci-fi and cyberpunk attire | Onepiece | Utility jumpsuit |
| Sci-fi and cyberpunk attire | Onepiece | Space colony formal uniform |
| Sci-fi and cyberpunk attire | Onepiece | Synthetic fabric moto suit |
| Sci-fi and cyberpunk attire | Onepiece | Futurist sleeveless dress |
| Sci-fi and cyberpunk attire | Onepiece | Hologram-patterned lined stage suit |
| Sport and activewear | Tops | Racerback sport tank |
| Sport and activewear | Tops | Longline athletic top |
| Sport and activewear | Tops | Compression training shirt |
| Sport and activewear | Tops | Tennis polo |
| Sport and activewear | Tops | Running singlet |
| Sport and activewear | Tops | Dance rehearsal top |
| Sport and activewear | Tops | Fitted cycling jersey |
| Sport and activewear | Tops | Climbing tank |
| Sport and activewear | Tops | Yoga wrap top |
| Sport and activewear | Tops | Boxing training tank |
| Sport and activewear | Tops | Volleyball jersey |
| Sport and activewear | Tops | Outdoor base layer |
| Swim and watersports | Onepiece | Sport one-piece swimsuit |
| Swim and watersports | Onepiece | Halter one-piece swimsuit |
| Swim and watersports | Onepiece | Racerback one-piece |
| Swim and watersports | Onepiece | Retro belted swimsuit |
| Swim and watersports | Onepiece | Color-block swim dress |
| Swim and watersports | Onepiece | Long-sleeve surf suit |
| Swim and watersports | Onepiece | Short-sleeve rashguard suit |
| Swim and watersports | Onepiece | Triathlon suit |
| Swim and watersports | Onepiece | Diving wetsuit |
| Swim and watersports | Onepiece | Paddleboard suit |
| Swim and watersports | Onepiece | High-neck swim suit |
| Swim and watersports | Onepiece | Athletic two-piece swim set with secure coverage |
| Outerwear | Outerwear | Cropped denim jacket |
| Outerwear | Outerwear | Oversized bomber |
| Outerwear | Outerwear | Leather moto jacket |
| Outerwear | Outerwear | Long trench coat |
| Outerwear | Outerwear | Tailored blazer |
| Outerwear | Outerwear | School-inspired adult varsity jacket |
| Outerwear | Outerwear | Wool duffle coat |
| Outerwear | Outerwear | Capelet |
| Outerwear | Outerwear | Utility raincoat |
| Outerwear | Outerwear | Kimono-style light jacket |
| Outerwear | Outerwear | Hooded adventurer cloak |
| Outerwear | Outerwear | Quilted puffer |
| Uniform-inspired and workwear | Onepiece | Chef uniform |
| Uniform-inspired and workwear | Onepiece | Flight attendant inspired uniform |
| Uniform-inspired and workwear | Onepiece | Mechanic coverall |
| Uniform-inspired and workwear | Onepiece | Paramedic coverall |
| Uniform-inspired and workwear | Onepiece | Research technician jumpsuit |
| Uniform-inspired and workwear | Onepiece | Hotel concierge dress |
| Uniform-inspired and workwear | Onepiece | Office blazer dress |
| Uniform-inspired and workwear | Onepiece | Barista apron outfit |
| Uniform-inspired and workwear | Onepiece | Artisan apron dress |
| Uniform-inspired and workwear | Onepiece | Rail attendant uniform |
| Uniform-inspired and workwear | Onepiece | Music conductor tailcoat ensemble |
| Uniform-inspired and workwear | Onepiece | Delivery driver coverall |
| Shoes | Shoes | Classic trainers |
| Shoes | Shoes | Platform loafers |
| Shoes | Shoes | Mary Jane flats |
| Shoes | Shoes | Ankle combat boots |
| Shoes | Shoes | Knee-high riding boots |
| Shoes | Shoes | Heeled ankle boots |
| Shoes | Shoes | Strappy sandals |
| Shoes | Shoes | Canvas slip-ons |
| Shoes | Shoes | Court heels |
| Shoes | Shoes | Hiking boots |
| Shoes | Shoes | Dance flats |
| Shoes | Shoes | Cyberpunk high-top boots |
| Legwear | Socks | Crew socks |
| Legwear | Socks | Ribbed ankle socks |
| Legwear | Socks | Knee socks |
| Legwear | Socks | Opaque tights |
| Legwear | Socks | Patterned tights |
| Legwear | Socks | Color-block leggings |
| Legwear | Socks | Athletic compression socks |
| Legwear | Socks | Cable knit legwarmers |
| Legwear | Socks | Striped crew socks |
| Legwear | Socks | Folded cuff socks |
| Legwear | Socks | Opaque footless tights |
| Legwear | Socks | Outdoor boot socks |
| Belts and waist accessories | AccessoryWaist | Wide obi-style belt |
| Belts and waist accessories | AccessoryWaist | Double buckle belt |
| Belts and waist accessories | AccessoryWaist | Canvas utility belt |
| Belts and waist accessories | AccessoryWaist | Leather waist cincher outer accessory |
| Belts and waist accessories | AccessoryWaist | Chain decorative belt |
| Belts and waist accessories | AccessoryWaist | Adventure pouch belt |
| Belts and waist accessories | AccessoryWaist | Sash tie belt |
| Belts and waist accessories | AccessoryWaist | Decorative ribbon belt |
| Belts and waist accessories | AccessoryWaist | Techwear harness belt over clothing |
| Belts and waist accessories | AccessoryWaist | Western buckle belt |
| Belts and waist accessories | AccessoryWaist | Braided cord belt |
| Belts and waist accessories | AccessoryWaist | Ceremonial brocade sash |
| Neck and arm accessories | AccessoryNeck | Silk neck scarf |
| Neck and arm accessories | AccessoryNeck | Ribbon necktie |
| Neck and arm accessories | AccessoryNeck | High collar detachable piece |
| Neck and arm accessories | AccessoryNeck | Pendant necklace |
| Neck and arm accessories | AccessoryNeck | Pearl necklace |
| Neck and arm accessories | AccessoryNeck | Travel scarf |
| Neck and arm accessories | AccessoryArm | Fingerless gloves |
| Neck and arm accessories | AccessoryArm | Long opera gloves |
| Neck and arm accessories | AccessoryArm | Leather wrist cuffs |
| Neck and arm accessories | AccessoryArm | Utility bracers |
| Neck and arm accessories | AccessoryArm | Arm warmers |
| Neck and arm accessories | AccessoryArm | Embroidered detachable sleeves |
| Adult contemporary statement cuts | Tops | Deep-V wrap blouse |
| Adult contemporary statement cuts | Tops | Structured cropped halter |
| Adult contemporary statement cuts | Tops | Open-back tied blouse |
| Adult contemporary statement cuts | Tops | Bandeau top with removable shoulder straps |
| Adult contemporary statement cuts | Tops | Asymmetric cutout top |
| Adult contemporary statement cuts | Tops | Plunge-neck evening top |
| Adult contemporary statement cuts | Tops | Corset-inspired cropped fashion top |
| Adult contemporary statement cuts | Bottoms | High-waisted mini skirt |
| Adult contemporary statement cuts | Bottoms | Side-slit mini skirt with built-in shorts |
| Adult contemporary statement cuts | Bottoms | Fitted belted short shorts |
| Adult contemporary statement cuts | Onepiece | Open-back cocktail mini dress |
| Adult contemporary statement cuts | Onepiece | Cold-shoulder fitted party dress |
| Adult resort and performance fashion | Onepiece | Classic triangle bikini set |
| Adult resort and performance fashion | Onepiece | Bandeau bikini set |
| Adult resort and performance fashion | Onepiece | High-waisted retro bikini set |
| Adult resort and performance fashion | Onepiece | Halter bikini set |
| Adult resort and performance fashion | Onepiece | One-shoulder cutout swimsuit |
| Adult resort and performance fashion | Onepiece | Wrap-front monokini swimsuit |
| Adult resort and performance fashion | Onepiece | Asymmetric open-back dance leotard |
| Adult resort and performance fashion | Onepiece | Sequined stage two-piece set |
| Adult resort and performance fashion | Onepiece | Athletic cheer-inspired performance set for adults |
| Adult resort and performance fashion | Onepiece | Fitted festival jumpsuit with side cutouts |
| Adult resort and performance fashion | InnerTop | Longline athletic bralette |
| Adult resort and performance fashion | InnerBottom | High-waist dance safety shorts |

These final two groups are intended for explicitly adult designs. Use authored lining, actual garment pattern pieces, secure fitted geometry and the adult-profile gate described below.

### 3.1 Fashion finishes (use shared geometry where appropriate)

Solid cotton, denim, washed denim, corduroy, twill, wool, chunky knit, jersey, ribbed knit, fleece, satin, velvet, canvas, linen, leather-like fabric, faux suede, brocade, jacquard, metallic woven fabric, reflective nylon, waterproof shell, opaque-lined lace, embroidered cotton, quilted fabric, plaid, houndstooth, pinstripe, floral, polka dot, gingham, geometric, two-tone, gradient, celestial, botanical, abstract paint, circuit patterns, camouflage-style fictional prints, sequin-style texture and weathered fabric. Keep compatible dye keys (primary / secondary / tertiary) and existing finish family IDs.

### 3.2 Outfit recipes (use verified actual assets)

Examples of coordinated themes: coastal explorer (camp collar + chino shorts + sandals), night market (wrap blouse + A-line skirt + flats), rooftop runner (athletic tank + running shorts + trainers), rain city (raincoat + tapered pants + boots), gothic concert (lined velvet dress + combat boots), airship engineer (coverall + utility belt + boots), fantasy envoy (ceremonial robe + embroidered sash + flats), retro racer (racing coverall + high-top shoes), summer festival (lined sundress + straw-style accessories), academy-inspired adult fashion (waistcoat + pleated skirt or slacks + loafers), space mechanic (utility jumpsuit + bracers + boots), evening gala (satin gown + opera gloves + heels). Recipes must be stored only when IDs resolve to real fitted items; do not turn these descriptions into bogus stock IDs.

## 4. Architecture and exact target paths

All NEW paths are proposed files, not claims that the repo already contains them.

```text
src/fashion/
  schema.js              NEW validation and per-garment capability registry
  morph.js               NEW immutable authored position/normal delta application
  search.js              NEW style filtering (uses wardrobe.fits)
  controls.js            NEW garment adjustment UI helper
  fit-check.js           NEW geometry invariants and collision diagnostics
  support.js             NEW garment support profile adapter to existing physics
tools/fashion/
  part-binary.mjs         NEW pack and inspect Mazat fitted-piece binary
  validate-assets.mjs     NEW preflight for actual files, topology, rights
  import-fitted.mjs       NEW local staged compiler/manifest integration
tools/test-fashion.mjs    NEW regression suite
public/library/pieces/    EXISTING reviewed assets/index
docs/fashion.md          NEW authoring/format guide
src/wardrobe.js          EXTEND capability selection / metadata
src/pieces.js            EXTEND append at garment branch
src/controls.js          EXTEND Clothes tab/reset
src/catalog.js           EXTEND validate
src/compose.js           EXTEND ordering only where necessary
src/editor.js            EXTEND refresh dependency + change routing
tools/create.mjs         EXTEND recipe options/validation
tools/mcp.js             EXTEND existing list/create tools
```

No new dependency is required for basic implementation: JavaScript, typed arrays, Three.js and existing fast-png are sufficient. Optional Three.js mesh BVH for collision broadphase after version/license review; use Blender as offline fit authoring and export process, not browser runtime. New modules should be about 150–300 lines where practical. Reuse legacy geometry and shader pipeline.

## 5. Data design and parameter validation

Use optional recipe field `fashion: { version: 1, edits: { [garmentId]: { [parameterId]: signedInteger } } }`. Only selected real garment IDs can have edits. Neutral 0 retains exact stock geometry. No universal geometry slider. For each real mesh part, rig and parameter author signed endpoint delta files with matching vertex order from the baseline. Declare whether negative/positive endpoints exist. Store control bounds and safety/coverage validation results separately. Use author metadata rather than fixed chest/hip coordinates.

Proposed control IDs: hemLength, sleeveLength, collarHeight, necklineDepth, necklineWidth, backOpening, strapWidth, waistRise, garmentEase, flare, cuffWidth, slitHeight, drape, panelWidth. A compatible parameter's range is established by authored endpoint tests. Topology-altering cuts require independent fitted assets, not vertex deletion by slider. A base-layer mask must stay valid throughout the range; if opening changes coverage, use independently authored cut variants with matching masks rather than interpolating mask alpha. Only expose adjustment controls for supported marks. Do not add individual shape controls to texture-only layers.

### NEW src/fashion/schema.js

```js
export const fashionLabels = Object.freeze({
  hemLength:'Hem length', sleeveLength:'Sleeve length',
  collarHeight:'Collar height', necklineDepth:'Neckline depth',
  necklineWidth:'Neckline width', backOpening:'Back opening',
  strapWidth:'Strap width', waistRise:'Waist rise', garmentEase:'Garment ease',
  flare:'Flare', cuffWidth:'Cuff width', slitHeight:'Slit height',
  drape:'Drape', panelWidth:'Panel width'
});
function record(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
export function controlsFor(row, rig, build) {
  if (!row?.fashion || !Array.isArray(row.parts) ||
      !row.fashion.builds?.includes(build)) return {};
  const caps={};
  for (const [key,c] of Object.entries(row.fashion.controls ?? {})) {
    if (!Object.hasOwn(fashionLabels,key)) throw Error('Unknown fashion control: '+key);
    if(!Number.isInteger(c.min)||!Number.isInteger(c.max)||
        c.min < -100||c.max > 100||c.min>0||c.max<0||c.min===c.max)
      throw Error('Invalid control range: '+key);
    const targets=c.targets?.[rig];
    if(!Array.isArray(targets)||!targets.length) continue;
    const seen=new Set();
    for(const t of targets){
      if(!Number.isInteger(t.part)||t.part<0||t.part>=row.parts.length||
          seen.has(t.part)||!row.parts[t.part][rig])
        throw Error('Invalid fashion target: '+key);
      seen.add(t.part);
      if((c.min<0&&!t.negative)||(c.max>0&&!t.positive))
        throw Error('Missing endpoint: '+key);
    }
    if(row.fashion.coverageValidated!==true) continue;
    caps[key]=c;
  }
  return caps;
}
export function normalizeFashion(recipe, rows, rig) {
  const raw=recipe.fashion;
  if(raw===undefined) return undefined;
  if(!record(raw)||raw.version!==1||!record(raw.edits)) throw Error('Invalid fashion settings');
  if(Object.keys(raw).some(k=>!['version','edits'].includes(k)))throw Error('Unknown fashion field');
  const selected=new Set(Object.values(recipe.wear??{}));
  const index=new Map(rows.map(row=>[row.id,row]));
  const edits=Object.create(null);
  for(const [id, values] of Object.entries(raw.edits)){
    if(!selected.has(id)||!index.has(id)||!record(values)) throw Error('Inactive garment: '+id);
    const caps=controlsFor(index.get(id),rig,recipe.build??'Sculpt');
    const next=Object.create(null);
    for(const [key,v] of Object.entries(values)){
      const c=Object.hasOwn(caps,key)?caps[key]:undefined;
      if(!c||!Number.isInteger(v)||v<c.min||v>c.max) throw Error('Unsupported garment edit: '+key);
      if(v!==0) next[key]=v;
    }
    if(Object.keys(next).length)edits[id]=next;
  }
  return {version:1,edits};
}
// profile must be resolved from the project's reviewed profile registry,
// never a boolean supplied by an imported recipe.
export function assertFashionEligibility(recipe,rows,profile){
  const selected=new Set(Object.values(recipe.wear??{}));
  for(const row of rows)
    if(selected.has(row.id)&&row.fashion?.adultOnly&&profile?.adultDesign!==true)
      throw Error('Garment not available for this design profile: '+row.id);
}
export function pruneFashion(recipe) {
  if(!recipe.fashion) return;
  const active=new Set(Object.values(recipe.wear??{}));
  for(const id of Object.keys(recipe.fashion.edits))
    if(!active.has(id)) delete recipe.fashion.edits[id];
  if(!Object.keys(recipe.fashion.edits).length) delete recipe.fashion;
}
```

Integrate normalizeFashion in catalog.validate when lib.pieces is available. Current worker compose fetches actual catalog inside pieces(); repeat normalization there with decoded rows and actual selected rig (required because lib can lack pieces). For CLI validate after loading index; no bypass of final compiler check. Never trust an imported recipe's coverageValidated flag; only read the actual reviewed asset descriptor. For imports, reject nonempty garment edits unless a fitted profile exists. Add adult-profile gate for eligible fashion categories using explicit design metadata maintained by the project; do not infer from projection, rig or body size. There is no verified adult-profile registry in the existing branch: add a reviewed registry and resolve it against the chosen design preset; unknown, imported, or age-ambiguous profiles get no adult-only garments. Until registry integration is complete, fail closed by passing undefined. Run assertFashionEligibility before selection in UI and again in the compiler and CLI/MCP.

## 6. Real geometry edits: blend author-authored endpoints

The raw part format from pieces.js: Float32 positions (12*n bytes), Float32 normals (12*n), Float32 UV (8*n), Uint16 joint indices (8*n), Float32 weights (16*n), Uint16 triangle indices (2*count). Total 56*n + 2*count bytes. Existing append reads this buffer and runs fitCut then glTF accessor assembly. Validate and apply new garment-specific morphs immediately **after existing fitCut and sleeve corrections**, before accessors are created. Each endpoint authored on the corresponding post-fitCut neutral vertices with consistent topology and normalized normal deltas; validate coverage and seams across combined edits. If a special under-cape modification changes topology or rest shape, author endpoints for that state or disable unsupported sliders.

Proposed delta format: contiguous little-endian Float32 position deltas (3*n), then normal deltas (3*n), exact 24*n bytes. Store one file per rig, part, endpoint. Reference descriptors include file and verified SHA-256 for base fit/delta. The offline validator must verify topology, source digest, sizes and target vertex counts. Runtime applies to fresh position arrays, never mutates cached binary bytes.

### NEW src/fashion/morph.js

```js
import {controlsFor} from './schema.js';
const EPS=1e-8;
export function decodeDelta(bytes,n){
  if(!(bytes instanceof Uint8Array)||!Number.isSafeInteger(n)||n<=0||bytes.byteLength!==24*n)
    throw Error('Invalid fashion delta length');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const pos=new Float32Array(3*n),normal=new Float32Array(3*n);
  for(let i=0;i<3*n;i++){
    pos[i]=view.getFloat32(i*4,true);
    normal[i]=view.getFloat32((3*n+i)*4,true);
    if(!Number.isFinite(pos[i])||!Number.isFinite(normal[i]))
      throw Error('Invalid fashion delta');
  }
  return {pos,normal};
}
export function applyMorphs(sourcePos,sourceNormal,morphs,maxDisplacement=0.25){
  if(sourcePos.length!==sourceNormal.length||sourcePos.length%3||
      !Number.isFinite(maxDisplacement)||maxDisplacement<=0)
    throw Error('Invalid garment geometry');
  const pos=sourcePos.slice(),normal=sourceNormal.slice();
  for(const {delta,weight} of morphs){
    if(delta.pos.length!==pos.length||delta.normal.length!==normal.length||
        !Number.isFinite(weight)||weight<0||weight>1)throw Error('Invalid morph blend');
    for(let i=0;i<pos.length;i++){
      pos[i]+=delta.pos[i]*weight; normal[i]+=delta.normal[i]*weight;
    }
  }
  for(let i=0;i<pos.length;i+=3){
    const displacement=Math.hypot(pos[i]-sourcePos[i],pos[i+1]-sourcePos[i+1],pos[i+2]-sourcePos[i+2]);
    const len=Math.hypot(normal[i],normal[i+1],normal[i+2]);
    if(!Number.isFinite(displacement)||displacement>maxDisplacement||
        !Number.isFinite(len)||len<EPS)throw Error('Invalid combined garment deformation');
    for(let j=0;j<3;j++)normal[i+j]/=len;
  }
  return {pos,normal};
}
export async function morphPart({row,partIndex,rig,build,recipe,pos,normal,load}){
  const values=recipe.fashion?.edits?.[row.id]??{};
  if(!Object.keys(values).length)return {pos,normal};
  const caps=controlsFor(row,rig,build);
  const morphs=[];
  for(const [key,v] of Object.entries(values)){
    if(!Object.hasOwn(caps,key))throw Error('Unsupported garment control '+key);
    const c=caps[key];
    if(!Number.isInteger(v)||v<c.min||v>c.max)throw Error('Out of range '+key);
    const target=c.targets[rig].find(x=>x.part===partIndex);
    if(!v||!target)continue;
    const descriptor=v<0?target.negative:target.positive;
    if(!descriptor||typeof descriptor.file!=='string'||
        !/^fashion\/[A-Za-z0-9_-]+\.bin$/.test(descriptor.file))throw Error('Invalid delta file');
    const data=await load(descriptor.file);
    morphs.push({delta:decodeDelta(data,pos.length/3),weight:Math.abs(v)/(v<0?-c.min:c.max)});
  }
  // No-op preserves original exact data, including stock normals.
  return morphs.length?applyMorphs(pos,normal,morphs):{pos,normal};
}
```

The default 0.25 m total displacement is a coarse guard only, not anatomical or collision certification. Tighten per asset in reviewed metadata and enforce validated combined parameter limits. Normal deltas preserve authored seams; if multiple morphs require exact normal reconstruction, use seam-aware derivative or face normals with authored smoothing. Do not widen ranges simply because tests reject them.

### Exact integration points in existing code

1. Import normalizeFashion, assertFashionEligibility and morphPart in src/pieces.js. Immediately after constructing the normalized wardrobe catalog and before selecting rows, calculate normalized fashion for actual rig and build: `const fashionRecipe={...p,fashion:normalizeFashion(p,catalog,rig)};`. Validate selected adult-only rows against the resolved reviewed design profile. Reject nonempty edits before the early return for no selected pieces; imported bases reject fashion edits. Use normalized recipe for reads, not mutating the caller.
2. Modify nested append signature to accept an extra `partIndex` argument. Change the existing call `await append(body, i, part[rig], false, row)` to `await append(body, i, part[rig], false, row, index)`. Keep hair calls unchanged. The pre-existing seamless suit special branch bypasses append and is not eligible for these controls. In the garment-only branch after fitCut/easeSleeve/drapePoncho and before mesh.primitives.push, add:

```js
// Existing append() already owns pos, normal, rig, p, row and get().
({pos,normal}=await morphPart({
  row,partIndex,rig,build:p.build??'Sculpt',
  recipe:fashionRecipe,pos,normal,load:get
}));
```

3. Keep existing JOINTS_0, WEIGHTS_0, UV and triangles unchanged by fashion morphs. Source endpoint must be generated for each actual rig/part, not reused across rigs. No mutation of cached arrays.
4. Core sculpt fields then move garment and body through existing compose path. Since fashion changes are compiled before source snapshot, live body slider changes should preserve them. Fashion edits themselves trigger worker rebuild, not the special sculpt prefix. Validate old recipe and worker/CLI equality.
5. If a shape parameter requires topology changes, use a different item ID with complete assets and mask rather than morphing.
6. Existing selectPiece can change several slots; prune stale fashion edits after it performs its own cleanup. Handle all early-return hair branches correctly; only prune for wardrobe changes. Retain other slot edits and material overrides. For compatible finish changes transfer edits only if both rows share same exact base and endpoint hashes; otherwise clear incompatible controls and explain.

## 7. Search, fashion browsing and functional UI

Do not use the raw 264 design names as selectable models. Browsing should list only actual asset-backed rows. Style family filters may be populated from metadata in reviewed rows; show backlog in separate developer docs. Stable IDs are used for save/load and dye keys.

### NEW src/fashion/search.js

```js
export function filterFashion(rows,{slot,query='',family,rig,body,build,adult=false},fits){
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(row=>{
    if(row.hidden||!row.parts|| (slot&&row.slot!==slot)||!fits(row,body))return false;
    if(row.fashion?.adultOnly&&!adult)return false;
    if(row.fashion?.builds&&!row.fashion.builds.includes(build))return false;
    if(!row.parts.every(part=>Object.hasOwn(part,rig)))return false;
    const tags=row.fashion?.tags??[];
    if(family&&!tags.includes(family))return false;
    const hay=[row.id,row.label,row.slot,row.family,...tags].filter(Boolean).join(' ').toLowerCase();
    return words.every(word=>hay.includes(word));
  });
}
```

Preserve legacy texture-only rows (empty parts arrays are valid where catalog marks mask/layers). Use existing rackEntries and finishes behavior to avoid duplicate finish cards. Do not weaken existing source selection and fit filtering. Add per-rig fit to fitFor, but keep its current explicit override IDs and always validate part descriptors. Add style tags as sidecar metadata and search aliases for existing catalog rows only after examining actual assets.

### NEW src/fashion/controls.js

```js
import {controlsFor,fashionLabels,pruneFashion} from './schema.js';
export function mountFashionControls(root,{row,rig,build,recipe,change,t}){
  const caps=controlsFor(row,rig,build);
  const entries=Object.entries(caps);
  if(!entries.length)return;
  const section=document.createElement('section');
  const title=document.createElement('h3');title.textContent=t('Garment fit');section.append(title);
  const reset=document.createElement('button');reset.type='button';
  reset.textContent=t('Reset garment fit');
  reset.onclick=()=>change(q=>{
    if(q.fashion?.edits)delete q.fashion.edits[row.id];
    pruneFashion(q);
  });
  section.append(reset);
  for(const [id,c] of entries){
    const label=document.createElement('label');label.className='range';
    label.append(document.createTextNode(t(fashionLabels[id])));
    const output=document.createElement('output');
    const input=document.createElement('input');input.type='range';
    input.min=String(c.min);input.max=String(c.max);input.step='1';
    input.value=String(recipe.fashion?.edits?.[row.id]?.[id]??0);
    input.setAttribute('aria-label',t(fashionLabels[id]));
    function update(){
      const value=Number(input.value);output.value=String(value);
      input.style.setProperty('--pct',100*(value-c.min)/(c.max-c.min)+'%');
    }
    update();
    input.oninput=()=>{
      update();
      const v=Number(input.value);
      change(q=>{
        q.fashion??={version:1,edits:{}};
        const edits=q.fashion.edits[row.id]??={};
        if(v===0)delete edits[id];else edits[id]=v;
        if(!Object.keys(edits).length)delete q.fashion.edits[row.id];
        pruneFashion(q);
      },'fashion.'+row.id+'.'+id);
    };
    label.append(output,input);section.append(label);
  }
  root.append(section);
}
```

Integrate after selected row is resolved in src/controls.js Clothes section. For fitted rig choose actual composer base: currently separates uses Rimor for male, Astrid for female; verify preparedBase path and use compiled rig metadata rather than guessing. Add 'fashion' to Clothes reset keys, translations for all labels, refresh dependency if template changed. Existing change handles grouped undo and worker rebuild; verify reset triggers rebuild and panel refresh. Keep controls visible while worker rebuilds, debounce like existing sliders. No fake settings if asset metadata absent.

## 8. Outfit selection and slot rules

- Use existing selectPiece for every selection; it already preserves material edits and handles Onepiece conflict. Add validation before calling and pruneFashion after.
- New adult-only category visibility requires adult design profile metadata validated by the compiler. Ordinary sports and resort fashion may be provided with appropriate coverage on supported models. Do not assume Chibi is adult just by selecting Female.
- Layer order: inner/base (required coverage when needed), main garment, outer layer, then armor/accessory. Existing slot order and geometry constraints should be preserved. Avoid hidden body erosion from stale masks. On morph range changes only use prevalidated masks for all supported states.
- Rigid parts use bone weights/attachments; cloth uses existing skin fit and optional physically motivated cloth under separate solver.
- Dye channels use existing materialKeys and surfaces; avoid index-only material persistence for new assets. Existing old recipe aliases remain supported. Add brand-new IDs, never recycle retired ones.
- Body/garment collision validation for every proposed mesh and authored range. Fitted means stable pose and representative animations, not simply intersecting the body in T-pose.


## 9. Asset authoring and verified binary compilation

Each approved design needs an actual source mesh, UV layout, original texture/material files, both rig fits where intended, and a license record. In Blender, work in meters, copy the relevant Mazat rig and bind pose, fit to the corresponding body, transfer bone weights, manually correct articulation areas, triangulate and export loop-split vertices (preserve UV/normal seams). Never assume an imported mesh's bone indices match Mazat's skin: map bone names to the exact skin.joints order. Remove weights below the project threshold, keep the four strongest, normalize them and fail if a vertex has no valid weight. Use the reviewed import source mapping; do not simply rename arbitrary GLBs to .bin.

### NEW tools/fashion/part-binary.mjs

The following is the real encoder and decoder for one fitted part, not a GLB exporter. It rejects corrupted geometry, mismatched streams and invalid weights. A joint count must come from the actual target skin.

```js
const streams=[
  ['pos',3,4,'Float32'],['normal',3,4,'Float32'],
  ['uv',2,4,'Float32'],['joints',4,2,'Uint16'],
  ['weights',4,4,'Float32']
];
function checkCounts(n,count,jointCount){
  if(!Number.isInteger(n)||n<3||n>65536||
     !Number.isInteger(count)||count<3||count%3!==0||
     !Number.isInteger(jointCount)||jointCount<1||jointCount>65536)
    throw Error('Invalid part dimensions');
}
export function validatePart(p,jointCount){
  const n=p.pos.length/3,count=p.indices.length;
  checkCounts(n,count,jointCount);
  for(const [key,width] of streams){
    if(p[key].length!==n*width||
        !p[key].every(Number.isFinite))throw Error('Invalid '+key);
  }
  for(let i=0;i<n;i++){
    const len=Math.hypot(...p.normal.slice(3*i,3*i+3));
    if(Math.abs(len-1)>0.02)throw Error('Unnormalized normal');
    let total=0;
    for(let j=4*i;j<4*i+4;j++){
      if(!Number.isInteger(p.joints[j])||p.joints[j]<0||
         p.joints[j]>=jointCount||p.weights[j]<0||p.weights[j]>1)
        throw Error('Invalid skin influence');
      total+=p.weights[j];
    }
    if(Math.abs(total-1)>0.001)throw Error('Unnormalized skin weights');
  }
  for(const x of p.indices)
    if(!Number.isInteger(x)||x<0||x>=n)throw Error('Invalid index');
  for(let i=0;i<count;i+=3){
    const [a,b,c]=p.indices.slice(i,i+3);
    if(a===b||b===c||a===c)throw Error('Degenerate triangle');
    const u=[0,1,2].map(k=>p.pos[3*b+k]-p.pos[3*a+k]);
    const v=[0,1,2].map(k=>p.pos[3*c+k]-p.pos[3*a+k]);
    if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],
      u[0]*v[1]-u[1]*v[0])<1e-12)throw Error('Collapsed triangle');
  }
  return {n,count};
}
export function encodePart(p,jointCount){
  const {n,count}=validatePart(p,jointCount);
  const bytes=new Uint8Array(56*n+2*count);
  const view=new DataView(bytes.buffer);
  let offset=0;
  for(const [key,,size,type] of [...streams,['indices',1,2,'Uint16']])
    for(const value of p[key]){
      view['set'+type](offset,value,true);offset+=size;
    }
  return {bytes,n,count};
}
export function decodePart(bytes,n,count,jointCount){
  checkCounts(n,count,jointCount);
  if(!(bytes instanceof Uint8Array)||bytes.length!==56*n+2*count)
    throw Error('Invalid fitted part length');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const part={};let offset=0;
  for(const [key,width,size,type] of [...streams,['indices',1,2,'Uint16']]){
    const length=key==='indices'?count:n*width;
    const array=type==='Float32'?new Float32Array(length):new Uint16Array(length);
    for(let i=0;i<length;i++){
      array[i]=view['get'+type](offset,true);offset+=size;
    }
    part[key]=array;
  }
  validatePart(part,jointCount);return part;
}
export function encodeDelta(neutral,endpoint){
  const {pos,normal,indices,uv,joints,weights}=neutral;
  for(const key of ['indices','uv','joints','weights']){
    const a=neutral[key],b=endpoint[key];
    if(a.length!==b.length||!a.every((x,i)=>x===b[i]))
      throw Error('Endpoint changes '+key);
  }
  if(pos.length!==endpoint.pos.length||normal.length!==endpoint.normal.length)
    throw Error('Endpoint topology mismatch');
  const bytes=new Uint8Array(4*(pos.length+normal.length));
  const view=new DataView(bytes.buffer);
  let offset=0;
  for(const key of ['pos','normal'])for(let i=0;i<neutral[key].length;i++){
    const x=endpoint[key][i]-neutral[key][i];
    if(!Number.isFinite(x))throw Error('Invalid endpoint');
    view.setFloat32(offset,x,true);offset+=4;
  }
  return bytes;
}
```

Do not use Blender Shape Key vertex indices without resolving loop splits. Neutral and edited endpoints must pass the same position/normal/UV/weight pipeline and identical topology checks. Preserve seams, winding and bone weights. A post-fitCut capture tool should export the actual neutral runtime streams to author against, then hash that capture. The existing fitter's raw binary is not always the same as the post-fitCut surface; do not substitute hashes between stages.

### NEW tools/fashion/validate-assets.mjs

This provides a read-only preflight for reviewed manifest rows. It hashes the actual file, checks the binary and each declared endpoint; it does not update the catalog, certify rights or automatically certify geometry coverage. Use the same root used by existing pieces loader.

```js
import {readFile,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {decodePart} from './part-binary.mjs';
import {decodeDelta} from '../../src/fashion/morph.js';
import {controlsFor} from '../../src/fashion/schema.js';

export async function readAsset(root,file){
  if(typeof file!=='string'||!file||file.includes('\\')||
     file.split('/').some(s=>!s||s==='.'||s==='..')||
     isAbsolute(file))throw Error('Invalid asset path');
  const base=await realpath(root),path=await realpath(resolve(base,file));
  const rel=relative(base,path);
  if(rel.startsWith('..')||isAbsolute(rel))throw Error('Escaped asset root');
  return readFile(path);
}
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function verified(root,d){
  const bytes=await readAsset(root,d.file);
  if(!/^[a-f0-9]{64}$/.test(d.sha256??'')||sha(bytes)!==d.sha256)
    throw Error('Digest mismatch: '+d.file);
  return bytes;
}
export async function validateAssets(root,row,jointCounts){
  if(!row.id||!Array.isArray(row.parts)||!row.parts.length)
    throw Error('Missing fitted parts');
  const rights=row.fashion?.rights;
  if(!rights?.author||!rights?.license||!rights?.source||
     rights.redistributionApproved!==true)
    throw Error('Missing reviewed rights record');
  for(const rig of Object.keys(jointCounts)){
    const available=row.parts.filter(part=>part[rig]);
    if(!available.length)continue;
    if(available.length!==row.parts.length)throw Error('Incomplete rig '+rig);
    for(const part of available){
      const d=part[rig];
      const bytes=await verified(root,d);
      decodePart(bytes,d.n,d.count,jointCounts[rig]);
      if(part.map)await readAsset(root,part.map);
    }
    for(const build of row.fashion.builds??[]){
      const caps=controlsFor(row,rig,build);
      for(const c of Object.values(caps))for(const target of c.targets[rig]){
        const part=row.parts[target.part][rig];
        for(const d of [target.negative,target.positive].filter(Boolean)){
          if(d.baseSha256!==part.sha256)throw Error('Endpoint raw source mismatch');
          const bytes=await verified(root,d);
          decodeDelta(bytes,part.n);
        }
      }
    }
  }
  if(!Object.keys(jointCounts).some(rig=>row.parts.every(p=>p[rig])))
    throw Error('No fully supported rig');
  return row.id;
}
```

The baseSha256 field above binds the endpoint to the raw source asset. Independently record a hash of the post-fitCut neutral capture and existing fitter version in the authored metadata; coverage tests must re-run whenever that capture differs. Rights fields are a human-reviewed attestation, not legal determination. Validate masks, textures, optional maps and thumbnails through the existing library validator plus image decoding.

### NEW src/fashion/fit-check.js

A cheap topology-invariant check at authored endpoint and combined edit states. It rejects collapsed faces and excessively distorted edges; it is **not** a collision detector. Perform mesh-to-mesh collision checks separately.

```js
export function checkFitGeometry(neutral,edited,indices,{maxStretch=2.5,minRatio=0.12}={}){
  if(neutral.length!==edited.length||neutral.length%3||indices.length%3)
    throw Error('Mismatched topology');
  const edge=(p,a,b)=>Math.hypot(
    p[a*3]-p[b*3],p[a*3+1]-p[b*3+1],p[a*3+2]-p[b*3+2]);
  const issues=[];
  for(let i=0;i<indices.length;i+=3){
    const tri=[indices[i],indices[i+1],indices[i+2]];
    for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3];
      const base=edge(neutral,a,b),now=edge(edited,a,b);
      if(!Number.isFinite(base)||!Number.isFinite(now)||base<1e-8||
         now/base>maxStretch||now/base<minRatio)
        issues.push({triangle:i/3,edge:j,reason:'edge distortion'});
    }
    const u=tri.map(a=>edited.slice(a*3,a*3+3));
    const x=u[1].map((v,k)=>v-u[0][k]),y=u[2].map((v,k)=>v-u[0][k]);
    const area2=Math.hypot(x[1]*y[2]-x[2]*y[1],
      x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]);
    if(!Number.isFinite(area2)||area2<1e-12)
      issues.push({triangle:i/3,reason:'collapsed face'});
  }
  return issues;
}
```

Use offline Blender BVHTree overlap and nearest-surface queries on evaluated posed meshes, with intentional skin contact documented as region exclusions rather than blanket disabling collision. Evaluate body, garment, garment-to-garment and lining coverage across all extremes; use signed distance only for a known watertight, consistently oriented proxy. Confirm visible intersections with render captures. Reject any unapproved intersection in exposed regions, including animation interpolation. For each rig test neutral first, then representative body extrema, each garment endpoint, incompatible combinations, walking, running, sitting, crouching, reaching, turning, and jump/land. Use full mesh checks offline and bounding volumes or existing solver colliders in preview. Test combinations pairwise, then worst-case triads; prohibit combinations not certified if ranges interact adversely.

### Staged import workflow

Implement tools/fashion/import-fitted.mjs as a CLI that reads reviewed descriptors, invokes validateAssets, compares IDs against the existing public/library/pieces/index.json rows, rejects duplicates and produces a staged patch. Keep the existing catalog's outer structure and ordering. Use a separate review directory, never publish a half-built item, and never alter original source assets. Integrate with repository's established library compiler/lock after review.

```js
// tools/fashion/import-fitted.mjs
import {readFile,writeFile} from 'node:fs/promises';
import {validateAssets} from './validate-assets.mjs';
const [root,incomingFile,existingFile,jointsFile,out]=process.argv.slice(2);
if(!root||!incomingFile||!existingFile||!jointsFile||!out)
  throw Error('Usage: node tools/fashion/import-fitted.mjs <asset-root> <incoming.json> <existing.json> <joint-counts.json> <new-patch.json>');
const json=async file=>JSON.parse(await readFile(file,'utf8'));
const existing=await json(existingFile),incoming=await json(incomingFile);
const joints=await json(jointsFile);
const rows=existing; // Audited index.json is a top-level array.
if(!Array.isArray(rows)||!Array.isArray(incoming))throw Error('Expected catalog arrays');
const ids=new Set(rows.map(x=>x.id));
for(const row of incoming){
  if(ids.has(row.id))throw Error('Duplicate garment ID '+row.id);
  await validateAssets(root,row,joints);
  ids.add(row.id);
}
await writeFile(out,JSON.stringify({additions:incoming},null,2)+'\n',{flag:'wx'});
console.log('Validated '+incoming.length+' additions; existing catalog unchanged');
```

The CLI intentionally generates an additions patch, not an automatic catalog merge. The audited index.json is a top-level array; retain that schema. If the asset rights don't permit a public copy, keep it private or decline to publish.

## 10. Garment support, existing physics and cloth

Do not install a second competing breast/hip simulation; the current branch already has a tissue motion implementation. Keep its ownership of body deformation. A garment support profile describes fabric response, not body shape. For example, a rigid chest plate requires low movement; loose outerwear should follow the underlying fit without double-applying body displacement. Retain the existing rest geometry and skin mapping. Apply any garment response once in the same local frame, after skeletal motion and before export preview evaluation. Do not apply it to hair/rigid accessories.

### NEW src/fashion/support.js

```js
export function supportProfile(row){
  const src=row.fashion?.support??{};
  const result={};
  for(const [key,def] of Object.entries({
    bodyFollow:1,secondaryFollow:1,stiffness:0.5,damping:0.5
  })){
    const v=src[key]??def;
    if(!Number.isFinite(v)||v<0||v>1)throw Error('Invalid support '+key);
    result[key]=v;
  }
  return result;
}
export function blendGarmentDisplacement(rest,bodyMoved,secondaryMoved,profile){
  if(rest.length!==bodyMoved.length||rest.length!==secondaryMoved.length)
    throw Error('Displacement stream mismatch');
  const out=new Float32Array(rest.length);
  for(let i=0;i<out.length;i++){
    const v=rest[i]+profile.bodyFollow*(bodyMoved[i]-rest[i])+
      profile.secondaryFollow*(secondaryMoved[i]-bodyMoved[i]);
    if(!Number.isFinite(v))throw Error('Invalid garment displacement');
    out[i]=v;
  }
  return out;
}
```

Use this adapter only where existing tissue-preview exposes distinct corresponding streams with the same coordinate space and vertex mapping; if its actual API doesn't, adapt its existing displacement function rather than inventing a second stream. Metadata by itself does not generate cloth dynamics. Stiffness and damping are normalized authoring metadata to be mapped to an actual supported solver, not pretend physics controls. Keep any conditional cloth runtime behind a separate feature flag. Use deterministic fixed-step simulation (60 Hz, max 4 substeps/frame), conservative motion limits, collision proxies and settle/reset on seek. Do not enable dynamic cloth until rig-specific skirt/coat bones or correctly bound cloth vertices and tested collision shapes exist.

## 11. Materials and rendering

- Use current dye/tint keys, per-finish material IDs and existing material override code; do not fork texture loading.
- Base color: sRGB. Normal/roughness/metallic maps: linear. Generate normal textures only where meaningful, and preserve existing MToon shading, outlines, face tone and selective-color mode.
- Use opaque/alpha-mask materials for ordinary apparel. Lined lace/mesh should use a separate opaque underlying layer. Avoid alpha blend ordering problems and avoid accidental see-through areas. Validate both front and back, especially thin cloth and outlines.
- 1024x1024 typical textures, 2048x2048 for hero garments, 512x512 small accessories; reuse compatible texture atlases. Thumbnail 256x256 or existing UI standard, generated from reviewed asset.
- Never write original body or hair materials when applying garment changes. Test tints with all renderer modes already supported by the branch.
- Release original generic prints and patterns; brand/franchise graphics require separate authorization. Do not copy another game's distinctive costume exactly.

## 12. VRM, glTF and Godot integration

Existing compose/pack remains the authority. Bake selected garment fit into skinned vertex positions/normals and retain JOINTS_0, WEIGHTS_0, UVs, primitive material assignment and skin binding. Keep the original rest pose and humanoid mappings. Garment sliders are editor configuration: portable VRM carries the resulting selected geometry, not a promise that every external viewer supports these custom adjustable settings. Preserve recipe separately for round-trip editing. Keep original VRM version and existing extension conventions; do not change humanoid bones or add new required custom extensions. For newly authored accessories use already supported attachment bones and valid skin weights.

- Run existing VRM export and inspect resulting GLB accessors, index bounds, texture links, buffer lengths and extension references.
- Validate with project's current glTF validation if available; otherwise add Khronos glTF Validator as an optional development-only tool. Check its current license before pinning; it cannot validate all VRM semantics.
- Reimport using the project's actual Three.js/VRM loader and verify garment fit, pose, materials, expressions, humanoid mapping and existing spring bones.
- For New Avalon (DocDamage/low-poly-game): test the project's actual Godot VRM/glTF import path. Use the existing export engine kit where applicable; verify skeletal animation retargeting, materials, layer visibility and axis/scale. Do not assume custom web shaders or garment physics automatically transfer. Bake static shape and use native engine materials or compatible conversion for cloth; recreate runtime-only solver behavior only if needed.
- VRM spring bone chains may represent garment bones only where genuinely authored, tested and exported using the existing version-specific spring extension. Do not encode generic point cloth simulation as fictional VRM extensions.

## 13. Testing and performance gates

### NEW tools/test-fashion.mjs

These are real dependency-free core unit tests. Fixtures are synthetic geometry, strictly test-only; do not ship them as garment assets.

```js
import assert from 'node:assert/strict';
import {encodePart,decodePart,encodeDelta} from './fashion/part-binary.mjs';
import {decodeDelta,applyMorphs,morphPart} from '../src/fashion/morph.js';
import {normalizeFashion,pruneFashion,assertFashionEligibility} from '../src/fashion/schema.js';
import {filterFashion} from '../src/fashion/search.js';
import {checkFitGeometry} from '../src/fashion/fit-check.js';
import {supportProfile,blendGarmentDisplacement} from '../src/fashion/support.js';

const part={
  pos:new Float32Array([0,0,0,1,0,0,0,1,0]),
  normal:new Float32Array([0,0,1,0,0,1,0,0,1]),
  uv:new Float32Array([0,0,1,0,0,1]),
  joints:new Uint16Array(12),
  weights:new Float32Array([1,0,0,0,1,0,0,0,1,0,0,0]),
  indices:new Uint16Array([0,1,2])
};
const packed=encodePart(part,1);
assert.equal(packed.bytes.length,174);
assert.deepEqual(decodePart(packed.bytes,3,3,1),part);
assert.throws(()=>decodePart(packed.bytes.subarray(1),3,3,1));
assert.throws(()=>encodePart({...part,indices:new Uint16Array([0,1,3])},1));
const target={...part,pos:part.pos.slice()};
target.pos[0]=0.1;
const deltaBytes=encodeDelta(part,target);
const delta=decodeDelta(deltaBytes,3);
assert.throws(()=>decodeDelta(deltaBytes.subarray(1),3));
assert.throws(()=>encodeDelta(part,{...target,indices:new Uint16Array([1,0,2])}));
const half=applyMorphs(part.pos,part.normal,[{delta,weight:0.5}]);
assert.ok(Math.abs(half.pos[0]-0.05)<1e-6);
assert.equal(part.pos[0],0);
assert.deepEqual(checkFitGeometry(part.pos,half.pos,part.indices),[]);
assert.ok(checkFitGeometry(part.pos,new Float32Array(9),part.indices).length);
const row={
  id:'test-only',label:'Test top',slot:'Tops',
  parts:[{Astrid:{file:'test.bin',n:3,count:3}}],
  fashion:{builds:['Sculpt'],coverageValidated:true,tags:['tops'],
    controls:{hemLength:{min:0,max:100,targets:{Astrid:[
      {part:0,positive:{file:'fashion/test.bin'}}
    ]}}}}
};
const recipe={wear:{Tops:row.id},build:'Sculpt',fashion:{version:1,
  edits:{[row.id]:{hemLength:50}}}};
assert.equal(normalizeFashion(recipe,[row],'Astrid').edits[row.id].hemLength,50);
assert.throws(()=>normalizeFashion(recipe,[row],'Rimor'));
assert.throws(()=>normalizeFashion({...recipe,wear:{}},[row],'Astrid'));
assert.throws(()=>normalizeFashion({...recipe,fashion:{version:1,
  edits:{[row.id]:{hemLength:101}}}},[row],'Astrid'));
const result=await morphPart({row,partIndex:0,rig:'Astrid',build:'Sculpt',
  recipe,pos:part.pos,normal:part.normal,load:async()=>deltaBytes});
assert.deepEqual(result,half);
const noOp=await morphPart({row,partIndex:0,rig:'Astrid',build:'Sculpt',
  recipe:{},pos:part.pos,normal:part.normal,load:async()=>{throw Error('unexpected load')}});
assert.equal(noOp.pos,part.pos);
const filters={slot:'Tops',rig:'Astrid',build:'Sculpt',query:'test top'};
assert.deepEqual(filterFashion([row],filters,()=>true),[row]);
assert.deepEqual(filterFashion([{...row,fashion:{...row.fashion,adultOnly:true}}],
  filters,()=>true),[]);
assert.throws(()=>assertFashionEligibility(recipe,[{...row,fashion:{adultOnly:true}}],undefined));
assert.doesNotThrow(()=>assertFashionEligibility(recipe,[{...row,fashion:{adultOnly:true}}],{adultDesign:true}));
recipe.wear={};pruneFashion(recipe);assert.equal(recipe.fashion,undefined);
assert.deepEqual(blendGarmentDisplacement(new Float32Array([0]),
  new Float32Array([2]),new Float32Array([3]),supportProfile({})),
  new Float32Array([3]));
assert.throws(()=>supportProfile({fashion:{support:{bodyFollow:2}}}));
console.log('Fashion core regression assertions passed');
```

Add to package.json scripts as "test:fashion": "node tools/test-fashion.mjs"; run the existing repository scripts unchanged. Integrate real fixture garments only after approved authoring. Include:
- Old recipes with no fashion field: identical geometry/material result.
- Save/load round-trip, reset and undo/redo, selected finish transition, slot replacement and Onepiece conflict, adult profile gate in UI/CLI/MCP/compiler.
- Missing or tampered file/hash, invalid skin indices, unsupported rig, incorrect endpoint count, stale capture and combined limits.
- Every enabled style passes actual preview compile and VRM export/reimport for each declared rig and build.
- Poses and body morph combinations meet region coverage and collision checks; unsupported combinations blocked rather than silently broken.
- Browser tests of filtering, keyboard operation, responsive thumbnails and slider change behavior; test worker cancellation or last-change-wins.
- Export with existing tissue effects on/off, and confirm no double deformation.

### Performance acceptance criteria (targets, not measured claims)

| Area | Target / measurement method |
|---|---|
| Preview on RTX 3060 desktop | 60 FPS target, p95 frame time <= 16.7 ms in standard scene after loading |
| Laptop Iris Xe | >=30 FPS on reduced preview quality, p95 frame time <=33.3 ms |
| Fashion change | Immediate slider feedback, no stale compiled result; p95 warm geometry change <=250 ms for typical selected garment |
| Initial wardrobe view | Lazy thumbnails and catalog metadata only; no eager load of all 264 proposed designs |
| Geometry | typical top 2k–8k triangles, bottom 2k–8k, footwear pair 1k–5k, outerwear 4k–12k; exceptions reviewed |
| Runtime memory | Load only selected fits and deltas; bound cache and evict when changing rig/build; measure heap and GPU allocation |
| Export | No external file links in self-contained VRM; measure export time/size relative to unchanged comparable character |
| Regression | No >10% median performance regression for stock wardrobe on same hardware/browser; compare fixed recipe and camera |
| Physics | fixed-step updates; at most four catch-up steps; zero NaN/Infinity; stable after idle |

Record machine, browser, viewport, build, character/garment IDs, triangle count and texture sizes; 30-second warm samples, at least three runs. These thresholds are proposed budgets, to be refined from a measured baseline, not promises.

## 14. Dependencies and rights

| Tool | Recommendation | Licensing / distribution considerations |
|---|---|---|
| Existing JavaScript, Three.js, fast-png | Reuse current package lock | Verify actual installed versions and license files; preserve dependency notices |
| Blender | Offline cloth, weight transfer, shape keys, BVHTree and fitting | GPL software; separately assess rights of source assets and generated output |
| three-mesh-bvh | Optional, only after profiling CPU collision diagnostics | Commonly MIT; verify specific pinned release and Three.js peer compatibility |
| Khronos glTF Validator | Optional dev-only export validation | Check exact release license and preserve notices |
| Original in-house garments, CC0 or permissively licensed assets | Preferred | Track source URL, author, license identifier, version, modifications, redistribution permission |
| Marketplace/proprietary assets | Only with explicit rights | Asset use in a compiled game does not automatically grant redistribution of editable source or public VRM meshes |

Do not add runtime dependencies just to populate the design backlog. Obtain dependencies through established lock workflow and audit transitive licenses. Keep original third-party license documentation. No scraping copyrighted anime outfits or republishing private source meshes. Do not publish assets with incompatible licenses or missing provenance. Check the repository's own license before integrating contributions. These are planning recommendations, not a legal opinion.

## 15. Implementation sequence and definition of done

1. **Baseline:** check out the audited branch, record fresh HEAD, read AGENTS.md, run existing tests and benchmark neutral recipes. Record any baseline failures distinctly.
2. **Core fashion module:** add schema/morph/UI/search, preserve existing recipe semantics; integrate with actual fit path and all creation tools. Tests first.
3. **Pilot assets:** author 3 distinct garments (one top, one bottom, one outerwear), verified endpoints and both intended rig fits. No placeholder binary. Compare actual fit and export against existing garments, including animations.
4. **Library-scale expansion:** review 264 designs against current assets; map verified equivalents and author gaps; add styles in batches of 12–24. Each batch ships only with actual assets, provenance, tests, thumbnails and measured fit.
5. **Materials and coordination:** integrate finish metadata, dye channels, outfit recipes, searchable catalog; verify legacy rack behavior.
6. **Support and compatibility:** connect real soft-tissue displacement streams where appropriate; test layer fitting before enabling new physics. Validate VRM/Godot workflows.
7. **Release:** run all regression, export, collision and performance checks; update docs, license manifests and library lock through existing maintainer workflow. Add screenshots from real generated models and tests on both target machines.

Definition of done: all visible fashion items are real and selected rig/build compatible; no broken file references, duplicate IDs, fake clothing thumbnails or unimplemented sliders; old recipes still export; user adjustments persist across save/reload and undo; approved outfits are coverage-safe in supported poses; performance targets met or deviations documented; verified VRM and engine imports. This plan does not itself modify the repository.


## 16. Verification performed for this document

The branch was read through the GitHub connector at the cited commit; no write, commit or push was performed. The documented JavaScript blocks were extracted to an isolated temporary directory and syntax-checked using Node.js v24.24.0. The included dependency-free test-fashion.mjs ran successfully, including binary round-trip, malformed inputs, geometry delta blend, immutable source, rig mismatch, recipe validation, eligibility, filtering, stale edit pruning, and support blending. The asset validator module imported successfully. No full repository checkout/build, browser UI, Blender authoring, production asset compilation, real mesh collision checks, Godot import or VRM export was run. The 264 designs are a production backlog, not 264 newly created clothing assets. The snippets must be integrated and verified at the listed source insertion points; optional runtime support and the design-profile registry require real integration rather than mock data.
