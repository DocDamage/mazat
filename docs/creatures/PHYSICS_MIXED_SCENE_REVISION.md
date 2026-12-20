# Corrected physics, deformation and mixed scene revision

This document supersedes the original complete V1–V8 ZIP's open issues and historical V7 stress results. All original releases, generated original/proxy creature GLBs, Blender .blend files, generated rider clips, structure states and original public library assets are preserved. This revision changes runtime source, installer integration, tests and documentation, not the source mesh asset files. Use the same unified installer with --upgrade-known on an installation of the earlier complete kit; previous released hashes are included. No repository push or production avatar replacement was performed.

## Implemented changes

| File | Implementation |
|---|---|
| src/creatures/ragdoll/skin-clearance.js | Calculates actual skinned world points with live morphs/VRM transfer; exact floor envelope, previous-pose platform sweep, whole-actor position correction, capsule history and velocity alignment, skin support/floor damping; no bone length or skin-weight edits |
| src/creatures/ragdoll/strain.js | Welded pose-space edge constraints across materials and UV seams with same reference position and skin influences, rigid small-detail pins, bounded strain projection, private source-preserving render clones, actual skinned-output audit, connected-island rollback and full rollback on singular/worsened correction |
| src/creatures/ragdoll/binding.js, fit.js | Correct support offsets for actual scale rather than changing with fitted radius; tighter dragon membrane articulation envelope relative to activation; filter teleport/scrub velocity, preserve valid carrier momentum; apply and restore physical corrective geometry across fall/recovery/clearing |
| src/creatures/ragdoll/director.js, recovery.js | Shared physical state drives skin clearance; recovery blends out corrective geometry, rejects blocked routes, restores prior pose; no root/changing bone lengths |
| src/creatures/collision/skin.js | Inverse deformation uses current attached bind inverse, preventing double root offsets |
| src/creatures/collision/runtime.js | WorldContactField adds ground and shared structure contact/sweeps to cloth/hair/armor solver and environment clearance to weapon capsules; unchanged explicit residual/budget failure reporting |
| src/kinds/structure/mixed-scene.js | Transactional async project loading with validated catalog and hash-verified state GLBs, one static prototype per state cloned per instance, overlap guard, ticket cancellation, state visual and collider update, resource disposal, preview-only placement offset |
| src/kinds/structure/physics-world.js | Spatial BVH for box queries, ground versus overhead support sweeps, root vs swept sphere motion, fractured state updates, native floor/water contract |
| src/creatures/world.js, controller.js, paired.js | Base floor-height contract, swept raised floor landing detection, ledge departure enters fall, rider pelvis-to-feet support mapping |
| src/creatures/three/runtime.js, panel.js | One scene, shared world for controller, mount, rider, ragdoll, combat and clothing; water and state changes recompose; safe new creature spawn; separate remove creature/remove structure/full destruction; project chooser, preview offset and state buttons |
| src/kinds/structure/studio.js | Preview the current validated project with the active avatar/creature; no mutation of private recipe; modal remains separate authoring viewport |
| tools/complete/patches.mjs | Exact anchors add combined framing, studio-to-active-viewer callback, full mixed-scene cleanup; prior kit hooks remain idempotent |
| tools/tests/repair.test.js, tools/test-complete/interop.test.mjs | Skin surface, source preservation, strain, platform, collision, scrub, actor overlap, real GLB mixed lifecycle, stale/corrupt load, water change and ledge regression tests |
| tools/ragdoll/verify-ragdolls.mjs, verify-all-clips.mjs | Strict real-asset trajectory and independent clip activation checks; objective geometry/joint/safety report and nonzero exit with --strict if threshold fails |

Body geometry correction maps a limited world-space displacement back through the actual blended affine inverse into a runtime-only clone. Rigid plates and authored tiny single-bone details are pinned; no topology, joint IDs, weights or original buffer values are changed. A failing or singular solve reverts rather than corrupting a surface. Private render clones are disposed after recovery/reset. This is not a new motion skeleton. The character creator's Sculpt, PS2 and Chibi build system remains the authority. The narrow membrane envelope (20° shoulder, 7° elbow/wrist swing and 6° twist, bounded by profile) is specific to physical activation and applies about the current pose; authored flight animation is not clamped. Visual QA should still check collapsed membrane folds, normals and edge strain in all actual view angles. No Blender add-on is required; built-in authored rigs are retained.

## Using the mixed scene

