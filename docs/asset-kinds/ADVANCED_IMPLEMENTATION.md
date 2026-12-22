# MAZAT — Advanced Asset Kinds Implementation Plan
## Avatars • Structures • Creatures • Shared physics • Destructible architecture
**Revision:** Advanced Architecture, 2026-12-19  
**Target:** `DocDamage/mazat`, `feature/lighting-vfx-motion`  
**Delivery:** companion complete implementation kit, additive to the previous V1–V8, collision/repair, performance, worker and GPU revisions.

## 1. What the IDE is being asked to do

Implement the uploaded asset-kinds proposal as a production extension of MAZAT rather than a replacement application. The user must keep using the same Sculpt, PS2 and Chibi character builders, existing VRM export, customization, motion previews, shaders, creature creation, mounting, mounted combat, environment physics and clothing/armor/hair deformation. Add architecture authoring, reusable structure kits, stable state transitions, gameplay support and destruction, repair and reliable mixed-scene integration. The architecture system applies to all three avatar styles and creatures irrespective of their mesh topology or rig scheme.

**Do not rewrite the avatar builder, replace its renderer, regenerate shipped avatars, automatically retarget their bones, delete old catalogs, enable two physics authorities on the same actor, or change the meaning of an existing asset ID.** Use the included master installer, not a manual overwrite of the repository. Do not introduce a new dependency just to reimplement functionality MAZAT already has.

This plan distinguishes implemented source, exercised tests and target-project verification. The companion kit contains executable modules, generated assets and native Godot scripts; it is not a claim that the live repository was already updated or that every planned future feature is implemented.

## 2. Repository baseline and compatibility

The branch inspection confirmed the existing browser-oriented JavaScript/Three.js application. Relevant source snapshots were checked against the prior kit's audited blob hashes:

| Existing integration anchor | Ownership / rule |
| --- | --- |
| `package.json` | Preserve existing scripts and dependencies. Add the combined test command through the installer. |
| `src/avatar.js` | Remains the authoritative original avatar assembly and export path. |
| `src/editor.js` | Add the Structure Studio hook without removing original editor controls. |
| `src/preview.js` | Existing animation and mixed-scene integration; use existing crowd boundary. |
| `src/integration/kit.js` | Retain legacy avatar kit output and route structure packages separately. |
| `tools/mcp.js` | Register strictly validated additional tools, retaining existing tool names. |
| `tools/library-lock.mjs` | Regenerate the library lock only after reviewed asset changes. |

The previous complete kit already provides the asset-kind registry, avatar compatibility wrapper, six starter structure pieces with 18 state files, recipe validation, catalog hashes, GLB export, mixed-scene handling, editor integration, MCP tooling, Godot structure ingestion, creature/rider rigs and animations, combat, deformation, ragdolls, worker scheduling and optional GPU acceleration. Reuse them. The new revision adds 13 additional piece types and 39 state assets; the merged catalog therefore contains two kits and 57 state GLBs. The old starter library is deliberately not replaced automatically.

Exact prior code and evidence remain in the ZIP; see `IMPLEMENTATION.md`, `docs/asset-kinds/`, `docs/PERFORMANCE_60FPS.md`, `docs/WORKERS_PHYSICS_LOD.md`, and `docs/GPU_ACCELERATION.md`. Those documents describe the prior systems and must not be interpreted as proof of 60 FPS on real target hardware.

## 3. Scope, delivery levels and original plan mapping

| Original phase | Implementation in companion kit | Remaining IDE gate |
| --- | --- | --- |
| 0: baseline | Integrity manifest, known predecessor hashes, installer, existing tests | Run original checkout baseline and clean Git diff |
| 1: kinds | Existing avatar/structure/creature registry retained | Verify all three original body styles |
| 2: project format | Existing recipe schema plus separately pinned support graph | Approve future schema migrations separately |
| 3: library and import | Two catalogs, generated architecture source, GLBs and strict state hashes | Review imported models visually and custom asset licenses |
| 4: build/export | Existing current GLB plus state/chunk manifest; supported export CLI | Export additional user-authored buildings |
| 5: Godot | Native support graph, transactional state changes, rigid debris, collision-safe repair, saves | Godot 4.7.2 target and real actor layers |
| 6: engine kit | Supported package with scripts, assets and profile; opt-in toon helper | Unity/Unreal are explicitly future adapters |
| 7: editor | Kit selector, support profile load, damage/repair preview, save/reset simulation | Interactive browser and accessibility QA |
| 8: MCP | Validated create and pure simulate tool | Exercise host MCP client and error handling |
| 9: later | Authored state fracture, collapse, original worker/GPU path intact | Arbitrary fracture, multi-cell placement, other engines, advanced materials |

The original creature-kind work is retained in full, not recreated by the structure generator. No new body-generation system is necessary. Architecture assets are static/hard-surface assets; they must not acquire skinning, corrective shapes, or avatar humanoid bones.

## 4. System design and authority

```mermaid
flowchart TD
    A[Avatar and creature projects] --> B[Existing rig and motion pipeline]
    C[Structure recipe] --> D[Validated catalog]
    D --> E[State GLBs and build manifest]
    C --> F[Explicit support profile]
    E --> G[Structural runtime]
    F --> G
    B --> H[Existing crowd and scene boundary]
    G --> I[Atomic state adapter]
    I --> H
    H --> J[Browser static BVH plus exact actor collision]
    E --> K[Godot native static bodies]
    F --> L[Godot support controller]
    L --> K
    L --> M[Native persistent rigid debris]
```

### Ownership rules
- Recipes and catalogs are authored assets, not live simulation state.
- A building instance has stable piece IDs; asset IDs identify reusable pieces. Never use geometry indices or mutable label strings as runtime IDs.
- Browser owns its original actor physics and static structure BVH. Native Godot owns its native character bodies, rigid bodies and debris. Cross-engine formats transfer assets and logical state, not two concurrently running solvers.
- The structural graph decides whether a piece remains supported. Collision systems consume the resulting piece state; the graph does not approximate avatar contact, ragdoll joints, weapon sweeps, cloth or hair skinning.
- The support solver is a fictional gameplay model of load paths, not an engineering stability calculator. It deliberately does not simulate finite elements, actual material failure, seismic engineering or torsional stress.
- Damage events are authoritative, stable and idempotent; use a strike ID plus a building identifier. Never trigger a second damage event from a render update, duplicate hurtbox, or GPU candidate.
- Save records pin catalog and exported manifest revision and full support profile. No silent migration if any identity changes.
- Run collision changes at a fixed simulation boundary, never in the middle of a narrow phase, skinning pass, GPU task or Godot physics callback.

## 5. Actual file layout

All paths below are relative to MAZAT after installing; generated-architecture is the additional asset distribution directory included in the companion ZIP.

| Path | Role |
| --- | --- |
| `src/kinds/structure/schema.js` | Existing recipe validation, new selectable kit defaults |
| `src/kinds/structure/advanced/support-graph.js` | Profile validation, DAG and deterministic support/capacity solver |
| `src/kinds/structure/advanced/runtime.js` | Atomic JS transactions, dedup, repair, save/restore |
| `src/kinds/structure/advanced/architecture-pieces.js` | Dimensioned modular designs and state geometry |
| `src/kinds/structure/advanced/architecture-mesh.js` | Box-union mesh construction, normals and UV/data export |
| `src/kinds/structure/advanced/instance-batches.js` | Exact optional opaque geometry instancing and pick resolution |
| `src/kinds/structure/physics-world.js` | Existing structure broad phase, batch replacement/rebuild |
| `src/kinds/structure/mixed-scene.js` | Atomic static state preview and rollback |
| `src/kinds/structure/studio.js` | Studio catalog + support simulation controls |
| `src/creatures/physics-workers/world-codec.js` | Worker reconstruction via batched structure state application |
| `tools/kinds/advanced/generate-architecture.mjs` | Build catalog and demo from source |
| `tools/kinds/advanced/author-architecture.py` | Blender editable source and collision-guide generation |
| `tools/kinds/advanced/merge-catalogs.mjs` | Non-destructive catalog merge/verification |
| `tools/kinds/advanced/export-supported.mjs` | Validated portable native engine package |
| `src/integration/godot-structures/support_graph.gd` | Native graph validation and solve |
| `src/integration/godot-structures/advanced_world.gd` | Native queued damage/repair and persistent debris/save |
| `src/integration/godot-structures/destructible_piece.gd` | Existing native piece with persistent mode |
| `src/integration/godot-structures/structure_world.gd` | Existing native world and chunk management |
| `src/integration/godot-structures/apply_structure_toon.gd` | Optional hard-surface toon styling |
| `src/integration/godot-structures/verify_advanced.gd` | Headless native integration scenario |
| `tools/test-kinds/advanced.test.js` | Graph, schema, real model, collider and batching tests |
| `generated-architecture/library/` | New authored catalog |
| `generated-architecture/demo/` | Stone arcade example and support profile |
| `generated-architecture/architecture.blend` | Editable source with 39 state collections |
| `validation/architecture/` | New verification evidence |

## 6. Phase 0 — safe installation and baseline

1. Obtain the actual project checkout, including its library binaries. Check out the intended branch and confirm the working tree. If the branch has changed, review the actual anchors against the audited hashes; never force past the installer's unknown-predecessor protections.
2. Create a dedicated feature branch or worktree for the integration. Save a baseline of exported VRM, screenshots of all original editor modes and current tests. Record Node, browser, Blender, Godot, renderer and device versions.
3. Extract the complete ZIP to a separate directory. Verify its integrity before using any source.
4. Preview install, then apply and repeat. Example commands (replace the two absolute paths, use quotes for Windows spaces):

```sh
cd /path/to/extracted-kit
node tools/verify-complete-kit.mjs
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known --apply
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known --apply
cd /path/to/mazat
npm ci
npm run test:complete
```

The standalone kit is not a substitute for MAZAT's complete source checkout. Install it first; the new generator and exports import the real existing project modules. If the target has a custom/merged structures directory, use the installer's `--no-structure-assets` option and preserve its catalog. Review the installer report and changed files before committing. Unknown user changes require manual diff integration rather than accepting overwrites.

**Exit gate:** zero unexpected modifications, prior tests passing, existing avatar/VRM path unchanged and repeated install no-op.

## 7. Phase 1 — kind contracts and editor routing

Keep existing registry dispatch. A project tagged as structure uses the structure schema and builder; an avatar or creature uses its own validator and asset output. Maintain original avatar recipe loading, including formerly untagged recipe migrations. Do not run the avatar path on a structure, or send a static recipe through a humanoid skin export. Preserve original export controls and format. Structures use GLB plus manifest; avatars may additionally use VRM; creatures retain rigged GLB and their own runtime metadata.

The Structure Studio loads the selected installed kit, not a global hardcoded list of pieces. The advanced support simulation is opt-in and separate from editing: it clones the recipe for rendered preview, exports a support profile only when the built manifest is still pinned to it, and saves simulation independently. Changing authored geometry, placement or initial state requires rebuilding and revalidating the profile. Reset reverts the simulation display instead of overwriting the authored recipe.

Keep the editor's original renderer/material choices. Additional studio modes must release GPU resources when unmounted. In particular, do not keep adding GLB scene nodes on repeated preview rebuilds.

**Edge cases:** unsupported kind, untagged legacy avatar, stale catalog, unknown kit, malformed imported recipe, asset-loading race when switching projects, a failed export after a previous successful preview. Preserve the previous valid model until the new one is ready.

## 8. Phase 2 — structural recipe, support profile and versioning

The base structure recipe is intentionally unchanged; the optional support profile is separate and pinned. It has version 1, kind `structure-support`, exact kit revision, exact current manifest SHA-256, damaged capacity multiplier and an explicit node for each manifest piece. Nodes define positive weight and capacity, foundation flag and up to 16 supporting dependencies with positive relative shares. All nodes and IDs must exist exactly once. Manifest limit 2,000 instances; no cycles, self-links, repeated links, references to missing pieces, NaN, negative values or unknown initial states. Foundations have no incoming support dependencies; non-foundations need at least one. An initially fractured node has zero health. A damaged node starts at the existing damaged threshold.

