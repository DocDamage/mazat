> **Current revision:** The complete-kit physics and mixed-scene implementation supersedes the historical integration commands, stress results and manual adapter wiring below. See the current PHYSICS_MIXED_SCENE_REVISION.md in docs/creatures (installed) or docs (kit).

# MAZAT Asset Kinds V8 — repository-audited implementation plan

Target: DocDamage/mazat, feature/lighting-vfx-motion. Proposed branch: feature/asset-kinds-v8. User goal: extend today's character creator into one asset pipeline for avatars, structures and the already-designed mounts/pets, without breaking any prior character customization, animations, V6 equipment collision or V7 universal physics. The submitted Asset Kinds Plan is the starting brief; this revised version deliberately retains its original as a separate file. **Do not merge into main; do not publish private projects.**

## 0. What I actually inspected

Read 29 branch files through GitHub, including package.json, AGENTS.md, src/catalog.js, avatar.js, editor.js, preview.js, playback.js, projects.js, state/assets.js, the engine kit/panel/Godot integration, rendering/provenance/export profiles, tools/create.mjs, batch.mjs, mcp.js, library-lock/check-library, workshop server, site/prepare/check, templates and existing export tests. The exact fetched blob hashes (not a fabricated checkout commit) are included in docs/audited-blob-shas.json. Source branch link: https://github.com/DocDamage/mazat/tree/feature/lighting-vfx-motion. The plan is based on the branch at audit time, not an assumption that earlier reference kits were merged.

| Existing branch interface | Consequence for implementation |
|---|---|
| package.json: version 1.0.2; three ^0.180.0, @pixiv/three-vrm ^3.5.4, fflate, zod, gltf-validator already present | No new JS dependency is necessary for the reference implementation. Use existing validator, do not add a duplicate. |
| catalog.js validate(p, lib), project() legacy version 1, compose.js compose(recipe, lib, load) | Leave avatar recipes, normalization and composition untouched. Legacy .avatar.json is recognized by version/base/name. No schemaVersion injection. |
| avatar.js readGlb(bytes), packGlb(doc,chunks,length), readAvatar and packAvatar | Reuse generic functions in place. Moving them is unnecessary and risks changing byte output. Static structure merger never receives skinned/animated assets. |
| exporting/profiles.js glbProfile exports plain GLB with extras.humanoid and extras.vrmLicense, no VRM extension | Recognize existing exported avatar GLB without rewriting or pretending it can be edited as a VRM. Existing plain GLB bytes remain identical. |
| editor.js openProject calls avatar normalization, validate and viewer.shade; openFile/save/packed are avatar-only | Add separate modal Structure Studio routed before the avatar openProject path. No replacing active avatar or its dirty draft, animation state, preview, body or mesh. |
| projects.js uses IndexedDB AnimeAvatarStudio v2, character rows and asset-detached drafts with sweep | Do not bump DB or mix structure recipes into avatar-only recents/home. First version saves project files directly. Separate kind-aware persistence comes after genuine browser migration tests. |
| preview.js + playback.js are modified by V7 installer; creature runtime files absent from actual branch | Install V7 first or verify it already exists, then V8. V7 physics remains global for all animations, not specific to new clips or mounts. V8 code does not patch preview/playback. |
| integration/kit.js creates VRM model list, reference PNGs, VRM add-ons, VRM-only Godot/Unity/Unreal installers | Retain API for avatars; structures export separate asset manifest and native Godot scripts. Existing VRM manifest version/layout untouched. No pretend combined engine installer. |
| integration/godot.gd extensions explicitly accept VRMC_vrm; current target metadata Godot 4.6 · Forward+, Unreal 5.9, Unity 6 URP | Do not modify these plugins or claim exact project target 4.7.2 support without retest. Structure runtime uses native Godot Node3D/StaticBody3D/RigidBody3D. |
| exporting/provenance.js provenance expects VRMC_vrm.meta | Do not call it on structures or creatures. Preserve kind-specific source license records and content hashes in manifest; no license laundering. |
| render/palettes.js texture color transforms, dyes.js PNG transforms, cel.js avatar shade behavior | Color swatches can be unified later, but don't treat texture processing as a structure palette validator or assert identical MToon appearance. |
| library-lock.mjs hashes complete inventory grouped by first folder; check-library.mjs walks entire tree | Existing lock already covers structures/ and creatures/; add semantic references/hash checks for structures, retain all avatar checks. Only regenerate lock after intentional reviewed assets. |
| site/prepare.mjs copies public/library to hosted site but hardcodes desktop CLI source allowlist; site/check.mjs validates deployment and ZIP privacy | Add new CLI/engine modules to desktop allowlist. Protect .structure.json and .creature-project.json as private, like .avatar.json. Allow V7 .creature.json *asset sidecars*, not user projects, in library. |
| tools/mcp.js uses anime-avatar-api name and server.tool with Zod; workshop separately handles avatar editor state | Keep name and existing tool names for clients. Register new structure tools additively, don't rename server or auto-publish agent projects. Workshop routing is later. |

