# MAZAT laptop validation

The Crowd Arena is available from Motion → Open crowd arena in the studio. It uses the studio composer, VRM playback and material loader, the reviewed creature catalog, and a single 60 Hz crowd director. The separate single-avatar preview continues to use its synchronous director. The arena uses the shared director for paired movement, combat contacts, recovery and structure collisions before rendering one committed pose.

## Verified on Intel Iris Xe

| Check | Result |
| --- | --- |
| Archive and installation | Verified 478 archive members. The master installer installed 233 mapped files in a private, LF-normalized review copy and reported zero changes on repeat. The reviewed mapping was merged into the Windows checkout, including its existing hair catalog edits. |
| Regression and assets | `npm ci`, `npm test`, `npm run test:complete` and `npm run build` passed. Verified five creature models, 283 creature clips, 18 structure glTF models, the library lock and 12,853 Pages files. |
| Native WebGPU | Chrome and Edge passed the real shader harness. Each run accepted 230 correction jobs on the five creature assets with zero compute failures. Maximum world-space audit error was 0.123 µm against the 5 µm limit. Edge reported Intel Gen12LP with a hardware adapter. |
| WebGPU device loss | Destroying the Chrome compute device between pair jobs and during a pair job preserved exact pair results through CPU fallback. |
| Integrated GPU and workers | An active Mika Sculpt and dragon tick in Edge completed two worker substeps, two GPU pair dispatches with exact CPU parity enabled, and five accepted GPU skin corrections. The worker pool remained healthy and there were no compute failures. |
| Avatar exports | Mika and Elio each matched the pre-install VRM and GLB hashes for Sculpt, PS2 and Chibi. |
| Native structures | Godot 4.8 loaded the exported corner shop and passed collider replacement, damage, fracture, debris caps and cleanup, and save/restore for 11 instances. |
| Desktop | The extracted studio base served the arena and installed creature index through the desktop launcher. The packaged MCP startup listed the structure tools. |

The strict extended real-avatar ragdoll run exercised 14 cases with the time-based equipment skips disabled. All recovered, and their joint separation, visual separation and floor clearance stayed within limits. All 14 exceeded the 6 mm equipment residual and 1.25× equipment edge length limits. The worst result across the default and extreme morph cases was 62.3 mm residual depth and 18.39× edge length. Some cases also exceeded the equipment vertex budget for hair. Source avatar assets and the acceptance thresholds are preserved.

| Default recipe | Peak equipment residual | Peak equipment edge length relative to rest |
| --- | ---: | ---: |
| Mika Sculpt | 54.2 mm | 15.11× |
| Mika PS2 | 22.1 mm | 8.72× |
| Mika Chibi | 44.2 mm | 10.37× |
| Elio Sculpt | 37.7 mm | 15.69× |
| Elio PS2 | 33.8 mm | 13.91× |
| Elio Chibi | 29.9 mm | 10.91× |

A laptop CPU trace identified cloth self-contact and surface nearest-triangle queries as the main costs. The optimizations keep contact ordering and the existing candidate budget, reuse deformation scratch buffers, cache the immutable worker BVH layout, and avoid redundant world matrix and BVH work. Sparse and dense cloth frames matched the kit solver output exactly in a direct comparison.

## Rendered performance

The arena records the result in `window.MAZAT_ARENA_RESULT`. The default run takes 120 warm-up frames and 600 measured frames on the studio's WebGL renderer. Choose CPU only, Workers, Workers + forced GPU, or Adaptive hybrid. Use six pairs to cover both templates across all three body builds, and use the mixed, all-falling, water and structure scenes to exercise different workloads. Measure graphics with a presentation trace in addition to the arena's RAF, render submission, GPU timer, compute transfers and readback statistics.