The included example defines a stone arcade with floors, roof sections, pillars and back walls. Use its real generated `support.json`; never copy its revision hashes to a different build. Relative shares are normalized over currently stable support nodes. A beam with one remaining strong support may carry the full load; if it no longer has capacity, it fails during further redistribution. Damage below the state threshold reduces allowed load capacity. The solver moves toward fracture monotonically, so pathological graphs cannot cycle indefinitely. Repair can restore several related pieces in one transaction, but it must leave a stable structure.

### State machine
| State | Health | Native presentation |
| --- | --- | --- |
| intact | above damaged threshold | authored intact mesh and exact static boxes |
| damaged | positive, at or below threshold | authored damaged mesh and matching boxes |
| fractured | zero | authored chunks, native collidable rigid bodies |
| repaired | transactional transition from damaged/fractured | validated static mesh restored only if clear and stable |

A health-only change updates the ledger/state without unnecessary visual or BVH rebuild. The browser preview displays fractured authored static debris; only Godot's native advanced controller implements persistent *dynamic* debris. No approximation is advertised as dynamic browser physics.

## 9. Phase 3 — catalog and Blender pipeline

The reviewed public/library/structures/index.json lists starter_kit only at the baseline. The generated architecture catalog below is produced on demand by tools/kinds/advanced/generate-architecture.mjs. Each variant has intact, damaged and fractured states. Keep generated catalogs separate from the locked library.

| Piece | Typical use | Critical collision feature |
| --- | --- | --- |
| masonry_wall | castle/house exterior | solid wall with detailed non-colliding face relief |
| tall_window | tall façade | open window aperture |
| double_window | residential and civic façade | two real apertures |
| framed_door | entrance/passage | traversable doorway, frame only |
| stepped_arch | arcade/dungeon passage | stepped box-union arch with traversable center |
| balcony_railing | balcony boundaries | native segmented rail geometry |
| interior_partition | interior layout | room-scale physical separator |
| overhead_beam | roof/load path | rigid beam |
| stone_column | masonry support | solid support core |
| timber_column | wood support | solid support core |
| tiled_floor | multilevel structures | flat physical walking surface, decorative relief |
| flat_roof | roofs and elevated paths | rigid slab with top collision |
| deck_panel | bridge/landing surface | traversable deck, matching support boxes |

These are original modular architectural assets created by deterministic procedural mesh code. The authored intact, damaged and fractured states use real geometry, not a placeholder cube/texture swap. Openings are made by arranging solid boxes around the traversable volume rather than placing an invisible full-wall collider. Decorative relief and intentional transparent window dressing are not load-bearing collider boxes. Collision is derived from authored physical boxes, not arbitrary visual mesh simplification.

The Blender source contains 39 editable state collections, UVs, 6,204 triangles in aggregate across all states, and 454 collision guides. Generated file names are content-addressed and each state is validated by hash and length. A mesh is not an asset until its metadata, bounds, collision guides, materials and state group pass checks.

### Repeatable generation

In the installed checkout:

```sh
node tools/kinds/advanced/generate-architecture.mjs /path/to/new-architecture-build
```

Use the included source Blender file for immediate editing. Recreate the editable file with Blender using `blender -b --python tools/kinds/advanced/author-architecture.py -- /path/to/new-architecture-build/library /path/to/new-architecture.blend`. The Blender script starts a factory-empty scene in the standalone background Blender process, imports the actual generated GLBs and constructs named guide collections. Do not run it within an interactive unsaved project. Save under a new path. Verify every collection/guide, UV islands, normals, materials, axes and metric units before replacing authored source. The included build was exercised with Blender 4.3.2; newer Blender builds require the same automation test.

### Non-destructive catalog merge

```sh
node tools/kinds/advanced/merge-catalogs.mjs \
  public/library/structures \
  /path/to/new-architecture-build/library \
  /path/to/new-reviewed-catalog
```

The destination must not exist. The CLI verifies kit revisions, referenced bytes, SHA-256, parsable state GLBs and rejects conflicting kit revisions, unreferenced stray source files and linked state files. It stages and publishes a new catalog only. It does not change either source catalog. Review the two kit IDs, 57 combined state files, hashes, preview sample and any user-authored kits. Back up existing library, then migrate the reviewed result into the project's structures directory using Git review. Run `node tools/library-lock.mjs --update` inside the checkout only after approved asset changes and inspect the lock diff. Future full-kit installs against the merged library should use `--no-structure-assets`.

Restrictions: current modular placement is inherited from the original schema; no arbitrary overlapping multi-cell stair system, automatically curved physics mesh or runtime Voronoi cutting is silently introduced. Add these as explicit future schema versions after current regression passes.

## 10. Phase 4 — build, asset export and portable engine kit

The builder validates every placed piece against its chosen kit. Each state asset has content hash, metrics and collider definitions. The manifest provides stable instance transforms, current model hash, state references, health and pose-independent collision data. Export includes the current assembled GLB for static use plus individual state GLBs for runtime use. Do not load both the merged render mesh and individual active-state meshes at once; duplicated triangles and collisions cause shadows and physics bugs.

Create a native supported package with:

```sh
node tools/kinds/advanced/export-supported.mjs \
  /path/to/stone-arcade.structure.json \
  /path/to/new-architecture-build/library \
  /path/to/new-architecture-build/demo/support.json \
  /path/to/new-godot-kit
```

The CLI calls the existing `buildStructureKit`, validates that the support profile matches the build, includes `support.json` and copies the runtime add-ons. It refuses to overwrite an existing output directory. The included demo and separately exportable library let the IDE verify a real project immediately without hand-building geometry.

**Import safety:** reject bad paths, symlinks, unknown schema versions, malformed GLBs, out-of-bounds accessors, missing states, bad scale and mismatched hashes using existing validators. Do not trust file names alone. Keep source recipe and generated export immutable by revision. Changes produce a fresh export.

## 11. Phase 5 — JavaScript support transactions, mixed scene and GPU boundary

Use the included runtime rather than copy/pasting separate graph code into the editor. It validates a complete support profile against the built manifest and keeps health, sequence and a 4,096-event duplicate ledger. A transaction computes the proposed health map, resolves all cascading failures, and invokes a host adapter with the full batch. Only if the adapter accepts is health committed and the ID recorded. Repair uses the same algorithm and refuses a repair that triggers instability. The adapter must be atomic: return true after every requested collision/render mutation succeeds, or refuse without partial mutation. Adapter callbacks must not mutate runtime internals.

```js
import { StructuralRuntime } from "./src/kinds/structure/advanced/runtime.js";

// mixedScene is the existing MixedStructureScene instance for THIS building.
// manifest and profile came from the SAME verified export.
const structure = new StructuralRuntime(manifest, profile, {
  commitStates(changes) {
    return mixedScene.setStates(changes.map(c => [c.id, c.state]));
  }
});
// Call on the existing simulation tick boundary, not every render frame:
const result = structure.damage({
  eventId: "strike-147:arcade-a",
  operations: [{ id: "p0", amount: 100 }],
  point: [0, 1, 0],
  impulse: [3, 0, 0],
});
const saved = structure.save();
```

The example uses a real public method and demonstrates integration, not a new standalone app. Bind the existing crowd queue at the tick boundary and ensure its world refresh occurs exactly once for the accepted batch. World codec reconstructs worker-side collider state in a batch. A blocked placement or rejected callback must not leave the new pose/mesh/collider behind. Old single state APIs delegate to the batch API for backward compatibility.

The optional static instancing helper only combines eligible **opaque, compatible, unskinned** repeated meshes sharing draw/material properties. It preserves exact transforms, shadow/layer information and maps instance picks to piece IDs. Do not apply it to skinning, morphs, transparent glass, custom shaders or negative transforms. Tear down the batch before a state change and rebuild after commit; do not keep old render instances over newly damaged pieces. Collision is never removed for performance.

The prior accelerated WebGPU/worker implementation remains an optional fast path for actor collision scheduling and audited deformation. Structural graph solve is CPU-side by design: it deals with validated identities and discrete graph state, not a stream of vertex operations. The GPU may accelerate existing broad phase/deformation where supported, but never decide a support failure, change event ordering or skip exact contacts. The browser static BVH and native Godot world are separate authorities, so do not run duplicate collider systems.

## 12. Phase 6 — Godot native construction, damage, repair and saves

Place exported `addons/mazat_structures` inside the Godot project. Import GLBs with normal engine asset import, use bundled manifest and state paths. The advanced controller extends the existing native world; do not instantiate both controllers for one building. In editor configure character/creature body collision layer, architecture and debris layers/masks to match the project's current collision matrix. Set `repair_actor_mask` to the OR of actual live actor and ragdoll collision layers. A zero mask intentionally refuses unsafe restores/repairs and conservative damaged-state transitions. Ensure the world and actor bodies are in the scene tree before queries. Use raw GLBs only for explicit test tooling, not as a substitute for normal engine imports.

```gdscript
const Building = preload("res://addons/mazat_structures/advanced_world.gd")

func create_supported_building() -> Node3D:
    var building = Building.new()
    # Example layer bits only: replace with THIS project's actor/ragdoll bits.
    building.repair_actor_mask = (1 << 3) | (1 << 4)
    add_child(building)
    var err = building.configure_supported(
        "res://arcade/manifest.json",
        "res://arcade/support.json"
    )
    if err != OK:
        building.queue_free()
        push_error("Structure configuration failed: %s" % err)
        return null
    return building

func queue_structure_strike(building: Node3D, piece_id: String,
        hit_id: String, point: Vector3, impulse: Vector3) -> bool:
    return building.queue_event({
        "eventId": hit_id,
        "operations": [{"id": piece_id, "amount": 100.0}],
        "point": point,
        "impulse": impulse
    })
```

The queued result is admission to the deferred event buffer, not proof of a committed hit. Listen to `transaction_completed(result)` to notify combat/UI or retry. The controller bounds pending queue to 256, validates operations, solves support graph, preflights actor clearance and debris capacity, commits all changes then emits `piece_state_changed`. The old direct single-piece damage API is disabled in advanced mode so it cannot bypass support. A cascade carries no invented secondary strike impulses; indirect chunks fall under gravity. Direct-hit impulse is apportioned among direct fractured targets. Native chunks use authored box shapes and rigid-body collision, including CCD for fast motion. Chunk cap is a resource admission rule, not permission to delete colliders. Persistent mode has no expiry timer; sleeping bodies remain collidable.

Repair is a *new* stable event with positive amounts and possibly several pieces; it must restore sufficient capacity across all related supports. Exact proposed collider boxes are tested against actor occupancy. A character standing in the doorway or lying beneath debris must not be embedded by rebuilding a solid wall. The transaction is rejected if the actor mask has not been configured. Restore uses the same clearance and capacity gates. Deliberate cleanup/repair or raising a profiled resource cap is required before admitting an over-budget collapse. Don't make collision disappear merely to preserve a frame target.

Native `save_supported()` persists the logical graph/profile identity, health, sequence and recent event IDs, along with each fractured chunk's pose, linear/angular velocity and sleep state. `restore_supported(data)` validates the exact manifest/profile/lifetime and checks pose clearance, capacity and stable state before applying. Save at a fixed boundary after pending transactions drain. Write save files atomically to an application-controlled user location; never edit packaged asset files as runtime persistence. A browser logical save is not a native debris snapshot.

Optional toon helper styles eligible hard-surface materials without touching avatar MToon, existing textured materials or transparent windows. Do not apply a global override to every mesh. The original style selector and avatar material semantics remain authoritative.

## 13. Phase 7 — combat, navigation, animation and collision integration

The structure system receives a resolved hit from the existing hit detection. Ground, aerial and underwater combat all use the same stable damage event. When a creature claw or rider weapon contacts building geometry, route the already-approved damage amount/material rule from the combat system instead of generating another hit based on a render mesh overlap. Map collider piece ID to the owning building and use one event ID per strike/building. If an attack affects several pieces, aggregate a single list with distinct piece IDs. Weapon collision remains swept and independent of decorative mesh edges. A multi-hit combo uses separate authored hit windows/IDs. Environment collision and ragdoll contacts must not turn into repeated weapon damage unless an explicit gameplay rule says so.

