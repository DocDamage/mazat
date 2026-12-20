# MAZAT worker threads + lossless physics LOD revision

Target: DocDamage/mazat, feature/lighting-vfx-motion. Current complete V1–V8 revision, additive to prior 60 Hz crowd physics. Sculpt, PS2 and Chibi rigs, animation clips, source weights, exports and library remain authoritative. Do not execute historical installers. No GitHub modifications/push. Actual browser Web Workers and Node worker_threads, not a promise of 60 FPS for an arbitrary number of full-detail falling characters.

## Implemented modules

| Module | Implementation |
|---|---|
| src/creatures/physics-workers/pool.js, browser-pool.js, browser-entry.js | Bounded reusable native worker pool, affinity, transfers, timeout and shutdown, worker-unavailable fallback. Vite module-worker entry; no new package, SharedArrayBuffer, cross-origin isolation or CDN. |
| rig-codec.js, rig-job.js, threaded-solver.js | Exact rigid state, velocities, anchors, rest frames and support samples serialized; static island topology cached per worker with exact metadata stamp, 21 Float64 values/body streamed. Private worker states; all body/impact results checked before commit. |
| physics-lod.js, world-registry.js, world-codec.js | Conservative collision islands; worker-compatible arena/water/sphere and mixed structure world snapshots; changing structure state triggers full tick replay. Custom worlds without exact snapshot stay local. |
| ragdoll/solver.js | Lossless local actor-level broad-phase, rebuild after joints/environment and expand mutable bounds after each projection; pair order preserved. Exact narrow-phase and contact samples remain. |
| strain-kernel.js, strain-dispatcher.js, full-strain.js | Identical Float64 projection; full supported skinned mesh worker route includes world skinning, source clone reset, inverse corrections, normals, connected-island rollback and actual skinned-output audit; main thread copies private corrected buffers and applies original exact floor guard. Unsupported attributes fall back to exact packed/local path. |
| equipment-codec.js, equipment-dispatcher.js, collision/runtime.js | Full flexible/rigid gear solves using exact BVH topology, leaf ordering, triangles, normals, environment, weapon capsules, pins, seams, self-collision and previous states. Later garment layers remain ordered per avatar; avatars solve in parallel. |
| backend-policy.js, ragdoll/threaded-crowd.js | Async 60 Hz debt-aware clock, bounded catch-up, p95 comparison and automatic local/worker selection by scene load; never change quality to meet clock budget. |
| tools/ragdoll/node-worker-pool.mjs, node-worker-entry.mjs | Real Node worker_threads adapters for parity, performance and CI. |

The existing single-actor Motion panel stays synchronous; multi-actor host uses ThreadedCrowdPhysics instead of running a second independent director. No source mesh edits. The user previously asked the IDE to run actual body validation; that real library test remains a local gate.

## Lossless physics LOD tiers

- **contact-island-full**: predicted actor AABBs overlap, rider/mount linked, or joints connect them; same island, exact joint and capsule contacts, swept environment contacts, all 10 iterations and two substeps.
- **isolated-full**: independent speculative actor/island workers perform every original constraint. Capture each member's capsule bounding sphere start, after integration and after every positional projection. Verify union AABBs of solved islands are disjoint; if independently solved bodies could touch, reject speculative results and replay globally shared solve. No camera-distance-only decisions.
- **kinematic-exact**: a group containing only kinematic obstacles needs no dynamic solve if its envelope remains disjoint from every dynamic result. Full physical body shapes remain; kinematic actors animate and are observed at 60 Hz. Cross contact wakes shared grouping next substep or immediately through replay.
- **local**: if workers unavailable, custom world, failed job or measured local path faster, exact shared local solver. Actor AABBs rebuilt after joints/environment and expanded each projection, preserving pair order.

No lower frequency ragdolls, sleeping under unresolved contact, fewer contact samples/iterations or source rig simplification. This is **lossless scheduling/spatial LOD**, not a low-bone-count approximation. Artist-authored proxy quality remains governed by earlier gates. Do not make reduced physical rigs for distant actors without an independently validated asset authoring process.

### Global energy and impact parity

The solver has a global kinetic-energy cap after each substep. Workers defer energy clipping and return pre/post energy per body, first-contact order and work terms. Coordinator reconstitutes original body/contact order, computes the same global factor, applies velocity clamps, then advances next substep. Water events and peer impulses retain reference ordering. Tentative states remain private until full tick succeeds and environment fingerprint is unchanged. Timeout, termination, malformed state or world revision changes replay original local tick, not a blend of partial results. Worlds register via WeakMap; copying a custom world does not inherit worker capability.