Source AGENTS.md: use project skills for VRM/engine imports, keep complete public library, keep recent characters/personal projects/source VRMs/credentials/exports outside Git and deployed build. Run npm ci, npm test and npm run build. Do not open PRs.

## 1. Architecture and scope

Three asset kinds, shared routing/library/provenance conventions, independent data/runtime ownership.

- Avatar: existing .avatar.json (version 1), VRM as native output, existing plain GLB profile is export-only. Existing character creator continues to use Sculpt, PS2 and Chibi and all morphs, wings, hair/armor, animation and V7 ragdoll path. No moving of core avatar functions in the first merge.
- Structure: .structure.json, schemaVersion 1 + pinned kitRevision; GLB of current state + separate destructible runtime package (manifest + state GLBs + native physics).
- Creature: current V7 .creature.json is the asset manifest sidecar. New .creature-project.json is a small envelope pinned to catalog SHA. Preserve all existing GLB bytes, skins, sockets, clip names, bindings, V7 collision/equipment and ragdoll, capabilities, pet/mount controls. Existing V7 asset GLBs often have no new kind tag; when loaded as verified catalog pair the manifest is authoritative. Unknown plain GLB enters explicit import/classification, not automatically structure or creature.
- Later add prop, vehicle, terrain, foliage, modular room, VFX, audio through their own schemas and types once these three work. No empty registry stub advertised as implemented.

The registry is intentionally narrow: detect, descriptor and existing-API adapters. Semantic validation remains the responsibility of each kind. Don't force all kinds into a universal build signature which silently erases skins or extensions. Structure static merge accepts a deliberately limited self-contained, plain glTF 2.0 subset (no animated/skinned/morph/extended or sparse accessor sources, no nonunit scale/matrix); unsupported input is rejected and sent to its appropriate authoring pipeline. Avatar/creature exports bypass it.

## 2. First release: preserve baseline

Record real project commit, dependencies/lockfile, deployed library hash, browser versions. Work on a locally clean branch and save a private backup of user recipes. Commands from repo:
    git status --short
    git switch feature/lighting-vfx-motion
    git switch -c feature/asset-kinds-v8
    npm ci
    npm test
    npm run library:check
    npm run build

The supplied tools/kinds/golden-avatars.mjs matches existing compose/glbProfile signatures. Copy this single tool into tools/kinds before changing any modules, record the built-in template x three build-style deterministic hashes to a private path, and verify twice to catch pre-existing nondeterminism:
    node tools/kinds/golden-avatars.mjs record /private/mazat-v8-golden.json
    node tools/kinds/golden-avatars.mjs verify /private/mazat-v8-golden.json
No renderer thumbnail is included in these deterministic composition hashes; pin Node and lockfile. Also manually test editor export with thumbnail and compare semantic metadata, mesh, materials, animations, export options. Do NOT regenerate golden hashes after a regression. Existing tools/test-exports.mjs already checks glTF validation, skins, animations, binary equality and transferred VRM license. Keep it unchanged.