| Situation | Required behavior |
| --- | --- |
| Mounted jump hits doorway | Rider/mount remain synchronized; doorway aperture is real; exact actor collision resolves any actual obstruction. |
| Flying creature clips a tower | Existing swept contacts, fall/ragdoll policy; stable structure changes only via admitted impact event. |
| Crash destroys a column | All unsupported roof/beam states change as one batch; native fragments have real rigid collisions. |
| Underwater ruin or flooded arch | Existing water locomotion/deformation; no special damage ID duplication; native fragment buoyancy is a future material feature, not implied by this kit. |
| Ragdoll under broken roof | Persistent debris remains collidable; repair refuses occupied volume. |
| Long cloak touches balcony | Existing body/equipment colliders and garment deformation remain authoritative; integrate world contact at the existing phase. |
| Unmounted avatar in mixed scene | Same collision and deformation pipeline as mounted actor. |
| Weapon/armor/hair during repair | Existing equipment/rig collision remains enabled; no asset weights are rewritten. |
| Avatar swaps Sculpt, PS2, Chibi | Body-specific collision proxies remain selected by existing avatar system, not a structure-specific skeleton. |

Navigation integration must be scheduled after an accepted structure transaction. Mark affected static/navigation bounds dirty, not the entire map per render frame. If the engine uses baked navigation, rebuild affected regions during safe deferred processing or treat debris as dynamic avoidance where appropriate. Do not claim a fractured route is navigable until the new navigation mesh or runtime traversal check has been verified. The kit does not implement a full incremental navigation-mesh baker; binding existing game navigation is an IDE integration gate.

## 14. Phase 8 — Editor and MCP agent controls

The editor surfaces the existing kind selector, selected kit, recipe and piece state. Support-profile import and simulation controls work with the built manifest; preview damage and repair through the same validated JavaScript runtime. Save simulation and reset without corrupting authored project. Handle invalid profiles with explicit errors. A changed geometry/recipe must invalidate the previous support profile. Interactive UI must keep focus, keyboard/input, selection and download behaviors of the previous app.

The MCP module retains existing actions and adds optional kit selection to `create_structure` and pure `simulate_structure_support`. Pass project recipe, profile and JSON event; repair is an explicit boolean. The new tool validates export/graph and simulates in memory; it writes no files and does not edit the running scene. Keep tool data untrusted, validate lengths, limits, schema, asset hashes and project paths. No destructive tool automatically publishes changes to GitHub, regenerates user libraries or applies live runtime damage.

Suggested IDE/MCP workflow:
1. Query installed catalog and choose kit.
2. Build the recipe with stable piece IDs; validate.
3. Build export and inspect the exact manifest hashes.
4. Author explicit support links (visual editor or JSON), then simulate single and cascading damage.
5. Verify repair and failed-repair scenarios.
6. Export a new native package; review and import into an isolated Godot scene.
7. Only then integrate the real combat and scene authority.

## 15. Performance, memory and physics quality

Target the previous architecture's 60 FPS design instead of replacing it. 60 FPS gives a 16.67 ms total frame budget, including render, animation, skinning, physics, upload and scripting; treat any individual budget as a proposed profiling gate, not a measured result. Start with 8 ms p95 combined animation + physics on the user's RTX 3060 desktop, profile full frame separately and adjust after measurements. Protect exact near-camera/player contacts, CCD, rider anchors, constraints, cloth/body collisions and logically active hitboxes. Far actors may use the previously implemented island/sleep/LOD rules, but a nearby or interacting actor cannot be downgraded because of distance alone.

- Build graph only on import/revision change. Solve only on a valid damage/repair transaction, not once per animated frame. Each monotonic pass traverses a bounded DAG; worst case can include repeated redistribution. Profile wide redundant graphs and cascades rather than use only a no-collapse case.
- Rebuild static BVH once per accepted batch, not once per changed piece. Worker world reconstruction follows the same batched path. Do not transfer the entire geometry library every fixed step; use existing immutable snapshots and generation IDs.
- Use optional exact visual instancing for eligible geometry; preserve identity and materials. Keep collision shapes independent of render LOD.
- Native Godot rigid debris remains collidable while asleep. Profile awake vs sleeping piles separately. If maximum chunk count would be exceeded, refuse transaction transparently rather than despawn existing collision bodies. Use a deliberate cleanup gameplay rule or budget changes with profiling.
- Use existing GPU capability checks and CPU fallbacks. If WebGPU device is lost, buffers fail, candidate lists overflow or a job misses the simulation deadline, use the authoritative fallback; never treat incomplete candidates as contact-free.
- Keep data in bounded collections; old asset blobs are released on unload. Add metrics for frame p50/p95/p99, steps and catch-up, active contact pairs, CPU/GPU times, transfer bytes, BVH rebuild time, graph solve time, awake chunks, queue retries and refused transactions.

**Benchmark scenes to run on the actual PC and laptop**
| Scene | Variables | Quality gates |
| --- | --- | --- |
| body-only baseline | each of 3 styles, same motion/gear | no changes to appearance, animation or VRM |
| mixed stable arcade | 12 riders/12 creatures + 24 unmounted avatars | same collision and pose results with fallback on/off |
| busy architecture | 50/200/1,000/1,500 graph nodes | deterministic failures, no per-frame graph solving |
| debris stress | staged collapses; 50 fractured pieces where admitted and total chunks within cap | all admitted fragments collidable; budget rejections atomic |
| flight/underwater/ground | combat, ragdoll, transitions and recovery near building | no contact gaps, no additional damage IDs, no mesh corruption |
| repeated scene load | swap kits, undo/reset simulation, 50 opens/closes | resource memory plateaus; stale load cannot commit |
| GPU and worker parity | supported device, device loss, workers off/missing | equivalent accepted outcomes and contact quality |

Measure 60 FPS with camera and actual rendering, 90-second captures after warmup, identical scene and seed, repeated settings, report p95/p99, active bodies and resolution. A headless scripting or graph test does not certify frames per second. All three body styles, real Mika and Elio/other generated body variants and extreme legal morph combinations need local binary asset tests.

## 16. Tests and hard edge-case matrix

New automated tests are in `tools/test-kinds/advanced.test.js`. They cover explicit support paths/load redistribution, deterministic cascading failure and idempotence, invalid graph/profile/transaction and adapter rejection, damage-reduced capacity, 1,500 nodes, model hashes/UV/state assets, door/window collision and atomic batch, exact opaque instancing/picking. Native headless integration tests cover the supported arcade: roof collapse, rejected debris budget and occupied repair, save/restore of 44 physical fragment bodies. The generator produced and inspected the actual asset state data; Blender executed an editable-source build. The staged merge preserved original and new catalog files. See the validation directory for logs. Existing massive creature/rider/physics/worker/GPU tests remain part of the full installer test command.

| Required additional target test | Expected result |
| --- | --- |
| Cyclic support and duplicate/missing IDs | rejected before loading |
| One weak and one strong pillar; weak fails | redistributed roof load checked on strong support |
| Partial repair insufficient to keep roof standing | refused atomically |
| Re-send accepted damage event | duplicate recorded, no health loss or second debris |
| Retry a rejected event after clearance | may succeed; event wasn't consumed |
| Invalid/old save or changed support graph | refused before changing health/state |
| NaN impulse, amounts, bad IDs, corrupt GLB | rejected, no partial output |
| Damage and repair at same frame | queued stable order, no interleaved physics mutation |
| Rebuild doorway while player stands in opening | only colliding proposed volumes considered; actor clearance gate protects occupancy |
| Full debris cap | no destructive changes if admission fails |
| Save after bouncing/falling chunks | pose, velocity and sleeping restored; no duplicated bodies |
| Physics worker returns stale result | generation/revision check prevents stale commit |
| Rendering unavailable WebGPU | existing fallback functional |
| Mesh style change with live structure | no changes to source skeleton, materials, weights or clothing fit |
| Wet/airborne combat hit and mount transfer | existing fixed-step hit windows and actor collision retained |
| Repeated repair/fracture, 100 cycles | no resource leaks, orphan bodies or collider count growth |
| Other user buildings/catalog imports | validation and hashes preserve originals; invalid import never replaces valid catalog |

Native validation was run with Godot 4.8, whereas the uploaded plan targets Godot 4.7.2. Verify the exact targeted version on the user's machine. Browser visual checks, actual avatar assets, real-device WebGPU and full scene performance remain local acceptance gates. Do not treat these required tests as already executed.

## 17. Phase 9 — future extensions, migration boundaries and engineering choices

These are recommendations, not code claimed complete.
- Multi-cell stairs, ramps, thick roofs and offsets: introduce versioned footprint metadata `cells: [[x,y,z], ...]`, explicit occupied cells and ramp colliders; validate every placement for bounds, overlap, rotated footprint, clear passage and floor height. Migrate old single-cell projects without changing their meaning. Test each quarter-turn and collision at stair edges. Keep old structure catalog schema readable.
- Arbitrary runtime fracture: keep the authored-state mode as default. Offline Blender may use deterministic mesh partitioning with capped convex collision creation, manifold checks, material ID preservation, volume checks, reassembled bounds and collision QA. A true runtime fracture implementation requires an engine-native solver, constraints, chunk provenance and explicit budget; do not claim the existing box-cut state generator is that solver.
- Support-graph authoring UX: add visual edges, weight/capacity inspector, foundation designation and colored load preview. Do not automatically infer a support by mere AABB intersection; validate author-supplied dependency and physical attachment. Profile validation remains explicit.
- Debris-water coupling and breakable doors/hinges: use the actual project's buoyancy/current and constraint APIs; keep logical fracture state distinct from door-open state.
- Unity/Unreal exporters: preserve the neutral GLB/manifest and support profile format. Implement separate native importer/controller in C# or C++ with engine-native colliders and rigid bodies, not a direct copy of Godot GDScript. Validate coordinate conversion, handedness, units, instance IDs, physical layer mappings, damage idempotence, repair occupancy and saved debris transforms. No proprietary dependency is required to use the included Godot/browser implementation.
- Broader asset types (furniture, vehicles, props, vegetation): extend kind registry only when type-specific recipes/export require it; otherwise represent hard-surface modular pieces in a new named structure kit. Never force a vehicle into a humanoid or static collision contract.

## 18. Licensing, provenance and release gates

New procedural architecture source/geometry was generated for this project; no downloaded proprietary building pack is bundled. Existing MAZAT/creature assets retain their own provenance and licensing; review existing third-party notices before redistributing. The added code requires the same JavaScript/Three.js ecosystem already in MAZAT, Blender for optional editing, and Godot for native use. No paid Blender plugin, cloud service, GPU-only dependency or external geometry library was added. Do not infer a license grant for third-party assets from file inclusion. Keep all source and outputs in the user's project or approved private distribution.

**IDE release checklist**
- [ ] Branch baseline and master installer dry-run/apply/repeat passing.
- [ ] All old tests and new advanced tests pass in the target checkout.
- [ ] Two kit catalog merge approved; no original asset overwritten unintentionally.
- [ ] Existing avatar VRM export compared for Sculpt, PS2 and Chibi (Mika/Elio plus representative morphs).
- [ ] Browser Studio smoke and visual inspections: piece transitions, openings, kit selector, save/reset, invalid import.
- [ ] Godot 4.7.2 imported scene, actor masks, roof collapse, rejected and successful repairs, save/load.
- [ ] Mounts, combat, flight and swimming, ragdoll and recovery in mixed scene tested with real avatar/creature assets.
- [ ] Worker/GPU fallback and real GPU parity, exact collision and frame performance measured on both target devices.
- [ ] Source provenance and target package checked, no copyrighted third-party assets introduced.
- [ ] Git diff reviewed; user approves promotion to primary branch.

## 19. Source reference appendix

The following excerpts are the actual companion-kit implementation (not pseudocode). Full modules and their tests are included in the ZIP. Prefer installing those modules instead of manually copying snippets into the live project.


### `src/kinds/structure/advanced/support-graph.js`

