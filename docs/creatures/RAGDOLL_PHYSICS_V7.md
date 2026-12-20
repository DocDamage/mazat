> **Current revision:** The complete-kit physics and mixed-scene implementation supersedes the historical integration commands, stress results and manual adapter wiring below. See the current PHYSICS_MIXED_SCENE_REVISION.md in docs/creatures (installed) or docs (kit).

# MAZAT V7 — universal physical animation, ragdoll, injuries and recovery

Target: DocDamage/mazat, feature/lighting-vfx-motion. V7 extends V6. This is an implementation kit, not a completed merge into MAZAT. Apply on a new branch. Do not overwrite original character art, weights, topology, bind matrices, morphs or VRM export recipes.

## 1. Global ownership contract

Every loaded avatar, whether Sculpt, PS2 or Chibi, male/female, existing or newly composed, binds its existing normalized VRM humanoid. Every horse, dragon, griffin, riverdrake and wolf binds its existing creature bone hierarchy. Additional game-world actors use the same PhysicsDirector and their own stable ID and binding. Existing animations (idle, dance, locomotion, swimming, flight, combat, old clips, new clips and future imported clips) remain the source pose in animated state. No list of animation names activates physics: body colliders follow the current pose, a large impact takes over that pose, and a small impact causes an additive brace.

Preview pause/T-pose and editor still mode suspend playback/physics. Refuse body reshaping while physics owns it; after successful reshape refit to new geometry. Replacing or deleting an avatar/creature releases colliders, seat and runtime resources. Persist injuries by stable actor IDs in a game saver, not a mesh asset. Recovery returns control to existing animation. MAZAT VRM spring chains (hair, ears, wings, tails and accessories), V6 equipment deformation and tissue update stay in the pipeline. Optional avatar appendages are NOT automatically full rigid-body profiles: for those, inspect actual bone chains and add explicit joint limits, avoiding competing ownership by spring physics.

### Global update order
1. Advance fixed 60 Hz simulation independent of whether a creature is loaded; the physical solver uses two 120 Hz substeps, ten position/angle iterations. Bound catch-up with existing FixedStep diagnostics.
2. Controller, animator, flight, combat and paired rider run only when they own the affected actor. Existing playback samples normalized humanoid, hands, expressions and wings. Observe world-space body shapes and velocities, not animation names.
3. PhysicsDirector owns pose while falling, settled, getting up or incapacitated. Solve rigid capsule positions and rotations, joints, angular limits, terrain, swept support points, other capsules, buoyancy, drag and damping. Reconstruct original bones through rotations plus scene-root translation: never write local bone lengths or scale.
4. Apply physical pose before VRM.update (normalized-to-raw skin mapping). Existing cloth/hair/tissue deformation follows VRM.update. V6 collision solver uses final skin. Correct attached-bind inverse sampling for moving roots in collision/surface.js.
5. Contact events feed fictional gameplay injury, health and movement impairments. Combat, mounting and flight gate on state and injury. Crash unseats rider once, cancels combos, releases claim; separate rider inherits carrier momentum with lateral separation. Independent recovery.
6. When supported and quiet, start prone/supine/side or swim transition. Check corridor/terrain clearance; if blocked, resume ragdoll rather than teleport. Incapacitated actor cannot recover until game rules heal/reset it.

## 2. Code map
| Path | Responsibility |
|---|---|
| src/creatures/ragdoll/math.js | Quaternion velocity, pose, capsule distance, finite checks |
| rig-spec.js | Existing humanoid and creature joint profiles, mass distribution, limits |
| fit.js | Dominant skin-weight vertices, fitted radii and extremal support points |
| body.js | Rigid capsules, mass/inertia, gravity, buoyancy and damping |
| joints.js | PBD anchors, cone/twist and signed hinge limits |
| contacts.js | Terrain, obstacles, body contacts, CCD, friction and restitution |
| solver.js | Fixed substeps, joint/contact iteration, bounded numerical energy, budget |
| binding.js | Bind existing bones, animated momentum, dynamic handoff, held weapon, FK |
| injury.js | Fictional regional injury, cooldown, health and impairments |
| recovery-clips.js | Five rider recovery definitions |
| recovery.js | Prone/supine/side/swim blend, corridor and support checks |
| director.js | Per-actor state, events, injury save/load, reset and cleanup |
| three/runtime.js | Standalone avatar, creature, mounts, pet, combat and existing playback |
| controller.js, paired.js, world.js | Crash/hard landing telemetry; terrain/water/contact adapter |
| three/panel.js | Fall, crash, recover and heal QA controls |
| collision/surface.js | Correct moving attached skin matrices |
| tools/install-creature-kit.mjs | Guarded V6 upgrade; exact-hash protection and idempotent hooks |
| tools/ragdoll | Profile export, Blender authoring, full clip smoke and real avatar gate |

