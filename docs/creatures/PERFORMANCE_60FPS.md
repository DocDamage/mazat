# MAZAT performance revision — implementation and IDE release gate

This is an additive revision of the complete V1–V8 kit, targeting DocDamage/mazat, feature/lighting-vfx-motion. It preserves existing avatar rigs, morphs, VRM export, source geometry and authored assets; no repository push. The goal is 60 FPS, not a promise of 60 FPS under unlimited load.

## Implemented code

- **Ragdoll solver**: exact per-iteration sphere rejection before name-key generation or capsule closest-point construction. Uses current positions after each constraint; no stale candidate list, ordering unchanged. Same 10 iterations / 2 substeps, 60 Hz, CCD and injury logic. Explicit 512-body default capacity; duplicate IDs fail. For the arena, a conservative whole-capsule/support-point envelope skips environment sampling only when clear at both previously swept and current endpoints. Worlds without the explicit clear contract run original sampling; any custom world extending arena contacts, sweep or floor must also replace or remove ragdollRegionClear (and flatFloor if not constant); the mixed structure world additionally checks its BVH, including door/state changes. No collision quality reduction.
- **Strain and mesh**: preallocated packed Float64 positions, edge indices, rest intervals and component statistics; squared interval checks before computing square roots, reuse skinned and solved buffers. Preserve corrected actual world-space audit, island fallback and singular/increasing-strain rollback. The exact floor pass consumes same-pose audited skin samples rather than skinning body vertices a third time. It still samples every visible body vertex and preserves swept platform support history. Animated and nonphysical paths still scan actual vertices. No changes to 1.17 stretch / .68 compression projection threshold or the 1.25 strict evidence threshold.
- **Equipment**: fast contiguous, nonnormalized attribute path with normalized/interleaved/half-float fallback; source updates remain live, private rest clones, scratch matrices/vectors, active morph list, squared AABB distance in BVH, segment-AABB rejection for crossing checks, per-frame garment rest edge cache and reusable world output. All pins, seams, body/armor/weapon/creature/world clearance, existing self-collision, cloth/hair stiffness and rigid plate rules retained. Strict timing mode in crowds reports elapsed over-budget but does not arbitrarily skip the next item because the clock elapsed; vertex/triangle caps and any coverage/residual issues still fail QA.
- **Shared crowd**: src/creatures/ragdoll/crowd.js exposes one FixedStep, director and contact world for multiple independent rigs: distinct IDs, preflight capsule budget incl. two equipment slots per avatar, safe removal, world reassignment, per-actor collision runtime, rolling timing metrics and explicit dropped time reporting. Animated actors remain collision obstacles; active actors are not overwritten by host clips. No per-actor independent physics worlds. Capacity rejection is explicit, never silently reduce constraints or disable collisions.
- **Production boundary**: existing MAZAT single-character Motion panel retains its controllers. CrowdPhysics is a scene-host API; attach it to a multi-actor scene once, not as a second solver on top of CreaturePreview.physics. Do not import it to .blend authoring scripts. This package does not redesign the editor into a multi-character scene editor.

## Exact integration

```js
import { CrowdPhysics } from './creatures/ragdoll/crowd.js';
import { RigBinding } from './creatures/ragdoll/binding.js';
import { VrmRiderPose } from './creatures/three/ik.js';
import { arena } from './creatures/world.js';

// scene, loaded VRM and loaded creature asset are existing host objects.
// Their roots must have correct scale, scene transform and bind matrices.
const crowd = new CrowdPhysics({ world: arena(), cpuTargetMs: 8 });
const character = new VrmRiderPose(loadedVrm);
const rider = RigBinding.rider(character, { actor: 'player-1' });
const mount = RigBinding.creature(loadedCreature, { actor: 'mount-1' });
crowd.add(mount, { asset: loadedCreature, animate: h => updateCreature(h) });
crowd.add(rider, {
  model: loadedVrm, mountRoot: loadedCreature.root,
  animate: h => updateAvatarAndPairedPose(h),
});
function tick(dt) {
  // Use a single paired mount clock; never advance it twice via both callbacks.
  const stats = crowd.advance(dt);
  loadedVrm.update(dt);
  updateExistingTissueAndWardrobe(dt); // existing host function; run once.
  const deformation = crowd.deform('player-1', dt);
  // Do not overwrite physical normalized bones from the base avatar mixer.
  // Draw the real renderer using the resulting corrected pose.
  renderScene();
  return { stats, deformation };
}
function detach() { crowd.remove('player-1'); crowd.remove('mount-1'); }
```

The callback names above represent the existing host integration points, not new fake animation functions. Bind each loaded asset only once. If an existing preview owns the actor, migrate its registration and paired motion updates to the crowd director rather than calling both directors. Call crowd.setWorld(sharedStructureWorld) on structure map/water changes. For paired riders pass current mountRoot/weaponShape/water in deform; when unpaired pass mountRoot:null. Keep before-render VRM normalized-pose transfer and tissue updates. Separate rendering frame time, fixed-step cost, wardrobe deformation, GPU skinning/shadows/postprocess, and load/activation costs.

## IDE MUST RUN — all three actual body builds

Actual production MAZAT library binaries and full dependency tree were not available to this execution environment. Rig metadata/composer inspected, real body geometry not substituted with fixtures. **The following test is intentionally left for the IDE to execute in the real checkout at Doc's request.** Keep its output and fix all failures before marking release-ready.

From extracted kit:
```sh
node tools/verify-complete-kit.mjs
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known --apply
```