```js
// Fictional gameplay support/load graph, NOT structural engineering.
const ID=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const positive=x=>Number.isFinite(x)&&x>0&&x<=1e6;
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
export const stateFor=(health,max,threshold)=>health<=0?'fractured':health<=max*threshold?'damaged':'intact';
export function validateSupport(manifest,raw){
 fail(manifest?.kind==='structure'&&manifest.version===1&&Array.isArray(manifest.pieces)&&manifest.pieces.length>0&&manifest.pieces.length<=2000,'Invalid structure manifest');
 fail(raw?.kind==='structure-support'&&raw.version===1&&raw.kitRevision===manifest.kitRevision&&raw.manifestSha256===manifest.current?.sha256&&/^[a-f0-9]{64}$/.test(raw.manifestSha256),'Support profile belongs to another building revision');
 fail(Number.isFinite(raw.damagedCapacity)&&raw.damagedCapacity>0&&raw.damagedCapacity<=1&&Number.isFinite(manifest.damagedAt)&&manifest.damagedAt>0&&manifest.damagedAt<1,'Invalid support settings');
 const records=new Map();
 for(const p of manifest.pieces){fail(typeof p.pieceId==='string'&&ID.test(p.pieceId)&&!records.has(p.pieceId)&&positive(p.maxHealth)&&['intact','damaged','fractured'].includes(p.state),'Invalid manifest instance');records.set(p.pieceId,p)}
 fail(Array.isArray(raw.nodes)&&raw.nodes.length===records.size,'Profile must describe every instance');
 const nodes=new Map();
 for(const n of raw.nodes){
  fail(typeof n.id==='string'&&ID.test(n.id)&&records.has(n.id)&&!nodes.has(n.id)&&positive(n.weight)&&positive(n.capacity)&&typeof n.foundation==='boolean'&&Array.isArray(n.supports)&&n.supports.length<=16,'Invalid support node');
  fail(n.foundation?n.supports.length===0:n.supports.length>0,'Foundation cannot depend on another piece; nonfoundation needs explicit supports');
  const seen=new Set();
  for(const a of n.supports){fail(a&&typeof a.id==='string'&&ID.test(a.id)&&records.has(a.id)&&a.id!==n.id&&!seen.has(a.id)&&positive(a.share),'Invalid support edge');seen.add(a.id)}
  nodes.set(n.id,{...n,supports:n.supports.map(x=>({...x})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)});
 }
 // Dependencies-first order; reject cycles even when currently fractured.
 const pending=new Map([...nodes].map(([id,n])=>[id,n.supports.length])),dependents=new Map([...nodes.keys()].map(id=>[id,[]]));
 for(const [id,n] of nodes)for(const a of n.supports)dependents.get(a.id).push(id);
 const ready=[...nodes.keys()].filter(id=>pending.get(id)===0).sort(),order=[];
 while(ready.length){const id=ready.shift();order.push(id);for(const child of dependents.get(id)){const left=pending.get(child)-1;pending.set(child,left);if(left===0){ready.push(child);ready.sort()}}}
 fail(order.length===nodes.size,'Cyclic support graph');
 return {profile:structuredClone(raw),records,nodes,order};
}
export function initialHealth(graph,threshold){
 return new Map([...graph.records].map(([id,p])=>[id,p.state==='fractured'?0:p.state==='damaged'?p.maxHealth*threshold:p.maxHealth]));
}
// One deterministic monotonic collapse pass; redistribution after every
// simultaneous failure is essential (redundant supports may overload).
export function collapse(graph,health,threshold){
 const {nodes,records,order,profile}=graph,broken=[];
 for(let pass=0;pass<=order.length;pass++){
  const rooted=new Set(),load=new Map(),fails=new Map();
  for(const id of order){
   if(health.get(id)<=0)continue;
   const n=nodes.get(id);if(n.foundation||n.supports.some(a=>rooted.has(a.id)))rooted.add(id);
   else fails.set(id,'unsupported');
   load.set(id,n.weight);
  }
  for(let i=order.length-1;i>=0;i--){
   const id=order[i];if(!rooted.has(id))continue;
   const n=nodes.get(id),valid=n.supports.filter(a=>rooted.has(a.id)),sum=valid.reduce((z,a)=>z+a.share,0);
   for(const a of valid)load.set(a.id,load.get(a.id)+load.get(id)*a.share/sum);
  }
  for(const id of order)if(rooted.has(id)){
   const n=nodes.get(id),cap=n.capacity*(stateFor(health.get(id),records.get(id).maxHealth,threshold)==='damaged'?profile.damagedCapacity:1);
   if(load.get(id)>cap+1e-8)fails.set(id,'overload');
  }
  if(!fails.size)return {health,broken,loads:Object.fromEntries(load),passes:pass};
  for(const id of order)if(fails.has(id)){health.set(id,0);broken.push({id,reason:fails.get(id),pass:pass+1})}
 }
 throw Error('Collapse failed to converge');
}
```

### `src/kinds/structure/advanced/runtime.js`

```js
import {validateSupport,initialHealth,collapse,stateFor} from './support-graph.js';
const ID=/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const LEDGER=4096;
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite3=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
export class StructuralRuntime{
 constructor(manifest,profile,{commitStates=()=>true}={}){
  this.manifest=structuredClone(manifest);this.graph=validateSupport(this.manifest,profile);
  this.health=initialHealth(this.graph,manifest.damagedAt);this.events=new Map();this.sequence=0;this.busy=false;this.commitStates=commitStates;
  const baseline=collapse(this.graph,new Map(this.health),manifest.damagedAt);
  fail(!baseline.broken.length,'Authored starting structure is unsupported/overloaded; fix profile or start states');
 }
 state(id,h=this.health){const record=this.graph.records.get(id);if(!record)throw Error('Unknown instance');return stateFor(h.get(id),record.maxHealth,this.manifest.damagedAt)}
 changes(next){return this.graph.order.filter(id=>this.state(id)!==this.state(id,next)).map(id=>({id,from:this.state(id),state:this.state(id,next),health:next.get(id)}))}
 commit(next,changes,context){
  fail(!this.busy,'Concurrent structure transaction');this.busy=true;
  try{
   // Adapter must install all changes atomically or refuse without mutation.
   if(changes.length){const result=this.commitStates(changes,context);fail(result===true,'Host rejected structure state transaction')}
   this.health=next;
  }finally{this.busy=false}
 }
 transact({eventId,operations,point=[0,0,0],impulse=[0,0,0]},{repair=false}={}){
  fail(!this.busy,'Concurrent structure transaction');
  fail(typeof eventId==='string'&&ID.test(eventId)&&Array.isArray(operations)&&operations.length>0&&operations.length<=2000&&finite3(point)&&finite3(impulse),'Invalid structure event');
  if(this.events.has(eventId))return {duplicate:true,sequence:this.sequence,changes:[],collapsed:[]};
  const next=new Map(this.health),targets=new Set();
  for(const {id,amount} of operations){
   fail(this.graph.records.has(id)&&!targets.has(id)&&Number.isFinite(amount)&&amount>0&&amount<=1e6,'Invalid or duplicate operation');
   targets.add(id);const max=this.graph.records.get(id).maxHealth;
   next.set(id,Math.min(max,Math.max(0,next.get(id)+(repair?amount:-amount))));
  }
  const result=collapse(this.graph,next,this.manifest.damagedAt);
  // A repair may not collapse unrelated components or report a repair that
  // immediately fails. Restore all needed supporting pieces in one event.
  if(repair)fail(result.broken.length===0,'Repair does not produce a stable structure');
  const changes=this.changes(next),context={eventId,repair,point:[...point],impulse:[...impulse],collapsed:result.broken};
  this.commit(next,changes,context);
  this.events.set(eventId,++this.sequence);if(this.events.size>LEDGER)this.events.delete(this.events.keys().next().value);
  return {duplicate:false,sequence:this.sequence,changes,collapsed:result.broken,loads:result.loads};
 }
 damage(event){return this.transact(event)}
 repair(event){return this.transact(event,{repair:true})}
 save(){
  return {version:1,kind:'structure-runtime',kitRevision:this.manifest.kitRevision,manifestSha256:this.manifest.current.sha256,
   supportProfile:structuredClone(this.graph.profile),sequence:this.sequence,health:Object.fromEntries(this.health),events:[...this.events]};
 }
 restore(data){
  fail(!this.busy&&data?.version===1&&data.kind==='structure-runtime'&&data.kitRevision===this.manifest.kitRevision&&data.manifestSha256===this.manifest.current.sha256&&JSON.stringify(data.supportProfile)===JSON.stringify(this.graph.profile),'Wrong runtime/support revision');
  fail(Number.isSafeInteger(data.sequence)&&data.sequence>=0&&data.health&&Object.keys(data.health).length===this.health.size&&Array.isArray(data.events)&&data.events.length<=LEDGER,'Invalid save');
  const next=new Map();for(const [id,p] of this.graph.records){const h=data.health[id];fail(Number.isFinite(h)&&h>=0&&h<=p.maxHealth,'Invalid saved health');next.set(id,h)}
  let prior=0;const events=new Map();for(const row of data.events){fail(Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&ID.test(row[0])&&!events.has(row[0])&&Number.isSafeInteger(row[1])&&row[1]>prior&&row[1]<=data.sequence,'Invalid event ledger');events.set(row[0],row[1]);prior=row[1]}
  const stable=collapse(this.graph,new Map(next),this.manifest.damagedAt);fail(!stable.broken.length,'Saved structure is unstable');
  this.commit(next,this.changes(next),{restore:true,point:[0,0,0],impulse:[0,0,0],collapsed:[]});this.events=events;this.sequence=data.sequence;return true;
 }
 report(){const r=collapse(this.graph,new Map(this.health),this.manifest.damagedAt);return {sequence:this.sequence,loads:r.loads,pieces:this.graph.order.map(id=>({id,health:this.health.get(id),state:this.state(id)}))}}
}
```

### `src/kinds/structure/advanced/architecture-pieces.js`

```js
// Original modular forms, coordinates in meters, +Y up / exterior +Z.
// Box solids also define exact collision. Decorative bits are recessed or
// explicitly non-blocking; glass is visual until a separate gameplay pane.
const B=(center,size,mat='mat_ext',extra={})=>({center,size,mat,...extra});
const edge=(health,boxes)=>({slot:'edge',health,boxes}),vertex=(health,boxes)=>({slot:'vertex',health,boxes}),plane=(health,boxes)=>({slot:'plane',health,boxes});
const frame=(width,bottom,top)=>{
 const side=(2-width)/2,mid=(width+side)/2;
 return [B([-mid,1.5,0],[side,3,.25]),B([mid,1.5,0],[side,3,.25]),
  ...(bottom>0?[B([0,bottom/2,0],[width,bottom,.25])]:[]),B([0,(3+top)/2,0],[width,3-top,.25])];
};
function brickRelief(){
 const out=[];for(let row=0;row<9;row++)for(let col=0;col<4;col++){
  const x=-.75+col*.5,y=.166+row/3;out.push(B([x,y,.129],[.48,.305,.014],row%3===0&&col%2===0?'mat_trim':'mat_ext',{decor:true}));
 }return out;
}
const tile=()=>Array.from({length:16},(_,i)=>B([-.75+(i%4)*.5,-.0075,-.75+Math.floor(i/4)*.5],[.49,.015,.49],i%5===0?'mat_trim':'mat_int',{decor:true}));
export const architecture={
 masonry_wall:edge(150,[B([0,1.5,0],[2,3,.25],'mat_ext',{exterior:true}),...brickRelief()]),
 tall_window:edge(95,[...frame(1.25,.55,2.6),B([0,1.575,0],[1.25,2.05,.018],'mat_glass'),B([0,1.575,0],[.06,2.05,.10],'mat_trim'),B([0,1.55,0],[1.25,.06,.10],'mat_trim')]),
 double_window:edge(105,[B([-.87,1.5,0],[.26,3,.25]),B([.87,1.5,0],[.26,3,.25]),B([0,1.5,0],[.20,3,.25],'mat_trim'),B([0,.4,0],[1.48,.8,.25]),B([0,2.75,0],[1.48,.5,.25]),
  B([-.42,1.65,0],[.64,1.7,.018],'mat_glass'),B([.42,1.65,0],[.64,1.7,.018],'mat_glass')]),
 framed_door:edge(100,[...frame(1.24,0,2.40),B([-.64,1.2,0],[.04,2.4,.27],'mat_trim'),B([.64,1.2,0],[.04,2.4,.27],'mat_trim'),B([0,2.42,0],[1.28,.04,.27],'mat_trim')]),
 stepped_arch:edge(125,[B([-.81,1.5,0],[.38,3,.25]),B([.81,1.5,0],[.38,3,.25]),B([0,2.87,0],[1.24,.26,.25]),
  B([-.51,2.45,0],[.22,.58,.25]),B([.51,2.45,0],[.22,.58,.25]),B([-.35,2.63,0],[.14,.24,.25]),B([.35,2.63,0],[.14,.24,.25])]),
 balcony_railing:edge(40,[B([0,1.05,0],[2,.10,.12],'mat_trim'),B([0,.1,0],[2,.08,.1],'mat_trim'),...Array.from({length:7},(_,i)=>B([-.93+i*.31,.58,0],[.065,.96,.065],'mat_trim'))]),
 interior_partition:edge(70,[B([0,1.5,0],[2,3,.12],'mat_int'),B([0,.06,0],[2,.12,.15],'mat_trim'),B([0,2.94,0],[2,.12,.15],'mat_trim')]),
 overhead_beam:edge(130,[B([0,2.79,0],[2,.42,.25],'mat_trim'),B([-.65,2.56,0],[.28,.12,.22],'mat_trim'),B([.65,2.56,0],[.28,.12,.22],'mat_trim')]),
 stone_column:vertex(220,[B([0,.11,0],[.44,.22,.44],'mat_trim'),B([0,1.5,0],[.32,2.56,.32]),B([0,2.89,0],[.44,.22,.44],'mat_trim')]),
 timber_column:vertex(160,[B([0,1.5,0],[.25,3,.25],'mat_trim'),B([0,.13,0],[.34,.26,.34],'mat_int'),B([0,2.87,0],[.34,.26,.34],'mat_int')]),
 tiled_floor:plane(140,[B([0,-.1175,0],[2,.235,2],'mat_int'),...tile()]),
 flat_roof:plane(125,[B([0,.13,0],[2,.26,2],'mat_trim'),B([0,.31,0],[1.98,.10,1.98],'mat_ext'),B([-.94,.48,0],[.12,.24,2],'mat_trim'),B([.94,.48,0],[.12,.24,2],'mat_trim')]),
 deck_panel:plane(115,[B([0,-.11,0],[2,.22,2],'mat_trim'),...Array.from({length:8},(_,i)=>B([-.875+i*.25,-.006,0],[.24,.012,1.98],'mat_int',{decor:true}))])
};
```