Install V7 from previously delivered archive first; run its dry-run, apply and test instructions. Fresh branch V7 kits must install both code and approved creature GLBs/manifests via the V7 asset installer (not this structure installer). If branch already has customized V7 source, reconcile differences manually; do not force overwrite. V7 strict mesh visual/penetration gates remain pending; do not mark them passed.

## 3. V8 installation (actual executable installer)

Unzip the V8 add-on beside the working repo, not over the repository. The new guarded installer validates target package, preflights all changes, refuses a differing file, and does not touch preview.js, playback.js, avatar.js, catalog.js, compose.js, projects.js, engine avatar plugins or V7 files.

    node /path/to/asset-kinds-v8/tools/kinds/install-kinds.mjs /path/to/mazat --library --studio --mcp --desktop
    # Review proposed changes and Git status, then:
    node /path/to/asset-kinds-v8/tools/kinds/install-kinds.mjs /path/to/mazat --library --studio --mcp --desktop --apply
    node /path/to/asset-kinds-v8/tools/kinds/install-kinds.mjs /path/to/mazat --library --studio --mcp --desktop
    # Last run should list zero changes and zero additions.

Flags: --library installs the 18 starter state GLBs/index into public/library/structures; --studio adds a scoped dialog button and .structure.json open route in editor.js; --mcp adds existing server-compatible tools; --desktop extends actual site/prepare.mjs explicit source allowlist and site/check privacy guard. Start with code and --library, test, then add optional flags progressively. The installer copies new modules; if rerun after local edits, it refuses to overwrite them, by design.

    node tools/library-lock.mjs --update
    # inspect only expected structures (and previously intentionally added creatures) hash changes
    git diff -- tools/library-lock.json
    npm run library:check
    npm run test:kinds
    npm run test:creatures
    npm test
    npm run build
    node tools/kinds/golden-avatars.mjs verify /private/mazat-v8-golden.json

Full branch dependency install and original avatar library/build are release gates: the reference session had connector source files and generated V7/V8 assets, not complete branch assets, so only subset fixture integration was executed here.

## 4. Structure project and placement contract

The original plan's x/level/z cell rule did not distinguish edges, vertices and planar slabs; reverse-oriented walls could occupy the same physical edge. Revised placement uses integer lattice vertices with width/height 2 m/3 m, Y-up, +Z exterior, quaternion yaw around Y. A wall's local origin is bottom-center. Its instance cell identifies the *edge start vertex*: yaw turns local +X, then move half-cell to the center. A pillar origin is its exact corner; floor/roof center offsets +0.5 cells in X/Z and plane slot keys prevent same-plane duplicates. Rotation 90 sends local +X toward -Z. A door/window occupies the SAME edge slot as a solid wall. Distinct perpendicular edges and vertical levels are legal. Floor bottom/top are consistent: floor slab at level extends downward .22 m; roof at upper level extends upward .24 m.

    {
      "kind":"structure","schemaVersion":1,"name":"Corner Shop",
      "kit":"starter_kit","kitRevision":"<64-hex exact SHA from installed catalog>",
      "grid":{"cell":[2,3],"thickness":0.25},
      "palette":{"mat_ext":"#c9b8a3","mat_int":"#e9e4dc","mat_trim":"#3b3f4a","mat_glass":"#9fc6d8"},
      "pieces":[{"id":"front","piece":"wall_door","cell":[0,0,0],"facing":0,"state":"intact"}],
      "destruction":{"damagedAt":0.5}
    }

Actual runnable example: generated-structures/corner-shop.structure.json (contains the real pinned SHA). State health is per instance with optional max-health override, catalog default otherwise. Runtime saves state + current health separately from editor recipe. A modified catalog revision must be explicitly migrated: present changed piece mapping and collisions, confirm and resave project; never silently change a saved building's geometry. The supplied schema rejects incompatible version/revision, bad numeric values, unknown pieces, duplicate stable IDs, noncanonical slots, nonfinite/negative health, unsafe file references and malformed palette. Plane and edge checks cover starter pieces; multi-cell rotated footprints, stairs, openings under sloped roofs, load-bearing/support graphs and custom collision footprints are later schema additions.

