# MAZAT repository audit and integration plan reconciliation

**Repository audited:** `DocDamage/mazat`  
**Branch:** `feature/lighting-vfx-motion`  
**Pinned HEAD:** `175c4fe02226248207bbaad341291f25fca8a7d0`  
**Commit:** `Export towns for Godot streaming and walkable demo`  
**Commit date:** 2026-12-21 18:47 UTC  
**Plan audited:** `docs/level skinning/level skinning plan.txt` (25 batches; 62,185 lines)

This report treats that exact commit as the baseline. Links below point to the audited commit, not to a moving branch tip.

## Executive decision

**The level-skinning plan should be integrated into MAZAT's existing JavaScript/Three.js structure and city-building pipeline. It should not be implemented as a second, independent Blender-Python product with its own generator, configuration system, structure model, runtime, or export contract.**

MAZAT is already a multi-pillar creator and runtime project. The current repository includes:

- An avatar/character editor with VRM authoring and engine handoff.
- A substantial creature, rigging, rider, combat, ragdoll, collision, crowd, and worker-physics codebase.
- A Structure Studio integrated into the main editor.
- Modular procedural architecture, wall kits, roofs, interiors, roads, terrain, utilities, transport, and regional building generation.
- A procedural town model and 64-metre tile exporter.
- A large structural damage, fracture, deformation, stress, fire, shockwave, debris, repair, save, and streaming runtime.
- A native Godot structure/town runtime and much smaller Unity and Unreal structure bridges.

The checked-in README still presents MAZAT almost entirely as a character creator. That describes its primary public-facing entry point, but it is no longer an accurate description of the full source tree.

The principal capability missing from the plan/repository combination is a robust **source-building ingestion and semantic reconstruction pipeline**: take a general existing building mesh or set of meshes, understand its transforms and architectural regions, identify/author walls, floors, roofs, openings and structural relationships, and translate that result into the module/placement/support representation already consumed by MAZAT. The current single-solid GLB import is not that pipeline.

The rest of the plan should be treated as extensions or completion of existing MAZAT systems—not greenfield replacements.

## 1. Audit scope and evidence boundaries

The recursive tree at the pinned commit was complete (`truncated: false`):

| Area | Files |
|---|---:|
| Entire repository | 13,855 |
| `public/` | 12,895 |
| `src/` | 463 |
| `tools/` | 201 |
| `site/` | 112 |
| `docs/` | 99 |
| `art/` | 48 |
| `benchmark/` | 8 |

The `public/library` collection is a large part of the repository. It includes extensive character source/model data and libraries for pieces, cel materials, motion, marks, wings, items, skin, rigs, templates, hair, models, structures, features, materials and creatures. It is not accurate to infer that the 13,855 files are all application source code or all building assets.

The audit inventoried the complete repository tree and inspected the MAZAT plan, project/build instructions, product/editor integration, structure schemas, major procedural architecture and town modules, production session, destruction/support systems, Godot runtime and town scripts, Unity and Unreal structure bridges, Blender authoring tools, site packaging rules, asset catalogs, and representative tests across architecture, walls, town, production, and utilities.

**Evidence limits:**

- This was a repository-wide source and architecture audit, not a line-by-line manual review of all 463 source files or visual inspection of every binary asset in `public/library`.
- GLB asset counts were read from the checked-in catalog and tree; every mesh was not opened and visually evaluated.
- The local repository was not cloned or built in this session. `npm ci`, `npm test`, `npm run build`, Blender, and Godot verification scripts were not executed.
- The GitHub API returned no workflow runs or combined commit statuses for the pinned HEAD at audit time. That is absence of recorded check evidence for this commit, not proof of either a passing or failing build.
- Files named `verify_*.gd` and test cases in the repo are evidence that test procedures exist; they are not proof those tests were run on this revision.

## 2. Repository map: how the existing pieces fit together

### 2.1 Main editor and asset-kind routing

The main UI is avatar-first, but it already exposes Structure Studio. `src/editor.js` mounts `mountStructureStudio` beside the existing Open control. It routes `.structure.json` into Structure Studio instead of passing that project to the avatar recipe loader. Structure previews can be opened in a mixed scene with the creature/character preview.

`src/kinds/index.js` has explicit `avatar`, `structure`, and `creature` kind descriptors. It deliberately keeps the legacy avatar recipe format intact, uses explicit classification for untagged GLB assets, and avoids silently interpreting every GLB as the same kind. This is a critical compatibility rule: architectural additions must not mutate avatar saves or turn the avatar validator into a universal asset validator.

Relevant files:

- [Main editor structure integration](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/editor.js)
- [Asset-kind registry](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/index.js)
- [Structure Studio](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/studio.js)
- [Structure schema](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/schema.js)

### 2.2 Structure project and asset contract

The existing structure project contract is `kind: "structure"`, `schemaVersion: 1`, a pinned kit ID/revision, grid, palette, placed pieces with stable IDs, facing and state, and a destruction threshold. The catalog is versioned and uses per-state SHA-256 hashes, GLB file identity, collider records, and fragment/chunk metadata.

The state vocabulary is already `intact`, `damaged`, and `fractured`. A generated kit is more than a render mesh: it carries piece IDs, material slots, colliders, chunk metadata, support metadata, and the data needed by downstream runtime code. The existing schema has hard limits (for example 2,000 placed instances, constrained piece IDs and bounded collision/chunk arrays). Future generator output must be valid under this contract or introduce an explicit, migrated schema version.