### `src/kinds/structure/advanced/architecture-mesh.js`

```js
import {packGlb} from '../../../avatar.js';
import {sha256} from '../hash.js';
import {architecture} from './architecture-pieces.js';
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
// UVs, crisp face normals, actual bounded meshes, no Lambert/VRM extensions.
export function architectureGlb(name,state,parts){
 const doc={asset:{version:'2.0',generator:'MAZAT architecture generator',extras:{mazat:{kind:'structure',piece:name,state,schemaVersion:1}}},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 let length=0;const chunks=[],materials=new Map();
 function accessor(array,type,components,semantic){
  const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);let padding=(4-length%4)%4;if(padding){chunks.push(new Uint8Array(padding));length+=padding}
  const v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,target:34962})-1;chunks.push(bytes);length+=bytes.length;
  const a={bufferView:v,componentType:5126,count:array.length/components,type};
  if(semantic==='POSITION'){a.min=Array(components).fill(Infinity);a.max=Array(components).fill(-Infinity);for(let i=0;i<array.length;i++){const j=i%components;a.min[j]=Math.min(a.min[j],array[i]);a.max[j]=Math.max(a.max[j],array[i])}}
  return doc.accessors.push(a)-1;
 }
 function material(name){
  if(!materials.has(name)){const glass=name==='mat_glass';materials.set(name,doc.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[.65,.65,.65,glass?.30:1],metallicFactor:0,roughnessFactor:glass?.18:.80},...(glass?{alphaMode:'BLEND',doubleSided:true}:{})})-1)}
  return materials.get(name);
 }
 for(const b of parts){
  const groups=new Map();
  for(const n of normals){
   const axis=n.findIndex(x=>x!==0),u=(axis+1)%3,v=(axis+2)%3,mat=b.exterior&&axis===2&&n[2]===-1?'mat_int':b.mat;
   const g=groups.get(mat)??{pos:[],norm:[],uv:[]};groups.set(mat,g);
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
   for(const j of n[axis]>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]){
    const [x,y]=corners[j],p=[0,0,0];p[axis]=n[axis]*b.size[axis]/2;p[u]=x*b.size[u]/2;p[v]=y*b.size[v]/2;
    g.pos.push(...p);g.norm.push(...n);g.uv.push((x+1)/2,(y+1)/2);
   }
  }
  const primitives=[...groups].map(([mat,g])=>({attributes:{POSITION:accessor(new Float32Array(g.pos),'VEC3',3,'POSITION'),NORMAL:accessor(new Float32Array(g.norm),'VEC3',3),TEXCOORD_0:accessor(new Float32Array(g.uv),'VEC2',2)},material:material(mat)}));
  const mesh=doc.meshes.push({primitives})-1;
  doc.scenes[0].nodes.push(doc.nodes.push({name:b.id,mesh,translation:b.center,extras:{mazat:{role:b.role,chunkId:b.id}}})-1);
 }
 doc.buffers[0].byteLength=length;return packGlb(doc,chunks,length);
}
function split(b){
 const axes=[0,1,2].sort((a,c)=>b.size[c]-b.size[a]),axis=axes[0],other=axes[1],out=[];
 // Thick solids split in 2x2; thin poles/panes split lengthwise. Bounded,
 // irregular deterministic rectangular cut; not physically exact fracture.
 const cuts=b.size[axis]>.7&&b.size[other]>.5?[[0,.43,1],[0,.56,1]]:[[0,.19,.47,.76,1],[0,1]];
 for(let i=0;i<cuts[0].length-1;i++)for(let j=0;j<cuts[1].length-1;j++){
  const c=b.center.slice(),s=b.size.slice();
  for(const [a,k,f] of [[axis,i,cuts[0]],[other,j,cuts[1]]]){c[a]+=b.size[a]*((f[k]+f[k+1])/2-.5);s[a]*=f[k+1]-f[k]}
  out.push({...b,center:c,size:s.map(x=>Math.max(x*.984,x-.004))});
 }return out;
}
function stateParts(def,state){
 const indexed=(parts,fractured)=>parts.map((b,i)=>({...b,id:(fractured?(b.mat==='mat_glass'?'shard_':'chunk_'):b.decor?'detail_':'solid_')+String(i).padStart(2,'0'),role:fractured?(b.mat==='mat_glass'?'shard':'chunk'):b.decor?'detail':'static'}));
 if(state==='intact')return indexed(def.boxes,false);
 const bits=def.boxes.filter(b=>!b.decor).flatMap(split);
 if(state==='fractured')return indexed(bits,true);
 const solid=bits.filter(b=>b.mat!=='mat_glass');
 return indexed(solid.filter((b,i)=>i!==Math.floor(solid.length*.37)&&i!==solid.length-1),false);
}
export async function makeArchitectureLibrary(){
 const kit={cell:[2,3],thickness:.25,pieces:{}},files=new Map();
 for(const [name,def] of Object.entries(architecture)){
  const p={slot:def.slot,health:def.health,license:{author:'Original MAZAT architecture generated for Doc',license:'CC0-1.0',source:'Procedural geometry architecture-pieces.js + architecture-mesh.js'},states:{}};
  for(const state of ['intact','damaged','fractured']){
   const parts=stateParts(def,state),bytes=architectureGlb(name,state,parts),sha=await sha256(bytes),file=sha+'.glb';
   const shape=b=>({id:b.id,center:b.center,size:b.size,material:b.mat});
   const colliders=state==='fractured'?[]:parts.filter(b=>!b.decor&&b.mat!=='mat_glass').map(shape),chunks=state==='fractured'?parts.map(shape):[];
   if(colliders.length>64||chunks.length>64)throw Error('Piece collision/chunk budget '+name);
   files.set(file,bytes);p.states[state]={file,sha256:sha,bytes:bytes.length,colliders,chunks};
  }kit.pieces[name]=p;
 }
 kit.revision=await sha256(new TextEncoder().encode(JSON.stringify(kit)));
 const index={version:1,kits:{architectural_kit:kit}};
 files.set('index.json',new TextEncoder().encode(JSON.stringify(index,null,2)));return {index,files};
}
```

### `src/kinds/structure/advanced/instance-batches.js`

```js
import * as T from 'three';
// Opt-in optimization for static opaque repeated geometry only. Originals
// retain identity for editor selection/ownership. No collider changes.
export class StructureInstanceBatches{
 constructor(root,{min=3}={}){this.root=root;this.min=min;this.group=null;this.hidden=[];this.stats={batches:0,meshes:0}}
 clear(){
  for(const m of this.hidden)m.visible=true;this.hidden=[];
  if(this.group){this.group.removeFromParent();for(const m of this.group.children)m.dispose();this.group=null}
  this.stats={batches:0,meshes:0};
 }
 build(){
  this.clear();const root=this.root;root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert(),groups=new Map();
  root.traverse(m=>{
   if(!m.isMesh||m.isSkinnedMesh||m.isInstancedMesh||m.morphTargetInfluences?.length||Array.isArray(m.material)||!m.material||m.material.transparent||m.material.alphaTest>0||m.material.isShaderMaterial||m.geometry?.morphAttributes?.position?.length||m.renderOrder!==0||m.onBeforeRender!==T.Object3D.prototype.onBeforeRender)return;
   for(let x=m;x;x=x.parent){if(!x.visible)return;if(x===root)break}
   const matrix=inverse.clone().multiply(m.matrixWorld);if(!matrix.elements.every(Number.isFinite)||matrix.determinant()<=0)return;
   const key=[m.geometry.uuid,m.material.uuid,m.castShadow,m.receiveShadow,m.layers.mask,m.frustumCulled].join('/');
   const list=groups.get(key)??[];list.push({m,matrix});groups.set(key,list);
  });
  this.group=new T.Group();this.group.name='MAZAT_StaticInstanceBatches';
  for(const list of groups.values()){
   if(list.length<this.min)continue;const first=list[0].m,batch=new T.InstancedMesh(first.geometry,first.material,list.length);
   batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;batch.layers.mask=first.layers.mask;batch.frustumCulled=first.frustumCulled;
   batch.userData.sources=list.map(x=>x.m);
   list.forEach(({m,matrix},i)=>{batch.setMatrixAt(i,matrix);m.visible=false;this.hidden.push(m)});
   batch.instanceMatrix.needsUpdate=true;batch.computeBoundingBox();batch.computeBoundingSphere();this.group.add(batch);
   this.stats.batches++;this.stats.meshes+=list.length;
  }
  root.add(this.group);return {...this.stats};
 }
 source(intersection){return intersection.object.userData.sources?.[intersection.instanceId]??intersection.object}
}
```

### `tools/kinds/advanced/generate-architecture.mjs`

