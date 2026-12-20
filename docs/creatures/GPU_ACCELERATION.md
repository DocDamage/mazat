# MAZAT GPU compute addendum (complete V1–V8, Library revision 4)

Target: DocDamage/mazat, feature/lighting-vfx-motion. Use the current complete installer only. This is an additive GPU compute backend for the existing Three.js/Vite runtime, not a rewrite in another engine. Original Sculpt, PS2 and Chibi avatar assets, rig names, animations, source weights, morphs, materials, VRM export and 60 Hz simulation remain authoritative.

## What is actually implemented

| File | Compute / safety contract |
| --- | --- |
| src/creatures/gpu/device.js | Native WebGPU device, async shader compilation, bounded reusable storage/readback buffers, serialized submissions, device-loss and validation-error fallback, dispatch deadline, no new npm package. Existing renderer stays WebGL/Three.js. |
| gpu/shaders.js | Three WGSL compute kernels: signed-integer AABB overlap with compact atomic candidate list; independent inverse linear-skin deformation per vertex; rigid armor bounded per-vertex field overlap. |
| gpu/broadphase.js | Outward quantization (4096 units/m plus one guard unit), signed i32 only, exact Float64 recheck of GPU candidates and deterministic ordering; dense overflow and invalid/unsupported bounds use CPU. |
| physics-workers/physics-lod.js + threaded-solver.js | GPU actor-pair candidates feed the existing collision islands. Explicit links, joints, exact CPU post-solve envelope proof and full shared replay remain. No reduced physical rig or fewer collision iterations. |
| gpu/skin-input.js + skin-corrector.js | Pose-space inverse skinning of body/cloth/hair/armor corrections, real four influences, current authored bone and bind matrices, normalized weights, relative morphs, private Float32 render positions. Independent meshes batch into one dispatch where possible. |
| ragdoll/strain.js + director.js + strain-dispatcher.js | CPU Float64 graph projection remains exact and ordered. GPU inverse proposal commits only after exact all-vertex world-space target audit. Existing post-skin edge/component rollback, normals, exact floor/support sweeps and injury physics run unchanged. Reuses exact audit points to avoid duplicate skinning. |
| gpu/armor-broadphase.js + collision/solver.js | Rigid shell displacement is bounded at every iteration. GPU broad candidate flags filter distant known surfaces/capsules. Exact CPU box confirmation for negative flags and full exact final residual audit. Unknown/custom/world fields always retained. Flexible cloth constraints are not incorrectly assumed bounded between contacts. |
| collision/runtime.js + physics-workers/equipment-dispatcher.js | Actual ordered plate, cloth, hair solve; GPU inverse skin used after exact contact/constraint solve. Existing weapon sweeps and grip-safe narrow phase preserved. No deformation of weapon damage shapes. |
| gpu/runtime.js + policy.js | Startup known-answer tests for all three GPU kernels, independent paired timing policies for collision candidates, body and gear. CPU/worker exact fallback. |
| gpu/create-crowd.js + frame-profiler.js | Browser factory for a single authoritative crowd, worker and GPU initialization, stage and RAF cadence profiler with backlog/quality release checks. |

**Precision policy:** WGSL f32 is not Float64 arithmetic. This backend does NOT integrate ragdoll dynamics, solve joints or replace exact triangle/cloth narrow-phase with approximate GPU math. Positions and normals for rendering are already stored in Three Float32 buffers. The GPU inverse is a proposal: each actually corrected vertex is checked using original double-precision world skinning against its target with at most 0.000005 m (5 micrometres) error; no GPU approximation is used directly as collision geometry. Near-singular weighted matrices, nonfinite output, absolute active morphs, unsupported interleaved skin attributes, stale geometry and any failed audit take the existing exact path (stale host mutation requires retry). All original mesh-edge, joint, floor, pin, layer, and residual quality gates remain. Numerical drift is not assumed zero on every GPU; verify actual project assets and hardware. This is deliberately not a full GPU physics engine and does not guarantee arbitrary all-active crowds at 60 FPS.

## Installation (kit root)