State transitions: animated -> falling -> settled -> gettingUp -> animated. Small impacts brace additively; zero health can incapacitate. Blocked recovery or new impact returns to falling. Release/clear safely on actor deletion. Never serialize transient bodies with avatar recipes.

## 3. World adapters, collision and injury
The supplied arena supports terrain height, obstacle spheres, bounds and water plane. For detailed arbitrary terrain/dynamic objects provide groundHeight(position), waterHeight(position), ragdollContacts(center,radius), ragdollSweep(from,to,radius), clear(from,to,radius), and the existing locomotion world contract. Return outward-free contact normal, penetration depth and sweep time/position. Add a triangle mesh/BVH or native engine collision adapter for actual game terrain. Capsules and bounded skin supports approximate collision, not exact continuous skinned-mesh contact. Ignore adjacent and initially overlapping anatomical shapes to prevent explosive activation; do not ignore separate actors. The default solver budget is 96 body capsules per local island including kinematic colliders; use proximity partitioning for larger worlds. Avoid unbounded time catch-up or silent physics disable.

Water is depth-based buoyancy and drag, not full fluid simulation. A swimmer may recover submerged when settled; non-swimmer cannot use swim get-up. Surface impact differs from solid contact. Game AI must own breathing/drowning rules. Gameplay injuries are fictional: head, neck, torso, pelvis, arm, leg, wing, tail and fin; impulse, relative mass/speed and per-region cooldown govern damage. Injuries affect speed, steering, flight, mount/attack permission and recovery time. No fracture/gore geometry. Healing and versioned injury persistence supplied. Host owns AI, respawn and health policies. Held weapons are rigid shapes linked to hands; loose weapon dropping is a separate feature. Armor, hair and flexible garment collision remains V6 after skinning.

## 4. Integration commands
From archive root:
    npm ci
    npm test
    node tools/install-creature-kit.mjs /path/to/mazat --upgrade-v6
    node tools/install-creature-kit.mjs /path/to/mazat --upgrade-v6 --apply
    node tools/install-creature-kit.mjs /path/to/mazat --upgrade-v6
Inspect dry run before apply. Fresh checkout may omit --upgrade-v6. Earlier versions should upgrade through the documented prior versions to V6 first. If a locally modified file differs, manually merge specific changes, do not force. Installer copies code, tests, docs and tools only. Use prior V6 creature asset install command from its docs for original GLBs/manifests or optional reviewed proxy GLBs; keep authoring .blend files and profiles outside public/library. Do not replace MAZAT humanoid meshes with reference riders.

From actual MAZAT checkout, full project library required:
    npm test
    npm run test:creatures
    npm run build
    node tools/ragdoll/verify-mazat-ragdolls.mjs public/library public/library/creatures
    node tools/ragdoll/verify-mazat-ragdolls.mjs public/library public/library/creatures --extended --recipes=equipment-test-recipes.json
    node tools/collision/verify-mazat-equipment.mjs public/library public/library/creatures --extended --all --recipes=equipment-test-recipes.json
Real-avatar gate composes male/female Sculpt/PS2/Chibi, optional extreme limbs, and supplied actual recipes. Remove only texture bindings on transient headless Node copy. Preserve saved source VRMs. Add actual armor, cape, skirts, hair, wings/tails, grips, morphs and all outfits. Full current MAZAT private/local library unavailable here.

### Existing preview API example
    preview.creatures.triggerFall('rider', {type:'groundImpact',velocity:[1.5,-4,0],impulse:[.4,0,0]});
    preview.creatures.triggerFall('creature', {type:'wallCrash',velocity:[0,-5,12]});
    preview.creatures.recoverFall('rider');
    console.log(preview.creatures.status().physics);
    const save = preview.creatures.saveInjuries();
    preview.creatures.loadInjuries(save);
    preview.creatures.healPhysics('rider', .25);