```js
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {makeArchitectureLibrary} from '../../../src/kinds/structure/advanced/architecture-mesh.js';
import {validateIndex,validateProject} from '../../../src/kinds/structure/schema.js';
import {buildStructureKit} from '../../../src/kinds/structure/build.js';
import {validateSupport,collapse,initialHealth} from '../../../src/kinds/structure/advanced/support-graph.js';
const root=resolve(process.argv[2]??'generated-architecture'),{index,files}=await makeArchitectureLibrary(),kit=index.kits.architectural_kit;validateIndex(index);
const project={kind:'structure',schemaVersion:1,name:'Stone Arcade Workshop',kit:'architectural_kit',kitRevision:kit.revision,grid:{cell:[2,3],thickness:.25},palette:{mat_ext:'#b9a58d',mat_int:'#e3d5bb',mat_trim:'#605649',mat_glass:'#82b9ce'},pieces:[],destruction:{damagedAt:.5}};
const add=(id,piece,cell,facing=0)=>project.pieces.push({id,piece,cell,facing,state:'intact'});
for(let i=0;i<2;i++){add('floor'+i,'tiled_floor',[i,0,0]);add('roof'+i,'flat_roof',[i,1,0]);add('back'+i,'masonry_wall',[i,0,1]);}
add('front0','stepped_arch',[0,0,0]);add('front1','tall_window',[1,0,0]);add('left','framed_door',[0,0,1],90);add('right','double_window',[2,0,1],90);
add('p0','stone_column',[0,0,0]);add('p1','timber_column',[1,0,0]);add('p2','stone_column',[2,0,0]);
validateProject(project,index);const packed=await buildStructureKit(project,index,async name=>files.get(name));
const profile={kind:'structure-support',version:1,kitRevision:kit.revision,manifestSha256:packed.manifest.current.sha256,damagedCapacity:.55,nodes:project.pieces.map(p=>{
 const roof=p.id.startsWith('roof'),i=Number(p.id.at(-1)),supports=roof?[{id:'p'+i,share:1},{id:'p'+(i+1),share:1},{id:'back'+i,share:1}]:[];
 return {id:p.id,weight:roof?14:8,capacity:p.id.startsWith('p')?38:p.id.startsWith('back')?35:25,foundation:!roof,supports};
})};
const graph=validateSupport(packed.manifest,profile);if(collapse(graph,initialHealth(graph,.5),.5).broken.length)throw Error('Unstable demo support profile');
async function save(dir,entries){await mkdir(dir,{recursive:true});for(const [name,data] of entries){
 const path=join(dir,name);await mkdir(resolve(path,'..'),{recursive:true});try{await writeFile(path,data,{flag:'wx'})}catch(e){if(e.code!=='EEXIST'||!Buffer.from(data).equals(await readFile(path)))throw Error('Refusing to overwrite '+path)}
}}
await save(join(root,'library'),files);await save(join(root,'demo'),packed.files);
await save(join(root,'demo'),new Map([['support.json',Buffer.from(JSON.stringify(profile,null,2))]]));
await save(root,new Map([['stone-arcade.structure.json',Buffer.from(JSON.stringify(project,null,2))]]));
console.log('ARCHITECTURE OK',Object.keys(kit.pieces).length,'pieces',files.size-1,'states',project.pieces.length,'placed instances');
```

### `tools/kinds/advanced/author-architecture.py`

```python
"""Build editable Blender collections from exact generated GLB states.
blender -b --python tools/kinds/advanced/author-architecture.py -- LIBRARY NEW.blend
Y-up engine coords -> Blender Z-up: (x,y,z) -> (x,-z,y).
"""
import bpy, json, sys
from pathlib import Path
args=sys.argv[sys.argv.index("--")+1:]
root,out=Path(args[0]).resolve(),Path(args[1]).resolve()
if out.exists(): raise RuntimeError("Refusing to overwrite "+str(out))
index=json.loads((root/"index.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.unit_settings.scale_length=1
states=triangles=guides=0
for key,kit in index["kits"].items():
    parent=bpy.data.collections.new(key)
    scene.collection.children.link(parent)
    for name,definition in kit["pieces"].items():
        for state,spec in definition["states"].items():
            before=set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(root/spec["file"]))
            objects=set(bpy.data.objects)-before
            collection=bpy.data.collections.new(name+"__"+state)
            parent.children.link(collection)
            guide=bpy.data.collections.new(name+"__"+state+"__COLLISION_GUIDES")
            collection.children.link(guide)
            for obj in objects:
                for old in list(obj.users_collection):old.objects.unlink(obj)
                collection.objects.link(obj)
                obj["mazat_piece"]=name
                obj["mazat_state"]=state
                if obj.type=="MESH":
                    if not obj.data.uv_layers:raise RuntimeError("Missing UV: "+obj.name)
                    obj.data.calc_loop_triangles()
                    triangles+=len(obj.data.loop_triangles)
            for shape in spec["colliders"]+spec["chunks"]:
                x,y,z=shape["center"]
                sx,sy,sz=shape["size"]
                bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,y))
                obj=bpy.context.object
                obj.name=shape["id"]+"__guide"
                obj.dimensions=(sx,sz,sy)
                bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
                for old in list(obj.users_collection):old.objects.unlink(obj)
                guide.objects.link(obj)
                obj.display_type="WIRE"
                obj.hide_render=True
                obj["mazat_guide"]=True
                guides+=1
            guide.hide_render=True
            guide.hide_viewport=True
            collection.hide_viewport=states!=0
            collection.hide_render=states!=0
            collection["mazat_sha256"]=spec["sha256"]
            collection["mazat_shapes"]=json.dumps({"colliders":spec["colliders"],"chunks":spec["chunks"]})
            states+=1
out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
print(f"MAZAT ARCHITECTURE BLENDER OK {states} states {triangles} triangles {guides} collision guides")
```

### `tools/kinds/advanced/merge-catalogs.mjs`

```js
import {readFile,mkdir,writeFile,readdir,lstat,copyFile,rm} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {validateIndex} from '../../../src/kinds/structure/schema.js';
import {readStatic} from '../../../src/kinds/structure/glb.js';
import {sha256} from '../../../src/kinds/structure/hash.js';
async function readLibrary(dir){
 if(!(await lstat(dir)).isDirectory()||(await lstat(join(dir,'index.json'))).isSymbolicLink())throw Error('Invalid or linked catalog');
 const index=validateIndex(JSON.parse(await readFile(join(dir,'index.json'),'utf8'))),files=new Map();
 for(const [id,k] of Object.entries(index.kits)){
  const {revision,...rest}=k;if(await sha256(new TextEncoder().encode(JSON.stringify(rest)))!==revision)throw Error('Revision mismatch '+id);
  for(const p of Object.values(k.pieces))for(const s of Object.values(p.states)){
   if(files.has(s.file)){if(files.get(s.file).length!==s.bytes)throw Error('Conflicting state length');continue}
   const src=join(dir,s.file);if(!(await lstat(src)).isFile())throw Error('Linked/nonregular state');
   const bytes=await readFile(src);if(bytes.length!==s.bytes||await sha256(bytes)!==s.sha256)throw Error('State hash mismatch');readStatic(bytes);files.set(s.file,bytes)
  }
 }
 if((await readdir(dir)).some(name=>name!=='index.json'&&!files.has(name)))throw Error('Unreferenced source catalog file');
 return {index,files};
}
export async function mergeCatalogs(left,right,destination){
 const a=await readLibrary(resolve(left)),b=await readLibrary(resolve(right)),out=resolve(destination);
 const kits={...a.index.kits};for(const [id,k] of Object.entries(b.index.kits)){if(Object.hasOwn(kits,id)&&JSON.stringify(kits[id])!==JSON.stringify(k))throw Error('Conflicting kit revision '+id);kits[id]=k}
 const index=validateIndex({version:1,kits}),files=new Map([...a.files,...b.files]);
 // Reserve the destination name, stage all bytes in a sibling dir, rename
 // only into our own empty reservation. No in-place library mutation.
 await mkdir(out);const stage=join(dirname(out),'.mazat-merge-'+randomUUID());
 try{
  await mkdir(stage);
  for(const [name,bytes] of files)await writeFile(join(stage,name),bytes,{flag:'wx'});
  await writeFile(join(stage,'index.json'),JSON.stringify(index,null,2)+'\n',{flag:'wx'});
  await readLibrary(stage);
  if((await readdir(out)).length)throw Error('Destination changed during merge');
  // Rename to a reserved empty directory works on POSIX, but Windows may
  // refuse replacing even an empty directory. Publish index last instead.
  for(const name of files.keys())await copyFile(join(stage,name),join(out,name),constants.COPYFILE_EXCL);
  await copyFile(join(stage,'index.json'),join(out,'index.json'),constants.COPYFILE_EXCL);await rm(stage,{recursive:true});return {kits:Object.keys(kits),states:files.size,output:out};
 }catch(e){await rm(stage,{recursive:true,force:true});throw Error('Merge failed; inspect/remove NEW incomplete output only: '+out,{cause:e})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [a,b,out]=process.argv.slice(2);if(!a||!b||!out)throw Error('Usage: node merge-catalogs.mjs EXISTING_CATALOG NEW_CATALOG NEW_OUTPUT_DIR');
 console.log(JSON.stringify(await mergeCatalogs(a,b,out),null,2));
}
```

### `tools/kinds/advanced/export-supported.mjs`

```js
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {buildStructureKit} from '../../../src/kinds/structure/build.js';
import {StructuralRuntime} from '../../../src/kinds/structure/advanced/runtime.js';
const [projectPath,library,supportPath,output]=process.argv.slice(2);
if(!projectPath||!library||!supportPath||!output)throw Error('Usage: node export-supported.mjs PROJECT LIBRARY SUPPORT_JSON NEW_OUTPUT');
const project=JSON.parse(await readFile(projectPath,'utf8')),index=JSON.parse(await readFile(join(library,'index.json'),'utf8')),profile=JSON.parse(await readFile(supportPath,'utf8'));
const result=await buildStructureKit(project,index,name=>readFile(join(library,name)));new StructuralRuntime(result.manifest,profile);
result.files.set('support.json',Buffer.from(JSON.stringify(profile,null,2)));
for(const file of ['structure_world.gd','destructible_piece.gd','mazat_toon.gdshader','support_graph.gd','advanced_world.gd','verify_advanced.gd','verify_structures.gd','apply_structure_toon.gd']){
 result.files.set('addons/mazat_structures/'+file,await readFile(new URL('../../../src/integration/godot-structures/'+file,import.meta.url)));
}
const root=resolve(output);await mkdir(root);for(const [name,data] of result.files){const path=join(root,name);await mkdir(dirname(path),{recursive:true});await writeFile(path,data,{flag:'wx'})}
console.log('MAZAT SUPPORTED STRUCTURE EXPORTED',result.files.size,root);
```

### `src/integration/godot-structures/support_graph.gd`

```gdscript
extends RefCounted
## Deterministic fictional support graph. Same dependency order and repeated
## collapse rule as src/kinds/structure/advanced/support-graph.js.
var records: Dictionary = {}
var nodes: Dictionary = {}
var order: Array = []
var profile: Dictionary = {}
var threshold: float
var visited: Dictionary = {}
var visiting: Dictionary = {}
static func positive(x: Variant) -> bool:
	return (x is float or x is int) and is_finite(float(x)) and x > 0 and x <= 1000000.0
static func valid_id(x: Variant) -> bool:
	if not x is String: return false
	var regex := RegEx.new()
	regex.compile("^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$")
	return regex.search(x) != null
func setup(manifest: Dictionary, raw: Dictionary) -> bool:
	records.clear(); nodes.clear(); order.clear(); visited.clear(); visiting.clear()
	if manifest.get("kind") != "structure" or manifest.get("version") != 1 or not manifest.get("pieces") is Array or manifest.pieces.size() < 1 or manifest.pieces.size() > 2000: return false
	if raw.get("kind") != "structure-support" or raw.get("version") != 1 or raw.get("kitRevision") != manifest.get("kitRevision") or raw.get("manifestSha256") != manifest.get("current", {}).get("sha256"): return false
	if not raw.get("nodes") is Array or not positive(raw.get("damagedCapacity")) or raw.damagedCapacity > 1 or not positive(manifest.get("damagedAt")) or manifest.damagedAt >= 1: return false
	profile = raw.duplicate(true); threshold = manifest.damagedAt
	for p in manifest.pieces:
		if not p is Dictionary or not valid_id(p.get("pieceId")) or records.has(p.pieceId) or not positive(p.get("maxHealth")) or not p.get("state") in ["intact","damaged","fractured"]: return false
		records[p.pieceId] = p
	if raw.nodes.size() != records.size(): return false
	for item in raw.nodes:
		if not item is Dictionary or not valid_id(item.get("id")) or not records.has(item.id) or nodes.has(item.id) or not positive(item.get("weight")) or not positive(item.get("capacity")) or not item.get("foundation") is bool or not item.get("supports") is Array or item.supports.size() > 16: return false
		if (item.foundation and not item.supports.is_empty()) or (not item.foundation and item.supports.is_empty()): return false
		var seen := {}
		for edge in item.supports:
			if not edge is Dictionary or not valid_id(edge.get("id")) or not records.has(edge.id) or edge.id == item.id or seen.has(edge.id) or not positive(edge.get("share")): return false
			seen[edge.id] = true
		var n: Dictionary = item.duplicate(true)
		n.supports.sort_custom(func(a,b): return a.id < b.id)
		nodes[n.id] = n
	var remaining := {}; var dependents := {}; var ready := []
	for id in nodes:
		remaining[id]=nodes[id].supports.size();dependents[id]=[]
		if remaining[id]==0:ready.append(id)
	for id in nodes:
		for edge in nodes[id].supports:dependents[edge.id].append(id)
	ready.sort()
	while not ready.is_empty():
		var id: String=ready.pop_front();order.append(id)
		for child in dependents[id]:
			remaining[child]-=1
			if remaining[child]==0:ready.append(child);ready.sort()
	return order.size()==nodes.size()
func state_for(id: String, hp: Dictionary) -> String:
	var h: float = hp[id]
	return "fractured" if h <= 0 else "damaged" if h <= float(records[id].maxHealth)*threshold else "intact"
func initial_health() -> Dictionary:
	var hp := {}
	for id in records:
		var p: Dictionary = records[id]
		hp[id] = 0.0 if p.state == "fractured" else float(p.maxHealth)*threshold if p.state == "damaged" else float(p.maxHealth)
	return hp
func solve(health: Dictionary) -> Dictionary:
	var hp := health.duplicate()
	var broken: Array = []
	for pass_index in range(order.size()+1):
		var rooted := {}; var loads := {}; var failed := {}
		for id in order:
			if hp[id] <= 0: continue
			var n: Dictionary = nodes[id]; var supported: bool = n.foundation
			for edge in n.supports:
				if rooted.has(edge.id): supported = true
			if supported: rooted[id] = true
			else: failed[id] = "unsupported"
			loads[id] = float(n.weight)
		for i in range(order.size()-1,-1,-1):
			var id: String = order[i]
			if not rooted.has(id): continue
			var total := 0.0
			for edge in nodes[id].supports:
				if rooted.has(edge.id): total += float(edge.share)
			if total > 0.0:
				for edge in nodes[id].supports:
					if rooted.has(edge.id): loads[edge.id] += float(loads[id])*float(edge.share)/total
		for id in order:
			if rooted.has(id):
				var cap: float = float(nodes[id].capacity)*(float(profile.damagedCapacity) if state_for(id,hp)=="damaged" else 1.0)
				if loads[id] > cap+0.00000001: failed[id] = "overload"
		if failed.is_empty(): return {"health":hp,"broken":broken,"loads":loads,"passes":pass_index}
		for id in order:
			if failed.has(id):
				hp[id] = 0.0
				broken.append({"id":id,"reason":failed[id],"pass":pass_index+1})
	return {}
```