1. After applying the complete kit, open a real avatar in MAZAT, then Motion → Load library creature if desired. The mixed scene can also be used with the avatar alone.
2. Motion panel: select a .structure.json project (or leave empty for starter wall), choose Structure X offset in metres, click Load structure into arena. The default +6 m offset avoids spawn overlap and affects **only** preview geometry/colliders, not source project or Godot export.
3. Alternatively, open Structures, author or open a project, and click **Preview with avatar / creature**. This validates and loads the same project into the main preview then closes the modal. Framing includes structure, avatar and creature.
4. Choose a structure instance and intact/damaged/fractured state in Motion; apply. Visible GLB and collision state change together. An unsafe overlapping change is rejected. Ground/water and state survive creature removal and environment changes. Remove structure explicitly to dispose shared GLBs. Full viewer destruction clears both.
5. Actual native Godot uses exported V8 sidecars/native world; runtime fracture state changes in browser select preauthored state GLBs (no browser debris rigid-body simulation or automatic structural damage system). For engine gameplay, use existing native destructible-piece API. Do not equate browser preview with native gameplay simulation.

## Executed tests on the inspected-source fixture and bundled assets

- 95 creature/ragdoll/equipment tests, 15 kinds tests, 9 combined real-source integration tests: **119 passed, zero failed, zero skipped**.
- Fresh installer and exact upgrade of original complete ZIP: successful; repeat dry-run no changes. Unknown/unapproved predecessor installs refuse before writing.
- Five generated proxy creature GLBs (horse, dragon, griffin, riverdrake, wolf), both rider GLBs, three independent pose samples per clip: 375 clip entries / 1,125 pose activations. Strict joint separation <=8 cm and visual <=12 cm, all passed. This is an activation sample, not continuous visual verification of every clip.
- Seven full trajectory stress cases: all strict gates passed (five ground falls/recoveries, mounted aerial crash and water impact). Samples check actual rendered skin positions and edge lengths every 30 frames and on returning to animation; joints every frame. All completed in animated state, no unreleased seat, source geometry/weights unchanged.
- Strict trajectory worst across cases: max sampled edge stretch 1.24991× (threshold 1.25×; near the limit), min sampled skin y 0.000000 m on level ground, max joint separation 0.00732 m, max visual separation 0.01481 m. Previous worst 3.74353×, -0.30214 m, 0.02721 m and 0.09123 m respectively. Do not round 1.24991 up and misclassify as exceeding threshold; also do not use this narrow margin as a guarantee across all motions. The exact results are in validation/repair/strict-trajectories.json and baseline-trajectories.json.
- Performance: correctness-first exact surface scan and strain projection cost CPU. Solo stress mean ~13–27 ms/step depending on creature/scenario; concurrent final validation mean ~19–38 ms. This **does not** establish 60 FPS, and the dragon/multi-actor browser performance must be profiled and optimized. Use renderer-time budgets and actual target PC/laptop; never silently skip collision/geometry QA to claim pass.

Commands:
```sh
# extracted kit (install standalone Three dependency only; do not replace MAZAT package files)
npm ci
npm test
node tools/ragdoll/verify-ragdolls.mjs proxy-creatures --strict
node tools/ragdoll/verify-all-clips.mjs proxy-creatures --strict
# actual MAZAT root after unified install
npm ci
npm run test:complete
node tools/ragdoll/verify-mazat-ragdolls.mjs
node tools/creature-assets/verify-assets.mjs public/library/creatures
npm run library:check
npm test
npm run build
```
Review the original strict real-avatar invocation/options in docs/RAGDOLL_PHYSICS_V7.md: actual project root, private recipes, all build families, real wardrobe/equipment and the complete public library are required. Do not replace them with synthetic fixtures or loosen thresholds. Only update library lock after review.

## Still required before production release

The complete private/local MAZAT avatar/wardrobe library was not available, and the real browser was not opened for GUI rendering; the MAZAT source fixture contains the audited editor/preview and exporter source, not all its assets and dependencies. Run the real avatar gate (both body settings and three build styles plus shape extremes), all legacy animation clips, loose/tight garments, capes, rigid plate segments, hair and held gear. It remains possible for actual unknown skins, untagged meshes, morphs, extreme impacts, singular blends and structure corners to exceed geometric limits; corrective rollback explicitly reports incompatible constraints. Test both proxy and optional original model variants, high-speed flight, repeated crashes, mounted interruptions, underwater structure collision, mixed-scene replacement while active and close/reopen. Browser and desktop web build, current actual Godot target, native physics parity, GLB/VRM validation and visual snapshots are not implied by headless tests. Performance and morphology coverage remain release gates. No promise of globally perfect meshes or zero clipping is made.