## 5. Real starter library and Blender workflow

V8 implements six pieces, all three states:
- wall_solid: 2×3×0.25 m.
- wall_window: separate jambs, sill, lintel and translucent glass, actual hole.
- wall_door: clear door-sized opening, no invisible blocking collider.
- pillar_corner: 0.35×3×0.35 m.
- floor_slab: 2×2 m, thickness .22.
- roof_panel: 2×2 m, thickness .24.

18 generated GLBs are content-addressed; each piece has provenance and permitted materials. The supplied starter assets are original, procedural geometric blocks, not high-detail destructible finished buildings. Fragments intentionally use bounded separated masonry boxes rather than pretending that simple subdivisions are a physically accurate fracture. Each fractured state has individual named chunk/shard meshes with explicit collision shape and local center. The sample is an 11-piece two-cell shop with true door/window holes, floor and roof and an intentionally damaged wall.

Runnable generation:
    node tools/kinds/build-starter.mjs /new/folder/generated-structures
    blender -b --python tools/kinds/author-structures.py -- /new/folder/generated-structures/library /new/folder/starter-structures.blend

Prebuilt original GLBs, indexed library, demo manifest and editable .blend are provided in generated-structures. Blender authoring generated 18 editable collections at local origin (only first visible). Select a collection; edit on a copy; mark each chunk with stable name and origin at centroid; keep +Y-up export, meter dimensions, apply scale, plain PBR slots, proper normals and UVs for textured art. Source Blender file here contains editable geometry and material slots, not procedural architectural interiors or artist-authored UV/textures. Real building art should add bevels, randomized cracks, materials, trims, windows with frames, proper glass shard meshes and unique profiles, not replace existing library silently. Use Blender 5.3 if your environment supplies it; this session tested Blender 4.3.2. Cell Fracture optional, don't require exact Blender extension version before verifying installation. Use native authored fracture states first; arbitrary mesh fracture and reliable convex decomposition are separate work.

