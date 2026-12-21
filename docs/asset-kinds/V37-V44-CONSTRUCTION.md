# V37–V44 | Modular architecture and destruction integration

## Deliverables

The original V1–V36 cumulative implementation kit remains in this archive.
The new original CC0 construction library is at `generated-construction/`.
Each directory is a standalone portable static GLB kit, not an external dependency.

| Category | Base types | Variants |
| --- | ---: | ---: |
| V37 structural components | 30 | 810 |
| V38 exterior architecture | 18 | 486 |
| V39 interior architecture | 16 | 432 |
| V40 infrastructure | 13 | 351 |
| V41 decorative architecture | 12 | 324 |
| V42 building prefabs | 18 | 162 |
| Total | 107 | 2,565 |

89 components × nine artistic palettes × three sizes; 18 building archetypes ×
nine palettes at their standard size. 252 palette/material/finish data presets.
The 216 V36 wall configurations are separate and remain available.

V42 prefabs have actual doorway openings, structural columns, roofs, split slabs
and stairwell openings for multistorey examples, basic interior partitions and
limited fixture geometry. The city-block type contains four independent lots,
with intervening streets and independently rooted support graphs. Default tower
is a compact three-storey example; the editor accepts up to four floors subject
to the 96-module live world cap.

**Art scope:** original low-poly, stylized modular solid geometry with flat or
patterned surface regions and PBR colors. Nine themes mostly vary palette, with
select building trim/structural material variation; they are not nine hand-sculpted
historically accurate architecture sets. The hip roof is an approximate gable-plus-
hip framework, curved components are segmented, and complex fixtures are
simplified. Buildings are playable-scale construction shells, not complete
fully decorated levels. Doors, garage doors, elevators and escalators are separate
destructible geometry, not fully rigged/animated mechanisms; the earlier gameplay
demo remains a separate integration. No claim of physical engineering simulation.

## File layout

- `generated-construction/index.json`: complete searchable asset inventory.
- `generated-construction/materials.json`: 252 original palettes (natural/painted).
  The editor supports style and material selection; painted finish records are
  available as data for downstream customization, not a separate packaged mesh set.
- Per kit: `current.glb` (canonical source), `lod1.glb`, `lod2.glb`, `manifest.json`,
  `support.json`, `asset.json`, content-addressed `states/*.glb`.
- `construction-gallery/`: editable Blender collection gallery and illustrative
  renders of actual delivered geometry (workbench does not render transparent
  glass like a final PBR renderer).
- `src/kinds/structure/production/architecture/{catalog,plan,building,mesh,kit,studio}.js`:
  real procedural plans, indexed geometry, support metadata, kit exporter, editor.
- `tools/kinds/production/build-architecture.mjs`: deterministic generation into
  a NEW output directory. Optional substring limits selection.
- `tools/kinds/production/validate-architecture.mjs`: full strict GLTF validation
  and load/closure verification of all three LODs.
- `tools/kinds/production/install-construction.mjs`: verified selective copy
  into a NEW folder. Never modifies original asset source or destination.
- `tools/kinds/production/benchmark-architecture.mjs`: CPU collision/debris
  benchmark; optional final argument `adaptive` exercises pressure policy.
- `tools/test-kinds/architecture.test.js`: runtime, topology, support, actual
  worker impact, multiworld shockwave, GPU instance-batch and global cap tests.

## Browser/editor (V43)

Open `deployment/project` after following the catalog hydration instructions in
`deployment/README.md`, or run the prebuilt application. Structures →
Architectural construction library. Pick type/style/material/size; building
controls allow width, depth, floors and roof. Placement coordinates snap to
0.5 m and 90° rotations. Add/update/remove placements; click a placement on the
top-down plan and drag; click empty space to set X/Z. Level field controls current
plan floor. Undo/redo and JSON prefab save/open are implemented. Preview the
selected or assembled kit in the production live lab, or export standalone GLB
and complete kit ZIP. Structural load readout lists highest gameplay load ratios.
The editor is a planar placement tool rather than a full CAD/3D building modeler;
it does not have automatic arbitrary freehand wall drawing or graphical
room-layout editing. V36 walls have a separate selector. To combine walls and
architectural assets in a game, use runtime region loading and host placement.
Custom composite support uses prior-placement contact approximation, not an
engineering solver. Static GLB export already uses meters and applied-scale
closed modules; Blender can import any GLB and export FBX with its supported
format workflow.

## Destruction, LOD and runtime (V44)

Use canonical LOD0 geometry for actual impact-point live cuts. All architecture
modules have explicit gameplay materials, bounded symmetric thermal edges,
health, support dependencies, per-module box/surface collision metadata and
the existing deformation, cracking, fire, secondary impact, shockwave, worker,
debris pool and effects systems. Content-addressed legacy fractured states are
only coarse fallback pieces for legacy host compatibility; they are not used
to produce live arbitrary impact-point fractures. Round modules use sealed
polygonal surfaces/trimesh collision. Most other modules are closed rectangular
solids with indexed seams; rotated members keep their local collider transform.

Browser render-only LOD uses original geometry identity for raycasting and
collisions; repeated identical far/mid geometry uses GPU InstancedMesh batches.
A changed/broken module is removed from the render batch immediately before
rendering; canonical geometry is never cut at lower LOD. Existing worker/GPU
classifier fallback and pooled debris remain in use. Global active physical
debris cap now scales across authored rooms instead of giving each room a full
independent allowance; rank-based demotion remains amortized. Near direct hits
use actual mesh cuts; under heavy destruction the existing governor approximates
distant debris and throttles physical promotions. Real GPU dispatch requires
supported hardware. Room cap: 96 modules and 20,000 source triangles; session
cap: four active/persisted regions in the supplied browser preview. Host games
must partition entire cities into streamed regions rather than loading the
entire asset inventory into one live world. No 60-FPS guarantee.

## Godot handoff

Open `deployment/engines/godot/construction_gallery.tscn` for 22 actual native
fixture kits including the city block. `verify_construction.gd` runs real queued
fractures including round geometry. Import any additional kit by copying its
folder into a Godot project with the included `addons/mazat_structures` runtime;
configure `production_world.gd` with manifest/support paths. The gallery expects
`res://construction/index.json`; the selective copy tool can create a replacement
NEW construction directory containing a larger index, after backing up the
bundled gallery directory. Use
`godot --headless --path PROJECT --script addons/mazat_structures/prepare_wall_imports.gd -- res://construction`
after import and reimport; this preserves exact shared surface vertices and
disables auto-generated render LODs. `wall_lod_controller.gd` uses provided
render-only LODs. Native and browser share the event contracts and gameplay
material mapping, but engines need not produce identical physics trajectories.
Unity/Unreal remain bridge sources, not native fracture implementations.

## IDE workflow

Use root `AGENTS.md`, `AGENT_TASK.md`, deployment README and test evidence.
The full integrated source snapshot and compiled browser build are provided.
Existing repo integration uses the cumulative hash-verified installer; original
upstream asset library is pinned and hydrated exactly, not duplicated in ZIP.
New construction GLBs and wall GLBs are included. No repository push.