### `src/integration/godot-structures/advanced_world.gd`

```gdscript
extends "res://addons/mazat_structures/structure_world.gd"
## Explicit opt-in controller. Engine-native collision / rigid bodies remain
## authoritative; no browser capsule simulation is duplicated here.
const Support = preload("res://addons/mazat_structures/support_graph.gd")
@export_flags_3d_physics var repair_actor_mask: int = 0
signal transaction_completed(result: Dictionary)
var graph: RefCounted
var health_map: Dictionary = {}
var event_ids: Dictionary = {}
var event_order: Array = []
var sequence := 0
var pending: Array = []
var scheduled := false
var busy := false

func configure_supported(manifest_path: String, profile_path: String, allow_raw := false) -> Error:
	var m = JSON.parse_string(FileAccess.get_file_as_string(manifest_path))
	var p = JSON.parse_string(FileAccess.get_file_as_string(profile_path))
	if not m is Dictionary or not p is Dictionary: return ERR_INVALID_DATA
	graph = Support.new()
	if not graph.setup(m,p): return ERR_INVALID_DATA
	health_map = graph.initial_health()
	var initial: Dictionary = graph.solve(health_map)
	if initial.is_empty() or not initial.broken.is_empty(): return ERR_INVALID_DATA
	persistent_debris = true
	return configure(manifest_path,allow_raw)

# Host submits one stable combat hit ID per building; queue to leave physics
# query callbacks before creating/removing collision objects.
func queue_event(event: Dictionary, repair := false) -> bool:
	if pending.size() >= 256 or graph == null: return false
	pending.append({"event":event.duplicate(true),"repair":repair})
	if not scheduled:
		scheduled = true
		call_deferred("flush_events")
	return true
func flush_events() -> void:
	scheduled = false
	var batch := pending.duplicate()
	pending.clear()
	for item in batch: transaction_completed.emit(apply_event(item.event,item.repair))
func damage(_id: String, _amount: float, _point: Vector3, _impulse: Vector3) -> bool:
	# Prevent the old single-piece API from silently bypassing the graph.
	push_warning("Use queue_event with a stable ID for advanced structures")
	return false

func reject(reason: String) -> Dictionary:
	return {"ok":false,"reason":reason,"sequence":sequence}
func event_id_valid(id: Variant) -> bool:
	if not id is String: return false
	var regex := RegEx.new()
	regex.compile("^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$")
	return regex.search(id) != null
func changes_for(next: Dictionary) -> Array:
	var changes := []
	for id in graph.order:
		var old: String = graph.state_for(id,health_map); var new_state: String = graph.state_for(id,next)
		if old != new_state: changes.append({"id":id,"from":old,"state":new_state,"health":next[id]})
	return changes
func preflight(changes: Array) -> String:
	var projected := live_chunks
	for change in changes:
		var piece: Node3D = pieces[change.id]
		if change.from == "fractured":
			for body in piece.active.get_children():
				if body is RigidBody3D: projected -= 1
		if change.state == "fractured": projected += piece.states.fractured.chunks.size()
		if change.state != "fractured" and not clear_repair(piece,change.state): return "repair occupied or actor collision mask unconfigured"
	if projected > max_live_chunks: return "debris capacity; retry after deliberate cleanup/repair"
	return ""
func clear_repair(piece: Node3D, state_name: String) -> bool:
	# Destruction may change a damaged mesh too; if the new solid shape is a
	# subset this is conservative. The actor mask is mandatory for repairs.
	if repair_actor_mask == 0: return false
	var exclude: Array[RID] = []
	for old in piece.active.get_children():
		if old is CollisionObject3D: exclude.append(old.get_rid())
	for b in piece.states[state_name].colliders:
		var q := PhysicsShapeQueryParameters3D.new()
		var shape := BoxShape3D.new(); shape.size = vec(b.size); q.shape = shape
		q.transform = piece.global_transform * Transform3D(Basis.IDENTITY,vec(b.center))
		q.collision_mask = repair_actor_mask; q.exclude = exclude
		q.collide_with_areas = false; q.collide_with_bodies = true
		if not get_world_3d().direct_space_state.intersect_shape(q,1).is_empty(): return false
	return true
func apply_event(event: Dictionary, repair := false) -> Dictionary:
	if busy or graph == null or pieces.is_empty(): return reject("unavailable or busy")
	var id = event.get("eventId")
	if not event_id_valid(id) or not event.get("operations") is Array or event.operations.is_empty() or event.operations.size() > 2000: return reject("invalid event")
	if event_ids.has(id): return {"ok":true,"duplicate":true,"sequence":sequence,"changes":[]}
	var point = event.get("point",Vector3.ZERO); var impulse = event.get("impulse",Vector3.ZERO)
	if not point is Vector3 or not impulse is Vector3 or not point.is_finite() or not impulse.is_finite(): return reject("invalid hit vectors")
	var proposed := health_map.duplicate(); var seen := {}
	for op in event.operations:
		if not op is Dictionary or not pieces.has(op.get("id")) or seen.has(op.id) or not Support.positive(op.get("amount")): return reject("invalid operation")
		seen[op.id] = true
		proposed[op.id] = clampf(float(proposed[op.id])+float(op.amount)*(1.0 if repair else -1.0),0.0,float(graph.records[op.id].maxHealth))
	var result: Dictionary = graph.solve(proposed)
	if result.is_empty() or (repair and not result.broken.is_empty()): return reject("unstable repair or invalid graph")
	var changes := changes_for(result.health)
	var why := preflight(changes)
	if why != "": return reject(why)
	commit_changes(result.health,changes,point,impulse,seen)
	sequence += 1; event_ids[id] = sequence; event_order.append(id)
	if event_order.size() > 4096: event_ids.erase(event_order.pop_front())
	for change in changes: piece_state_changed.emit(change.id,change.state)
	return {"ok":true,"duplicate":false,"changes":changes,"collapsed":result.broken,"sequence":sequence}
func commit_changes(next: Dictionary, changes: Array, point: Vector3, impulse: Vector3, direct: Dictionary = {}) -> void:
	busy = true
	# Repair before fracture so removed persistent chunks release capacity.
	var direct_count := 0
	for change in changes:
		if change.state=="fractured" and direct.has(change.id): direct_count+=1
	var sorted := changes.duplicate(); sorted.sort_custom(func(a,b): return int(a.state == "fractured") < int(b.state == "fractured"))
	for change in sorted:
		var piece: Node3D = pieces[change.id]
		piece.health = next[change.id]; piece.state = change.state
		piece.rebuild(point,impulse/maxf(1.0,direct_count) if direct.has(change.id) else Vector3.ZERO)
	for id in pieces: pieces[id].health = next[id]
	health_map = next.duplicate()
	busy = false

# Versioned game save separate from authoring recipe. Persist every admitted
# rigid fragment's local transform, velocities and sleeping state.
func save_supported() -> Dictionary:
	var debris := {}
	for id in pieces:
		var piece: Node3D = pieces[id]
		if piece.state != "fractured": continue
		var fragments := {}
		for body in piece.active.get_children():
			if body is RigidBody3D:
				var q: Quaternion = body.quaternion
				fragments[str(body.name)] = {"position":array3(body.position),"rotation":[q.x,q.y,q.z,q.w],"linear":array3(body.linear_velocity),"angular":array3(body.angular_velocity),"sleeping":body.sleeping}
		debris[id] = fragments
	var ledger := []
	for id in event_order: ledger.append([id,event_ids[id]])
	return {"version":1,"kind":"structure-runtime-native","kitRevision":manifest.kitRevision,"manifestSha256":manifest.current.sha256,"supportProfile":graph.profile.duplicate(true),"sequence":sequence,"events":ledger,"health":health_map.duplicate(),"debris":debris}
func array3(v: Vector3) -> Array:
	return [v.x,v.y,v.z]
func valid_fragment(data: Variant) -> bool:
	if not data is Dictionary or not valid_vector(data.get("position"),3) or not valid_vector(data.get("rotation"),4) or not valid_vector(data.get("linear"),3) or not valid_vector(data.get("angular"),3) or not data.get("sleeping") is bool: return false
	var r: Array = data.rotation
	return absf(Quaternion(r[0],r[1],r[2],r[3]).length()-1.0)<.001 and vec(data.position).length()<10000.0 and vec(data.linear).length()<1000.0 and vec(data.angular).length()<1000.0
func fragment_clear(piece: Node3D, def: Dictionary, data: Dictionary) -> bool:
	if repair_actor_mask == 0: return false
	var q := PhysicsShapeQueryParameters3D.new()
	var s := BoxShape3D.new(); s.size = vec(def.size); q.shape = s
	var r: Array = data.rotation
	q.transform = piece.global_transform * Transform3D(Basis(Quaternion(r[0],r[1],r[2],r[3])),vec(data.position))
	q.collision_mask = repair_actor_mask
	# Existing debris are being restored or replaced. The host supplies a
	# mask containing avatars/creatures, not the building/debris layer.
	return get_world_3d().direct_space_state.intersect_shape(q,1).is_empty()
func restore_supported(data: Dictionary) -> Error:
	if busy or not pending.is_empty() or graph == null or data.get("version") != 1 or data.get("kind") != "structure-runtime-native" or data.get("kitRevision") != manifest.kitRevision or data.get("manifestSha256") != manifest.current.sha256 or data.get("supportProfile") != graph.profile: return ERR_INVALID_DATA
	if not data.get("health") is Dictionary or data.health.size()!=pieces.size() or not data.get("debris") is Dictionary or not data.get("events") is Array or data.events.size()>4096 or not (data.get("sequence") is int or data.get("sequence") is float) or data.sequence < 0 or data.sequence > 9007199254740991 or data.sequence != floor(data.sequence): return ERR_INVALID_DATA
	var next := {}; var debris_count := 0; var expected_fractures := 0
	for id in pieces:
		var h = data.health.get(id)
		if not (h is int or h is float) or not is_finite(float(h)) or h<0 or h>graph.records[id].maxHealth: return ERR_INVALID_DATA
		next[id] = float(h)
		if graph.state_for(id,next)=="fractured":
			expected_fractures += 1
			var chunks: Array = pieces[id].states.fractured.chunks
			var saved = data.debris.get(id)
			if not saved is Dictionary or saved.size()!=chunks.size(): return ERR_INVALID_DATA
			for def in chunks:
				if not valid_fragment(saved.get(def.id)) or not fragment_clear(pieces[id],def,saved[def.id]): return ERR_INVALID_DATA
				debris_count += 1
	if expected_fractures!=data.debris.size() or debris_count>max_live_chunks: return ERR_INVALID_DATA
	var ledger := {}; var ledger_order := []; var last := 0
	for row in data.events:
		if not row is Array or row.size()!=2 or not event_id_valid(row[0]) or ledger.has(row[0]) or not (row[1] is int or row[1] is float) or row[1]!=floor(row[1]) or row[1]<=last or row[1]>data.sequence: return ERR_INVALID_DATA
		last=int(row[1]);ledger[row[0]]=last;ledger_order.append(row[0])
	var stable: Dictionary = graph.solve(next)
	if stable.is_empty() or not stable.broken.is_empty(): return ERR_INVALID_DATA
	var changes := changes_for(next)
	if preflight(changes)!="": return ERR_BUSY
	commit_changes(next,changes,Vector3.ZERO,Vector3.ZERO)
	for id in data.debris:
		for body in pieces[id].active.get_children():
			if not body is RigidBody3D: continue
			var fragment: Dictionary = data.debris[id][str(body.name)]
			var r: Array=fragment.rotation
			body.position=vec(fragment.position);body.quaternion=Quaternion(r[0],r[1],r[2],r[3]).normalized()
			body.linear_velocity=vec(fragment.linear);body.angular_velocity=vec(fragment.angular);body.sleeping=fragment.sleeping
	sequence=int(data.sequence);event_ids=ledger;event_order=ledger_order
	for change in changes:piece_state_changed.emit(change.id,change.state)
	return OK
func save_state() -> Dictionary:
	return save_supported()
func restore_state(data: Dictionary) -> Error:
	return restore_supported(data)
```