From actual MAZAT checkout:
```sh
npm ci
npm run test:complete
node tools/ragdoll/verify-mazat-ragdolls.mjs public/library public/library/creatures --extended
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --style=Sculpt --all-active --frames=240
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --style=PS2 --all-active --frames=240
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --style=Chibi --all-active --frames=240
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --frames=240
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --all-active --frames=240
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --all-active --water --frames=240
# Use actual local structure manifest from Build Structure; e.g. extracted kit generated-structures/demo/manifest.json
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --structure=/absolute/path/to/manifest.json --frames=240
# Run on target machine to enforce 8 ms p95 CPU headroom (expect this heavy all-active stress to fail until tiering/profiling is complete).
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --frames=240 --strict-performance
npm run library:check
npm test
npm run build
```

Each style test uses actual composer and stock Mika/Elio recipes, existing rig/mesh/morphs/grip metadata, sword+shield, temporary geometry-only VRM load (no materials/render measurement). The full crowd test includes six avatars + six real creatures. Mixed mode falls Mika and the matching mounts, Elio and matching mounts remain kinematic; all-active mode falls all twelve. It checks fixed-time delivery, skin weights/rest geometry unchanged, finite vertices, skin floor, visible skin, joint/visual separation, coverage, measured strain and equipment residual. Timing includes Node CPU fixed step, VRM.update and collision deformation, not GPU rendering, scene authoring, general app workload or full MAZAT tissue runtime. Use existing verify-mazat-ragdolls --recipes=private-recipes.json for all wardrobe variants; do not save those exports in Git. Add actual browser playback of all legacy and new animation clips (ground, takeoff, aerial maneuvers, dive, underwater and surface swimming, airborne mount/dismount, combat) with sliders at extremes and a representative layered outfit/hair/armor/weapon set for each build. Test both male and female templates; three styles are NOT three fixture scales. Do not edit the original assets to achieve a passing test unless Doc approves an authored correction.

## Release performance criteria

At 60 FPS a whole frame is 16.67 ms. Aim for p95 physics + deform <=8 ms, leaving >=8 ms for animation, WebGL drawing, UI and postprocessing. Validate actual browser on Doc's i5-14600K + RTX 3060 and lower-spec laptop with hardware acceleration, 1080p, 60 Hz, representative shadows and materials. Capture >=600 frames after warmup, discard load cases separately, use median, p95, p99, maximum, missed vsync count, steady heap and long-task logs. Run 1/2/4/8 active and 1 active + 7 animated, multiple real body styles mixed, crowded contact, water, tight doorway, high-speed crashes, simultaneous attacks. Measure no-physics baseline too. Never call CPU reciprocal a GPU FPS benchmark.

If over budget: first isolate skeletal pose propagation, strain, collision fields, VRM spring update, renderer and memory allocation separately (Chrome performance trace). Use authored collision proxy geometry where appropriate, cull nonvisible draw calls/LOD **rendering** without reducing physics/support accuracy; keep close-up original render meshes. Audit all LOD variants for seams, bone mappings, contact, penetration, weights and injury parity before enabling a physics LOD. For sustained all-active 8+ actors, a worker or native engine physics path, parallel independent skin deformation, or separately authored and inspected simulation LOD may be necessary. These are next-stage optimizations, not claimed implemented here. No frame-time-driven early exit from constraints, no silently dropping a falling actor, no changing 60 Hz timestep, no max stretch threshold increases. Budget error/overload must be surfaced; safe spawn/admission limits are explicit. Existing FixedStep can report dropped time after long host stalls; any drop during target benchmark fails certification.

## Evidence

See ZIP validation/performance/ for raw previous/current crowd measurements, 7 strict trajectory runs, all 375 clip entries (1,125 samples), installed combined regression and installer evidence. These are Node CPU fixture results, not full-scene real-avatar results. The strict reference trajectory mesh ratio must remain <=1.25, min skin floor >=-.035 m, joint <=.08 m, visual <=.12 m, garment max depth <=.006 m. No synthetic rider claims a real body style.

### Measured reference results

Node CPU, same 60 measured fixed steps after 15 warmup steps, same authored proxy GLBs, initial velocity and solver settings, actor spacing, previous vs current source in this workspace. Independent runs on shared execution host; scheduler/JIT noise varies. No GPU, real avatar, full render, garment runtime or asset loading included. All-active means every creature begins in a fall. One-active means a falling horse plus stationary/observed kinematic creatures. Values are milliseconds, not FPS.

| Creatures | Previous median | Current median | Median reduction | Previous p95 | Current p95 | One-active p95 current |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 20.20 | 9.20 | 54.5% | 76.18 | 23.07 | 20.53 |
| 2 | 43.32 | 19.24 | 55.6% | 77.40 | 47.42 | 27.05 |
| 4 | 132.39 | 41.96 | 68.3% | 239.05 | 52.78 | 11.80 |
| 8 | 334.15 | 82.88 | 75.2% | 520.28 | 125.37 | 18.56 |

The measured quality metrics above match the previous revision within 1e-8 for every all-active count. Full all-active crowds still miss the 60 FPS budget. The one-active four-creature test measured 11.80 ms p95 CPU physics/deformation (without rendering), also above the 8 ms headroom target. Do not certify production frame rate. The real-avatar protocol remains an IDE gate.

Combined installed-source fixture regression: 99 creature + 15 kinds + 10 interop = 124 passed, zero failed. Strict trajectories: all seven passed; worst sampled mesh edge 1.2499104213×, nonnegative sampled skin floor. All 375 clip entries / 1,125 independent samples passed strict gates. These are actual creature/rider-reference GLBs and canonical/synthetic fixture tests, NOT actual Sculpt/PS2/Chibi body library tests.