## Host integration

One scene, one director, unique IDs, shared fixed-step clock. Do NOT call old CrowdPhysics.advance or CreaturePreview.advance on actors registered with ThreadedCrowdPhysics. Existing animation evaluation maintains original tick frequency; physical bones owned by director while falling/recovering.

```js
import { createBrowserPhysicsPool } from './creatures/physics-workers/browser-pool.js';
import { ThreadedCrowdPhysics } from './creatures/ragdoll/threaded-crowd.js';
import { RigBinding } from './creatures/ragdoll/binding.js';
import { VrmRiderPose } from './creatures/three/ik.js';

const pool = createBrowserPhysicsPool({ size: 6 }); // null -> exact local
const paired = new Map(); // existing rider ID -> creature ID assignments
const crowd = new ThreadedCrowdPhysics({
  world, pool, backend: 'auto',
  links: () => [...paired.entries()],
});
const rider = RigBinding.rider(new VrmRiderPose(loadedVrm), { actor: 'rider-1' });
const mount = RigBinding.creature(loadedCreature, { actor: 'mount-1' });
crowd.add(mount, { asset: loadedCreature, animate: h => advanceExistingMountMotion(h) });
crowd.add(rider, {
  model: loadedVrm, mountRoot: loadedCreature.root,
  animate: h => advanceExistingRiderPose(h),
});
paired.set('rider-1','mount-1');

let running = true;
let last = performance.now();
async function frame(now) {
  if (!running) return;
  const dt = (now - last) / 1000;
  last = now;
  try {
    const timing = await crowd.advanceAsync(dt);
    // Transfer normalized bones and run existing live tissue/wardrobe once
    // for each avatar. Do not let the base mixer overwrite ragdoll bones.
    loadedVrm.update(dt);
    updateExistingTissueAndWardrobe(dt);
    const gear = await crowd.deformAllAsync(dt, {
      'rider-1': { mountRoot: loadedCreature.root, water: currentlyUnderwater },
    });
    renderer.render(scene, camera); // only completely committed poses
    reportExistingPerformanceReadout(timing, gear, crowd.status());
    if (running) requestAnimationFrame(frame);
  } catch (error) {
    running = false; reportExistingSimulationError(error);
  }
}
requestAnimationFrame(frame);
// During async work, queue scene mutations instead of writing existing rigs.
function impact(id, data) { crowd.enqueue(c => c.impact(id, data)); }
function worldChanged(newWorld) { crowd.enqueue(c => c.setWorld(newWorld)); }
// On teardown stop RAF, await any in-flight frame, then crowd.dispose().
```

World, renderer, scene, camera, loaded assets and callback names refer to actual host objects and existing host integration points. Run one VRM.update/tissue pass per avatar and pass current mount roots, weapon shapes and water flags to deformAllAsync. Mutations must be synchronous. Async host must not render partly committed FK/skin/gear during awaits or run editor's concurrent render/deform loop on these actors. Double-buffered rendering is not implemented here; visual cadence depends on actual completion time.

Backend local selects exact local; workers forces available workers for profiling; auto interleaves paired samples and compares observed p95 per workload bucket, selects workers only if faster, periodically rechecks. Chooses local for one active rig in auto mode. Tune 2/4/6/8 workers on i5-14600K; leave cores for UI/GPU driver. If a worker fails, local fallback and recreate pool at safe boundary. advanceAsync accrues fixed-step debt, maximum eight ticks/call, backlog reported and never silently discarded. On overload explicitly pause/admit fewer new actors after review; never discard existing falling actors or change quality secretly.

Full-skin worker path supports regular buffer attributes (including normalized weights). Interleaved/half-float or unsupported layout uses exact packed/local fallback. Live positions and normals refreshed every tick; current bone matrices/morph influences sent, static index/skin/morph metadata cached by source identity and attribute version. Mark static attribute edits needsUpdate and refit when topology or skeleton changes. Do not change source meshes/bones while jobs pending. Corrected buffers are private render clones, not export assets. Main thread applies original exact visible-floor/support sweep guard. Equipment BVH snapshots preserve tree/traversal ties; earlier layers commit before later layers solve. Unsupported custom fields run local. Caps and residuals still fail QA. No wall-clock-driven layer skip in strict crowd mode.

## Run extracted kit