### `tools/test-kinds/advanced.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {StructuralRuntime} from '../../src/kinds/structure/advanced/runtime.js';
import {validateSupport,collapse,initialHealth} from '../../src/kinds/structure/advanced/support-graph.js';
import {makeArchitectureLibrary} from '../../src/kinds/structure/advanced/architecture-mesh.js';
import {readStatic} from '../../src/kinds/structure/glb.js';
import {validateProject,validateIndex,blank,STATES} from '../../src/kinds/structure/schema.js';
import {buildStructureKit} from '../../src/kinds/structure/build.js';
import {withStructures} from '../../src/kinds/structure/physics-world.js';
import {arena} from '../../src/creatures/world.js';
import {sha256} from '../../src/kinds/structure/hash.js';
import {StructureInstanceBatches} from '../../src/kinds/structure/advanced/instance-batches.js';
const revision='a'.repeat(64),hash='b'.repeat(64);
function fixture(){
 const manifest={version:1,kind:'structure',kitRevision:revision,current:{sha256:hash},damagedAt:.5,pieces:['left','right','roof','top'].map(pieceId=>({pieceId,maxHealth:100,state:'intact'}))};
 const profile={kind:'structure-support',version:1,kitRevision:revision,manifestSha256:hash,damagedCapacity:.5,nodes:[
  {id:'left',weight:2,capacity:12,foundation:true,supports:[]},{id:'right',weight:2,capacity:12,foundation:true,supports:[]},
  {id:'roof',weight:8,capacity:20,foundation:false,supports:[{id:'left',share:1},{id:'right',share:1}]},
  {id:'top',weight:4,capacity:10,foundation:false,supports:[{id:'roof',share:1}]}
 ]};return {manifest,profile};
}
const event=(eventId,operations)=>({eventId,operations});
test('support graph distributes load; rejects cycles, unknown edges and wrong manifest hash',()=>{
 const {manifest,profile}=fixture(),g=validateSupport(manifest,profile),result=collapse(g,initialHealth(g,.5),.5);
 assert.deepEqual(result.loads,{left:8,right:8,roof:12,top:4});assert.equal(result.broken.length,0);
 for(const edit of [p=>p.manifestSha256=revision,p=>p.nodes[0].supports=[{id:'top',share:1}],p=>{p.nodes[0].foundation=false;p.nodes[0].supports=[{id:'top',share:1}]},p=>p.nodes[2].supports[0].id='unknown']){
  const copy=structuredClone(profile);edit(copy);assert.throws(()=>validateSupport(manifest,copy))
 }
});
test('deterministic overload cascade, single batch event, duplicate suppression and coherent repair',()=>{
 const {manifest,profile}=fixture(),commits=[],r=new StructuralRuntime(manifest,profile,{commitStates:(c)=>{commits.push(c);return true}});
 const e=event('hit1',[{id:'left',amount:100}]),out=r.damage(e);
 assert.equal(r.state('left'),'fractured');assert.equal(r.state('right'),'fractured');assert.equal(r.state('roof'),'fractured');assert.equal(r.state('top'),'fractured');
 assert.deepEqual(out.collapsed.map(x=>[x.id,x.reason]),[['right','overload'],['roof','unsupported'],['top','unsupported']]);
 assert.equal(commits.length,1);assert.equal(r.damage(e).duplicate,true);assert.equal(commits.length,1);
 const saved=r.save();assert.throws(()=>r.repair(event('bad-repair',[{id:'roof',amount:100}])),/stable/);assert.deepEqual(r.save(),saved);
 r.repair(event('repair1',manifest.pieces.map(p=>({id:p.pieceId,amount:100}))));assert.equal(r.state('top'),'intact');
 r.restore(saved);assert.equal(r.state('top'),'fractured');assert.equal(r.damage(e).duplicate,true);
});
test('host refuses mutation atomically; invalid event and source profile changes cannot load',()=>{
 const {manifest,profile}=fixture(),r=new StructuralRuntime(manifest,profile,{commitStates:()=>false}),before=r.save();
 assert.throws(()=>r.damage(event('reject',[{id:'left',amount:100}])),/Host rejected/);assert.deepEqual(r.save(),before);
 assert.throws(()=>r.damage(event('invalid',[{id:'left',amount:Infinity}])),/operation/);
 const data=structuredClone(before);data.supportProfile.nodes[0].capacity=99;assert.throws(()=>r.restore(data),/revision/);
});
test('damaged capacity affects support; repeated stable damage changes health without rebuilding',()=>{
 const {manifest,profile}=fixture();profile.nodes[0].capacity=20;profile.nodes[1].capacity=20;
 const calls=[],r=new StructuralRuntime(manifest,profile,{commitStates:(c)=>{calls.push(c);return true}});
 r.damage(event('one',[{id:'left',amount:10}]));assert.equal(calls.length,0);assert.equal(r.health.get('left'),90);
 r.damage(event('two',[{id:'left',amount:40}]));assert.equal(r.state('left'),'damaged');assert.equal(calls.length,1);
});
test('large support DAG validates without recursion and rejects malicious cycle',()=>{
 const count=1500,manifest={version:1,kind:'structure',kitRevision:revision,current:{sha256:hash},damagedAt:.5,pieces:Array.from({length:count},(_,i)=>({pieceId:'p'+i,maxHealth:100,state:'intact'}))};
 const profile={kind:'structure-support',version:1,kitRevision:revision,manifestSha256:hash,damagedCapacity:.5,nodes:manifest.pieces.map((p,i)=>({id:p.pieceId,weight:1,capacity:2000,foundation:i===0,supports:i?[{id:'p'+(i-1),share:1}]:[]}))};
 const r=new StructuralRuntime(manifest,profile);assert.equal(r.report().loads.p0,1500);
 profile.nodes[0].foundation=false;profile.nodes[0].supports=[{id:'p1499',share:1}];assert.throws(()=>validateSupport(manifest,profile),/Cyclic/);
});
test('architectural kit includes 13 pieces and 39 valid UV-equipped GLBs with exact hashes',async()=>{
 const {index,files}=await makeArchitectureLibrary();validateIndex(index);const k=index.kits.architectural_kit;
 assert.equal(Object.keys(k.pieces).length,13);assert.equal(files.size,40);
 for(const p of Object.values(k.pieces))for(const state of STATES){const spec=p.states[state],bytes=files.get(spec.file),{doc}=readStatic(bytes);
  assert.equal(await sha256(bytes),spec.sha256);assert.ok(doc.meshes.every(m=>m.primitives.every(pr=>pr.attributes.TEXCOORD_0!==undefined)));
  assert.equal(p.license.license,'CC0-1.0');assert.ok(spec.chunks.length<=64&&spec.colliders.length<=64);
  for(const b of [...spec.colliders,...spec.chunks])assert.ok(doc.nodes.some(n=>n.name===b.id));
 }
});
test('architectural door/arch openings and atomic world collider state revision',async()=>{
 const {index,files}=await makeArchitectureLibrary(),p=blank(index,'architectural_kit');p.pieces=[{id:'door',piece:'framed_door',cell:[0,0,0],facing:0,state:'intact'},{id:'arch',piece:'stepped_arch',cell:[1,0,0],facing:0,state:'intact'}];
 validateProject(p,index);const {manifest}=await buildStructureKit(p,index,async name=>files.get(name)),w=withStructures(arena({floor:-10}),manifest);
 assert.equal(w.ragdollSweep([1,1,-2],[1,1,2],.15),null);assert.equal(w.ragdollSweep([3,1,-2],[3,1,2],.15),null);
 assert.ok(w.ragdollSweep([.12,1,-2],[.12,1,2],.05));assert.throws(()=>w.setStructureStates([['door','fractured'],['unknown','fractured']]));
 assert.ok(w.ragdollSweep([.12,1,-2],[.12,1,2],.05));w.setStructureStates([['door','fractured'],['arch','fractured']]);assert.equal(w.ragdollSweep([.12,1,-2],[.12,1,2],.05),null);
});
test('instancing preserves exact transforms, original meshes and transparent geometry',()=>{
 const root=new T.Group(),g=new T.BoxGeometry(),m=new T.MeshStandardMaterial(),transparent=new T.MeshStandardMaterial({transparent:true}),meshes=[];
 for(let i=0;i<4;i++){const mesh=new T.Mesh(g,m);mesh.position.set(i,1,2);root.add(mesh);meshes.push(mesh)}
 const glass=new T.Mesh(g,transparent);root.add(glass);
 const b=new StructureInstanceBatches(root),report=b.build();assert.equal(report.meshes,4);assert.equal(report.batches,1);assert.equal(glass.visible,true);
 const batch=b.group.children[0],matrix=new T.Matrix4();batch.getMatrixAt(2,matrix);assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(meshes[2].position)<1e-7);
 assert.equal(b.source({object:batch,instanceId:2}),meshes[2]);b.clear();assert.ok(meshes.every(x=>x.visible));g.dispose();m.dispose();transparent.dispose();
});
```

## 20. Final integrated validation results

| Check | Observed |
| --- | --- |
| Master installer against previous GPU kit in a MAZAT source fixture | Dry run and apply planned 25 additions/updates; repeated apply changed 0 files |
| Creature/rider/combat/deformation/physics/worker/GPU suite | 119 passed, 0 failed (GPU computational emulation/fallback included; no real GPU certification) |
| Kind and advanced architecture suite | 23 passed, 0 failed |
| Complete interop suite | 10 passed, 0 failed |
| Total automated JS tests | 152 passed, 0 failed |
| Catalog merge | starter_kit and architectural_kit; 57 hashed state files |
| Blender 4.3.2 | 39 states, 6,204 triangles, 454 guide objects; editable source saved |
| Native Godot 4.8 headless | 13 placed pieces, deterministic roof collapse, repair and cap rejection, 44 persistent debris bodies restored |

These are results for the supplied kit and installed source fixture. The target checkout's large avatar library and full browser/GPU scene have not been available for live validation here. The separate release checklist remains mandatory. No repository push was made.