Use the existing package lock: no new third-party code/dependency, no WebGPU renderer migration, no Blender plugin, no cross-origin isolation requirement. WebGPU requires a supporting browser/adapter and secure context (localhost or HTTPS); if unavailable, Web Workers and exact local physics remain enabled. Verify desktop packaging and Vite worker URL/CSP on the real app.

    node tools/verify-complete-kit.mjs
    node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known
    node tools/install-mazat-complete.mjs /path/to/mazat --upgrade-known --apply

The installer scans src/creatures/gpu and tools/ragdoll automatically and upgrades only recognized delivered predecessor hashes. Run another dry-run; expect zero changes. Review any existing custom source conflicts rather than overwriting.

## Minimal host integration

Replace the earlier ThreadedCrowdPhysics constructor in the multi-actor host with the factory. Keep the existing model loader, RigBinding.rider/creature, animate callback, paired links, mount root, weapon shapes and world wiring from WORKERS_PHYSICS_LOD.md.

```js
import {createAcceleratedCrowd} from './creatures/gpu/create-crowd.js';

// world and linkedPairs are the existing shared scene world and paired links.
const {crowd,profiler,gpuAvailable,dispose} = await createAcceleratedCrowd({
  world, links: () => linkedPairs(),
  workers: 6, backend: 'auto', gpuMode: 'auto',
  gpuOptions: {minActors: 16, minVertices: 128, dispatchTimeoutMs: 250},
  profileOptions: {warmup: 120, frames: 600, targetHz: 60}
});
// Register each existing real binding once (same crowd.add API).
// Continue processing animation and combat in crowd's fixed-step callback.
// Never run the old single-actor preview director on these same bindings.
```

At the existing one-owner requestAnimationFrame callback, use its timestamp and elapsed seconds (do not cap delta so aggressively that debt is silently dropped). The functions in this snippet are the existing host update/render callbacks, not new library APIs.

```js
let lastTimestamp = null, frameId = null, stopped = false;
async function frame(timestamp) {
  if (stopped) return;
  const dt = lastTimestamp === null ? 0 : (timestamp - lastTimestamp) / 1000;
  lastTimestamp = timestamp;
  profiler.begin(timestamp);
  try {
    const physics = await profiler.stage('physics', () => crowd.advanceAsync(dt));
    // Existing host VRM.update, liveSculpt and tissue pass, respecting ownership
    // of physics/recovery bones, exactly once per rendered pose:
    updateAllHostModels();
    const gear = await profiler.stage('gear', () =>
      crowd.deformAllAsync(dt, getCurrentMountWeaponAndWaterOptions()));
    await profiler.stage('render', () => renderer.render(scene, camera));
    const qualityIssues = countActualCollisionAndPhysicsFailures(crowd.status(), gear);
    if (profiler.end({
      backlogSeconds: physics.backlogSeconds,
      droppedSeconds: physics.droppedSeconds,
      issues: qualityIssues
    })) {
      console.log('MAZAT performance', profiler.report(), crowd.status());
      profiler.reset();
    }
  } catch (error) {
    profiler.reset(); stopped = true;
    console.error(error); // preserve last coherent scene, enter error/retry UI
  }
  if (!stopped) frameId = requestAnimationFrame(frame);
}
frameId = requestAnimationFrame(frame);
// On teardown: stop scheduling, await the outstanding frame (if any),
// cancel queued RAF, then call dispose(). Do not dispose in-flight actors.
```

The named callbacks above must be connected to the actual MAZAT host (not stand-in assets). After browser visibility changes, pause the host intentionally and explicitly reset its elapsed-time origin; do not queue minutes of background simulation unnoticed. During pending GPU/worker jobs do not mutate source positions, morphs, skeletons, root transforms, gear, or scene structure. Use the existing crowd.enqueue for synchronous mutation at tick boundary. Mark changed static attributes needsUpdate. Do not run a second asynchronous rendering loop; GPU corrections stage privately and only commit after audit. No GPU resident renderer or double-buffered presentation path is supplied. CPU skin audit, readback and graphics device contention can dominate latency.

## Settings and profiler