The laptop has four i7-1185G7 cores and Iris Xe graphics. A short headless Edge run rendered Mika Sculpt with the dragon at 750 × 373 on a shared laptop workload. It used 4 warm-up and 16 sampled frames for each setting. The six-pair Chrome scene loaded all six avatars and their creatures. The full 600-frame matrix and the foreground presentation trace remain incomplete. The six-avatar Node crowd runs for mixed and all-active water/structure workloads were stopped after more than 20 minutes without a complete report.

| Setting | RAF p50 / p95 / p99, ms | Physics + gear p95, ms | Render GPU p95, ms | Peak debt, s |
| --- | ---: | ---: | ---: | ---: |
| CPU only | 2,866 / 3,799 / 3,799 | 3,305 | 2.98 | 59 |
| Workers | 4,916 / 7,465 / 7,465 | 6,871 | 2.99 | 101 |
| Forced GPU with worker fallback | 3,667 / 6,616 / 6,616 | 5,797 | 2.59 | 94 |
| Adaptive hybrid | 2,733 / 7,783 / 7,783 | 7,046 | 51.88 | 62 |

Every short run missed all 16 measured frame intervals, retained its simulation debt, and reported equipment or strain issues. The local run reached a 42.9 mm equipment residual and reported that Mika's hair exceeded the equipment vertex budget. Forced GPU accepted 329 skin corrections and completed 266 compute dispatches with zero compute failures. Its worker pool became unavailable during the run, so the recorded timings include CPU fallback for rigid-body work. The adaptive run used worker substeps and accepted GPU skin proposals.

The 60 FPS gate stays open until the actual rendered frame cadence, 8 ms physics-plus-gear budget, zero missed frames and simulation debt, and quality gates all pass. RTX 3060 testing and the Godot 4.7.2 production import and rendering checks remain pending.

## Equipment follow-up

The flexible solver preserves tangential sliding, handles finite trimmed skin boundaries, and applies an edge constraint after contact projection. Flexible equipment is audited on the skinning output that is actually rendered, and its next sweep starts from those committed positions. The studio now evaluates both hair meshes in the Mika fixture. The fitted grip exemption applies only to the identifiable handle and its own hand. Blade, shield face, other body regions and creature contacts remain in the audit. All six Mika and Elio exports matched their pre-install VRM and GLB hashes again.

The extended real-avatar rerun recovered all 14 cases. All 14 passed the 1.25× equipment edge limit, with a maximum of 1.244×. All 14 still failed the 6 mm residual clearance gate. The worst audited residual was 64.4 mm between the avatar skin and the Midnight skate sneakers on Elio PS2 at the positive limb extreme. The same trace found skin conflicts at the back hair and chinos. The follow-up audits the committed mesh and includes previously skipped hair geometry, which changes the coverage of the clearance maxima. The Mika sneaker probe still produced 6.7 mm residual after a 57.9 mm rigid shift, so that shift was left out of the runtime.

The repeat used the same headless Edge diagnostic with Mika Sculpt and the dragon, 4 warm-up and 16 sampled frames per backend. This pass processes equipment meshes that were skipped in the previous diagnostic, so it is a comparison of the current backends and their workload.

| Setting | RAF p50 / p95 / p99, ms | Physics + gear p95, ms | Peak debt, s |
| --- | ---: | ---: | ---: |
| CPU only | 2,333 / 3,449 / 3,449 | 3,435 | 51.5 |
| Workers | 3,733 / 6,416 / 6,416 | 6,130 | 73.6 |
| Forced GPU | 3,800 / 4,866 / 4,866 | 4,864 | 73.7 |
| Adaptive hybrid | 3,216 / 4,299 / 4,299 | 4,777 | 63.1 |

All four settings missed every measured frame interval. They retained their debt and dropped no simulation time. The forced GPU run kept its workers healthy, ran 132 exact-parity GPU pair jobs and accepted 349 skin corrections with zero compute failures. The adaptive run performed 22 worker substeps and accepted 37 GPU skin corrections. The rendering comparison still fails the performance gate.
