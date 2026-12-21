# V36 — modular architectural wall library

## Assets

216 original assemblies = 8 material families × 3 finishes × 3 sizes × 3 forms.
927 independently destructible modules. All dimensions are meters, +Y up,
front +Z, floor-level origin at the center of the assembly. Dimensions:
compact 2.4 × 2.7, standard 3.6 × 3, wide 4.8 × 3.6 (width × height).
Doorway and window variants have actual open space; no collision volume spans
the opening. Material-family nominal thickness differs from 45 mm to 320 mm;
ribbed steel extends slightly beyond nominal depth and glass frames are thicker
than the panes. Values are art/gameplay dimensions, not building specifications.

| Family | Finishes | Nominal thickness |
|---|---|---:|
| Brick | Red running bond, cream Flemish bond, charcoal clinker | 0.22 m |
| Concrete | Board-formed, smooth cast, precast panels | 0.24 m |
| Drywall | Painted white, sage partition, raw gypsum board | 0.12 m |
| Stone | Limestone ashlar, coursed slate, granite block | 0.32 m |
| Timber | Cedar shiplap, white clapboard, oak board-and-batten | 0.18 m |
| Steel | Galvanized ribbed, industrial blue, weathered plate | 0.09 m |
| Glass | Clear curtain, smoked bronze, blue reflective | 0.045 m |
| Reinforced concrete | Industrial cast, heavy formwork, architectural white | 0.30 m |

The meshes are intentionally low-poly stylized architectural surfaces built
from indexed, UV-mapped, closed geometry and embedded PBR color/roughness/
metalness materials. They are not photogrammetry, scan textures or a detailed
structural-engineering model. Masonry seams are material regions, not one rigid
body per brick. Reinforced concrete uses an effective composite gameplay model
with higher health; individual internal rebars are not simulated. Drywall has
its own low-health game material mapped to the brittle solver; no separate
gypsum/paper layer. Glass uses translucent tinted panes and independent steel
frame members. Steel ribs have a real small cross-section profile.

## Files and usage

At archive root, `generated-walls/index.json` indexes every variant. Each
directory contains:
- `current.glb`: fully assembled LOD0 with stable individual piece roots;
- `lod1.glb`, `lod2.glb`: render-only reduced polygon versions;
- `manifest.json`, `support.json`: runtime source state, health, explicit
  load paths and contact-based fire adjacency, bound to the source GLB hash;
- `asset.json`: material, triangle, dimensions and collision metadata;
- `states/<sha>.glb`: intact module, darkened damaged module and a four-chunk
  **legacy compatibility fallback**. Actual browser/Godot destruction uses
  intact/damaged closed mesh as input and cuts at impact while running. No
  Blender-baked fractures are used by the live runtime.

All generated geometry and materials are original CC0-1.0. No external assets
or textures were added. Code follows the existing MAZAT project license.
`wall-gallery/Wall_Style_Gallery.blend` contains 24 editable finish samples;
the PNG is a Workbench art preview (does not display actual glass transparency).
`tools/blender/walls/import_wall.py` imports a selected GLB into a new BLEND.
`tools/blender/walls/build_gallery.py` regenerates the editable gallery.
Never apply Blender fracture modifiers to the live source; preserve closed
mesh topology, unit scale, stable IDs and hashes.

## Browser

Open Structures → Architectural wall library. Select material, finish, size,
opening; Preview wall destruction or Export selected wall kit. Shift-click
the desired module in live lab. Use Impact, Heat, Cool, Wave or Repair mode.
Steel/strong walls need repeated impacts. A missing window/doorway is an actual
opening, not a hidden blocking collider. Export ZIP contains the selected
asset kit, and the complete archive contains native runtime/addons.