- gpuMode **off**: no WebGPU device; previous CPU/worker behavior.
- gpuMode **auto** (recommended after hardware QA): compare paired CPU/worker baseline and GPU stage p95 by workload and current CPU backend; auto only tries body GPU with at least 2048 active-body vertices, gear with 2+ avatars and pair GPU with at least 16 actors. Local/worker fallback remains available. Auto measures entire affected stage including capture, transfers, audit and readback; GPU is not assumed faster.
- gpuMode **force**: QA/profiling only; requests GPU even for small workloads. Set backend:'workers' for the integrated rigid island GPU pairing test. Unsupported or failed jobs still fall back safely. Set gpuOptions.verifyPairs=true to compare every GPU pair list against the exact CPU oracle (QA only).
- Workers 0/2/4/6/8, compare on i5-14600K / RTX 3060 12 GB and laptop Iris Xe; keep CPU headroom for render driver. GPU adapter info, GPU dispatch/readback counts, failures, accepted/rejected skin corrections, max correction error, exact armor candidate culls and backend timings exposed in crowd.status().gpu.
- Skinning used for graphics was already GPU-accelerated by Three. New compute accelerates inverse corrections and contact broad phase, rather than claiming ordinary rendering skinning as a new feature. The CPU exact strain and narrow-phase work still exists.

## Real GPU tests (IDE mandatory)

Extracted kit or installed project root: npm ci. Serve the root locally with Python or an equivalent local server:

    python -m http.server 8765 --bind 127.0.0.1

Open in a WebGPU-supporting desktop browser:
- http://127.0.0.1:8765/tools/ragdoll/gpu-verify.html?autorun=1
- Extracted kit creature check: http://127.0.0.1:8765/tools/ragdoll/gpu-verify.html?autorun=1&creatures=1&frames=60
- Installed MAZAT creature check: http://127.0.0.1:8765/tools/ragdoll/gpu-verify.html?autorun=1&creatures=1&root=../../public/library/creatures/&frames=60

Save window.MAZAT_GPU_RESULT JSON. PASS needs actual device, successful WGSL compilation, nonzero accepted GPU corrections (no all-CPU false pass), sparse/negative/touching/overflow collision cases, real skinning fixture transforms and armor parity. The browser harness runs exact CPU dynamics to isolate GPU inverse quality; integrated worker+GPU physics must also be validated in final Vite host. For an adapter failure, record browser GPU diagnostics and run CPU/worker baseline; do not claim GPU QA passed. The Node command below is **only** the software protocol test, not a hardware or shader test.

    node tools/ragdoll/verify-gpu-software.mjs proxy-creatures 60
    npm test

In actual MAZAT run npm run test:complete, npm run library:check, npm run build, and prior actual-body verify/benchmark commands. Use the actual six body recipes Mika/Elio in Sculpt, PS2 and Chibi with morph extremes, clothing/armor/hair/weapons and actual creature assets. Repeat real interactive target measurements for 1,2,4,8,16 or admitted actor limit (512 capsules); all animated, one falling, all falling, mixed land/air/water, crowded mounts and rider combat, moving/destructible structure states, weapon sweep/armor contact, rapid mount/dismount, recovery and export. Check complete quality gates and existing animation/combat timing. Perform real GPU device-loss test (developer tools or intentionally destroy the compute device between and during jobs), browser visibility/resume and scene unload. Validate both browsers and desktop app, no source mutation and no renderer migration.

Compare backend local/off, workers/off, workers/force, auto/auto. Run >=120 warmup and >=600 full presented frames per scene. Capture p50/p95/p99 RAF intervals, stage wall times, render submission and actual GPU/presentation trace (browser performance tools), compute transfers, missed frames, physics tick debt, collision reports. Require physics+gear p95 <=8 ms and total rendered frame <=16.67 ms target; RAF jitter allowance .25 ms in helper is measurement tolerance, not permission to hide missed frames. No missed cadence, debt, dropped ticks or quality regressions. Motion style and source VRM exports remain unchanged. Under overload, retain exact quality; profile and improve actual hot paths or explicitly negotiate actor admission limits. Do not advertise 60 FPS certification until target hardware meets the complete release gates.

References: WebGPU createComputePipelineAsync, GPUBuffer.mapAsync, GPUDevice.lost and pushErrorScope on MDN. The implementation uses standard APIs, not vendor-specific CUDA or a replacement renderer.
