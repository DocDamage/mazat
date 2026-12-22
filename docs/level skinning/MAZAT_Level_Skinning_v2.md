# MAZAT • Regional architecture and world art

**Implementation plan 2.2 · 21 December 2026 · DocDamage/mazat · `feature/lighting-vfx-motion`**

The implementation is in this branch. Start with the [progress log](MAZAT_IMPLEMENTATION_PROGRESS.md), [IDE handoff](../MAZAT_IDE_HANDOFF.md) and [render review](render-review/README.md). The appendix records the original prototype. Skip its installer and any separate patches when working here.

The reviewed conversion path builds a destructible kit from a footprint, profile and approved layout. Keep the original asset. Preserve traced openings by signing their overlay, or approve a new arrangement explicitly. Test artist meshes individually before a batch. The standard catalog, the painted house studies and the houses on the town map use different inputs.

## 1. Working from the integrated branch

The [repository audit](../MAZAT_Full_Repository_Audit.md) and [original 25 batches](level%20skinning%20plan.txt) establish scope. The review images came from the standalone kit based on `9cf2166`. This branch integrates it with the opening, room, services, regional detail, terrain, street fitting and stability work in [a0971a2](https://github.com/DocDamage/mazat/commit/a0971a282e70c8470d30e6567870ffc694b225d9). Treat the source and regression tests here as the current implementation.

| Work area | Entry points | What to preserve |
|---|---|---|
| Existing regional reconstruction | `src/kinds/structure/production/architecture/skin/generator.js`, `src/kinds/structure/production/architecture/skin/openings.js` | Source hash, rights, overlay acceptance, rooms, fixtures, services and terrain review |
| Painted house studies | `src/kinds/structure/production/architecture/skin/finish/build.js`, `src/integration/godot-structures/painted_finish.gd` | `painted-v1` is opt-in for the three eligible house plans. The separate regional detail system supports 37 profiles. |
| Catalog and towers | `src/kinds/structure/production/architecture/regions.js`, `src/kinds/structure/production/architecture/building-identity.js` | Utility clearance, damage ownership, supports and region budgets |
| Mapped geometry | `src/kinds/structure/production/architecture/town-repairs.js`, `src/kinds/structure/production/architecture/parcel-shell.js`, `src/kinds/structure/production/architecture/town-export.js` | Preserve survey anchors, reviewed lots and the full town export. Keep the block approval step before writing files. |
| Surface review | `src/kinds/structure/production/architecture/skin/finish/district.js`, `src/integration/godot-structures/district.gd` | Texture changes must leave collision and gameplay state intact. |

**Next visual check.** Inspect the [assembled Queen Street junction](render-review/images/Blender/Town/junction.webp) and [second crossing](render-review/images/Blender/Town/crossing.webp). Tile `16,12` contains the restored transition and a retail strip. The approach still overlaps adjacent paving and paint. Check edge alignment, height, markings and sidewalk continuity in context. Re-run the ten movement checks and inspect the assembled scene from above and at walking height before signing off.

There are no existing player saves to migrate. Start in a clean test world and follow the fresh-save checks in section 5. Preserve the current runtime save and restore behavior.

### Reproduce the visual checks

Use PowerShell from the repository root with Node from `.node-version`, Godot 4, and Blender on the command path. These commands create a separate run directory. The complete district stage generates several gigabytes. The identity check also works on its own for 33 cases. The five staged tiles raise the total to 38.

```powershell
$ErrorActionPreference = 'Stop'
$Repo = (git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Open the MAZAT checkout first' }
Set-Location -LiteralPath $Repo
$Run = Join-Path (Split-Path $Repo -Parent) ('mazat-review-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Run | Out-Null
function Invoke-MazatCheck {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Failed $Program $Arguments" }
}
Invoke-MazatCheck 'npm.cmd' @('ci')
Invoke-MazatCheck 'node' @('--test','tools/test-kinds/finish.test.js','tools/test-kinds/district.test.js','tools/test-kinds/building-identity.test.js','tools/test-kinds/v58-tall.test.js','tools/test-kinds/v59-fixtures.test.js')
Invoke-MazatCheck 'npm.cmd' @('test')
Invoke-MazatCheck 'npm.cmd' @('run','build')
$Paint = Join-Path $Run 'paint'
$Gallery = Join-Path $Run 'gallery'
Invoke-MazatCheck 'node' @('tools/kinds/skin-fixture.mjs',$Paint,'--paint')
Invoke-MazatCheck 'godot' @('--headless','--path',$Paint,'--import')
Invoke-MazatCheck 'godot' @('--headless','--path',$Paint,'--script','verify-skin.gd')
Invoke-MazatCheck 'godot' @('--headless','--path',$Paint,'--script','verify-finish.gd')
Invoke-MazatCheck 'node' @('tools/kinds/district-gallery.mjs',$Gallery)
Invoke-MazatCheck 'godot' @('--headless','--path',$Gallery,'--import')
Invoke-MazatCheck 'godot' @('--headless','--path',$Gallery,'--script','verify-district.gd')
Invoke-MazatCheck 'blender' @('--background','--factory-startup','--python-exit-code','1','--python','tools/kinds/blender/render_finish.py','--',$Paint,"$Run/house-renders")
Invoke-MazatCheck 'blender' @('--background','--factory-startup','--python-exit-code','1','--python','tools/kinds/blender/render_finish.py','--',"$Gallery/models","$Run/world-renders",'main_street.glb','intersection.glb','shop.glb','living_suite.glb','maple.glb','lake.glb')
Invoke-MazatCheck 'node' @('tools/kinds/audit-visuals.mjs',"$Run/audit.json")
Invoke-MazatCheck 'node' @('tools/kinds/audit-visuals.mjs',"$Run/original-bends.json",'--original-bends')
Invoke-MazatCheck 'node' @('tools/kinds/check-town.mjs',"$Run/district-25",'--district')
Invoke-MazatCheck 'node' @('tools/kinds/check-district.mjs',"$Run/all-strips")
$Identity = Join-Path $Run 'identity'
Invoke-MazatCheck 'node' @('tools/kinds/verify-identity.mjs',$Identity)
Invoke-MazatCheck 'node' @('tools/kinds/stage-repaired-tiles.mjs',$Identity,"$Run/all-strips")
Invoke-MazatCheck 'godot' @('--headless','--path',$Identity,'--import')
Invoke-MazatCheck 'godot' @('--headless','--path',$Identity,'--script','verify-identity.gd')
Copy-Item -LiteralPath 'tools/kinds/verify-walks.gd' -Destination $Identity
Invoke-MazatCheck 'godot' @('--headless','--fixed-fps','60','--path',$Identity,'--script','verify-walks.gd')
$Names = @(Get-Content -Raw "$Identity/identity.json" | ConvertFrom-Json)
$BuildingFiles = @($Names | Where-Object { $_.exterior -gt 0 } | ForEach-Object { $_.id + '.glb' })
$MapFiles = @($Names | Where-Object { $_.exterior -eq 0 } | ForEach-Object { $_.id + '.glb' })
Invoke-MazatCheck 'blender' (@('--background','--factory-startup','--python-exit-code','1','--python','tools/kinds/blender/render_finish.py','--',"$Gallery/models","$Run/stock") + $BuildingFiles)
Invoke-MazatCheck 'blender' (@('--background','--factory-startup','--python-exit-code','1','--python','tools/kinds/blender/render_finish.py','--',"$Identity/visual","$Run/map") + $MapFiles)
```

Require `MAZAT WALKS VERIFIED 10`, `MAZAT SKINS VERIFIED`, `MAZAT FINISH VERIFIED`, `MAZAT DISTRICT VERIFIED`, `MAZAT DISTRICT ALL TILES VERIFIED` and `MAZAT IDENTITY VERIFIED 38 kits`. Reject any script error. The standalone geometry run emits 33 cases. Staging the five tiles brings that to 38. `--original-bends` is a diagnostic control that disables all ten fixes. Its expected failures are historical. Use the ordinary audit for the current result.

The 25-tile test checks five seeded routes. To exercise the full index with the default spawn, run `node tools/kinds/check-town.mjs "$Run/district-full" --full --district`. This still samples routes. Review individual intersections in the assembled map.

### Revision 2.2 • Six repairs and building geometry

The integrated implementation adds real structural meshes to the regional generator and resolves the remaining six omissions in the Niagara-on-the-Lake map. It does not write to the source bake, change the main branch or reset any player data. The earlier four bend corrections remain enabled. The live catalog, the mapped town and the 37 art profiles serve different purposes.

| Feature and tile X,Z | World anchor X,Y,Z in metres | Geometry installed | Regression check |
|---|---|---|---|
| `courtyard_house` · 3,11 | 218.15, 10.7, 736.1 | Eight-vertex bent house. Triangulated foundation, inset wall pairs, framed windows, hinged entry and split saltbox plates. | 51 parts. Match **92.47 m²** and all eight source vertices. |
| `retail_wing` · 14,10 | 930.4, 9.85, 676.3 | Two-storey shop. Preserve the six-point offset wing, glazed bays, a longitudinal ramp and a clipped loft opening. | 61 parts. Match **25.67 m²**. Keep the second floor. |
| `retail_strip` · 16,12 | 1084.05, 10.7, 784 | Four-point retail parcel. A 1.03 m entrance, hinged leaf, narrow upper floor and side aisle follow the surveyed direction. | 43 parts. Match **16.97 m²**. The stock capsule ascended to 2.92 m. |
| `queen` · 16,12 | 1076.979, 10.7, 795.89 | Rebuild Queen Street between the tee and tile edge with five paired cross sections. Each interval carries pavement, curbs, sidewalks and lane markings. | 36 parts. Preserve both ends in reversed traversal order. Both ends span 18.30 m including the sidewalks. The middle contracts to about 9 m. |
| `court` · 24,15 | 1541.8, 9.7, 969.05 | Fit a gravel turning court with a beveled outer loop and an inset island. Repeat the first station at closure. | 18 convex slabs. Verify a closed walk route and no folded inner corner. |
| `landing` · 29,18 | 1897.447, 10.651, 1210.05 | Cut back each leg by 1.65 m at the hairpin and interpolate the new landing heights along the source grades. | Five slabs after subdivision. Both endpoints and elevations match the source. |

Areas are rounded to two decimals. The test compares unrounded polygon areas within `1e-6` m². The four prior route repairs cover one footpath at 10,1, the other Main Street segment at 16,12 and two streets at 18,12. The 1.25 m movement limit applies to those four edits. It does not describe the new junction, loop or landing.

**Where to inspect.** See [Town streets and repairs](render-review/README.md). In the generated project inspect `models/t_16_12/tile.json` and `models/t_16_12/regions.json`. The isolated details use local origins. Do not add them again to a tile that already contains them.

**Direct movement verification.** After mounting each isolated repair in Godot, the original town walker with a 0.30 m radius and 1.70 m height exited the three hinged entrances, climbed each of the two shop ramps to a measured 2.92 m, traversed both sidewalks and the carriageway on Queen Street, followed the closed gravel circuit and crossed the graded landing. All ten routes passed. Each test starts the walker at its own first waypoint. This proves the sampled routes in isolation. It does not test every approach, a vehicle turn, an NPC route chosen at random or a seamless walk across all tiles.

**Shape ownership.** Use `buildRegionalKit` or `splitPlacements` in `src/kinds/structure/production/architecture/regions.js` for complete buildings. `buildingPlan` and `buildArchitectureKit` remain the limited shell and individual-section APIs. The regional path invokes `addBuildingIdentity` after utilities are placed. Short buildings add a linked `identity` region. Tall buildings keep exterior groups with their host floor when possible. Full floors spill whole groups into `identity_0` or `identity_1` before the lift. The stock hotel and hospital each need one overflow region. Never assume the number of regions is always storeys plus one. The original constraints remain 96 modules per section, 20,000 near triangles per region and 24 live regions per assembly. The town packer also keeps its own stricter 19,000-triangle target.

| Catalog type | Permanent structural geometry on the regional path | What to check in play |
|---|---|---|
| `house` | Deep veranda, framed gable, two chimney pots | Stoop and door swing |
| `mansion` | Rounded projecting glazed bays, cornices, urns, double-column entrance and pediment | Bay supports and post spacing |
| `apartment` | Staggered projecting decks with end guards, rails and glass, paired mail banks | Guard collision and slab support. Existing glazing remains closed. |
| `tower` | Paired shafts with inset strips, raked lobby supports, three stepped setbacks and antenna | Upper silhouette and lift landings |
| `castle` | Two cylindrical turrets, projecting belts, drum roofs, spires and crenellated gate | Entry span and turret damage |
| `shop` | Nine sloped awning strips with separate valances, two projecting display cases and frames | Canopy height, door and glass |
| `mall` | Branching arcade supports, clerestory, roof lightwell and sloped skylight | Column clearance and atrium roof |
| `hospital` | Deep arrival shelter with pulse emblem, roof plant and twin fans | Approach width and service access |
| `school` | Clock pediment over a brick portico and grouped study bays | Sight lines and clock mount |
| `factory` | Ribbed risers, supply feeds, sawtooth monitors and paired banded stacks | Stack supports and overhead clearance |
| `warehouse` | Two raised loading pads, segmented shutter fronts and dock bollards | Main entrance and loading edge. Shutters are fixed. |
| `hotel` | Projecting drop-off canopy, marquee lamps, fluted vertical blades and pinnacles | Arrival clearance and high-rise spill links |
| `temple` | Upturned portal, nested overhanging tiers, lantern and finial | Eave connections and doorway |
| `outpost` | Asymmetric braced watchbox with glazing, overhang and radio mast | Brace clearance. The lookout is exterior geometry. |
| `bunker` | Concrete blast hood, inclined buttresses and recessed vent bands | Approach between the outer supports |
| `station` | Seven pairs of steel canopy ribs, platform beam and suspended clock | Platform headroom and arm contacts |
| `village_hall` | Framed civic portico, clock belfry, suspended bell and conical cupola | Bell supports and roof access |
| `city_block` | Four purpose-specific lots with individually capped corner structures and closed gable ends | Four entrances, clear generator bays and both internal streets |

**High-rise variants.** `apartment-10`, `hotel-12`, `hospital-15` and `tower-20` use 11, 14, 17 and 21 regions respectively. The catalog has 18 building types plus these four height presets. Styles and sizes are variants of those types. The same 12 × 10 m, two-floor, flat-roof test must yield 17 different exterior plans for the single-lot types with all identifiers and colors removed. The block has four lots and a 14 m minimum dimension. A second test rasterizes the actual near-LOD triangles of all 22 exports at 192 × 192 in one common oblique view, normalizes each axis independently, and requires 22 different binary masks. The masks test differences, not visual quality, camera readability or architectural approval.

**Mapped buildings.** `town.js` passes the baked use to `outline-building.js` on unreviewed lots. The five uses differ on a common ring. Seed 1 contains 948 houses, 100 shops, four churches, eight sheds and six buildings tagged `other`. Houses get gabled heads, shops get broad projecting brows, churches carry a ridge-supported belfry and steeple, sheds have short sloped hoods, and other buildings have a stepped stone head. Window widths, sill heights and outward lintel projections distinguish the uses even when a shell is full. 33 of the 1,066 mapped buildings use the integrated lintel without a separate extra component at the section limit. The three narrow lots use the parcel planner. Approved lot bindings and the painted controls retain their existing route. Repeated buildings of a given type can share a design.

### Building geometry and map files

All paths below are rooted at `DocDamage/mazat`. The branch contains the complete implementation.

| Exact path | Responsibility |
|---|---|
| `src/kinds/structure/production/architecture/building-identity.js` | Build the 18 structural designs, gable closures, roof details, material continuity and support links. |
| `src/kinds/structure/production/architecture/catalog.js` | Select clear-window spans without moving door and lift portals. |
| `src/kinds/structure/production/architecture/building.js` | Apply type-specific openings to the short shell. |
| `src/kinds/structure/production/architecture/tall-building.js` | Size upper and east glazing by type. |
| `src/kinds/structure/production/architecture/regions.js` | Integrate stock and composed buildings after utility placement. |
| `src/kinds/structure/production/architecture/outline-building.js` | Dispatch the three parcels and generate use-specific mapped forms. |
| `src/kinds/structure/production/architecture/parcel-shell.js` | Clip the exact polygon into load-bearing prisms, hinge, loft, ramp and roof. |
| `src/kinds/structure/production/architecture/town-repairs.js` | Identify the six cases and generate the new cross sections and graded path. |
| `src/kinds/structure/production/architecture/roads.js` | Reuse existing road layers and slab validation for the junction and loop. |
| `src/kinds/structure/production/architecture/town.js` | Classify lots, record diagnostics and reject loss of a repaired feature in packing. |
| `src/kinds/structure/production/architecture/town-export.js` | Trace walk lines on fitted surfaces while retaining intersection crosswalks. |
| `src/kinds/structure/production/architecture/skin/finish/district.js` | Keep structural entrance canopies out of the foliage material rule. |
| `tools/kinds/audit-visuals.mjs` | Count uses, repairs, remaining failures and capacity exclusions. Fail an incomplete normal run. |
| `tools/kinds/verify-identity.mjs` | Export real kits, validate eleven map GLBs and rasterize silhouettes. |
| `tools/kinds/stage-repaired-tiles.mjs` | Bring the five full map tiles from the checked strips into the native test project. |
| `tools/kinds/verify-identity.gd` | Mount each regional assembly and compare every region and piece count in Godot. |
| `tools/kinds/verify-walks.gd` | Drive the shipped town walker through ten physical checks in the six isolated repair kits. |
| `tools/test-kinds/building-identity.test.js` | Test comparable shells, the five mapped uses, roofless buildings and all 17 single-lot 20-storey plans. |
| `tools/test-kinds/district.test.js` | Reproduce the ten original exclusions. Assert four bend changes, three route changes and three parcels, with original endpoints, areas and doors. |
| `tools/test-kinds/v58-tall.test.js` | Check explicit overflow counts, support references, rotation and lift alignment. |
| `tools/test-kinds/v59-fixtures.test.js` | Keep utility collision checks active and require service-free exterior spill regions. |

**Limits and next review.** These are structural assemblies. The building-specific features do not add an accessible room behind every bay, movable clocks, drivable vehicle logic or automated loading doors. Before signing off the block, repeat the isolated movement checks with full avatars among neighbouring lots, inspect the narrowed road for vehicle clearance, and break representative supports in both runtimes. Check for overlap, floating detail, stuck characters, profile-specific gaps and seams at distance. The 37 style profiles still require visual review. No new commercial library, asset download or existing-save migration is required.

### Use the right export

1. **Playable house details**. In Structures, load the reviewed GLB, select the profile, then choose **Toggle painted finish and reset approval**. Inspect the revised openings, set the rights fields and enable both `approved` and `replaceOpenings`. The direct JSON setting is `"artPass": "painted-v1"` inside the review. Remove the property to return to the baseline. Preview, then export the reviewed building ZIP. Open both `preview.glb` and `finish.glb` at the same origin for an art review.
2. **Regional surface patterns**. In Architectural construction library, choose **World surface finish → Regional surface patterns**. This option is independent of the reviewed house control. The regular architecture and assembled previews use it. GLB export bakes a static world-space material review. ZIP export retains the simulator, `district.json` and PNGs. Select **Original** to compare. For one object that needs the native regional loader, add the object as a placement and export the assembled kit with `regions.json`. The separate town export opts in with `--district`.

### Production work for the six references

The four exterior concepts appear in [the review](render-review/README.md). The last two targets describe the interior and damage studies from the separate visual kit. Keep source art out of runtime textures. Check materials and detail while moving the camera.

| Reference | Implemented starting point | Remaining work and acceptance |
|---|---|---|
| `01_New_England_Colonial.png` | Ivory courses, individual blue roof faces, chimney pots, red door, pale casings, shutters, divided windows and lantern. 79 structural pieces, 68 detail meshes. 7,388 + 6,804 = **14,192** near triangles. | Use fine shadow seams along actual board edges. Finish the paneled right-hand door with a moulded entablature and paired pilasters, recessed 6-over-6 glass, shutter hinges, louver depth, corner boards, a continuous stone plinth and a properly seated granite stoop. Add white fencing, maple and hydrangeas. Inspect from the street and inside the open door. |
| `02_Pacific_Northwest_Craftsman.png` | Cedar tint, green roof, deeper wood trim, enlarged openings, grouped lights, paired porch posts, braces, exposed rafter rhythm and a teal door. 96 pieces, 59 details. 6,760 + 6,544 = **13,304**. | Build the projecting cross gable, thick tapered posts on uneven river-stone bases, layered verge boards, exposed beam ends, stained upper lights and porch furniture. Keep the central walk clear. The fixture already consumes the complete 96-piece section. Move structural additions into a supported second section before adding a single extra structural piece. |
| `03_Medieval_European.png` | Orange courses, cream plaster, dark timber braces, leaded panes, oak boards, studs and ring. 85 pieces, 50 details. 1,964 + 9,090 = **11,054**. | Give the upper floor its own projecting sill and visible joist ends. Rebuild the actual opening and the leaf together for the arched stone surround. Vary the rolled tile edge and plaster relief. Add iron scrollwork, planters, climbing flowers, barrels and a cobbled approach. Keep the doorway navigable. |
| `04_Lakeside_Street.png` | `main_street` supplies the red walk, raised curb, edge paint and yellow centerlines. The kit supplies a lamp, tree and walkable road fixture. | Compose an ivory Colonial at left followed by individually spaced blue, yellow and red buildings. Build curb returns, ramps and drains. Add white pickets, hanging baskets, bicycle, benches and NPC paths. Frame the water between the houses and canopy. Build a pier, boats, treed hills and layered clouds. Match the vanishing point and dappled shade. Inspect from an eye-level walking camera. |
| `05_Craftsman_Interior.png` | Traversable stairs and visual treads, floor strips, working door, existing furnished-room modules. | Compose the camera facing the entry. Put a newel, handrail and balusters on the left, a stone fireplace and glazed built-ins on the right. Build hearth, flue, amber glass, sofa, rug, table, pottery, books, lamps and painted textile patterns. Window light must correspond to exterior glazing. Walk around furniture and inspect the ceiling from both floors. |
| `06_Medieval_Damage.png` | Owner-linked details hide when the piece changes state, deforms, dies or goes out of range. The town regression exercises real structural damage. | Reuse the exact building, lens and lighting from 03. Hit a lower-right exterior bay, keep the entry intact, expose timber fracture, laths and the furnished room. Propagate support loss to a bounded roof patch. Generate matching tile rubble, wall cores, dust and ember-free debris. Save after settlement, unload, restore and compare the silhouette. A disappearing detail alone does not recreate this image. |

Use a fixed artist camera for every before-and-after, plus opposite three-quarter, side, rear, top, night and eye-height shots. The supplied neutral studio renders are diagnostic. For a proposed initial art capture use a 36 mm sensor, 42 mm exterior lens at 1.65 m eye height, 30 mm for the street and 25 mm for the room. Move the camera to register the roof corners, horizon and threshold before tuning the lens. Save the resulting transform. Render 01–03 and 06 at 1254 × 1254, 04–05 at 1672 × 941. These starting lenses are estimates. The concepts contain no camera calibration.

### Visual development after the structural pass

Compare the [catalog and entrances](render-review/README.md) with the three separate painted studies. Several structures still have similar windows, proportions and materials even when their silhouette tests pass.

A detailed next pass should cut real openings before introducing operable loading doors, balconies, occupied turrets and watch rooms. Check clearance for a moving capsule and utility fixtures in both intact and damaged states. Verify every new attachment releases with its support. Keep the 18 designs recognizable in silhouette with pigments turned off. Reject a change that replaces a permanent shape with a color, a decal or a detached Blender prop.

### Streets and environmental production

| Layer | Existing code under `src/kinds/structure/production/architecture/` | Implementation and test |
|---|---|---|
| Drawn street and Main Street | `road-catalog.js`, `roads.js`, `studio.js` | Keep mitred, graded slabs, explicit curbs, walk sides and paint. A standard street has 3.2 m half-width. Main Street has 5.8 m half-width, 0.15 m curbs and 3.2 m walks where present. At the repaired Queen Street tee the transition narrows between two full-width ends. Use granite seams and herringbone at consistent metre scale. Add drain grates, gutter shadow, patched aggregate, joints and restrained edge wear. Walk the transition between road and sidewalk and compare adjacent tiles. |
| Country road, gravel, footpath and boardwalk | `roads.js`, `landscape.js` | Distinguish gravel shoulders, stone scatter, grass encroachment and wood plank ends with wet pilings. Keep boardwalks level. Verify slopes, friction, rail collision and placement over water. |
| Crossroads and T junctions | `roads.js`, `town.js` | Test three approach classes, both junction types and marked/unmarked variants. Narrow roads use zebra bars. Main Street currently uses a pair of transverse stripes. Keep the closed arm clear on T junctions. Cut ramps into corner curbs before adding tactile paving and drainage. Match actual walk planes and signal paths. |
| All 21 street components | `extra-infra-streets.js`, `extra-infra.js`, `mechanisms.js` | Sidewalks, corners, curbs, cuts and crossings need matching seams. Single and double lamps, hydrant, traffic and pedestrian signals need shaped shades, collars, caps, lenses and service logic. Give barriers, barricades and bollards distinct reflective paint and valid moving bounds. Complete bench, shelter, bin, mailbox, rack, meter, newsstand and tree guard at human scale. Keep trees and signs outside the clear path. |
| Planting and terrain | `plant-catalog.js`, `plants.js`, `landscape-catalog.js`, `landscape.js` | All 13 plant types were exercised in spring, summer and autumn. Build branch tiers, species-specific leaf clusters, trunk flare, flower groupings and seasonal masks. Ground the roots on the carved surface. Use low-frequency soil variation, path-edge blending and contact shadows. Preserve the heightfield. Check all seven terrain types at 16, 32, 48 and 64 m and all seven surface choices. |
| Shoreline and water | `landscape.js`, `town-export.js` | Lake has four shore options. River, canal and beach have separate edge rules. Add a depth ramp, moving normal layers, a grazing reflection, wet edge and sparse foam. Keep swimming height, carved banks, boat clearance and tile borders stable. The delivered ripples are a static texture. |
| Interiors, services and motion | `extra-living.js`, `extra-living-furniture.js`, `extra-living-appliances.js`, `extra-living-services.js`, `extra-motion.js`, `utility-layout.js`, `passenger-transport.js` | Finish upholstery seams, glass reflections, ceramics, cabinet recesses, warm emissive shades, switches, pipe collars, working service indicators and unbroken hinge clearance. Keep physical service connectivity separate from emissive colors. Test electricity loss, leaks, fire, moving doors, shutters, elevators and return after unload. |
| Shell, industrial, infrastructure and underground | `extra-shell.js`, `extra-infra-industrial.js`, `extra-infra-underground.js`, `plan.js`, `mesh.js` | Match sill and trim dimensions at corners. Build concrete seams, oxidized fasteners, exposed aggregate, conduit hangers, truss members, tunnel drainage, emergency lighting and directional signage. Give wreckage the correct exposed interior material. Validate roof, junction, reinforcement, bridge, tunnel and service collision before adding clutter. |
| Dedicated wall catalog | `src/kinds/structure/production/wall-catalog.js` and `src/kinds/structure/production/wall-kit.js` | 216 variants were built and assigned recipes in the audit using `wallPlan`. The separate wall editor still needs its own opt-in control and export hook. Its door and window holes must stay open. Preserve material identity across fracture surfaces. |

### Art and engine implementation rules

**Owner mapping.** The reviewed compiler takes a static GLB through footprint and rights review, then constructs new structural geometry. Imported UVs, internal walls, precise openings and arbitrary sculpted shapes do not transfer automatically. Keep original artist meshes separately. The detailed pass currently accepts two-floor rectangular gables for `colonial`, `craftsman` and `medieval_european` only. The allowed front faces positive local V, width is 7–9 m and depth is 6.5 m through the width. Place each detailed house in a region that keeps the hinge and the whole approved structure together. Invalid shapes and oversize sections fail explicitly. All 37 baseline profiles remain available.

**Construction order.** Wire the playable shell first. Put structural forms in `building.js`, `tall-building.js` or `outline-building.js`. Map leaf trim to the leaf, fixed pediment to the lintel, glass to its own frame, tiles to each roof plane and wall art to one wall segment. Each render-only detail is stored in the owner's rest space. Preserve `current.glb`, the support profile and all state files. Never parent a structural replacement to scene root merely to make a silhouette match. Predetermine how the surface looks on both sides before fracture.

**Materials.** The included 512² neutral brush atlas has four padded regions for wood, roofing, masonry and plaster. The district uses thirteen deterministic 256² patterns with a 2 m world-space repeat. Both are inexpensive base color passes. For hero production, unwrap UV0 along grain and courses. Use a separate non-overlapping UV1 where light baking requires it. Target 512 px/m at entry surfaces, 256 px/m on near buildings and 128 px/m on background forms. Keep at least 16 px dilation at 2048 and check two lower mips. Build continuous corners and avoid mirrored signs. Store base color and emissive in sRGB, tangent-space normals and ORM in linear data with occlusion R, roughness G and metalness B. Author edge wear from exposure, waterline, contact and construction joints. Do not bake sunlight or cast shadows into the albedo. Check normal handedness per engine.

**Proposed production files.** Use `art/architecture/colonial/entry.blend`, `art/architecture/craftsman/porch.blend`, `art/architecture/medieval_european/entry.blend` and `art/architecture/district/lakeside.blend` for authored scenes. Assign material exports to `art/architecture/materials/cedar/basecolor.png`, `art/architecture/materials/cedar/normal.png` and `art/architecture/materials/cedar/orm.png` first. Add reviewed sets in sibling directories named `clapboard`, `slate`, `terracotta`, `lime_plaster`, `river_stone`, `oak`, `iron`, `pavers` and `granite`. Use identical filenames. These are future production destinations. Keep source art outside the public build until reviewed. Preserve creator, source URL or internal provenance, license, allowed use, modifications, scale, units and file digest with each set. No external texture pack is assumed.

**Lighting.** Start with a warm oblique sun, a broad cool sky fill and one stable shadow direction. The supplied Blender review uses a sun energy of 3.7, angular size 0.065 radians and sky color (0.55, 0.68, 0.95). Match exposure on a neutral gray and an ivory wall before grading. Use contact shading under sills, capstones and planters. Keep glass readable from inside. Place practical lights at the actual lamps and hearth. Separate baked indirect lighting from moving doors and destructible walls. Recalculate affected probes or use dynamic local lighting when the wall opens. Limit foliage wind by vertex weights so roots and heavy branches stay attached.

**Runtime and cost.** The browser hook keeps the canonical hit-test mesh. Godot reads the generated GLB and validates the revision, digest, owners and size. Decorative detail uses a distance switch with 1 m hysteresis around 18, 15, 12 and 9 m by quality tier. The current switch is discrete. Smooth it with a dithered transition only after measuring ghosting and fill cost. The combined near budget is 20,000 triangles per section. The finish file limit is 4 MiB per section. Structural modules retain their separate 1,200 triangle limit. The compiler does not count a decorative child as a new physical module. The original town planner estimates the structural load first. Recheck the final total with details before accepting a lot. The stock districts use per-mesh projection at near distance. Add matching baked proxies at the next two LODs to prevent changes in pattern scale. Use rest-space projection or explicit UVs on every moving part to avoid swimming wood grain. Test after fresh restore and material replacement.

**Acceptance.** At 1920 × 1080 on the RTX 3060 measure 60 seconds each of a street walk, interior route, high-rise lobby, rapid crossing of tile boundaries and wall collapse. Record warmup, p50/p95/p99 frame time, draw calls, GPU time, worker queues, RAM, VRAM and stalls. Use 16.67 ms as the 60 fps target. Repeat on Iris Xe at 1920 × 1200 and 1280 × 800. Report actual quality settings and numbers. The initial Chromium near shots submitted 267, 257 and 160 draw calls for the house controls. Reduce submissions with compatible shared materials and culling. A single merged mesh must never survive removal of a structural owner. No hardware frame-rate claim follows from a headless test.

**Visual release review.** Compare locked shots at fit width and 100%. Check black silhouette, opening layout, roof and trim depth, grounded contact, material scale, warm/cool balance, interior readability, character clearance, distant transition and the same camera after damage. Fail any floating surface, blocked entrance, missing texture, unsupported overhang, sealed window, orphaned rubble or unreviewed lot substitution. A person familiar with the six targets must sign off the images. Do not use a universal pixel-similarity threshold to approve a concept interpretation.

### Surface, street and audit files

All paths are relative to the repository root. The following operations describe the original visual upgrade. Retain the newer regional features in the current files.

| Exact file path | Change |
|---|---|
| `site/prepare.mjs` | Include the new Godot runtime scripts and shaders in the packaged editor. |
| `src/integration/godot-structures/district.gd` | Check known pattern names, owner IDs and kit revision. Load shared PNGs for this assembly. |
| `src/integration/godot-structures/district.gdshader` | Project the 2 m surface patterns across the dominant plane. |
| `src/integration/godot-structures/painted_finish.gd` | Read the detail layer, validate ownership and switch visibility on damage and LOD. |
| `src/integration/godot-structures/painted_finish.gdshader` | Apply the padded texture and vertex color in three diffuse bands. |
| `src/integration/godot-structures/regional_building.gd` | Mount optional layers at the correct regional folder. |
| `src/kinds/structure/production/architecture/outline-building.js` | Enforce the detailed footprint and keep the Craftsman entrance clear between posts. |
| `src/kinds/structure/production/architecture/region-runtime.js` | Bind optional Three.js layers during the regional preview. |
| `src/kinds/structure/production/architecture/regions.js` | Generate house detail files before packaging each region. |
| `src/kinds/structure/production/architecture/skin/finish/atlas.js` | Make the deterministic 512² brush atlas and padded UV rectangles. |
| `src/kinds/structure/production/architecture/skin/finish/build.js` | Enforce owner, byte and combined triangle budgets and write the detail manifest. |
| `src/kinds/structure/production/architecture/skin/finish/details.js` | Generate profile-specific roof courses, frames, doors, treads, porch and trim. |
| `src/kinds/structure/production/architecture/skin/finish/district-preview.js` | Project tiled district pigments in Three.js without mutating the canonical mesh. |
| `src/kinds/structure/production/architecture/skin/finish/district.js` | Classify rows, generate 13 pigments and package section maps and shared textures. |
| `src/kinds/structure/production/architecture/skin/finish/preview.js` | Attach detail meshes, disable their hit tests, handle visibility and dispose resources. |
| `src/kinds/structure/production/architecture/skin/finish/review.js` | Bake measured mesh positions, vertex colors and planar UVs into static reviews. |
| `src/kinds/structure/production/architecture/skin/finish/surface.js` | Build indexed owner-local surfaces and textured glTF buffers. |
| `src/kinds/structure/production/architecture/skin/generator.js` | Carry the selected art pass from review through compilation and report near cost. |
| `src/kinds/structure/production/architecture/skin/lots.js` | Take an explicitly requested finish on an approved lot. |
| `src/kinds/structure/production/architecture/skin/panel.js` | Toggle the detailed finish and clear stale approval. |
| `src/kinds/structure/production/architecture/studio.js` | Offer the world material selector in the architecture editor. |
| `src/kinds/structure/production/architecture/town-export.js` | Package optional per-tile district textures with live regions. |
| `src/kinds/structure/production/architecture/town.js` | Record earlier path exclusions, recover qualifying bends and preserve parcel limits. |
| `src/kinds/structure/studio.js` | Keep the playable ZIP intact and export district reviews through a separate GLB path. |
| `tools/kinds/audit-visuals.mjs` | Build the catalog and town matrix, recording errors and per-piece maps. |
| `tools/kinds/blender/build_facades.py` | Author the 22 separate, owner-tagged facade studies from gallery inputs. |
| `tools/kinds/blender/render_finish.py` | Render neutral Blender comparisons from original meshes and detail layers. |
| `tools/kinds/check-district.mjs` | Export four nonoverlapping town areas and verify every state and surface assignment. |
| `tools/kinds/check-town.mjs` | Forward the district switch to the existing native town regression. |
| `tools/kinds/district-gallery.mjs` | Build, validate and save 310 static review GLBs and an assembled live street fixture. |
| `tools/kinds/export-town.mjs` | Add the opt-in district export flag. |
| `tools/kinds/skin-fixture.mjs` | Generate the painted three-profile Godot test project on request. |
| `tools/kinds/verify-district.gd` | Verify that named asphalt, paver, granite and leaf materials load in Godot. |
| `tools/kinds/verify-finish.gd` | Test the real entrance path, door parenting, range and health visibility. |
| `tools/test-kinds/district.test.js` | Check unchanged state bytes, material ownership and the four bounded route repairs. |
| `tools/test-kinds/finish.test.js` | Check deterministic output, post clearance, unsupported reviews and appearance switching. |

## 2. Findings that change the original design

| Observed behavior | Implemented correction | Remaining decision |
|---|---|---|
| The standalone loader treats a 279,352-byte, 4,916-triangle house as one `custom_solid` and rejects it at 1,200 triangles. The paired manifest path loads the original 93 pieces. | Use the new static scene reader first. Reconstruct a reviewed outline, then validate every live section with `loadAuthoredRoom`. Retain standalone import for simple closed solids. | Represent arbitrary retained artwork in a separate visual layer before supporting preservation mode. |
| The house’s foundation and stoop both contact ground. A single-loop assumption failed on this sample. | Prefer a single base ring. A dominant primitive covering at least 90% of base triangle area can suggest a ring with a review warning. The excluded surface supplies a possible front edge. | Do not treat the inferred front, floors or gaps as authoritative. Trace ambiguous outlines. |
| Reversing two placement rows moves `p0_slab` to the other physical slab. | Canonical traversal of explicit UIDs and parent UIDs before compilation. Each output includes logical to region and runtime mappings. Existing v1 index addressing remains valid inside the compiled revision. | Structural edits can change piece semantics and section boundaries. Require authored remapping for transfers. |
| A newly created Modern test save restored to the same kit. Colonial rejected it despite all 93 direct-kit IDs matching. | Keep visual-only toon presentation outside structural hashes. Validate save topology before dropping loaded tiles. Retain rejected snapshots and refuse incompatible revisions. | There is no lossless general cross-topology damage migration. See section 5. |
| Merged GLB export ignored per-slot overrides. | Apply `row.colors` after tint in `regions.js`. Compare preview and direct-kit material factors. | Inspect the actual viewport, LOD transitions and shadows for final art signoff. |
| A complete unmodified export wrote 858 tiles, 108,602 files and about 1,805 MB, then failed native startup. | Correct NPC type inference, export intact/damaged/fractured records, use nearest segment distance and test walk candidates against actual ground and collisions. | Measure the extra cost of full fallback states before shipping a whole city. |
| On the previous patch, one of five runs failed NPC displacement. Two starting positions reproduced low movement under multiple seeds. | Place walkers farther inside suitable segments, raycast the floor, test the walker's body from ground height, retain a deterministic regression seed and print failure diagnostics. | Local placement is distinct from long-distance routing and crowd avoidance. |
| Opening a rejected tile could erase its damage. A door-only change could be overlooked at unload. | Fail closed on a refused snapshot and include active mechanism and service state when deciding to persist tiles. | Reopening other towns requires explicit save ownership. Preserve an external copy of any imported snapshot. |
| The revised audit omitted a dedicated recoverable batch stage. | Hash inputs, corrections, dependencies and compiler source. Build into unique staging folders, verify GLBs, publish by rename, check file hashes on replay, and log per-job outcomes. | Validate interrupted runs on a representative art library. Use one writer per output root. |
| Checked-in catalog and package claims diverged. | The actual starter index lists `starter_kit`. README and advanced documentation now distinguish generated inventory. Desktop packaging includes the five town scripts and checks them. | The source CLI still requires a checkout with development dependencies. |

### Historical baseline for Patch A only

The following tests and triangle counts belong to the original unpainted controls. For the combined implementation use the new measurements in section 1. The painted Craftsman has a different structure.

Measurements below come from a separate working copy of the pinned commit. No changes were published or pushed. The native tests used Linux, Node 24.24.0, Godot 4.8 stable and Blender 4.3.2. PowerShell instructions target Windows and were reviewed statically. Repeat release checks on the repository's pinned Node version and target Windows installation.

| Test | Evidence | Boundary |
|---|---|---|
| Patch integrity | 39 paths, 1,739 insertions and 38 deletions. Git checked application, a separate application reproduced every changed file byte for byte, and the reverse check passed. | Applies once to the pinned base without the prior town patch. |
| Repository tests | Original baseline 504. Patched `npm test` passed **515** tests across the four groups 136, 123, 246 and 10. Eleven focused tests are included in that total. | The standalone engine and recovery commands are separate from the Node suite. |
| Production build | `npm run build` verified 13,057 site files, desktop ZIP, 95 Godot scripts and 163 dependencies. | A concurrent build stopped under resource pressure. The isolated rerun passed. Vite warned about chunks larger than 500 kB. Native offline installation on a clean Windows machine remains untested. |
| Browser | Headless Chromium loaded the house through Structures, exercised the reconstruction controls and downloaded a 92-file Colonial ZIP with the expected LOD counts. | No visual reference-image comparison, responsiveness benchmark or artist signoff. |
| Regional presets | 37 distinct current GLB hashes on the one procedural house. The test compared merged and direct material colors for each, verified a door, flight and ramp, and checked section limits. | Different hashes establish different bytes. They cannot establish historical accuracy or handcrafted quality. |
| Three generated kits | All three prefabs reproduced their bindings and merged GLB bytes on recompilation. The Khronos validator checked **273 GLB files** across the three control kits without reported errors or warnings. Native Godot opened each door, the walker reached the next floor, and same-kit state survived a toon override. Different structural revisions were refused. | A walkable inclined flight is a simplified stair proxy. No claim of accessibility compliance or preservation of arbitrary authored rooms. |
| Blender | It created and rendered the three-view comparison, exported the selected Colonial collection as a GLB, extracted a mapped door repeatedly, rejected copied IDs, and passed a one-record draft through the Node publisher. | The comparison is a geometry study with low-poly assets. It does not represent final anime production art. |
| Lot binding | CLI export of tile 16,13 with a reviewed override produced **81** mapped rows for the selected lot. The suite now checks `--lots` through the real process. | This route must retain the selected lot’s outline. The three control houses were checked in their own assemblies. |
| 25-tile town | Niagara-on-the-Lake, area 16,1 through 16,25. The final headless scenario passed **31 checks per run** with seeds 1, 12, 19, 26 and 57. All 86 regions, 19,185 state references and 172 LOD references passed the static file check. | A fixed delay in an earlier door test failed under load. The corrected test waits for the actual hinge state with a bounded timeout and checks the transform. The five seeds exercise NPC placement, while the exported town seed remains 1. |
| Whole town | All **858 tiles**, **2,479 regions** and **182,408 modules** exported. The verifier checked region metadata, **547,224 state references** and **4,958 LOD references** against actual data. Godot streamed nine tiles around spawn and passed **31 checks** with seed 19, including a 4 m walk, 6 m NPC motion, door-only persistence, 151 to 0 wall health, swimming, return and explicit restore. | The asset verifier checked every tile. Gameplay traversal sampled loaded locations. Final Godot script revisions were copied into the full export before native verification. The other four seeds were run on the smaller area. |
| Output cost | Whole-town export rose from 108,602 files and 1,805 MB to **294,968 files and 3,105 MB**, measured by the exporter before editor import. The latter took 1,010 seconds with other work running. | About 72% more file bytes. Repeated state references may share the same physical file. Reserve extra disk space for allocation overhead, editor imports, logs and retained older versions. |
| Batch integrity | Two finished jobs were reused, 198 more were built, then 200 of 200 were reused. Peak sampled process RSS was about 314 MiB. A separate forced process stop after one published job recovered all 12 jobs and matched all 12 independent clean rebuilds. The three-profile control also passed the forced interruption check. | These jobs used translated versions of the same house or its three presets. There was no real 200-building art collection. A process-stop test does not model a power failure in the middle of a disk write. |

| Original control and rebuilt variants | Modules | Near triangles | Mid triangles | Far triangles | Validated GLBs |
|---|---:|---:|---:|---:|---:|
| Input house GLB from the Modern kit | 93 | 4,916 | Input supplied as one GLB | Input supplied as one GLB | Source for reconstruction |
| New England Colonial | 79 | 7,388 | 3,932 | 940 | 85 |
| Pacific Northwest Craftsman | 91 | 6,296 | 3,720 | 1,120 | 100 |
| Medieval European | 85 | 1,964 | 1,668 | 1,012 | 88 |

The strongest evidence is that a single 8 × 7 m footprint becomes three different live assemblies with working doors and access to the upper level. These are replacements on a reviewed footprint. A project requiring exact preservation of source windows, wall outlines, textures and every interior must keep those assets outside bulk reconstruction until the preservation checks below pass.

## 3. Baseline and interaction verification

If section 1 already installed dependencies and ran the full suite on the same checkout, resume the PowerShell block at `$Lab` with `Invoke-MazatCheck` still defined.

Use the Node version pinned in `.node-version`, currently 24.11.1. The patch adds no npm dependency. Three.js and Zod are present in the lockfile. `gltf-validator` is a development dependency, so install with `npm ci`. Git, Git worktree support and a writable private output directory are required. Blender and Godot are optional for pure Node work and required for their respective native gates. The commands below assume `godot` and `blender` on PATH. Preserve the existing engine if its version differs and record the result before changing it. The automated tests here used Godot 4.8 stable and Blender 4.3.2.

```powershell
function Invoke-MazatCheck {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Failed $Program $Arguments" }
}
Invoke-MazatCheck 'node' @('--version')
Invoke-MazatCheck 'npm.cmd' @('ci')
Invoke-MazatCheck 'node' @('--test','tools/test-kinds/skin.test.js','tools/test-kinds/skin-actions.test.js')
Invoke-MazatCheck 'npm.cmd' @('test')
Invoke-MazatCheck 'npm.cmd' @('run','build')
$Lab = Join-Path $Run 'prototype'
Invoke-MazatCheck 'node' @('tools/kinds/skin-fixture.mjs',$Lab)
Invoke-MazatCheck 'node' @('tools/kinds/check-skin-roundtrip.mjs',"$Lab/models/colonial")
Invoke-MazatCheck 'godot' @('--version')
Invoke-MazatCheck 'godot' @('--headless','--path',$Lab,'--import')
Invoke-MazatCheck 'godot' @('--headless','--path',$Lab,'--script','verify-skin.gd')
$Review = Join-Path $Run 'MAZAT_Three_Profiles.blend'
$Models = Join-Path $Lab 'models'
Invoke-MazatCheck 'blender' @('--background','--factory-startup','--python-exit-code','1','--python','tools/kinds/blender/skin_bridge.py','--','compare',$Review,"$Models/colonial","$Models/craftsman","$Models/medieval_european")
Invoke-MazatCheck 'blender' @('--background',$Review,'--python-exit-code','1','--python','tools/kinds/blender/check_actions.py','--',$Lab)
Invoke-MazatCheck 'node' @('tools/kinds/skin-interactions.mjs',"$Models/colonial","$Lab/draft.json","$Lab/actions.json")
Invoke-MazatCheck 'node' @('tools/kinds/check-town.mjs',"$Run/town-25")
Invoke-MazatCheck 'node' @('tools/kinds/skin-stress.mjs',"$Run/stress",'200')
```

Verify `MAZAT TOWN ASSETS VERIFIED`, `MAZAT SKINS VERIFIED`, `MAZAT BLENDER ACTIONS VERIFIED` and `MAZAT TOWN VERIFIED 31 checks`. Fail on any script error even when the process exits successfully. Godot needs the import step for the included WAV files. The town verifier expects populated streets and a separate water tile. A one-tile run is suitable for manifest checks and cannot exercise the whole scenario. For the complete export run `node tools/kinds/check-town.mjs ../mazat-whole-town --full`. The harness includes `node tools/kinds/check-town-assets.mjs` on the exported project before starting Godot. The five-seed full run can be expensive. Use a new directory on a drive with ample space and allowance for hundreds of thousands of files. Keep the generated `town/.gdignore` so Godot does not import raw per-tile models individually.

For visual review open the generated Blender file, switch to scene **MAZAT Review**, select the camera, and step frames 1, 2 and 3. Each frame uses the same lens and lighting. Preview renders use Cycles for geometry comparison. Compare the Three.js and Godot cel shading separately. The fixture uses a deterministic choice to approve a known procedural house. Never copy its blanket approval to an artist collection.

## 4. How to convert a building

### Choose the correct path

| Asset | First operation | Deliverable |
|---|---|---|
| Existing MAZAT structure with manifest, profile and current GLB | Reopen it using `src/kinds/structure/production/authored-room.js`. Keep the existing piece graph. | The existing kit plus a visual override if that is all the change needs. |
| Simple closed object within the existing single-solid budget | Keep the original custom-solid path. | Single physical component. |
| Static house or artist-authored building | Follow the review flow below. | New structural reconstruction and its audit file. |
| Multiple buildings in one mesh, courtyard with holes, overhanging base, curved tower or retained ornament | Isolate one building per source on a copy. Record unresolved detail. Reject a lossy fit unless specifically authorized. | Retained source and review record until its new geometry is approved. |
| Existing town lot | Export lot keys from the matching dataset and seed. | Explicit lot overrides on top of the existing world generator. |

### Browser

Open the built editor, choose **Structures**, select a GLB in **Building GLB** and choose **Reconstruction profile**. Inspect the notes, facade planes, fit and editable JSON. Keep the assigned UID across edits. The region selector clears approval. Correct the review, choose **Preview reconstructed building**, then **Export reviewed building kit**. Use **Add reviewed building at cursor** only if the generated building belongs in the active project. Save the separate kit first if the source evidence is needed. A placement in the ordinary editor still uses its original project format. The reviewed ZIP carries the conversion evidence. A file selection does not authorize an edit to the project.

For an offline build, serve via localhost or another secure context for the browser's UUID API. Large scans run on the UI thread in this version. Use the sequential Node pipeline for a library. The browser accepts embedded GLB. The CLI also handles static glTF with local sidecars.

### Node and Blender

Continue in the PowerShell session from sections 1 and 3. The sample below reads the exported 93-piece house and creates an **unapproved** review containing three proposals. No model is downloaded. The existing approved control file is `$Models/plan.json`. The first two commands also exercise the Blender-to-GLB route. Running the two inspection commands on fresh names avoids overwriting evidence.

```powershell
Invoke-MazatCheck 'blender' @('--background',$Review,'-S','MAZAT Review','--python-exit-code','1','--python','tools/kinds/blender/skin_bridge.py','--','export','MAZAT_house_93_colonial',"$Run/reconverted.glb")
Invoke-MazatCheck 'node' @('tools/kinds/skin-buildings.mjs','inspect',"$Run/reconverted.glb","$Run/reconverted.json",'reconverted_house','colonial')
Invoke-MazatCheck 'node' @('tools/kinds/skin-buildings.mjs','inspect',"$Models/house.glb","$Models/review.json",'house_93','colonial','craftsman','medieval_european')
Invoke-MazatCheck 'node' @('tools/kinds/skin-buildings.mjs','build',"$Models/plan.json","$Models/result")
```

The last command reuses the approved control jobs. To convert the edited review, save the corrections in `review.json`, keep every source in the same relative location and run the following.

```powershell
Invoke-MazatCheck 'node' @('tools/kinds/skin-buildings.mjs','build',"$Models/review.json","$Run/reviewed-kits")
```

For folder intake the following command scans the top level in sorted order. The file `house.glb` at the top of the fixture models folder is sufficient to exercise this command. With an art library, place original GLBs or glTF files below the plan's directory. Keep reports and outputs out of the source folder. Name-based UIDs in a scan depend on the relative path. Persist the original UID intentionally if an asset is renamed.

```powershell
Invoke-MazatCheck 'node' @('tools/kinds/skin-buildings.mjs','scan',$Models,"$Run/intake.json",'colonial','craftsman','medieval_european')
```

Review both `jobs` and `failures` even on a nonzero exit. The build command processes only `jobs`. Save reviewed work separately and reconcile the failure list against the intake inventory. A successful subset never clears an intake failure. The following check reads the supplied control file, so it can run without artist input.

```powershell
$Control = Get-Content -Raw "$Models/plan.json" | ConvertFrom-Json
$Control.jobs | ForEach-Object { $_.review } | Format-Table uid,region,floors,front,approved,replaceOpenings
Get-ChildItem "$Models/result" -Directory | ForEach-Object {
    $Receipt = Get-Content -Raw (Join-Path $_.FullName 'receipt.json') | ConvertFrom-Json
    if ($Receipt.warnings -gt 0) { throw "Review validator warnings for $($_.Name)" }
    foreach ($File in $Receipt.files) {
        $Actual = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $_.FullName $File[0])).Hash.ToLowerInvariant()
        if ($Actual -ne $File[1]) { throw "Mismatched output $($File[0])" }
    }
}
```

### What the reviewer must decide

| Field in `jobs[].review` | Rule |
|---|---|
| `version`, `sourceHash` and job `dependencies` | Retain the generated values. Reinspect any changed bytes. Keep original GLB, glTF, textures, buffers and Blender project separate from conversion output. |
| `uid` | A permanent ID beginning with a lowercase ASCII letter, followed by at most 39 lowercase letters, digits or underscores. Keep it constant across regions. Each UID and region pair is unique per run. |
| `region` | Use an exact ID from section 7. The legacy broad style selector is a separate API. |
| `outline` | Ordered local XZ coordinates in metres. Supply one simple exterior of 3–32 vertices, no repeated closing vertex or self-intersection, minimum 16 m². Keep the outline within the 24 m limit. Correct a missing trace manually. |
| `origin`, `front` and `floors` | Origin is XYZ with Y up. Front is the zero-based edge from vertex i to the next vertex, wrapping at the end. Floors are 1–4. The control house uses origin [0,0,0], outline [[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]], front 2 and two floors. Check actual floor heights separately. |
| `owner` and `license` | Enter real attribution and applicable permission for the individual asset, including texture provenance where relevant. Each field is 1–256 characters. The example's rights metadata only describes its procedural fixture. No program can certify ownership from free text. |
| `approved` and `replaceOpenings` | Set both true only after inspecting the footprint and approving newly placed doors and windows. If retaining their original geometry or position is required, leave the job unapproved. |
| `acceptGridChange` | Keep false unless a measured difference has been reviewed. A relative area discrepancy above 0.01 or a sampled vertex distance above 0.05 m requires explicit permission. These two tests cannot prove agreement along whole edges or within concavities. |

**Geometry rules.** Use static glTF 2.0 triangles with float positions. Bake instancing, rigs, animations, compression, shape keys and unsupported accessor formats on a duplicate. The reader limits input to 64 MiB, 200,000 triangles, 10,000 visited nodes and depth below 96. It checks indices and finite transforms, transforms vertices to scene space and accounts for mirrored winding. A GLB must be self-contained. glTF sidecars must resolve inside their source folder. Imported material references are evidence for review. The generated material palette replaces them. The analyzer reports likely planes, gaps and problems in base connectivity. A high-confidence outline still provides no guarantee about internal rooms, storeys, structural loads or opening semantics.

**Reconstruction rules.** Reuse `outline-building.js`, which aligns to an outline edge, uses a 0.5 m grid and fits up to four rectangular wings. The multi-storey skin route requires a single rectangle at least 6 × 6.5 m with the front along local U. Check for a real through-route and overhead clearance. The new interior uses inclined walkable flights and simple furnishings where space permits. It does not infer the original stairs or furnish a whole house. Optional detail can disappear at the section budget. A missing specified porch, chimney or widow's walk makes the reviewed build fail. Measure the generated footprint with `skin.json.grid` and apply `sceneTranslation` exactly once when aligning it back to the source. The Blender comparison scene offsets each presentation by 18 m. Never bake that staging offset into a town lot.

### Output and recovery

| Location within a successful job | Use |
|---|---|
| `skin.json` | Approved inputs, source evidence, translated placement, fit, counts and revision. Retain with the original. |
| `skin-prefab.json` | Canonically ordered placement records. This is the compiler output. Reconstruct author input using UID parents before recompiling. |
| `skin-binding.json` | Logical piece names, runtime rows, sections, flattened export names and hinges. |
| `preview.glb` | Merged display geometry for DCC inspection. It cannot reproduce live destruction by itself. |
| `regions.json`, `manifest.json`, `support.json` and section assets | Live assembly, structural graph, collision, material and damage data. Keep the emitted folder structure intact. |
| `receipt.json` and `run-*.jsonl` | CLI-only output checksums and per-attempt job results. The JSONL file lives one level above each hash directory. Timing, byte totals and memory samples are operational metrics. |

The compiler key includes Node, source compiler files, lockfile, input dependency hashes and the complete review including region and UID. Run one writer per output root. The CLI writes a fresh staging directory, validates every generated GLB, records warnings and hashes, then renames that directory to the final key. Validator errors fail a build. Warnings require review before acceptance. Repeat the same command after interruption. A valid existing receipt is reused. If a receipt or output is damaged, move the whole affected directory to a separate quarantine location and rebuild from the reviewed source. Preserve failed staging directories until reviewed. The receipts detect accidental changes and are not an authentication mechanism.

### Apply a regional skin to one real town lot

The following fixture reproduces the tested assignment without modifying the baked town. It deliberately selects one known dataset record and refuses geometry drift. For a new dataset, export a new list and approve the intended records individually. Pass only those records to `--lots`. The verification command checks the actual emitted bindings.

```powershell
Invoke-MazatCheck 'node' @('tools/kinds/skin-lots.mjs','niagara_on_the_lake',"$Run/lots.json",'1')
$Inventory = Get-Content -Raw "$Run/lots.json" | ConvertFrom-Json
$Rows = @($Inventory | Where-Object { $_.key -eq '1058.050,839.250' })
if ($Rows.Count -ne 1 -or $Rows[0].uid -ne 'lot_1058_050_839_250' -or $Rows[0].seed -ne 668823) { throw 'Changed lot data' }
$Outline = ConvertTo-Json -InputObject $Rows[0].outline -Depth 8 -Compress
if ($Outline -ne '[[2.95,-20.35],[17.95,-10.15],[-2.75,20.35],[-17.95,10.05]]') { throw 'Footprint changed' }
$Rows[0].approved = $true
$Payload = ConvertTo-Json -InputObject $Rows -Depth 16
[IO.File]::WriteAllText("$Run/approved.json",$Payload,[Text.UTF8Encoding]::new($false))
Invoke-MazatCheck 'node' @('tools/kinds/export-town.mjs','niagara_on_the_lake',"$Run/town-one",'--area','16,13,16,13','--lots',"$Run/approved.json")
$Tile = Get-ChildItem "$Run/town-one/town/tiles" -Filter tile.json -Recurse | Select-Object -First 1
$Data = Get-Content -Raw $Tile.FullName | ConvertFrom-Json
if (@($Data.bindings).Count -ne 81) { throw 'Expected 81 mapped lot pieces' }
```

A lot profile override reconstructs from that lot's own outline. A reviewed imported entry may instead be attached under `entry` only if the UID agrees, rotation is zero, source provenance exists, its outline exactly matches the lot and its style and material agree with its profile. Reject moved lots, key collisions, unmatched entries or mismatched geometry. Never stretch arbitrary buildings over roads or water to force a match. Re-export existing towns after applying the patch because an older generated Godot project carries its own scripts and state files.

### Interrupt and verify a batch

The recovery harness starts its own child process, stops that child after the first published job, resumes the remaining jobs, replays the cache and performs an independent build. It checks input hashes before and after, compares complete receipts, counts unique published folders and records leftover staging folders for inspection. It requires a fresh output directory and at least two approved jobs. Use a scratch copy of the reviewed plan and budget space for two output trees. Run it with the fixture first.

```powershell
Invoke-MazatCheck 'node' @('tools/kinds/skin-recovery.mjs',"$Models/plan.json","$Run/interruption")
Get-Content -Raw "$Run/interruption/recovery.json"
```

Then test at least 12 genuinely different sources before approving 200 assets. Include a mirrored transform, open shell, separately modelled stoop, disconnected annex, a courtyard, rotated footprint, L-shaped base, mixed materials, repeated instanced detail, external buffers and images, off-origin floor and ambiguous door. For each source, keep an expected result of accept, correct or refuse with the reason. Include deliberate failures in intake testing. Use the approved subset in recovery tests. Confirm input bytes stay unchanged, bad jobs never replace good ones, cache replay gives identical results, interrupted outputs remain isolated, and the same stable IDs control each physical part. Record the actor's door and stair clearance, first-floor elevation, facade error and accepted exceptions. A different source hash alone does not establish a diverse test corpus.

## 5. Contracts that keep gameplay intact

### Persistent identity, support and damage

Use `src/kinds/structure/production/architecture/skin/generator.js` for both a reviewed building and a reviewed multi-placement composition. `generate(scan, review)` compiles one approved reconstruction. `compile(entries)` accepts structural placements with a UID per placement and a list of parent UIDs in `parents`. Preserve all original selection fields. The compiler calls `ordered`, converts parents to indexed supports, validates the plan and runs the current regional kit builder. Supply no precomputed `supports` in the authored input. Reject duplicate UIDs, duplicate parents, unknown parents and cycles. Sort a placement’s parent list consistently when authoring.

A logical key such as `house_93/base/fnd0` is bound to `main`, `p0_fnd0` and `main_p0_fnd0` for that generated revision. Look up the emitted binding every time. A reordering is stable in this compiler. An earlier-sorting neighbor may shift runtime indices. Moving an opening or splitting a wall can change the meaning of a local suffix even if that suffix is reused. Do not infer a transfer solely from matching strings. Ordinary v1 editor prefabs and hand-authored source scenes do not automatically inherit these guarantees.

`tools/kinds/check-skin-roundtrip.mjs` in Appendix A reloads a generated prefab, converts support slots back to permanent parent UIDs, reverses the placement order and rebuilds it. It checks both the full binding and the bytes of the merged preview. Run `node tools/kinds/check-skin-roundtrip.mjs "$Models/colonial"` to verify the 79-piece control. Use the same script with the other generated kit directories. The two-placement regression is in `tools/test-kinds/skin.test.js`.

| Contract | Limit or invariant |
|---|---|
| Structural v1 project | Keep existing project schema, kit revision and 2,000-placement project limit. A generated regional kit and a public catalog project have separate file formats. |
| One structural component | Keep the current 1,200-triangle standalone/custom-solid bound. Validate closed collision and fracture bodies. Never remove the limit to accept a facade. |
| Live section | At most 96 modules and 20,000 near triangles. The town packer aims for 19,000 per section. Split along reviewed boundaries with explicit support links if a building cannot fit. |
| Tile | 64 m, at most 120 placements, 24 sections and 2,304 live rows. Preserve terrain edges, clip walk lines to the tile and retain the source attribution. |
| Damage | Keep intact, damaged and fractured assets. Confirm every manifest record resolves. A coarse LOD remains a render proxy. Do not substitute it for authoritative collision, support, cut geometry or health. |
| Optional retained art | Until a visual binding and its break behavior are implemented, keep the art in its original file. For later overlays store source node and face ranges, material and UV hashes, local transform, parent logical piece, LOD, plus a hide, swap or detach rule. Verify each rule against the parent’s health, support removal, unload and restore. |

### Fresh-save contract

No existing user saves need conversion. Use an empty folder, a new world and the first supported schema. Preserve original source assets and reviewed state mappings.

1. Generate the initial building, lot, revision and stable piece identities before saving. The current structural snapshot and its support references must agree.
2. Exercise every state that must survive a fresh save. Open a door, change a service, hit a wall, let fragments settle and save. Keep busy assemblies alive until saving is safe.
3. Unload the tile and restore into a new instance. Compare door angle, health, destroyed pieces and utility state. Close the door and repeat so a stale open state cannot return.
4. Switching only the presentation must preserve the structural revision. A real topology change such as the Craftsman post layout creates a new baseline. Reject a deliberately mismatched test snapshot with no partial writes.
5. On a failed build, retain the previous known-good kit and the diagnostics. Use a clean output folder for structural experiments. Never bulk-delete a user's working folder or remove save/load tests.

### Author a door in Blender

The fixture command in section 3 performs this operation automatically on the generated Colonial collection. For manual work load `tools/kinds/blender/skin_actions.py` as a Blender add-on, open **MAZAT Review** and select the mapped door root with the imported `mazat.pieceId`. In Object Properties use **MAZAT structure actions**. Assign IDs to just the new root, enable the hinge, choose a trigger and set the reach and prompt. Keep existing IDs intact when editing. Copying an object duplicates those IDs, so assign new ones deliberately. Save the working file under a separate name. The ID operator supports undo. Extraction is read-only.

The following console block uses the review file generated in section 3, with `prototype` next to the review file. It discovers the registered module by its registered Python module name. The collection and the local kit must have the same revision. Run the Node publisher from the repository after the draft exists.

```python
import bpy, sys
from pathlib import Path
root = Path(bpy.data.filepath).parent
matches = [m for k,m in tuple(sys.modules.items()) if k.split(".")[-1] == "skin_actions" and hasattr(m, "write_draft")]
if len(matches) != 1:
    raise RuntimeError("Enable a single copy of the skin_actions.py add-on")
actions = matches[0]
actions.write_draft("MAZAT_house_93_colonial", root / "prototype/models/colonial", root / "artist-draft.json")
```

```powershell
Invoke-MazatCheck 'node' @('tools/kinds/skin-interactions.mjs',"$Models/colonial","$Run/artist-draft.json","$Run/artist-actions.json")
```

The publisher checks binding revision against the region index, rejects unknown references, duplicate object and record IDs, invalid dimensions, non-unit quaternions, nondeterministic transitions, unreachable states and unsupported actions. It uses a temporary file and a hard link to a fresh destination. Select a filesystem supporting hard links. The simple legacy `DOOR` adapter accepts empty custom lists only. Preserve custom legacy logic for explicit review.

### Interaction and engine boundaries

The version 2 schema uses `MANUAL`, `PROXIMITY`, `RAYCAST`, `BOX` and `ORIENTED_BOX`. The Blender panel supplies the first three. Exporting valid metadata does not install a collision detector or event listener in a host. `nextAction` selects a proposed transition. For a toggle, resolve its logical ID in the current revision and pass a section-to-world map to `dispatch` with a real clearance test. Reject stale, ambiguous, locked, moving, destroyed, emergency or obstructed targets. Only advance persistent interaction state once the authoritative mechanism reaches its target. The `event` kind is a symbolic host request. Use an allowlist in the receiving game and refuse unsupported events. Never evaluate text as executable code.

| Target | Real entry points | What remains to prove |
|---|---|---|
| Browser / Node | `src/kinds/structure/production/architecture/studio.js`, `skin/panel.js`, `skin/contract.js` and `tools/kinds/skin-interactions.mjs` | Direct review and kit export work. Wire portable trigger detection to the host, verify blocked use and saved state, then test repainting and reloading full projects. |
| Godot | `src/integration/godot-structures/regional_building.gd`, `structure_world.gd`, `architecture_mechanisms.gd`, `town_world.gd` and `apply_structure_toon.gd` | Use the existing mechanism and damage authority. The tests demonstrate native hinge, movement, restore and damage behavior. The external v2 manifest still needs a native consumer for general actions and trigger volumes. |
| Unity | `src/integration/unity-structures/MazatStructureBridge.cs` | Bind each flattened export name to its imported root and renderer. On the main thread, call `ApplyCommittedBatch` with `id` and `normalizedHealth`. Verify unwanted collisions disappear with a destroyed root. |
| Unreal | `src/integration/unreal-structures/MazatStructureBridge.h` and `src/integration/unreal-structures/MazatStructureBridge.cpp` | Map export names to piece components. Convert each row to `FMazatCommittedState` using `Id` and `NormalizedHealth`. Call `ApplyCommittedBatch` on the game thread. Verify collision and visibility through an actual host level. |

`committedBatch` accepts at most 256 unique changes, validates finite health and positive maxima, resolves the current binding and emits normalized health. Pass the authoritative revision separately. For both native bridges reject the whole invalid batch before state changes, then read back each bound component. Verify one damaged element, one zero-health element, restoration, duplicates, unknown IDs, nonfinite values, stale revisions and an oversized batch. Unity and Unreal still require host import, mechanism, interaction, navigation, utility, fracture and save integration for parity.

## 6. Corrected execution order for all 25 batches

Use the leftmost number to find the corresponding batch in the original plan. Read the rows from top to bottom for dependencies. Each row distinguishes the running code from the work required to close the original scope. A compiled preset, a validator and a host integration are separate accomplishments. Keep one branch of work per independently testable change.

The following path keys refer to real repository directories. Section 8 lists the original baseline. Section 1 covers the surface and geometry changes.

| Key | Repository path |
|---|---|
| `P/` | `src/kinds/structure/production/` |
| `A/` | `src/kinds/structure/production/architecture/` |
| `S/` | `src/kinds/structure/production/architecture/skin/` |
| `G/` | `src/integration/godot-structures/` |
| `T/` | `tools/kinds/` |
| `Q/` | `tools/test-kinds/` |

### Foundation and regression protection

| Batch | Working implementation | Required work and finish condition |
|---|---|---|
| 14. Shared API and config | `S/generator.js` exposes `proposal`, `placement`, `compile` and `generate`. `S/contract.js` orders placements and maps piece IDs. The proposal is version 1. | Preserve existing v1 structures and broad styles. Keep review, assembly, placement and interaction versions distinct. Port existing authored placements by assigning permanent UIDs and translating valid support indices to parents once. Reject dangling indices and test round trips with the same bytes. |
| 13. Production safeguards | `T/skin-input.mjs`, `T/skin-buildings.mjs` and `T/skin-recovery.mjs` enforce local paths, fresh outputs, review checks, recoverable staging and validation. | Reject source drift and quarantine damaged outputs. Run the mixed-corpus test, a genuine interruption, an unchanged replay and a clean reconstruction on the target Windows filesystem. Release only after related input rights are documented. |
| 15. Regression and DCC compatibility | `Q/skin.test.js`, `Q/skin-actions.test.js`, `T/check-skin-roundtrip.mjs`, `T/verify-skin.gd`, `T/blender/check_actions.py` and `T/check-town.mjs` add direct regression commands. | Extend `.github/workflows/mazat-kit.yml` with the separate engine and corpus checks on runners with matching tools. Capture failing seed, build version, scene, evidence and stderr. Check both Godot exit status and final markers. Exercise Blender 4.3.2 and the specific Blender version being distributed. |

### Imported meshes, reconstruction and placement

| Batch | Working implementation | Required work and finish condition |
|---|---|---|
| 1. Review the source | `S/scene.js` reads indexed and non-indexed triangles. `S/analyze.js` proposes an outline, height and front. `T/blender/skin_bridge.py` exports an isolated collection. | Compare the analysis against a human trace for one real building. Verify units, transformed bounds, source node identity, handedness and excluded steps. Refuse a missing exterior until traced. Keep a side-by-side reference of the untouched source. |
| 2. Reconstruct and export | `S/generator.js` feeds `A/outline-building.js` through `A/kit.js` and `A/regions.js`. `P/authored-room.js` reopens each section. | Validate the existing solid, material, support, collider, hinge and state contracts, plus every GLB. Require a non-empty entrance, a reachable floor and the agreed exterior fit. For accurately retained art implement and test the overlay contract in section 5 before release. |
| 3. Openings and placement | `S/analyze.js` samples vertical planes at three heights and suggests facade gaps. `S/panel.js` exposes the review. `A/floor-editing.js` checks the plan. | Turn confirmed gap intervals into preserved openings in `A/outline-building.js`. Use a local wall origin, along-wall extent, bottom, top and hinge side. Reject overlaps, negative piers, conflicting corners and blocked door sweeps. Require an overlay of inferred and approved positions before enabling exact preservation. |
| 6. Building intelligence | `A/outline-building.js` creates support-linked foundations, floors, exterior runs, door assemblies, flights and limited furnishings. | Use `P/interior-kit.js` and `P/navigation.js` to represent rooms and portals. Detect multi-building inputs and request explicit separation. Verify every occupied room connects to an exit, no furniture blocks a flight and a lost support removes dependent reachable paths. |
| 7. Fit to terrain and streets | `S/lots.js`, `A/town.js` and `A/town-export.js` bind approved outlines to stable town locations. Existing `A/roads.js` and `A/landscape.js` own the environment. | Sample ground at each corner, entrance and support. Reject unsupported overhangs or intersecting lots. Require flush approaches and walkable seams between neighboring tiles. Confirm that roads, beds, water surfaces and unselected lots remain unchanged. |

### Regional architecture and stylization

| Batch | Working implementation | Required work and finish condition |
|---|---|---|
| 4. Regional profiles | `S/profiles.js` contains the 36 requested regional presets plus the medieval control. The generator uses an enduring UID-based seed. | Sign off the first three under a common camera. Approve the other groups in section 7 only after comparing silhouettes and local detail on several footprints and dimensions. Keep legacy `A/catalog.js` IDs valid. A new region ID belongs in the reconstruction profile table. |
| 5. Anime rendering, materials and LOD | `S/toon.js` applies reversible toon materials to eligible structure surfaces. `A/regions.js` preserves slot colors in the merged GLB. `G/apply_structure_toon.gd` uses the existing `G/mazat_toon.gdshader`. | Specify wall, roof, wood, metal, glass and trim roles, shade boundaries, rim and outline widths. Compare the same camera in Three.js and Godot at each LOD. Preserve alpha, imported textures and avatar materials. Measure outline stability during motion. |
| 8. Architectural detail | `A/outline-building.js` consumes roof, bay, eave, siding, porch, post, chimney, shutter and roof-walk rules. `A/extra-shell.js` remains the reusable part library. | Add missing details by region and facade type. Store explicit per-piece edits separately from generated defaults. Budget structural parts before embellishments. Emit a list of every suppressed feature and reject loss of a defining feature. Verify roof edges, openings and ornament while intact and after damage. |
| 16. Production geometric quality | `A/mesh.js` still emits supported solid types. `S/analyze.js` flags suspect topology. `S/generator.js` checks required parts and state paths. | Add reviewed retained surfaces only with source hashes, UV-preserving materials, per-LOD mesh data and state bindings. Evaluate full edge distances, union area, floor elevations, nonmanifold geometry and visual intersections. Reject unbounded physics proxies. A successful bounding-box match alone cannot pass this batch. |

### Usable buildings, content and tools

| Batch | Working implementation | Required work and finish condition |
|---|---|---|
| 9. Interiors and services | `A/outline-building.js`, `A/furnishings.js`, `A/extra-living.js`, `A/utility-layout.js` and `P/utility-network.js` provide the building and service primitives. | Author per-floor room assignments, reachable entrances, landings, service zones, fixtures and functional appliances. Route connections by stable IDs. Reject wall clipping, intersecting door arcs and inaccessible seats. Test blocked exits, power loss, damage, repair and restored service after a reload. |
| 10. Town assembly | `T/skin-lots.mjs` and `T/export-town.mjs` support a reviewed lot file. `G/town_world.gd` and `G/town_folk.gd` load the world and find safe walking candidates. | Exercise several adjacent assigned lots and an unchanged neighbor. Compare walk lines, front alignment, water, streaming, NPC movement, damage and persistence. Add other real datasets through `A/town-places.js` only after checking projection, seed stability, attribution and rights. |
| 11. Baking and optimization | `A/kit.js`, `A/regions.js`, `A/town-export.js` and `T/godot-runtime-files.mjs` preserve live state assets, section budgets and LODs. | Compare storage and time with the original baseline. Profile full fallback states before attempting deduplication. If adding lazy state generation, change both producer and `G/structure_world.gd` together and prove damaged, fractured and reset behavior. A missing state cannot silently substitute intact geometry. |
| 12. Blender workflow | `T/blender/skin_bridge.py` exports one collection or stages several kits in an isolated comparison scene. `T/blender/skin_actions.py` adds typed action editing. | Expose the same inspect, approve, build, compare and publish operations in a Blender panel using argument arrays and the existing Node CLI. For an edited scene, retain existing source collections, undo history and transforms. Check hidden, instanced, excluded, named duplicate and parented objects. Keep source art and generated collections separate. |
| 17. Interactive editor | `A/studio.js` and `S/panel.js` provide browser file intake, draft correction, preview, add and ZIP export. | Add a trace overlay with vertex edits, entrance selection and proposed opening labels. Put long scans in a worker, isolate cancellation by revision, and persist review evidence with undo/redo. Verify changing files or regions mid-build cannot commit a stale preview. |
| 19. Reusable content | `skin-prefab.json`, `skin-binding.json` and `T/check-skin-roundtrip.mjs` give generated assemblies a portable identity. The checked-in `public/library/structures/index.json` still contains only `starter_kit` with six types and 18 state GLBs. | Keep generated kits in private output. For approved distribution only, validate provenance, revision and assets against the real catalog schema, update the library inventory and hash lock as one reviewed change, then install it in a fresh project. Never copy an entire review directory into the public tree. |

### Presentation, gameplay and engine integration

| Batch | Working implementation | Required work and finish condition |
|---|---|---|
| 20. Lighting and showcase | `T/blender/skin_bridge.py` creates the **MAZAT Review** scene with fixed orthographic views, a key light and three aligned frames for the fixture. | Capture front, three-quarter, rear and entry details at constant scale, lighting and exposure. Add matched daylight, dusk and interior passes in the browser and target engine. Validate material readability, shadows, glass and temporal shimmer. Keep render-only lights out of the structural hash. |
| 21. Character-scale world | `G/town_walker.gd`, `G/town_folk.gd`, `G/town_demo.gd` and `T/verify-skin.gd` exercise human-scale motion. | Check the actual intended characters and collision dimensions through doors, stairs and water. Record obstruction normals and paths. Integrate schedules and authored behaviors through the existing navigation and character systems. A capsule test cannot certify rig clearance, mounted travel or story animation. |
| 22. Portable interactions | `S/contract.js` and `T/skin-interactions.mjs` validate logical bindings, select transitions and gate hinge use. | Resolve triggers against live colliders, bind a prompt to the closest eligible object, debounce input and commit only after a successful engine response. Test obstruction, occupied volumes, a destroyed target, a locked door and loss of power. Refuse any unsupported host action with no state change. |
| 23. Engine handoff | `G/regional_building.gd` and `G/structure_world.gd` own the Godot simulation. `committedBatch` prepares health changes for the exact native bridge files in section 5. | Create a host fixture for each engine and verify importer IDs, transforms, material slots, collisions, damage, visibility, save/load, mechanisms, triggers and utilities separately. Keep untested capabilities disabled. Do not equate committed health mirroring with live fracture. |
| 24. Blender extraction | `T/blender/skin_actions.py` authors typed IDs, prompts and triggers on mapped hinge roots. `T/blender/check_actions.py` verifies stable extraction and duplicate refusal. | Extend to oriented boxes and custom state machines with typed fields and unit conversion. Use author-defined axes and map Blender Z-up to Y-up once. Validate a rotated trigger after import in the host. Preserve unsupported legacy data without silent coercion. |
| 25. Runtime hardening | `T/skin-interactions.mjs` and `Q/skin-actions.test.js` validate bounded records, legal actions, transitions and reachability. `G/verify_town.gd` checks explicit restore and rejection. | Validate cross-file revision, unique objects, explicit input events and legal target state before any host mutation. Add adversarial fixtures for broken references and interrupted saves. Compare actor state, door state, support and service state after repeated export, import, unload and reload. |
| 18. Release last | `site/prepare.mjs` and `site/check.mjs` include and verify the five town scripts in desktop packaging. `README.md` and `docs/asset-kinds/ADVANCED_IMPLEMENTATION.md` distinguish shipped and generated assets. | Test the final ZIP on a clean offline machine. Verify the structure UI and required dependencies, no private work, no unapproved art and no broken avatar or creature exports. Keep the Node CLI and Blender tools as checkout tools until separately packaged and tested. |

### Performance and release evidence

Run a baseline and patched export using identical inputs and settings. For each, record total files, bytes, seconds, resident memory and load failures. In a rendered build capture 60 seconds of warm walking, 60 seconds crossing several tile boundaries and 60 seconds with repeated wall damage, visible debris and moving residents. Repeat each three times with identical camera and seed. Log hardware, resolution, quality, near sections, worker activity, GPU time, frame-time median, p95, p99, longest stall and peak memory. If targeting 60 FPS, budget about 16.67 ms per frame and flag p95 above that budget. This is a proposed acceptance target. Headless timing does not prove a frame rate.

For the first desktop run use the RTX 3060 machine at 1920 × 1080. Repeat on the Iris Xe laptop separately. Record settings at which each fails before adjusting LOD, decoration, shadow cost, worker count or physics distance. Keep essential collisions, supports, entrances, water and saves active. Compare a cold load to a warmed cache. Include full-town disk cost when deciding how to distribute generated assets.

**Stop conditions.** Do not mark the production milestone complete after a synthetic batch alone, a rejected restore, an unresolved validator message, an unapproved material replacement, an engine script error or a missing manifest dependency. Preserve generated evidence and roll back to the original package and save pair. Keep the review worktree local until the user chooses to publish.

## 7. Original art direction mapped to actual profile IDs

These are the 36 named regional targets from the original plan plus the separate Medieval European control from its first practical milestone. Preserve the targets in the last column for art review. They describe what must appear for final acceptance, including features that the current rules cannot generate. The implementation uses common MAZAT primitives. A base style controls compatibility with the existing planner. It is not a claim that two cultures share the same architecture.

The roof column gives the chosen family. The next column reports the stored pitch in degrees, eave in metres and target bay in metres. Only roof families that use a variable slope consume the pitch. Bay values can be adjusted by the compiler to fit the footprint and budget. The optional features are configured requests. The four palette roles and their exact colors are in `src/kinds/structure/production/architecture/skin/profiles.js`.

| Regional target | ID | Base style and wall | Roof | Pitch / eave / bay | Requested details | Art acceptance targets |
|---|---|---|---|---|---|---|
| New England Colonial | `colonial` | colonial, wood | gable | 36° / 0.29 / 2.4 | chimney, shutters | Painted clapboard siding, Cedar shingles, Brick chimneys, Colonial windows, Stone foundations, Painted wooden trim |
| Pacific Northwest Craftsman | `craftsman` | modern, wood | gable | 24° / 0.78 / 3.1 | porch, chimney, posts | Cedar siding, Exposed timber, Broad roof overhangs, Natural stone, Covered porches, Craftsman windows |
| American Victorian | `victorian` | gothic, wood | mansard | 45° / 0.32 / 2.2 | porch, shutters, widow’s walk | Decorative trim, Complex rooflines, Ornate porches, Towers and turrets, Decorative windows |
| American Farmhouse | `farmhouse` | colonial, wood | gable | 40° / 0.40 / 2.8 | porch, chimney | Painted siding, Gabled roofs, Covered porches, Barn-inspired detailing |
| Adirondack Rustic | `adirondack` | medieval, wood | gable | 43° / 0.65 / 3.2 | porch, chimney, posts | Heavy timber, Natural stone, Large chimneys, Rustic roof structures |
| Southwestern Adobe | `adobe` | classical, plaster | parapet | 0° / 0.22 / 3.5 | posts | Rounded plaster walls, Earthy colors, Wooden roof beams, Flat roofs, Simple openings |
| French Creole | `creole` | colonial, wood | hip | 28° / 0.50 / 2.2 | porch, shutters | Colorful facades, Wooden shutters, Wrought-iron balconies, Raised galleries |
| Canadian Mountain | `canadian_mountain` | medieval, wood | gable | 48° / 0.70 / 3 | porch, chimney, posts | Timber construction, Steep roofs, Stone foundations, Deep overhangs |
| German Fachwerk | `fachwerk` | medieval, plaster | gable | 48° / 0.35 / 2.3 | posts, chimney | Exposed timber framing, Plaster walls, Steep tiled roofs |
| French Normandy | `normandy` | medieval, stone | hip | 47° / 0.30 / 2.6 | chimney, posts | Timber framing, Stone foundations, Dormer windows, Slate roofs |
| English Tudor | `tudor` | medieval, plaster | gable | 50° / 0.40 / 2.4 | chimney, posts | Dark timber beams, Cream plaster, Decorative gables, Chimneys |
| English Cotswolds | `cotswolds` | medieval, stone | gable | 44° / 0.19 / 3.3 | chimney | Warm limestone, Small windows, Traditional chimneys |
| Italian Tuscan | `tuscan` | classical, stone | hip | 23° / 0.41 / 2.7 | chimney, shutters | Warm stone, Terracotta roofing, Wooden shutters, Arched openings |
| Greek Mediterranean | `greek_mediterranean` | classical, plaster | flat | 0° / 0.18 / 2.8 | shutters | White plaster, Blue accents, Rounded forms, Flat roofs |
| Spanish Andalusian | `andalusian` | classical, plaster | hip | 22° / 0.31 / 2.8 | porch | Stucco, Tiled roofs, Decorative arches, Courtyards |
| Dutch Traditional | `dutch` | classical, brick | gambrel | 50° / 0.19 / 2.1 | chimney | Narrow facades, Stepped gables, Brickwork, Tall windows |
| Scandinavian | `scandinavian` | modern, wood | gable | 42° / 0.36 / 2.7 | chimney | Painted timber, Simple forms, Steep roofs, Warm interiors |
| Alpine | `alpine` | medieval, wood | gable | 33° / 0.86 / 3 | porch, chimney, posts | Heavy timber, Decorative balconies, Steep roofs, Stone foundations |
| Swiss Village | `swiss` | medieval, wood | gable | 35° / 0.80 / 2.2 | porch, chimney, shutters | Timber and stone, Carved balconies, Traditional roof forms |
| Eastern European | `eastern_european` | medieval, wood | gable | 46° / 0.48 / 2.4 | shutters, chimney | Painted timber, Decorative gables, Carved trim, Colorful facades |
| Japanese Minka | `minka` | japanese, wood | hip | 44° / 0.72 / 3.3 | posts | Timber framing, Deep eaves, Tiled roofs, Sliding openings |
| Japanese Machiya | `machiya` | japanese, wood | gable | 25° / 0.66 / 1.9 | posts | Narrow facades, Wooden lattice windows, Tiled roofs, Traditional merchant-house detailing |
| Korean Hanok | `hanok` | japanese, plaster | hip | 28° / 0.83 / 2.6 | posts | Curved tiled roofs, Timber framing, Raised foundations, Decorative roof details |
| Chinese Courtyard | `chinese_courtyard` | japanese, brick | hip | 32° / 0.68 / 2.7 | porch, posts | Courtyard layouts, Decorative roof ridges, Timber details, Traditional openings |
| Balinese | `balinese` | japanese, stone | hip | 49° / 0.71 / 3.3 | porch, posts | Carved stone, Tropical timber, Layered roofs, Decorative structures |
| Himalayan | `himalayan` | medieval, stone | flat | 0° / 0.34 / 2.5 | posts | Thick masonry, Timber windows, Flat roofs, Compact building forms |
| Moroccan | `moroccan` | classical, plaster | parapet | 0° / 0.25 / 2.8 | shutters | Decorative arches, Patterned tilework, Courtyards, Plaster walls |
| North African Kasbah | `kasbah` | medieval, plaster | parapet | 0° / 0.15 / 3.6 | Plain facade | Earthen walls, Decorative towers, Geometric ornamentation, Compact roof forms |
| Mexican Colonial | `mexican_colonial` | colonial, plaster | hip | 27° / 0.37 / 2.7 | porch, shutters | Colorful plaster, Courtyards, Arches, Clay roof tiles |
| Caribbean Colonial | `caribbean_colonial` | colonial, wood | hip | 29° / 0.62 / 2.4 | porch, shutters | Raised timber structures, Wooden shutters, Bright colors, Verandas |
| New England Coastal | `new_england_coastal` | colonial, wood | gambrel | 37° / 0.31 / 2.5 | chimney, shutters, widow’s walk | Weathered-looking but stylized shingles, Painted timber, Nautical decorative details, Coastal color palette |
| Pacific Northwest Coastal | `pnw_coastal` | modern, wood | gable | 26° / 0.82 / 3.2 | porch, posts | Cedar construction, Covered entrances, Broad overhangs, Natural stone |
| English Cottage | `english_cottage` | medieval, stone | saltbox | 46° / 0.25 / 3.2 | chimney | Small-scale proportions, Irregular rooflines, Decorative chimneys, Stone or plaster walls |
| French Provincial | `french_provincial` | classical, stone | hip | 43° / 0.36 / 2.5 | chimney, shutters | Stone walls, Shutters, Dormers, Traditional roof tiles |
| Bavarian | `bavarian` | medieval, plaster | gable | 39° / 0.68 / 2.4 | porch, chimney, posts, shutters | Timber framing, Decorative painted facades, Steep roofs, Elaborate balconies |
| Rural Japanese Storehouse | `kura` | japanese, plaster | gable | 31° / 0.33 / 3.7 | posts | Thick timber, Plaster or earthen walls, Distinctive roof geometry, Large wooden doors |
| Medieval European | `medieval_european` | medieval, plaster | gable | 51° / 0.32 / 2.65 | posts, chimney | Exposed timber uprights, steep gable, plaster infill, chimney |

Start with `colonial`, `craftsman` and `medieval_european`. Compare them in the same scale and light on the same source and at multiple distances. Colonial should read as regularly spaced and restrained. Craftsman should visibly project its roof and porch with strong timber details. Medieval European should separate its steep gable, infill and exposed framing. Reject a variant that becomes indistinguishable when rendered without its palette. Add the rest in related groups with different site conditions and source geometry. An artist should approve the actual silhouettes and culturally specific details before attaching a production-ready label.

The optional companion `MAZAT_Three_Profiles.blend` is the staged control scene. Select **MAZAT Review** and use camera view on frames 1, 2 and 3. To edit and publish bindings, regenerate the matching local fixture and save the review file next to its `prototype` directory. Keep the original source elsewhere.

## 8. Patch A inventory

The following paths are relative to the root of DocDamage/mazat. New files are fully present in Appendix A. Edited files use context from the pinned base. The patch changes no public library data, avatar export code, package manifest, lockfile, legacy input plan, remote repository or prior personal project.

| File | Operation | Responsibility |
|---|---|---|
| `README.md` | Edit | Surface building conversion and distinguish generated output. |
| `docs/asset-kinds/ADVANCED_IMPLEMENTATION.md` | Edit | Correct shipped catalog counts and document the reconstruction entry points. |
| `site/prepare.mjs` | Edit | Add the five town scripts to the desktop distribution. |
| `site/check.mjs` | Edit | Verify the packaged town scripts and existing desktop dependencies. |
| `src/integration/godot-structures/town_folk.gd` | Edit | Fix NPC type inference, candidate selection, floor ray and collision sweep. |
| `src/integration/godot-structures/town_world.gd` | Edit | Correct walk-line proximity, readiness, persistence and save preflight. |
| `src/integration/godot-structures/verify_town.gd` | Edit | Exercise seeded walking, doors, persistence, damage, swimming and invalid restore. |
| `src/kinds/structure/production/architecture/kit.js` | Edit | Preserve reviewed provenance in the generated licensing record. |
| `src/kinds/structure/production/architecture/outline-building.js` | Edit | Generate profile geometry, openings, floors, flights, furnishings and ramps. |
| `src/kinds/structure/production/architecture/region-runtime.js` | Edit | Attach the reversible preview shader to reviewed assemblies. |
| `src/kinds/structure/production/architecture/regions.js` | Edit | Preserve per-slot colors when merging regional display meshes. |
| `src/kinds/structure/production/architecture/skin/analyze.js` | Add | Analyze base connectivity, normals, planes, opening candidates and grid fit. |
| `src/kinds/structure/production/architecture/skin/contract.js` | Add | Resolve UID ordering, revisions, piece mappings, hinge dispatch and health batches. |
| `src/kinds/structure/production/architecture/skin/generator.js` | Add | Validate review, generate placement, compile sections and write sidecars. |
| `src/kinds/structure/production/architecture/skin/lots.js` | Add | Apply reviewed lot keys or footprint-matched imported entries. |
| `src/kinds/structure/production/architecture/skin/panel.js` | Add | Connect review, preview, add and ZIP actions to the browser editor. |
| `src/kinds/structure/production/architecture/skin/profiles.js` | Add | Map 37 profile IDs to dimensions, palettes and feature settings. |
| `src/kinds/structure/production/architecture/skin/scene.js` | Add | Read bounded static GLB geometry, hierarchy, transforms and provenance. |
| `src/kinds/structure/production/architecture/skin/toon.js` | Add | Apply and dispose eligible preview materials. |
| `src/kinds/structure/production/architecture/studio.js` | Edit | Install review controls inside Structure Studio. |
| `src/kinds/structure/production/architecture/town-export.js` | Edit | Emit state fallbacks and reviewed lot bindings in Godot output. |
| `src/kinds/structure/production/architecture/town.js` | Edit | Pass approved lot settings through tile generation. |
| `tools/kinds/blender/check_actions.py` | Add | Test Blender ID assignment, deterministic extraction and duplicate handling. |
| `tools/kinds/blender/skin_actions.py` | Add | Expose typed authoring properties, undo-aware IDs and draft extraction. |
| `tools/kinds/blender/skin_bridge.py` | Add | Export an isolated collection or generate the fixed-camera comparison. |
| `tools/kinds/check-skin-roundtrip.mjs` | Add | Rebuild a reviewed prefab and verify binding and preview bytes. |
| `tools/kinds/check-town-assets.mjs` | Add | Verify every town region, state reference and far LOD by digest. |
| `tools/kinds/check-town.mjs` | Add | Export, check assets, import with Godot and run five seeded scenarios. |
| `tools/kinds/export-town.mjs` | Edit | Read the explicit --lots option and retain the existing CLI behavior. |
| `tools/kinds/skin-buildings.mjs` | Add | Inspect and scan sources, compile approved jobs and verify cached outputs. |
| `tools/kinds/skin-fixture.mjs` | Add | Generate the original house and the three control profiles as a native test project. |
| `tools/kinds/skin-input.mjs` | Add | Resolve and hash local source files and glTF sidecars. |
| `tools/kinds/skin-interactions.mjs` | Add | Validate portable triggers and transitions and publish to a fresh destination. |
| `tools/kinds/skin-lots.mjs` | Add | Extract reviewable lot keys, outlines, tiles and deterministic seeds. |
| `tools/kinds/skin-recovery.mjs` | Add | Terminate a dedicated child after publication and compare a clean rebuild. |
| `tools/kinds/skin-stress.mjs` | Add | Exercise 200 translated jobs with partial completion and replay. |
| `tools/kinds/verify-skin.gd` | Add | Check three native assemblies, door motion, upper floor reachability and restores. |
| `tools/test-kinds/skin-actions.test.js` | Add | Verify all five trigger forms, actions, references and invalid cases. |
| `tools/test-kinds/skin.test.js` | Add | Exercise the loader boundary, reconstruction, regional presets, UIDs, dispatch, lots, cache and actual CLI. |

## Appendix A. Historical prototype on `9cf2166`

The original text below remains available for reproduction against the audited commit only. The current branch already includes and extends this code.

```diff
diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -5,6 +5,16 @@
 **[Launch the editor](https://mazat.maravilla.fun/studio/)** · [Download for Windows and macOS](https://github.com/maravillalabs/mazat/releases/latest/download/Mazat.zip) · [Play the demo](https://mazat.maravilla.fun/#play) · [Read the guides](https://mazat.maravilla.fun/docs/intro/)
 
 [![Lumi in the Mazat editor with hairstyle previews and hair color swatches](docs/media/editor.jpg)](https://mazat.maravilla.fun/studio/)
+
+## Buildings, creatures and towns
+
+Structures opens Structure Studio. Its architectural construction tools include a reviewed GLB reconstruction workflow. The generated outline changes openings. Retain source assets and review the shape, rights, floor plan and entrance before approving. Source-only tools require a complete checkout and npm ci.
+
+- Run `node tools/kinds/skin-fixture.mjs ../mazat-skin-demo` to make three regional kits and a Godot test project.
+- Run `node tools/kinds/check-town.mjs ../mazat-town-demo` for the 25-tile Godot test with a local Godot executable on PATH.
+- Run `npm run test:creatures` for the creature regression suite.
+
+The desktop package carries runtime scripts. The bulk conversion CLI stays in the source checkout. Use private output folders outside the repository. Keep avatars and creature rigs out of building conversion.
 
 ## Launch trailer
 
diff --git a/docs/asset-kinds/ADVANCED_IMPLEMENTATION.md b/docs/asset-kinds/ADVANCED_IMPLEMENTATION.md
--- a/docs/asset-kinds/ADVANCED_IMPLEMENTATION.md
+++ b/docs/asset-kinds/ADVANCED_IMPLEMENTATION.md
@@ -159,7 +159,7 @@
 
 ## 9. Phase 3 — catalog and Blender pipeline
 
-The new architectural kit contains these authored variants (each intact/damaged/fractured):
+The reviewed public/library/structures/index.json lists starter_kit only at the baseline. The generated architecture catalog below is produced on demand by tools/kinds/advanced/generate-architecture.mjs. Each variant has intact, damaged and fractured states. Keep generated catalogs separate from the locked library.
 
 | Piece | Typical use | Critical collision feature |
 | --- | --- | --- |
diff --git a/site/prepare.mjs b/site/prepare.mjs
--- a/site/prepare.mjs
+++ b/site/prepare.mjs
@@ -198,6 +198,11 @@
   "tools/kinds/export-structure.mjs",
   "tools/kinds/import-piece.mjs",
   "tools/kinds/mcp-structures.mjs",
+  "src/integration/godot-structures/town_demo.gd",
+  "src/integration/godot-structures/town_folk.gd",
+  "src/integration/godot-structures/town_walker.gd",
+  "src/integration/godot-structures/town_world.gd",
+  "src/integration/godot-structures/verify_town.gd",
   "src/integration/godot-structures/structure_world.gd",
   "src/integration/godot-structures/destructible_piece.gd",
   "src/integration/godot-structures/verify_structures.gd",
diff --git a/site/check.mjs b/site/check.mjs
--- a/site/check.mjs
+++ b/site/check.mjs
@@ -13,6 +13,9 @@
 const pack = unzipSync(readFileSync("site/generated/studio-base.zip"));
 const { validateDesktopRuntime } = await import("../tools/kinds/production/desktop-runtime.mjs");
 console.log("Desktop Godot runtime verified", validateDesktopRuntime(pack));
+for(const name of ["town_demo","town_world","town_walker","town_folk","verify_town"]){
+  assert.ok(pack["src/integration/godot-structures/"+name+".gd"]?.length, "Missing town runtime "+name);
+}
 const library = "studio/library/";
 const stock = process.env.MAZAT_PAGES_SHA;
 const resources = files.filter(file => file.startsWith(library));
diff --git a/src/integration/godot-structures/town_folk.gd b/src/integration/godot-structures/town_folk.gd
--- a/src/integration/godot-structures/town_folk.gd
+++ b/src/integration/godot-structures/town_folk.gd
@@ -18,14 +18,39 @@
  var lines:Array=town.walk_lines(at,reach)
  lines.shuffle()
  var q:Vector3=town.to_local(at)
- for l in lines:
-  var k:=randi()%l.size()
-  if keep_away>0 and Vector2(l[k].x-q.x,l[k].z-q.z).length()<keep_away:continue
-  line=l;index=k;direction=1 if randf()<.5 else -1
-  global_position=town.global_transform*l[k]+Vector3.UP*.2
-  velocity=Vector3.ZERO
-  return true
- return false
+ # Prefer a clear first leg over spawning at the end of a clipped path.
+ var best:=0.0
+ var start:=Vector3.ZERO
+ for l:PackedVector3Array in lines:
+  var step:int=1 if randf()<.5 else -1
+  for d:int in [step,-step]:
+   for i in range(l.size()-1):
+    var k:int=i if d>0 else i+1
+    var target:=l[k+d]
+    var length:=l[k].distance_to(target)
+    if length<0.4:continue
+    var point:=l[k].move_toward(target,minf(3.5,length*0.28))
+    var distance:=Vector2(point.x-q.x,point.z-q.z).length()
+    if distance<keep_away or distance>reach:continue
+    var run:=point.distance_to(target)
+    if run<=best:continue
+    # Test the same body and collision mask used by the walker.
+    var pose:=global_transform
+    var world:Vector3=town.to_global(point)
+    var ray:=PhysicsRayQueryParameters3D.create(world+Vector3.UP,world-Vector3.UP*1.5,1)
+    var hit:=get_world_3d().direct_space_state.intersect_ray(ray)
+    if hit.is_empty() or hit.normal.y<0.75 or absf(hit.position.y-world.y)>0.65:continue
+    pose.origin=hit.position+Vector3.UP*0.045
+    var travel:Vector3=town.to_global(point.move_toward(target,7.0))-town.to_global(point)
+    if test_move(pose,travel):continue
+    best=run;start=pose.origin;line=l;index=k+d;direction=d
+    if best>=7.0:break
+   if best>=7.0:break
+  if best>=7.0:break
+ if best<=0.0:return false
+ global_position=start
+ velocity=Vector3.ZERO
+ return true
 
 func _physics_process(dt:float)->void:
  wish=Vector3.ZERO;wants_jump=false
diff --git a/src/integration/godot-structures/town_world.gd b/src/integration/godot-structures/town_world.gd
--- a/src/integration/godot-structures/town_world.gd
+++ b/src/integration/godot-structures/town_world.gd
@@ -51,6 +51,7 @@
   next_rows[row.id]=row;next_grid[cell]=row.id
  if vec(data.get("spawn"))==Vector3.INF:return ERR_INVALID_DATA
  clear()
+ saved.clear()
  town=data;size=float(t);rows=next_rows;grid=next_grid
  return OK
 
@@ -67,7 +68,7 @@
 # True once the ground under p exists (or p is outside the exported area).
 func ground_ready(p:Vector3)->bool:
  var id:=tile_at(p)
- return id=="" or (loaded.has(id) and (loaded[id].ready or loaded[id].failed))
+ return id=="" or (loaded.has(id) and loaded[id].ready and not loaded[id].failed)
 
 func clear()->void:
  for id in loaded.keys():drop(id)
@@ -128,9 +129,9 @@
  if saved.has(loading):
   var r:Error=a.restore_supported(saved[loading])
   if r!=OK:
-   # A refused snapshot leaves the tile empty: rebuild it undamaged.
+   # Keep the rejected snapshot available for recovery. Never resave over it.
    push_warning("MAZAT town tile "+loading+" damage was not restored: "+error_string(r))
-   saved.erase(loading);drop(loading);return
+   t.failed=true;loading="";return
  t.ready=true
  var id:=loading
  loading=""
@@ -138,12 +139,16 @@
 
 func damaged(a:Node3D)->bool:
  for w in a.worlds.values():
-  if w.sequence>0:return true
+  if w.sequence>0 or not w.services.save().is_empty():return true
+  for g in w.mechanisms.groups.values():
+   if g.value!=0 or g.target!=0 or g.locked or g.emergency or not g.queue.is_empty():return true
+ if a.network.serial>0:return true
  return false
 
 func unload(id:String)->void:
  var t:Dictionary=loaded[id]
- if t.ready and damaged(t.assembly):
+ # Refresh a previous snapshot even if a reloaded door returned to its initial pose.
+ if t.ready and (saved.has(id) or damaged(t.assembly)):
   var s:Dictionary=t.assembly.save_supported()
   # A tile in the middle of a collapse stays until its state can be kept.
   if not s.get("ok",false):return
@@ -198,7 +203,13 @@
  for t in loaded.values():
   if not t.ready:continue
   for line in t.walk:
-   if reach==INF or Vector2(line[0].x-q.x,line[0].z-q.z).length()<reach:out.append(line)
+   for i in range(1,line.size()):
+    var p:=Vector2(q.x,q.z)
+    var a:=Vector2(line[i-1].x,line[i-1].z)
+    var b:=Vector2(line[i].x,line[i].z)
+    if reach==INF or p.distance_to(Geometry2D.get_closest_point_to_segment(p,a,b))<reach:
+     out.append(line)
+     break
  return out
 
 ## The walk line continuing from an end point, as [line, start index, step].
@@ -232,10 +243,10 @@
 
 ## Damage of every tile, loaded or not, for a save game.
 func save_town()->Dictionary:
- var tiles:=saved.duplicate()
+ var tiles:=saved.duplicate(true)
  for id in loaded:
   var t:Dictionary=loaded[id]
-  if not t.ready or not damaged(t.assembly):continue
+  if not t.ready or (not saved.has(id) and not damaged(t.assembly)):continue
   var s:Dictionary=t.assembly.save_supported()
   if not s.get("ok",false):return {"ok":false,"reason":"wait for "+id}
   tiles[id]=s
@@ -246,6 +257,12 @@
  if data.get("kind")!="mazat-town-save" or data.get("version")!=1 or data.get("town")!=town.get("id") or data.get("seed")!=town.get("seed") or not data.get("tiles") is Dictionary:return ERR_INVALID_DATA
  for id in data.tiles:
   if not rows.has(id) or not data.tiles[id] is Dictionary:return ERR_INVALID_DATA
+  var snap:Dictionary=data.tiles[id]
+  var path:=folder.path_join(rows[id].path).path_join("regions.json")
+  if not FileAccess.file_exists(path):return ERR_FILE_NOT_FOUND
+  var spec:Variant=JSON.parse_string(FileAccess.get_file_as_string(path))
+  if not spec is Dictionary or snap.get("key")!="town_"+id:return ERR_INVALID_DATA
+  if snap.get("topology")!=JSON.stringify(spec).sha256_text():return ERR_INVALID_DATA
  clear()
- saved=data.tiles.duplicate()
+ saved=data.tiles.duplicate(true)
  return OK
diff --git a/src/integration/godot-structures/verify_town.gd b/src/integration/godot-structures/verify_town.gd
--- a/src/integration/godot-structures/verify_town.gd
+++ b/src/integration/godot-structures/verify_town.gd
@@ -48,7 +48,18 @@
 func seconds(s:float)->void:
  for i in int(s*60):await physics_frame
 
+# Mechanisms advance on render ticks. Physics frames can outpace them under load.
+func hinge_at(group:Dictionary,expected:int)->bool:
+ for frame in 1200:
+  await process_frame
+  if group.target==expected and is_equal_approx(group.value,float(expected)):return true
+ print("Hinge timeout: target ",group.target," value ",group.value," blocked ",group.blocked," broken ",group.broken)
+ return false
+
 func run()->void:
+ var test_seed:=int(OS.get_environment("MAZAT_TEST_SEED")) if OS.has_environment("MAZAT_TEST_SEED") else 1
+ seed(test_seed)
+ print("MAZAT_TEST_SEED ",test_seed)
  root.add_child(camera);camera.make_current();root.add_child(focus)
  town=Town.new();root.add_child(town)
  if not check(town.open("res://town")==OK,"Open town.json"):return
@@ -79,26 +90,52 @@
  var folk:=Folk.new();folk.town=town;root.add_child(folk)
  if not check(folk.place_near(spawn,60.0),"Place a townsperson"):return
  var from:=folk.global_position
+ var goal:Vector3=folk.line[folk.index]
  await seconds(4.0)
+ if folk.global_position.distance_to(from)<=2.0:
+  print("NPC seed ",test_seed," start ",from," target ",goal," end ",folk.global_position," pace ",folk.pace," contacts ",folk.get_slide_collision_count())
+  for j in folk.get_slide_collision_count():print(folk.get_slide_collision(j).get_normal())
  if not check(folk.global_position.distance_to(from)>2.0,"Townsperson walks"):return
  print("PASS townsperson walked %.1f m"%folk.global_position.distance_to(from))
 
  # Doors open through the same collider path the player uses.
  var door_ok:=false
+ var hinge:={}
  for t in town.loaded.values():
   for w in t.assembly.worlds.values():
    for id in w.mechanisms.by_piece:
+    if w.mechanisms.by_piece[id].kind!="hinge":continue
     var body:=body_of(w.pieces[id])
     if body==null:continue
     var before:Transform3D=w.pieces[id].transform
     if not town.toggle(body):continue
-    await seconds(2.0)
+    if not await hinge_at(w.mechanisms.by_piece[id],1):
+     check(false,"Door did not finish opening");return
     door_ok=not w.pieces[id].transform.is_equal_approx(before)
-    if door_ok:break
+    if door_ok:
+     hinge={"tile":town.grid[t.cell],"region":t.assembly.worlds.find_key(w),"piece":id,"rest":before}
+     break
    if door_ok:break
   if door_ok:break
  if not check(door_ok,"Open a door"):return
  print("PASS door opened")
+ var opened:Dictionary=town.save_town()
+ if not check(opened.ok and opened.tiles.has(hinge.tile),"Persist an open door without wall damage"):return
+ town.unload(hinge.tile)
+ if not check(not town.loaded.has(hinge.tile) and await settle(),"Stream the door back in"):return
+ var door_world:Node3D=town.loaded[hinge.tile].assembly.worlds[hinge.region]
+ var reopened:Node3D=door_world.pieces[hinge.piece]
+ if not check(not reopened.transform.is_equal_approx(hinge.rest) and town.toggle(body_of(reopened)),"Restored open door can close"):return
+ if not await hinge_at(door_world.mechanisms.by_piece[hinge.piece],0):
+  check(false,"Door did not finish closing");return
+ var closed:Dictionary=town.save_town()
+ if not closed.ok or not reopened.transform.is_equal_approx(hinge.rest):
+  print("Close result ",closed.get("reason","ok")," pose ",reopened.transform," initial ",hinge.rest)
+ if not check(closed.ok and reopened.transform.is_equal_approx(hinge.rest),"Save a door returned to rest"):return
+ if not check(town.restore_town(closed)==OK and await settle(),"Reopen a door-only save"):return
+ var door_after:Node3D=town.loaded[hinge.tile].assembly.worlds[hinge.region].pieces[hinge.piece]
+ if not check(door_after.transform.is_equal_approx(hinge.rest),"Do not replay the stale open pose"):return
+ print("PASS door-only save, return and close")
 
  # Destruction: hit a building wall, then leave and come back.
  var target:={}
@@ -157,6 +194,16 @@
   if w.health_map.has(target.id):restored=w.health_map[target.id]
  if not check(is_equal_approx(restored,health),"Damage kept after reloading, %.1f vs %.1f"%[restored,health]):return
  print("PASS damage kept after the tile unloaded and loaded again")
+ var bad:=save.duplicate(true)
+ bad.tiles[spawn_tile].topology="wrong_revision"
+ if not check(town.restore_town(bad)==ERR_INVALID_DATA and town.loaded.has(spawn_tile),"Refuse incompatible save before unloading"):return
+ if not check(town.restore_town(save)==OK,"Reload a compatible town save"):return
+ if not check(await settle(),"Settle after explicit restore"):return
+ var loaded_wall:Node3D=town.loaded[spawn_tile].assembly
+ var after_load:=-1.0
+ for w in loaded_wall.worlds.values():
+  if w.health_map.has(target.id):after_load=w.health_map[target.id]
+ if not check(is_equal_approx(after_load,health),"Explicit restore preserved damage"):return
  print("MAZAT TOWN VERIFIED ",checks," checks")
  town.clear()
  quit(0)
diff --git a/src/kinds/structure/production/architecture/kit.js b/src/kinds/structure/production/architecture/kit.js
--- a/src/kinds/structure/production/architecture/kit.js
+++ b/src/kinds/structure/production/architecture/kit.js
@@ -16,7 +16,7 @@
 import {mechanismRows,transformMotion} from './mechanisms.js';
 import {architectureMesh} from './mesh.js';
 const encode=x=>new TextEncoder().encode(JSON.stringify(x));
-const license={author:'Original MAZAT procedural architecture',license:'CC0-1.0',source:'architecture plan + mesh'};
+const generatedLicense={author:'Original MAZAT procedural architecture',license:'CC0-1.0',source:'architecture plan + mesh'};
 const getRows=(s,options)=>s.category==='custom'?customPlan(s,options):s.category==='plants'?plantPlan(s,options):s.category==='roads'?roadPlan(s,options):s.category==='terrain'||s.category==='water'?landscapePlan(s,options):s.category==='buildings'?buildingPlan(s,options):Object.hasOwn(EXTENDED,s.category)?extensionParts(s,planner):mechanismRows(s,componentPlan(s));
 export function compositionRows(entries,{regional=false,plans=null}={}){
  if(!Array.isArray(entries)||!entries.length||entries.length>(regional?120:24))throw Error(regional?'Use 1–120 placements per regional kit':'Use 1–24 placements per live section');
@@ -55,6 +55,8 @@
 export async function buildArchitectureKit(options,{legacy=true,lods=true,composition=null,sectionRows=null,utilityZones=null}={}){
  const s=selection(options.type,options.style,options.size,options.material),rows=sectionRows??(composition?compositionRows(composition):getRows(s,options.building??{}));
  if(!rows.length||rows.length>96)throw Error('Live kit limited to 96 modules');
+ const sources=composition?.filter(e=>e.provenance).map(e=>e.provenance)??[];
+ const license=sources.length?{author:'MAZAT + credited sources',source:'Reconstructed outline',license:'LicenseRef-ReviewInputs',sources}:generatedLicense;
  const files=new Map(),kitRevision=await sha256(encode({version:2,s,rows})),basePalette=palette(s.style,s.material),manifest={version:1,kind:'structure',name:composition?'Custom architecture':s.label,kit:'production_architecture',kitRevision,palette:basePalette,damagedAt:.5,pieces:[],assets:{},architecture:{...s,composition:!!composition}},builders=Array.from({length:lods?3:1},()=>new StaticBuilder(basePalette,{kind:'structure',schemaVersion:1,name:s.label})),nodes=[],moduleStats=[],triangles=[0,0,0],cache=new Map();
  async function store(bytes,colliders,chunks,solver,surfaceCollision=false){const digest=await sha256(bytes),path='states/'+digest+'.glb';files.set(path,bytes);return {path,sha256:digest,sourceSha256:digest,bytes:bytes.length,colliders,chunks,solverMaterial:solver,...(surfaceCollision?{surfaceCollision:true}:{})}}
  for(const row of rows){
diff --git a/src/kinds/structure/production/architecture/outline-building.js b/src/kinds/structure/production/architecture/outline-building.js
--- a/src/kinds/structure/production/architecture/outline-building.js
+++ b/src/kinds/structure/production/architecture/outline-building.js
@@ -1,3 +1,5 @@
+import {furnish} from './furnishings.js';
+import {profile} from './skin/profiles.js';
 import {Quaternion,Vector3} from 'three';
 import {planner} from './plan.js';
 // Buildings that fill a drawn or mapped outline. The outline is squared to its
@@ -126,6 +128,11 @@
  // The front run holds the door: the run closest to the requested outline edge.
  const front=runs[o.frontRun];
  const runFrame=run=>{const len=run.to-run.from,mid=(run.from+run.to)/2,inset=run.at-run.out*WALL/2;return {len,mid,pos:t=>run.axis==='u'?[t,inset]:[inset,t],yaw:run.axis==='u'?0:Math.PI/2}};
+ if(o.skin&&n>1){
+  const r=plan.rects[0];
+  if(plan.rects.length!==1||plan.local.length!==4||r.u[1]-r.u[0]<6||r.v[1]-r.v[0]<6.5||front.axis!=='u')
+   throw Error('Upper circulation requires a single rectangle at least 6 x 6.5 m with front along local U. Review floor plan.');
+ }
  const topSupports=new Map(plan.rects.map((_,i)=>[i,[]]));
  for(let level=0;level<n;level++){
   const y=FOUND+RISE*level,h=RISE-SLAB,levelSupports=new Map(plan.rects.map((_,i)=>[i,[]]));
@@ -166,9 +173,41 @@
      }
     }
    }
+   if(look?.posts&&opt.extras&&len>2.1){
+    const normal=run.axis==='u'?[0,run.out]:[run.out,0];
+    for(const k of [-1,1]){
+     const q=pos(mid+k*(len/2-.12));
+     add(tag+'beam'+(k+1),q[0]+normal[0]*.15,y+h/2,q[1]+normal[1]*.15,
+       [.16,h,.10],sup,'wood','plain',yaw,{colors:paint(look.trim)});
+    }
+    const q=pos(mid);
+    add(tag+'tie',q[0]+normal[0]*.15,y+h-.12,q[1]+normal[1]*.15,
+     [len-.4,.18,.10],parts.slice(-1),'wood','plain',yaw,{colors:paint(look.trim)});
+   }
    plan.rects.forEach((r,i)=>{if(overlaps(run,r))levelSupports.get(i).push(...parts)});
   }
-  if(level<n-1){
+  if(o.skin&&plan.rects.length===1&&plan.local.length===4&&front.axis==='u'){
+   const r=plan.rects[0],w=r.u[1]-r.u[0],d=r.v[1]-r.v[0];
+   if(w>=7&&d>=6.5){
+    const furniture=(id,pos,size,refs,mat,pattern,q,shape)=>{
+     if(!id.includes('_bay0_'))return id;
+     return add(id,pos[0],pos[1],pos[2],size,refs,mat,pattern,0,{shape});
+    };
+    furnish(furniture,{...s,type:'house'},level,w,d,y,[decks[0]],{floors:n,lot:true});
+   }
+  }
+  if(o.skin&&level<n-1){
+   // Keep a real opening at the west wall. Flat landings meet the inclined walking surface.
+   const r=plan.rects[0],w=r.u[1]-r.u[0],d=r.v[1]-r.v[0],strip=1.6;
+   const u=-w/2+strip/2,run=Math.min(4.2,d-2.6),a=Math.atan2(RISE,run);
+   const yDeck=y+RISE-SLAB/2,sup=levelSupports.get(0);
+   const deck=add('deck'+(level+1)+'_0',strip/2,yDeck,0,[w-strip,SLAB,d],sup,'wood');
+   const ends=[-1,1].map(sign=>add('landing'+level+'_'+(sign+1),u,yDeck,sign*(d+run)/4,
+    [strip,SLAB,(d-run)/2],sup,'wood'));
+   add('flight'+level,u+.1,y+RISE/2-.06/Math.cos(a),0,[strip-.2,.12,Math.hypot(run,RISE)],
+    [decks[1]??decks[0],ends[1]],'wood','plain',0,{pitch:-a});
+   decks=[deck,...ends];
+  }else if(level<n-1){
    decks=plan.rects.map((r,i)=>add('deck'+(level+1)+'_'+i,(r.u[0]+r.u[1])/2,y+RISE-SLAB/2,(r.v[0]+r.v[1])/2,[r.u[1]-r.u[0],SLAB,r.v[1]-r.v[0]],levelSupports.get(i).length?levelSupports.get(i):decks,'wood','plain'));
   }else for(const [i,list] of levelSupports)topSupports.set(i,list.length?list:[decks[i]]);
  }
@@ -176,7 +215,7 @@
  let ridgeTop=yTop,ridgeId=null;
  for(const [i,r] of plan.rects.entries()){
   const sup=topSupports.get(i),along=r.u[1]-r.u[0]>=r.v[1]-r.v[0];
-  const A=along?r.u[1]-r.u[0]:r.v[1]-r.v[0],Bw=along?r.v[1]-r.v[0]:r.u[1]-r.u[0],cu=(r.u[0]+r.u[1])/2,cv=(r.v[0]+r.v[1])/2,o=.3;
+  const A=along?r.u[1]-r.u[0]:r.v[1]-r.v[0],Bw=along?r.v[1]-r.v[0]:r.u[1]-r.u[0],cu=(r.u[0]+r.u[1])/2,cv=(r.v[0]+r.v[1])/2,o=look?.eave??.3;
   // Roof frame: a along the ridge, b across it, mapped back to (u,v).
   const at=(a,b)=>along?[cu+a,cv+b]:[cu+b,cv+a],yaw=along?0:Math.PI/2,tag='r'+i+'_';
   // Yaw that points a sloped face's local +z (its lean) along (da,db) in the roof frame.
@@ -208,7 +247,7 @@
    ridgeTop=Math.max(ridgeTop,yTop+hk+.16);if(!ridgeId)ridgeId=deck;
    continue;
   }
-  const slope=type==='hip'?30:type==='saltbox'?38:35,t=Math.tan(slope*Math.PI/180);
+  const slope=look?.pitch||(type==='hip'?30:type==='saltbox'?38:35),t=Math.tan(slope*Math.PI/180);
   if(type==='gambrel'){
    const tl=Math.tan(60*Math.PI/180),tu=Math.tan(25*Math.PI/180),knee=Bw*.2,hk=knee*tl,hr=(Bw/2-knee)*tu,ye=yTop-o*tl;
    const ridge=at(0,0),rid=add(tag+'ridge',ridge[0],yTop+hk+hr,ridge[1],[A+2*o,.18,.18],sup,'wood','plain',yaw,{colors:trimColours});
@@ -274,6 +313,19 @@
   add('porchroof',ru,(high+low)/2,rv,[plen+.3,.12,slant],[beam],'wood','horizontal',yawOut,{pitch:-Math.atan2(low-high,run),colors:roofColours});
   const [su,sv]=at(0,depth+.3),[tx,tz]=span(1.4,.5);
   add('porchstep',su,.08,sv,[tx,.16,tz],[],'stone','plain',0,{colors:look&&paint(look.foundation)});
+ }
+ if(o.skin&&front){
+  const leaf=rows.find(r=>r.motion?.kind==='hinge');
+  if(leaf){
+   const local=new Vector3(...leaf.center).applyQuaternion(rot.clone().invert());
+   const t=front.axis==='u'?local.x:local.z,porched=o.porch==='front'&&opt.extras;
+   const step=rows.findIndex(r=>r.id==='porchstep');
+   if(step>=0)rows.splice(step,1);
+   const d=1.2,h=FOUND,a=Math.atan2(h,d),out=front.out;
+   const v=front.at+out*((porched?2:0)+d/2),yaw=(front.axis==='u'?0:Math.PI/2)+(out===1?0:Math.PI);
+   add('entrance_ramp',front.axis==='u'?t:v,h/2-.04/Math.cos(a),front.axis==='u'?v:t,
+    [1.35,.08,Math.hypot(d,h)],[porched?'porch':'fnd0'],'stone','plain',yaw,{pitch:a});
+  }
  }
  return rows.length>BUDGET?null:rows;
 }
@@ -294,9 +346,9 @@
   const a=o.outline[o.front],b=o.outline[(o.front+1)%o.outline.length],m=toLocal([(a[0]+b[0])/2,(a[1]+b[1])/2]);
   frontRun=runs.reduce((best,r,i)=>{const d=x=>{const t=Math.max(x.from,Math.min(x.to,x.axis==='u'?m[0]:m[1])),p=x.axis==='u'?[t,x.at]:[x.at,t];return Math.hypot(p[0]-m[0],p[1]-m[1])};return d(r)<d(runs[best])?i:best},0);
  }
- const look=LOOKS[s.style]??null,base={roof:o.roof,shutters:!!look&&o.detail!=='low',extras:true,sideless:false,bay:look?.bay??3};
+ const look=o.skin===undefined?LOOKS[s.style]??null:profile(o.skin),base={roof:o.roof,shutters:!!look&&look.shuttersEnabled!==false&&o.detail!=='low',extras:true,sideless:false,bay:look?.bay??3};
  // Fewer windows, then no shutters, then no extras, until the house fits.
- const tries=[base,{...base,shutters:false},{...base,shutters:false,bay:3.4},{...base,shutters:false,bay:4.5},{...base,shutters:false,bay:6},{...base,shutters:false,bay:6,extras:false},{...base,shutters:false,bay:6,extras:false,sideless:true}];
+ const tries=[base,...(o.skin&&base.shutters?[{...base,bay:3.4}]:[]),{...base,shutters:false},{...base,shutters:false,bay:3.4},{...base,shutters:false,bay:4.5},{...base,shutters:false,bay:6},{...base,shutters:false,bay:6,extras:false},{...base,shutters:false,bay:6,extras:false,sideless:true}];
  for(const opt of tries){const rows=attempt(s,{...o,frontRun},plan,runs,look,opt);if(rows)return rows}
  throw Error('Outline building is too large for one live section. Use fewer storeys or a simpler outline.');
 }
diff --git a/src/kinds/structure/production/architecture/region-runtime.js b/src/kinds/structure/production/architecture/region-runtime.js
--- a/src/kinds/structure/production/architecture/region-runtime.js
+++ b/src/kinds/structure/production/architecture/region-runtime.js
@@ -1,3 +1,4 @@
+import {toon} from './skin/toon.js';
 // Ordered region graph. All coordinates are in the same world frame. A support
 // may have several alternative parents, which must all fail before it falls.
 import {loadWallPreview} from '../wall-preview.js';
@@ -9,7 +10,9 @@
  const loader=async(key='room_a')=>{
   const row=rooms.find(x=>x.key===key);
   if(!row)throw Error('Unknown building region');
-  return loadWallPreview(row.kit);
+  const result=await loadWallPreview(row.kit);
+  if(kit.skinPreview)toon(result.room);
+  return result;
  };
  loader.regions=rooms;
  return loader;
diff --git a/src/kinds/structure/production/architecture/regions.js b/src/kinds/structure/production/architecture/regions.js
--- a/src/kinds/structure/production/architecture/regions.js
+++ b/src/kinds/structure/production/architecture/regions.js
@@ -148,6 +148,7 @@
   const item=k.manifest.assets[row.id].states.intact;
   builder.palette=palette(row.style,row.material);
   if(row.tint)for(const key in builder.palette)builder.palette[key]=row.tint;
+  if(row.colors)Object.assign(builder.palette,row.colors);
   builder.add(item.sha256,k.files.get(item.path),{translation:row.center,rotation:row.rotation},
    {kind:'structure',pieceId:id+'_'+row.id,piece:row.id,state:'intact',region:id});
  }
diff --git a/src/kinds/structure/production/architecture/skin/analyze.js b/src/kinds/structure/production/architecture/skin/analyze.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/analyze.js
@@ -0,0 +1,126 @@
+import {Box3,Vector3,Triangle} from 'three';
+import {readScene} from './scene.js';
+import {footprint} from '../outline-building.js';
+
+const round=n=>Math.round(n*10000)/10000;
+const key=p=>p.toArray().map(round).join(',');
+const edge=(a,b)=>a<b?a+'|'+b:b+'|'+a;
+function outlineOf(base){
+ const edges=new Map(),verts=new Map();
+ for(const face of base)for(let i=0;i<3;i++){
+  const a=face[i],b=face[(i+1)%3],ka=key(a),kb=key(b),k=edge(ka,kb);
+  if(edges.has(k))edges.delete(k);else edges.set(k,[ka,kb]);
+  verts.set(ka,[round(a.x),round(a.z)]);
+ }
+ const next=new Map();
+ for(const [a,b] of edges.values())for(const [i,j] of [[a,b],[b,a]]){
+  if(!next.has(i))next.set(i,[]);
+  next.get(i).push(j);
+ }
+ if(!next.size||next.size>4096||[...next.values()].some(x=>x.length!==2))return null;
+ const start=next.keys().next().value,points=[];
+ let k=start,last=null;
+ do{
+  if(points.length>=next.size)return null;
+  points.push(verts.get(k));
+  [last,k]=[k,next.get(k).find(x=>x!==last)];
+ }while(k!==start);
+ if(points.length!==next.size)return null; // courtyard or multiple islands
+ const ring=points.filter(([x,z],i)=>{
+  const [a,b]=points[(i+points.length-1)%points.length],[c,d]=points[(i+1)%points.length];
+  return Math.abs((x-a)*(d-z)-(z-b)*(c-x))>1e-6;
+ });
+ if(ring.length<3||ring.length>32)return null;
+ const area=ring.reduce((v,[x,z],i)=>v+x*ring[(i+1)%ring.length][1]-z*ring[(i+1)%ring.length][0],0);
+ if(area<0)ring.reverse();
+ const first=ring.reduce((j,[x,z],i)=>x<ring[j][0]||x===ring[j][0]&&z<ring[j][1]?i:j,0);
+ return ring.slice(first).concat(ring.slice(0,first));
+}
+// Quantify the half-metre rasterizer's area loss and vertex offsets.
+export function fit(ring){
+ const f=footprint(ring),c=Math.cos(f.angle),s=Math.sin(f.angle);
+ const net=Math.abs(ring.reduce((sum,[x,z],i)=>sum+x*ring[(i+1)%ring.length][1]-z*ring[(i+1)%ring.length][0],0))/2;
+ const area=f.rects.reduce((sum,r)=>sum+(r.u[1]-r.u[0])*(r.v[1]-r.v[0]),0);
+ const dist=([x,z],r)=>Math.hypot(Math.max(r.u[0]-x,0,x-r.u[1]),Math.max(r.v[0]-z,0,z-r.v[1]));
+ return {areaError:round(Math.abs(net-area)/net),outside:round(Math.max(...f.local.map(p=>Math.min(...f.rects.map(r=>dist(p,r)))))),
+  shift:[round(f.shift[0]*c-f.shift[1]*s),round(f.shift[0]*s+f.shift[1]*c)],wings:f.rects.length};
+}
+export async function analyze(bytes){
+ const {triangles,source}=await readScene(bytes),bounds=new Box3();
+ for(const f of triangles)for(const p of f)bounds.expandByPoint(p);
+ const floor=bounds.min.y,h=bounds.max.y-floor,base=[],edges=new Map(),walls=new Map(),parts=[];
+ let degenerate=0,sloped=0,flat=0;
+ for(const p of source.primitives){
+  const counts={foundation:0,floor:0,wall:0,roof:0,other:0};
+  for(let i=p.start;i<p.start+p.count;i++){
+   const f=triangles[i],t=new Triangle(...f),n=t.getNormal(new Vector3()),y=t.getMidpoint(new Vector3()).y;
+   if(t.getArea()<1e-9){degenerate++;continue}
+   for(let j=0;j<3;j++){
+    const a=key(f[j]),b=key(f[(j+1)%3]),k=edge(a,b);
+    const r=edges.get(k)??[0,0];r[0]++;r[1]+=a<b?1:-1;edges.set(k,r);
+   }
+   if(f.every(v=>v.y<floor+.002)){base.push(f);counts.foundation++}
+   else if(Math.abs(n.y)<.04){
+    counts.wall++;
+    const group=[n.x,n.z,n.dot(f[0])].map(x=>Math.round(x*100)).join('/');
+    if(!walls.has(group))walls.set(group,{normal:[round(n.x),round(n.z)],area:0,runs:[]});
+    const w=walls.get(group);w.area+=t.getArea();
+    const u=f.map(v=>-n.z*v.x+n.x*v.z);
+    const ys=f.map(v=>v.y-floor);
+    w.runs.push([Math.min(...u),Math.max(...u),Math.min(...ys),Math.max(...ys)]);
+   }else if(y>floor+h*.62&&n.y>.15){counts.roof++;if(n.y<.985)sloped++;else flat++}
+   else if(Math.abs(n.y)>.99)counts.floor++;
+   else counts.other++;
+  }
+  parts.push(counts);
+ }
+ const planes=[...walls.values()].sort((a,b)=>b.area-a.area).slice(0,24).map(w=>{
+  const gaps=[];
+  for(const level of [.65,1.5,2.35]){
+   const lines=w.runs.filter(r=>r[2]<=level&&r[3]>=level).sort((a,b)=>a[0]-b[0]);
+   let end=-Infinity;
+   for(const [a,b] of lines){
+    if(Number.isFinite(end)&&a-end>.4&&a-end<4&&gaps.length<48)gaps.push({level,from:round(end),to:round(a)});
+    end=Math.max(end,b);
+   }
+  }
+  return {normal:w.normal,area:round(w.area),gaps};
+ });
+ const bad=[...edges.values()].filter(([a,b])=>a!==2||b!==0).length;
+ const notes=[];
+ let ring=outlineOf(base),landing=null;
+ if(!ring&&base.length){
+  const surfaces=new Set(base),groups=[];
+  for(const pr of source.primitives){
+   const faces=triangles.slice(pr.start,pr.start+pr.count).filter(f=>surfaces.has(f));
+   if(faces.length)groups.push({faces,area:faces.reduce((a,f)=>a+new Triangle(...f).getArea(),0)});
+  }
+  groups.sort((a,b)=>b.area-a.area);
+  if(groups.length>1&&groups[0].area>=.9*groups.reduce((a,g)=>a+g.area,0)){
+   ring=outlineOf(groups[0].faces);
+   if(ring){
+    notes.push('Dominant base only. Check excluded steps or outbuildings.');
+    landing=new Box3().setFromPoints(groups[1].faces.flat()).getCenter(new Vector3());
+   }
+  }
+ }
+ const offset=ring?[0,1].map(j=>round((Math.min(...ring.map(p=>p[j]))+Math.max(...ring.map(p=>p[j])))/2)):null;
+ const outline=ring?.map(p=>p.map((x,j)=>round(x-offset[j])))??null;
+ if(!ring)notes.push('Trace one exterior. Missing, disconnected, curved or holed base.');
+ if(bad||degenerate)notes.push('Nonmanifold, open, overlapping, degenerate or inconsistent triangles. Review source.');
+ if(planes.some(p=>p.gaps.length))notes.push('Check candidate facade gaps. Reconstruction replans openings.');
+ if(planes.length<4)notes.push('Insufficient facade evidence.');
+ let measured=null;
+ if(outline)try{measured=fit(outline)}catch(e){notes.push(e.message)}
+ const floors=Math.max(1,Math.min(4,Math.round((h-(sloped?1.65:.3))/2.8)));
+ return {version:1,source,parts,triangles:triangles.length,badEdges:bad,degenerate,
+  bounds:[bounds.min.toArray(),bounds.max.toArray()],planes,notes,measured,
+  suggestion:{outline,origin:offset?[offset[0],round(floor),offset[1]]:null,floors,
+   front:outline?outline.reduce((best,a,i)=>{
+    const len=j=>Math.hypot(...outline[j].map((x,k)=>x-outline[(j+1)%outline.length][k]));
+    if(!landing)return len(i)>len(best)?i:best;
+    const dist=j=>Math.hypot(...ring[j].map((v,k)=>(v+ring[(j+1)%ring.length][k])/2-[landing.x,landing.z][k]));
+    return dist(i)<dist(best)?i:best;
+   },0):null,roof:sloped?'pitched':flat?'flat':'unknown'},
+  confidence:{outline:measured&&!landing&&!bad&&!degenerate&&measured.areaError<.01?'high':'review',floors:'review',openings:'review'}};
+}
diff --git a/src/kinds/structure/production/architecture/skin/contract.js b/src/kinds/structure/production/architecture/skin/contract.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/contract.js
@@ -0,0 +1,65 @@
+import {sha256} from '../../../hash.js';
+const encode=x=>new TextEncoder().encode(JSON.stringify(x));
+export const digest=x=>sha256(encode(x));
+export const isId=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(s);
+export function ordered(entries){
+ const by=new Map();
+ for(const e of entries){
+  if(!isId(e.uid)||by.has(e.uid))throw Error('Missing or duplicate placement UID');
+  by.set(e.uid,e);
+ }
+ const order=[],slots=new Map(),pending=new Set();
+ function visit(uid){
+  if(slots.has(uid))return slots.get(uid);
+  const e=by.get(uid);
+  if(!e||pending.has(uid))throw Error('Missing or cyclic parent '+uid);
+  pending.add(uid);
+  const parents=e.parents??[];
+  if(e.supports!==undefined||!Array.isArray(parents)||new Set(parents).size!==parents.length)throw Error('Use unique parent UIDs');
+  const supports=parents.map(visit);
+  pending.delete(uid);slots.set(uid,order.length);
+  order.push({...e,supports});
+  return slots.get(uid);
+ }
+ [...by.keys()].sort().forEach(visit);
+ return order;
+}
+export async function binding(kit,entries){
+ const pieces=[],actions=[],keys=new Set();
+ for(const {id:section,kit:k} of kit.sections)for(const r of k.rows){
+  const m=/^p(\d+)_(.+)$/.exec(r.id),upper=/^p(\d+)_(.+)$/.exec(section);
+  const slot=upper?.[1]??m?.[1],uid=entries[slot]?.uid;
+  if(!isId(uid))throw Error('Cannot bind placement '+section+'/'+r.id);
+  const logical=uid+'/'+(upper?.[2]??'base')+'/'+(upper?r.id:m[2]);
+  if(keys.has(logical))throw Error('Duplicate piece '+logical);
+  keys.add(logical);
+  pieces.push({logical,section,runtime:r.id,exportName:section+'_'+r.id});
+  if(r.motion?.kind==='hinge')actions.push({logical,action:'toggle',group:r.motion.group});
+ }
+ const revision=await digest(kit.regionIndex);
+ return {kind:'mazat-skin-binding',version:1,revision,pieces,actions};
+}
+// Use the current runtime state as authority. No expression evaluator.
+export function dispatch(map,revision,worlds,logical,clear){
+ if(map?.version!==1||map.kind!=='mazat-skin-binding'||map.revision!==revision||
+    !Array.isArray(map.actions)||!Array.isArray(map.pieces)||typeof clear!=='function')return false;
+ const matches=map.actions.filter(a=>a.logical===logical);
+ const refs=map.pieces.filter(a=>a.logical===logical);
+ if(matches.length!==1||refs.length!==1||matches[0].action!=='toggle')return false;
+ const {section,runtime}=refs[0],world=worlds.get(section);
+ const g=world?.mechanisms?.byPiece.get(runtime);
+ if(!g||g.id!==matches[0].group||g.kind!=='hinge'||g.locked||g.emergency||
+    g.value!==g.target||!(world.health.get(runtime)>0)||clear(section,runtime)!==true)return false;
+ return world.mechanisms.toggle(runtime);
+}
+export function committedBatch(map,revision,changes){
+ if(map.revision!==revision||changes.length>256)throw Error('Wrong revision or batch too large');
+ const seen=new Set();
+ return changes.map(({logical,health,maximum})=>{
+  const refs=map.pieces.filter(r=>r.logical===logical);
+  if(seen.has(logical)||refs.length!==1||![health,maximum].every(Number.isFinite)||
+   maximum<=0||health<0||health>maximum)throw Error('Invalid committed state');
+  seen.add(logical);
+  return {id:refs[0].exportName,normalizedHealth:health/maximum};
+ });
+}
diff --git a/src/kinds/structure/production/architecture/skin/generator.js b/src/kinds/structure/production/architecture/skin/generator.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/generator.js
@@ -0,0 +1,68 @@
+import {selection} from '../catalog.js';
+import {validatePlan} from '../floor-editing.js';
+import {buildRegionalKit,mergedGLB} from '../regions.js';
+import {loadAuthoredRoom} from '../../authored-room.js';
+import {profile} from './profiles.js';
+import {binding,ordered,isId} from './contract.js';
+import {fit} from './analyze.js';
+
+export function proposal(scan,uid,region){
+ if(!isId(uid))throw Error('Use a permanent lowercase building UID');
+ profile(region);
+ const {outline,origin,front,floors}=scan.suggestion;
+ return {version:1,uid,sourceHash:scan.source.sha256,region,outline,origin,front,floors,
+  owner:'',license:'',approved:false,acceptGridChange:false,replaceOpenings:false};
+}
+function seed(uid){
+ let value=2166136261;
+ for(const c of uid)value=Math.imul(value^c.charCodeAt(0),16777619);
+ return value&0x7fffffff;
+}
+export function placement(scan,review){
+ const {uid,sourceHash,outline,origin,floors,front,owner,license,region}=review;
+ if(review.version!==1||!isId(uid)||sourceHash!==scan.source.sha256)throw Error('Stale review or invalid ID');
+ if(review.approved!==true||review.replaceOpenings!==true)throw Error('Review footprint and authorize replanned openings');
+ if(![owner,license].every(s=>typeof s==='string'&&s.trim()&&s.length<=256))throw Error('Author and rights required');
+ if(!Array.isArray(origin)||origin.length!==3||!origin.every(Number.isFinite))throw Error('Expected source origin [x,y,z]');
+ if(!Number.isInteger(front)||!Number.isInteger(floors))throw Error('Select front edge and floors');
+ const measured=fit(outline);
+ if((measured.areaError>.01||measured.outside>.05)&&review.acceptGridChange!==true)throw Error('Review grid change '+JSON.stringify(measured));
+ const p=profile(region);
+ const options={outline,floors,front,seed:seed(uid),skin:region,roof:p.roof,porch:p.porch,chimney:p.chimney,widowsWalk:p.widowsWalk};
+ return {...selection('outline_building',p.style,'standard',p.material),uid,position:[0,0,0],rotation:0,options,
+  provenance:{owner,license,sourceHash,origin,shift:measured.shift}};
+}
+export async function compile(entries){
+ const list=ordered(entries);
+ if(!list.length)throw Error('Empty composition');
+ validatePlan(list);
+ const kit=await buildRegionalKit(list[0],{composition:list,legacy:true});
+ for(const {kit:k} of kit.sections){
+  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
+  room.dispose();
+  for(const a of Object.values(k.manifest.assets))for(const state of ['intact','damaged','fractured']){
+   if(!k.files.has(a.states[state]?.path))throw Error('Missing Godot state '+state);
+  }
+ }
+ const map=await binding(kit,list);
+ const put=(name,obj)=>kit.files.set(name,new TextEncoder().encode(JSON.stringify(obj,null,2)));
+ put('skin-binding.json',map);
+ put('skin-prefab.json',{version:1,kind:'mazat-architecture-prefab',entries:list});
+ kit.files.set('preview.glb',mergedGLB(kit));
+ return {kit,map};
+}
+export async function generate(scan,review){
+ const entry=placement(scan,review),result=await compile([entry]);
+ const {kit,map}=result;
+ if(!map.actions.length)throw Error('Missing working entrance');
+ const p=profile(review.region),rows=kit.rows;
+ if(p.chimney&&!rows.some(r=>r.id.endsWith('_chimney'))||
+    p.porch==='front'&&!rows.some(r=>r.id.endsWith('_porch'))||
+    p.widowsWalk&&!rows.some(r=>r.id.endsWith('_walk')))throw Error('Detail budget dropped a required feature');
+ const [x,y,z]=review.origin,[dx,dz]=entry.provenance.shift;
+ const audit={version:1,review,source:scan.source,analysis:{parts:scan.parts,notes:scan.notes,planes:scan.planes},
+  grid:fit(review.outline),sceneTranslation:[x+dx,y,z+dz],revision:map.revision,
+  modules:kit.allRows.length,triangles:kit.triangles,seed:entry.options.seed};
+ kit.files.set('skin.json',new TextEncoder().encode(JSON.stringify(audit,null,2)));
+ return {...result,entry,audit};
+}
diff --git a/src/kinds/structure/production/architecture/skin/lots.js b/src/kinds/structure/production/architecture/skin/lots.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/lots.js
@@ -0,0 +1,35 @@
+import {selection} from '../catalog.js';
+import {profile} from './profiles.js';
+import {isId} from './contract.js';
+// A lot address survives a reordering of the baked dataset. Any geometry change invalidates the review.
+export const lotKey=h=>h.c.map(n=>n.toFixed(3)).join(',');
+export function assignLots(model,overrides){
+ if(!Array.isArray(overrides))throw Error('Expected reviewed lot array');
+ const keys=new Map(),uids=new Set();
+ for(const job of overrides){
+  if(!isId(job.uid)||uids.has(job.uid)||keys.has(job.key)||job.approved!==true)throw Error('Ambiguous or unapproved lot');
+  uids.add(job.uid);keys.set(job.key,job);
+ }
+ const found=new Set();
+ const houses=model.houses.map(h=>{
+  const key=lotKey(h),job=keys.get(key);
+  if(!job)return h;
+  if(found.has(key)||JSON.stringify(job.outline)!==JSON.stringify(h.outline))throw Error('Lot moved, collided or changed: '+key);
+  found.add(key);
+  if(job.entry){
+   const e=job.entry;
+   if(e.type!=='outline_building'||e.uid!==job.uid||!e.provenance?.sourceHash||
+      e.rotation!==0||JSON.stringify(e.options.outline)!==JSON.stringify(h.outline))throw Error('Imported building footprint differs from the reviewed lot');
+   const p=profile(e.options.skin);
+   if(e.style!==p.style||e.material!==p.material)throw Error('Prefab does not match profile');
+   return {...h,material:e.material,options:e.options,skinEntry:{uid:e.uid,style:e.style,provenance:e.provenance}};
+  }
+  const p=profile(job.region);
+  selection('outline_building',p.style,'standard',p.material);
+  if(!Number.isInteger(job.seed)||job.seed<0||job.seed>2147483647)throw Error('Supply a stable lot seed');
+  return {...h,material:p.material,skinEntry:{uid:job.uid,style:p.style},
+   options:{...h.options,skin:p.id,seed:job.seed,roof:p.roof,porch:p.porch,chimney:p.chimney,widowsWalk:p.widowsWalk}};
+ });
+ if(found.size!==keys.size)throw Error('Unmatched lot');
+ return {...model,houses};
+}
diff --git a/src/kinds/structure/production/architecture/skin/panel.js b/src/kinds/structure/production/architecture/skin/panel.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/panel.js
@@ -0,0 +1,51 @@
+import {profileIds} from './profiles.js';
+import {analyze} from './analyze.js';
+import {proposal,generate} from './generator.js';
+import {LIMIT} from './scene.js';
+
+// A draft lives outside the active composition until Add succeeds.
+export function mountSkinPanel(root,{button,field,report,preview,downloadKit,add}){
+ const file=document.createElement('input'),editor=document.createElement('textarea'),evidence=document.createElement('pre');
+ file.type='file';file.accept='.glb';file.setAttribute('aria-label','Building GLB');
+ editor.rows=14;editor.style.width='100%';editor.setAttribute('aria-label','Editable reconstruction review JSON');
+ evidence.style.cssText='white-space:pre-wrap;max-height:11rem;overflow:auto';
+ root.append(file);
+ const region=field('Reconstruction profile',profileIds.map(id=>[id,id.replaceAll('_',' ')]));
+ root.append(evidence,editor);
+ let scan=null,serial=0;
+ file.onchange=async()=>{
+  const n=++serial;
+  scan=null;editor.value='';evidence.textContent='';
+  try{
+   const f=file.files[0];if(!f)return;
+   if(f.size>LIMIT)throw Error('GLB exceeds 64 MiB');
+   const data=await analyze(new Uint8Array(await f.arrayBuffer()));
+   if(serial!==n)return;
+   scan=data;
+   const uid='b_'+crypto.randomUUID().replaceAll('-','');
+   editor.value=JSON.stringify(proposal(scan,uid,region.value),null,2);
+   evidence.textContent=JSON.stringify({notes:scan.notes,fit:scan.measured,planes:scan.planes},null,2);
+   report('Review the outline, entrance edge, storeys and rights. Enable approved and replaceOpenings to reconstruct.');
+  }catch(e){if(serial===n)report(e.message)}
+ };
+ region.onchange=()=>{
+  if(!scan)return;
+  try{
+   const draft=JSON.parse(editor.value);
+   editor.value=JSON.stringify({...draft,region:region.value,approved:false},null,2);
+  }catch(e){report(e.message)}
+ };
+ const read=async()=>{
+  if(!scan)throw Error('Select a building GLB first');
+  const n=serial,text=editor.value,draft=JSON.parse(text);
+  if(draft.region!==region.value)throw Error('Match the profile selector and the review');
+  const r=await generate(scan,draft);
+  if(n!==serial||text!==editor.value)throw Error('Review changed during compilation');
+  return r;
+ };
+ button('Preview reconstructed building',async()=>{
+  const {kit}=await read();kit.skinPreview=true;await preview(kit);
+ });
+ button('Add reviewed building at cursor',async()=>add((await read()).entry));
+ button('Export reviewed building kit',async()=>downloadKit((await read()).kit,'zip'));
+}
diff --git a/src/kinds/structure/production/architecture/skin/profiles.js b/src/kinds/structure/production/architecture/skin/profiles.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/profiles.js
@@ -0,0 +1,54 @@
+// id, base style, wall, roof, pitch, eave, bay, flags, siding, roof colour, trim, door
+// P porch, C chimney, S shutters, W widow's walk, B exposed posts.
+const profiles = [
+ ['colonial','colonial','wood','gable',36,.29,2.4,'CS','f4e9cb','424658','fff7e6','873738'],
+ ['craftsman','modern','wood','gable',24,.78,3.1,'PCB','af744b','44544b','593a29','375946'],
+ ['victorian','gothic','wood','mansard',45,.32,2.2,'PSW','c1b0cd','514464','f9e8ca','663959'],
+ ['farmhouse','colonial','wood','gable',40,.40,2.8,'PC','f8eedd','7c443c','f6d6a2','973626'],
+ ['adirondack','medieval','wood','gable',43,.65,3.2,'PCB','865537','414938','532e23','785032'],
+ ['adobe','classical','plaster','parapet',0,.22,3.5,'B','d8986d','995743','6a4132','447779'],
+ ['creole','colonial','wood','hip',28,.50,2.2,'PS','ebbd73','53615a','f5ede4','356558'],
+ ['canadian_mountain','medieval','wood','gable',48,.70,3.0,'PCB','a57857','384754','583d2a','47637a'],
+ ['fachwerk','medieval','plaster','gable',48,.35,2.3,'BC','f6dfb6','913c2e','543529','6d3823'],
+ ['normandy','medieval','stone','hip',47,.30,2.6,'CB','ceb287','424b5c','60392e','3e5361'],
+ ['tudor','medieval','plaster','gable',50,.40,2.4,'CB','f8ebd8','794533','432821','56312b'],
+ ['cotswolds','medieval','stone','gable',44,.19,3.3,'C','dcba83','907862','eee0c5','4d675b'],
+ ['tuscan','classical','stone','hip',23,.41,2.7,'CS','dcb077','ba583d','f3e1bd','335749'],
+ ['greek_mediterranean','classical','plaster','flat',0,.18,2.8,'S','fcf5df','d1c6a9','1e639c','184e93'],
+ ['andalusian','classical','plaster','hip',22,.31,2.8,'P','fbedd4','bd5d3f','bb8043','563629'],
+ ['dutch','classical','brick','gambrel',50,.19,2.1,'C','ad533e','4a4145','faf1d7','325955'],
+ ['scandinavian','modern','wood','gable',42,.36,2.7,'C','a53631','474547','f6f0de','384356'],
+ ['alpine','medieval','wood','gable',33,.86,3.0,'PCB','b77b45','62443a','63361e','486044'],
+ ['swiss','medieval','wood','gable',35,.80,2.2,'PCS','a66941','723c2e','f7ddae','523e35'],
+ ['eastern_european','medieval','wood','gable',46,.48,2.4,'SC','609499','4f546e','ffe7b9','9c433a'],
+ ['minka','japanese','wood','hip',44,.72,3.3,'B','a16f4b','625341','503727','654431'],
+ ['machiya','japanese','wood','gable',25,.66,1.9,'B','926040','42445a','492b1f','533629'],
+ ['hanok','japanese','plaster','hip',28,.83,2.6,'B','f3dfbe','393b48','7e4835','684226'],
+ ['chinese_courtyard','japanese','brick','hip',32,.68,2.7,'PB','928888','44485b','963727','af3928'],
+ ['balinese','japanese','stone','hip',49,.71,3.3,'PB','b08564','584137','693528','723721'],
+ ['himalayan','medieval','stone','flat',0,.34,2.5,'B','ead6bc','865037','77372d','674128'],
+ ['moroccan','classical','plaster','parapet',0,.25,2.8,'S','e2a574','bc714d','2c676d','274880'],
+ ['kasbah','medieval','plaster','parapet',0,.15,3.6,'','bc704c','9c533c','713b29','49302a'],
+ ['mexican_colonial','colonial','plaster','hip',27,.37,2.7,'PS','efa748','ac4936','f8ead1','376c78'],
+ ['caribbean_colonial','colonial','wood','hip',29,.62,2.4,'PS','71cdb9','3c7883','f7f2e4','e37d49'],
+ ['new_england_coastal','colonial','wood','gambrel',37,.31,2.5,'CSW','97afbc','505967','f3ede1','994338'],
+ ['pnw_coastal','modern','wood','gable',26,.82,3.2,'PB','ad7956','4e6a68','ebe3d1','32585e'],
+ ['english_cottage','medieval','stone','saltbox',46,.25,3.2,'C','e8ceb0','956741','795740','44644b'],
+ ['french_provincial','classical','stone','hip',43,.36,2.5,'CS','d7c1a4','706674','e7dac1','728387'],
+ ['bavarian','medieval','plaster','gable',39,.68,2.4,'PCBS','f1dfbd','99422f','76442c','486843'],
+ ['kura','japanese','plaster','gable',31,.33,3.7,'B','f6f1df','393f49','393731','64412f'],
+ ['medieval_european','medieval','plaster','gable',51,.32,2.65,'BC','e7ce9d','833c35','483027','73503a']
+];
+export const profileIds=profiles.map(row=>row[0]);
+export function profile(id){
+ const row=profiles.find(r=>r[0]===id);
+ if(!row)throw Error('Unknown regional profile '+id);
+ const [,style,material,roof,pitch,eave,bay,flags,wall,cap,trim,door]=row;
+ const h=s=>'#'+s;
+ return {id,style,material,roof,pitch,eave,bay,posts:flags.includes('B'),
+  shuttersEnabled:flags.includes('S'),porch:flags.includes('P')?'front':'none',
+  chimney:flags.includes('C'),widowsWalk:flags.includes('W'),
+  pattern:material==='wood'?'horizontal':'plain',sidings:[h(wall),h(wall.replace(/../g,x=>Math.round(parseInt(x,16)*.91).toString(16).padStart(2,"0")))],
+  brick:h(wall),roofs:[h(cap)],trim:h(trim),foundation:'#847568',
+  shutters:[h(door)],doors:[h(door)]};
+}
diff --git a/src/kinds/structure/production/architecture/skin/scene.js b/src/kinds/structure/production/architecture/skin/scene.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/scene.js
@@ -0,0 +1,76 @@
+import {Matrix4,Quaternion,Vector3} from 'three';
+import {readGlb} from '../../../static-container.js';
+import {sha256} from '../../../hash.js';
+
+export const LIMIT=64*1024*1024;
+const check=(ok,msg)=>{if(!ok)throw Error(msg)};
+const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
+const finite=(a,k)=>Array.isArray(a)&&a.length===k&&a.every(Number.isFinite);
+function local(n){
+ if(n.matrix!==undefined){
+  check(finite(n.matrix,16)&&!('translation' in n||'scale' in n||'rotation' in n),'Invalid matrix');
+  return new Matrix4().fromArray(n.matrix);
+ }
+ const t=n.translation??[0,0,0],q=n.rotation??[0,0,0,1],s=n.scale??[1,1,1];
+ check(finite(t,3)&&finite(q,4)&&finite(s,3)&&Math.abs(Math.hypot(...q)-1)<.0001,'Invalid TRS');
+ return new Matrix4().compose(new Vector3(...t),new Quaternion(...q).normalize(),new Vector3(...s));
+}
+// Read only triangle positions and indices. No image loads or network requests.
+export async function readScene(bytes){
+ check(bytes instanceof Uint8Array&&bytes.length>=28&&bytes.length<=LIMIT,'Expected GLB up to 64 MiB');
+ const {doc:d,binary:b}=readGlb(bytes);
+ const length=d.buffers[0].byteLength;
+ check(d.asset?.version==='2.0'&&nonnegative(length)&&length<=b.length&&b.length-length<4,'GLB length or version');
+ check(!d.skins?.length&&!d.animations?.length&&!d.extensionsRequired?.length,'Bake animation, skin or compressed extensions first');
+ check(!(d.images??[]).some(x=>x.uri!==undefined),'Embed external images first');
+ const data=new DataView(b.buffer,b.byteOffset,length);
+ function access(id,pos){
+  const a=d.accessors?.[id],v=d.bufferViews?.[a?.bufferView];
+  check(nonnegative(id)&&v?.buffer===0&&!a.sparse&&!a.normalized&&!v.extensions,'Unsupported accessor');
+  const width=pos?12:({5121:1,5123:2,5125:4})[a.componentType];
+  check(pos?a.type==='VEC3'&&a.componentType===5126:a.type==='SCALAR'&&width,'Invalid triangle stream');
+  const stride=v.byteStride??width,base=v.byteOffset??0,offset=a.byteOffset??0;
+  check([stride,base,offset,v.byteLength,a.count].every(nonnegative)&&stride>=width&&stride<=252&&
+   a.count>0&&base+v.byteLength<=length&&offset+(a.count-1)*stride+width<=v.byteLength,'Accessor bounds');
+  return {count:a.count,get(i){
+   check(nonnegative(i)&&i<a.count,'Triangle index out of bounds');
+   const k=base+offset+i*stride;
+   return pos?new Vector3(data.getFloat32(k,true),data.getFloat32(k+4,true),data.getFloat32(k+8,true)):
+    width===1?data.getUint8(k):width===2?data.getUint16(k,true):data.getUint32(k,true);
+  }};
+ }
+ const nodes=[],triangles=[],seen=new Set(),primitives=[];
+ function visit(id,parent,path){
+  const n=d.nodes?.[id];
+  check(nonnegative(id)&&n&&!seen.has(id)&&seen.size<10000&&path.length<96,'Invalid or repeated node');
+  check(n.skin===undefined&&!n.weights&&!n.extensions?.EXT_mesh_gpu_instancing,'Bake instanced, rigged or morphed geometry first');
+  seen.add(id);
+  const world=parent.clone().multiply(local(n)),det=world.determinant();
+  check(Number.isFinite(det)&&Math.abs(det)>1e-10,'Singular transform');
+  const here=[...path,id];
+  nodes.push({path:here,name:n.name??'',world:world.toArray(),mirrored:det<0});
+  if(n.mesh!==undefined){
+   const mesh=d.meshes?.[n.mesh];
+   check(nonnegative(n.mesh)&&mesh?.primitives?.length&&!mesh.weights,'Invalid or morphed mesh');
+   for(const p of mesh.primitives){
+    check((p.mode??4)===4&&!p.targets&&!p.extensions?.KHR_draco_mesh_compression,'Triangulate and bake mesh');
+    const xyz=access(p.attributes.POSITION,true),idx=p.indices===undefined?null:access(p.indices,false);
+    const count=idx?.count??xyz.count;
+    check(count%3===0&&triangles.length+count/3<=200000,'Maximum 200k input triangles per job');
+    const start=triangles.length;
+    for(let i=0;i<count;i+=3){
+     const points=[i,i+1,i+2].map(j=>xyz.get(idx?idx.get(j):j).applyMatrix4(world));
+     check(points.every(p=>p.toArray().every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)),'Nonfinite or excessive coordinates');
+     if(det<0)points.reverse();
+     triangles.push(points);
+    }
+    primitives.push({node:id,mesh:n.mesh,start,count:count/3,material:p.material??null,uv:p.attributes.TEXCOORD_0??null});
+   }
+  }
+  for(const c of n.children??[])visit(c,world,here);
+ }
+ for(const root of d.scenes?.[d.scene??0]?.nodes??[])visit(root,new Matrix4(),[]);
+ check(triangles.length,'No triangles in active scene');
+ return {triangles,source:{sha256:await sha256(bytes),units:'m',up:'Y',nodes,primitives,
+  materials:d.materials??[],textures:d.textures??[],images:d.images??[]}};
+}
diff --git a/src/kinds/structure/production/architecture/skin/toon.js b/src/kinds/structure/production/architecture/skin/toon.js
new file mode 100644
--- /dev/null
+++ b/src/kinds/structure/production/architecture/skin/toon.js
@@ -0,0 +1,23 @@
+import {MeshToonMaterial} from 'three';
+// Only alter untextured opaque structure preview materials. Reversible and view-only.
+export function toon(room){
+ const originals=new Map(),converted=new Map();
+ const convert=m=>{
+  if(!m?.isMeshStandardMaterial||m.transparent||m.map||m.normalMap||m.alphaMap||m.roughnessMap||m.metalnessMap)return m;
+  if(!converted.has(m))converted.set(m,new MeshToonMaterial({
+   color:m.color,side:m.side,vertexColors:m.vertexColors,emissive:m.emissive
+  }));
+  return converted.get(m);
+ };
+ room.group.traverse(o=>{
+  if(!o.isMesh)return;
+  originals.set(o,o.material);
+  o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
+ });
+ const release=room.dispose;
+ room.dispose=()=>{
+  for(const [mesh,m] of originals)mesh.material=m;
+  for(const m of converted.values())m.dispose();
+  originals.clear();converted.clear();release();
+ };
+}
diff --git a/src/kinds/structure/production/architecture/studio.js b/src/kinds/structure/production/architecture/studio.js
--- a/src/kinds/structure/production/architecture/studio.js
+++ b/src/kinds/structure/production/architecture/studio.js
@@ -1,3 +1,4 @@
+import {mountSkinPanel} from './skin/panel.js';
 import {duplicateFloor,removePlacement,roomRise,floorLevels,placementLimit,validatePlan,stackToStoreys,MAX_STOREYS} from './floor-editing.js';
 import {CUSTOM,wallPlacement,roomPlacements,STOREY} from './custom-plan.js';
 import {GROUPS,BUILDINGS,ALL_STYLES,SIZES,MATERIALS,selection} from './catalog.js';
@@ -152,6 +153,10 @@
  }
  function placement(){return {...current(),position:position(),rotation:Number(facing.value),...(Number(supportInput.value)>0?{supports:[Number(supportInput.value)-1]}:{})}}
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;root.append(b);b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(e){reportError(e)}finally{b.disabled=false}}}
+ mountSkinPanel(root,{button,field,report,preview,downloadKit,add:entry=>{
+  if(entries.some(e=>e.uid===entry.uid))throw Error('Building UID already in this plan');
+  commit([...entries,{...entry,position:position(),rotation:Number(facing.value)}]);
+ }});
  button('Add architecture placement',()=>commit([...entries,placement()]));
  button('Update architecture placement',()=>{const i=list.selectedIndex;if(i<0)throw Error('Select a placement');const next=structuredClone(entries);next[i]=placement();commit(next)});
  button('Remove architecture placement',()=>{
diff --git a/src/kinds/structure/production/architecture/town-export.js b/src/kinds/structure/production/architecture/town-export.js
--- a/src/kinds/structure/production/architecture/town-export.js
+++ b/src/kinds/structure/production/architecture/town-export.js
@@ -1,3 +1,4 @@
+import {assignLots} from './skin/lots.js';
 import {Quaternion,Vector3} from 'three';
 import {TOWN_PLACES,TOWN_TILE,TOWN_ATTRIBUTION} from './town-places.js';
 import {loadTown,townModel,townTile,clip} from './town.js';
@@ -49,20 +50,32 @@
 }
 export const tileId=(i,j)=>'t_'+i+'_'+j;
 // write(path,bytes) is awaited for every file; progress(done,total) after each tile.
-export async function exportTown(id,{seed=1,season='summer',area=null,spawn=null,write,progress=()=>{}}){
+export async function exportTown(id,{seed=1,season='summer',area=null,spawn=null,lots=[],write,progress=()=>{}}){
  const place=TOWN_PLACES[id];if(!place)throw Error('Unknown town');
- const data=await loadTown(id),m=townModel(id,data,seed);
+ const data=await loadTown(id),m=assignLots(townModel(id,data,seed),lots);
  const [i0,j0,i1,j1]=area??[0,0,m.cols-1,m.rows-1];
  if(![i0,j0,i1,j1].every(Number.isInteger)||i0<0||j0<0||i1>=m.cols||j1>=m.rows||i0>i1||j0>j1)throw Error('Invalid town area');
+ for(const h of m.houses)if(h.skinEntry){
+  const [i,j]=h.c.map(n=>Math.floor(n/T));
+  if(i<i0||i>i1||j<j0||j>j1)throw Error('Reviewed lot outside selected area');
+ }
  const lines=walkLines(m),tiles=[],total=(i1-i0+1)*(j1-j0+1);let done=0;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   const t=townTile(m,i,j,{season}),e=t.entries,folder='town/tiles/'+tileId(i,j)+'/';
-  const kit=await buildRegionalKit({...e[0],building:e[0].options},{legacy:false,composition:e});
+  const kit=await buildRegionalKit({...e[0],building:e[0].options},{legacy:true,composition:e});
   // Godot reads the piece states and LOD proxies; current.glb is a preview only.
   for(const [p,b] of kit.files)if(!/(^|\/)current\.glb$/.test(p))await write(folder+p,b);
   const x0=i*T,z0=j*T,cx=x0+T/2,cz=z0+T/2,walk=[];
   for(const l of lines)for(const piece of clip(l,x0,z0,x0+T,z0+T))if(piece.length>1)walk.push(piece.map(q=>[+(q[0]-cx).toFixed(2),+q[2].toFixed(2),+(q[1]-cz).toFixed(2)]));
-  const info={version:1,kind:'mazat-town-tile',id:tileId(i,j),i,j,origin:[cx,0,cz],water:waterVolumes(e),walk,stats:t.stats};
+  const bindings=[];
+  for(const [slot,entry] of e.entries()){
+   if(!entry.uid)continue;
+   const prefix='p'+slot+'_';
+   for(const section of kit.sections)for(const row of section.kit.rows)if(row.id.startsWith(prefix)){
+    bindings.push({logical:entry.uid+'/base/'+row.id.slice(prefix.length),section:section.id,runtime:row.id});
+   }
+  }
+  const info={...(bindings.length?{bindings}:{}),version:1,kind:'mazat-town-tile',id:tileId(i,j),i,j,origin:[cx,0,cz],water:waterVolumes(e),walk,stats:t.stats};
   await write(folder+'tile.json',encode(info));
   tiles.push({id:tileId(i,j),i,j,path:'tiles/'+tileId(i,j),origin:[cx,0,cz],buildings:t.stats.counts.building+t.stats.counts.shed,water:info.water.length>0,regions:kit.regionIndex.regions.length});
   progress(++done,total);
diff --git a/src/kinds/structure/production/architecture/town.js b/src/kinds/structure/production/architecture/town.js
--- a/src/kinds/structure/production/architecture/town.js
+++ b/src/kinds/structure/production/architecture/town.js
@@ -251,7 +251,7 @@
   try{validatePath(path)}catch{continue}
   out.push({...pick(r.type,'modern'),position:local(px,pz,py),rotation:0,options:{path,sides:r.sides},layer:CAR.includes(r.type)?'road':'path'});
  }
- for(const h of m.houses)if(own(...h.c))out.push({...pick('outline_building',place.style,h.material),position:local(h.c[0],h.c[1],h.y),rotation:0,options:h.options,layer:h.kind==='shed'?'shed':'building',...(h.name?{label:h.name}:{})});
+ for(const h of m.houses)if(own(...h.c))out.push({...pick('outline_building',h.skinEntry?.style??place.style,h.material),...h.skinEntry,position:local(h.c[0],h.c[1],h.y),rotation:0,options:h.options,layer:h.kind==='shed'?'shed':'building',...(h.name?{label:h.name}:{})});
  for(const l of m.lights)if(own(l.x,l.z))out.push({...pick('streetlight'),position:local(l.x,l.z,l.y),rotation:l.rotation,layer:'light'});
  if(trees){
   // Groves of one species within 24 m blocks, up to the plant cap.
@@ -277,9 +277,10 @@
  for(const e of all){
   const {layer,label,...entry}=e,tries=[entry];
   if(entry.options?.path)for(const tol of [1,2.5,5]){const p=simplify(entry.options.path,tol);if(p.length<entry.options.path.length)tries.push({...entry,options:{...entry.options,path:p}})}
-  if(entry.type==='outline_building'){const o=entry.options;tries.push({...entry,options:{...o,detail:'low'}},{...entry,options:{...o,floors:1,detail:'low'}},{...entry,options:{...o,floors:1,roof:'flat',porch:'none',chimney:false,widowsWalk:false,detail:'low'}})}
+  if(entry.type==='outline_building'&&!entry.uid){const o=entry.options;tries.push({...entry,options:{...o,detail:'low'}},{...entry,options:{...o,floors:1,detail:'low'}},{...entry,options:{...o,floors:1,roof:'flat',porch:'none',chimney:false,widowsWalk:false,detail:'low'}})}
   let done=false;
   for(const t of tries){try{const rows=compositionRows([t]),tris=trianglesOf(rows);if(tris>SECTION_TRIANGLES)continue;sized.push({entry:t,layer,label,rows:rows.length,tris});done=true;break}catch{}}
+  if(!done&&entry.uid)throw Error('Reviewed lot failed geometry or budget: '+entry.uid);
   if(!done)dropped.invalid=(dropped.invalid??0)+1;
  }
  const bins=[];
@@ -287,6 +288,7 @@
   const count=bins.reduce((a,b)=>a+b.items.length,0);
   let bin=count<PLACEMENTS?bins.find(b=>b.rows+s.rows<=SECTION_ROWS&&b.tris+s.tris<=SECTION_TRIANGLES):null;
   if(!bin&&count<PLACEMENTS&&bins.length<SECTIONS){bin={rows:0,tris:0,items:[]};bins.push(bin)}
+  if(!bin&&s.entry.uid)throw Error('No capacity for reviewed lot '+s.entry.uid);
   if(!bin){dropped[layer]=(dropped[layer]??0)+1;continue}
   bin.rows+=s.rows;bin.tris+=s.tris;bin.items.push(s);
  }
diff --git a/tools/kinds/blender/check_actions.py b/tools/kinds/blender/check_actions.py
new file mode 100644
--- /dev/null
+++ b/tools/kinds/blender/check_actions.py
@@ -0,0 +1,33 @@
+"""Run on the generated comparison file with the fixture project as last argument."""
+import bpy
+import json
+import sys
+from pathlib import Path
+sys.path.insert(0, str(Path(__file__).resolve().parent))
+import skin_actions as actions
+actions.register()
+root = Path(sys.argv[-1])
+folder = root / "models" / "colonial"
+binding = json.loads((folder / "skin-binding.json").read_text())
+group = bpy.data.collections["MAZAT_house_93_colonial"]
+bpy.context.window.scene = bpy.data.scenes["MAZAT Review"]
+door = next(o for o in group.objects if o.get("mazat", {}).get("pieceId", "").endswith("_door"))
+bpy.ops.object.select_all(action="DESELECT")
+door.select_set(True)
+bpy.context.view_layer.objects.active = door
+assert "FINISHED" in bpy.ops.mazat.assign_skin_ids()
+door.mazat_skin.enabled = True
+before = actions.extract(group, binding)
+assert actions.extract(group, binding) == before
+copy = door.copy()
+group.objects.link(copy)
+try:
+    actions.extract(group, binding)
+except ValueError as exc:
+    assert "duplicate" in str(exc)
+else:
+    raise RuntimeError("Accepted duplicate ID")
+bpy.data.objects.remove(copy, do_unlink=True)
+actions.write_draft(group.name, folder, root / "draft.json")
+actions.unregister()
+print("MAZAT BLENDER ACTIONS VERIFIED")
diff --git a/tools/kinds/blender/skin_actions.py b/tools/kinds/blender/skin_actions.py
new file mode 100644
--- /dev/null
+++ b/tools/kinds/blender/skin_actions.py
@@ -0,0 +1,122 @@
+"""Typed hinge authoring for one staged MAZAT kit at a time."""
+bl_info = {"name": "MAZAT structure actions", "blender": (4, 3, 0), "category": "Object", "version": (1, 0, 0)}
+import bpy
+import json
+import uuid
+from pathlib import Path
+from bpy.props import BoolProperty, EnumProperty, FloatProperty, StringProperty, PointerProperty
+
+
+class SkinProperties(bpy.types.PropertyGroup):
+    enabled: BoolProperty(name="Author hinge")
+    prompt: StringProperty(name="Prompt", default="Open or close", maxlen=160)
+    trigger: EnumProperty(name="Trigger", items=[(v, v.title(), "") for v in ("RAYCAST", "PROXIMITY", "MANUAL")])
+    reach: FloatProperty(name="Metres", min=0.1, max=100, default=2.0)
+
+
+class MAZAT_OT_assign(bpy.types.Operator):
+    bl_idname = "mazat.assign_skin_ids"
+    bl_label = "Assign new IDs to selected objects"
+    bl_options = {"REGISTER", "UNDO"}
+
+    def execute(self, context):
+        targets = [obj for obj in context.selected_objects if obj.get("mazat")]
+        if not targets:
+            self.report({"ERROR"}, "Select the imported piece root")
+            return {"CANCELLED"}
+        for obj in targets:
+            obj["mazat_object_id"] = str(uuid.uuid4())
+            obj["mazat_interaction_id"] = str(uuid.uuid4())
+        return {"FINISHED"}
+
+
+class MAZAT_PT_skin(bpy.types.Panel):
+    bl_label = "MAZAT structure actions"
+    bl_idname = "MAZAT_PT_skin"
+    bl_space_type = "PROPERTIES"
+    bl_region_type = "WINDOW"
+    bl_context = "object"
+
+    @classmethod
+    def poll(cls, context):
+        return bool(context.object and context.object.get("mazat"))
+
+    def draw(self, context):
+        props = context.object.mazat_skin
+        self.layout.prop(props, "enabled")
+        self.layout.prop(props, "prompt")
+        self.layout.prop(props, "trigger")
+        if props.trigger != "MANUAL":
+            self.layout.prop(props, "reach")
+        self.layout.label(text=context.object.get("mazat_interaction_id", "ID missing"))
+        self.layout.operator("mazat.assign_skin_ids")
+
+
+def extract(group, manifest):
+    if group.get("revision") != manifest["revision"]:
+        raise ValueError("Review collection belongs to another revision")
+    pieces = {p["exportName"]: p["logical"] for p in manifest["pieces"]}
+    hinges = {a["logical"] for a in manifest["actions"] if a["action"] == "toggle"}
+    seen_objects, seen_actions, records = set(), set(), []
+    for obj in group.all_objects:
+        props = obj.mazat_skin
+        legacy = obj.get("mazat_interaction_enabled", False)
+        if not (props.enabled or legacy):
+            continue
+        logical = pieces.get(obj.get("mazat", {}).get("pieceId"))
+        if logical not in hinges:
+            raise ValueError("Expected a mapped door: " + obj.name)
+        oid, aid = obj.get("mazat_object_id"), obj.get("mazat_interaction_id")
+        if not oid or not aid or oid in seen_objects or aid in seen_actions:
+            raise ValueError("Missing or duplicate IDs: " + obj.name)
+        seen_objects.add(oid)
+        seen_actions.add(aid)
+        if props.enabled:
+            prompt = props.prompt
+            trigger = {"type": props.trigger}
+            if props.trigger == "RAYCAST":
+                trigger["distance"] = props.reach
+            elif props.trigger == "PROXIMITY":
+                trigger["radius"] = props.reach
+        else:
+            if obj.get("mazat_interaction_type") != "DOOR":
+                raise ValueError("Only legacy door bindings can convert automatically")
+            for key in ("actions", "transitions", "states"):
+                if json.loads(obj.get("mazat_interaction_" + key, "[]")):
+                    raise ValueError("Review legacy state machine before conversion")
+            prompt = obj["mazat_interaction_prompt"]
+            trigger = json.loads(obj["mazat_interaction_trigger"])
+        records.append({"id": aid, "object": oid, "logical": logical, "prompt": prompt,
+                        "trigger": trigger, "initial": "closed", "states": ["closed", "open"],
+                        "actions": [{"id": "swing", "kind": "toggle"}],
+                        "transitions": [{"from": a, "to": b, "input": "use", "action": "swing"}
+                                        for a, b in [("closed", "open"), ("open", "closed")]]})
+    if not records:
+        raise ValueError("Enable at least one mapped hinge")
+    return {"version": 2, "revision": manifest["revision"], "records": sorted(records, key=lambda r: r["id"])}
+
+
+def write_draft(collection, kit, output):
+    binding = json.loads((Path(kit) / "skin-binding.json").read_text(encoding="utf8"))
+    data = extract(bpy.data.collections[collection], binding)
+    with Path(output).open("x", encoding="utf8") as handle:
+        json.dump(data, handle, indent=2)
+
+
+classes = (SkinProperties, MAZAT_OT_assign, MAZAT_PT_skin)
+
+
+def register():
+    for cls in classes:
+        bpy.utils.register_class(cls)
+    bpy.types.Object.mazat_skin = PointerProperty(type=SkinProperties)
+
+
+def unregister():
+    del bpy.types.Object.mazat_skin
+    for cls in reversed(classes):
+        bpy.utils.unregister_class(cls)
+
+
+if __name__ == "__main__":
+    register()
diff --git a/tools/kinds/blender/skin_bridge.py b/tools/kinds/blender/skin_bridge.py
new file mode 100644
--- /dev/null
+++ b/tools/kinds/blender/skin_bridge.py
@@ -0,0 +1,120 @@
+"""Blender 4.3+ • read a source collection or stage reviewed GLBs in a new scene."""
+import bpy
+import json
+import math
+import sys
+from mathutils import Vector
+from pathlib import Path
+
+
+def export_collection(name, target):
+    group = bpy.data.collections[name]
+    target = Path(target).resolve()
+    if target.exists() or target.suffix.lower() != ".glb":
+        raise ValueError("Use a fresh .glb file")
+    if bpy.context.mode != "OBJECT":
+        raise ValueError("Use Object mode")
+    layer = bpy.context.view_layer
+    selected = list(bpy.context.selected_objects)
+    active = layer.objects.active
+    source = list(group.all_objects)
+    if not any(o.type == "MESH" for o in source):
+        raise ValueError("Empty building collection")
+    for obj in source:
+        if obj.type not in {"MESH", "EMPTY"} or obj.instance_type != "NONE":
+            raise ValueError("Bake the collection on a copy first: " + obj.name)
+        if obj.name not in layer.objects or not obj.visible_get() or obj.hide_select:
+            raise ValueError("Source is hidden or excluded: " + obj.name)
+        if obj.animation_data or getattr(obj.data, "shape_keys", None):
+            raise ValueError("Supply static building geometry: " + obj.name)
+    try:
+        bpy.ops.object.select_all(action="DESELECT")
+        for obj in source:
+            obj.select_set(True)
+        result = bpy.ops.export_scene.gltf(
+            filepath=str(target), export_format="GLB", use_selection=True,
+            export_yup=True, export_apply=True, export_animations=False,
+            export_extras=True, export_materials="EXPORT")
+        if "FINISHED" not in result or not target.is_file():
+            raise RuntimeError("GLB export failed")
+    finally:
+        bpy.ops.object.select_all(action="DESELECT")
+        for obj in selected:
+            obj.select_set(True)
+        layer.objects.active = active
+
+
+def stage(folder, scene):
+    folder = Path(folder).resolve()
+    audit = json.loads((folder / "skin.json").read_text(encoding="utf8"))
+    review = audit["review"]
+    group = bpy.data.collections.new("MAZAT_" + review["uid"] + "_" + review["region"])
+    scene.collection.children.link(group)
+    group["revision"] = audit["revision"]
+    group["source_hash"] = review["sourceHash"]
+    before = set(bpy.data.objects)
+    if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(folder / "preview.glb")):
+        raise RuntimeError("Preview import failed")
+    objects = set(bpy.data.objects) - before
+    if not objects:
+        raise RuntimeError("Preview was empty")
+    for obj in objects:
+        if group not in obj.users_collection:
+            group.objects.link(obj)
+        for old in list(obj.users_collection):
+            if old != group:
+                old.objects.unlink(obj)
+    return group
+
+
+def compare(target, folders):
+    target = Path(target).resolve()
+    if target.exists() or target.suffix.lower() != ".blend" or not folders:
+        raise ValueError("Fresh .blend output and at least one reviewed kit required")
+    if bpy.data.filepath:
+        raise ValueError("Run compare with Blender --factory-startup in a fresh process")
+    scene = bpy.data.scenes.new("MAZAT Review")
+    bpy.context.window.scene = scene
+    scene.unit_settings.system = "METRIC"
+    groups = []
+    for i, folder in enumerate(folders):
+        group = stage(folder, scene)
+        groups.append(group)
+        for obj in group.objects:
+            if not obj.parent:
+                obj.location.x += i * 18.0
+    cam = bpy.data.objects.new("Review camera", bpy.data.cameras.new("Review lens"))
+    scene.collection.objects.link(cam)
+    scene.camera = cam
+    cam.data.type = "ORTHO"
+    cam.data.ortho_scale = 17
+    cam.rotation_euler = Vector((-9, 15, -7)).to_track_quat("-Z", "Y").to_euler()
+    for i in range(len(groups)):
+        cam.location = (9 + i * 18, -15, 10)
+        cam.keyframe_insert(data_path="location", frame=i+1)
+    sun = bpy.data.objects.new("Key", bpy.data.lights.new("Key", "SUN"))
+    sun.data.energy = 2.5
+    sun.rotation_euler = (math.radians(32), math.radians(-24), math.radians(-18))
+    scene.collection.objects.link(sun)
+    scene.world = bpy.data.worlds.new("Sky")
+    scene.world.color = (0.35, 0.42, 0.55)
+    scene.render.engine = "CYCLES"
+    scene.cycles.samples = 12
+    scene.cycles.use_denoising = False
+    scene.render.resolution_x = scene.render.resolution_y = 720
+    scene.frame_start = 1
+    scene.frame_end = len(groups)
+    scene.frame_set(1)
+    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(target), copy=True):
+        raise RuntimeError("Could not save review")
+    print("MAZAT review groups", len(groups))
+
+
+if __name__ == "__main__":
+    mode, *args = sys.argv[sys.argv.index("--")+1:]
+    if mode == "export":
+        export_collection(*args)
+    elif mode == "compare":
+        compare(args[0], args[1:])
+    else:
+        raise ValueError("Use export or compare")
diff --git a/tools/kinds/check-skin-roundtrip.mjs b/tools/kinds/check-skin-roundtrip.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/check-skin-roundtrip.mjs
@@ -0,0 +1,18 @@
+import assert from 'node:assert/strict';
+import {readFile} from 'node:fs/promises';
+import {resolve, join} from 'node:path';
+import {compile} from '../../src/kinds/structure/production/architecture/skin/generator.js';
+const root=resolve(process.argv[2]);
+const read=async file=>JSON.parse(await readFile(join(root,file),'utf8'));
+const prefab=await read('skin-prefab.json');
+assert.equal(prefab.kind,'mazat-architecture-prefab');
+assert.equal(prefab.version,1);
+const entries=prefab.entries.map(({supports,parents,...entry})=>{
+ const ids=supports.map(i=>prefab.entries[i].uid);
+ if(parents)assert.deepEqual(parents,ids);
+ return {...entry,parents:ids};
+});
+const {map,kit}=await compile(entries.reverse());
+assert.deepEqual(map,await read('skin-binding.json'));
+assert.deepEqual(Buffer.from(kit.files.get('preview.glb')),await readFile(join(root,'preview.glb')));
+console.log('MAZAT PREFAB ROUND TRIP VERIFIED',map.pieces.length);
diff --git a/tools/kinds/check-town-assets.mjs b/tools/kinds/check-town-assets.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/check-town-assets.mjs
@@ -0,0 +1,62 @@
+// Check every emitted region. The native walk-through only visits a subset.
+import {readFileSync,realpathSync} from 'node:fs';
+import {createHash} from 'node:crypto';
+import {join,resolve,relative,sep,isAbsolute} from 'node:path';
+import assert from 'node:assert/strict';
+const root=realpathSync(resolve(process.argv[2],'town'));
+const seen=new Set();
+let regions=0,modules=0,states=0,assets=0,lods=0;
+function read(base,file){
+ const path=realpathSync(resolve(base,file)),local=relative(root,path);
+ assert(!isAbsolute(local)&&local!=='..'&&!local.startsWith('..'+sep),'Invalid town path');
+ return readFileSync(path);
+}
+const json=(base,file)=>JSON.parse(read(base,file).toString('utf8'));
+function check(base,{path,bytes,sha256}){
+ const data=read(base,path);
+ if(bytes!==undefined)assert.equal(data.length,bytes,join(base,path));
+ assert.equal(createHash('sha256').update(data).digest('hex'),sha256,join(base,path));
+ return data;
+}
+const town=json(root,'town.json');
+assert.equal(town.kind,'mazat-town');
+const [x0,z0,x1,z1]=town.area;
+assert.equal(town.tiles.length,(x1-x0+1)*(z1-z0+1));
+assert(town.tiles.length>0);
+for(const t of town.tiles){
+ assert(t.i>=x0&&t.i<=x1&&t.j>=z0&&t.j<=z1&&Number.isInteger(t.i)&&Number.isInteger(t.j));
+ assert.equal(t.id,'t_'+t.i+'_'+t.j);
+ assert.equal(t.path,'tiles/'+t.id);
+ assert(!seen.has(t.id),'Repeated tile '+t.id);
+ seen.add(t.id);
+ const folder=join(root,t.path),tile=json(folder,'tile.json');
+ assert.equal(tile.id,t.id);
+ const spec=json(folder,'regions.json');
+ assert.equal(spec.regions.length,t.regions);
+ assert(t.regions>0&&t.regions<=24,t.id);
+ const ids=new Set();
+ for(const r of spec.regions){
+  assert(!ids.has(r.id));ids.add(r.id);
+  const base=join(folder,r.path);
+  const records={};
+  for(const path of ['manifest.json','asset.json','support.json']){
+   records[path]=JSON.parse(check(base,{path,sha256:r.hashes[path]}).toString('utf8'));
+  }
+  const m=records['manifest.json'];
+  assert.equal(m.pieces.length,r.modules,base);
+  assert(r.modules<=96&&r.triangles[0]<=20000,base);
+  for(const a of Object.values(m.assets)){
+   for(const stage of ['intact','damaged','fractured']){
+    assert(a.states[stage],base+' missing '+stage);
+    check(base,a.states[stage]);states++;
+   }
+   assets++;
+  }
+  for(const path of ['lod1.glb','lod2.glb']){
+   const lod=m.lods.find(l=>l.path===path);
+   assert(lod,base+' missing '+path);check(base,lod);lods++;
+  }
+  modules+=r.modules;regions++;
+ }
+}
+console.log('MAZAT TOWN ASSETS VERIFIED',JSON.stringify({tiles:seen.size,regions,modules,assets,states,lods}));
diff --git a/tools/kinds/check-town.mjs b/tools/kinds/check-town.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/check-town.mjs
@@ -0,0 +1,24 @@
+import {spawnSync} from 'node:child_process';
+import {resolve} from 'node:path';
+import {existsSync} from 'node:fs';
+import {fileURLToPath} from 'node:url';
+const out=resolve(process.argv[2]||'town-smoke');
+const full=process.argv.includes('--full');
+const exe=process.env.GODOT||'godot';
+function run(bin,args,env={},needle=null){
+ const p=spawnSync(bin,args,{encoding:'utf8',timeout:bin===process.execPath?7200000:300000,
+  maxBuffer:64*1024*1024,env:{...process.env,...env}});
+ const log=[p.stdout,p.stderr].join('\n');
+ if(p.error||p.status!==0||/(SCRIPT ERROR:|\bERROR:|FAIL )/.test(log)||needle&&!log.includes(needle)){
+  console.error(log);throw p.error||Error('Verification failed: '+args.join(' '));
+ }
+ console.log(log.trim().slice(-600));
+}
+if(existsSync(out))throw Error('Use a fresh town output directory');
+run(process.execPath,[fileURLToPath(new URL('export-town.mjs',import.meta.url)),
+ 'niagara_on_the_lake',out,...(full?[]:['--area','16,1,16,25'])]);
+run(process.execPath,[fileURLToPath(new URL('check-town-assets.mjs',import.meta.url)),out],{},'MAZAT TOWN ASSETS VERIFIED');
+const flags=['--headless','--path',out];
+run(exe,[...flags,'--import']);
+for(const seed of [1,12,19,26,57])run(exe,[...flags,'--script','addons/mazat_structures/verify_town.gd'],
+ {MAZAT_TEST_SEED:String(seed)},'MAZAT TOWN VERIFIED 31 checks');
diff --git a/tools/kinds/export-town.mjs b/tools/kinds/export-town.mjs
--- a/tools/kinds/export-town.mjs
+++ b/tools/kinds/export-town.mjs
@@ -1,20 +1,22 @@
 // Export a town as a ready-to-open Godot project.
-// node tools/kinds/export-town.mjs niagara_on_the_lake NEW_OUTPUT_DIR [--seed 1] [--season summer] [--area i0,j0,i1,j1]
+// node tools/kinds/export-town.mjs niagara_on_the_lake NEW_OUTPUT_DIR [--seed 1] [--season summer] [--area i0,j0,i1,j1] [--lots approved.json]
 import {godotRuntimeFiles} from "./godot-runtime-files.mjs";
 import {fileURLToPath} from "node:url";
-import {mkdir,writeFile} from "node:fs/promises";
+import {mkdir,writeFile,readFile} from "node:fs/promises";
 import {resolve,join,dirname} from "node:path";
 import {exportGodotTown} from "../../src/kinds/structure/production/architecture/town-export.js";
 import {TOWN_PLACES} from "../../src/kinds/structure/production/architecture/town-places.js";
 const args=process.argv.slice(2),flag=(name,fallback)=>{const i=args.indexOf("--"+name);if(i<0)return fallback;const v=args[i+1];args.splice(i,2);return v};
 const seed=Number(flag("seed","1")),season=flag("season","summer"),area=flag("area",null)?.split(",").map(Number)??null;
+const lotFile=flag("lots",null);
+const lots=lotFile?JSON.parse(await readFile(lotFile,"utf8")):[];
 const [place,outputDir]=args;
-if(!TOWN_PLACES[place]||!outputDir||!Number.isInteger(seed)||!["summer","autumn","spring"].includes(season))
- throw Error("Usage: node tools/kinds/export-town.mjs "+Object.keys(TOWN_PLACES).join("|")+" NEW_OUTPUT_DIR [--seed N] [--season summer|autumn|spring] [--area i0,j0,i1,j1]");
+if(args.length!==2||lotFile===undefined||!TOWN_PLACES[place]||!outputDir||!Number.isInteger(seed)||!["summer","autumn","spring"].includes(season))
+ throw Error("Usage: node tools/kinds/export-town.mjs "+Object.keys(TOWN_PLACES).join("|")+" NEW_OUTPUT_DIR [--seed N] [--season summer|autumn|spring] [--area i0,j0,i1,j1] [--lots approved.json]");
 const root=resolve(outputDir);await mkdir(root); // new directory only: no overwrite
 const runtime=await godotRuntimeFiles(fileURLToPath(new URL("../../src/integration/godot-structures/",import.meta.url)));
 let files=0,bytes=0;const t0=Date.now();
-const index=await exportGodotTown(place,{seed,season,area,runtime,
+const index=await exportGodotTown(place,{seed,season,area,runtime,lots,
  write:async(p,b)=>{const dest=join(root,p);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,b,{flag:"wx"});files++;bytes+=b.length},
  progress:(d,t)=>{if(d===t||d%25===0)process.stdout.write("\r"+d+"/"+t+" tiles")}});
 console.log("\nMAZAT TOWN EXPORTED",index.name,index.tiles.length,"tiles",files,"files",(bytes/1e6).toFixed(0)+" MB",((Date.now()-t0)/1000).toFixed(0)+" s",root);
diff --git a/tools/kinds/skin-buildings.mjs b/tools/kinds/skin-buildings.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-buildings.mjs
@@ -0,0 +1,116 @@
+import {mkdir,readFile,writeFile,rename,stat,mkdtemp,readdir,appendFile} from 'node:fs/promises';
+import {resolve,dirname,join,basename,relative} from 'node:path';
+import {fileURLToPath} from 'node:url';
+import {randomUUID} from 'node:crypto';
+import {validateBytes} from 'gltf-validator';
+import {sha256} from '../../src/kinds/structure/hash.js';
+import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
+import {proposal,generate} from '../../src/kinds/structure/production/architecture/skin/generator.js';
+import {digest,isId} from '../../src/kinds/structure/production/architecture/skin/contract.js';
+import {local,readSource} from './skin-input.mjs';
+const repo=fileURLToPath(new URL('../../',import.meta.url));
+const json=x=>JSON.stringify(x,null,2)+'\n';
+const load=async p=>JSON.parse(await readFile(p,'utf8'));
+const exists=async p=>stat(p).then(()=>true,e=>{if(e.code!=='ENOENT')throw e;return false});
+async function version(){
+ const parts=[process.versions.node];
+ async function walk(path){
+  if((await stat(path)).isDirectory()){
+   for(const f of (await readdir(path)).sort())await walk(join(path,f));
+  }else parts.push([relative(repo,path).replaceAll('\\','/'),await sha256(await readFile(path))]);
+ }
+ for(const f of ['src/kinds/structure','tools/kinds/skin-buildings.mjs','tools/kinds/skin-input.mjs','package-lock.json'])await walk(resolve(repo,f));
+ return digest(parts);
+}
+async function valid(folder,key){
+ const r=await load(join(folder,'receipt.json'));
+ if(r.key!==key||!Array.isArray(r.files)||!r.files.length||r.check!==await digest(r.files))return false;
+ for(const name of ['skin.json','preview.glb','regions.json','manifest.json','skin-binding.json','support.json'])
+  if(!r.files.some(row=>row[0]===name))return false;
+ for(const [f,hash] of r.files){
+  if(await sha256(await readFile(await local(folder,f)))!==hash)return false;
+ }
+ return true;
+}
+async function build(base,job,out,compiler){
+ const {source,review,dependencies}=job;
+ const input=await readSource(await local(base,source));
+ if(await digest(input.dependencies)!==await digest(dependencies))throw Error('Source changed. Inspect again.');
+ const scan=await analyze(input.bytes);
+ if(!isId(review.uid)||!isId(review.region))throw Error('Invalid UID or region');
+ const key=await digest({compiler,dependencies,review});
+ const dest=join(out,key);
+ if(await exists(dest)){
+  if(!await valid(dest,key))throw Error('Cache damaged. Quarantine '+dest+' before retrying');
+  return {key,status:'reused'};
+ }
+ const {kit,audit}=await generate(scan,review);
+ const temp=await mkdtemp(join(out,'.staging-'));
+ const files=[];let warnings=0,bytes=0;
+ for(const [name,b] of kit.files){
+  if(name.endsWith('.glb')){
+   const {issues}=await validateBytes(b,{uri:name,maxIssues:50});
+   if(issues.numErrors)throw Error(name+' '+JSON.stringify(issues.messages.slice(0,3)));
+   warnings+=issues.numWarnings;
+  }
+  const path=join(temp,name);
+  await mkdir(dirname(path),{recursive:true});
+  await writeFile(path,b,{flag:'wx'});bytes+=b.length;
+  files.push([name,await sha256(b)]);
+ }
+ await writeFile(join(temp,'receipt.json'),json({key,compiler,dependencies,bytes,warnings,files,check:await digest(files)}),{flag:'wx'});
+ await rename(temp,dest);
+ return {key,status:'built',bytes,warnings,triangles:audit.triangles,modules:audit.modules};
+}
+export async function batch(path,out){
+ const {version:v,jobs}=await load(path);
+ if(v!==1||!Array.isArray(jobs)||!jobs.length)throw Error('Expected v1 jobs array');
+ const seen=new Set(),compiler=await version(),rows=[];
+ await mkdir(out,{recursive:true});
+ const log=join(out,'run-'+randomUUID()+'.jsonl');
+ for(const [i,job] of jobs.entries()){
+  const started=performance.now(),uid=job?.review?.uid,region=job?.review?.region;
+  let result;
+  try{
+   const id=uid+'/'+region;
+   if(seen.has(id))throw Error('Duplicate building and profile');
+   seen.add(id);
+   result=await build(dirname(path),job,out,compiler);
+  }catch(e){result={status:'failed',message:e.message}}
+  const row={i,uid,region,...result,ms:Math.round(performance.now()-started),rss:process.memoryUsage().rss};
+  rows.push(row);await appendFile(log,JSON.stringify(row)+'\n');
+  console.log(JSON.stringify(row));
+ }
+ return rows;
+}
+async function main([mode,path,out,uid,...regions]){
+ if(!path||!out)throw Error('inspect SOURCE PLAN UID REGION... | build PLAN OUTPUT | scan FOLDER PLAN REGION...');
+ if(mode==='build'){
+  if((await batch(resolve(path),resolve(out))).some(r=>r.status==='failed'))process.exitCode=1;
+  return;
+ }
+ const multi=mode==='scan';
+ if(!multi&&mode!=='inspect')throw Error('Choose inspect, scan or build');
+ if(multi)regions.unshift(uid);
+ if(!regions.length)throw Error('At least one profile required');
+ const sources=multi?(await readdir(path)).filter(n=>/\.gl(b|tf)$/i.test(n)).sort().map(f=>join(path,f)):[path];
+ if(!sources.length)throw Error('No models');
+ const jobs=[],failures=[],base=dirname(resolve(out));
+ for(const p of sources){
+  const source=relative(base,resolve(p)).replaceAll('\\','/');
+  try{
+   const {bytes,dependencies}=await readSource(await local(base,source));
+   const scan=await analyze(bytes);
+   const id=multi?'b_'+(await digest(source)).slice(0,24):uid;
+   for(const name of regions){
+    const review=proposal(scan,id,name);
+    jobs.push({source,dependencies,review,findings:{bounds:scan.bounds,notes:scan.notes,fit:scan.measured,
+     confidence:scan.confidence,planes:scan.planes,triangles:scan.triangles}});
+   }
+  }catch(e){failures.push({source,message:e.message})}
+ }
+ await writeFile(out,json({version:1,jobs,failures}),{flag:'wx'});
+ console.log(basename(out),jobs.length,'jobs',failures);
+ if(failures.length)process.exitCode=1;
+}
+if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv.slice(2));
diff --git a/tools/kinds/skin-fixture.mjs b/tools/kinds/skin-fixture.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-fixture.mjs
@@ -0,0 +1,33 @@
+import {mkdir,writeFile,cp} from 'node:fs/promises';
+import {resolve,join,dirname} from 'node:path';
+import {fileURLToPath} from 'node:url';
+import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
+import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
+import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
+import {proposal} from '../../src/kinds/structure/production/architecture/skin/generator.js';
+import {readSource} from './skin-input.mjs';
+import {batch} from './skin-buildings.mjs';
+import {godotRuntimeFiles} from './godot-runtime-files.mjs';
+const path=resolve(process.argv[2]||'skin-fixture'),models=join(path,'models');
+await mkdir(path);await mkdir(models);
+const source='house.glb',file=join(models,source);
+const k=await buildArchitectureKit(selection('house','modern'),{legacy:false});
+await writeFile(file,k.files.get('current.glb'));
+const {bytes,dependencies}=await readSource(file),scan=await analyze(bytes);
+if(scan.triangles!==4916||scan.suggestion.front!==2||scan.suggestion.floors!==2||
+ JSON.stringify(scan.suggestion.outline)!=='[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]]')throw Error('Review changed fixture');
+const jobs=['colonial','craftsman','medieval_european'].map(region=>({source,dependencies,
+ review:{...proposal(scan,'house_93',region),owner:'Original MAZAT procedural architecture',license:'CC0-1.0',
+  approved:true,replaceOpenings:true}}));
+const plan=join(models,'plan.json'),out=join(models,'result');
+await writeFile(plan,JSON.stringify({version:1,jobs},null,2));
+const rows=await batch(plan,out);
+if(rows.some(r=>r.status!=='built'))throw Error('Fixture generation failed');
+for(const r of rows)await cp(join(out,r.key),join(models,r.region),{recursive:true});
+await writeFile(join(models,'.gdignore'),'');
+await writeFile(join(path,'project.godot'),'config_version=5\n[application]\nconfig/name="MAZAT skin checks"\n');
+const runtime=await godotRuntimeFiles(fileURLToPath(new URL('../../src/integration/godot-structures/',import.meta.url)));
+for(const [name,data] of runtime){
+ const dest=join(path,name);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,data);
+}
+await cp(fileURLToPath(new URL('verify-skin.gd',import.meta.url)),join(path,'verify-skin.gd'));
diff --git a/tools/kinds/skin-input.mjs b/tools/kinds/skin-input.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-input.mjs
@@ -0,0 +1,56 @@
+import {readFile,stat,realpath} from 'node:fs/promises';
+import {dirname,resolve,relative,isAbsolute,extname,sep} from 'node:path';
+import {packGlb} from '../../src/kinds/structure/static-container.js';
+import {LIMIT} from '../../src/kinds/structure/production/architecture/skin/scene.js';
+import {sha256} from '../../src/kinds/structure/hash.js';
+
+export async function local(root,name){
+ const p=await realpath(resolve(root,name)),r=relative(await realpath(root),p);
+ if(isAbsolute(r)||r==='..'||r.startsWith('..'+sep))throw Error('Source outside input folder');
+ return p;
+}
+export async function readSource(path){
+ const dependencies=[];
+ let total=0;
+ async function read(p,label){
+  const info=await stat(p);
+  if(!info.isFile()||(total+=info.size)>LIMIT)throw Error('File missing or 64 MiB source limit');
+  const bytes=await readFile(p);
+  dependencies.push({name:label,hash:await sha256(bytes)});
+  return bytes;
+ }
+ const raw=await read(path,'source');
+ if(extname(path).toLowerCase()==='.glb')return {bytes:raw,dependencies};
+ if(extname(path).toLowerCase()!=='.gltf')throw Error('Select GLB or glTF');
+ const doc=JSON.parse(raw.toString('utf8'));
+ if(!doc.buffers?.length||doc.buffers.length>128)throw Error('Invalid buffers');
+ const chunks=[],offsets=[];
+ let length=0;
+ async function append(uri){
+  if(typeof uri!=='string'||/^[a-z]+:|^[/\\]|[?#]/i.test(uri))throw Error('Use local glTF sidecars or embedded GLB');
+  const b=await read(await local(dirname(path),decodeURIComponent(uri)),uri);
+  const pad=(4-b.length%4)%4;
+  const start=length;
+  chunks.push(b,new Uint8Array(pad));length+=b.length+pad;
+  return {start,size:b.length};
+ }
+ for(const b of doc.buffers){
+  const {start,size}=await append(b.uri);
+  if(b.byteLength!==size)throw Error('Buffer length mismatch');
+  offsets.push(start);
+ }
+ for(const v of doc.bufferViews){
+  const offset=v.byteOffset??0;
+  if(!Number.isSafeInteger(v.buffer)||!doc.buffers[v.buffer]||!Number.isSafeInteger(offset)||offset<0||
+     offset+v.byteLength>doc.buffers[v.buffer].byteLength)throw Error('Invalid glTF view');
+  v.byteOffset=offset+offsets[v.buffer];v.buffer=0;
+ }
+ for(const img of doc.images??[])if(img.uri!==undefined){
+  const {start,size}=await append(img.uri);
+  img.mimeType??=({'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'})[extname(img.uri).toLowerCase()];
+  if(!img.mimeType)throw Error('Missing image type');
+  img.bufferView=doc.bufferViews.push({buffer:0,byteOffset:start,byteLength:size})-1;delete img.uri;
+ }
+ doc.buffers=[{byteLength:length}];
+ return {bytes:packGlb(doc,chunks,length),dependencies};
+}
diff --git a/tools/kinds/skin-interactions.mjs b/tools/kinds/skin-interactions.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-interactions.mjs
@@ -0,0 +1,64 @@
+import {z} from 'zod';
+import {readFile,writeFile,link,unlink} from 'node:fs/promises';
+import {resolve,join} from 'node:path';
+import {randomUUID} from 'node:crypto';
+import {fileURLToPath} from 'node:url';
+import {digest} from '../../src/kinds/structure/production/architecture/skin/contract.js';
+const id=z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),positive=z.number().positive().max(1000);
+const coord=z.number().min(-10000).max(10000),point=z.tuple([coord,coord,coord]);
+const box={center:point,size:z.tuple([positive,positive,positive])};
+const quat=z.tuple([coord,coord,coord,coord]).refine(q=>Math.abs(Math.hypot(...q)-1)<1e-5);
+const trigger=z.discriminatedUnion('type',[
+ z.strictObject({type:z.literal('MANUAL')}),
+ z.strictObject({type:z.literal('PROXIMITY'),radius:positive}),
+ z.strictObject({type:z.literal('RAYCAST'),distance:positive}),
+ z.strictObject({type:z.literal('BOX'),...box}),
+ z.strictObject({type:z.literal('ORIENTED_BOX'),...box,rotation:quat})
+]);
+const record=z.strictObject({id,object:id,logical:z.string().min(1).max(180),prompt:z.string().max(160),
+ trigger,states:z.array(id).min(1).max(32),initial:id,
+ actions:z.array(z.strictObject({id,kind:z.enum(['toggle','event']),event:id.optional()})).min(1).max(64),
+ transitions:z.array(z.strictObject({from:id,to:id,input:id,action:id})).min(1).max(256)});
+function unique(items){
+ const keys=new Set(items);
+ if(keys.size!==items.length)throw Error('Duplicate ID or transition');
+ return keys;
+}
+export function verifyInteractions(input,binding){
+ const doc=z.strictObject({version:z.literal(2),revision:z.string().regex(/^[a-f0-9]{64}$/),
+  records:z.array(record).max(2000)}).parse(input);
+ if(binding.kind!=='mazat-skin-binding'||binding.version!==1||doc.revision!==binding.revision)throw Error('Stale interaction binding');
+ const refs=unique(binding.pieces.map(r=>r.logical)),doors=unique(binding.actions.filter(r=>r.action==='toggle').map(r=>r.logical));
+ unique(doc.records.map(r=>r.id));unique(doc.records.map(r=>r.object));
+ for(const r of doc.records){
+  if(!refs.has(r.logical))throw Error('Missing piece '+r.logical);
+  const states=unique(r.states),actions=unique(r.actions.map(a=>a.id));
+  unique(r.transitions.map(t=>t.from+'/'+t.input));
+  if(!states.has(r.initial))throw Error('Missing initial state');
+  for(const a of r.actions){
+   if(a.kind==='toggle'&&(!doors.has(r.logical)||a.event)||a.kind==='event'&&!a.event)throw Error('Invalid action target');
+  }
+  for(const t of r.transitions)if(!states.has(t.from)||!states.has(t.to)||!actions.has(t.action))throw Error('Missing transition reference');
+  const reachable=new Set([r.initial]);
+  for(const state of reachable)for(const t of r.transitions)if(t.from===state)reachable.add(t.to);
+  if(reachable.size!==states.size)throw Error('Unreachable state');
+ }
+ return doc;
+}
+export function nextAction(doc,id,state,input){
+ const r=doc.records.find(r=>r.id===id);
+ const t=r?.transitions.find(t=>t.from===state&&t.input===input);
+ if(!t)return null;
+ return {logical:r.logical,to:t.to,action:r.actions.find(a=>a.id===t.action)};
+}
+async function publish([folder,draft,out]){
+ const read=async p=>JSON.parse(await readFile(p,'utf8'));
+ const binding=await read(join(folder,'skin-binding.json'));
+ if(binding.revision!==await digest(await read(join(folder,'regions.json'))))throw Error('Regions changed');
+ const valid=verifyInteractions(await read(draft),binding);
+ const tmp=out+'.'+randomUUID()+'.tmp';
+ await writeFile(tmp,JSON.stringify(valid,null,2),{flag:'wx'});
+ try{await link(tmp,out)}finally{await unlink(tmp)}
+ console.log('Committed interactions',valid.records.length);
+}
+if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await publish(process.argv.slice(2));
diff --git a/tools/kinds/skin-lots.mjs b/tools/kinds/skin-lots.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-lots.mjs
@@ -0,0 +1,8 @@
+import {loadTown,townModel} from '../../src/kinds/structure/production/architecture/town.js';
+import {lotKey} from '../../src/kinds/structure/production/architecture/skin/lots.js';
+import {writeFile} from 'node:fs/promises';
+const [place,filename,seed='1']=process.argv.slice(2);
+const model=townModel(place,await loadTown(place),Number(seed));
+const list=model.houses.map(h=>({key:lotKey(h),outline:h.outline,uid:'lot_'+lotKey(h).replace(/[^0-9]/g,'_'),
+ region:'colonial',seed:h.options.seed,approved:false,tile:h.c.map(n=>Math.floor(n/64))}));
+await writeFile(filename,JSON.stringify(list,null,2),{flag:'wx'});
diff --git a/tools/kinds/skin-recovery.mjs b/tools/kinds/skin-recovery.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-recovery.mjs
@@ -0,0 +1,78 @@
+// Interrupt just the child this command starts, never an existing batch.
+import assert from 'node:assert/strict';
+import {spawn} from 'node:child_process';
+import {createInterface} from 'node:readline';
+import {fileURLToPath} from 'node:url';
+import {dirname,resolve,join} from 'node:path';
+import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
+import {readSource,local} from './skin-input.mjs';
+import {batch} from './skin-buildings.mjs';
+const [planName,dirName]=process.argv.slice(2);
+if(!planName||!dirName)throw Error('skin-recovery.mjs REVIEWED_PLAN NEW_OUTPUT');
+const plan=resolve(planName),out=resolve(dirName),cache=join(out,'resumed'),clean=join(out,'independent');
+const initial=await readFile(plan,'utf8'),data=JSON.parse(initial);
+assert.equal(data.version,1);
+assert(!(data.failures?.length),'Resolve every intake failure on a separate copy of the review plan');
+assert(Array.isArray(data.jobs)&&data.jobs.length>=2,'At least two approved jobs required');
+const pairs=new Set(),sources=new Set();
+async function verifyInputs(){
+ assert.equal(await readFile(plan,'utf8'),initial,'Plan changed');
+ for(const j of data.jobs){
+  assert.equal(j.review.approved,true);
+  assert.equal(j.review.replaceOpenings,true);
+  const path=await local(dirname(plan),j.source);
+  assert.deepEqual((await readSource(path)).dependencies,j.dependencies,'Changed input '+j.source);
+  sources.add(path);
+ }
+}
+for(const j of data.jobs){
+ const id=j.review.uid+'/'+j.review.region;
+ assert(!pairs.has(id),'Duplicate job '+id);
+ pairs.add(id);
+}
+await verifyInputs();
+await mkdir(out);
+const runner=fileURLToPath(new URL('skin-buildings.mjs',import.meta.url));
+const child=spawn(process.execPath,[runner,'build',plan,cache],{stdio:['ignore','pipe','inherit']});
+const result=new Promise((ok,fail)=>{
+ child.once('error',fail);
+ child.once('close',(code,signal)=>ok({code,signal}));
+});
+let interrupted=false,first;
+const lines=createInterface({input:child.stdout});
+for await(const line of lines){
+ if(interrupted)continue;
+ try{first=JSON.parse(line)}catch{continue}
+ if(first.status==='built')interrupted=child.kill('SIGKILL');
+}
+const exit=await result;
+assert(interrupted&&exit.code!==0,'No controlled interruption observed');
+await verifyInputs();
+const resumed=await batch(plan,cache);
+assert.equal(resumed[0].key,first.key);
+assert.equal(resumed[0].status,'reused');
+assert(resumed.some(r=>r.status==='built'),'Need a longer plan to prove unfinished work');
+assert(resumed.every(r=>['reused','built'].includes(r.status)));
+const replay=await batch(plan,cache);
+assert(replay.every(r=>r.status==='reused'));
+const rebuilt=await batch(plan,clean);
+assert(rebuilt.every(r=>r.status==='built'));
+const keys=rows=>rows.map(r=>r.key);
+assert.deepEqual(keys(replay),keys(resumed));
+assert.deepEqual(keys(rebuilt),keys(resumed));
+assert.equal(new Set(keys(resumed)).size,resumed.length);
+for(const key of keys(resumed)){
+ const receipt=async root=>JSON.parse(await readFile(join(root,key,'receipt.json'),'utf8'));
+ const a=await receipt(cache),b=await receipt(clean);
+ assert.deepEqual(a,b,'Nondeterministic output '+key);
+ assert.equal(a.warnings,0,'Review GLB warnings for '+key);
+}
+await verifyInputs();
+const folders=(await readdir(cache,{withFileTypes:true})).filter(d=>d.isDirectory());
+assert.equal(folders.filter(d=>/^[a-f0-9]{64}$/.test(d.name)).length,resumed.length);
+const report={jobs:resumed.length,sources:sources.size,exit,verifiedFirst:first.key,
+ resumed:resumed.filter(r=>r.status==='reused').length,replayed:replay.length,
+ independent:rebuilt.length,staging:folders.filter(d=>d.name.startsWith('.staging-')).map(d=>d.name),
+ peakSampledRSS:Math.max(...resumed.concat(replay,rebuilt).map(r=>r.rss))};
+await writeFile(join(out,'recovery.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
+console.log('MAZAT RECOVERY VERIFIED',report);
diff --git a/tools/kinds/skin-stress.mjs b/tools/kinds/skin-stress.mjs
new file mode 100644
--- /dev/null
+++ b/tools/kinds/skin-stress.mjs
@@ -0,0 +1,46 @@
+import assert from 'node:assert/strict';
+import {mkdir,writeFile,readFile} from 'node:fs/promises';
+import {resolve,join} from 'node:path';
+import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
+import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
+import {packGlb,readGlb} from '../../src/kinds/structure/static-container.js';
+import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
+import {proposal} from '../../src/kinds/structure/production/architecture/skin/generator.js';
+import {batch} from './skin-buildings.mjs';
+import {readSource} from './skin-input.mjs';
+const base=resolve(process.argv[2]||'skin-stress'),out=join(base,'kits'),plan=join(base,'jobs.json');
+const count=Number(process.argv[3]||200);
+assert(Number.isInteger(count)&&count>=3&&count<=1000);
+await mkdir(base);
+const house=await buildArchitectureKit(selection('house','modern'),{legacy:false});
+const {doc,binary}=readGlb(house.files.get('current.glb'));
+const scene=doc.scenes[doc.scene??0];
+scene.nodes=[doc.nodes.push({children:scene.nodes})-1];
+const jobs=[];
+for(let i=0;i<count;i++){
+ const uid='test_'+i,source=uid+'.glb';
+ doc.nodes.at(-1).translation=[i*20,0,0];
+ await writeFile(join(base,source),packGlb(doc,[binary],binary.length));
+ const {bytes,dependencies}=await readSource(join(base,source));
+ const scan=await analyze(bytes),region=['colonial','craftsman','medieval_european'][i%3];
+ assert.equal(scan.suggestion.origin[0],20*i);
+ assert.equal(scan.suggestion.front,2);
+ const review={...proposal(scan,uid,region),owner:'Original MAZAT procedural architecture',
+  license:'CC0-1.0',replaceOpenings:true,approved:true};
+ jobs.push({source,dependencies,review});
+}
+const save=jobs=>writeFile(plan,JSON.stringify({version:1,jobs}));
+await save(jobs.slice(0,2));
+const first=await batch(plan,out);
+assert(first.every(r=>r.status==='built'));
+await save(jobs);
+const second=await batch(plan,out);
+assert.equal(second.filter(r=>r.status==='reused').length,2);
+assert.equal(second.filter(r=>r.status==='built').length,count-2);
+const again=await batch(plan,out);
+assert(again.every(r=>r.status==='reused'));
+assert.deepEqual(second.map(r=>r.key),again.map(r=>r.key));
+assert.equal(new Set(again.map(r=>r.key)).size,count);
+const receipt=JSON.parse(await readFile(join(out,again[0].key,'receipt.json'),'utf8'));
+console.log('PASS',count,'translated house sources. Resume and replay verified.',
+ 'Peak sampled RSS',Math.max(...[...first,...second,...again].map(r=>r.rss)),'first kit files',receipt.files.length);
diff --git a/tools/kinds/verify-skin.gd b/tools/kinds/verify-skin.gd
new file mode 100644
--- /dev/null
+++ b/tools/kinds/verify-skin.gd
@@ -0,0 +1,57 @@
+extends SceneTree
+const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
+const Toon=preload("res://addons/mazat_structures/apply_structure_toon.gd")
+const Walker=preload("res://addons/mazat_structures/town_walker.gd")
+var camera:=Camera3D.new()
+func _initialize()->void:call_deferred("run")
+func check(ok:bool,message:String)->bool:
+ if not ok:
+  push_error(message)
+  quit(1)
+ return ok
+func run()->void:
+ root.add_child(camera)
+ var prior:={}
+ for id in ["colonial","craftsman","medieval_european"]:
+  var path:String="res://models/"+id
+  var a:=Assembly.new()
+  root.add_child(a)
+  if not check(a.configure(path,"house_93",camera)==OK,id+" did not configure"):return
+  var bind:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(path+"/skin-binding.json"))
+  var actions:Array=bind.actions
+  if not check(actions.size()==1 and actions[0].action=="toggle","Entrance binding"):return
+  var world:Node3D=a.worlds.main
+  var door:String=""
+  for rec in bind.pieces:
+   if rec.logical==actions[0].logical:door=rec.runtime
+  if not check(world.mechanisms.by_piece.has(door),"Unbound door"):return
+  if not prior.is_empty():
+   if not check(a.restore_supported(prior)==ERR_INVALID_DATA,"Accepted changed structure"):return
+  var pose:Transform3D=world.pieces[door].transform
+  if not check(world.toggle_mechanism(door),"Toggle door"):return
+  for i in 150:await physics_frame
+  if not check(not world.pieces[door].transform.is_equal_approx(pose),"Stationary door"):return
+  var walker:=Walker.new()
+  walker.player_input=false
+  root.add_child(walker)
+  walker.global_position=Vector3(-3.1,0.45,-2.62)
+  walker.wish=Vector3(0,0,2)
+  for i in 360:
+   await physics_frame
+   if walker.global_position.z>2.52:break
+  if not check(walker.global_position.y>2.94 and walker.is_on_floor(),"Upper floor unreachable "+str(walker.global_position)):return
+  walker.free()
+  var saved:Dictionary=a.save_supported()
+  if not check(saved.get("ok",false),"Save failed"):return
+  a.free()
+  var fresh:=Assembly.new()
+  root.add_child(fresh)
+  if not check(fresh.configure(path,"house_93",camera)==OK,"Reopen failed"):return
+  var count:=Toon.apply(fresh,Color(0.38,0.38,0.45),0.42,0.025)
+  if not check(count>0 and fresh.restore_supported(saved)==OK,"Cosmetic restore"):return
+  if not check(not fresh.worlds.main.pieces[door].transform.is_equal_approx(pose),"Lost door state"):return
+  prior=saved
+  fresh.free()
+  print("PASS ",id," door, upper floor, save, toon surfaces ",count)
+ print("MAZAT SKINS VERIFIED")
+ quit(0)
diff --git a/tools/test-kinds/skin-actions.test.js b/tools/test-kinds/skin-actions.test.js
new file mode 100644
--- /dev/null
+++ b/tools/test-kinds/skin-actions.test.js
@@ -0,0 +1,31 @@
+import test from 'node:test';
+import assert from 'node:assert/strict';
+import {verifyInteractions,nextAction} from '../kinds/skin-interactions.mjs';
+import {digest} from '../../src/kinds/structure/production/architecture/skin/contract.js';
+const logical='home/base/front_door';
+const binding={version:1,kind:'mazat-skin-binding',pieces:[{logical}],actions:[{logical,action:'toggle'}],
+ revision:await digest({door:logical})};
+const input={version:2,revision:binding.revision,records:[{id:'entry',object:'front',logical,prompt:'Open or close',
+ trigger:{type:'RAYCAST',distance:2},states:['open','closed'],initial:'closed',actions:[{id:'hinge',kind:'toggle'}],
+ transitions:[{from:'closed',input:'use',to:'open',action:'hinge'},{from:'open',input:'use',to:'closed',action:'hinge'}]}]};
+test('all five triggers validate and serialize without scene mutation',()=>{
+ for(const trigger of [{type:'BOX',size:[1,2,1],center:[0,1,0]},
+  {type:'ORIENTED_BOX',size:[1,2,1],center:[0,1,0],rotation:[0,0,0,1]},
+  {type:'PROXIMITY',radius:2},{type:'RAYCAST',distance:2},{type:'MANUAL'}]){
+  const data=structuredClone(input);data.records[0].trigger=trigger;
+  const copy=JSON.parse(JSON.stringify(data));
+  const verified=verifyInteractions(data,binding);
+  assert.deepEqual(data,copy);assert.deepEqual(verified,copy);
+  assert.equal(nextAction(verified,'entry','closed','use').to,'open');
+  assert.equal(nextAction(verified,'entry','locked','use'),null);
+ }
+});
+test('invalid transitions, dimensions, references and unsupported commands fail',()=>{
+ for(const change of [r=>r.trigger.distance=-1,r=>r.logical='missing',r=>r.transitions.pop()&&r.transitions.pop(),
+  r=>r.states.push('lost'),r=>r.actions.push(r.actions[0]),r=>r.actions[0].kind='eval',
+  r=>r.transitions[0].to='unknown',r=>r.transitions[0].action='unknown',r=>r.transitions.push(r.transitions[0]),
+  r=>r.trigger={type:'ORIENTED_BOX',size:[1,1,1],center:[0,0,0],rotation:[0,0,0,0]}]){
+  const copy=structuredClone(input);change(copy.records[0]);assert.throws(()=>verifyInteractions(copy,binding));
+ }
+ assert.throws(()=>verifyInteractions(input,{...binding,revision:'changed'}));
+});
diff --git a/tools/test-kinds/skin.test.js b/tools/test-kinds/skin.test.js
new file mode 100644
--- /dev/null
+++ b/tools/test-kinds/skin.test.js
@@ -0,0 +1,148 @@
+import test from 'node:test';
+import assert from 'node:assert/strict';
+import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
+import {join} from 'node:path';
+import {tmpdir} from 'node:os';
+import {readGlb,packGlb} from '../../src/kinds/structure/static-container.js';
+import {loadStandaloneMesh} from '../../src/kinds/structure/production/authored-room.js';
+import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
+import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
+import {ArchitectureMechanisms} from '../../src/kinds/structure/production/architecture/mechanisms.js';
+import {regionalLoader} from '../../src/kinds/structure/production/architecture/region-runtime.js';
+import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
+import {generate,proposal,compile} from '../../src/kinds/structure/production/architecture/skin/generator.js';
+import {ordered,dispatch,committedBatch} from '../../src/kinds/structure/production/architecture/skin/contract.js';
+import {profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
+import {assignLots,lotKey} from '../../src/kinds/structure/production/architecture/skin/lots.js';
+import {townModel,townTile,loadTown} from '../../src/kinds/structure/production/architecture/town.js';
+import {readSource} from '../kinds/skin-input.mjs';
+import {batch} from '../kinds/skin-buildings.mjs';
+const stock=await buildArchitectureKit(selection('house','modern'),{legacy:false});
+const bytes=stock.files.get('current.glb'),scan=await analyze(bytes);
+const review=region=>({...proposal(scan,'house_93',region),owner:'Original MAZAT procedural architecture',
+ license:'CC0-1.0',approved:true,replaceOpenings:true});
+function change(fn){
+ const {doc,binary}=readGlb(bytes);fn(doc);return packGlb(doc,[binary],binary.length);
+}
+async function temp(t){
+ const d=await mkdtemp(join(tmpdir(),'mazat-skin-'));
+ t.after(()=>rm(d,{recursive:true,force:true}));return d;
+}
+test('standalone remains bounded while intake understands the 93-piece scene',async()=>{
+ await assert.rejects(loadStandaloneMesh(bytes),/triangle budget/);
+ assert.equal(stock.rows.length,93);assert.equal(scan.triangles,4916);
+ assert.deepEqual(scan.suggestion.outline,[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]]);
+ assert.equal(scan.suggestion.front,2);assert.equal(scan.suggestion.floors,2);
+ assert.equal(scan.confidence.openings,'review');
+ assert(scan.notes.some(x=>x.includes('Dominant base')));
+ const moved=await analyze(change(d=>{
+  const scene=d.scenes[0];scene.nodes=[d.nodes.push({children:scene.nodes,translation:[8,2,1],scale:[-1,1,1]})-1];
+ }));
+ assert.deepEqual(moved.suggestion.origin,[8,2,1]);assert(moved.source.nodes[0].mirrored);
+});
+test('invalid inputs, unapproved work and stale reviews stop before compilation',async()=>{
+ await assert.rejects(analyze(bytes.slice(1)),/GLB/);
+ await assert.rejects(analyze(change(d=>d.nodes[0].skin=0)),/rigged/);
+ await assert.rejects(analyze(change(d=>d.nodes[0].children=[0])),/repeated/);
+ await assert.rejects(analyze(change(d=>d.meshes[0].primitives[0].targets=[{}])),/bake/);
+ await assert.rejects(generate(scan,proposal(scan,'unit_a','colonial')),/Review footprint/);
+ await assert.rejects(generate(scan,{...review('colonial'),sourceHash:'wrong'}),/Stale/);
+ await assert.rejects(generate(scan,{...review('colonial'),front:200}),/Front/);
+});
+test('regional profiles compile into bounded live kits, with a separate medieval prototype',async()=>{
+ assert.equal(new Set(profileIds).size,37);
+ const hashes=new Set();
+ for(const id of profileIds){
+  const {kit,map}=await generate(scan,review(id));
+  assert(kit.rows.length<=96&&kit.triangles[0]<=20000,id);
+  assert.equal(map.actions.length,1,id);
+  assert(kit.rows.some(r=>r.id.endsWith('_flight0')),id);
+  assert(kit.rows.some(r=>r.id.endsWith('_entrance_ramp')),id);
+  assert.equal(kit.asset.license.license,'LicenseRef-ReviewInputs');
+  const model=k=>readGlb(kit.files.get(k)).doc.materials.map(m=>m.pbrMetallicRoughness.baseColorFactor);
+  assert.deepEqual(model('preview.glb'),model('current.glb'),id);
+  hashes.add(kit.manifest.current.sha256);
+ }
+ assert.equal(hashes.size,37);
+});
+test('same review yields same GLB. Presentation leaves identities and doors intact',async()=>{
+ const {kit,map}=await generate(scan,review('colonial'));
+ const other=await generate(scan,review('colonial'));
+ assert.deepEqual(kit.files.get('current.glb'),other.kit.files.get('current.glb'));
+ assert.equal(map.revision,other.map.revision);
+ assert.notEqual(map.revision,(await generate(scan,review('craftsman'))).map.revision);
+ kit.skinPreview=true;
+ const {room}=await regionalLoader(kit)();
+ try{
+  const meshes=new Map(room.group.children.map(m=>[m.name,m]));
+  const mechanisms=new ArchitectureMechanisms(kit.manifest.mechanisms,meshes);
+  const {logical}=map.actions[0],piece=map.pieces.find(r=>r.logical===logical);
+  const health=new Map([[piece.runtime,100]]),worlds=new Map([['main',{mechanisms,health}]]);
+  const press=(revision,clear)=>dispatch(map,revision,worlds,logical,()=>clear);
+  assert(!press('stale',true));assert(!press(map.revision,false));
+  assert(press(map.revision,true));assert(!press(map.revision,true));
+  assert(!dispatch({...map,actions:map.actions.concat(map.actions)},map.revision,worlds,logical,()=>true));
+  assert.equal(committedBatch(map,map.revision,[{logical,health:50,maximum:100}])[0].normalizedHealth,.5);
+  assert.throws(()=>committedBatch(map,map.revision,[{logical,health:NaN,maximum:100}]));
+ }finally{room.dispose()}
+});
+test('placement reorder is stable. New slots keep logical IDs. Reject cycles and duplicates',async()=>{
+ const entry=(uid,x)=>({...selection('slab'),uid,position:[x,0,0],rotation:0});
+ const a=entry('east',10),b=entry('west',0);
+ const first=await compile([a,b]),second=await compile([b,a]);
+ assert.deepEqual(first.map,second.map);
+ const third=await compile([entry('annex',20),b,a]);
+ for(const p of first.map.pieces)assert(third.map.pieces.some(q=>q.logical===p.logical&&q.runtime!==p.runtime));
+ assert.throws(()=>ordered([a,a]),/duplicate/);
+ assert.throws(()=>ordered([{...a,parents:['west']},{...b,parents:['east']}]),/cyclic/);
+ assert.deepEqual(ordered([{...a,parents:['west']},b])[1].supports,[0]);
+});
+test('mapped lots are immutable and stale approvals are refused',async()=>{
+ const id='niagara_on_the_lake',m=townModel(id,await loadTown(id),1);
+ const h=m.houses.find(h=>h.options.floors===1&&h.outline.length===4&&h.kind!=='shed');
+ const job={key:lotKey(h),outline:h.outline,uid:'east',region:'colonial',approved:true,seed:1};
+ const other=assignLots(m,[job]);assert(!h.skinEntry);
+ const tile=townTile(other,...h.c.map(x=>Math.floor(x/64)));
+ assert(tile.entries.some(e=>e.uid==='east'));
+ assert.throws(()=>assignLots(m,[{...job,outline:[]}]),/changed/);
+ assert.throws(()=>assignLots(m,[job,job]),/unapproved/);
+});
+test('external glTF is local, repacks and rejects traversal',async t=>{
+ const d=await temp(t),p=join(d,'model.gltf'),{doc,binary}=readGlb(bytes);
+ doc.buffers[0].uri='mesh.bin';await writeFile(join(d,'mesh.bin'),binary);
+ await writeFile(p,JSON.stringify(doc));
+ assert.equal((await analyze((await readSource(p)).bytes)).triangles,4916);
+ doc.buffers[0].uri='../missing.bin';await writeFile(p,JSON.stringify(doc));
+ await assert.rejects(readSource(p));
+});
+test('batch retains original and good outputs, resumes, rejects bad cache and stale sources',async t=>{
+ const d=await temp(t),source='house.glb',path=join(d,source),out=join(d,'out'),plan=join(d,'plan.json');
+ await writeFile(path,bytes);const {dependencies}=await readSource(path);
+ const job={source,dependencies,review:review('colonial')};
+ await writeFile(plan,JSON.stringify({version:1,jobs:[job,job,{...job,review:{...review('craftsman'),approved:false}}]}));
+ const a=await batch(plan,out);assert.deepEqual(a.map(r=>r.status),['built','failed','failed']);
+ assert.deepEqual(new Uint8Array(await readFile(path)),bytes);
+ assert.equal((await batch(plan,out))[0].status,'reused');
+ await writeFile(join(out,a[0].key,'skin.json'),'corrupt');
+ assert.match((await batch(plan,out))[0].message,/damaged/);
+ await writeFile(path,change(d=>d.asset.generator='changed'));
+ assert.match((await batch(plan,out))[0].message,/Source changed/);
+});
+test('export-town CLI writes stable bindings for an explicitly approved lot',async t=>{
+ const {execFile}=await import('node:child_process');
+ const {promisify}=await import('node:util');
+ const {fileURLToPath}=await import('node:url');
+ const dir=await temp(t),output=join(dir,'demo'),path=join(dir,'approved.json');
+ const id='niagara_on_the_lake',m=townModel(id,await loadTown(id),1);
+ const h=m.houses.find(h=>h.options.floors===1&&h.outline.length===4&&h.kind!=='shed');
+ const [x,z]=h.c.map(n=>Math.floor(n/64)),area=[x,z,x,z].join(',');
+ await writeFile(path,JSON.stringify([{key:lotKey(h),uid:'lot_first',outline:h.outline,approved:true,
+  region:'colonial',seed:h.options.seed}]));
+ await promisify(execFile)(process.execPath,[fileURLToPath(new URL('../kinds/export-town.mjs',import.meta.url)),
+  id,output,'--area',area,'--lots',path]);
+ const base=join(output,'town','tiles','t_'+x+'_'+z);
+ const meta=JSON.parse(await readFile(join(base,'tile.json')));
+ assert(meta.bindings.length>0);
+ assert(meta.bindings.every(b=>b.logical.startsWith('lot_first/base/')));
+ assert.equal(new Set(meta.bindings.map(b=>b.logical)).size,meta.bindings.length);
+});
```