```sh
npm ci
npm test
node tools/ragdoll/verify-ragdolls.mjs proxy-creatures --strict
node tools/ragdoll/verify-all-clips.mjs proxy-creatures --strict
node tools/ragdoll/verify-threaded-parity.mjs proxy-creatures 60
node tools/ragdoll/benchmark-threaded-crowd.mjs proxy-creatures 60 1,2,4,8 --workers=6 --backend=workers
node tools/ragdoll/benchmark-threaded-crowd.mjs proxy-creatures 60 1,2,4,8 --workers=6 --backend=local
node tools/ragdoll/benchmark-threaded-crowd.mjs proxy-creatures 60 1,2,4,8 --workers=6 --backend=auto --one-active
node tools/verify-complete-kit.mjs
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known
node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known --apply
```

## IDE mandatory actual checkout

```sh
npm ci
npm run test:complete
node tools/ragdoll/verify-mazat-ragdolls.mjs public/library public/library/creatures --extended
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --style=Sculpt --all-active --frames=240 --workers=6 --backend=workers
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --style=PS2 --all-active --frames=240 --workers=6 --backend=workers
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --style=Chibi --all-active --frames=240 --workers=6 --backend=workers
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --frames=240 --workers=6 --backend=auto
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --all-active --water --frames=240 --workers=6 --backend=auto
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --structure=/absolute/path/to/manifest.json --workers=6 --backend=auto --frames=240
node tools/ragdoll/benchmark-mazat-crowd.mjs public/library --frames=600 --workers=6 --backend=auto --strict-performance
npm run library:check
npm test
npm run build
```

Actual three styles × Mika/Elio, wardrobe/morph extremes, armor/hair/weapons, mounted attacks, aerial dismount, underwater, tight geometry, structure states, legacy clips and VRM exports remain local QA. Compare backend local/workers/auto and worker counts 2/4/6/8, 600+ frames after warmup, p50/p95/p99, missed vsync, GPU timings. Node worker_threads evidence does not certify browser module-workers under final MAZAT Vite build, desktop packaging or native game engine. Verify CSP and bundled worker URL in browser. No cross-origin isolation necessary.

## 60 FPS acceptance

60 FPS is 16.67 ms for entire frame, not a reciprocal of CPU solver time. Aim p95 physics+gear <=8 ms and actual rendered frame p95 <=16.67 ms, no dropped simulation ticks or growing backlog, no worsening numerical thresholds. Strict existing tolerances: sampled edge <=1.25, joint <=.08 m, visual <=.12 m, skin >=-.035 m, gear residual depth <=.006 m. Full-detail simultaneous falls are worst-case. Shared-host worker benchmarks may be slower because task/transfer/scheduler costs are substantial; adaptive policy prioritizes measured local path rather than claiming a speedup. No GPU compute, approximate rig LOD or worker render pipeline claimed. Actual real-body test and target hardware/browser required before certifying.

## Delivered regression and benchmark evidence

The upgrade from the preceding installed performance kit passed 134 automated tests (109 creature, 15 asset kinds, 10 mixed-scene); repeated installer dry-run was a no-op. All 375 bundled creature/rider/recovery clips passed 1,125 sampled strict checks. Seven strict ragdoll trajectories passed. Five bundled creature GLBs tested head-to-head for 60 ticks (300 exact full-skin worker jobs, 516,740 sampled vertex comparisons) had zero measured body and vertex delta, and no worker failures. This parity run preceded the static rig topology transport cache; the upgraded installed tests cover the cached protocol. Logs are in validation/workers.

Shared-host CPU-only benchmark, 60 measured frames after warmup; milliseconds per tick including physics and active ragdoll skin correction. These are not full rendered frame measurements.

| Actors | All active local p50/p95 | All active forced workers p50/p95 | Auto, one falling + remaining animated p50/p95 |
|---:|---:|---:|---:|
| 1 | 7.54 / 26.79 | 33.39 / 93.92 | 6.44 / 13.53 |
| 2 | 17.85 / 39.62 | 44.09 / 82.48 | 5.39 / 14.18 |
| 4 | 39.45 / 56.12 | 102.24 / 275.66 | 6.83 / 14.22 |
| 8 | 74.89 / 157.49 | 114.14 / 189.52 | 9.61 / 16.73 |

All-active auto calibration selected local on this host. One-active measurements exclude animation and skin correction costs for the animated actors and GPU rendering. These numbers do not meet the full-frame 60 FPS acceptance target. Quality gates are unchanged; no actor or collision is dropped to artificially pass timing. The IDE must use the real-body and browser commands above, profile the actual target hardware, and continue exact hot-path optimization if the target fails. Do not set a release-ready performance flag until measured full frame and collision QA both pass.