Use PhysicsDirector.impact for actual game collisions (speed/stagger/defeated, unique event ID, region, velocity/normal). triggerFall is intentional preview force. Do not trigger merely based on animation label.

### Other actors in a host game scene
    import {PhysicsDirector} from './src/creatures/ragdoll/director.js';
    import {RigBinding} from './src/creatures/ragdoll/binding.js';
    import {VrmRiderPose} from './src/creatures/three/ik.js';
    const director = new PhysicsDirector({onEvent: event => console.log(event)});
    director.bind('npc-42', RigBinding.rider(new VrmRiderPose(npcVrm), {actor:'npc-42'}));
    director.bind('pet-7', RigBinding.creature(wolfAsset,{actor:'pet-7'}), {asset:wolfAsset,canSwim:true});
    // Host updates animated actors before this step; skip animator if blocked.
    function tick(h,world) {
      for (const id of director.actors.keys()) director.observe(id,h,world);
      director.step(h,world);
      for (const id of director.actors.keys()) director.applyVisual(id);
      npcVrm.update(h); // then existing cloth/hair/equipment pass
    }
Host must map stable IDs to models, combat, AI, mounts, terrain, save system, and equipment solver. A single preview panel cannot automatically simulate a separate game's whole scene. Use local proximity islands and appropriate body/asset profiles.

## 5. Blender assets and authoring
Prebuilt JSON profiles for rider and all five creatures: ragdoll-assets/rig-profiles. Prebuilt Bullet authoring copies: ragdoll-assets/blender. Original creature blends and existing V4/V5 rider actions remain preserved. Five new rider recovery actions and ride idle are keyframed in ragdoll-assets/rider-recovery. Creature recovery blends existing land/idle/swim actions at runtime, not newly handcrafted creature get-up actions.
    node tools/ragdoll/export-physics-rig.mjs proxy-creatures ragdoll-assets/rig-profiles
    blender -b creature-assets/horse/horse.blend --python tools/ragdoll/author-rigidbody-rig.py -- ragdoll-assets/rig-profiles/horse.json ragdoll-assets/blender/horse-ragdoll.blend
Repeat for dragon, griffin, riverdrake, wolf and rider (rider-assets/rider-actions.blend); use new output paths. Blender script duplicates source armature and skin, builds rigid capsules/generic joints, attaches constraint targets, samples finite frames and saves a new copy. Tune joint limits and inspect skin without modifying source. Bullet authoring preview does not reproduce browser PBD bit-for-bit. Optional --bake path is not part of validated runtime gate. Blender 4.3.2 built-in Bullet/Python sufficient; no new third-party plugin dependency. VRM/glTF does not standardize complete interactive physics: port profiles and host logic for native engine exports. Preserve original skin/weights and exports.

## 6. Tests and strict acceptance
From archive:
    npm test
    node tools/ragdoll/verify-ragdolls.mjs proxy-creatures
    node tools/ragdoll/verify-all-clips.mjs proxy-creatures
    node tools/rider/verify-pairings.mjs proxy-creatures rider-assets
    node tools/combat/verify-combat.mjs proxy-creatures
All-clip smoke samples 15%, 50%, 85% of EVERY supplied creature and rider action, activates ragdoll from pose, steps and checks finite normalized transforms and unchanged local translations/scales. Not full trajectories. Full creature trajectory test includes five low falls, mounted dragon aerial crash, riverdrake water impact. Skin audit tracks source geometry and weights, finite vertices and measured edge distortion/terrain penetration. Unit suite verifies speed, limits, momentum, injury, duplicate impacts, recovery and blocked corridor, held equipment and standalone avatar. See validation JSON.