Runtime generation (without requiring the static wall library to be served):
```js
import {buildWallKit} from './src/kinds/structure/production/wall-kit.js';
import {loadWallPreview} from './src/kinds/structure/production/wall-preview.js';
const kit = await buildWallKit({family:'brick', style:'red_running', size:'standard', form:'window'});
const source = await loadWallPreview(kit);
// Existing ProductionSession: each room/world owns a wall assembly.
// Offsets can place different assemblies in proximity; the shared wave and
// secondary contact director already span the session's active worlds.
await session.addRoom('wall_a', [0,0,0], source);
```
The existing lab permits up to four active rooms/worlds; a city-scale host
should stream regions and combine grid placement with its own persistent world
IDs rather than make each wall a permanently active preview room. The wall
selector is a dedicated preview/export tool, not yet a new tile type in the
legacy single-kit grid picker.

Regenerate the entire library from the integrated project:
```sh
node tools/kinds/production/build-walls.mjs output-walls
node tools/kinds/production/validate-walls.mjs output-walls
node --test tools/test-kinds/walls.test.js
node tools/kinds/production/benchmark-walls.mjs desktop 3600
node tools/kinds/production/benchmark-walls.mjs integrated 3600
```
Generator refuses an existing output directory. A second CLI argument filters
variant IDs for a small selection. The original upstream asset catalog and its
lockfile are unchanged; procedural wall exports live outside it intentionally.

## Godot

Open `deployment/engines/godot/project.godot`, run `wall_gallery.tscn`
(24 standard-size examples with all families and forms). Select a variant,
click to interact, wheel to zoom. For all 216 variants, copy chosen whole
folders into the host project's res://walls or another dedicated folder,
preserving paths. Native production_world.gd:
```gdscript
var w = preload("res://addons/mazat_structures/production_world.gd").new()
add_child(w)
var result = w.configure_supported("res://walls/brick-red_running-standard-solid/manifest.json",
    "res://walls/brick-red_running-standard-solid/support.json", true)
if result != OK:
    push_error("Wall load failed: " + error_string(result))
```
The final argument enables raw GLB loading for development. Runtime snapshot
GLTFDocument disables per-surface compression to preserve shared closed mesh
boundaries. For imported PackedScenes in exported games, after the editor's
first import, run the included helper on a **dedicated wall directory**:
```sh
godot --headless --path PROJECT --script addons/mazat_structures/prepare_wall_imports.gd -- res://walls
godot --headless --path PROJECT --editor --import
```
This changes only GLB import sidecars: disables vertex compression and
redundant importer-generated LODs. Keep JSON in the export filter. Verify
with `verify_walls.gd` when the 24 demo fixtures exist at res://walls.

`wall_lod_controller.gd` can be attached to the host world via its
`setup(world, camera, folder)` method. It reserves render layer 20 on
the supplied camera, swaps canonical mesh visibility via render layers,
leaves colliders and worker snapshots unchanged, and restores near rendering
on damage. Imported LOD GLBs are render-only; never fracture proxy geometry.
Existing Godot physics is separately simulated from the browser. Unity and
Unreal retain their committed-state bridges and can import the same GLBs;
native fracture implementation for those engines is not included or compiled.

## Optimization

The asset inventory has maximum 2,224 / 432 / 132 triangles per assembly
at LOD0 / LOD1 / LOD2. Browser and Godot select lower detail automatically
under distance and frame-budget pressure, with hysteresis, without replacing
the authoritative source. Generated browser walls use per-module cheap
cuboid colliders until deformed; deformed geometry replaces collision
through the existing bounded deformation system. Native static collision
uses the provided boxes, deformed collision and debris hulls use prior
physics systems. Corrugated steel box colliders conservatively cover ribs.
LOD proxies do not have colliders. Existing adaptive debris budgets,
multithreaded fracture, GPU dispatch for eligible larger meshes, material
FX/audio and cross-structure shockwaves continue to apply. Small wall modules
typically use the CPU worker path, avoiding GPU dispatch cost. No material
changes or cut geometry are baked in Blender.

See validation/walls/RESULTS.md for actual test measurements and remaining
hardware verification. A 60 FPS target is not a machine-independent guarantee.
