# Creature Studio V2: integration instructions

**Target:** DocDamage/mazat, feature/lighting-vfx-motion, audited commit 0bb4045dfa83687c6326cb29b1a72360234acd93. This kit provides an additive preview runtime and installer, not a completed creature production system. Do not push or overwrite files automatically.

## 1. Run the kit without changing MAZAT

Use Node 24. From extracted kit:
    npm ci
    npm test

Tests exercise original math utilities, controller, seat ownership, animation blending, moving hit windows, Three.js mixers, normalized-rig-shaped test objects, GLB validation, Blender fixture import and exporter round trip. The small skinned test fixture is QA only, never catalog artwork.

## 2. Apply to MAZAT

Inspect AGENTS.md, git status and branch first. Preserve user work. On a clean checkout, run the following PowerShell commands (adjust drive paths):
    cd C:\dev\mazat
    git status --short
    git switch feature/lighting-vfx-motion
    git switch -c feature/creature-studio-runtime
    npm ci
    node C:\dev\mazat-creature-kit\tools\install-creature-kit.mjs C:\dev\mazat
    # Inspect dry-run. Only after approving it:
    node C:\dev\mazat-creature-kit\tools\install-creature-kit.mjs C:\dev\mazat --apply
    git diff --stat
    git diff -- src/preview.js src/playback.js package.json
    npm run test:creatures
    npm test
    npm run validate
    npm run build

The installer checks exact anchor uniqueness, project metadata and new-file collisions before writes; idempotent for unchanged installation. It refuses missing anchors instead of guessing. It does not merge conflicting files and is not transactional on filesystem failure: use Git for rollback. No commit or push. Do NOT replace MAZAT's package.json with the standalone package.

Exact source hooks:
- src/preview.js imports CreaturePreview and companionPanel, creates runtime with existing scene, advances before motion.frame, hooks rider normalized bone pose before VRM update, draws the Pets, Mounts and Structures sidebar sections, releases on model swap/close. Existing renderer, loader, lights, materials, expressions, grips and avatar exports retained.
- src/playback.js changes frame(dt) to frame(dt, poseOverride), invokes optional callback after wing/grip/face posing and before model.update. Existing callers remain valid. Paused and T-pose guards retained.
- package.json adds test:creatures and appends to current test script. No new MAZAT dependency.

Controls require an opened VRM, a local creature GLB and its JSON manifest. Resume animation; reduced-motion mode disables advance. Rider moves only during interactions; Reset rider / Remove creature restores original avatar pose/root. For portraits, reset rider and remove creature first; mounted portrait camera/export outstanding. Creature is not automatically exported with VRM.

## 3. Asset preparation

Author original or licensed rigged assets with separate creature GLB and MAZAT VRM. One meter units, glTF +Y up and +Z forward; Blender standard Y-up export transforms Blender -Y forward into +Z. Root at floor level. Export locomotion in-place because simulation owns world translation; pelvis/body bob on child bones allowed. Apply scales before skinning; nonuniform scale unsupported for reliable IK.

Manifest validation is implemented in manifest.js; required clips are capability-specific. Sockets reference named unique bones or empties; offsets and normalized quaternions in glTF coords. Seat world position is desired rider pelvis, not feet; +Z riding forward. Entry/exit nodes locate pelvis during transfer; catch nodes locate pelvis near grip area during recovery. Grip/foot targets should be reachable across morphs. Additional mouth/clawR/tailTip sockets enable attacks. Optional legs array provides id, upper/lower/end direct chain bone names, pole local vector, phase 0..1 and stance duty .1..95. Calibrate from real animation footage. Explicit false for unsupported capabilities, include source/author/license.

Blender exporter consumes already-authored actions; validates output/skin/animation/socket names and modifies NLA only in ephemeral Blender process. Never saves source .blend. Run:
    blender -b Dragon.blend -t 4 --python tools/creature-blender/export-creature.py -- --collection DragonExport --armature DragonRig --manifest Dragon.creature.json --out Dragon.glb

Export collection must contain all creature assets; textures packed/embedded. glTF standard animations, not guaranteed custom shader export. Respect actual asset rights.

Reproduce test fixture in extracted kit:
    blender -b -t 2 --python tools/blender/make-test-fixture.py -- ./fixture-output
    blender -b ./fixture-output/fixture.blend -t 2 --python tools/blender/export-creature.py -- --collection CreatureTest --armature FixtureRig --manifest ./fixture-output/manifest.json --out ./fixture-output/fixture.glb

The Blender fixture has 2 bones, 1 skinned quad and 6 real test actions. It is QA only, not game artwork. Packaged test binary generated by this path.

## 4. Procedural animation and calibration

Horse first: ground+mount, swim only if actual clips available. Walk, trot, gallop, idle, jump/land, foot phase/duty, saddle nodes. Dragon: ground+flight+swim+mount with full catalog. Mark takeoff, land, recovery and attacks as one-shots; gait/flap/glide/swim as loops. Controller computes motion, mixer evaluates clips, foot lock corrects stance when legs configured. Calibrate actual contact phases and stride; align attack clip duration and windup/active/recovery in combat-motion.js.