The main structure catalog currently shipped in `public/library/structures/index.json` contains:

- One kit: `starter_kit`.
- Six piece types.
- Three states per piece.
- 18 state GLBs total, plus `index.json` (19 files in that directory).

There is an important discrepancy in the older [advanced asset-kinds implementation document](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/docs/asset-kinds/ADVANCED_IMPLEMENTATION.md): it describes an additional architectural kit and a merged two-kit, 57-state catalog. The source at this commit can generate an `architectural_kit` on demand through `makeArchitectureLibrary()`, but that second kit is **not** in the checked-in `public/library/structures/index.json` at this HEAD. Do not treat the document's 57-state inventory as the current shipped catalog.

Relevant files:

- [Structure schema and validation](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/schema.js)
- [Structure GLB builder](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/build.js)
- [Generated architecture mesh library](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/advanced/architecture-mesh.js)
- [Checked-in structure catalog](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/public/library/structures/index.json)

### 2.3 Procedural architecture and construction system

The existing procedural architecture code is substantial and already spans more than simple walls:

- `catalog.js`: building types, component selections, size variants, style and material choices.
- `plan.js`, `building.js`, `outline-building.js`, `custom-plan.js`: structural layouts, shells, floors, façades, roofs, porches, chimneys, custom outlines, and support relationships.
- `mesh.js`: generated closed geometry for box/wall modules, tapered shapes, convex prisms, heightfields and faceted plant forms; GLB packing and LOD-aware geometry.
- `kit.js`: turns architecture compositions into an exported kit, stable pieces, support links, material records, geometry, collision/state metadata and LOD data.
- `regions.js`, `region-runtime.js`, `prefab-regions.js`: split larger constructions into bounded, linked, independently simulated regions.
- `extra-shell.js`, `extra-infra-*`, `extra-living-*`, `extra-motion.js`: detailed shell components, street/industrial/underground infrastructure, furniture, appliances, bathrooms, services and mechanisms.
- `furnishings.js`, `plants.js`, `landscape.js`, `roads.js`, `utility-layout.js`, `passenger-transport.js`, `mechanisms.js`: world and functional construction systems.

The architecture tests assert more than 1,800 distinct catalogue selections and 252 material-library combinations. They exercise generated building types as closed solids, support graphs, fracture source geometry, LODs and city-block lot separation. The dedicated wall library has 216 selections; wall tests also exercise impact-point fracture and volume conservation over 927 fracture cases.

The current style catalog has nine broad game/fantasy styles (medieval, Japanese, cyberpunk, steampunk, modern, sci-fi, gothic, classical and wasteland) plus one explicitly regional style (`colonial`, described as Colonial / New England). That is not the 36-region profile library specified by the plan.

Relevant files:

- [Architecture catalog](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/catalog.js)
- [Architecture planning](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/plan.js)
- [Architecture mesh builder](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/mesh.js)
- [Architecture kit compiler](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/kit.js)
- [Regional construction builder](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/regions.js)
- [Wall generator](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/wall-kit.js)

### 2.4 Town and large-world generation

The town system is real source code, not merely a roadmap item:

- `town-places.js` currently registers one baked real town: `niagara_on_the_lake`.
- The place dataset contains OpenStreetMap-derived layout and elevation information; the baked data has more than 300 road records and more than 800 building footprints according to `town.test.js`.
- `town.js` builds the whole deterministic town model first, then cuts it into 64 m tiles so roads, terrain and other geometry crossing tile boundaries agree. It generates terrain, water, road/intersection geometry, building outlines and placements, paths, sheds, lights and trees.
- The tested tile budget includes bounded placements, rows and sections; neighboring ground seams are checked for equality, and the same seed is expected to produce deterministic output.
- `town-export.js` exports per-tile regional kits, manifests, support data, GLBs, LOD/proxy assets and a `town.json` index.
- `tools/kinds/export-town.mjs` writes a new Godot project and refuses to overwrite an existing output directory.
- `town_world.gd` streams tiles around the player/focus and retains damage state across unload/reload.
- `town_demo.gd`, `town_walker.gd` and `town_folk.gd` assemble a walkable demo with a player, townsfolk, walk/run/jump/swim movement, door interaction and structure hits. Player and townsfolk character scenes can be supplied as imported VRM or GLB scenes.

This is already a strong base for the plan's town, environment and character-scale-world batches. The gaps are primarily breadth and integration: one real baked town, a very small number of regional profiles, a need for a general source-mesh intake path, and more advanced inhabitant/storytelling behavior than the current simple walking townsfolk.

Relevant files:

- [Town place registry](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/town-places.js)
- [Town model and tile generator](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/town.js)
- [Town exporter](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/town-export.js)
- [Godot town streamer](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/town_world.gd)
- [Walkable demo scene](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/town_demo.gd)
- [Town test suite](https://github.com/DocDamage/mazat/blob/175c4fe022262482fca8a7d0/tools/test-kinds/town.test.js)

### 2.5 Interior and building interaction systems

MAZAT already has basic room generation and a richer collection of architectural interior component families. `interiorPlan()` creates an example closed room with floor, walls, window, door, ceiling, table, legs and cabinet; `buildInteriorKit()` compiles it into hashed states and a support profile. Other architecture modules define furniture, appliances, bathroom fixtures and services.

That is useful existing infrastructure, but it should not be described as a complete general-purpose interior planner for arbitrary multi-floor buildings. The roadmap still needs to develop floor/room planning, circulation, stair placement, room assignment and complete furnishing logic—by reusing current pieces and support records.

Existing runtime interactions include:

- Hinge, slide and loop mechanisms.
- Doors, lifts, escalators and passenger transport.
- Utility-network dependencies for power, water and other services.
- Navigation-grid rebuilding as pieces become blocked or move.
- Save/restore of mechanisms and room state.

These should be extended with the plan's portable interaction metadata, not duplicated by a second interaction runtime.

Relevant files:

- [Interior plan and preview](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/interior.js)
- [Interior kit compiler](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/interior-kit.js)
- [Architecture mechanisms](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/mechanisms.js)
- [Utility network](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/utility-network.js)
- [Passenger transport](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/passenger-transport.js)

### 2.6 Structural destruction and production runtime

This is one of the project's most developed pillars and must be preserved by any new architecture pipeline.

The browser/Three.js side contains:

- `advanced/runtime.js` and `support-graph.js`: deterministic support validation, health and collapse evaluation, event deduplication, damage/repair transactions and stable save data.
- Fracture source generation, live cuts/fracture clients, worker and GPU fracture paths, adaptive debris, bounded debris budgets and debris LOD.
- Stress, cracks, deformation, secondary impacts, thermal state, fire, explosions, shockwaves and destruction audio/visual effects.
- `ProductionSession`: a single integrated session that connects regional building runtimes, utility networks and visuals, mechanisms, passenger transport, interiors, live fracture, deformation, debris, fire, shockwaves, navigation, rigid physics, gameplay actors, replication/authority and save/restore.
- Performance controls such as `FrameGovernor`, worker pools, upload budgets, physics caps and regional limits.

The Godot side is more extensive still: `structure_world.gd`, `destructible_piece.gd`, support graphs, `advanced_world.gd`, regional building assembly, native rigid-body fragments, collision-safe repair, save/restore, stress/deformation, GPU/worker fracture, secondary impacts, fire, effects, utility networks, mechanisms and town streaming. There are many `verify_*.gd` scripts covering specific runtime features.

These systems implement a fictional/gameplay structural model. Material values and support capacities are gameplay parameters, not certified engineering calculations. The current materials module explicitly calls its presets fictional art/gameplay presets.

Relevant files:

- [Production session](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/session.js)
- [Structural transaction runtime](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/advanced/runtime.js)
- [Support graph](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/advanced/support-graph.js)
- [Godot structure world](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/structure_world.gd)
- [Godot destructible piece](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/destructible_piece.gd)
- [Godot regional building runtime](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/regional_building.gd)

### 2.7 Characters, creatures and agents

The character creator remains a significant product system, but it is not the entire codebase. `src/creatures/` alone contains 92 files across creature rigs, locomotion, flight, collision, combat, mounted combat, rider poses/clips, GPU crowd/skin systems, ragdoll, injury, recovery, and threaded physics workers. The town demo's player and NPCs can consume character scenes from the avatar pipeline. This is an opportunity to reuse existing avatar/creature motion and rigging assets for environments rather than inventing a second character pipeline.

The structure MCP tools in `tools/kinds/mcp-structures.mjs` currently support listing kits, creating/inspecting/patching a structure project, simulating a support transaction and exporting a structure kit. They do not expose the full town/architecture studio as a complete town-generation MCP workflow.

### 2.8 Rendering and stylization

There are several different style/material systems in MAZAT; they should not be conflated:

- Avatar MToon and avatar style presets live in avatar rendering/shading modules.
- Structure architecture uses Three.js PBR `MeshStandardMaterial` output and palette/material data for browser previews/GLBs.
- Godot has `mazat_toon.gdshader`, a simple banded-light shader, and `apply_structure_toon.gd`, which applies it explicitly to a subset of untextured/non-normal-mapped/non-transparent materials.

The Godot toon shader is not a complete shared anime material pipeline, and it is not automatically applied to all exported structure assets. The browser architecture geometry currently emits PBR materials. The plan's cel-shading, hand-painted style and consistent engine appearance therefore remain a meaningful gap, but the right approach is a shared style/material descriptor with engine-specific shader translators—not copying the avatar shader code and assuming it works for buildings.

### 2.9 Blender and DCC authoring

The repository contains useful Blender-related scripts, but it does not contain the general Blender add-on architecture proposed in the earlier batches:

- `tools/kinds/advanced/author-architecture.py` imports generated MAZAT structure assets into editable Blender collections and creates collision guide geometry while retaining stable hashes/metadata.
- Other structure authoring/export scripts exist, including wall/beam helpers.
- Blender helpers also support the avatar/creature pipeline.
- `art/` includes actual `.blend` source for hair/wings and scripts for garments, hair, wings and motion/rig tools.
- There is no general root-level `architecture/`, `interiors/`, `config/`, `core/`, `interactions/`, `generator.py` or full `bl_info`-registered architecture add-on matching the proposed Python tree. `tools/creature-blender` is a creature pipeline, not the missing building generator add-on.

Consequently, Blender should become an **optional authoring/inspection front-end** to the canonical MAZAT architecture pipeline. It may be used for mesh inspection, semantic tagging, manual correction, mesh cleanup and art direction, but it should read/write the same pinned MAZAT manifests and compiled GLB representation as the JS application. It must not own a parallel `MAZATConfig` or independently regenerate final game assets under a competing format.

## 3. The most important mismatch: input meshes versus MAZAT's module graph

The plan's defining requirement is to take hundreds of existing building meshes and transform them into detailed anime/regional game buildings. MAZAT's current import tools do not yet fulfil that requirement.

There are two relevant existing import/preview paths:

1. `loadStandaloneMesh()` in `authored-room.js` accepts a closed GLB up to 8 MB, computes its bounds, recentres it and creates one `custom_solid` piece. It does not infer floors, walls, roofs, openings, material roles, support dependencies or functional mechanisms.
2. `prepareAuthoredRoom()` can load a multi-part authored scene when it already has MAZAT piece IDs and a support profile. It enforces a small module triangle budget, closed/sealed geometry, static single-material primitives and valid support graph data. It is a useful downstream validator/preview—not a general building analyzer.

The needed pipeline is therefore:

```text
Existing building meshes (GLB/GLTF, optionally Blender source)
        |
        v
Source intake and provenance
  - units, axes, transforms, scale, bounds, hierarchy
  - source hashes, materials, textures, licenses
        |
        v
Geometry analysis and semantic segmentation  <-- MAZAT plan's major missing capability
  - classify floor / wall / roof / foundation / opening / trim / detail
  - detect likely facade planes, roof planes, repeated modules and holes
  - report confidence; expose ambiguous regions for artist correction
        |
        v
Canonical architecture representation
  - stable piece IDs and local transforms
  - semantic roles / style slots / game materials
  - supports, fire links, regions, collision and mechanism references
        |
        v
Existing composition and architecture compiler
  - compositionRows / building and outline plans
  - architectureMesh / buildArchitectureKit / buildRegionalKit
        |
        v
Existing MAZAT output contract
  - pinned versioned manifests and GLB hashes
  - LODs, colliders, fracture source/chunks, support profiles
  - utilities, doors/mechanisms, navigation and region links
        |
        v
Existing runtimes and exporters
  - Three.js production session / Structure Studio
  - Godot structure + town runtime
  - future Unity / Unreal feature adapters
```

**Important:** the segmentation stage must not blindly guess structure when source geometry is ambiguous. It should output confidence and allow user correction. A flat facade texture, a hollow shell, and a building made of separate wall/roof meshes require different reconstruction strategies. Preserve the original source and allow a reversible, non-destructive pipeline.

The parametric-generator path and imported-source path should converge at the canonical architecture representation. That is how both new stylized buildings and skinned existing buildings can become valid MAZAT towns and destructible structures.

## 4. 25-batch plan reconciliation

The batch titles below summarize the actual plan sequence. Status is based on source/tests/catalog evidence at the pinned commit, not on the presence of a planned filename in the specification.

| Batch | Plan focus | Current MAZAT position | Required integration decision |
|---:|---|---|---|
| 1 | Initial anime/regional building generator and basic source enhancement | **Partial foundation.** MAZAT has modular wall/architecture generation, materials and styles; no general source-mesh analyzer. | Build on the existing architecture compiler; add a true input-mesh analysis/segmentation path. |
| 2 | Reconstruction, procedural details, optimization, multi-engine export | **Partial / substantial overlap.** Geometry, walls, LODs, GLB packaging and Godot runtime export exist. | Reuse current generators and export formats; don't make a parallel Blender export stack. |
| 3 | Geometry intelligence, openings, placement validation and reporting | **Partial.** Parametric plans and geometry validators are present; general-purpose imported facade/opening detection is not. | Implement analysis as a new front-end that produces canonical module records and confidence reports. |
| 4 | Regional architecture profiles, deterministic detailing and style application | **Partial.** Nine broad styles and one regional profile; many shell/detail components exist. | Add the missing regional profiles as versioned data, preserving existing style IDs and deterministic seeding. |
| 5 | Anime rendering, material intelligence, LOD, collision and optimization | **Partial / substantial overlap.** LOD, collision, triangle budgets and GLB exports exist; full cross-engine anime toon material consistency does not. | Build one style/material descriptor and convert it to Three.js, Godot, Unity and Unreal materials separately. |
| 6 | Building intelligence, facade reconstruction, interiors and world generation | **Partial / substantial overlap.** Town, roads, terrain, support graphs, rooms and utilities exist; source-building inference and general floor/room planning remain gaps. | Integrate analysis output into the building planner and current world systems. |
| 7 | Advanced reconstruction, terrain adaptation, roofs, foundations, roads and environment | **Partial / substantial overlap.** Roof forms, roads, terrain, foundations, vegetation, water and tile seams are implemented for procedural generation. | Extend the current town/architecture modules; don't recreate terrain, road or water systems. |
| 8 | Architectural detail, anime art direction and hand-crafted quality | **Partial.** Existing shell, living, infrastructure and material components are rich, but regional detail grammars and style renderer are incomplete. | Add rule-driven detail profiles and manual overrides on top of existing component libraries. |
| 9 | Full interiors and interactive buildings | **Partial.** A room fixture, interior kit, furniture/appliance/bath/service modules, mechanisms, nav and utility logic exist. | Complete multi-floor room assignment, circulation and furnishing; reuse existing mechanisms and services. |
| 10 | Procedural villages/towns and interactive mesh-driven workflow | **Strong town foundation; partial breadth.** A real town model, editable 64 m tile workflow and Godot export exist; only one baked town and no general mesh-driven semantic importer. | Extend Town Studio, style assignment and town dataset; join imported building skins to `townModel`/regional kit generation. |
| 11 | Baking, LOD, optimization and engine integration | **Substantial implementation.** Hashed GLBs, LODs, colliders, budgets, region kits and Godot export are present. | Preserve budgets and manifests; complete Blender automation and actual cross-engine validation. |
| 12 | Blender-native UI and workflow automation | **Not implemented as specified.** Blender helper scripts exist, but the current primary UI is the browser/Three.js Structure Studio. | Keep browser UI as the main workflow; make a Blender add-on optional and connected to the same data contract. |
| 13 | Production hardening, tests, docs and release | **Partial / strong general infrastructure.** `npm test`, Vite packaging, library lock and site checks exist; not all Godot runtime scenarios are in CI evidence. | Add end-to-end import→skin→compile→town→engine gates and update docs/product packaging. |
| 14 | Reconcile architecture, unified config and stable generator API | **The need is valid; the proposed Python architecture is not current MAZAT architecture.** JS structure schema and builders exist; no project-wide `MAZATConfig` or canonical Python `generator.py`. | Define one versioned architecture config/API inside existing JS structure domain; expose compatibility adapters to Blender. |
| 15 | Automated regression tests and Blender compatibility | **Partial / strong JS coverage.** 48 structure-kind test files plus many Godot verification scripts; no current commit run proof. | Add tests for imported mesh analysis, canonical manifests, Blender round-trips and Godot town runtime. |
| 16 | Production geometry, advanced reconstruction and stylized quality | **Partial.** Parametric geometry, closed solids, wall/roof/building variation and fracture source exist; arbitrary existing-mesh reconstruction is still missing. | Focus on input analysis, reconstruction quality and stylized profile rendering, not replacing current geometry primitives. |
| 17 | Interactive editing and complete end-to-end workflow | **Partial / strong UI base.** Browser Structure Studio supports placement, editing, town tiles and exports; source-mesh semantic editing is missing. | Add an import/analysis review workflow and stable IDs to current Structure Studio. |
| 18 | Release engineering and compatibility | **Strong base, incomplete architecture release path.** Main editor/site build, desktop ZIP and structure runtime packaging exist; town export is a separate CLI path from a checkout. | Explicitly decide whether town exporter/runtime belongs in desktop distribution; add release tests for it if so. |
| 19 | Asset library, kits, style packs and reusable content | **Partial.** Large source library and generation code exist, but checked-in structure catalog is still one six-piece starter kit; architectural kit is generated dynamically. | Version and publish approved generated architecture kits/style packs into the real catalog with hash/provenance checks. |
| 20 | Scene assembly, cinematic lighting and showcase rendering | **Partial / adjacent infrastructure.** Main avatar/scene previews, park modules, camera poses, lighting tests and showcase media exist; a general architectural cinematic-set builder is not established. | Extend shared scene/render utilities, but keep cinematic presentation downstream of building generation. |
| 21 | Character-scale environments, animation and storytelling | **Partial / substantial reuse.** Avatar/creature/crowd systems and a walkable town/NPC demo exist; richer schedules, behavior and authored storytelling are not general systems yet. | Bind town residents to current avatar/creature animation, navigation and collision systems; extend AI/behavior deliberately. |
| 22 | Portable environment interactions and gameplay-ready building logic | **Partial.** Doors, lifts, escalators, services, navigation, damage and save state exist; no unified portable trigger/action/state-machine schema. | Add declarative interaction metadata that maps onto current mechanisms, services and navigation. No arbitrary script execution. |
| 23 | Runtime kits and engine-side components / round-trip verification | **Godot strong; Unity/Unreal limited.** Godot has the full structure/town runtime. Unity and Unreal bridges map committed health state, not full fracture/interaction solvers. | Treat engine support as capability tiers; Godot first, then implement and test Unity/Unreal capabilities explicitly. |
| 24 | Blender interaction authoring and scene extraction | **Not implemented as a general architecture workflow.** Some Blender import/export scripts exist; no full portable interaction scene extraction tool. | Optional Blender adapter should author stable semantic IDs and export the canonical interaction manifest. |
| 25 | Interaction hardening and versioned runtime handoff | **Partial foundation only.** Existing mechanism validation and saves exist; portable action/trigger/state-machine validation and multi-engine round-trip suite do not. | Add schema and state validation to the existing structure contract, then prove parity per engine. |

## 5. Architecture decisions the revised plan must adopt

### Decision A — One source of truth, with two input paths

Keep MAZAT's JS structure domain authoritative. The two inputs should converge:

- **Procedural path:** existing catalogue selection, building/outline/terrain/road planners and component-detail modules.
- **Imported-building path:** source GLB/Blender geometry → analysis/segmentation → semantic module records → the same compilation pipeline.

Both should converge before `compositionRows`/kit compilation, so their outputs have consistent IDs, supports, materials, collisions, LODs, mechanisms and region semantics.

### Decision B — Keep the current schema and use explicit migration

Do not introduce a second root `MAZATConfig` in Python. The current structure format is already pinned and versioned. Add optional architecture/style/import/interactions fields with an explicit schema migration strategy, or define a versioned companion authoring document that references the pinned structure manifest and source hashes. Never silently rewrite old `.avatar.json` or `.structure.json` files.

Use stable IDs throughout the pipeline. IDs must survive re-skinning, regeneration, material changes, tile export, damage save/restore and engine import. A facade detail may be regenerated while the underlying wall identity and support graph stay stable where semantically appropriate.

### Decision C — Put the style library in the existing architecture catalog system

The 36 regional profiles in the plan should become declarative data, not 36 hard-coded branches scattered through geometry code. A profile should describe:

- Regional identity, supported building classes and compatibility constraints.
- Roof grammar, massing, facade proportions, openings, porches/balconies, trim and ornament.
- Material-role weights and palette families.
- Detail density and exaggeration controls for the shared anime look.
- Allowed local variation, deterministic seed policy and confidence/override behavior.
- Engine-neutral semantic material properties, with renderer-specific output converters.

Preserve the existing broad style IDs and `colonial` profile. Build a first end-to-end vertical slice using Colonial/New England and `niagara_on_the_lake`; then add profiles in groups and validate them visually and geometrically.

### Decision D — Preserve runtime semantics while adding visual detail

A skinned building must not become a decorative GLB that cannot be damaged. The generator must retain or produce:

- Stable `pieceId`s and region IDs.
- Support/foundation relationships and collapse dependencies.
- Game material and health/damage parameters.
- Closed static geometry where required by current live fracture path.
- Colliders, fracture source geometry, chunks and debris budgets.
- LODs/proxies that do not replace canonical collision/fracture source geometry.
- Door/lift/hinge/slide/loop mechanism IDs.
- Utility ports/links/zones and navigation blockers/paths.
- Provenance and hashes for source inputs and generated output.

This is where the existing structure runtime is a major advantage over a generic Blender generator. Keep it.

### Decision E — Godot is the first full runtime target

Godot already implements native structures, fracture, debris, support, state persistence, streaming, walking characters and town NPCs. The Unity and Unreal structure bridge files explicitly operate as committed-state/visual bridges; they are not full fracture solvers. Do not advertise engine parity simply because a bridge source file exists.

The plan should define a feature matrix per engine and treat unsupported runtime behavior as an explicit capability gap. Complete and verify Godot end-to-end first, then extend Unity and Unreal by capability (render state, collision state, damage, fracture, mechanisms, utilities, interactions, save/load) with their own tests.

### Decision F — Blender is an authoring adapter, not a second runtime

A Blender add-on can be valuable for artist-facing mesh analysis, manual semantic segmentation, region labels, detail painting and visual review. It should:

- Use MAZAT stable piece IDs and schema versions.
- Read current source GLB/manifest/provenance.
- Save editable `.blend` work separately from distributable generated library assets.
- Export canonical manifests/GLBs consumed by the existing JS compiler and runtime.
- Avoid creating a second source of truth for materials, support graphs, game IDs or interaction definitions.

The browser Structure Studio remains the main product workflow unless a deliberate product decision changes that.

## 6. Concrete integration architecture

A repo-aligned implementation would look conceptually like this (illustrative placement, not a claim these files already exist):

```text
src/kinds/structure/
  schema.js                         existing canonical structure schema
  build.js                          existing kit build/export
  production/
    architecture/
      catalog.js                    existing component/style catalog
      plan.js                       existing procedural plans
      building.js                   existing building construction
      mesh.js                       existing geometry and GLB helpers
      kit.js                        existing architecture kit compiler
      regions.js                    existing regional section compiler
      town.js                       existing town model / tiles
      town-export.js                existing town exporter
      styles/                       NEW declarative regional style data
      import/                       NEW source mesh intake + analysis
      semantics/                    NEW semantic facade/roof/opening mapping
      skin/                         NEW deterministic detail/style application
      config.js                     NEW schema-backed architecture settings
      generator.js                  NEW stable JS entry point over existing code
    interactions/                   NEW portable interaction metadata/validation
      schema.js
      compile.js
  advanced/                         existing fracture/support/destruction systems

src/integration/
  godot-structures/                  existing full Godot runtime
  unity-structures/                  existing limited state bridge
  unreal-structures/                 existing limited state bridge
  blender/                           optional new adapter (or tools/kinds/blender/)

 tools/
  kinds/                             existing import/build/export tools
  test-kinds/                        existing 48 structure-focused test files
```

The exact filenames can be selected during implementation, but the ownership boundaries should remain:

1. `schema.js` owns validation and versioning of canonical structure data.
2. Architecture planners generate semantic module/placement descriptions.
3. Import/analysis converts existing source geometry into the same descriptions.
4. The structure/architecture kit builder owns compiled GLB/manifest/hash output.
5. Advanced support and production systems own gameplay structural behavior.
6. Engine adapters translate the same committed state/manifest into native engine objects.
7. Blender is a tool-facing adapter and is not the authoritative generator/runtime.

## 7. Phased revised execution plan

### Phase 0 — Freeze and verify the current baseline

- Clone the exact branch/commit and install the pinned Node version from the project instructions.
- Run `npm ci`, `npm test`, and `npm run build` before edits; store logs and generated artifact hashes.
- Run the relevant Godot verification scripts under the supported Godot version. Capture actual version and results.
- Record Structure Studio screenshots, a wall damage scenario, an architecture kit, one complete town export, and the Godot walkable town demo.
- Resolve the checked-in-vs-generated architectural kit discrepancy and update inventory documentation.

### Phase 1 — Canonical data contracts and generator API

- Document all existing structure project, kit, manifest, support profile, region, mechanism, utility and town formats.
- Define a schema-backed architecture configuration that extends current structure concepts instead of adding a parallel global config.
- Define a stable JS API: validate/normalize config → plan architecture → build semantic module graph → compile kit → validate output → export.
- Add explicit migration tests and compatibility fixtures for old starter structure projects and current town exports.

### Phase 2 — Existing-building source intake and reconstruction

- Support GLB/GLTF intake with provenance, coordinate system, units, hierarchy, transforms and texture/material references.
- Analyze geometry for connected components, planes, wall/floor/roof candidate regions, openings and repeated structural patterns.
- Produce confidence-scored suggestions; allow user annotation/correction in Structure Studio or optional Blender workflow.
- Segment to stable semantic pieces and generate a support graph only where the geometry/authoring information justifies it.
- Reject or warn on unsupported geometry (skinning, morphs, instancing, non-manifold/open volumes, huge assets, ambiguous openings) instead of silently flattening it.
- Test on representative simple, multi-mesh, irregular, corner, tower, pitched-roof and courtyard buildings.

### Phase 3 — Regional/anime style system

- Add declarative profiles incrementally, beginning with Colonial/New England.
- Separate regional architectural identity from the global anime visual language.
- Use deterministic, building-stable seeds so neighboring tiles and repeated exports remain consistent.
- Add style-preview comparisons in the browser editor; preserve authored overrides.
- Create engine translators for Three.js and Godot first, then Unity/Unreal as their support grows.

### Phase 4 — One compilation path for new and skinned buildings

- Make both parametric plans and imported geometry produce the same semantic module graph.
- Feed that graph into existing `architectureMesh`, `buildArchitectureKit`/`buildRegionalKit` and current region compiler.
- Preserve support references and stable identities across LOD generation, collision, fracture and export.
- Add regression fixtures for manifest hashes, geometry bounds, triangle budgets, volume/fracture validity and ID stability.

### Phase 5 — Interiors and functional buildings

- Extend the room fixture into a genuine floor/room planner with building-type constraints, circulation and stairs.
- Reuse furniture/appliance/bathroom/service component libraries.
- Bind doors, windows, elevators, escalators and other moving components to existing `ArchitectureMechanisms` and Godot mechanisms.
- Reuse utilities, navigation and passenger transport; do not write separate door or power runtimes.

### Phase 6 — Town integration and populated environments

- Make town tiles select style profiles deterministically by region, building use and lot.
- Allow imported skinned buildings and generated buildings to coexist in the same town dataset.
- Add more town/place datasets with attribution and provenance; keep OSM/licensing requirements explicit.
- Preserve the 64 m tile seam contract and bounded section/triangle/placement budgets.
- Bind player/NPC characters to existing avatar/creature movement/animation systems and improve behavioral schedules as a distinct feature.

### Phase 7 — Portable interaction manifest

- Add a validated, declarative interaction extension that references existing stable piece IDs, zones, mechanisms, utility nodes and navigation targets.
- Define permitted triggers/actions/transitions and invalid-state handling; do not evaluate arbitrary script strings.
- Save and restore interaction state together with mechanism, utility and damage state.
- Test bad references, duplicate IDs, illegal transitions, broken dependencies, occupied doorways, tile unload/reload and save migration.

### Phase 8 — Blender workflow and engine capability matrix

- Build an optional Blender add-on only after the canonical JS contracts are stable.
- Add round-trip fixtures from Blender → canonical MAZAT manifest/GLB → Structure Studio → Godot.
- Define Unity and Unreal capability levels honestly; add full fracture/interactions only with native implementations and real engine tests.
- Document renderer differences, import loss and unsupported features per engine.

### Phase 9 — Packaging, documentation and product surface

- Update README and public product guides so avatar, creatures, architecture, destruction and towns are represented accurately.
- Update `docs/asset-kinds/ADVANCED_IMPLEMENTATION.md` to distinguish checked-in assets from generated-on-demand assets.
- Decide whether town-export CLI/demo belongs in the desktop ZIP. `tools/kinds/export-town.mjs` generates a Godot project in a source checkout, while the fixed desktop ZIP list in `site/prepare.mjs` currently packages a curated subset of Godot runtime files and does not list town demo scripts or the town export CLI.
- Keep library lock and `site/check.mjs` protections intact; new public assets need hashes, license/provenance and budget checks.
- Add an actual release matrix for web, desktop ZIP, structure kit, town export and Godot project.

## 8. Important constraints and risks

| Constraint / risk | Evidence in current repo | Plan consequence |
|---|---|---|
| Stable format compatibility | Version 1 structure schema and pinned kit revisions | Add schema extensions/migrations; don't silently alter old projects. |
| Stable piece identity | Support, save, mechanism and damage systems key off piece IDs | Re-skinning must preserve semantic IDs or include explicit remapping. |
| Geometry must serve runtime | Authored rooms and live fracture require closed static pieces and bounded triangles | Generated visual decoration cannot break collision/fracture topology. |
| Bounded runtime budgets | Architecture regions cap modules/triangles; town tiles cap rows/placements/sections; physics/debris/workers bounded | Every new region, detail and fracture mode needs measured budgets. |
| Regional data is limited | One regional style and one baked real town | Treat 36-style / multi-town work as new content and test scope. |
| Source-mesh ambiguity | Standalone import is one closed solid; authored room expects annotated modules | Build confidence + user correction, not an overconfident black-box converter. |
| Cross-engine shader differences | PBR browser output, explicit limited Godot toon helper, VRM MToon for avatars | Separate shared style semantics from engine-specific shaders. |
| Engine adapter maturity differs | Godot broad runtime; Unity/Unreal state bridges only | No blanket “all engines supported” claim. |
| License/provenance | Public library and town use source asset/OSM data; each kit contains attribution fields | Track source license, author, permission, SHA and transformation history. |
| Packaging is curated | `site/prepare.mjs` chooses the desktop ZIP source files; town exporter separately reads the Godot runtime directory | New runtime files/CLI must be added to the intended package deliberately. |
| Documentation drift | README is avatar-centric; advanced structures doc claims a larger checked-in catalog | Update product and asset state documentation as part of integration. |

## 9. Test coverage already present (not executed in this audit)

The repository has meaningful automated coverage for the existing systems:

- `tools/test-kinds/` contains 48 structure-kind test files spanning architecture, buildings, wall kits, town tiles, roads, landscape, production sessions, physics, interiors, transport, regional batches, utility networks, damage effects, fracture, deformation, stress and hardening.
- `tools/test-creature-kit/` covers creature catalog, collision, runtime, GPU, mounted combat, ragdoll, repair, rider, Three.js and workers.
- Root `npm test` chains the avatar/material/animation/fashion tests, creature tests, structure-kind tests and interop tests.
- `town.test.js` covers baked town layout, 64 m tile geometry and budgets, deterministic seeds, matching tile seams and regional kit output.
- `architecture.test.js` covers architecture catalogue scale, closed geometry, support/collapse behavior, city blocks, composition/support identity, LOD and production runtime damage.
- `walls.test.js` covers the 216-variant wall library, geometry budgets, impact fracture, volume conservation and LOD/collision behavior.
- `production.test.js` covers terrain, room fixtures, materials, utility networks, regions, navigation, actor reactions, performance budgets, authority/replica behavior and production save/restore.
- Godot `verify_*.gd` files cover many more runtime scenarios, including town, walls, regional buildings, mechanisms, fracture, effects, fire, utility and save systems.

For the plan, missing high-value tests are:

1. Import analyzer fixtures: transforms, units, rotated facades, non-uniform scale, multi-mesh assets, holes/openings, roofs, irregular footprints, bad topology and ambiguity confidence.
2. Stable identity across repeated source imports, skin edits, seeded regeneration, regional splits, save/restore and tile export.
3. One end-to-end source building through style application, kit compilation, support graph, destruction, save/restore and Godot runtime.
4. A town mixing imported and generated buildings, with exact tile seams, deterministic style assignment and streaming damage persistence.
5. Interaction manifest round-trip and save/restore, including invalid references and forbidden transitions.
6. Blender-to-MAZAT-to-engine round-trip fixtures.
7. Per-engine actual runtime capability tests; not merely file generation or adapter compilation.

## 10. Source reference index

All links are pinned to `175c4fe02226248207bbaad341291f25fca8a7d0`.

- [Level-skinning plan, all 25 batches](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/docs/level%20skinning/level%20skinning%20plan.txt)
- [README](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/README.md)
- [Package scripts and dependencies](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/package.json)
- [Main editor](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/editor.js)
- [Structure Studio](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/studio.js)
- [Structure schema](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/schema.js)
- [Structure asset catalog](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/public/library/structures/index.json)
- [Architecture catalog](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/catalog.js)
- [Architecture compiler](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/kit.js)
- [Town generation](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/town.js)
- [Town export](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/architecture/town-export.js)
- [Production session](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/kinds/structure/production/session.js)
- [Godot town runtime](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/town_world.gd)
- [Godot town demo](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/godot-structures/town_demo.gd)
- [Godot runtime file packer](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/tools/kinds/godot-runtime-files.mjs)
- [Desktop/site package assembly](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/site/prepare.mjs)
- [Site/build verification](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/site/check.mjs)
- [Architecture tests](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/tools/test-kinds/architecture.test.js)
- [Town tests](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/tools/test-kinds/town.test.js)
- [Wall tests](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/tools/test-kinds/walls.test.js)
- [Production tests](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/tools/test-kinds/production.test.js)
- [Unity structure bridge](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/unity-structures/MazatStructureBridge.cs)
- [Unreal structure bridge](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/src/integration/unreal-structures/MazatStructureBridge.cpp)
- [Advanced asset-kinds implementation document](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/docs/asset-kinds/ADVANCED_IMPLEMENTATION.md)
- [Compatibility notes](https://github.com/DocDamage/mazat/blob/175c4fe02226248207bbaad341291f25fca8a7d0/docs/compatibility.md)

---

## Final conclusion

The plan is viable inside MAZAT, but its architecture needs to be corrected before the next implementation batch. **The correct next milestone is the source-mesh intake/analysis bridge and the canonical architecture contract—not another standalone building generator or a wholesale Blender add-on rewrite.**

That bridge will let the plan's 36 regional profiles, anime detailing, interiors, town generation, optimization, interactions and engine handoff make use of the building, city and destruction systems already present in the repository.