Import a new reviewed piece using tools/kinds/import-piece.mjs. It accepts a sidecar definition (piece, slot, health, license, triangleBudget, expected intact bounds, states with colliders/chunks), plus named piece_intact.glb/piece_damaged.glb/piece_fractured.glb. Example starter sidecar is shipped. Validates real static GLB JSON/buffer references, position float ranges/bounds and mesh node names, triangle budget, world-transformed chunk centers and extents; checks collider bounds. Writes a new staged library with new exact kitRevision, copying referenced prior content only. Must run actual glTF validator on authored sources (tools/kinds/validate-models.mjs wraps repo's existing validateGLB). Stronger full geometric checks still needed for exterior material facing, UV seams, pane opening geometry, non-box convex collision, internal wall connectivity and arbitrary art. These are not hidden behind a success label: starter pieces are box-based; manual visual/geometry gate remains.

    node tools/kinds/import-piece.mjs public/library/structures starter_kit definition.json authored-states new-review-library
    node tools/kinds/validate-models.mjs new-review-library

## 6. GLB export and engine kit

Structure current.glb contains exactly the state of each instance, with stable piece tags and transforms. Vertex/index buffers are aligned and referenced correctly; repeating identical source digest reuses mesh/accessor/buffer and compatible materials; material variants are not incorrectly combined when textures differ. Hex sRGB palette converted to glTF linear factors. PBR materials can use embedded images and standard texture slots; reject unsupported extensions/animations instead of corrupting the asset.

**Never put all three states in the same ordinary GLB and claim inactive states are hidden.** Standard glTF doesn't guarantee MAZAT-specific visibility/physics semantics. All-mode explicitly means a package: current.glb, manifest.json (schema version, kit revision, provenance, piece IDs/grid transforms, states, collisions, chunks, SHA hashes), and states/<actual output sha>.glb. Palette applied independently to each state. Raw original state digest retained as sourceSha256. The browser and CLI export actual ZIP/folder with native Godot runtime sources; legacy avatar kit and V7 creature kit are separate. A future unified wrapper ZIP may contain /avatar-kit, /structure-kit, /creature-kit and a versioned top-level manifest with paths and engine support; don't feed it to old integrate.py until adapter implemented.

    node tools/kinds/export-structure.mjs /private/CornerShop.structure.json public/library/structures /private/exports/shop all
    node tools/kinds/export-structure.mjs /private/CornerShop.structure.json public/library/structures /private/exports/shop-glb current

For avatar GLB preserve bytes and metadata from glbProfile; do not add new asset-kind tags to existing outputs. Creature envelope routes catalog asset bytes through existing validateManifest, SHA check and original V7 asset loader; no static merge. Packaging mount needs rider rig/animations and current V7 physics profiles/scripts in companion engine-specific package. Native Godot, Unreal, Unity ragdoll ports remain distinct; do not describe a browser runtime as a portable glTF physics extension.

## 7. Native Godot and cross-kind physics

Install src/integration/godot-structures scripts under res://addons/mazat_structures; copy kit current.glb, states, manifest under res://MazatStructures/shop. Existing VRM addon only handles VRMC_vrm; this separate runtime uses standard Node3D and scenes, bypassing glTF extras import uncertainty using explicit sidecar + content-addressed files. At production import, ResourceLoader loads imported PackedScenes, not unimported source paths. Raw GLB loader is an explicit QA fallback. Configure host collision layers/masks so avatar, creature, body, structure, debris and projectiles interact correctly; don't overwrite game global layers. JSON must be included in game export preset.

Example in host game:
    var building = preload("res://addons/mazat_structures/structure_world.gd").new()
    add_child(building)
    var err = building.configure("res://MazatStructures/shop/manifest.json")
    if err != OK:
        push_error("Structure import failed")
        return
    building.damage("front_window", 50.0, hit_world_position, world_impulse)
    var snapshot = building.save_state()
    # Restore on the same versioned structure instance, not a changed kit revision.
    building.restore_state(snapshot)

Native states: intact/damaged StaticBody3D boxes built from authored sidecar (no collision in the window/door hole, glass currently visual); fractured state switches OFF prior collision objects and replaces with individual RigidBody3D boxes/visuals. Per-world budget (64 default), continuous collision detection, total impulse bounded, debris removed after default 12 seconds; overflow cosmetic only, not phantom debris collider. Body metadata mazat_piece_id routes combat hit to building.damage; existing mount/rider V7 hit logic stays authoritative for its own actors. If an impact hits building and creature, host deduplicates event ID per target; structure damage should not reset avatar ragdoll. Native engine collision supplies actor vs building contacts automatically if host has appropriate body layers; creature V7 JavaScript physics is not automatically Godot physics. No structural collapse propagation, dynamic support graph, persistable per-fragment pose, real gravity unsupported part falling, glass break-only trigger, or building repair system is claimed in this release. Future host adds graph / structural integrity and debris LOD after cap tests. Damage gameplay values are fictional.

The supplied structure/physics-world.js adapts V7 arena world contract to mounted/standalone avatar browser physics: static sphere-box contact, conservative swept sphere against expanded box, floor support, clear/move, and state-specific collider removal. It is a reusable adapter, separate from new Studio modal until mixed-scene UI wiring is ready. Pass withStructures(existingWorld, verifiedStructureManifest) to V7 controller/physics director. Keep all references in sync, including controller.world, and re-wrap after arena/water changes. Call setStructureState when the host building transitions. Test rider unseating into wall, mount hard landing on roof, dismount beside doorway, combat hit, disabled old wall collider, recovering in narrow opening, falling debris. Browser adapter currently handles static collisions only, not animated fragment contacts or arbitrary triangle terrain. The native Godot version handles actual fragment physics. Do not silently simulate the same actor in both solvers.

Shader: default PBR remains portable; optional mazat_toon.gdshader shows basic toon bands for opaque surfaces. Applying shader and sharing cel parameters across engines requires mapping MAZAT's real avatar shading and image/color transforms; do not replace imported glass with opaque toon. Matching MToon, shadow/ramp, lighting, outlines and texture maps requires reference renders. Build/material style matching is a distinct quality gate. Shader is provided, not proven pixel-equivalent or automatically bound. Future add per-slot shader override with base texture support and outline post process.

Tested engine: Godot 4.8 headless raw GLTF loading with 11 starter pieces, state transition, no stale static bodies, bounded chunks, cleanup and health/state snapshot. Required target verification: user's Godot 4.7.2, installed native ResourceLoader imports, renderer comparison, packaged executable and existing VRM addon coexistence. Official APIs consulted: https://docs.godotengine.org/en/stable/classes/class_gltfdocument.html and https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html.

## 8. Studio and agent workflow

The modal is isolated: own Three scene, orbit controls, local project, grid, numeric placement and facing, piece list, selected instance update/removal, state chooser, palette colors, undo/redo, save/download, current GLB and Godot ZIP. It disposes its resources on close; existing avatar remains loaded and unsaved character not overwritten. No shared canvas refactor needed first. The editor's existing file input may only accept VRM/avatar types; add ".structure.json" to the actual DOM accept attribute once identifying its source; or use the supplied Structure Studio Open project button. Do not pass .structure.json to openProject/validate. V7 creature controls remain part of its existing preview integration; implement main kind landing selector after this isolated modal passes browser tests.

Phase 2 persistence: new kind-aware store or separate IndexedDB store with versioned rows carrying kind, recipe, schemaVersion, kit revision and thumbnail; legacy chars and drafts must remain readable. Do not use existing "characters" and "drafts" store for structure rows until all consumers including integration/panel.js recent chooser, home, workshop and asset sweep handle kind explicitly. Auto-recovery, multi-tab locking and autosave error messages required. For now downloadable JSON is the validated persistence format. Browser modal and desktop browser build must be exercised in real project; no GUI test run here. Add actual fixture screenshots when available.

MCP: optional installer --mcp imports registerStructureTools, registers list_structure_pieces, create_structure, inspect_structure, patch_structure (replace one named instance, fully validate, no arbitrary patch paths), export_structure under a private new exports/ subfolder. Existing server name remains anime-avatar-api and all old tools unaffected. Tools accept bounded inline JSON and fixed library/outputs paths. No personal project listed publicly. For workshop, add explicit active kind negotiation and separate structure editing tool set; don't reuse garment studio editor methods. New skill instructions below.

## 9. Tests and rollout gates

| Check | Executed here / required |
|---|---|
| Node unit/test fixtures | 15/15 new V8 tests passed; route legacy avatar and existing plain GLB, reject conflicting VRM, validate six piece catalog, slots, rotation, data, hash mismatch, no destructive merge, valid state package, world sweep and collision removal. |
| V7 integration | 90/90 V7 tests passed in same fixture after staged V7 and V8 install. V7 five actual GLBs + manifests (283 creature clips) byte-preserving route verified. |
| Installer | Dry, apply, repeat with zero changes/add, actual fetched branch source subset, including optional studio, MCP and desktop allowlist hooks. |
| Starter content | 18 state GLBs, 11-piece current shop; geometry generated and Blender 4.3.2 .blend imported/18 collections; authored reimport for solid wall tested. |
| Godot | 4.8 native rigid-body headless RAW loader test passed. Target 4.7.2 production import/renderer/publish not run. |
| Existing avatar | All actual template x three build golden hashes, original complete library/test suite, production browser and build not run; required in real repo. |
| glTF validator | Existing repo validator available by dependency; run validate-models on all state/assembled GLBs after npm ci in real checkout. Session validated file shape and exact Godot loading, not Khronos compliance for every asset. |
| Full V7 mesh quality | Pending from previous V7: mesh ground penetration, wing distortion, all actual clothes/hair/armor morphs and clips. Do not claim zero clipping. |
| UI and MCP | Optional hooked source syntax and installer tested; full browser rendering, live transport and desktop distribution tested only after real install. |

Additional real-project tests: use all existing template/avatar exports, old .avatar.json import, imported VRM author permissions, all Sculpt/PS2/Chibi builds, extreme long/short limbs, clothing, armor, wings/tails, weapons, V7 animation playback and collisions; ensure untouched old recipe JSON/version and no body data loss. Open/close structure modal while avatar dirty/flying/paused; import invalid structure/changing kit rev; same edge reversed, same plane conflict, door/window collider holes, all 18 pieces broken; 50/200 damaged and fractured structures, maximum live chunks under cap; compare palette/roughness/outline side-by-side with real avatar; retry invalid hash/corrupt library. Run desktop archive and Pages artifact checks, no private recipes, .blend, preview caches, game exports or credentials in public library/build. Add screenshot-based visual regression after approve baseline. Measure actual 60 FPS target on desktop RTX 3060 and laptop Iris Xe; set CPU p95 native structure update <2 ms for normal scene, total physics budget by host, and profile 64 active debris before raising cap. Vertex/index/material budgets per shared piece, avoid repeated copies. Current demo is small; performance target is not a measured benchmark.

Order:
1. Capture baseline, golden hashes, actual branch and V7 install; verify actual avatar tests and existing V7 release gates.
2. Apply minimal registry/schema/library changes; no new UI until tests pass.
3. Review and install starter content; run actual validator and Blender visual check.
4. Test structure exports/native runtime in target Godot 4.7.2 with existing godot-vrm addon. Test native physics integration with avatar/creature gameplay, damage and recovery.
5. Enable isolated Studio and MVP MCP tools; local editor/desktop/Pages full verification.
6. Implement recent/draft migration and shared palette/light/ramp reference rendering with regression tests.
7. Add additional architecture packs/structural support graph, real door joints, glass break-only events, chunk convex hulls, structural collapse, interiors/stairs and serialization only once first phase is stable.
8. Unity and Unreal adapters on actual engine versions; no VRM workaround or native dependency until needed. External games consume immutable asset IDs/hash and explicit state manifest. Build combined kit orchestration only after independent installers work.

## 10. Main changes versus supplied plan

- Creatures are an implementation now, not a future slot. V8 uses V7 manifest/GLB unchanged and respects already-written mount/combat/deformation/ragdoll physics.
- No destructive avatar refactor or schema/DB rewrite; protect original saved projects and exports. Recognize actual export-profile metadata.
- Library lock already covers all files; extend semantic and privacy guards rather than duplicate hashing scheme.
- Correct placement slot geometry and real openings; six complete starter pieces rather than three, explicit health/state and pinned revision.
- Separate default GLB from all-state native package, avoid visibility tricks; SHA references are actual content bytes including recolor.
- Native Godot runtime does not depend on VRM extras/plugin; add actual structure collision/rigidbody, bounded debris budget, save-state and host APIs.
- Actual existing desktop allowlist and private project guard accounted for; preserve MCP server name.
- Explicit unsupported gates instead of pretending exact engine compatibility or mesh perfection.

## 11. Source map

src/kinds/index.js, creature.js: typed routing/validated V7 wrapper.
src/kinds/structure/schema.js, hash.js, glb.js, build.js: validation, transforms, exact source hashing, restricted static merge, exports.
starter.js, tools/kinds/build-starter.mjs: actual procedural geometry and catalog/kit.
physics-world.js: V7 world adapter.
studio.js/css: separate optional UI.
src/integration/godot-structures/*: native runtime, shader and headless QA.
tools/kinds/import-piece.mjs, author-structures.py, export-structure.mjs, check-structures.mjs: real art/import/export pipeline.
tools/kinds/install-kinds.mjs: preflight exact anchors, guarded installation.
tools/kinds/mcp-structures.mjs: additive MCP tools.
tools/kinds/golden-avatars.mjs and validate-models.mjs: real production release gates.
tools/test-kinds/kinds.test.js: runnable reference suite.
generated-structures: 18 original library GLBs, index, demo GLBs and manifest, real editable Blender source, example structure project and author input.
validation/: actual run logs.