Optional procedural authoring helper bakeProceduralClip takes unique bone, local-axis calibration, amplitude/phase/harmonic/bias/duration. makeMotionSpecs(calibration) builds gait, flight and aquatic passes. Use rest rig (not currently animated). These are editable starting motion curves; artist-authored, anatomically believable clips are still required. Export standard animated GLB via exportAnimatedCreature. API example:
    import { bakeProceduralClip, makeMotionSpecs } from './src/creatures/three/procedural.js';
    import { exportAnimatedCreature } from './src/creatures/three/bake-export.js';
    // calibration contains actual named bones and local rotation axes from asset inspection
    const specs = makeMotionSpecs(calibration).ground();
    const generated = specs.map(spec => bakeProceduralClip(asset.gltf.scene, spec));
    const kept = asset.gltf.animations.filter(a => !generated.some(b => a.name === b.name));
    const bytes = await exportAnimatedCreature(asset, [...kept, ...generated]);

## 5. Manual visual preview and acceptance sequence

1. Open existing MAZAT avatar, animation section. Select real horse GLB and JSON, load/frame creature. Resume motion. Verify avatar face, wardrobe, wings and shading unchanged. Missing clip/rig error should be surfaced; old asset retained on failed import.
2. Throttle low/high, run toggle, turn. Check feet across gait transitions and slopes. Stop near rider; Mount / catch. Observe smooth pelvis transfer, hips seated, hands/feet solving. Dismount ground; blocked exit stays mounted. Reset rider before portraits.
3. Load dragon, mount, take off, throttle, pitch and turn. Glide/dive/bank/recovery; at speed and altitude roll both directions, loop, land. Low-altitude commands refused. Camera framing manual, chase camera future.
4. Airborne dismount inherits moving exit socket velocity and fall. Jump rider from ground or use aerial release. Mount / catch in reach. When a free rider is under runtime control, unsuccessful immediate catch arms a 1.5 s swept test window. Catch too fast or blocked fails; gravity continues. No distant teleport.
5. Water arena checkbox sets mathematical flat water y=2.5; no visible surface mesh/waves yet. Dive into water, throttle/pitch for surface/submerged. No specific buoyancy solver or rider breathing yet.
6. Add practice target; choose supported attack. HP change only inside active window, once per attack. No real NPC damage; game host routes event. Pet follow uses actual owner location and simple obstacle check; navmesh, multi-pet and full command UI future.
7. Remove creature, replace avatar, reopen animation panel, import/cancel repeatedly. Verify memory/disposal. Original avatars without creatures must behave unchanged.

## 6. Production gates / remaining work

This is implemented preview vertical slice, not a claim of visual completion. Original roadmap covers editor schema, catalog, licensing, multi-seat/pet actors, bone mapping, root motion, advanced collision, navigation, flight, cloth, stamina, health, water breathing, exports and engine integration.
- **Paired clips:** current transfer interpolates pelvis through seat/entry/exit and solves normalized rider limb IK. Base pose comes from MAZAT; no authored paired timeline, twist limits, collision against animated mount body/garments. Add shared contact phase, mirrored mount/dismount, cling, pull-up, seated, brace and rider attacks. Verify individual morphs.
- **Flight:** game-feel velocity and quaternion aerobatics, not aerodynamic lift/drag. Add full collision sweeps, wind, landing flare, altitude/obstacle validation of predicted paths. Preview arena flat plane/spheres only.
- **Water:** surface/submerged and dive/ascend wired. enterWater/exitWater clip names are required but not selected as one-shot transitions. Add shore/breach phases, visible water, currents, depth sensors and buoyancy.
- **Combat:** sample timings, not authored hit markers or bone masks. Add per-species timing data, hitstop, damage authority, attack layers, rider strikes, reaction authoring.
- **Pet:** one preview companion; follow with a basic navigation callback, not true navmesh. Full command UI, obstacles, multi-pet ownership, fetch and behaviors remain.
- **UI:** English strings in animation panel; add MAZAT i18n keys, locale tests, stylesheet, role/capability-based control filtering, accessibility/controller, live diagnostics, timeline/scrub, project persistence. Browser visual review required.
- **Import:** embedded GLB only. Draco/KTX2 need configured decoders; add gltf-validator preflight with resource budgets (textures/accessors/skeleton), no external URI. Keep old asset on failure.
- **Export:** exportCreatureManifest produces named files with SHA-256, not an automatic ZIP; finish fflate ZIP UI. ExportAnimatedCreature standard GLB tests include skins/actions. VRM, GLB and sidecar separate. Real rider/humanoid VRM, engine imports and custom materials not tested. Godot first for New Avalon using CharacterBody3D, AnimationTree, Skeleton3D/BoneAttachment3D, VRM addon. Unity and Unreal adapters remain.
- **QA:** full MAZAT checkout tests/build, real browser and artwork not run here. Visual animation contact gates, desktop/mobile frame budgets, 100-swap memory test and engine acceptance mandatory before release.

## 7. Code ownership and tests

ESM, Node native tests, Three 0.180.0, Blender 4.3.2 exporter test. No new mandatory MAZAT dependencies. Blender not bundled. Generated fixture is original CC0 test data; actual creature asset license separate. Integrate code under existing MAZAT project license after owner review.

Run installer dry-run again after install; unchanged install should report no new changes. Read original roadmap for full delivery milestones. Maintain real source, not empty placeholder files. No fake completed assets.