**Do not release as zero-clipping or mesh-perfect.** Generated stress poses still show visible ground penetration and measured edge distortion although bone lengths and skin weights are unchanged. Wing membrane poses especially require per-species corrective blendshapes, joint profile tuning, additional collision envelopes and visual review. Correct skinning on authoring copies before release. Strict actual-avatar gate rejects body penetration >3.5 cm, joint separation >8 cm, visual separation >12 cm, cloth residual >6 mm or missing skin-fit coverage. Do not weaken thresholds to hide failure. Check all existing actual-library motions, body families, morphology extremes, clothes and equipment in browser: 60 fps video/frame step for idle, walk, run, dance, attacks, dives, swimming, unseating, falling and recovery. Examine T-pose snap/root pop, jitter, stretched wings, face, weapons, long hair and tails. Check pause/resume, scrub, rebuild/style swap, repeated crash and impact during a transition. Validate injury persistence and no seat/damage duplication.

Profile p95/p99 on target PC and laptop; target p95 simulation <4 ms single character, <8 ms rider + creature, combined cloth/render additional. Offline timing is diagnostic only. Use fewer bodies/iterations for distance LOD after verification. For gameplay-sensitive collisions preserve same hit rules across LODs.

### Rollout order
1. Branch and capture baseline unit suite, build, current working avatar and ride examples.
2. Install code; dry/apply/repeat and run tests. Verify original recipe/export bytes unchanged.
3. Enable standalone physics, test six real default body recipes and custom proportions, all preexisting motion library and optional appendages.
4. Calibrate each species, low ground falls, worst-case aerial/underwater crash; correct source authoring copies and retest, preserving original.
5. Validate paired combat/seats, simultaneous impacts, repeated falls, air/water mount/dismount, impact while mounting/recovering.
6. Profile browser and actual host game, test real gear/morph/animation matrix. Keep experimental until strict visual gate passes.
7. Port to native engine only if needed; preserve profile generation and event semantics.

## 7. Executed validation evidence

90/90 unit tests passed in archive and installed fixture. V6-to-V7 installer dry-run, apply, repeated dry-run (zero patches/additions) passed against the V6 code fixture. Full project build/library remains unexecuted. All 6 Blender Bullet authoring copies built with finite sampled transforms; recovery Blender/GLB produced 5 new actions plus baseline idle.

All-clip activation smoke: 375 shipped action tracks, 1125 sampled activations. Includes 283 creature tracks, 86 original rider actions and 6 recovery-library actions (one repeated idle). All passed smoke threshold. The maximum one-substep physical joint residual was 0.136 m and visual-to-physics separation 0.508 m; these are why full trajectory, handoff and profile validation matter.

| Rig / trajectory | Final state | Rider | Peak joint error m | Peak visual residual m | Min skin Y m | Edge ratio range | Mean sim ms |
|---|---|---|---:|---:|---:|---|---:|
| horse / groundFallingRecovery | animated | — | 0.009 | 0.028 | -0.100 | 0.53–1.54 | 7.33 |
| dragon / groundFallingRecovery | animated | — | 0.005 | 0.013 | -0.181 | 0.25–2.97 | 5.19 |
| griffin / groundFallingRecovery | animated | — | 0.013 | 0.048 | -0.302 | 0.61–1.37 | 4.22 |
| riverdrake / groundFallingRecovery | animated | — | 0.004 | 0.010 | -0.220 | 0.64–1.73 | 4.01 |
| wolf / groundFallingRecovery | animated | — | 0.010 | 0.023 | -0.036 | 0.55–1.39 | 2.32 |
| dragon / mountedAerialCrash | animated | animated | 0.027 | 0.091 | -0.221 | 0.52–3.74 | 8.20 |
| riverdrake / waterImpact | animated | — | 0.000 | 0.002 | 1.819 | 0.53–1.42 | 3.59 |

All seven trajectory tests completed without nonfinite state, modified original skin weights, physics-controlled bone translations/scales, or unreleased seat. Ground penetration (as low as -0.302 m) and edge stretch (as high as 3.744× relative to starting pose) are real unresolved mesh-quality findings, not pass evidence. Exact actual-asset visual/mesh gate must fail until resolved. Correcting attached-bind inverse removed a large false root-offset artifact from the earlier mesh audit; residual measurements above remain. Timings are this Linux CPU run, not browser/target GPU. The rider in mounted trajectory is a canonical rig fixture, not a composed production MAZAT VRM.

Existing V6 regression passes after V7 changes: 11 combat scenarios and 44 paired transfers across five species (including the pet capability checks).
